#!/usr/bin/env bash
# Regenera las capturas del README (docs/capturas/) sobre la base E2E recién sembrada.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose --profile e2e run --rm db-migrate-e2e
docker compose --profile e2e up --detach --build --force-recreate --no-deps --wait api-e2e web-e2e
docker compose --profile e2e run --rm --no-deps e2e npx playwright test -c playwright.capturas.config.ts
