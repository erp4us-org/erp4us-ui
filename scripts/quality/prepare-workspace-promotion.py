"""Verify the reviewed main candidate with the pinned backend's offline verifier."""

import argparse
from datetime import datetime, timezone
from importlib import import_module
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from workspace_oci import DESTINATION, promotion_tag, require_current_attempt, stage_image


REPOSITORY = "erp4us-org/erp4us-ui"
BACKEND_REPOSITORY = "erp4us-org/erp4us"
API = f"repos/{REPOSITORY}/actions"


def api(path, *options):
    return subprocess.check_output(["gh", "api", f"{API}/{path}", *options])


def positive_id(value):
    if type(value) is not int or value < 1:
        raise ValueError("Expected a positive Actions ID or attempt")
    return value


def snapshot(path, output):
    output.write_bytes(api(path))
    return json.loads(output.read_bytes())


def download(id_, output):
    with output.open("xb") as stream:
        subprocess.run(["gh", "api", f"{API}/artifacts/{id_}/zip"], stdout=stream, check=True)


def jobs(run, attempt):
    pages = api(f"runs/{run}/attempts/{attempt}/jobs", "--paginate")
    return json.loads(subprocess.check_output(["jq", "--slurp", "[.[].jobs[]]"], input=pages))


def verify_quality_gate(review, compatibility_run, verifier):
    run, attempt = (positive_id(review[key]) for key in ("run_id", "run_attempt"))
    require_current_attempt(run, attempt)
    observed = json.loads(api(f"runs/{run}/attempts/{attempt}"))
    successful = {"status": "completed", "conclusion": "success"}
    verifier.require_fields(observed, successful | {
        "id": run, "run_attempt": attempt, "head_branch": "main",
        "event": "push", "head_sha": compatibility_run["head_sha"],
        "path": ".github/workflows/ci.yml",
    }, "UI CI run")
    for key in ("repository", "head_repository"):
        verifier.require_fields(observed[key], {
            "id": compatibility_run[key]["id"], "full_name": REPOSITORY,
        }, f"UI CI {key}")
    observed_jobs = jobs(run, attempt)
    qualified = {}
    for name in ("standalone", "pinned-article", "quality-gate"):
        matching = [job for job in observed_jobs if job["name"] == name]
        if len(matching) != 1:
            raise ValueError(f"Expected one UI CI job: {name}")
        verifier.require_fields(matching[0], successful | {
            "run_id": run, "run_attempt": attempt, "head_sha": observed["head_sha"],
        }, name)
        qualified[name] = matching[0]["id"]
    return {"run_id": run, "run_attempt": attempt, "jobs": qualified}


def producer_pin(commit, filename):
    # Read the workflow at the producer revision, not at the dispatch revision.
    raw = subprocess.check_output(
        ["git", "show", f"{commit}:.github/workflows/{filename}"], text=True,
    )
    pins = re.findall(r"^ +BACKEND_SHA: (.*)$", raw, re.MULTILINE)
    if len(pins) != 1 or not re.fullmatch(r"[a-f0-9]{40}", pins[0]):
        raise ValueError(f"Expected one exact backend pin in producer {filename}")
    return pins[0]


def verify_pin(commit, backend_pin, backend_root):
    if not isinstance(commit, str) or not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise ValueError("Expected an exact UI source revision")
    if subprocess.run(["git", "merge-base", "--is-ancestor", commit, "HEAD"], check=False).returncode:
        raise ValueError("UI source revision is not in the promotion checkout's main history")
    if producer_pin(commit, "backend-compatibility.yml") != backend_pin:
        raise ValueError("Selected backend does not match the producing compatibility workflow")
    head = subprocess.check_output(
        ["git", "-C", backend_root, "rev-parse", "--show-toplevel", "HEAD"], text=True,
    )
    if head.splitlines() != [str(backend_root.resolve()), backend_pin]:
        raise ValueError("Offline verifier checkout does not match the reviewed backend pin")
    return producer_pin(commit, "ci.yml")


