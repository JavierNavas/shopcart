#!/bin/sh
# El volumen de node_modules empieza vacío en una máquina limpia.
set -e
if [ ! -x node_modules/.bin/playwright ]; then
  npm ci --no-audit --no-fund
fi
exec "$@"
