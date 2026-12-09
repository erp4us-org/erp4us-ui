#!/usr/bin/env bash
# Qualify the isolated discovery flow without changing the standard runtime pin.
set -euo pipefail

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "${1:?Pass a fresh disposable checkout of Backend #384}"
test "$(git rev-parse HEAD)" = be7646bf2b27754012d0ea10eeda7cff0ae8cc13
test -z "$(git status --porcelain --untracked-files=normal)"
for path in .env .dev-auth; do
    test ! -e "$path" && test ! -L "$path"
done
case "${COMPOSE_PROJECT_NAME:?Set the disposable Compose project}" in
    erp4us|erp4us-preview) echo 'Use a disposable project' >&2; exit 2 ;;
esac
export CI=1 ERP4US_PLANNED_QUOTE_BACKEND="$PWD"
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
export ERP4US_IDENTITY_DIR=./.dev-auth ERP4US_TEST_IDENTITY_DIR=./.dev-auth
export ERP4US_TEST_ENV_FILE=.env
unset ERP4US_PLAYWRIGHT_FIXTURE_PORT ERP4US_E2E_STATIC_RUNTIME
unset ERP4US_REAL_OIDC_E2E ERP4US_EXECUTION_E2E ERP4US_MASTER_DATA_IMAGE

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export QUOTE_REVIEW_KEY="$scratch/review.key"
head -c 32 /dev/urandom > "$QUOTE_REVIEW_KEY"
chmod 444 "$QUOTE_REVIEW_KEY"
cat > "$scratch/quote-review.yaml" <<'YAML'
services:
  procurement:
    environment:
      ERP4US_PROCUREMENT_SUPPLIER_QUOTE_REVIEW_KEY_FILE: /etc/erp4us/quote-review.key
    volumes:
      - type: bind
        source: ${QUOTE_REVIEW_KEY:?Generate disposable review key}
        target: /etc/erp4us/quote-review.key
        read_only: true
YAML

export COMPOSE_FILE="compose.yaml:compose.delivery.yaml:compose.manufacturing.yaml:compose.sales.yaml:compose.sales-events.yaml:compose.inventory.yaml:compose.procurement.yaml:$scratch/quote-review.yaml"
compose() {
    docker compose --env-file .env "$@"
}

cleanup() {
    local status=$?
    compose down --volumes || status=1
    rm -rf -- "$scratch"
    exit "$status"
}

ERP4US_ENV_FILE=.env sh scripts/init-dev.sh
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
python3 tests/integration/identity_fixture.py
compose config --quiet
compose build master-data manufacturing sales inventory procurement delivery-init
compose up --no-build -d master-data manufacturing sales sales-relay inventory inventory-worker inventory-plan-relay procurement procurement-worker
for seed in manufacturing-seed master-data-seed inventory-seed; do
    compose run --rm -T "$seed"
done

(cd -- "$ui" && npm run test:e2e -- tests/planned-quote-discovery-live.spec.ts --workers=1)
