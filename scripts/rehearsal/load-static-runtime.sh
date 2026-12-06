#!/usr/bin/env bash
# Verify and load the Linux amd64 artifact from this workflow run.
set -euo pipefail

cd -- "${1:?select the artifact directory}"
: "${GITHUB_SHA:?select the expected source revision}"
: "${ERP4US_UI_RUNTIME_IMAGE:?select the runtime image tag}"
sha256sum --check --strict archive.sha256
test "$(cat source-commit.txt)" = "$GITHUB_SHA"
docker image load --platform linux/amd64 --input ui.oci.tar
# The containerd image store reports the platform manifest as the image ID
# when inspecting a specific platform, rather than the config or index digest.
docker image inspect --platform linux/amd64 "$ERP4US_UI_RUNTIME_IMAGE" |
    jq -e --arg manifest "$(cat image-digest.txt)" --arg source "$GITHUB_SHA" '
      .[0] | .Id == $manifest and .Os == "linux" and .Architecture == "amd64"
      and .Config.Labels["org.opencontainers.image.revision"] == $source
    ' >/dev/null || {
    echo 'Loaded image does not match the recorded Linux amd64 manifest and source' >&2
    exit 1
}
