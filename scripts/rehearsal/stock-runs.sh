#!/usr/bin/env bash
# Qualify the exact standalone stock run owners on a disposable Compose stack.
set -euo pipefail

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "${1:?Pass a fresh disposable checkout of Backend #605}"
export NABS_STOCK_RUN_BACKEND_SHA=96a72d3513296801d413fc08d0e83414b1d00db9
test "$(git rev-parse HEAD)" = "$NABS_STOCK_RUN_BACKEND_SHA"
test -z "$(git status --porcelain --untracked-files=normal)"
for path in .env .dev-auth; do
    test ! -e "$path" && test ! -L "$path"
done
case "${COMPOSE_PROJECT_NAME:?Set the disposable Compose project}" in
    nabs|nabs-preview) echo 'Use a disposable project' >&2; exit 2 ;;
esac
export CI=1
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
export NABS_IDENTITY_DIR=./.dev-auth NABS_TEST_IDENTITY_DIR=./.dev-auth
export NABS_TEST_ENV_FILE=.env
export NABS_STOCK_RUN_BACKEND="$PWD"
export COMPOSE_FILE="compose.yaml:compose.delivery.yaml:compose.manufacturing.yaml:compose.inventory.yaml:$ui/scripts/rehearsal/stock-runs.compose.yaml"
unset NABS_PLAYWRIGHT_FIXTURE_PORT NABS_E2E_STATIC_RUNTIME
unset NABS_REAL_OIDC_E2E NABS_EXECUTION_E2E NABS_MASTER_DATA_IMAGE

cleanup() {
    local status=$?
    docker compose down --volumes || exit 1
    exit "$status"
}

NABS_ENV_FILE=.env sh scripts/init-dev.sh
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
python3 tests/integration/identity_fixture.py
python3 "$ui/tests/support/stock-run-live.py" policy
docker compose config --quiet
docker compose build master-data manufacturing inventory
docker compose up --no-build --wait --wait-timeout 90 master-data manufacturing inventory
docker compose run --rm --no-deps -T inventory provision-warehouse
python3 "$ui/tests/support/stock-run-live.py" ready

(cd -- "$ui" && npm run test:e2e -- tests/stock-run-live.spec.ts --workers=1 --output=test-results/stock-run-live)
