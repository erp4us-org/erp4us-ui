"""Export the deterministic Backend #340 assembly result, not a live capture."""

from dataclasses import asdict
from datetime import datetime
import json
from pathlib import Path
import subprocess
import sys
from uuid import UUID


BACKEND_REVISION = "7271b9d46e9e857fdbc84293a20a8932782f0750"


def encode_source_value(value):
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    raise TypeError(f"Unexpected owner value: {type(value).__name__}")


def main():
    checkout = Path(sys.argv[1]).resolve()
    revision = subprocess.check_output(
        ["git", "-C", str(checkout), "rev-parse", "HEAD"], text=True
    ).strip()
    if revision != BACKEND_REVISION:
        raise SystemExit(f"Use Backend {BACKEND_REVISION}")

    sys.path.insert(0, str(checkout / "tests/contracts/cost_forecast"))
    from test_owner_assembly import IssuedLineAssemblyTest

    case = IssuedLineAssemblyTest("test_replay_preserves_only_exact_issued_evidence")
    case.setUp()
    case.test_replay_preserves_only_exact_issued_evidence()
    print(json.dumps({
        "fixture_version": 1,
        "backend_revision": BACKEND_REVISION,
        "assembly": asdict(case.assemble()),
    }, indent=2, default=encode_source_value))


if __name__ == "__main__":
    main()
