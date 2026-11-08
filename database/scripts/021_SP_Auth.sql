-- Autenticación (RF-01). Contrato: specs/001-modelo-datos-auth/contracts/sp-auth-usuarios.md
-- La contraseña nunca llega a la BD: el API calcula y verifica el hash argon2id.
SET NOCOUNT ON;
GO

CREATE OR ALTER PROCEDURE dbo.SP_Auth_RegistrarCliente
    @Correo          NVARCHAR(254),
    @HashContrasena  VARCHAR(255),
    @Nombres         NVARCHAR(100),
    @Apellidos       NVARCHAR(100),
    @Telefono        VARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @CorreoNormalizado NVARCHAR(254) = LOWER(TRIM(@Correo));
    DECLARE @IDUsuario INT;

    BEGIN TRY
        BEGIN TRAN;

        -- UPDLOCK + HOLDLOCK bloquea el rango del correo: dos registros simultáneos se serializan.
        IF EXISTS (
            SELECT 1
            FROM dbo.Usuarios WITH (UPDLOCK, HOLDLOCK)
            WHERE Correo = @CorreoNormalizado)
            THROW 50101, 'CORREO_EN_USO|El correo ya está registrado', 1;

        INSERT INTO dbo.Usuarios (IDRol, Correo, HashContrasena, Nombres, Apellidos, Telefono)
        SELECT r.IDRol, @CorreoNormalizado, @HashContrasena, TRIM(@Nombres), TRIM(@Apellidos), @Telefono
        FROM dbo.Roles AS r
        WHERE r.Codigo = 'CLIENTE';

        SET @IDUsuario = SCOPE_IDENTITY();

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601)
            THROW 50101, 'CORREO_EN_USO|El correo ya está registrado', 1;
        THROW;
    END CATCH

    SELECT u.IDUsuario, u.Correo, u.Nombres, u.Apellidos, r.Codigo AS CodigoRol
    FROM dbo.Usuarios AS u
    JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE u.IDUsuario = @IDUsuario;
END
GO

-- Devuelve lo necesario para verificar la contraseña en el API (argon2). 0 filas = no existe.
CREATE OR ALTER PROCEDURE dbo.SP_Auth_ObtenerCredenciales
    @Correo NVARCHAR(254)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        u.IDUsuario,
        u.HashContrasena,
        r.Codigo AS CodigoRol,
        u.Activo,
        u.BloqueadoHasta
    FROM dbo.Usuarios AS u
    JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE u.Correo = LOWER(TRIM(@Correo));
END
GO

-- Suma un intento fallido en un solo UPDATE atómico; al llegar al máximo bloquea la cuenta.
CREATE OR ALTER PROCEDURE dbo.SP_Auth_RegistrarAccesoFallido
    @IDUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @MaxIntentos INT = (SELECT CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'MaxIntentosLogin');
    DECLARE @MinutosBloqueo INT = (SELECT CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'MinutosBloqueoLogin');

    BEGIN TRY
        BEGIN TRAN;

        UPDATE dbo.Usuarios
        SET IntentosFallidos = CASE WHEN IntentosFallidos + 1 >= @MaxIntentos THEN 0 ELSE IntentosFallidos + 1 END,
            BloqueadoHasta = CASE
                WHEN IntentosFallidos + 1 >= @MaxIntentos THEN DATEADD(MINUTE, @MinutosBloqueo, SYSUTCDATETIME())
                ELSE BloqueadoHasta
            END,
            ActualizadoEn = SYSUTCDATETIME()
        OUTPUT inserted.IntentosFallidos, inserted.BloqueadoHasta
        WHERE IDUsuario = @IDUsuario;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

-- Tras verificar la contraseña: reinicia intentos y guarda el refresh token (solo su hash).
CREATE OR ALTER PROCEDURE dbo.SP_Auth_RegistrarAccesoExitoso
    @IDUsuario  INT,
    @HashToken  BINARY(32),
    @Familia    UNIQUEIDENTIFIER,
    @ExpiraEn   DATETIME2(3)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Activo BIT;
    DECLARE @BloqueadoHasta DATETIME2(3);

    BEGIN TRY
        BEGIN TRAN;

        SELECT @Activo = Activo, @BloqueadoHasta = BloqueadoHasta
        FROM dbo.Usuarios WITH (UPDLOCK, ROWLOCK)
        WHERE IDUsuario = @IDUsuario;

        IF @Activo IS NULL OR @Activo = 0
            THROW 50102, 'CREDENCIALES_INVALIDAS|Correo o contraseña incorrectos', 1;

        IF @BloqueadoHasta > SYSUTCDATETIME()
            THROW 50103, 'CUENTA_BLOQUEADA|La cuenta está bloqueada temporalmente', 1;

        UPDATE dbo.Usuarios
        SET IntentosFallidos = 0,
            BloqueadoHasta = NULL,
            UltimoAccesoEn = SYSUTCDATETIME(),
            ActualizadoEn = SYSUTCDATETIME()
        WHERE IDUsuario = @IDUsuario;

        INSERT INTO dbo.RefreshTokens (IDUsuario, HashToken, Familia, ExpiraEn)
        VALUES (@IDUsuario, @HashToken, @Familia, @ExpiraEn);

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT u.IDUsuario, u.Correo, u.Nombres, u.Apellidos, r.Codigo AS CodigoRol
    FROM dbo.Usuarios AS u
    JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE u.IDUsuario = @IDUsuario;
END
GO

