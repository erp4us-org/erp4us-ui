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

## Independent anonymous access check — UI #83

On 2026-12-07 at 06:29 UTC and again at 06:34 UTC, GHCR denied an anonymous
pull of the exact published Linux amd64 Workspace image. The Platform intake
([#81](https://github.com/erp4us-org/erp4us-platform/issues/81) /
[#68](https://github.com/erp4us-org/erp4us-platform/issues/68)) should treat
anonymous access to this digest as denied. Package visibility and permissions
were unchanged.

| Evidence | Verified identity |
| --- | --- |
| Producer workflow | [Run `47762110229`, attempt 1](https://github.com/erp4us-org/erp4us-ui/actions/runs/47762110229/attempts/1) on `main` at `6b5d5b53494f10e9122af8f69e6ce962cb2ba21d`; preflight and publish both succeeded |
| Publication receipt | [Artifact `16035016719`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47762110229/artifacts/16035016719); ZIP SHA-256 `87f3d1bfdfa1a16e9d7439066d0a2f14e51a36df4c92783c5493e5751272cbed`; expires 2027-03-07 06:13:39 UTC |
| Immutable reference | `ghcr.io/erp4us-org/workspace-ui@sha256:f5fe531f0f86d236ccc2ecda95638d108a77450878db9699ed939f887e477196` |
| Image config | `sha256:804433054f192e6f9b4f946faf0d890c81234c7d3d3e34e5e4d739aa8632cf7b` |
| Source pins | UI `46f9655255306191cf1989b3cedf2d636c6c326b`; compatibility backend `21b1b57d5a4d6fa2bff66930161309b688ffc884` |

Downloaded the exact artifact ZIP with `gh api`, checked its SHA-256 against
GitHub's artifact metadata, and checked ZIP integrity with `python3 -m zipfile -t`.
The receipt's `registry-readback-verified` disposition records the authenticated
producer readback. Its preflight hash, manifest and config digests matched the
bundled preflight, reviewed input and runtime/scan identity files. The bundled
evidence checksums matched the preflight, and the SBOM and unsigned provenance
both named the same amd64 manifest as their subject. The ZIP does not contain
the OCI archive. For a byte-level comparison, the original
[runtime artifact `16031464812`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47755760779/artifacts/16031464812)
matched the ZIP and archive digests recorded in preflight. The existing
`scripts/quality/workspace_oci.py` verifier checked the manifest, config and
every layer in that archive. The config identified `linux/amd64`. This
comparison used producer artifact bytes.

The test ran from the disposable Debian 13.8 (trixie) workspace on Linux
`6.8.0-147-generic` x86_64, with the supplied Linux amd64 Docker daemon
(Alpine v3.24, Docker client/engine 29.9.2, containerd 2.4.2, rootlesskit 3.3.0).
The receipt checks used GitHub CLI 2.46.0 and Python 3.13.5. The daemon had
other images; `docker image inspect "$ref"` reported `No such image` for the
published digest before and after the attempt. The Docker client used fresh
Docker, home and XDG directories with only `{"auths":{}}` in `config.json`,
no credential helper, and no existing OCI auth file.

| Probe (`ref` is the immutable reference above) | Result | First / repeat elapsed |
| --- | --- | --- |
| `docker pull --platform linux/amd64 "$ref"` | Exit 1: `Error response from daemon: Get "https://ghcr.io/v2/erp4us-org/workspace-ui/manifests/sha256:f5fe531f0f86d236ccc2ecda95638d108a77450878db9699ed939f887e477196": unauthorized` | 395 / 3,409 ms |
| Credential-free `GET` of that manifest URL with curl 8.14.1 (`curl -q` skips user configuration) | HTTP/2 401, Bearer challenge for `repository:erp4us-org/workspace-ui:pull` | 147 / 462 ms |
| Credential-free `GET https://ghcr.io/token?service=ghcr.io&scope=repository%3Aerp4us-org%2Fworkspace-ui%3Apull` with curl 8.14.1 | HTTP/2 401; no anonymous pull token issued | 154 / 431 ms |

Both HTTP responses contained
`{"errors":[{"code":"UNAUTHORIZED","message":"authentication required"}]}`.
The anonymous attempt produced no image or registry readback, so no Compose
project was started. HTTP entry/assets, non-root execution and standalone browser
startup/error behavior were not exercised on the published image. The producer
readback remains the publication evidence; this check provides no live OIDC,
business-flow or full-product qualification.
