-- Cupones y su registro de usos. La FK CuponUsos → Pedidos se agrega en 007.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Cupones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Cupones (
        IDCupon           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Cupones PRIMARY KEY,
        Codigo            VARCHAR(30)       NOT NULL CONSTRAINT UQ_Cupones_Codigo UNIQUE,
        Descripcion       NVARCHAR(250)     NULL,
        Tipo              VARCHAR(10)       NOT NULL,
        Valor             DECIMAL(18,2)     NOT NULL,
        VigenteDesde      DATETIME2(3)      NOT NULL,
        VigenteHasta      DATETIME2(3)      NOT NULL,
        MontoMinimo       DECIMAL(18,2)     NOT NULL CONSTRAINT DF_Cupones_MontoMinimo DEFAULT (0),
        LimiteTotal       INT               NULL,
        LimitePorCliente  INT               NULL,
        UsosActuales      INT               NOT NULL CONSTRAINT DF_Cupones_UsosActuales DEFAULT (0),
        IDCategoria       INT               NULL CONSTRAINT FK_Cupones_Categorias REFERENCES dbo.Categorias (IDCategoria),
        Activo            BIT               NOT NULL CONSTRAINT DF_Cupones_Activo DEFAULT (1),
        CreadoEn          DATETIME2(3)      NOT NULL CONSTRAINT DF_Cupones_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn     DATETIME2(3)      NOT NULL CONSTRAINT DF_Cupones_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Cupones_Codigo
            CHECK (Codigo COLLATE Latin1_General_BIN2 = UPPER(Codigo) COLLATE Latin1_General_BIN2
               AND CHARINDEX(' ', Codigo) = 0 AND LEN(Codigo) > 0),
        CONSTRAINT CK_Cupones_Tipo CHECK (Tipo IN ('PORCENTAJE', 'MONTO')),
        CONSTRAINT CK_Cupones_Valor CHECK (Valor > 0),
        CONSTRAINT CK_Cupones_Porcentaje CHECK (Tipo <> 'PORCENTAJE' OR Valor <= 100),
        CONSTRAINT CK_Cupones_Vigencia CHECK (VigenteHasta > VigenteDesde),
        CONSTRAINT CK_Cupones_MontoMinimo CHECK (MontoMinimo >= 0),
        CONSTRAINT CK_Cupones_LimiteTotal CHECK (LimiteTotal > 0),
        CONSTRAINT CK_Cupones_LimitePorCliente CHECK (LimitePorCliente > 0),
        CONSTRAINT CK_Cupones_UsosActuales CHECK (UsosActuales >= 0),
        CONSTRAINT CK_Cupones_UsosDentroDelLimite CHECK (LimiteTotal IS NULL OR UsosActuales <= LimiteTotal)
    );

    CREATE INDEX IX_Cupones_IDCategoria ON dbo.Cupones (IDCategoria) WHERE IDCategoria IS NOT NULL;
END
GO

IF OBJECT_ID(N'dbo.CuponUsos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CuponUsos (
        IDCuponUso      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CuponUsos PRIMARY KEY,
        IDCupon         INT               NOT NULL CONSTRAINT FK_CuponUsos_Cupones REFERENCES dbo.Cupones (IDCupon),
        IDUsuario       INT               NOT NULL CONSTRAINT FK_CuponUsos_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        IDPedido        INT               NOT NULL CONSTRAINT UQ_CuponUsos_IDPedido UNIQUE,
        MontoDescuento  DECIMAL(18,2)     NOT NULL,
        UsadoEn         DATETIME2(3)      NOT NULL CONSTRAINT DF_CuponUsos_UsadoEn DEFAULT (SYSUTCDATETIME()),
        LiberadoEn      DATETIME2(3)      NULL,
        CONSTRAINT CK_CuponUsos_MontoDescuento CHECK (MontoDescuento >= 0)
    );

    CREATE INDEX IX_CuponUsos_IDCupon_IDUsuario ON dbo.CuponUsos (IDCupon, IDUsuario) INCLUDE (LiberadoEn);
    CREATE INDEX IX_CuponUsos_IDUsuario ON dbo.CuponUsos (IDUsuario);
END
GO
