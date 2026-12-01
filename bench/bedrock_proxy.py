"""Anthropic Messages to Amazon Bedrock Converse translation proxy, so Claude Code can drive Bedrock-only models.

Usage: python3 bench/bedrock_proxy.py <port> <usage_log.jsonl> [region]

AWS credentials come from the proxy's own environment (short-lived STS session creds); Claude Code's token is ignored
and never sees them. Requests go to Converse (not ConverseStream, which stalls for Ergo; see do_POST) while Claude Code gets SSE pings; Claude Code's `output_config.effort` becomes
additionalModelRequestFields `reasoning.effort` (the field Ergo validates). Reasoning comes back as Anthropic
`thinking` (text + signature) or `redacted_thinking` (base64 data) blocks so Claude Code returns it on the next turn.
Every /v1/messages response appends Bedrock's own usage to the usage log, which is the basis for cost.
"""
import base64
import http.server
import json
import queue
import sys
import threading
import time
import uuid

import boto3
from botocore.config import Config

PING_SECONDS = 10
STOP_REASONS = {"end_turn": "end_turn", "tool_use": "tool_use", "max_tokens": "max_tokens",
                "stop_sequence": "stop_sequence", "model_context_window_exceeded": "max_tokens"}
LOG_LOCK = threading.Lock()
USAGE_LOG = None
CLIENT = None


###############################################################################
def log_usage(record):
    with LOG_LOCK:
        with open(USAGE_LOG, "a") as f:
            f.write(json.dumps(record) + "\n")


###############################################################################
def text_of(content):
    if isinstance(content, str):
        return content
    return "\n".join(b.get("text", "") for b in content if b.get("type") == "text")


###############################################################################
def user_blocks(content):
    if isinstance(content, str):
        return [{"text": content}] if content else []
    out = []
    for block in content:
        kind = block["type"]
        if kind == "text":
            if block["text"]:
                out.append({"text": block["text"]})
        elif kind == "tool_result":
            text = text_of(block.get("content", "")) or "(empty)"
            result = {"toolUseId": block["tool_use_id"], "content": [{"text": text}]}
            if block.get("is_error"):
                result["status"] = "error"
            out.append({"toolResult": result})
        elif kind in ("image", "document"):
            out.append({"text": "[%s omitted: model is text-only]" % kind})
        else:
            raise ValueError("unsupported user block type %s" % kind)
    return out


###############################################################################
def assistant_blocks(content):
    if isinstance(content, str):
        return [{"text": content}] if content else []
    out = []
    for block in content:
        kind = block["type"]
        if kind == "text":
            if block["text"]:
                out.append({"text": block["text"]})
        elif kind == "tool_use":
            out.append({"toolUse": {"toolUseId": block["id"], "name": block["name"], "input": block["input"]}})
        elif kind == "thinking":
            rt = {"text": block.get("thinking", "")}
            if block.get("signature"):
                rt["signature"] = block["signature"]
            out.append({"reasoningContent": {"reasoningText": rt}})
        elif kind == "redacted_thinking":
            out.append({"reasoningContent": {"redactedContent": base64.b64decode(block["data"])}})
        else:
            raise ValueError("unsupported assistant block type %s" % kind)
    return out


