-- Direcciones de entrega de los clientes.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Direcciones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Direcciones (
        IDDireccion    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Direcciones PRIMARY KEY,
        IDUsuario      INT               NOT NULL CONSTRAINT FK_Direcciones_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        NombreRecibe   NVARCHAR(150)     NOT NULL,
        Linea1         NVARCHAR(200)     NOT NULL,
        Linea2         NVARCHAR(200)     NULL,
        Zona           TINYINT           NULL,
        Municipio      NVARCHAR(80)      NOT NULL,
        Departamento   NVARCHAR(50)      NOT NULL,
        Telefono       VARCHAR(20)       NOT NULL,
        Referencias    NVARCHAR(250)     NULL,
        Activa         BIT               NOT NULL CONSTRAINT DF_Direcciones_Activa DEFAULT (1),
        CreadoEn       DATETIME2(3)      NOT NULL CONSTRAINT DF_Direcciones_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Direcciones_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Direcciones_NombreRecibe CHECK (LEN(TRIM(NombreRecibe)) > 0),
        CONSTRAINT CK_Direcciones_Linea1 CHECK (LEN(TRIM(Linea1)) > 0),
        CONSTRAINT CK_Direcciones_Zona CHECK (Zona BETWEEN 1 AND 25),
        CONSTRAINT CK_Direcciones_Telefono CHECK (Telefono LIKE '[0-9]%')
    );

    CREATE INDEX IX_Direcciones_IDUsuario_Activa ON dbo.Direcciones (IDUsuario, Activa);
END
GO
