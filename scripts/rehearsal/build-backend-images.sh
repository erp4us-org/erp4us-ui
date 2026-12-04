#!/usr/bin/env bash
# Run from a fresh backend checkout; only final linux/amd64 images are exported.
set -euo pipefail

group=${1:?Specify the backend image group}
archive=${2:?Specify the output .tar.zst path}
case "$group" in
    foundation) owners=(master-data article-delivery diagnostics) ;;
    order-flow) owners=(manufacturing sales) ;;
    stock-flow) owners=(inventory procurement inventory-receiving-proof) ;;
    *) echo "Unknown backend image group: $group" >&2; exit 2 ;;
esac

backend_sha=$(git rev-parse HEAD)
test "$backend_sha" = "${BACKEND_SHA:?Specify the pinned backend SHA}"
changes=$(git status --porcelain --untracked-files=all)
if [[ -n "$changes" ]]; then
    echo 'Build requires an unmodified backend checkout' >&2
    exit 1
fi
ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
ui_sha=$(git -C "$ui" rev-parse HEAD)
test "$ui_sha" = "${GITHUB_SHA:-$ui_sha}"
printf 'Build group: %s\nBackend: %s\nCandidate UI: %s\n' "$group" "$backend_sha" "$ui_sha"

images=()
for owner in "${owners[@]}"; do
    service=$owner
    args=()
    if [[ "$owner" == inventory-receiving-proof ]]; then
        service=inventory
        args+=(--build-arg ERP4US_INVENTORY_RECEIVING_PROOF_BUILD=1)
    fi
    image="erp4us-ci-backend:$owner"
    docker buildx build --platform linux/amd64 --load --progress plain \
        --label "org.opencontainers.image.revision=$backend_sha" \
        --label "org.erp4us.ci.ui-revision=$ui_sha" \
        --label "org.erp4us.ci.image=$owner" \
        --file "services/$service/Dockerfile" --tag "$image" "${args[@]}" .
    images+=("$image")
done

docker save "${images[@]}" | zstd -T2 -1 -o "$archive"
wc -c "$archive"
