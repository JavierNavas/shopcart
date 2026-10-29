#!/usr/bin/env bash
# Regenera el diagrama entidad-relación desde el esquema real de SQL Server:
#   1. Lee el catálogo de la base y escribe los .mmd (completo y por módulo) y el bloque del README.
#   2. Dibuja cada .mmd como SVG (escalable) y PNG en alta resolución con mermaid-cli.
#   3. Guarda la huella de los .mmd para que las pruebas detecten imágenes desactualizadas.
# Uso (con la base levantada): database/er/generar.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

MERMAID_CLI=minlag/mermaid-cli:11.4.2

docker compose --profile dev run --rm dev npm --prefix backend run --silent er

docker run --rm -u "$(id -u):$(id -g)" -v "$PWD/database/er:/data" --entrypoint sh "$MERMAID_CLI" -c '
  set -e
  for f in *.mmd; do
    base="${f%.mmd}"
    echo ">> $base"
    /home/mermaidcli/node_modules/.bin/mmdc -p /puppeteer-config.json -q -b white -i "$f" -o "$base.svg"
    # El PNG usa el ancho natural del SVG (si no, mermaid-cli lo encoge a 800 px): x3 si es pequeño, x2 si es grande.
    ancho=$(grep -o "viewBox=\"[^\"]*\"" "$base.svg" | head -1 | cut -d" " -f3 | cut -d. -f1)
    escala=3; [ "$ancho" -gt 3000 ] && escala=2
    /home/mermaidcli/node_modules/.bin/mmdc -p /puppeteer-config.json -q -b white -w "$((ancho + 40))" -s "$escala" -i "$f" -o "$base.png"
  done'

cd database/er
# shellcheck disable=SC2046
cat $(ls *.mmd | LC_ALL=C sort) | shasum -a 256 | cut -d' ' -f1 > huella.txt
echo "Diagrama ER actualizado en database/er (huella $(cat huella.txt))"
