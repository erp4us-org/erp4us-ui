#!/usr/bin/env bash
# Two private, disposable profiles using the same UI image.
set -euo pipefail

: "${TMPDIR:?use a private scratch directory}"
: "${COMPOSE_PROJECT_NAME:?select the disposable Compose project}"
: "${ERP4US_UI_RUNTIME_IMAGE:?load and select the tested UI image}"
: "${ERP4US_IDENTITY_IMAGE:?verify and pull the qualified identity artifact}"
[[ "$ERP4US_IDENTITY_IMAGE" =~ ^ghcr\.io/erp4us-org/preview-keycloak@sha256:[0-9a-f]{64}$ ]]
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ERP4US_IDENTITY_IMAGE")" = linux/amd64
identity_image_id=$(docker image inspect --format '{{.Id}}' "$ERP4US_IDENTITY_IMAGE")
ui=$(cd -- "$(dirname -- "$0")/../.." && pwd)
backend=$(cd -- "${1:?supply a clean checkout of the pinned Backend}" && pwd)
backend_sha=$(git -C "$backend" rev-parse HEAD)
partner_search_image=${ERP4US_PARTNER_SEARCH_IMAGE:-}
if [[ -n "$partner_search_image" ]]; then
    test "$backend_sha" = 3b8f324edc6332a0f0432bfc0b068c781aa737dd
    test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$partner_search_image")" = linux/amd64
    test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$partner_search_image")" = "$backend_sha"
    partner_search_image_id=$(docker image inspect --format '{{.Id}}' "$partner_search_image")
else
    test "$backend_sha" = ca5dd67427c47979666f21918966fcad0c78661d
fi
test "$(node --version)" = "v$(cat "$ui/.nvmrc")"
registry_binary=${ERP4US_HTTPS_REGISTRY_BINARY:-}
export ERP4US_HTTPS_UI_SHA
ERP4US_HTTPS_UI_SHA=$(git -C "$ui" rev-parse HEAD)
if [[ -n "$registry_binary" ]]; then
    registry_pin=2f374404ce21b405cd0099e9145c2f76b3d0694e
    test -n "$partner_search_image"
    test "$(git -C "${ERP4US_HTTPS_REGISTRY_CHECKOUT:?supply the reviewed Registry checkout}" rev-parse HEAD)" = "$registry_pin"
    test -x "$registry_binary"
    git -C "$ui" diff --quiet HEAD
    test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$ERP4US_UI_RUNTIME_IMAGE")" = "$ERP4US_HTTPS_UI_SHA"
    printf 'Registry development source: %s\n' "$registry_pin"
    printf 'Registry binary SHA-256: %s\n' "$(sha256sum < "$registry_binary" | cut -d ' ' -f1)"
fi
export HTTPS_FIXTURE_UID HTTPS_FIXTURE_GID
node=$(realpath "$(command -v node)")
HTTPS_FIXTURE_UID=$(id -u)
HTTPS_FIXTURE_GID=$(id -g)
test "$HTTPS_FIXTURE_UID" != 0
command -v certutil >/dev/null
test -z "$(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME")"

