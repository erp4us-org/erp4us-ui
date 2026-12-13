"""Rehearse the UI against the exact Registry/Master Data source pin."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4


BACKEND_SHA = "59cc4c09d69b53f4babec2e715a2dd894c76a341"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mongo_port", type=int, help="Disposable loopback replica set port")
    args = parser.parse_args()
    if not 1 <= args.mongo_port <= 65535:
        parser.error("mongo_port must be a valid TCP port")
    if subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip() != BACKEND_SHA:
        parser.error(f"Run from the pinned Backend checkout {BACKEND_SHA}")
    subprocess.run(["git", "diff", "--quiet", "HEAD", "--"], check=True)
    sys.path.insert(0, str(Path("tests/integration").resolve()))
    import identity_fixture as identity
    from observer_registry import call, master_data, registry, setup

    uri = f"mongodb://127.0.0.1:{args.mongo_port}/?directConnection=true&serverSelectionTimeoutMS=5000"
    ui = Path(__file__).resolve().parents[2]
    suffix = uuid4().hex[:8].upper()
    query = f"Evidence rehearsal motor {suffix}"
    sku = f"UI-EVIDENCE-MOTOR-{suffix}"
    with TemporaryDirectory() as directory:
        temporary = Path(directory)
        env = setup(temporary, uri)
        policy_path = Path(env["ERP4US_IDENTITY_POLICY"])
        policy = json.loads(policy_path.read_text())
        scope = (identity.TENANT, identity.ORGANIZATION)
        sibling = (identity.TENANT, identity.OTHER_ORGANIZATION)
        policy["principals"]["synthetic-writer"]["grants"] = [
            identity.grant(*scope, "read", "register", "rename"),
            identity.grant(*sibling, "read", "register"),
        ]
        policy["principals"]["synthetic-reader"]["grants"] = [identity.grant(*scope, "read")]
        policy_path.write_text(json.dumps(policy), encoding="utf-8")
        with master_data(env, uri) as owner:
            _, article = call(owner, (201,), "/v1/articles:register", body={"sku": sku, "name": query})
            _, hidden = call(
                owner, (201,), "/v1/articles:register", organization=sibling[1],
                body={"sku": f"UI-EVIDENCE-HIDDEN-{suffix}", "name": query},
            )
            config = temporary / "workspace.json"
            config.write_text(json.dumps({
                "master_data": f"127.0.0.1:{owner}",
                "inventory": "127.0.0.1:9",  # Required by Registry config; unused here.
            }), encoding="utf-8")
            fixture = temporary / "retrieval.json"

            def row(candidate):
                return {
                    "query": query, "reader": identity.ACTOR,
                    "candidate": {"article_id": candidate["id"], "revision": candidate["revision"]},
                }

            fixture.write_text(json.dumps({
                "tenant": scope[0], "organization": scope[1], "actor": identity.ACTOR,
                "catalog": {"state": "ready", "rows": [row(article), row(hidden)]},
            }), encoding="utf-8")
            with registry(env | {
                "ERP4US_WORKSPACE_INTENT_CONFIG": str(config),
                "ERP4US_ARTICLE_RETRIEVAL_FIXTURE": str(fixture),
            }) as (port, _):
                subprocess.run(
                    ["npm", "run", "test:e2e", "--", "tests/workspace-article-evidence-live.spec.ts",
                     "--workers", "1", "--output", "test-results/workspace-article-evidence-live"],
                    cwd=ui, check=True, timeout=180,
                    env=os.environ | {
                        "ERP4US_PORT": str(owner),
                        "ERP4US_WORKSPACE_REGISTRY_PORT": str(port),
                        "ERP4US_ARTICLE_EVIDENCE_FIXTURE": json.dumps({
                            "backendSha": BACKEND_SHA, "id": article["id"], "hiddenId": hidden["id"],
                            "query": query, "sku": sku, "tenant": scope[0], "organization": scope[1],
                            "otherOrganization": sibling[1],
                            "actor": identity.token(),
                            "reader": identity.token(subject="synthetic-reader"),
                            "denied": identity.token(subject="synthetic-editor"),
                        }),
                    },
                )


if __name__ == "__main__":
    main()
