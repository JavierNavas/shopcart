#!/usr/bin/env bash
# Aplica database/scripts/*.sql y database/seeds/*.sql en orden alfabético.
# Registra cada archivo aplicado (con su hash) en dbo.SchemaVersiones:
#   - Tablas, catálogos, permisos y semillas se aplican una sola vez.
#   - Scripts repetibles (nombre con _SP_, _VW_ o _FU_, escritos con CREATE OR ALTER) se vuelven a
#     aplicar cuando su contenido cambia.
# Crea dos bases: la de desarrollo (con semillas) y la de pruebas <DB_NAME>_Test (sin semillas;
# cada test arma sus propios datos).
# RESET_DB=si borra ambas bases antes de migrar (solo para desarrollo).
# SOLO_E2E=si recrea únicamente <DB_NAME>_E2E, con semillas, para las pruebas de Playwright: cada corrida
# empieza con existencias y pedidos conocidos, sin tocar las otras dos bases.
set -euo pipefail

SQLCMD=/opt/mssql-tools18/bin/sqlcmd
CONN=(-S "${DB_HOST:-db}" -U sa -P "$MSSQL_SA_PASSWORD" -C -b)
DB="${DB_NAME:-ShopCart}"

es_repetible() {
  [[ "$1" == *_SP_* || "$1" == *_VW_* || "$1" == *_FU_* ]]
}

borrar_base() {
  local db="$1"
  echo ">> RESET_DB: borrando ${db}"
  # RESTRICTED_USER y no SINGLE_USER: con la API encendida, una conexión suya podía quedarse con el único
  # lugar entre el ALTER y el DROP; el DROP fallaba y la base quedaba sin reiniciar y en un solo usuario.
  "$SQLCMD" "${CONN[@]}" -v DbName="$db" -Q "
  IF DB_ID(N'\$(DbName)') IS NOT NULL
  BEGIN
      ALTER DATABASE [\$(DbName)] SET RESTRICTED_USER WITH ROLLBACK IMMEDIATE;
      DROP DATABASE [\$(DbName)];
  END"
}

migrar() {
  local db="$1" con_semillas="$2"
  local dirs=(scripts)
  [[ "$con_semillas" == "si" ]] && dirs+=(seeds)

  echo ">> Creando base de datos ${db} si no existe"
  "$SQLCMD" "${CONN[@]}" -v DbName="$db" -Q "IF DB_ID(N'\$(DbName)') IS NULL CREATE DATABASE [\$(DbName)];"

  # Lecturas sin bloqueos (ADR-35): leen la última versión confirmada en lugar de esperar a las escrituras
  # de otras transacciones. Lo que exige exclusión (reservas, cupones, claves) usa UPDLOCK o UPDATE condicional.
  "$SQLCMD" "${CONN[@]}" -v DbName="$db" -Q "
  IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'\$(DbName)' AND is_read_committed_snapshot_on = 0)
      ALTER DATABASE [\$(DbName)] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;"

  "$SQLCMD" "${CONN[@]}" -d "$db" -Q "
  IF OBJECT_ID(N'dbo.SchemaVersiones', N'U') IS NULL
  CREATE TABLE dbo.SchemaVersiones (
      IDSchemaVersion INT IDENTITY(1,1) CONSTRAINT PK_SchemaVersiones PRIMARY KEY,
      Archivo NVARCHAR(200) NOT NULL CONSTRAINT UQ_SchemaVersiones_Archivo UNIQUE,
      Hash CHAR(64) NULL,
      AplicadoEn DATETIME2(3) NOT NULL CONSTRAINT DF_SchemaVersiones_AplicadoEn DEFAULT SYSUTCDATETIME()
  );
  IF COL_LENGTH(N'dbo.SchemaVersiones', N'Hash') IS NULL
      ALTER TABLE dbo.SchemaVersiones ADD Hash CHAR(64) NULL;"

  for dir in "${dirs[@]}"; do
    for file in $(ls /database/$dir/*.sql 2>/dev/null | sort); do
      local name hash registrado
      name="$dir/$(basename "$file")"
      hash=$(sha256sum "$file" | cut -d' ' -f1)
      registrado=$("$SQLCMD" "${CONN[@]}" -d "$db" -h -1 -W -v Archivo="$name" \
        -Q "SET NOCOUNT ON; SELECT ISNULL(MAX(Hash), 'APLICADO') FROM dbo.SchemaVersiones WHERE Archivo = N'\$(Archivo)' HAVING COUNT(*) > 0;" \
        | tr -d '[:space:]')

      if [[ -z "$registrado" ]] || { es_repetible "$name" && [[ "$registrado" != "$hash" ]]; }; then
        echo ">> [$db] Aplicando $name"
        # -I: QUOTED_IDENTIFIER ON (lo exigen índices filtrados, columnas calculadas y los SP que los usan)
        if [[ "$dir" == seeds ]]; then
          # Las semillas llaman a los mismos SP que el API y cada uno devuelve filas: se descartan y solo se
          # ven los mensajes (-r1 manda errores y PRINT a stderr).
          "$SQLCMD" "${CONN[@]}" -I -r1 -d "$db" -i "$file" > /dev/null
        else
          "$SQLCMD" "${CONN[@]}" -I -d "$db" -i "$file" \
            -v DbName="$db" AppUser="${DB_APP_USER:-shopcart_app}" AppPassword="${DB_APP_PASSWORD:-}"
        fi
        "$SQLCMD" "${CONN[@]}" -d "$db" -v Archivo="$name" Hash="$hash" -Q "
        SET NOCOUNT ON;
        MERGE dbo.SchemaVersiones AS t
        USING (SELECT N'\$(Archivo)' AS Archivo) AS s ON t.Archivo = s.Archivo
        WHEN MATCHED THEN UPDATE SET Hash = '\$(Hash)', AplicadoEn = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN INSERT (Archivo, Hash) VALUES (s.Archivo, '\$(Hash)');"
      else
        echo "-- [$db] Ya aplicado: $name"
      fi
    done
  done
}

if [[ "${SOLO_E2E:-no}" == "si" ]]; then
  borrar_base "${DB}_E2E"
  migrar "${DB}_E2E" si
  echo ">> Base de pruebas E2E lista"
  exit 0
fi

if [[ "${RESET_DB:-no}" == "si" ]]; then
  borrar_base "$DB"
  borrar_base "${DB}_Test"
fi

migrar "$DB" si
migrar "${DB}_Test" no

echo ">> Migraciones completas"
