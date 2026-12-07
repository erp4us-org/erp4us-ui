#!/usr/bin/env bash
# Requires a fresh public backend checkout and a disposable Docker host.
set -euo pipefail

lane=${1:-}
case "$lane" in
    manufacturing-sales-procurement|real-oidc) ;;
    *) printf 'Usage: %s {manufacturing-sales-procurement|real-oidc}\n' "$0" >&2; exit 2 ;;
esac

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "$ui/.."
backend_sha=$(git rev-parse HEAD)
if [[ "$backend_sha" != 21b1b57d5a4d6fa2bff66930161309b688ffc884 ]]; then
    echo "Unexpected backend revision: $backend_sha" >&2
    exit 1
fi
for path in .env .dev-auth .erp4us-preview ui/public/demo-oidc.json "$ui/public/demo-oidc.json"; do
    if [[ -e "$path" || -L "$path" ]]; then
        echo "Rehearsal requires a fresh checkout: $path already exists" >&2
        exit 1
    fi
done
ui_sha=$(git -C "$ui" rev-parse HEAD)
if [[ "$ui_sha" == "$backend_sha" || "$ui_sha" != "${GITHUB_SHA:-$ui_sha}" ]]; then
    echo "Unexpected candidate UI revision: $ui_sha" >&2
    exit 1
fi
printf 'Lane: %s\nBackend: %s\nCandidate UI: %s\n' "$lane" "$backend_sha" "$ui_sha"

export CI=1
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-erp4us-ui-${lane}-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$$}"
export COMPOSE_PARALLEL_LIMIT=1
export ERP4US_HEARTBEAT_SECONDS=2
export ERP4US_PROCUREMENT_BUDGET_POLICY_FILE=./contracts/examples/procurement/budget-policy-v1.json
export ERP4US_PURCHASE_TERMS_E2E=1 ERP4US_BUDGET_APPROVAL_E2E=1
unset ERP4US_EXECUTION_E2E ERP4US_RECEIVING_OWNER_E2E ERP4US_PLAYWRIGHT_FIXTURE_PORT

compose_files=(
    -f compose.yaml -f compose.delivery.yaml -f compose.manufacturing.yaml
    -f compose.sales.yaml -f compose.sales-events.yaml -f compose.inventory.yaml
    -f compose.procurement.yaml -f compose.procurement-approvals.yaml
)
owners=(master-data manufacturing sales inventory procurement)
export ERP4US_PORT=8080 ERP4US_MANUFACTURING_PORT=8090 ERP4US_SALES_PORT=8092
export ERP4US_INVENTORY_PORT=8093 ERP4US_PROCUREMENT_PORT=8094
if [[ "$lane" == real-oidc ]]; then
    export ERP4US_PORT=8180 ERP4US_MANUFACTURING_PORT=8190 ERP4US_DIAGNOSTICS_PORT=8191
    export ERP4US_SALES_PORT=8192 ERP4US_INVENTORY_PORT=8193 ERP4US_PROCUREMENT_PORT=8194
    export ERP4US_IDENTITY_DIR=./.erp4us-preview
    export ERP4US_PREVIEW_BUDGET_APPROVALS=1 ERP4US_PREVIEW_PURCHASE_ISSUANCE=1 ERP4US_PREVIEW_RECEIVING=1
    export ERP4US_REAL_OIDC_E2E=1 ERP4US_PURCHASE_ISSUANCE_E2E=1 ERP4US_RECEIVING_BROWSER_E2E=1
    compose_files+=(-f compose.preview-identity.yaml -f compose.diagnostics.yaml)
    owners+=(diagnostics)
else
    export ERP4US_IDENTITY_DIR=./.dev-auth ERP4US_TEST_IDENTITY_DIR=./.dev-auth
    unset ERP4US_REAL_OIDC_E2E
    export ERP4US_MANUFACTURING_E2E=1 ERP4US_SALES_E2E=1 ERP4US_PROCUREMENT_E2E=1 ERP4US_MANUAL_DRAFT_E2E=1
    export ERP4US_SUPPLIER_CONFIRMATION_E2E=1
    export ERP4US_FROZEN_SHORTAGES_E2E=1
fi

compose() {
    docker compose --env-file .env -p "$COMPOSE_PROJECT_NAME" "${compose_files[@]}" "$@"
}

wait_for_health() {
    local port=$1 endpoint=$2 attempt
    for ((attempt = 0; attempt < 30; attempt++)); do
        if curl --fail --silent --max-time 2 "http://127.0.0.1:$port/health/$endpoint" >/dev/null; then
            return 0
        fi
        sleep 1
    done
    echo "Health check on loopback port $port failed: /health/$endpoint" >&2
    return 1
}

cleanup() {
    local result=$?
    trap - EXIT
    if (( result != 0 )); then
        compose ps --all || true
    fi
    if ! compose down --volumes --remove-orphans; then
        echo 'Rehearsal stack cleanup failed' >&2
        exit 1
    fi
    exit "$result"
}

