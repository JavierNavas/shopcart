#!/usr/bin/env bash
# Corre solo las pruebas afectadas por los cambios de la rama.
#
#   scripts/pruebas.sh                  lo afectado por el diff contra develop (PRUEBAS_BASE para cambiarla)
#   scripts/pruebas.sh modulo carrito   un módulo
#   scripts/pruebas.sh todo             todas las pruebas (antes de main, del tag y en clon limpio)
#   scripts/pruebas.sh plan [archivos]  muestra qué correría, sin correr nada
#
# vitest --changed no ve los .sql y playwright --only-changed solo mira las pruebas modificadas,
# por eso la selección se hace aquí. Un archivo sin regla corre todo: ante la duda, se prueba de más.
set -euo pipefail

cd "$(dirname "$0")/.."
BASE="${PRUEBAS_BASE:-develop}"

backend=""
e2e=""
frontend=no
todo_backend=no
todo_e2e=no

todo() {
  todo_backend=si
  todo_e2e=si
  frontend=si
}

agregar_backend() { backend+="$*"$'\n'; }
agregar_e2e() { e2e+="$*"$'\n'; }

# Un módulo arrastra a los que dependen de él: checkout usa carrito, cupones, inventario y pedidos.
agregar_modulo() {
  local nombres etiquetas nombre
  case "$1" in
    carrito) nombres="carrito checkout" etiquetas="carrito compra" ;;
    catalogo) nombres="catalogo carrito inventario" etiquetas="tienda admin" ;;
    checkout) nombres="checkout pedidos idor" etiquetas="compra" ;;
    clientes | direcciones) nombres="checkout idor" etiquetas="compra" ;;
    cupones) nombres="cupones carrito checkout" etiquetas="carrito administracion" ;;
    inventario) nombres="inventario checkout pedidos" etiquetas="inventario" ;;
    pedidos) nombres="pedidos checkout reportes idor" etiquetas="compra operacion" ;;
    reportes) nombres="reportes" etiquetas="dashboard" ;;
    usuarios) nombres="usuarios acceso" etiquetas="administracion" ;;
    bitacora) nombres="bitacora" etiquetas="administracion" ;;
    *) return 1 ;;
  esac
  for nombre in $nombres; do
    agregar_backend "tests/api/$nombre"
    agregar_backend "tests/db/$nombre"
  done
  for nombre in $etiquetas; do
    agregar_e2e "@$nombre"
  done
}

