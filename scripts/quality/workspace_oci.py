"""Transfer and read back the exact Workspace platform manifest and its blobs."""

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory


MANIFEST_TYPE = "application/vnd.oci.image.manifest.v1+json"
DESTINATION = "ghcr.io/erp4us-org/workspace-ui"
API = "repos/erp4us-org/erp4us-ui/actions"


def promotion_tag(source):
    tag = f"dev-{source['commit']}-{source['run_id']}-{source['run_attempt']}"
    if not re.fullmatch(r"dev-[a-f0-9]{40}-[1-9][0-9]*-[1-9][0-9]*", tag):
        raise ValueError("Invalid Workspace source for promotion tag")
    return f"{DESTINATION}:{tag}"


def require_current_attempt(run, attempt):
    observed = json.loads(subprocess.check_output(["gh", "api", f"{API}/runs/{run}"]))
    expected = {"id": run, "run_attempt": attempt, "status": "completed", "conclusion": "success"}
    if any(observed.get(key) != value for key, value in expected.items()):
        raise ValueError(f"Run {run}/{attempt} is not the current successful attempt")


def blob_path(digest):
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
        raise ValueError("Invalid OCI SHA-256 digest")
    return Path("blobs/sha256") / digest.removeprefix("sha256:")


def identity(stream):
    return f"sha256:{hashlib.file_digest(stream, 'sha256').hexdigest()}"


def check_blob(path, descriptor):
    with path.open("rb") as stream:
        if path.stat().st_size != descriptor["size"] or identity(stream) != descriptor["digest"]:
            raise ValueError(f"OCI blob differs from its descriptor: {path.name}")


def descriptors(manifest, image):
    if (manifest["schemaVersion"] != 2 or manifest["mediaType"] != MANIFEST_TYPE
            or manifest["config"]["digest"] != image["config_digest"]):
        raise ValueError("Unexpected OCI platform manifest or config descriptor")
    return [manifest["config"], *manifest["layers"]]


def stage_image(archive_path, layout, image):
    """Write a single-platform OCI layout without re-encoding any manifest or blob."""
    digest = image["manifest_digest"]
    manifest_path = blob_path(digest)
    (layout / manifest_path.parent).mkdir(parents=True)
    with tarfile.open(archive_path, "r:") as archive:
        def copy_blob(relative):
            member = archive.getmember(relative.as_posix())
            if not member.isfile():
                raise ValueError(f"Expected regular OCI blob: {relative}")
            with archive.extractfile(member) as source, (layout / relative).open("wb") as target:
                shutil.copyfileobj(source, target)

        copy_blob(manifest_path)
        manifest_bytes = (layout / manifest_path).read_bytes()
        if f"sha256:{hashlib.sha256(manifest_bytes).hexdigest()}" != digest:
            raise ValueError("OCI manifest digest mismatch")
        for descriptor in descriptors(json.loads(manifest_bytes), image):
            path = blob_path(descriptor["digest"])
            copy_blob(path)
            check_blob(layout / path, descriptor)

    (layout / "oci-layout").write_text('{"imageLayoutVersion":"1.0.0"}\n')
    (layout / "index.json").write_text(json.dumps({
        "schemaVersion": 2,
        "manifests": [{
            "mediaType": MANIFEST_TYPE, "digest": digest, "size": len(manifest_bytes),
            "platform": {"os": "linux", "architecture": "amd64"},
            "annotations": {"org.opencontainers.image.ref.name": "candidate"},
        }],
    }))


def verify_layout(layout, image):
    index = json.loads((layout / "index.json").read_bytes())
    manifest, = index["manifests"]
    if manifest["digest"] != image["manifest_digest"] or manifest["mediaType"] != MANIFEST_TYPE:
        raise ValueError("Transferred manifest descriptor differs from the qualified image")
    path = layout / blob_path(manifest["digest"])
    check_blob(path, manifest)
    for descriptor in descriptors(json.loads(path.read_bytes()), image):
        check_blob(layout / blob_path(descriptor["digest"]), descriptor)