###############################################################################
def converse_request(body, model_id):
    messages = []
    for message in body["messages"]:
        role = message["role"]
        if role == "system":
            # Claude Code sends mid-conversation system messages; Converse only has user and assistant turns.
            role, text = "user", text_of(message["content"])
            blocks = [{"text": "<system-message>\n%s\n</system-message>" % text}] if text else []
        else:
            blocks = assistant_blocks(message["content"]) if role == "assistant" else user_blocks(message["content"])
        if not blocks:
            continue
        if messages and messages[-1]["role"] == role:
            messages[-1]["content"].extend(blocks)
        else:
            messages.append({"role": role, "content": blocks})
    request = {"modelId": model_id, "messages": messages,
               "inferenceConfig": {"maxTokens": min(int(body.get("max_tokens", 32000)), 131072)}}
    system = body.get("system")
    if system:
        text = system if isinstance(system, str) else "\n\n".join(b["text"] for b in system if b.get("text"))
        request["system"] = [{"text": text}]
    if body.get("stop_sequences"):
        request["inferenceConfig"]["stopSequences"] = body["stop_sequences"]
    if body.get("tools"):
        tools = [{"toolSpec": {"name": t["name"], "description": t.get("description") or t["name"],
                               "inputSchema": {"json": t["input_schema"]}}} for t in body["tools"] if "input_schema" in t]
        config = {"tools": tools}
        choice = (body.get("tool_choice") or {"type": "auto"})["type"]
        if choice == "any":
            config["toolChoice"] = {"any": {}}
        elif choice == "tool":
            config["toolChoice"] = {"tool": {"name": body["tool_choice"]["name"]}}
        if choice != "none":
            request["toolConfig"] = config
    effort = (body.get("output_config") or {}).get("effort")
    if effort:
        request["additionalModelRequestFields"] = {"reasoning": {"effort": effort}}
    return request


###############################################################################
def anthropic_usage(u):
    return {"input_tokens": u.get("inputTokens", 0), "output_tokens": u.get("outputTokens", 0),
            "cache_read_input_tokens": u.get("cacheReadInputTokens", 0),
            "cache_creation_input_tokens": u.get("cacheWriteInputTokens", 0)}