scratch=$(mktemp -d "$TMPDIR/workspace-https.XXXXXX")
# Public files and their staged directories must be readable by the image UIDs.
# mktemp keeps the host scratch private; account and CA key files stay private.
umask 022
compose() {
    docker compose --profile probe --profile workspace-assistant --env-file "$scratch/fixture.env" \
        -f "$backend/compose.yaml" \
        -f "$ui/runtime/compose.yaml" \
        -f "$ui/runtime/compose.https-smoke.yaml" "$@"
}
cleanup() {
    local result=$?
    if [[ -f "$scratch/fixture.env" && -n "${fixture_dir:-}" ]]; then
        if (( result != 0 )); then compose ps --all || true; fi
        compose down --volumes || result=1
    fi
    rm -rf -- "$scratch"
    exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
ERP4US_ENV_FILE="$scratch/fixture.env" sh "$backend/scripts/init-dev.sh"
if [[ -n "$registry_binary" ]]; then
    printf 'REGISTRY_FIXTURE_MONGO_PASSWORD=%s\n' "$(openssl rand -hex 24)" >> "$scratch/fixture.env"
fi
export PYTHONDONTWRITEBYTECODE=1

for profile in north south; do
    printf 'Rehearsing the %s HTTPS profile\n' "$profile"
    unset HTTPS_MASTER_DATA_IMAGE
    export ERP4US_HTTPS_PARTNER_SEARCH=0 ERP4US_HTTPS_WORKSPACE_ASSISTANT=0
    if [[ "$profile" == south && -n "$partner_search_image" ]]; then
        export HTTPS_MASTER_DATA_IMAGE="$partner_search_image" ERP4US_HTTPS_PARTNER_SEARCH=1
        if [[ -n "$registry_binary" ]]; then
            export ERP4US_HTTPS_WORKSPACE_ASSISTANT=1
        fi
    fi
    fixture_dir="$scratch/$profile"
    export HTTPS_WORKSPACE_HOST="workspace.$profile.test" HTTPS_IDENTITY_HOST="login.$profile.test"
    workspace="https://$HTTPS_WORKSPACE_HOST:8443"
    issuer="https://$HTTPS_IDENTITY_HOST:8443/realms/erp4us-preview"
    mkdir -p "$fixture_dir"/{ingress,keycloak,mongo,mongo-startup,owner,probe/browser-home/.pki/nssdb,public,registry}
    tls="$fixture_dir/ingress"
    # Trust only the disposable CA in the dedicated browser home; use normal TLS verification.
    openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=ERP4US $profile fixture CA" \
        -keyout "$fixture_dir/ca.key" -out "$tls/ca.crt" >/dev/null 2>&1
    chmod 600 "$fixture_dir/ca.key"
    openssl req -new -newkey rsa:2048 -nodes -subj "/CN=$HTTPS_WORKSPACE_HOST" \
        -keyout "$tls/server.key" -out "$fixture_dir/server.csr" >/dev/null 2>&1
    printf 'subjectAltName=DNS:%s,DNS:%s\nextendedKeyUsage=serverAuth\n' \
        "$HTTPS_WORKSPACE_HOST" "$HTTPS_IDENTITY_HOST" > "$fixture_dir/extensions"
    openssl x509 -req -days 1 -in "$fixture_dir/server.csr" \
        -CA "$tls/ca.crt" -CAkey "$fixture_dir/ca.key" -set_serial 1 \
        -extfile "$fixture_dir/extensions" -out "$tls/server.crt" >/dev/null 2>&1
    # Two distinct non-root services read the synthetic leaf key below the private scratch directory.
    chmod 644 "$tls/server.key"
    nss="$fixture_dir/probe/browser-home/.pki/nssdb"
    certutil -N --empty-password -d "sql:$nss"
    certutil -A -d "sql:$nss" -n "ERP4US $profile fixture CA" -t 'C,,' -i "$tls/ca.crt"

    python3 - "$backend" "$fixture_dir" "$workspace" "$issuer" <<'PY'
import importlib.util
import os
import sys
from pathlib import Path

backend, directory, workspace, issuer = sys.argv[1:]
spec = importlib.util.spec_from_file_location(
    "preview_identity", Path(backend) / "scripts/preview-identity.py"
)
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
fixture.ORIGIN = workspace
fixture.ISSUER = issuer
assistant = os.environ["ERP4US_HTTPS_WORKSPACE_ASSISTANT"] == "1"
if assistant:
    operator = "a2320166-c14a-4677-afe0-f328f03283d9"
    model_reader = "e7011a88-6c77-41e2-a946-c7ca3d8ba480"
    fixture.USERS["model-operator"] = operator
    fixture.USERS["model-reader"] = model_reader
fixture.prepare(Path(directory) / "identity")
public = {"workspaceOrigin": workspace, "issuer": issuer, "clientId": fixture.CLIENT}
if os.environ["ERP4US_HTTPS_PARTNER_SEARCH"] == "1":
    # Seed disposable records through the owner using only this local test realm.
    policy = fixture.identity_policy(issuer)
    policy["principals"][fixture.USERS["production"]]["grants"][0]["permissions"].extend(
        ["master-data.partner.register", "master-data.classification.read"]
    )
    if assistant:
        grant = "registry.workspace-model.admin"
        policy["principals"][operator] = {
            "actor_id": operator,
            "grants": [
                fixture.grant(fixture.NOVA, [
                    grant, "registry.workspace-model.policy.write",
                    "master-data.article.read", "master-data.article.register",
                ]),
                fixture.grant(fixture.OTHER, [
                    grant, "registry.workspace-model.policy.write", "master-data.article.read",
                ]),
            ],
        }
        policy["principals"][model_reader] = {
            "actor_id": model_reader,
            "grants": [fixture.grant(fixture.NOVA, [grant])],
        }
    fixture.save(Path(directory) / "identity/identity-policy.json", policy, 0o644)
if assistant:
    public["workspaceAssistant"] = True
    registry = Path(directory) / "registry"
    tenant, organization = fixture.NOVA
    fixture.save(registry / "approval.json", {
        "publisherId": "synthetic:workspace-https",
        "bundleSha256": "2a1d0ad7b8ab85dd26e00d6f8123eedf2fedf7f39501bc9f2298a64be491e65f",
        "tenantId": tenant,
        "organizationId": organization,
        "operatorActorId": operator,
    }, 0o644)
    fixture.save(registry / "workspace-models.json", {
        "master_data": "127.0.0.1:8080",
        "inventory": "127.0.0.1:8093",
        "model": {
            "scope": {"tenant": tenant, "organization": organization},
            "egress": "loopback_no_upstream",
            "calls_per_minute": 12,
            "editable_assistant": True,
            "profiles": {key: {
                "capability": "text",
                "openai": {
                    "endpoint": "127.0.0.1:8081",
                    "model": "https-workspace-mock",
                    "max_input_tokens": 1024,
                },
                "json_mode": True,
                "cost": "free",
                "loopback_mock": True,
            } for key in ("mock", "mock-deep")},
            "assistant": {},
            "budget": {
                "monthly_limit_micro_eur": 20_000_000,
                "ledger_file": "/tmp/workspace-budget.json",
                "public_demo": True,
            },
        },
    }, 0o644)
fixture.save(Path(directory) / "public/demo-oidc.json", public, 0o644)
PY
    cp "$tls"/server.{crt,key} "$fixture_dir/keycloak/"
    mv "$fixture_dir/identity/realm/erp4us-preview-realm.json" "$fixture_dir/keycloak/"
    mv "$fixture_dir/identity/identity-policy.json" "$fixture_dir/owner/"
    mv "$fixture_dir/identity/credentials.json" "$fixture_dir/probe/synthetic-accounts.json"
    install -m 0644 "$backend/infrastructure/compose/"{start-mongo,init-replica-set}.sh "$fixture_dir/mongo/"
    install -m 0644 "$backend/infrastructure/compose/init-master-data.sh" "$fixture_dir/mongo-startup/"
    cp "$node" "$fixture_dir/probe/node"
    mkdir -p "$fixture_dir/probe/"{tests/support,node_modules/@playwright}
    cp "$ui/playwright.config.ts" "$fixture_dir/probe/"
    cp "$ui/tests/https-workspace.spec.ts" "$fixture_dir/probe/tests/"
    cp "$ui/tests/support/"{administration,design-reference,preview-browser,workspace-preferences,workspace-search}.ts "$fixture_dir/probe/tests/support/"
    cp -R "$ui/node_modules/"{playwright,playwright-core} "$fixture_dir/probe/node_modules/"
    cp -R "$ui/node_modules/@playwright/test" "$fixture_dir/probe/node_modules/@playwright/"
    if [[ "$ERP4US_HTTPS_WORKSPACE_ASSISTANT" == 1 ]]; then
        install -m 0755 "$registry_binary" "$fixture_dir/registry/registry"
        install -m 0644 "$ui/tests/support/https-workspace-registry.mjs" "$fixture_dir/registry/run.mjs"
        cat > "$fixture_dir/mongo-startup/init-registry-fixture.sh" <<'MONGO'
#!/bin/sh
mongosh --quiet --norc --eval '
db.getSiblingDB("registry").createUser({
  user: "registry_fixture",
  pwd: process.env.REGISTRY_FIXTURE_MONGO_PASSWORD,
  roles: [{role: "readWrite", db: "registry"}]
});
'
MONGO
        cat > "$fixture_dir/ingress/workspace-registry.locations" <<'NGINX'
    resolver 127.0.0.11 valid=5s;
    set $registry http://workspace-registry:8096;
    location = /v1/workspace/goals {
        if ($is_args != "") { return 404; }
        add_header Cache-Control no-store always;
        if ($request_method = HEAD) {
            add_header X-Erp4us-Workspace-Assistant-Contract assistant-v1;
            add_header Cache-Control no-store always;
            return 204;
        }
        if ($request_method != POST) { return 405; }
        proxy_hide_header Cache-Control;
        proxy_pass $registry;
    }
    location = /v1/admin/workspace-models {
        if ($is_args != "") { return 404; }
        if ($request_method != GET) { return 405; }
        proxy_pass $registry;
    }
    location = /v1/admin/workspace-models/policy {
        if ($is_args != "") { return 404; }
        if ($request_method !~ ^(GET|PUT)$) { return 405; }
        proxy_pass $registry;
    }
    location ~ ^/v1/admin/workspace-models/(fast|assistant|reasoning|embedding)/connection-test$ {
        if ($is_args != "") { return 404; }
        if ($request_method != POST) { return 405; }
        proxy_pass $registry;
    }
NGINX
    fi
    cat > "$fixture_dir/ingress/default.conf" <<EOF
server {
    listen 8443 ssl;
    server_name $HTTPS_WORKSPACE_HOST;
    ssl_certificate /etc/nginx/conf.d/server.crt;
    ssl_certificate_key /etc/nginx/conf.d/server.key;
    access_log off;
    error_log /dev/null;
    include /etc/nginx/conf.d/*.locations;
    location / {
        proxy_set_header Host \$http_host;
        proxy_pass http://workspace-ui:8080;
    }
}
EOF
    compose config --quiet
    tar -C "$fixture_dir" -cf - ingress keycloak mongo mongo-startup owner probe public registry |
        compose run --rm --no-deps -T stage tar -C /fixture -xf -
    # Initialize the replica set before starting the JVM to avoid competing
    # with Keycloak during MongoDB's temporary-server startup.
    compose up --no-build --pull never -d --wait --wait-timeout 90 mongo mongo-init
    compose up --no-build --pull never -d keycloak workspace-ui workspace-ingress
    test "$(docker inspect --format '{{.Image}}' "$(compose ps -q workspace-ui)")" = \
        "$(docker image inspect --format '{{.Id}}' "$ERP4US_UI_RUNTIME_IMAGE")"
    test "$(docker inspect --format '{{.Image}}' "$(compose ps -q keycloak)")" = "$identity_image_id"
    # The fixture CA and network alias validate the actual Keycloak endpoint.
    if ! compose exec -T workspace-ingress curl --fail --silent \
        --retry 90 --retry-connrefused --retry-delay 2 --max-time 5 --cacert /etc/nginx/conf.d/ca.crt \
        "$issuer/protocol/openid-connect/certs" > "$fixture_dir/owner/issuer-jwks.json"; then
        printf 'Keycloak HTTPS JWKS unavailable in the %s fixture\n' "$profile" >&2
        exit 1
    fi
    compose run --rm --no-deps -T stage sh -ec 'cat > /fixture/owner/issuer-jwks.json' \
        < "$fixture_dir/owner/issuer-jwks.json"
    compose up --no-build --pull never -d --wait --wait-timeout 90 master-data
    if [[ "$ERP4US_HTTPS_PARTNER_SEARCH" == 1 ]]; then
        test "$(docker inspect --format '{{.Image}}' "$(compose ps -q master-data)")" = "$partner_search_image_id"
        printf 'Master Data partner search image: %s (%s)\n' "$partner_search_image_id" "$backend_sha"
    fi
    compose exec -T workspace-ingress curl --fail --silent --show-error \
        --retry 20 --retry-all-errors --retry-delay 1 --max-time 5 \
        http://master-data:8080/health/ready -o /dev/null
    if [[ "$ERP4US_HTTPS_WORKSPACE_ASSISTANT" == 1 ]]; then
        compose up --no-build --pull never -d workspace-registry
        compose exec -T workspace-ingress curl --fail --silent --show-error \
            --retry 20 --retry-all-errors --retry-delay 1 --max-time 5 \
            http://workspace-registry:8096/health/live -o /dev/null
    fi
    compose run --rm --no-deps -T browser ./node node_modules/playwright/cli.js test \
        --output /probe/browser-home/results --workers 1 --trace off tests/https-workspace.spec.ts
    if [[ "$ERP4US_HTTPS_WORKSPACE_ASSISTANT" == 1 ]]; then
        test "$(compose exec -T workspace-registry cat /tmp/model-calls)" = $'proposal\nanswer\nprobe'
        output="$ui/test-results/workspace-https"
        mkdir -p "$output"
        compose run --rm --no-deps -T stage sh -ec '
            cd /fixture/probe/browser-home/results
            find . -type f -name "design-reference-workspace-https-*" -print0 | tar --null -T - -cf -
        ' | tar -xf - -C "$output"
    fi
    compose down --volumes
    unset fixture_dir
done