def require_fresh(preflight):
    now = datetime.now(timezone.utc)
    for artifact in (preflight["candidate"], *preflight["original_artifacts"].values()):
        id_ = artifact["id"]
        if type(id_) is not int or id_ < 1:
            raise ValueError("Invalid evidence artifact ID")
        observed = json.loads(subprocess.check_output(["gh", "api", f"{API}/artifacts/{id_}"]))
        if (observed["expired"] is not False
                or any(observed[key] != artifact[key] for key in ("id", "name", "digest", "expires_at"))
                or now >= datetime.fromisoformat(artifact["expires_at"])):
            raise ValueError(f"Evidence artifact {id_} is expired or has changed")


def require_unused_tag(tag):
    result = subprocess.run(
        ["regctl", "manifest", "head", "--require-digest", tag],
        capture_output=True, text=True, check=False,
    )
    if result.returncode == 0:
        raise ValueError(f"Promotion tag already exists: {tag}")
    # Match the pinned client's HTTP status, not registry-supplied response text.
    missing = f"failed to request manifest head {tag}: request failed: not found [http 404]:"
    if not result.stderr.partition("\n")[0].startswith(missing):
        raise ValueError(f"Could not establish that promotion tag is unused: {tag}")


def transfer(bundle, publish, approved_handoff=""):
    evidence = bundle / "evidence"
    preflight_bytes = (evidence / "preflight.json").read_bytes()
    preflight_digest = hashlib.sha256(preflight_bytes).hexdigest()
    if publish and approved_handoff != f"sha256:{preflight_digest}":
        raise ValueError("Staging does not match the reviewed dry-run preflight digest")
    preflight = json.loads(preflight_bytes)
    image = preflight["image"]
    layout = bundle / "oci"
    verify_layout(layout, image)
    source = f"ocidir://{layout}:candidate"
    tag = preflight["tag_reference"]
    immutable = preflight["expected_reference"]
    if (tag != promotion_tag(preflight["candidate"]["source"])
            or immutable != f"{DESTINATION}@{image['manifest_digest']}"):
        raise ValueError("Unexpected Workspace promotion destination")
    filename = "publication.json" if publish else "dry-run.json"
    if (evidence / filename).exists():
        raise ValueError("This bundle already has a transfer receipt")
    with TemporaryDirectory(prefix="workspace-readback-") as directory:
        scratch = Path(directory)
        copied = scratch / "copy"
        if publish:
            candidate = preflight["candidate"]["source"]
            require_current_attempt(int(candidate["run_id"]), int(candidate["run_attempt"]))
            quality = preflight["quality"]
            require_current_attempt(quality["run_id"], quality["run_attempt"])
            require_fresh(preflight)
            require_unused_tag(tag)
            subprocess.run(["regctl", "image", "copy", source, tag], check=True)
            reported = subprocess.check_output(
                ["regctl", "manifest", "head", "--require-digest", tag], text=True,
            )
            if reported.strip() != image["manifest_digest"]:
                raise ValueError("Registry tag does not resolve to the qualified manifest")
            source = immutable
        subprocess.run(["regctl", "image", "copy", source, f"ocidir://{copied}:readback"], check=True)
        verify_layout(copied, image)

    record = {
        "schema_version": 1,
        "disposition": "registry-readback-verified" if publish else "local-transfer-verified",
        "preflight_sha256": preflight_digest,
        "manifest_digest": image["manifest_digest"],
        "config_digest": image["config_digest"],
    }
    if publish:
        record.update({
            "reference": immutable, "tag_reference": tag,
            "workflow_sha": os.environ["GITHUB_SHA"],
            "workflow_run": (
                f"https://github.com/{os.environ['GITHUB_REPOSITORY']}/actions/runs/"
                f"{os.environ['GITHUB_RUN_ID']}/attempts/{os.environ['GITHUB_RUN_ATTEMPT']}"
            ),
        })
    with (evidence / filename).open("x") as stream:
        json.dump(record, stream, indent=2)
        stream.write("\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--publish", action="store_true")
    parser.add_argument("--approved-handoff", default="")
    args = parser.parse_args()
    transfer(args.bundle, args.publish, args.approved_handoff)
