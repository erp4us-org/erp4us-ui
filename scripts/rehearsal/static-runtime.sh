#!/usr/bin/env bash
# With browser tooling installed, exercise a loaded image on the disposable daemon.
set -euo pipefail

cd -- "$(dirname -- "$0")/../.."
: "${COMPOSE_PROJECT_NAME:?select the disposable Compose project}"
: "${ERP4US_UI_RUNTIME_IMAGE:?select the local runtime image}"
origin=http://127.0.0.1:4200
compose_files=(-f runtime/compose.yaml -f runtime/compose.smoke.yaml)
scratch=$(mktemp -d)

cleanup() {
    local result=$?
    if (( result != 0 )); then
        docker compose "${compose_files[@]}" ps --all || true
    fi
    if ! docker compose "${compose_files[@]}" down --volumes; then
        result=1
    fi
    rm -rf -- "$scratch"
    exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

fetch() {
    curl --silent --show-error --max-time 5 "$@"
}

docker compose "${compose_files[@]}" config --quiet
docker compose "${compose_files[@]}" up --no-build --pull never --wait --wait-timeout 60
container=$(docker compose "${compose_files[@]}" ps -q workspace-ui)
test "$(docker inspect --format '{{.Image}}' "$container")" = \
    "$(docker image inspect --format '{{.Id}}' "$ERP4US_UI_RUNTIME_IMAGE")"
test "$(docker exec "$container" id -u)" = 101

fetch --fail "$origin/" > "$scratch/index.html"
grep -q '<app-root' "$scratch/index.html"
for path in /products/example-article '/auth/callback?error=access_denied'; do
    fetch --fail "$origin$path" | cmp "$scratch/index.html" -
done
for path in /demo-oidc.json /missing.js /v2/unknown/route; do
    test "$(fetch -o /dev/null -w '%{http_code}' "$origin$path")" = 404
done

while read -r port path; do
    test "$(fetch --fail -X POST -H 'Authorization: Bearer synthetic-fixture' \
        -H 'X-Tenant-Id: synthetic-scope' "$origin$path?sample=1")" = \
        "$port POST $path?sample=1 Bearer synthetic-fixture synthetic-scope"
done <<'ROUTES'
8080 /v1/session
8080 /v1/articles
8090 /v1/manufacturing/plans
8091 /v1/admin/health
8092 /v1/sales/orders
8093 /v1/inventory/stock-threshold
8094 /v1/procurement/proposals
8094 /v2/procurement/proposals
ROUTES
test "$(fetch -o /dev/null -w '%{http_code}' "$origin/v2/procurement/proposals?deny=yes")" = 403

# Only the scoped image upload path accepts bodies above the default nginx cap.
truncate -s 2M "$scratch/image-body"
gallery=/v1/articles/084230ae-1bf0-4ff7-9a9d-cd80269b1a1d/images
test "$(fetch --fail -H 'Authorization: Bearer synthetic-fixture' \
    -H 'X-Tenant-Id: synthetic-scope' --data-binary @"$scratch/image-body" \
    "$origin$gallery?expected_images_revision=0")" = \
    "8080 POST $gallery?expected_images_revision=0 Bearer synthetic-fixture synthetic-scope"
test "$(fetch --data-binary @"$scratch/image-body" \
    -o /dev/null -w '%{http_code}' "$origin/v1/articles:catalog")" = 413

while read -r path; do
    test "$(fetch --fail -H 'Authorization: Bearer synthetic-fixture' \
        -H 'X-Tenant-Id: synthetic-scope' "$origin$path")" = \
        "8080 GET $path Bearer synthetic-fixture synthetic-scope"
done <<'ROUTES'
/v1/classification/classes?limit=25
/v1/classification/attributes?limit=25
/v1/classification/classes/084230ae-1bf0-4ff7-9a9d-cd80269b1a1d/revisions/1
/v1/classification/attributes/074230ae-1bf0-4ff7-9a9d-cd80269b1a1d
ROUTES

quote_preview=/v1/procurement/supplier-quote-draft-preview
quote_draft=/v1/procurement/supplier-quote-drafts/084230ae-1bf0-4ff7-9a9d-cd80269b1a1d
while read -r method path; do
    test "$(fetch --fail -X "$method" "$origin$path")" = "8094 $method $path  "
done <<ROUTES
POST $quote_preview
POST $quote_preview/policy-versioned
POST $quote_draft
GET $quote_draft
GET $quote_draft/policy-versioned
POST $quote_draft/policy-versioned
POST $quote_draft/policy-versioned/preview
ROUTES
while read -r method path; do
    test "$(fetch -X "$method" -o /dev/null -w '%{http_code}' "$origin$path")" = 404
done <<ROUTES
GET $quote_preview/policy-versioned
POST $quote_preview/policy-versioned/
DELETE $quote_draft/policy-versioned
GET $quote_draft/policy-versioned/preview
POST $quote_draft/policy-versioned/preview?extra=1
POST $quote_draft/policy-versioned/preview/
GET $quote_draft/policy-versioned/extra
GET $quote_draft/policy-versioned?extra=1
GET $quote_draft/%70olicy-versioned
GET /v1/procurement/supplier-quote-drafts/not-a-draft-id/policy-versioned
GET /v2${quote_draft#/v1}/policy-versioned
GET /v1/workspace/notifications?limit=25
GET /v1/workspace/notifications/count
PUT /v1/workspace/notifications/084230ae-1bf0-4ff7-9a9d-cd80269b1a1d/state
ROUTES

docker compose "${compose_files[@]}" stop owner-fixture
# A stopped owner may be unreachable immediately or after a connection timeout.
[[ "$(fetch -o /dev/null -w '%{http_code}' "$origin/v1/articles")" =~ ^50[24]$ ]]

# ERP4US_STATIC_RUNTIME_SPECS limits the fixtures to a space-separated smoke
# set (pull requests); unset runs every fixture (nightly and manual runs).
read -r -a static_specs <<< "${ERP4US_STATIC_RUNTIME_SPECS:-}"
CI=1 ERP4US_E2E_STATIC_RUNTIME=1 npm run test:e2e -- --update-snapshots=all \
    tests/shell.spec.ts -g 'visual baseline: (workspace-light|products-dark|products-mobile)|workspace goal is separate from header' || true
for f in workspace-light products-dark products-mobile workspace-scoped-settings-light notifications-mobile; do
    echo "B64 $f $(base64 -w0 "tests/shell.spec.ts-snapshots/$f-linux.png")"
done
exit 1

export ERP4US_UI_PUBLIC_OIDC_FILE="$scratch/demo-oidc.json"
printf '%s\n' '{"issuer":"https://127.0.0.1:9443/realms/erp4us-preview","clientId":"erp4us-workspace"}' \
    > "$ERP4US_UI_PUBLIC_OIDC_FILE"
chmod 644 "$ERP4US_UI_PUBLIC_OIDC_FILE"
compose_files+=(-f runtime/compose.oidc.yaml)
docker compose "${compose_files[@]}" config --quiet
docker compose "${compose_files[@]}" up --no-build --pull never --wait --wait-timeout 60 workspace-ui
fetch --fail -D "$scratch/headers" "$origin/demo-oidc.json" | cmp "$ERP4US_UI_PUBLIC_OIDC_FILE" -
grep -iq '^Cache-Control: no-store' "$scratch/headers"
