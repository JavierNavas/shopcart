#!/bin/sh
# En una máquina limpia el volumen de node_modules está vacío: se instalan las dependencias
# (las del package-lock.json, binarios Linux) antes del primer comando.
set -e
if [ -f /workspace/backend/package-lock.json ] && [ ! -x /workspace/backend/node_modules/.bin/vitest ]; then
  echo ">> Instalando dependencias del backend (solo la primera vez)"
  npm --prefix /workspace/backend ci --no-audit --no-fund
fi
if [ -f /workspace/frontend/package-lock.json ] && [ ! -x /workspace/frontend/node_modules/.bin/vite ]; then
  echo ">> Instalando dependencias del frontend (solo la primera vez)"
  npm --prefix /workspace/frontend ci --no-audit --no-fund
fi
exec "$@"
