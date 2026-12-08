#!/usr/bin/env bash
# Qualify only the joined read, independently of the published alpha pins.
set -euo pipefail

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "${1:?Pass a fresh disposable checkout of Backend #338}"
backend_sha=6b364046920b13f52d7942573598829b6bd9b4dc
test "$(git rev-parse HEAD)" = "$backend_sha"
test -z "$(git status --porcelain --untracked-files=normal)"
for path in .env .dev-auth; do
    test ! -e "$path" && test ! -L "$path"
done
case "${COMPOSE_PROJECT_NAME:?Set the disposable Compose project}" in
    erp4us|erp4us-preview) echo 'Use a disposable project' >&2; exit 2 ;;
esac
export CI=1 ERP4US_TEST_RECEIPT_TIMING=1 ERP4US_PROCUREMENT_RECEIPT_TIMING_PROOF=1
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
export ERP4US_HEARTBEAT_SECONDS=2
export ERP4US_PROCUREMENT_BUDGET_POLICY_FILE=./contracts/examples/procurement/budget-policy-v1.json
export ERP4US_IDENTITY_DIR=./.dev-auth ERP4US_TEST_IDENTITY_DIR=./.dev-auth
export ERP4US_TEST_ENV_FILE=.env
export ERP4US_RECEIPT_TIMING_BACKEND="$PWD"
unset ERP4US_PLAYWRIGHT_FIXTURE_PORT ERP4US_E2E_STATIC_RUNTIME
unset ERP4US_REAL_OIDC_E2E ERP4US_EXECUTION_E2E

compose() {
    docker compose --env-file .env "$@"
}

cleanup() {
    local status=$?
    compose down --volumes || exit 1
    exit "$status"
}

ERP4US_ENV_FILE=.env sh scripts/init-dev.sh
export COMPOSE_FILE=compose.yaml:compose.delivery.yaml:compose.manufacturing.yaml:compose.sales.yaml:compose.sales-events.yaml:compose.inventory.yaml:compose.procurement.yaml:compose.procurement-approvals.yaml
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
python3 tests/integration/identity_fixture.py
compose config --quiet

owners=(master-data manufacturing sales inventory procurement delivery-init)
compose build "${owners[@]}"
# The upstream receiving overlay selects a proof build for the HTTP owner
# only; workers and fixtures keep the standard Inventory build.
export COMPOSE_FILE="$COMPOSE_FILE:tests/integration/compose.receiving-proof.yaml"
compose build --build-arg ERP4US_INVENTORY_RECEIVING_PROOF_BUILD=1 inventory
compose up --no-build -d master-data manufacturing sales sales-relay inventory inventory-worker inventory-plan-relay procurement procurement-worker
for seed in manufacturing-seed master-data-seed inventory-seed; do
    compose run --rm -T "$seed"
done
python3 tests/integration/purchase_receipt_timing.py

(cd -- "$ui" && npm run test:e2e -- tests/purchase-receipt-timing-live.spec.ts --workers=1)
