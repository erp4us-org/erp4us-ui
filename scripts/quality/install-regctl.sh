#!/bin/bash
set -euo pipefail

destination=$1
mkdir -p "$destination"
cd "$destination"
curl --fail --silent --show-error --location --retry 3 --max-time 120 \
  https://github.com/regclient/regclient/releases/download/v0.12.0/regctl-linux-amd64 -o regctl
echo '5d29de7d03b04b50e03d7504bf57430d0d0cb434ffa126989b09960f1b0180e4  regctl' | sha256sum --check --strict
chmod +x regctl
