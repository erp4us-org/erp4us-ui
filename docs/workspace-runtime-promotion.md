# Promote the qualified Workspace development image

For an installation, see [updates and recovery](https://erp4us-org.github.io/docs/updates-and-backups/).
The [image workflow](../.github/workflows/publish-workspace-ui.yml) publishes
the main build by digest. Platform selects the installed version in
[images.lock](https://github.com/erp4us-org/erp4us-platform/blob/main/images.lock).
Use `erpctl status` to check the running release and service differences.
The [promotion workflow](../.github/workflows/promote-workspace-runtime.yml)
is a separate operation. A passing PR does not authorize promotion.

## Maintainer scope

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

1. Prepare and review a JSON file for the `review` dispatch input. Use the
   shape of the [frozen Alpha.3 selection](../runtime/promotion-review.json)
   with the selected values; the workflow no longer reads that file.
   `ui` identifies a successful canonical `main` **push** of
   `backend-compatibility.yml` and its candidate ZIP; `quality` identifies
   the successful `ci.yml` main push of the exact same UI commit. Use current
   completed attempts and the producing jobs' artifact IDs and GitHub ZIP
   digests (`sha256:…`). `runtime` and `scan` identify the original ZIPs from
   the compatibility attempt; `image` pins the Linux amd64 manifest and config
   digests. Read the producer workflows at the selected UI commit:
   `backend_sha` must agree with the standard compatibility pin and selects
   the offline verifier. The separate Article development pin is recorded
   under `quality.article_backend_commit`. No source PR is needed to select
   these inputs. Expired, superseded or replaced evidence is rejected. If an
   original ZIP has expired, use another complete qualified attempt with fresh
   evidence; do not combine attempts. A rerun intended to qualify new
   evidence must use **Re-run all jobs**.
2. Before dispatch, confirm required PR gates passed and the reviewed workflow
   is on `main`. Before enabling publication, configure the
   `workspace-runtime-promotion` environment to allow only `main` and require
   maintainer approval. Confirm that this repository's Actions token can write
   to the target package (or create it under the organization policy) and that
   Platform has an approved pull path. Keep the workflow as the exclusive
   writer of its `dev-<source>-<run>-<attempt>` tag namespace. GHCR tags are
   mutable and the collision check and write are separate requests; workflow
   concurrency serializes this writer. Consumers use the immutable
   `repo@sha256:…` reference.
3. Run **Promote qualified Workspace runtime** on `main` with `publish` left
   off. The read-only job compares the candidate to the original producer
   ZIPs and verifies source, SBOM, unsigned provenance, scan and platform.
   Its local OCI transfer verifies the manifest, config and layers with pinned,
   checksum-verified `regctl`. On success, compare `review.json`,
   `preflight.json` and `dry-run.json` with the selected evidence, then take
   **Verified preflight handoff** (`sha256:…`) from the workflow summary.
4. For authorized publication, dispatch on `main` again with **the same
   review JSON bytes**, `publish=true` and the digest as `approved_handoff`.
   Preflight must reproduce the reviewed digest. The environment still
   requires maintainer approval; only its publish job has `packages: write`.
   After approval the job checks the staged handoff digest, current producer
   attempts and artifact freshness again. It refuses an existing tag (even
   when it already resolves to the same digest), checks tag resolution after
   transfer, and copies back by immutable digest to verify the manifest,
   config and every layer. A promotion retry must stage fresh evidence in
   the same promotion attempt.

Maintainer dispatch examples, using the reviewed local `selection.json`:

```sh
review=$(cat selection.json)
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main \
  -f review="$review" -f publish=false
# After a successful, reviewed dry run, set handoff to its sha256:… summary value.
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main \
  -f review="$review" -f publish=true -f approved_handoff="$handoff"
```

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

For the [Backend #478](https://github.com/erp4us-org/erp4us/pull/478) and
[Platform #68](https://github.com/erp4us-org/erp4us-platform/issues/68) /
[#81](https://github.com/erp4us-org/erp4us-platform/issues/81) handoff,
pair the existing Workspace `publication.json` and its `preflight.json` with
the independent Backend publication receipt for `compatibility_backend.commit`.
The Workspace receipt qualifies its own exact image; UI CI builds Backend
from source, so matching the commit alone does not qualify the published
Backend digests or establish joint compatibility. Platform verifies the
selected immutable set through the intended pull and runtime paths.

### Observed delivery baseline — UI #223

| GitHub Actions sample (UTC timestamps) | First build start after run creation | Workspace OCI export step / build job | Runtime verification job | Run creation to packaged candidate |
| --- | ---: | ---: | ---: | ---: |
| [Alpha.3 compatibility `48654562009/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/attempts/1) | 2 s | 39 s / 58 s | 4:22 | 16:16 |
| [Development compatibility `48736328394/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48736328394/attempts/1) | 3 s | 29 s / 51 s | 4:09 | 16:54 |

These are elapsed job times, including setup and upload where applicable.
For the development sample, [UI CI](https://github.com/erp4us-org/erp4us-ui/actions/runs/48736328359/attempts/1)
finished its gate in 15:45 from run creation; the compatibility candidate was
available 16:57 after [merge](https://github.com/erp4us-org/erp4us-ui/pull/220).
The Alpha.3 [selection PR #209](https://github.com/erp4us-org/erp4us-ui/pull/209)
added a second pair of source checks (16:48 compatibility and 20:45 UI CI
from run creation to completion). The eventual
[publication receipt](https://github.com/erp4us-org/erp4us-ui/actions/runs/48715345116/artifacts/16490012296)
was created 7:26:09 after candidate packaging finished. The successful
[promotion retry](https://github.com/erp4us-org/erp4us-ui/actions/runs/48715345116/attempts/2)
lasted 53 s from attempt start to completion (13 s preflight, 13 s between
jobs, 22 s publish). The GitHub timestamps do not split the time outside
that attempt into operator, approval and queue time. The selection PR and
its repeated CI are removed from the future selection procedure. Normal
source qualification, protected approval and joint Platform verification
remain. These samples do not establish post-change merge-to-installable
latency; 5–10 minutes for a UI update remains a target.

The historical handoffs below retain their original dispatch instructions
for reference. Use **Review and dispatch** above for new selections.

## Alpha.3 Workspace intake — UI #208

Alpha.3 pairs Workspace `f4d96a54b381d2876a61596b48c191b614f020cd`
([UI #207](https://github.com/erp4us-org/erp4us-ui/pull/207)) with Backend
`4112be9042d7c22f4c669965d150d5b07f636cfd`. The UI compatibility lanes build
from that Backend source. Platform uses the immutable owner
images in [Backend publication receipt `16457760726`](https://github.com/erp4us-org/erp4us/actions/runs/48648688387/artifacts/16457760726)
from [publication `48648688387/1`](https://github.com/erp4us-org/erp4us/actions/runs/48648688387/attempts/1).
The receipt ZIP SHA-256 is
`c518aa9f390874ebe0baefe3bd7da12407abcd8fc819a4d3d61703d067cd556b`
(expires 2027-01-09 21:14:35 UTC).

Both canonical `main` push attempts passed for that Workspace revision:
[UI CI `48654562055/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562055/attempts/1)
and [Pinned backend compatibility `48654562009/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/attempts/1).
The compatibility attempt passed the
[two HTTPS/OIDC profiles on the exact static runtime](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/job/149544011816),
including the south profile's classification reads and foreign-organization
denial. Its [compatibility gate](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/job/149549017978)
qualified that attempt before [`main-runtime-candidate`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/job/149549121779)
packaged the original runtime and scan.

| Artifact from compatibility attempt 1 | ZIP SHA-256 | Expires (UTC) |
| --- | --- | --- |
| [Candidate `16460326980`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/artifacts/16460326980) | `f358bf29b64e3e1daabb9037a1a24f0b5dc0ca904b54978cbac2b6a37e386a3e` | 2026-12-17 21:59:44 |
| [Original runtime `16458669089`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/artifacts/16458669089) | `8c88b6b3caeb8744ef8880fb209542910c91a817e928503184912e503ea5bb78` | 2026-12-12 21:44:23 |
| [Original scan `16460750826`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48654562009/artifacts/16460750826) | `53a927e5ea22bdb8afa05bdf2ea476a9f1de23f0d09567491986d78f4ee41ba1` | 2026-12-17 21:48:48 |

Expected immutable Linux amd64 reference after publication and digest readback:
`ghcr.io/erp4us-org/workspace-ui@sha256:8e68c9dc6962d3c4f8323eab2ad831d4233400f66e299f1a11ffd1a90a1e6d9b`.
The config is
`sha256:5550bde8ff4397277633e5cc0cab58efbd28183f28b2303ab462ba43985bf778`
and the expected development tag is
`dev-f4d96a54b381d2876a61596b48c191b614f020cd-48654562009-1`.
The original runtime ZIP expires first, on **2026-12-12 at 21:44:23 UTC**.
If any required ZIP has expired or been replaced, review a complete canonical
attempt with fresh evidence before dispatch.

The pinned verifier checks the candidate ZIP against both original ZIPs and
binds the SPDX SBOM, unsigned BuildKit statement and Trivy report to this
image. The report contains no HIGH or CRITICAL findings at scan time;
the gate blocks findings at those severities with a known fix.

After review, required PR checks and merge, the maintainer runs the existing
promotion workflow on `main` with `publish=false`. Confirm that `main` still
contains the reviewed selection before each dispatch.

```sh
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main -f publish=false
```

In the resulting `workspace-promotion-dry-run-<attempt>` artifact, check that
`preflight.json` records `preflight-only` and that `review_sha256` matches the
merged JSON. Compare the candidate and original ZIP IDs, SHA-256s and expiry
times, the two runs and attempts, the source pins, and the expected digest
reference and development tag. Check that `dry-run.json` records
`local-transfer-verified`, hashes that `preflight.json` and reports the same
manifest/config pair. A separate publication dispatch requires this
successful read-only preflight, fresh inputs, and the package/pull access
described above. On 2026-12-10 GitHub reported a `main`-only branch policy
and a required reviewer for `workspace-runtime-promotion`; confirm both
before publication. For
[Platform #169](https://github.com/erp4us-org/erp4us-platform/issues/169) and
[#167](https://github.com/erp4us-org/erp4us-platform/issues/167), hand off the
successful UI publication run/attempt, evidence ZIP ID and SHA-256, immutable
Linux amd64 manifest reference, config digest, and both source pins with the
matching Backend receipt. Platform then verifies its approved pull path and
the installed product set. The Alpha.2 selection below is historical and does
not qualify for this pairing.

## Selected HTTPS Workspace candidate for alpha.2 — UI #117

The [historical review input](https://github.com/erp4us-org/erp4us-ui/blob/f4d96a54b381d2876a61596b48c191b614f020cd/runtime/promotion-review.json) selected UI
`d5d37e950403055b2d63431635e326dffb65e537` ([#116](https://github.com/erp4us-org/erp4us-ui/pull/116))
with unchanged Backend `ca5dd67427c47979666f21918966fcad0c78661d`. Both canonical
`main` push attempts passed: [UI CI `48035950402/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950402/attempts/1)
and [Pinned backend compatibility `48035950444/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/attempts/1).
The compatibility attempt passed `backend-compatibility-gate`, including the
[two HTTPS profiles on the exact static runtime](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/job/147377865682),
then packaged the tested runtime and scan in `main-runtime-candidate`.

| Artifact from compatibility attempt 1 | ZIP SHA-256 | Expires (UTC) |
| --- | --- | --- |
| [Candidate `16158290523`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/artifacts/16158290523) | `263a33e24e0c5f7d34f1c658ffb48d4bf441541c7c27f3c35d50f3dc487382b1` | 2026-12-15 10:23:38 |
| [Original runtime `16156466681`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/artifacts/16156466681) | `d1a05a451fd900d3ec884362be69aabe84e0f0578fb58281eea1d697c56f4870` | 2026-12-10 10:05:41 |
| [Original scan `16157211445`](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/artifacts/16157211445) | `8d515948cff74596c95236741e8cc4dd3c3c611e2bde52973a35549cd1850a78` | 2026-12-15 10:08:55 |

Local preflight with the pinned Backend verifier checked the exact attempts
and source pins, hashed all three downloaded ZIPs, and matched the candidate
contents byte-for-byte against the original runtime and scan. The local
`regctl` OCI copy and readback checked the manifest, config and every layer.

Expected immutable reference after protected publication and readback:
`ghcr.io/erp4us-org/workspace-ui@sha256:dffecd8a04861b14b69de08dd6b9dd36934d8e6207b35c206bc99b89b308abae`.
The Linux amd64 config is
`sha256:f08441b0a1d918907c58727d9bfbafc4868db9eb5d8bd6b23983f338f3b5befc`
and the expected development tag is
`dev-d5d37e950403055b2d63431635e326dffb65e537-48035950444-1`.
Keep the [previously published selection](#demonstrator-promotion-handoff--ui-91)
until reviewed publication and compatible Platform intake.

The digest-bound [Trivy scan](https://github.com/erp4us-org/erp4us-ui/actions/runs/48035950444/job/147373236123)
reported zero HIGH/CRITICAL findings for the Alpine 3.24.2 Workspace image
at qualification time. Its severity filter excludes lower severities. The
[low `minimatch` advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w)
recorded in [#116](https://github.com/erp4us-org/erp4us-ui/pull/116) concerns
the ESLint development dependency; it is separate from the runtime scan.
The SPDX SBOM and unsigned BuildKit statement accompany the candidate.

After review, green PR gates and merge, confirm `main` contains this exact
selection and run the existing read-only workflow:

```sh
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main -f publish=false
```

Check `preflight.json` and `dry-run.json` against the pins above. The first
required ZIP expires on **2026-12-10 at 10:05:41 UTC**. If it expires before
promotion, review replacement inputs from a complete canonical attempt.
On 2026-12-08 GitHub reported no protection rules or deployment branch policy
for `workspace-runtime-promotion`. The read-only job does not use this
environment. Before a separate publication dispatch, an authorized maintainer
must restrict it to `main`, require maintainer approval for the publish job,
and confirm package write access and Platform's approved pull path.

For [Platform #105](https://github.com/erp4us-org/erp4us-platform/issues/105) /
[#107](https://github.com/erp4us-org/erp4us-platform/pull/107), the candidate
uses the [HTTPS runtime contract](workspace-https-runtime.md), including the
exact `workspaceOrigin`, `issuer` and `clientId`. Platform needs a publication
receipt with digest readback before pinning this image. Clean-host install,
exact product-set risk review, and the decision to expose a public demo remain
separate under the [engineering and release stages](https://github.com/erp4us-org/erp4us/blob/7e7a9087fa5e802eca00b56fb8901b32452b312d/docs/engineering/release-stages.md).

Reuse the exact Workspace CI and digest-bound evidence selected in [UI #118](https://github.com/erp4us-org/erp4us-ui/pull/118)
where revisions, inputs, platform, tested scope, trust context and freshness
match. Use the unchanged qualified image by digest. If only the vulnerability
assessment is stale, refresh it against that digest. The hosted two-profile
smoke provides real HTTPS/OIDC evidence for its tested scope. Platform still
needs actual HTTPS/OIDC business smoke and role and scope denials through the
intended Alpha access path, along with evidence for any changed scope.

## Demonstrator promotion handoff — UI #91

The [previous review input](https://github.com/erp4us-org/erp4us-ui/blob/d5d37e950403055b2d63431635e326dffb65e537/runtime/promotion-review.json) selected
merged UI `06f97616fc6333ec05444855abc4345b6cb1e088` with Backend
`ca5dd67427c47979666f21918966fcad0c78661d`. Both canonical `main` push
runs passed: [UI CI `47877206456/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877206456/attempts/1)
and [Pinned backend compatibility `47877205226/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/attempts/1).
Local preflight verified all required jobs in those attempts, both source
pins, the ZIP digests, and the candidate contents against the original
runtime and scan bytes. The local OCI transfer verified the Linux amd64
manifest, config and every layer. The scan, SPDX SBOM and unsigned BuildKit
provenance are bound to that image.

| Artifact from compatibility attempt 1 | ZIP SHA-256 | Expires (UTC) |
| --- | --- | --- |
| [Candidate `16087910818`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/artifacts/16087910818) | `33ec41565a5f2a60c06d371dd83d04c6f5307f32f68a9c4d34a305af9743c91c` | 2026-12-14 17:33:39 |
| [Original runtime `16084713077`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/artifacts/16084713077) | `82d7c57f72cc45f282269a32aef8d64e903d22bb99388f88008615ea30dc4b77` | 2026-12-09 17:19:36 |
| [Original scan `16086801139`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47877205226/artifacts/16086801139) | `b4e6c1043336ff9b8154fcd30e6ea9d61b22b3c99bf41ba8ab542ddc84b582ae` | 2026-12-14 17:23:58 |

Expected immutable reference after protected publication and readback:
`ghcr.io/erp4us-org/workspace-ui@sha256:61f63953cd9ef1d33004abd5a1412c6142b9128f15bf3473b2e65eed12404b33`.
The image config digest is
`sha256:a183e89385885a953068f0d94ca2850490f60b910a6fa8546555001a177f6767`.
[Publication `47893645198/1`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47893645198/attempts/1)
subsequently produced [receipt `16094225425`](https://github.com/erp4us-org/erp4us-ui/actions/runs/47893645198/artifacts/16094225425)
with ZIP SHA-256 `18b871b78410fe1e033f33643ae24aa55579c79b66cc23adec2de0dce860a4eb`.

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

### Maintainer dispatch and Platform intake

This procedure records the #91 handoff at the time of selection.

After the reviewed input and verifier land on `main` with green PR gates,
confirm `main` still has this selection. On 2026-12-07 GitHub reported no
protection rules or deployment branch policy on `workspace-runtime-promotion`.
Before publication, an authorized maintainer must restrict that environment
to `main`, confirm its approval controls and confirm producer package access
as described above. The only dispatch input is `publish`;
the workflow reads the IDs and digests from the checked-in JSON. Run the
read-only preflight:

```sh
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main -f publish=false
```

Wait for success and check `dry-run.json` and `preflight.json` against the
pins and digests above. Confirm `main` still selects the same input. When
the environment approval controls are in place and all original ZIPs are
still available, request publication:

```sh
gh workflow run promote-workspace-runtime.yml -R erp4us-org/erp4us-ui --ref main -f publish=true
```

The development tag is
`dev-06f97616fc6333ec05444855abc4345b6cb1e088-47877205226-1`.
Use the immutable digest for intake. If an original ZIP expires (the runtime
expires first, on **2026-12-09 at 17:19:36 UTC**), stop and review replacement
artifacts from a complete canonical attempt. Do not mix attempts.

Deliver the UI publication receipt (run/attempt, evidence artifact ID and
ZIP SHA-256) alongside Backend receipt `16081301031` to
[Platform #81](https://github.com/erp4us-org/erp4us-platform/issues/81).
On 2026-12-07 a credential-free `regctl manifest get --format raw-body`
retrieved the earlier published Workspace and pinned Preview Keycloak
manifests, and the response bytes hashed to their requested digests. This
supersedes the earlier anonymous Workspace manifest denial for that
reference. [Platform's partial intake](https://github.com/erp4us-org/erp4us-platform/issues/81#issuecomment-7490525301)
also verified anonymous manifest/config lookup for the seven Backend roles
and Keycloak. The [Keycloak owner separately verified a full anonymous pull](https://github.com/erp4us-org/erp4us/issues/303#issuecomment-7476118317)
of the same pinned digest. Once the new Workspace receipt exists, Platform
must verify that the approved disposable operator host can pull its exact
digest and the rest of the selected images. Use anonymous access where
available or an explicitly approved pull-only path; a producer write token
does not establish consumer access.

Platform still needs digest-bound Keycloak SBOM and raw scan and passing,
reviewed amd64 store inputs ([Platform #90](https://github.com/erp4us-org/erp4us-platform/issues/90)):
the tested NATS variants failed the advisory gate; the MongoDB UBI slim
alternatives still need producer, bootstrap and dump/restore evidence. Keep
the previous reviewed compatible pair or the source fallback until
clean-host intake qualifies. The [UI #89 review](https://github.com/erp4us-org/erp4us-ui/pull/90)
selected UI `de7778c5` for Backend `21b1b57d`; it does not qualify as a
substitute for the candidate in this handoff.

## Independent anonymous access check — UI #83

On 2026-12-07 at 06:29 UTC and again at 06:34 UTC, GHCR denied an anonymous
pull of the exact published Linux amd64 Workspace image. The Platform intake
([#81](https://github.com/erp4us-org/erp4us-platform/issues/81) /
[#68](https://github.com/erp4us-org/erp4us-platform/issues/68)) recorded that
denial. The [later manifest check](#maintainer-dispatch-and-platform-intake)
obtained anonymous manifest access for this digest; a full pull still needs
verification.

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
