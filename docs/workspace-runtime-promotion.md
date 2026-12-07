# Promote the qualified Workspace development image

[UI #81](https://github.com/erp4us-org/erp4us-ui/issues/81) covers the
`workspace-ui` role at `ghcr.io/erp4us-org/workspace-ui` under the
[maintainer's development publication approval](https://github.com/erp4us-org/erp4us-platform/issues/68#issuecomment-7472453418).
Coordinate the matching backend source with
[erp4us#301](https://github.com/erp4us-org/erp4us/issues/301) and intake with
[Platform #68](https://github.com/erp4us-org/erp4us-platform/issues/68) /
[#81](https://github.com/erp4us-org/erp4us-platform/issues/81). This handoff is
for one role. The optional Registry image and the exact full product set
require separate qualification.

## Review and dispatch

1. Review [`runtime/promotion-review.json`](../runtime/promotion-review.json)
   and the producer workflows at the selected UI commit. The input pins a
   canonical UI `main` run/attempt, the final candidate and the original
   runtime and scan artifact IDs/ZIP digests, the exact UI/backend source and
   the Linux amd64 manifest/config digests. UI CI must also succeed for the same
   source. The offline verifier comes from the same pinned public backend
   revision as the compatibility lanes. Expired or replaced artifacts require
   a new reviewed selection; use **Re-run all jobs** to obtain a complete new
   attempt.
2. Before dispatch, confirm required PR gates passed and the reviewed workflow
   is on `main`. Configure the `workspace-runtime-promotion` environment to
   allow only `main`. Give this repository's Actions token write access to
   the target package (or permission to create it under the organization
   policy) and confirm Platform's intended package read access. Keep the
   workflow as the exclusive writer of its `dev-<source>-<run>-<attempt>` tag
   namespace. GHCR tags are mutable and the collision check and write are
   separate requests; workflow concurrency serializes this writer. Consumers
   use the immutable `repo@sha256:…` reference.
3. Run **Promote qualified Workspace runtime** on `main` with `publish` left
   off. The read-only job verifies the exact attempt and compares the candidate
   contents to the original producer ZIPs. Its local OCI-to-OCI transfer
   validates the same manifest, config and every layer using the pinned
   `regctl` binary (Apache-2.0, checksum-verified). The `dry-run.json` receipt
   describes a local transfer.
4. Once the dry run has passed, dispatch on `main` with `publish` enabled.
   The workflow repeats preflight. Only the publish job has `packages: write`.
   It checks evidence freshness again, refuses an existing tag (including one
   already on the expected digest), checks tag resolution after transfer, and
   copies back from GHCR by the expected digest to a clean OCI layout. The
   manifest, config and layers must pass byte-level digest verification. A
   promotion retry must stage the evidence again in the same attempt.

## Evidence and operator handoff

Only a successful publish job with `publication.json` and the linked evidence
ZIP is a publication handoff. Record the protected workflow attempt, ZIP
artifact ID and SHA-256, immutable Linux amd64 reference, config digest,
UI source and compatibility backend pin in the linked issues. The ZIP retains
the candidate and original ZIP identities, gate evidence, SHA-256 checksums,
the original SPDX SBOM, Trivy report and unsigned BuildKit statement for the
platform digest. Preserve the ZIP and its digest in the qualification evidence
before the 90-day workflow retention expires. The scan reflects qualification
time, and the receipt does not sign it or attest to later advisory status.

If publication stops after a registry write, withhold the handoff and
investigate the staged evidence and registry state. A retry refuses to
overwrite an existing tag. Continue to consume the previous reviewed digest
set while a new attempt is qualified. Platform owns pull-only clean-host
qualification of the compatible product set. This workflow does not create an
official release, Git tag, signed release provenance or deployment.
