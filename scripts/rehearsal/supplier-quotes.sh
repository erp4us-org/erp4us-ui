#!/usr/bin/env bash
# Qualify the isolated quote workflow against the exact reviewed owners.
set -euo pipefail

ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd -- "${1:?Pass a fresh disposable checkout of Backend #373}"
backend_sha=5ccf7b9dd5d452053f2d5f6f2e94e1bd11783cf0
test "$(git rev-parse HEAD)" = "$backend_sha"
test -z "$(git status --porcelain --untracked-files=normal)"
for path in .env .dev-auth; do
    test ! -e "$path" && test ! -L "$path"
done
case "${COMPOSE_PROJECT_NAME:?Set the disposable Compose project}" in
    erp4us|erp4us-preview) echo 'Use a disposable project' >&2; exit 2 ;;
esac
export CI=1
export COMPOSE_PARALLEL_LIMIT="${COMPOSE_PARALLEL_LIMIT:-1}"
export ERP4US_IDENTITY_DIR=./.dev-auth ERP4US_TEST_IDENTITY_DIR=./.dev-auth
export ERP4US_TEST_ENV_FILE=.env ERP4US_SUPPLIER_QUOTE_BACKEND="$PWD"
unset ERP4US_PLAYWRIGHT_FIXTURE_PORT ERP4US_E2E_STATIC_RUNTIME
unset ERP4US_REAL_OIDC_E2E ERP4US_EXECUTION_E2E ERP4US_MASTER_DATA_IMAGE

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export QUOTE_REVIEW_KEY="$scratch/review.key"
head -c 32 /dev/urandom > "$QUOTE_REVIEW_KEY"
# The read-only bind mount must be readable by the non-root owner process.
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

compose() {
    docker compose --env-file .env -f compose.yaml -f compose.delivery.yaml \
        -f compose.procurement.yaml -f "$scratch/quote-review.yaml" "$@"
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
compose build master-data procurement
compose up --no-build -d master-data procurement

(cd -- "$ui" && npm run test:e2e -- tests/supplier-quote-live.spec.ts --workers=1)