-- Rotación: un refresh token sirve una sola vez. Si llega uno ya usado o revocado se asume robo
-- y se revoca toda su familia; esa revocación se confirma ANTES de lanzar el error.
CREATE OR ALTER PROCEDURE dbo.SP_Auth_RotarRefreshToken
    @HashTokenActual  BINARY(32),
    @HashTokenNuevo   BINARY(32),
    @ExpiraEn         DATETIME2(3),
    -- Si el navegador nunca recibió la cookie nueva (recarga o corte durante el refresh), reenvía la anterior:
    -- en esta ventana se acepta, pero solo si el reemplazo sigue sin usarse.
    @GraciaSegundos   INT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDRefreshToken BIGINT;
    DECLARE @IDRefreshTokenNuevo BIGINT;
    DECLARE @IDRefreshTokenReemplazo BIGINT;
    DECLARE @MotivoRevocacion VARCHAR(20);
    DECLARE @IDUsuario INT;
    DECLARE @Familia UNIQUEIDENTIFIER;
    DECLARE @Vence DATETIME2(3);
    DECLARE @RevocadoEn DATETIME2(3);
    DECLARE @Activo BIT;
    DECLARE @CodigoRol VARCHAR(20);
    DECLARE @Reuso BIT = 0;

    BEGIN TRY
        BEGIN TRAN;

        SELECT
            @IDRefreshToken = rt.IDRefreshToken,
            @IDUsuario = rt.IDUsuario,
            @Familia = rt.Familia,
            @Vence = rt.ExpiraEn,
            @RevocadoEn = rt.RevocadoEn,
            @MotivoRevocacion = rt.MotivoRevocacion,
            @IDRefreshTokenReemplazo = rt.IDRefreshTokenReemplazo,
            @Activo = u.Activo,
            @CodigoRol = r.Codigo
        FROM dbo.RefreshTokens AS rt WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.Usuarios AS u ON u.IDUsuario = rt.IDUsuario
        JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
        WHERE rt.HashToken = @HashTokenActual;

        IF @IDRefreshToken IS NULL
            THROW 50110, 'REFRESH_INVALIDO|La sesión no es válida', 1;

        IF @RevocadoEn IS NOT NULL
           AND @GraciaSegundos > 0
           AND @MotivoRevocacion = 'ROTADO'
           AND @Activo = 1
           AND @RevocadoEn >= DATEADD(SECOND, -@GraciaSegundos, SYSUTCDATETIME())
           AND @Vence > SYSUTCDATETIME()
        BEGIN
            -- El reemplazo solo se descarta si sigue sin usarse: de lo contrario, esto es un reúso real.
            UPDATE dbo.RefreshTokens
            SET RevocadoEn = SYSUTCDATETIME(),
                MotivoRevocacion = 'ROTADO'
            WHERE IDRefreshToken = @IDRefreshTokenReemplazo
              AND RevocadoEn IS NULL;

            IF @@ROWCOUNT = 1
            BEGIN
                INSERT INTO dbo.RefreshTokens (IDUsuario, HashToken, Familia, ExpiraEn)
                VALUES (@IDUsuario, @HashTokenNuevo, @Familia, @ExpiraEn);

                SET @IDRefreshTokenNuevo = SCOPE_IDENTITY();

                -- RevocadoEn no cambia: la ventana no se alarga con cada intento.
                UPDATE dbo.RefreshTokens
                SET IDRefreshTokenReemplazo = @IDRefreshTokenNuevo
                WHERE IDRefreshToken = @IDRefreshToken;
            END
        END

        IF @RevocadoEn IS NOT NULL AND @IDRefreshTokenNuevo IS NULL
        BEGIN
            UPDATE dbo.RefreshTokens
            SET RevocadoEn = SYSUTCDATETIME(),
                MotivoRevocacion = 'REUSO'
            WHERE Familia = @Familia
              AND RevocadoEn IS NULL;

            SET @Reuso = 1;
        END
        ELSE IF @RevocadoEn IS NULL
        BEGIN
            IF @Vence <= SYSUTCDATETIME() OR @Activo = 0
                THROW 50110, 'REFRESH_INVALIDO|La sesión no es válida', 1;

            INSERT INTO dbo.RefreshTokens (IDUsuario, HashToken, Familia, ExpiraEn)
            VALUES (@IDUsuario, @HashTokenNuevo, @Familia, @ExpiraEn);

            SET @IDRefreshTokenNuevo = SCOPE_IDENTITY();

            UPDATE dbo.RefreshTokens
            SET UsadoEn = SYSUTCDATETIME(),
                RevocadoEn = SYSUTCDATETIME(),
                MotivoRevocacion = 'ROTADO',
                IDRefreshTokenReemplazo = @IDRefreshTokenNuevo
            WHERE IDRefreshToken = @IDRefreshToken;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    IF @Reuso = 1
        THROW 50111, 'REFRESH_REUSADO|La sesión fue cerrada por seguridad', 1;

    SELECT @IDUsuario AS IDUsuario, @CodigoRol AS CodigoRol;
END
GO

-- Cierra la sesión revocando el refresh token. Idempotente: no falla si ya estaba revocado.
CREATE OR ALTER PROCEDURE dbo.SP_Auth_CerrarSesion
    @HashToken BINARY(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRAN;

        UPDATE dbo.RefreshTokens
        SET RevocadoEn = SYSUTCDATETIME(),
            MotivoRevocacion = 'LOGOUT'
        WHERE HashToken = @HashToken
          AND RevocadoEn IS NULL;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Auth_ObtenerPerfil
    @IDUsuario INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE IDUsuario = @IDUsuario)
        THROW 50004, 'NO_ENCONTRADO|El usuario no existe', 1;

    SELECT u.IDUsuario, u.Correo, u.Nombres, u.Apellidos, u.Telefono, r.Codigo AS CodigoRol, u.Activo
    FROM dbo.Usuarios AS u
    JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE u.IDUsuario = @IDUsuario;
END
GO
