#!/usr/bin/env bash
# Aplica database/scripts/*.sql y database/seeds/*.sql en orden alfabético.
# Registra cada archivo aplicado en dbo.SchemaVersiones para no repetirlo.
set -euo pipefail

SQLCMD=/opt/mssql-tools18/bin/sqlcmd
CONN=(-S "${DB_HOST:-db}" -U sa -P "$MSSQL_SA_PASSWORD" -C -b)
DB="${DB_NAME:-ShopCart}"

echo ">> Creando base de datos ${DB} si no existe"
"$SQLCMD" "${CONN[@]}" -v DbName="$DB" -Q "IF DB_ID(N'\$(DbName)') IS NULL CREATE DATABASE [\$(DbName)];"

"$SQLCMD" "${CONN[@]}" -d "$DB" -Q "
IF OBJECT_ID(N'dbo.SchemaVersiones', N'U') IS NULL
CREATE TABLE dbo.SchemaVersiones (
    IDSchemaVersion INT IDENTITY(1,1) CONSTRAINT PK_SchemaVersiones PRIMARY KEY,
    Archivo NVARCHAR(200) NOT NULL CONSTRAINT UQ_SchemaVersiones_Archivo UNIQUE,
    AplicadoEn DATETIME2(3) NOT NULL CONSTRAINT DF_SchemaVersiones_AplicadoEn DEFAULT SYSUTCDATETIME()
);"

for dir in scripts seeds; do
  for file in $(ls /database/$dir/*.sql 2>/dev/null | sort); do
    name="$dir/$(basename "$file")"
    applied=$("$SQLCMD" "${CONN[@]}" -d "$DB" -h -1 -W -v Archivo="$name" \
      -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.SchemaVersiones WHERE Archivo = N'\$(Archivo)';")
    if [[ "$(echo "$applied" | tr -d '[:space:]')" == "0" ]]; then
      echo ">> Aplicando $name"
      "$SQLCMD" "${CONN[@]}" -d "$DB" -i "$file" \
        -v DbName="$DB" AppUser="${DB_APP_USER:-shopcart_app}" AppPassword="${DB_APP_PASSWORD:-}"
      "$SQLCMD" "${CONN[@]}" -d "$DB" -v Archivo="$name" \
        -Q "INSERT INTO dbo.SchemaVersiones (Archivo) VALUES (N'\$(Archivo)');"
    else
      echo "-- Ya aplicado: $name"
    fi
  done
done

echo ">> Migraciones completas"
