-- Reinicio de una base en desarrollo. Lo ejecuta migrate.sh con -v DbName=<base>.
-- RESTRICTED_USER deja fuera a la aplicación. No se usa SINGLE_USER: con la API encendida, una conexión
-- podía quedarse con el único lugar antes del DROP, y sus reintentos de conexión provocan deadlocks.
-- RESTRICTED_USER respeta a sa y db_owner, así que sus sesiones se cierran con KILL.
-- Si algo falla, la base vuelve a MULTI_USER: nunca debe quedar inaccesible para la aplicación.
IF DB_ID(N'$(DbName)') IS NOT NULL
BEGIN
    BEGIN TRY
        ALTER DATABASE [$(DbName)] SET RESTRICTED_USER WITH ROLLBACK IMMEDIATE;

        DECLARE @Cerrar NVARCHAR(MAX) = N'';
        SELECT @Cerrar += CONCAT(N'KILL ', session_id, N';')
        FROM sys.dm_exec_sessions
        WHERE database_id = DB_ID(N'$(DbName)') AND is_user_process = 1 AND session_id <> @@SPID;
        EXEC sys.sp_executesql @Cerrar;

        DROP DATABASE [$(DbName)];
    END TRY
    BEGIN CATCH
        IF DB_ID(N'$(DbName)') IS NOT NULL
            ALTER DATABASE [$(DbName)] SET MULTI_USER WITH ROLLBACK IMMEDIATE;
        THROW;
    END CATCH
END
