-- Seguridad: roles, usuarios y refresh tokens.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles (
        IDRol   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
        Codigo  VARCHAR(20)       NOT NULL CONSTRAINT UQ_Roles_Codigo UNIQUE,
        Nombre  NVARCHAR(50)      NOT NULL,
        CONSTRAINT CK_Roles_Codigo CHECK (Codigo IN ('CLIENTE', 'OPERADOR', 'ADMIN'))
    );
END
GO

IF OBJECT_ID(N'dbo.Usuarios', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Usuarios (
        IDUsuario         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Usuarios PRIMARY KEY,
        IDRol             INT               NOT NULL CONSTRAINT FK_Usuarios_Roles REFERENCES dbo.Roles (IDRol),
        Correo            NVARCHAR(254)     NOT NULL CONSTRAINT UQ_Usuarios_Correo UNIQUE,
        HashContrasena    VARCHAR(255)      NOT NULL,
        Nombres           NVARCHAR(100)     NOT NULL,
        Apellidos         NVARCHAR(100)     NOT NULL,
        Telefono          VARCHAR(20)       NULL,
        Activo            BIT               NOT NULL CONSTRAINT DF_Usuarios_Activo DEFAULT (1),
        IntentosFallidos  TINYINT           NOT NULL CONSTRAINT DF_Usuarios_IntentosFallidos DEFAULT (0),
        BloqueadoHasta    DATETIME2(3)      NULL,
        UltimoAccesoEn    DATETIME2(3)      NULL,
        CreadoEn          DATETIME2(3)      NOT NULL CONSTRAINT DF_Usuarios_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn     DATETIME2(3)      NOT NULL CONSTRAINT DF_Usuarios_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        -- El correo se guarda normalizado; la comparación binaria impide mayúsculas o espacios.
        CONSTRAINT CK_Usuarios_CorreoNormalizado
            CHECK (Correo COLLATE Latin1_General_BIN2 = LOWER(TRIM(Correo)) COLLATE Latin1_General_BIN2),
        CONSTRAINT CK_Usuarios_CorreoFormato CHECK (Correo LIKE N'%_@_%._%'),
        CONSTRAINT CK_Usuarios_Nombres CHECK (LEN(TRIM(Nombres)) > 0),
        CONSTRAINT CK_Usuarios_Apellidos CHECK (LEN(TRIM(Apellidos)) > 0),
        CONSTRAINT CK_Usuarios_IntentosFallidos CHECK (IntentosFallidos BETWEEN 0 AND 20)
    );

    CREATE INDEX IX_Usuarios_IDRol_Activo ON dbo.Usuarios (IDRol, Activo);
END
GO

IF OBJECT_ID(N'dbo.RefreshTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefreshTokens (
        IDRefreshToken           BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RefreshTokens PRIMARY KEY,
        IDUsuario                INT                  NOT NULL CONSTRAINT FK_RefreshTokens_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        HashToken                BINARY(32)           NOT NULL CONSTRAINT UQ_RefreshTokens_HashToken UNIQUE,
        Familia                  UNIQUEIDENTIFIER     NOT NULL,
        ExpiraEn                 DATETIME2(3)         NOT NULL,
        CreadoEn                 DATETIME2(3)         NOT NULL CONSTRAINT DF_RefreshTokens_CreadoEn DEFAULT (SYSUTCDATETIME()),
        UsadoEn                  DATETIME2(3)         NULL,
        RevocadoEn               DATETIME2(3)         NULL,
        MotivoRevocacion         VARCHAR(20)          NULL,
        IDRefreshTokenReemplazo  BIGINT               NULL CONSTRAINT FK_RefreshTokens_RefreshTokens REFERENCES dbo.RefreshTokens (IDRefreshToken),
        CONSTRAINT CK_RefreshTokens_Expiracion CHECK (ExpiraEn > CreadoEn),
        CONSTRAINT CK_RefreshTokens_MotivoRevocacion
            CHECK (MotivoRevocacion IN ('ROTADO', 'REUSO', 'LOGOUT', 'DESACTIVADO')),
        CONSTRAINT CK_RefreshTokens_Revocacion
            CHECK ((RevocadoEn IS NULL AND MotivoRevocacion IS NULL)
                OR (RevocadoEn IS NOT NULL AND MotivoRevocacion IS NOT NULL))
    );

    CREATE INDEX IX_RefreshTokens_IDUsuario ON dbo.RefreshTokens (IDUsuario) INCLUDE (RevocadoEn);
    CREATE INDEX IX_RefreshTokens_Familia ON dbo.RefreshTokens (Familia);
    CREATE INDEX IX_RefreshTokens_IDRefreshTokenReemplazo ON dbo.RefreshTokens (IDRefreshTokenReemplazo)
        WHERE IDRefreshTokenReemplazo IS NOT NULL;
END
GO