def verify_original(kind, expected, verifier, work, candidate, run, producer, now):
    id_ = positive_id(expected["id"])
    attempt = run["run_attempt"]
    names = {"runtime": "ui-runtime-under-test", "scan": "ui-runtime-scan"}
    observed = snapshot(f"artifacts/{id_}", work / f"{kind}-artifact.json")
    verifier.require_fields(observed, {
        "id": id_, "name": f"{names[kind]}-attempt-{attempt}", "digest": expected["digest"],
        "expired": False,
    }, f"{kind} artifact")
    verifier.require_fields(observed["workflow_run"], {
        "id": run["id"], "head_sha": run["head_sha"], "head_branch": "main",
        "repository_id": run["repository"]["id"], "head_repository_id": run["repository"]["id"],
    }, f"{kind} artifact run")
    created = verifier.timestamp(observed["created_at"])
    if not (created <= now < verifier.timestamp(observed["expires_at"])
            and verifier.timestamp(producer["started_at"]) <= created
            <= verifier.timestamp(producer["completed_at"])):
        raise ValueError(f"{kind} artifact expired or outside its producing job")
    prefix = f"{kind}/"
    members = {name.removeprefix(prefix) for name in verifier.UI_MEMBERS if name.startswith(prefix)}
    original = work / f"{kind}.zip"
    download(id_, original)
    verifier.unpack(original, expected["digest"], members, work / kind)
    for name in members:
        if verifier.backend.checksum(work / kind / name) != verifier.backend.checksum(candidate / kind / name):
            raise ValueError(f"Candidate differs from the original {kind}/{name}")
    return {key: observed[key] for key in ("id", "name", "digest", "expires_at")}


def prepare(review_path, backend_root, output, work):
    # Authorize the verifier revision using trusted UI history before importing backend code.
    review_bytes = review_path.read_bytes()
    selection = json.loads(review_bytes)
    if selection["ui"]["event"] != "push":
        raise ValueError("Workspace selection requires a canonical main push")
    article_backend = verify_pin(selection["ui"]["commit"], selection["backend_sha"], backend_root)
    sys.path.append(str(backend_root.resolve() / "scripts/quality"))
    try:
        verifier = import_module("runtime_promotion")
    except ModuleNotFoundError as error:
        if error.name != "runtime_promotion":
            raise
        # Older reviewed backend pins expose the verifier through the CLI module.
        verifier = import_module("runtime-promotion")
    compatibility = import_module("verify-compatibility-attempt")
    review = json.loads(review_bytes, object_pairs_hook=verifier.unique_object)
    verifier.require_fields(review, {"schema_version": 1}, "Workspace review")
    ui = review["ui"]
    run, attempt, candidate_id = (positive_id(ui[key]) for key in ("run_id", "run_attempt", "artifact_id"))
    require_current_attempt(run, attempt)
    observed = snapshot(f"runs/{run}/attempts/{attempt}", work / "ui-run.json")
    observed_jobs = jobs(run, attempt)
    verifier.backend.write_json(work / "ui-jobs.json", observed_jobs)
    snapshot(f"artifacts/{candidate_id}", work / "ui-artifact.json")
    now = datetime.now(timezone.utc)
    source, artifact = verifier.verify_metadata("ui", ui, work, now)
    compatibility.verify_attempt([{"jobs": observed_jobs}], run, attempt)
    quality = verify_quality_gate(review["quality"], observed, verifier)
    quality["article_backend_commit"] = article_backend

    original_zip = work / "ui.zip"
    candidate = work / "candidate"
    download(candidate_id, original_zip)
    verifier.unpack(original_zip, artifact["digest"], verifier.UI_MEMBERS, candidate)
    image = verifier.verify_ui(candidate, source)
    if review["image"].keys() != {"manifest_digest", "config_digest"}:
        raise ValueError("Review must pin the manifest and config")
    verifier.require_fields(image, review["image"], "Reviewed image")
    producer_jobs = {job["name"]: job for job in observed_jobs}
    artifact["jobs"].update({name: producer_jobs[name]["id"] for name in compatibility.REQUIRED_JOBS})
    originals = {
        kind: verify_original(kind, review[kind], verifier, work, candidate, observed, producer_jobs[job], now)
        for kind, job in (("runtime", "runtime-image"), ("scan", "runtime-verification"))
    }
    output.mkdir()
    stage_image(candidate / image["archive"], output / "oci", image)
    evidence = output / "evidence"
    for name in sorted(verifier.UI_MEMBERS - {image["archive"]}):
        target = evidence / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(candidate / name, target)
    (evidence / "review.json").write_bytes(review_bytes)
    verifier.backend.write_json(evidence / "preflight.json", {
        "schema_version": 1,
        "disposition": "preflight-only",
        "review_sha256": verifier.backend.checksum(evidence / "review.json"),
        "candidate": artifact,
        "original_artifacts": originals,
        "quality": quality,
        "compatibility_backend": {"repository": BACKEND_REPOSITORY, "commit": review["backend_sha"]},
        "image": image,
        "tag_reference": promotion_tag(source),
        "expected_reference": f"{DESTINATION}@{image['manifest_digest']}",
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--backend-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    with TemporaryDirectory(prefix="workspace-promotion-") as work:
        prepare(args.review, args.backend_root, args.output, Path(work))


if __name__ == "__main__":
    main()