clasificar() {
  local archivo="$1" modulo
  case "$archivo" in
    # Críticos: de ellos depende todo lo demás.
    database/scripts/*_Tablas_* | database/scripts/*_Ajuste_* | database/scripts/*_Catalogos_* | \
      database/scripts/*_Permisos_* | database/scripts/*_SP_Auth.sql | database/scripts/*_SP_Bitacora.sql | \
      database/migrate.sh | database/borrar_base.sql | docker-compose.yml | */package.json | */package-lock.json | \
      backend/src/db/* | backend/src/middlewares/* | backend/src/errors/* | backend/src/config/* | \
      backend/src/http/* | backend/src/modules/auth/*)
      todo
      ;;

    README.md | database/er/* | backend/scripts/*) agregar_backend tests/db/diagrama-er ;;
    *.md | .gitignore | .gitattributes) ;;
    scripts/pruebas.sh) agregar_backend tests/scripts ;;

    database/scripts/*_SP_*.sql)
      modulo="$(basename "$archivo" .sql)"
      modulo="$(printf '%s' "${modulo##*_SP_}" | tr '[:upper:]' '[:lower:]')"
      agregar_modulo "$modulo" || todo
      ;;
    database/seeds/*) todo_e2e=si ;;

    backend/src/docs/*) agregar_backend tests/api/documentacion ;;
    backend/src/modules/*)
      modulo="${archivo#backend/src/modules/}"
      agregar_modulo "${modulo%%/*}" || todo
      agregar_backend tests/api/documentacion
      ;;
    backend/tests/*.test.ts) agregar_backend "${archivo#backend/}" ;;

    frontend/e2e/*.spec.ts)
      modulo="$(basename "$archivo" .spec.ts)"
      agregar_e2e "@$modulo"
      ;;
    frontend/e2e/*) todo_e2e=si ;;
    # Una prueba unitaria no cambia lo que corre en el navegador.
    frontend/src/*.test.ts | frontend/src/*.test.tsx) frontend=si ;;
    frontend/src/api/admin*.ts)
      frontend=si
      agregar_e2e "@admin"
      agregar_e2e "@humo"
      ;;
    frontend/src/features/*)
      modulo="${archivo#frontend/src/features/}"
      frontend=si
      agregar_e2e "@${modulo%%/*}"
      agregar_e2e "@humo"
      ;;
    frontend/public/*)
      frontend=si
      agregar_e2e "@humo"
      ;;
    frontend/*)
      frontend=si
      todo_e2e=si
      ;;

    *) todo ;;
  esac
}

# Une una lista por líneas: ordenada, sin repetidos y con el separador indicado.
unir() {
  [ -n "$1" ] || return 0
  printf '%s' "$1" | LC_ALL=C sort -u | paste -sd "$2" -
}

resumir() {
  if [ "$todo_backend" = si ]; then
    plan_backend=todo
  else
    plan_backend="$(unir "$backend" ' ')"
    plan_backend="${plan_backend:-no}"
  fi
  if [ "$todo_e2e" = si ]; then
    plan_e2e=todo
  else
    plan_e2e="$(unir "$e2e" '|')"
    plan_e2e="${plan_e2e:-no}"
  fi
  echo "backend: $plan_backend"
  echo "frontend: $frontend"
  echo "e2e: $plan_e2e"
}

archivos_cambiados() {
  {
    git diff --name-only "$BASE"...HEAD
    git diff --name-only HEAD
    git ls-files --others --exclude-standard
  } | LC_ALL=C sort -u
}

en_docker() { docker compose --profile dev run --build --rm dev "$@"; }

correr_backend() {
  case "$plan_backend" in
    no) ;;
    todo) en_docker npm --prefix backend test ;;
    # shellcheck disable=SC2086 # cada ruta es un argumento
    *) en_docker npm --prefix backend test -- $plan_backend ;;
  esac
}

correr_frontend() {
  [ "$frontend" = si ] || return 0
  if [ ! -f frontend/package.json ]; then
    echo ">> Frontend: aún no hay proyecto, se omite"
    return 0
  fi
  en_docker npm --prefix frontend run verificar
}

correr_e2e() {
  [ "$plan_e2e" != no ] || return 0
  if [ ! -d frontend/e2e ]; then
    echo ">> E2E: aún no hay pruebas, se omite"
    return 0
  fi
  # Cada corrida recrea la base E2E con sus semillas y reconstruye su API y su web; la base de datos sigue viva.
  docker compose --profile e2e run --rm db-migrate-e2e
  docker compose --profile e2e up --detach --build --force-recreate --no-deps --wait api-e2e web-e2e
  if [ "$plan_e2e" = todo ]; then
    docker compose --profile e2e run --rm --no-deps e2e npx playwright test
  else
    docker compose --profile e2e run --rm --no-deps e2e npx playwright test --grep "$plan_e2e"
  fi
}

correr() {
  resumir
  correr_frontend
  correr_backend
  correr_e2e
}

accion="${1:-auto}"
[ $# -eq 0 ] || shift

case "$accion" in
  plan)
    for archivo in "$@"; do clasificar "$archivo"; done
    resumir
    ;;
  auto)
    cambios="$(archivos_cambiados)"
    for archivo in $cambios; do clasificar "$archivo"; done
    correr
    ;;
  modulo)
    modulo="${1:?Indique el módulo, por ejemplo: scripts/pruebas.sh modulo carrito}"
    if ! agregar_modulo "$modulo"; then
      agregar_e2e "@$modulo"
    fi
    correr
    ;;
  todo)
    todo
    correr
    ;;
  *)
    echo "Uso: scripts/pruebas.sh [plan [archivos] | modulo <nombre> | todo]" >&2
    exit 2
    ;;
esac