docker compose version
docker info --format '{{.ServerVersion}}' >/dev/null
ERP4US_ENV_FILE=.env sh scripts/init-dev.sh
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
compose config --quiet
if [[ "${ERP4US_PREBUILT_IMAGES:-0}" == 1 ]]; then
    # The workflow has already verified the same-run archives with the pinned
    # backend helper. Re-tag only exact local images for this isolated project.
    for service in "${owners[@]}" article-delivery; do
        source="erp4us-ci-$service:latest"
        test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$source")" = linux/amd64
        test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$source")" = "$backend_sha"
        docker tag "$source" "$COMPOSE_PROJECT_NAME-$service"
    done
    # Refuse any mismatched Compose image override instead of falling back to
    # a registry pull or an unverified source build.
    config=$(compose config --format json)
    for service in "${owners[@]}" delivery-init; do
        image_service=$service
        if [[ "$service" == delivery-init ]]; then image_service=article-delivery; fi
        test "$(jq -er --arg service "$service" '.services[$service].image' <<< "$config")" = "$COMPOSE_PROJECT_NAME-$image_service"
    done
elif [[ "${GITHUB_ACTIONS:-false}" == true ]]; then
    echo 'Hosted rehearsal requires verified same-run backend images' >&2
    exit 1
else
    compose build "${owners[@]}" delivery-init
fi

if [[ "$lane" == real-oidc ]]; then
    # The caller must verify provenance and pull the qualified artifact before the rehearsal.
    # No source-build fallback: a missing or mismatched artifact is a failed lane.
    selection=$(python3 scripts/quality/identity-image-pin.py)
    grep -Fxq 'qualified=true' <<< "$selection"
    identity_pin=$(jq -er .image infrastructure/preview-identity-image.json)
    identity_expected=$(docker image inspect --format '{{.Id}}' "$identity_pin")
    test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$identity_pin")" = linux/amd64
    test "$(docker image inspect --format '{{.Id}}' erp4us-preview-keycloak:26.8.2-guava33.8.0)" = "$identity_expected"
    # Match the upstream hosted proof: only the Inventory HTTP owner uses this image.
    compose_files+=(-f tests/integration/compose.receiving-proof.yaml)
    compose build --build-arg ERP4US_INVENTORY_RECEIVING_PROOF_BUILD=1 inventory
    compose --profile seed config --format json | jq -e --arg normal "$COMPOSE_PROJECT_NAME-inventory" '
      .services as $services
      | ($services.inventory.image == "erp4us-ci-inventory-receiving-proof:latest")
        and (["inventory-seed", "inventory-consumer-init", "inventory-worker", "inventory-plan-relay"]
          | all(.[]; $services[.].image == $normal))
    ' >/dev/null
    python3 scripts/preview-identity.py prepare
    compose up --no-build --pull never -d preview-identity
    python3 scripts/preview-identity.py configure
    # The pinned helper writes only to the backend's ui/ tree.
    if [[ -z "${ERP4US_UI_RUNTIME_IMAGE:-}" ]]; then
        cp ui/public/demo-oidc.json "$ui/public/demo-oidc.json"
    fi
    identity_container=$(compose ps -q preview-identity)
    identity_image=$(docker inspect --format '{{.Image}}' "$identity_container")
    test "$identity_image" = "$identity_expected"
    sh scripts/scan-preview-identity.sh "$identity_image" "${RUNNER_TEMP:-${TMPDIR:-$PWD}}/$COMPOSE_PROJECT_NAME-identity-scan"
else
    python3 tests/integration/identity_fixture.py
fi

compose up --no-build -d --wait --wait-timeout 90 nats
# Capture the initializer's exit status even if it exits before Compose can attach.
compose run --rm --no-deps -T delivery-init
compose up --no-build -d "${owners[@]}" sales-relay article-relay
compose run --rm -T manufacturing-seed
compose run --rm -T master-data-seed
compose run --rm -T inventory-seed
compose up --no-build -d inventory-worker inventory-plan-relay procurement-worker
for port in "$ERP4US_PORT" "$ERP4US_MANUFACTURING_PORT" "$ERP4US_SALES_PORT" \
    "$ERP4US_INVENTORY_PORT" "$ERP4US_PROCUREMENT_PORT"; do
    wait_for_health "$port" ready
done

if [[ -n "${ERP4US_UI_RUNTIME_IMAGE:-}" ]]; then
    compose_files+=(-f "$ui/runtime/compose.yaml")
    if [[ "$lane" == real-oidc ]]; then
        export ERP4US_UI_PUBLIC_OIDC_FILE="$PWD/ui/public/demo-oidc.json"
        compose_files+=(-f "$ui/runtime/compose.oidc.yaml")
    fi
    compose config --quiet
    compose up --no-build --pull never --wait --wait-timeout 60 workspace-ui
    ui_container=$(compose ps -q workspace-ui)
    test "$(docker inspect --format '{{.Image}}' "$ui_container")" = \
        "$(docker image inspect --format '{{.Id}}' "$ERP4US_UI_RUNTIME_IMAGE")"
    export ERP4US_E2E_STATIC_RUNTIME=1
else
    unset ERP4US_E2E_STATIC_RUNTIME
fi

if [[ "$lane" == real-oidc ]]; then
    wait_for_health "$ERP4US_DIAGNOSTICS_PORT" live
    npm --prefix "$ui" run test:e2e -- --workers=1 --trace=off tests/preview-signin.spec.ts
else
    npm --prefix "$ui" run test:e2e -- --workers=1 --trace=off \
        tests/manufacturing.spec.ts tests/sales-confirmation.spec.ts tests/manual-purchase-live.spec.ts
fi
