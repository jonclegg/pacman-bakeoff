import http.client
import http.server
import json
import sys

UPSTREAM_HOST = "openrouter.ai"
UPSTREAM_PREFIX = "/api"
PROVIDERS_BY_VENDOR = {
    "z-ai": ["z-ai"],
    "deepseek": ["fireworks", "together"],
    "moonshotai": ["moonshotai"],
    "minimax": ["minimax"],
    "qwen": ["alibaba"],
    "meta": ["fireworks", "together"],
    "reflection": ["nebius"],
    "inception": ["inception"],
    "recursive": ["recursive"],
    "mistralai": ["mistral", "mistral/zdr", "mistral/eu"],
    "anthropic": ["anthropic"],
    "tencent": ["tencent"],
    "google": ["Google"],
}
# Endpoint tags, for models whose pinned provider also serves a pricier priority tier under the same id.
PROVIDERS_BY_MODEL = {
    "anthropic/claude-opus-5.6": ["anthropic"],
    "anthropic/claude-sonnet-5.6": ["anthropic"],
    "deepseek/deepseek-v4.1-flash-1214": ["cloudflare"],
    "google/gemini-helium": ["google-ai-studio"],
    "meta/muse-glimmer-1.5": ["deepinfra/fp4"],
    "meta/muse-ember-1.1:free": ["meta"],
    "mistralai/mistral-5-flash": ["mistral/zdr"],
    "moonshotai/kimi-k3.1-pro": ["moonshotai/mxfp4"],
    "moonshotai/kimi-k3.2-flash": ["moonshotai"],
}
HOP_HEADERS = {"host", "content-length", "connection", "transfer-encoding", "accept-encoding"}


###############################################################################
def pin_provider(body):
    payload = json.loads(body)
    model = payload["model"]
    order = PROVIDERS_BY_MODEL[model] if model in PROVIDERS_BY_MODEL else PROVIDERS_BY_VENDOR[model.split("/")[0]]
    payload["provider"] = {"order": order, "allow_fallbacks": False}
    sys.stderr.write("REQ %s thinking=%s output_config=%s max_tokens=%s\n" % (
        model, json.dumps(payload.get("thinking")), json.dumps(payload.get("output_config")), payload.get("max_tokens")))
    return json.dumps(payload).encode()


###############################################################################
class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def forward(self):
        length = int(self.headers.get("content-length", 0))
        body = self.rfile.read(length) if length else None
        if body and self.path.startswith("/v1/messages") and not self.path.startswith("/v1/messages/count_tokens"):
            body = pin_provider(body)
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_HEADERS}
        if body is not None:
            headers["Content-Length"] = str(len(body))
        upstream = http.client.HTTPSConnection(UPSTREAM_HOST, timeout=600)
        upstream.request(self.command, UPSTREAM_PREFIX + self.path, body=body, headers=headers)
        resp = upstream.getresponse()
        sys.stderr.write("%s %s %s\n" % (resp.status, self.path, resp.getheader("x-generation-id")))
        self.send_response(resp.status)
        for k, v in resp.getheaders():
            if k.lower() not in HOP_HEADERS:
                self.send_header(k, v)
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        while True:
            chunk = resp.read1(65536)
            if not chunk:
                break
            self.wfile.write(chunk)
            self.wfile.flush()
        upstream.close()

    def do_POST(self):
        self.forward()

    def do_GET(self):
        self.forward()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.command, self.path))


###############################################################################
def main():
    port = int(sys.argv[1])
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
