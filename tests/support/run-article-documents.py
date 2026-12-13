"""Rehearse the Article browser journey with the pinned Documents owner fixtures."""

import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4


def main():
    sys.path.insert(0, str(Path("tests/integration").resolve()))
    import identity_fixture as identity
    from article_pim import Client, master_data, register
    from documents import Docs, article_owner, documents
    from fixture_mongo import fixture_replica_databases
    from fixture_s3 import fixture_s3

    ui = Path(__file__).resolve().parents[2]
    with TemporaryDirectory() as directory, fixture_s3("browser-documents") as storage, \
            fixture_replica_databases({"master_data": "master_data", "documents": "documents"}) as (uris, _, _):
        identity.DIRECTORY = Path(directory) / "identity"
        identity.KEY = identity.DIRECTORY / "issuer-test.key"
        identity.initialize()
        suffix = uuid4().hex[:8].upper()
        with master_data(uris["master_data"], directory, log="master-data.log") as master_data_port:
            article = register(Client(master_data_port), f"UI-DOC-{suffix}", f"Servo motor {suffix}")
            with documents(uris["documents"], directory, storage, article_owner(master_data_port),
                           log="documents.log", upload_ttl=900) as port:
                assert Docs(port).client("GET", "/health/ready", scope=None, bearer=False)[0] == 204
                subprocess.run(
                    ["npm", "run", "test:e2e", "--", "tests/article-documents-live.spec.ts",
                     "--output", "test-results/article-documents-live"],
                    cwd=ui, check=True, timeout=180,
                    env=os.environ | {
                        "ERP4US_PORT": str(master_data_port),
                        "ERP4US_DOCUMENTS_PORT": str(port),
                        "ERP4US_DOCUMENTS_FIXTURE_IDENTITY": str(identity.DIRECTORY),
                        "ERP4US_DOCUMENTS_FIXTURE_ARTICLE": json.dumps(article),
                    },
                )


if __name__ == "__main__":
    main()
