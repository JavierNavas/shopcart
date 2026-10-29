#!/usr/bin/env bash
# Regenera el diagrama entidad-relación desde el esquema real de SQL Server:
#   1. Lee el catálogo de la base y escribe los .dot (completo y por módulo) y el bloque del README.
#   2. Dibuja cada .dot como SVG (escalable) y el completo también en PDF, con Graphviz.
#   3. Guarda la huella de los .dot para que las pruebas detecten imágenes desactualizadas.
# Uso (con la base levantada): database/er/generar.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

GRAPHVIZ_IMAGEN=alpine:3.20

docker compose --profile dev run --rm dev npm --prefix backend run --silent er

# Graphviz se instala como root dentro del contenedor; al final las imágenes quedan a nombre del usuario.
docker run --rm -v "$PWD/database/er:/er" -w /er "$GRAPHVIZ_IMAGEN" sh -c '
  set -e
  apk add --no-cache -q graphviz font-dejavu
  for f in *.dot; do
    echo ">> ${f%.dot}"
    dot -Tsvg "$f" -o "${f%.dot}.svg"
  done
  echo ">> ShopCart.pdf"
  dot -Tpdf ShopCart.dot -o ShopCart.pdf
  chown '"$(id -u):$(id -g)"' *.svg ShopCart.pdf'

cd database/er
# shellcheck disable=SC2046
cat $(ls *.dot | LC_ALL=C sort) | shasum -a 256 | cut -d' ' -f1 > huella.txt
echo "Diagrama ER actualizado en database/er (huella $(cat huella.txt))"