###############################################################################
class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def reply_json(self, status, payload):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply_json(200, {"data": []})

    def do_HEAD(self):
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        length = int(self.headers.get("content-length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        if self.path.startswith("/v1/messages/count_tokens"):
            return self.reply_json(200, {"input_tokens": len(json.dumps(body)) // 4})
        if not self.path.startswith("/v1/messages"):
            return self.reply_json(404, {"type": "error", "error": {"type": "not_found_error", "message": self.path}})
        model = body.get("model", "")
        started = time.time()
        record = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "model": model,
                  "effort": (body.get("output_config") or {}).get("effort"), "max_tokens": body.get("max_tokens"),
                  "thinking": body.get("thinking"), "n_messages": len(body.get("messages", [])),
                  "shape": [(m["role"], [b.get("type") for b in m["content"]] if isinstance(m["content"], list) else "str")
                            for m in body.get("messages", [])][-3:]}
        try:
            request = converse_request(body, model)
        except Exception as error:
            return self.reply_json(400, {"type": "error", "error": {"type": "invalid_request_error", "message": repr(error)}})
        # Non-streaming Converse: ConverseStream for Ergo sometimes stalls for good after the model has finished
        # (CloudWatch shows the invocation complete; the event stream never delivers messageStop).
        result = queue.Queue()

        def call():
            try:
                result.put(("ok", CLIENT.converse(**request)))
            except Exception as error:
                result.put(("error", error))

        threading.Thread(target=call, daemon=True).start()
        message_id = "msg_" + uuid.uuid4().hex
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        client_gone = []

        def emit(name, payload):
            # If Claude Code hangs up, still log the usage (and its cost) when Bedrock answers.
            if client_gone:
                return
            try:
                self.wfile.write(("event: %s\ndata: %s\n\n" % (name, json.dumps(payload))).encode())
                self.wfile.flush()
            except OSError as gone:
                client_gone.append(repr(gone))

        emit("message_start", {"type": "message_start", "message": {
            "id": message_id, "type": "message", "role": "assistant", "model": model, "content": [],
            "stop_reason": None, "stop_sequence": None, "usage": anthropic_usage({})}})
        while True:
            try:
                kind, response = result.get(timeout=PING_SECONDS)
                break
            except queue.Empty:
                emit("ping", {"type": "ping"})
        record["seconds"] = round(time.time() - started, 1)
        if client_gone:
            record["client_gone"] = client_gone[0]
        if kind == "error":
            record["error"] = repr(response)[:2000]
            log_usage(record)
            sys.stderr.write("%s %s error %s\n" % (time.strftime("%H:%M:%S"), message_id[-8:], repr(response)[:300]))
            emit("error", {"type": "error", "error": {"type": "overloaded_error" if "Throttl" in repr(response) else "api_error",
                                                     "message": repr(response)[:2000]}})
            return
        usage = response.get("usage", {})
        stop_reason = response.get("stopReason")
        content = response["output"]["message"]["content"]
        kinds = []
        for index, block in enumerate(content):
            if "reasoningContent" in block:
                rc = block["reasoningContent"]
                if "redactedContent" in rc:
                    kinds.append("redacted_thinking")
                    emit("content_block_start", {"type": "content_block_start", "index": index, "content_block": {
                        "type": "redacted_thinking", "data": base64.b64encode(rc["redactedContent"]).decode()}})
                else:
                    rt = rc.get("reasoningText", {})
                    kinds.append("thinking")
                    emit("content_block_start", {"type": "content_block_start", "index": index,
                                                 "content_block": {"type": "thinking", "thinking": "", "signature": ""}})
                    emit("content_block_delta", {"type": "content_block_delta", "index": index,
                                                 "delta": {"type": "thinking_delta", "thinking": rt.get("text", "")}})
                    emit("content_block_delta", {"type": "content_block_delta", "index": index,
                                                 "delta": {"type": "signature_delta", "signature": rt.get("signature", "")}})
            elif "toolUse" in block:
                tu = block["toolUse"]
                kinds.append("tool_use")
                emit("content_block_start", {"type": "content_block_start", "index": index, "content_block": {
                    "type": "tool_use", "id": tu["toolUseId"], "name": tu["name"], "input": {}}})
                emit("content_block_delta", {"type": "content_block_delta", "index": index,
                                             "delta": {"type": "input_json_delta", "partial_json": json.dumps(tu["input"])}})
            elif "text" in block:
                kinds.append("text")
                emit("content_block_start", {"type": "content_block_start", "index": index,
                                             "content_block": {"type": "text", "text": ""}})
                emit("content_block_delta", {"type": "content_block_delta", "index": index,
                                             "delta": {"type": "text_delta", "text": block["text"]}})
            else:
                kinds.append("unknown:%s" % list(block))
                emit("content_block_start", {"type": "content_block_start", "index": index,
                                             "content_block": {"type": "text", "text": ""}})
            emit("content_block_stop", {"type": "content_block_stop", "index": index})
        record.update({"message_id": message_id, "request_id": response["ResponseMetadata"].get("RequestId"),
                       "stop_reason": stop_reason, "usage": usage, "metrics": response.get("metrics"), "blocks": kinds})
        log_usage(record)
        sys.stderr.write("%s %s %s %s out=%s +%.1fs\n" % (time.strftime("%H:%M:%S"), message_id[-8:], stop_reason, kinds,
                                                        usage.get("outputTokens"), time.time() - started))
        emit("message_delta", {"type": "message_delta",
                               "delta": {"stop_reason": STOP_REASONS.get(stop_reason, "end_turn"), "stop_sequence": None},
                               "usage": anthropic_usage(usage)})
        emit("message_stop", {"type": "message_stop"})

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s %s\n" % (time.strftime("%H:%M:%S"), self.command, self.path))


###############################################################################
def main():
    global USAGE_LOG, CLIENT
    port = int(sys.argv[1])
    USAGE_LOG = sys.argv[2]
    region = sys.argv[3] if len(sys.argv) > 3 else "us-east-1"
    CLIENT = boto3.client("bedrock-runtime", region_name=region,
                          config=Config(read_timeout=3600, connect_timeout=30, retries={"max_attempts": 4, "mode": "adaptive"}))
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
