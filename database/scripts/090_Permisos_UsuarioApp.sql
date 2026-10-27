-- Usuario de la aplicación: solo puede ejecutar stored procedures (constitución I, FR-033).
-- $(AppUser) y $(AppPassword) son variables de sqlcmd que pasa migrate.sh desde el .env.
-- CREATE LOGIN no acepta parámetros; este script es de despliegue y no recibe datos de usuarios.
SET NOCOUNT ON;
GO

IF SUSER_ID(N'$(AppUser)') IS NULL
    CREATE LOGIN [$(AppUser)] WITH PASSWORD = N'$(AppPassword)', CHECK_POLICY = ON, DEFAULT_DATABASE = [master];
GO

IF USER_ID(N'$(AppUser)') IS NULL
    CREATE USER [$(AppUser)] FOR LOGIN [$(AppUser)] WITH DEFAULT_SCHEMA = dbo;
GO

-- Los SP de dbo leen y escriben las tablas por ownership chaining (mismo dueño),
-- por eso el DENY sobre las tablas no los afecta.
GRANT EXECUTE ON SCHEMA::dbo TO [$(AppUser)];
DENY SELECT, INSERT, UPDATE, DELETE ON SCHEMA::dbo TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Bitacora_Registrar TO [$(AppUser)];
GO
