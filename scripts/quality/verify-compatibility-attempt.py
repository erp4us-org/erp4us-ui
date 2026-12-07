"""Require direct Actions job evidence before qualifying a runtime candidate."""

import json
import sys


# These are the display names in the backend compatibility workflow's job graph.
REQUIRED_JOBS = (
    "runtime-image",
    "runtime-verification",
    "Backend image (master-data)",
    "Backend image (article-delivery)",
    "Backend image (manufacturing)",
    "Backend image (diagnostics)",
    "Backend image (sales)",
    "Backend image (inventory)",
    "Backend image (procurement)",
    "manufacturing-sales-procurement (source)",
    "manufacturing-sales-procurement (static-runtime)",
    "real-oidc (source)",
    "real-oidc (static-runtime)",
)


def verify_attempt(pages, run_id, attempt):
    """Reject missing, inherited, ambiguous or unsuccessful required jobs."""
    jobs = [job for page in pages for job in page["jobs"]]
    invalid = []
    for name in REQUIRED_JOBS:
        matches = [job for job in jobs if job["name"] == name]
        if len(matches) != 1 or any(
            matches[0].get(field) != expected
            for field, expected in (
                ("run_id", run_id),
                ("run_attempt", attempt),
                ("status", "completed"),
                ("conclusion", "success"),
            )
        ):
            invalid.append(name)
    if invalid:
        raise ValueError(f"Missing or invalid job evidence: {', '.join(invalid)}.")


if __name__ == "__main__":
    try:
        verify_attempt(json.load(sys.stdin), int(sys.argv[1]), int(sys.argv[2]))
    except (ValueError, KeyError, TypeError) as error:
        sys.exit(f"Compatibility attempt cannot be qualified. {error} Select 'Re-run all jobs'.")
