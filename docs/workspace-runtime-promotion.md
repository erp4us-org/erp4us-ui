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

## Demonstrator promotion handoff — UI #89

[`runtime/promotion-review.json`](../runtime/promotion-review.json) selects the
merged Administration image at UI `de7778c5c9a926e8d221b3c3ff3fde25245327dd`.
Both [UI CI `47858606686/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47858606686/attempts/1)
and [Pinned backend compatibility `47858606758/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47858606758/attempts/1)
passed. The candidate `16077967463`, runtime `16077181456` and scan `16076279357`
belong to that compatibility attempt. Local preflight verified the candidate
against the original artifact ZIPs and copied its OCI manifest, config and layers
to a clean local layout by digest. The reviewed manifest is
`sha256:e085a5794d9d2ef10af9974c1a811c4d8efb5cf424b2609b6331bb425355fdce`.
This is a candidate digest; a successful protected publication and readback
would establish the registry reference.

This image is paired with Backend `21b1b57d5a4d6fa2bff66930161309b688ffc884`
and its [existing publication receipt `16037727936`](https://github.com/erp4us-org/erp4us/actions/runs/47769038130/artifacts/16037727936).
For this pair, use **Review and dispatch** above after the review input lands on
`main`. The original runtime ZIP is scheduled to expire on 2026-12-09 at
15:49 UTC, before the scan ZIP. If either is unavailable, qualify a fresh
complete attempt and review all replacement IDs and digests.

For the new Backend pin `ca5dd67427c47979666f21918966fcad0c78661d`, the
[canonical owner attempt `47836778240/1`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/attempts/1)
passed all seven amd64 builders, Compose, real OIDC and `quality-gate`, and
produced [Backend candidate `16068847094`](https://github.com/erp4us-org/erp4us/actions/runs/47836778240/artifacts/16068847094).
The Backend owner selected that producer source in [#319](https://github.com/erp4us-org/erp4us/pull/319).
Backend `main` at `6a1a59a105f3f82c7fc4be5c2ae461866eac77fd` also passed
[canonical CI `47866233088/1`](https://github.com/erp4us-org/erp4us/actions/runs/47866233088/attempts/1),
including `quality-gate` and `backend-runtime-candidate`. The owner reviewed and
published the `ca5dd674` producer artifacts, so that source remains the UI pin.
[Publication `47866696370/1`](https://github.com/erp4us-org/erp4us/actions/runs/47866696370/attempts/1)
ran from the merged promotion configuration at `6a1a59a105f3f82c7fc4be5c2ae461866eac77fd`.
Its [receipt `16081301031`](https://github.com/erp4us-org/erp4us/actions/runs/47866696370/artifacts/16081301031)
(ZIP SHA-256 `3c7ee7f000c2161eb08c07a87a4cb1945e32bb017dd2c8671843753f0c9e8a2c`)
records immutable registry readback for the seven standard images and optional
Registry. The receipt ZIP checksum, source run and attempt, artifact IDs, and
eight readback manifest digests were checked against the
[owner's reviewed selection](https://github.com/erp4us-org/erp4us/blob/6a1a59a105f3f82c7fc4be5c2ae461866eac77fd/docs/development/promotion-301/README.md).
The UI compatibility build uses `ca5dd674` source; Platform uses the immutable
references in that receipt for pull-only intake.

To hand off the updated sign-in guidance with that Backend:

1. Require both UI workflows on the same canonical UI `main` SHA, including
   all jobs of a single compatibility attempt. If any compatibility job
   fails, choose **Re-run all jobs**. Select the fresh candidate and original
   runtime/scan ZIPs by ID and digest and review a new promotion input.
2. Use **Review and dispatch** for the newly reviewed UI candidate. After the
   dry run, an authorized maintainer can approve development publication.
   Deliver the resulting UI receipt and Backend receipt `16081301031` to
   Platform #81. The older UI candidate above is qualified only with its
   previous Backend pin.
3. Keep the previous reviewed pair or source fallback until Platform qualifies
   clean-host intake. In [Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81),
   confirm approved pull access for Workspace and Keycloak, and verify passing
   advisory and producer evidence for the exact MongoDB and NATS amd64 images.
   The earlier Workspace digest returned HTTP 401 anonymously (see below).
   [Platform #90](https://github.com/erp4us-org/erp4us-platform/issues/90)
   tracks the store candidates: the tested NATS variants failed the advisory
   gate, and the MongoDB UBI slim alternatives need producer evidence and
   qualification of bootstrap and dump/restore.
   Local preflight and the Backend candidate are evidence for their respective
   images; pull-only product readiness requires Platform's rehearsal.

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
