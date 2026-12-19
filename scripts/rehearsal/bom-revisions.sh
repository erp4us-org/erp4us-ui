#!/usr/bin/env bash
# Qualify the exact BOM authoring owner independently of the alpha pins.
set -euo pipefail

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "${1:?Pass a fresh disposable checkout of Backend #562}"
backend_sha=8890831f0a4a3b1782ae67bc2c815f46d878780c
test "$(git rev-parse HEAD)" = "$backend_sha"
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
export NABS_BOM_BACKEND="$PWD"
export NABS_BOM_BACKEND_SHA="$backend_sha"
export NABS_BOM_UI_SHA
NABS_BOM_UI_SHA=$(git -C "$ui" rev-parse HEAD)
unset NABS_PLAYWRIGHT_FIXTURE_PORT NABS_E2E_STATIC_RUNTIME
unset NABS_REAL_OIDC_E2E NABS_EXECUTION_E2E NABS_MASTER_DATA_IMAGE

compose() {
    docker compose --env-file .env -f compose.yaml -f compose.manufacturing.yaml "$@"
}

cleanup() {
    local status=$?
    compose down --volumes || exit 1
    exit "$status"
}

NABS_ENV_FILE=.env sh scripts/init-dev.sh
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
python3 tests/integration/identity_fixture.py
compose config --quiet
compose build master-data manufacturing
compose up --no-build -d master-data manufacturing
compose run --rm -T manufacturing-seed
python3 tests/integration/manufacturing.py

(cd -- "$ui" && npm run test:e2e -- tests/bom-revision-live.spec.ts tests/bom-explorer-live.spec.ts --workers=1)
