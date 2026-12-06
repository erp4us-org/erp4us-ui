#!/usr/bin/env bash
# Verify and load the Linux amd64 artifact from this workflow run.
set -euo pipefail

cd -- "${1:?select the artifact directory}"
: "${GITHUB_SHA:?select the expected source revision}"
: "${ERP4US_UI_RUNTIME_IMAGE:?select the runtime image tag}"
sha256sum --check --strict archive.sha256
test "$(cat source-commit.txt)" = "$GITHUB_SHA"
docker image load --platform linux/amd64 --input ui.oci.tar
test "$(docker image inspect --format '{{.Id}}' "$ERP4US_UI_RUNTIME_IMAGE")" = \
    "$(cat image-config-digest.txt)"
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ERP4US_UI_RUNTIME_IMAGE")" = linux/amd64
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$ERP4US_UI_RUNTIME_IMAGE")" = \
    "$GITHUB_SHA"
