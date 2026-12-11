"""Synthetic transfer and fail-closed checks. No registry or credentials are used."""

import hashlib
from importlib import import_module
import io
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import workspace_oci as promotion


preparation = import_module("prepare-workspace-promotion")


def describe(data):
    return {"digest": f"sha256:{hashlib.sha256(data).hexdigest()}", "size": len(data)}


class WorkspaceSelectionTest(unittest.TestCase):
    def test_candidate_selection_rejects_non_push_before_loading_the_backend_verifier(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            review = root / "review.json"
            for event in ("pull_request", "workflow_dispatch"):
                with self.subTest(event=event), patch.object(preparation, "import_module") as load:
                    review.write_text(json.dumps({"ui": {"event": event}}))
                    with self.assertRaisesRegex(ValueError, "requires a canonical main push"):
                        preparation.prepare(review, root, root / "output", root)
                    load.assert_not_called()

    def test_quality_must_be_a_canonical_push_of_the_exact_workspace_revision(self):
        repository = {"id": 7, "full_name": preparation.REPOSITORY}
        run = {
            "id": 1, "run_attempt": 2, "status": "completed", "conclusion": "success",
            "event": "push", "head_sha": "a" * 40, "head_branch": "main",
            "repository": repository, "head_repository": repository, "path": ".github/workflows/ci.yml",
        }

        def require_fields(observed, expected, subject):
            if any(observed.get(key) != value for key, value in expected.items()):
                raise ValueError(f"Unexpected {subject}")

        jobs = [run | {"name": name, "run_id": 1} for name in ("standalone", "pinned-article", "quality-gate")]
        selection = {"run_id": 1, "run_attempt": 2}
        verifier = SimpleNamespace(require_fields=require_fields)
        with patch.object(preparation, "require_current_attempt"), patch.object(preparation, "api") as api, \
                patch.object(preparation, "jobs", return_value=jobs):
            api.return_value = json.dumps(run)
            self.assertEqual(preparation.verify_quality_gate(selection, run, verifier)["run_attempt"], 2)
            for changes in (
                {"event": "pull_request"}, {"event": "workflow_dispatch"}, {"head_branch": "feature"},
                {"head_sha": "b" * 40}, {"head_repository": repository | {"id": 99}}, {"run_attempt": 1},
            ):
                with self.subTest(changes=changes):
                    api.return_value = json.dumps(run | changes)
                    with self.assertRaisesRegex(ValueError, "Unexpected UI CI"):
                        preparation.verify_quality_gate(selection, run, verifier)

    def test_compatibility_and_article_pins_have_distinct_scopes(self):
        with TemporaryDirectory() as directory:
            backend = Path(directory)
            compatibility, article = "a" * 40, "b" * 40
            with patch.object(preparation.subprocess, "run") as git, \
                    patch.object(preparation.subprocess, "check_output",
                                 return_value=f"{backend.resolve()}\n{compatibility}\n"), \
                    patch.object(preparation, "producer_pin", side_effect=[compatibility, article]):
                git.return_value = subprocess.CompletedProcess([], 0)
                self.assertEqual(preparation.verify_pin("c" * 40, compatibility, backend), article)
            with patch.object(preparation.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)), \
                    patch.object(preparation, "producer_pin", return_value=compatibility):
                with self.assertRaisesRegex(ValueError, "does not match the producing compatibility workflow"):
                    preparation.verify_pin("c" * 40, article, backend)

    def test_superseded_or_unfinished_attempt_is_not_reusable(self):
        run = {"id": 88, "run_attempt": 2, "status": "completed", "conclusion": "success"}
        with patch.object(promotion.subprocess, "check_output", return_value=json.dumps(run)):
            promotion.require_current_attempt(88, 2)
            with self.assertRaisesRegex(ValueError, "not the current successful attempt"):
                promotion.require_current_attempt(88, 1)
        with patch.object(promotion.subprocess, "check_output",
                          return_value=json.dumps(run | {"status": "in_progress", "conclusion": None})):
            with self.assertRaisesRegex(ValueError, "not the current successful attempt"):
                promotion.require_current_attempt(88, 2)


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

    def test_publish_binds_review_destination_and_registry_readback(self):
        promotion.stage_image(self.archive, self.layout, self.image)
        evidence = self.root / "evidence"
        evidence.mkdir()
        source = {"commit": "a" * 40, "run_id": "8", "run_attempt": "1"}
        tag = promotion.promotion_tag(source)
        reference = f"{promotion.DESTINATION}@{self.image['manifest_digest']}"
        preflight = {
            "image": self.image, "tag_reference": tag, "expected_reference": reference,
            "candidate": {"source": source}, "quality": {"run_id": 9, "run_attempt": 2},
        }
        record = evidence / "preflight.json"
        receipt = evidence / "publication.json"

        def stage_preflight(fields):
            data = json.dumps(preflight | fields).encode()
            record.write_bytes(data)
            return describe(data)["digest"]

        # A digest for different bytes or a tag for another attempt must fail before registry access.
        with patch.object(promotion.subprocess, "run") as copy:
            approved = stage_preflight({"tag_reference": tag[:-1] + "2"})
            with self.assertRaisesRegex(ValueError, "Unexpected Workspace promotion destination"):
                promotion.transfer(self.root, publish=True, approved_handoff=approved)
            with self.assertRaisesRegex(ValueError, "does not match the reviewed dry-run"):
                promotion.transfer(self.root, publish=True, approved_handoff=stage_preflight({}) + "0")
            copy.assert_not_called()
        self.assertFalse(receipt.exists())

        def copy_image(command, *, check):
            self.assertTrue(check)
            if command[-1] == tag:
                self.assertEqual(command[-2], f"ocidir://{self.layout}:candidate")
            else:
                self.assertEqual(command[-2], reference)
                destination = command[-1].removeprefix("ocidir://").removesuffix(":readback")
                shutil.copytree(self.layout, destination)

        github = {"GITHUB_SHA": "b" * 40, "GITHUB_REPOSITORY": preparation.REPOSITORY,
                  "GITHUB_RUN_ID": "10", "GITHUB_RUN_ATTEMPT": "1"}
        with patch.dict(promotion.os.environ, github), \
                patch.object(promotion, "require_current_attempt") as attempts, \
                patch.object(promotion, "require_fresh"), patch.object(promotion, "require_unused_tag"), \
                patch.object(promotion.subprocess, "run", side_effect=copy_image) as copy, \
                patch.object(promotion.subprocess, "check_output") as head:
            approved = stage_preflight({})
            head.return_value = "sha256:" + "0" * 64
            with self.assertRaisesRegex(ValueError, "does not resolve to the qualified manifest"):
                promotion.transfer(self.root, publish=True, approved_handoff=approved)
            self.assertFalse(receipt.exists())
            self.assertEqual(copy.call_count, 1)
            attempts.assert_any_call(8, 1)
            attempts.assert_any_call(9, 2)
            head.return_value = self.image["manifest_digest"]
            promotion.transfer(self.root, publish=True, approved_handoff=approved)
            self.assertEqual(json.loads(receipt.read_bytes())["reference"], reference)


if __name__ == "__main__":
    unittest.main()
