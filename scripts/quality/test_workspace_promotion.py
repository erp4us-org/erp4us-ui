"""Synthetic transfer and fail-closed checks. No registry or credentials are used."""

import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import workspace_oci as promotion


def describe(data):
    return {"digest": f"sha256:{hashlib.sha256(data).hexdigest()}", "size": len(data)}


class WorkspacePromotionTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.archive = self.root / "source.tar"
        self.layout = self.root / "oci"
        config, layer = b'{"os":"linux","architecture":"amd64"}', b"synthetic layer"
        self.config, self.layer = describe(config), describe(layer)
        manifest = json.dumps({
            "schemaVersion": 2, "mediaType": promotion.MANIFEST_TYPE,
            "config": self.config, "layers": [self.layer],
        }, indent=2).encode()
        self.image = {
            "manifest_digest": describe(manifest)["digest"], "config_digest": self.config["digest"],
        }
        with tarfile.open(self.archive, "w") as archive:
            for content in (config, layer, manifest):
                item = tarfile.TarInfo(promotion.blob_path(describe(content)["digest"]).as_posix())
                item.size = len(content)
                archive.addfile(item, io.BytesIO(content))

    def test_selected_manifest_and_all_blobs_keep_their_bytes(self):
        promotion.stage_image(self.archive, self.layout, self.image)
        promotion.verify_layout(self.layout, self.image)

    def test_readback_rejects_rewritten_manifest_config_or_layer(self):
        promotion.stage_image(self.archive, self.layout, self.image)
        for digest in (self.image["manifest_digest"], self.config["digest"], self.layer["digest"]):
            with self.subTest(digest=digest):
                path = self.layout / promotion.blob_path(digest)
                original = path.read_bytes()
                path.write_bytes(original + b"\n")
                with self.assertRaisesRegex(ValueError, "differs from its descriptor"):
                    promotion.verify_layout(self.layout, self.image)
                path.write_bytes(original)

    def test_stage_rejects_a_mismatched_reviewed_config(self):
        wrong = self.image | {"config_digest": "sha256:" + "0" * 64}
        with self.assertRaisesRegex(ValueError, "config descriptor"):
            promotion.stage_image(self.archive, self.layout, wrong)

    def test_only_a_not_found_response_allows_a_copy(self):
        for returncode, error, expected in (
            (0, "", "already exists"),
            (1, "failed to request manifest head candidate: unauthorized", "Could not establish"),
            (1, "failed to request manifest head candidate: request failed: unexpected HTTP status: 500",
             "Could not establish"),
            (1, "failed to request manifest head candidate: unauthorized\n"
                "failed to request manifest head candidate: request failed: not found [http 404]: ",
             "Could not establish"),
            (1, "failed to request manifest head candidate: request failed: not found [http 404]: ", None),
        ):
            result = subprocess.CompletedProcess([], returncode, "", error)
            with self.subTest(error=error), patch.object(promotion.subprocess, "run", return_value=result):
                if expected:
                    with self.assertRaisesRegex(ValueError, expected):
                        promotion.require_unused_tag("candidate")
                else:
                    promotion.require_unused_tag("candidate")

    def test_freshness_rejects_expired_or_changed_evidence(self):
        artifact = {
            "id": 1, "name": "candidate", "digest": "sha256:" + "1" * 64, "expires_at": "2099-01-01T00:00:00Z",
        }
        for changes in ({"expired": True}, {"digest": "changed"}, {"name": "different"}):
            with self.subTest(changes=changes):
                observed = artifact | {"expired": False} | changes
                with patch.object(promotion.subprocess, "check_output", return_value=json.dumps(observed)):
                    with self.assertRaisesRegex(ValueError, "expired or has changed"):
                        promotion.require_fresh({"candidate": artifact, "original_artifacts": {}})
        stale = artifact | {"expires_at": "2000-01-01T00:00:00Z"}
        with patch.object(promotion.subprocess, "check_output",
                          return_value=json.dumps(stale | {"expired": False})):
            with self.assertRaisesRegex(ValueError, "expired or has changed"):
                promotion.require_fresh({"candidate": stale, "original_artifacts": {}})


if __name__ == "__main__":
    unittest.main()
