#!/usr/bin/env bash
# Aplica database/scripts/*.sql y database/seeds/*.sql en orden alfabético.
# Registra cada archivo aplicado en dbo.SchemaVersiones para no repetirlo.
# Crea dos bases: la de desarrollo (con semillas) y la de pruebas <DB_NAME>_Test (sin semillas;
# cada test arma sus propios datos).
set -euo pipefail

SQLCMD=/opt/mssql-tools18/bin/sqlcmd
CONN=(-S "${DB_HOST:-db}" -U sa -P "$MSSQL_SA_PASSWORD" -C -b)
DB="${DB_NAME:-ShopCart}"

migrar() {
  local db="$1" con_semillas="$2"
  local dirs=(scripts)
  [[ "$con_semillas" == "si" ]] && dirs+=(seeds)

  echo ">> Creando base de datos ${db} si no existe"
  "$SQLCMD" "${CONN[@]}" -v DbName="$db" -Q "IF DB_ID(N'\$(DbName)') IS NULL CREATE DATABASE [\$(DbName)];"

  "$SQLCMD" "${CONN[@]}" -d "$db" -Q "
  IF OBJECT_ID(N'dbo.SchemaVersiones', N'U') IS NULL
  CREATE TABLE dbo.SchemaVersiones (
      IDSchemaVersion INT IDENTITY(1,1) CONSTRAINT PK_SchemaVersiones PRIMARY KEY,
      Archivo NVARCHAR(200) NOT NULL CONSTRAINT UQ_SchemaVersiones_Archivo UNIQUE,
      AplicadoEn DATETIME2(3) NOT NULL CONSTRAINT DF_SchemaVersiones_AplicadoEn DEFAULT SYSUTCDATETIME()
  );"

  for dir in "${dirs[@]}"; do
    for file in $(ls /database/$dir/*.sql 2>/dev/null | sort); do
      local name="$dir/$(basename "$file")"
      local applied
      applied=$("$SQLCMD" "${CONN[@]}" -d "$db" -h -1 -W -v Archivo="$name" \
        -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.SchemaVersiones WHERE Archivo = N'\$(Archivo)';")
      if [[ "$(echo "$applied" | tr -d '[:space:]')" == "0" ]]; then
        echo ">> [$db] Aplicando $name"
        "$SQLCMD" "${CONN[@]}" -d "$db" -i "$file" \
          -v DbName="$db" AppUser="${DB_APP_USER:-shopcart_app}" AppPassword="${DB_APP_PASSWORD:-}"
        "$SQLCMD" "${CONN[@]}" -d "$db" -v Archivo="$name" \
          -Q "INSERT INTO dbo.SchemaVersiones (Archivo) VALUES (N'\$(Archivo)');"
      else
        echo "-- [$db] Ya aplicado: $name"
      fi
    done
  done
}

migrar "$DB" si
migrar "${DB}_Test" no

echo ">> Migraciones completas"
