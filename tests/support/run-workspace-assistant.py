"""Join the running disposable Master Data owner to Registry and a free loopback model."""

from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread


@contextmanager
def mock_model():
    calls = []

    class Model(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):
            assert self.path == "/v1/chat/completions"
            assert self.headers.get("Authorization") is None
            assert not any(name.lower().startswith("x-erp4us-") for name in self.headers)
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["model"] == "workspace-browser-mock"
            system, user = body["messages"]
            assert "article_search" in system["content"]
            prompt = json.loads(user["content"])
            assert prompt["question"] == "Which parts mention DeskProof motor?"
            results = prompt["tool_results"]
            calls.append(bool(results))
            if not results:
                decision = {
                    "action": "call_tool",
                    "tool": "article_search",
                    "arguments": {"query": "DeskProof motor"},
                }
            else:
                match, = results[0]["data"]["matches"]
                assert match["sku"] == "UI-ASSIST-MOTOR"
                assert match["name"] == "DeskProof motor"
                assert not {"tenant_id", "organization_id", "created_by"} & match.keys()
                decision = {
                    "action": "final",
                    "answer": f'{match["sku"]} is {match["name"]}.',
                    "evidence": [1],
                }
            reply = json.dumps({"choices": [{
                "message": {"role": "assistant", "content": json.dumps(decision)},
                "finish_reason": "stop",
            }]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)

    with ThreadingHTTPServer(("127.0.0.1", 0), Model) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            yield server.server_port, calls
        finally:
            server.shutdown()
            thread.join()


def main():
    sys.path.insert(0, str(Path("tests/integration").resolve()))
    from fixture_mongo import fixture_replica_set
    from identity_fixture import DIRECTORY, ORGANIZATION, TENANT
    from observer_registry import registry, setup

    auth = DIRECTORY.resolve()
    ui = Path(__file__).resolve().parents[2]
    with TemporaryDirectory() as directory, fixture_replica_set("registry") as (mongo_uri, _, _), mock_model() as (model, calls):
        temporary = Path(directory)
        env = setup(temporary, mongo_uri)
        config = temporary / "workspace.json"
        config.write_text(json.dumps({
            "master_data": "127.0.0.1:8080",
            "inventory": "127.0.0.1:8093",
            "model": {
                "scope": {"tenant": TENANT, "organization": ORGANIZATION},
                "egress": "loopback_no_upstream",
                "calls_per_minute": 12,
                "routes": {"assistant": "mock"},
                "profiles": {"mock": {
                    "capability": "text",
                    "openai": {
                        "endpoint": f"127.0.0.1:{model}",
                        "model": "workspace-browser-mock",
                        # Match the pinned Backend assistant fixture. Registry
                        # reserves input and output ceilings for each model call.
                        "max_input_tokens": 1024,
                    },
                    "json_mode": True,
                    "cost": "free",
                }},
                "assistant": {},
                "budget": {"monthly_limit_micro_eur": 20_000_000, "public_demo": True},
            },
        }), encoding="utf-8")
        with registry(env | {
            "ERP4US_IDENTITY_POLICY": str(auth / "identity-policy.json"),
            "ERP4US_ISSUER_JWKS": str(auth / "issuer-jwks.json"),
            "ERP4US_WORKSPACE_INTENT_CONFIG": str(config),
        }) as (port, _):
            subprocess.run(
                ["npm", "run", "test:e2e", "--", "tests/workspace-assistant-live.spec.ts",
                 "--output", "test-results/workspace-assistant-live"],
                cwd=ui, check=True, timeout=180,
                env=os.environ | {
                    "ERP4US_WORKSPACE_REGISTRY_PORT": str(port),
                    "ERP4US_WORKSPACE_ASSISTANT_E2E": "1",
                },
            )
        # The desktop and the phone ask once each; the other company and the denied role never reach it.
        assert calls == [False, True] * 2, "Only the authorized open questions may reach the local model"


if __name__ == "__main__":
    main()
