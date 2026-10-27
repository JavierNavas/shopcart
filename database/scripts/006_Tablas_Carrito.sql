-- Carritos de clientes e invitados y sus líneas.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Carritos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Carritos (
        IDCarrito          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Carritos PRIMARY KEY,
        IDUsuario          INT               NULL CONSTRAINT FK_Carritos_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        TokenInvitado      UNIQUEIDENTIFIER  NULL,
        IDCupon            INT               NULL CONSTRAINT FK_Carritos_Cupones REFERENCES dbo.Cupones (IDCupon),
        Estado             VARCHAR(12)       NOT NULL CONSTRAINT DF_Carritos_Estado DEFAULT ('Activo'),
        UltimaActividadEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Carritos_UltimaActividadEn DEFAULT (SYSUTCDATETIME()),
        CreadoEn           DATETIME2(3)      NOT NULL CONSTRAINT DF_Carritos_CreadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Carritos_Estado CHECK (Estado IN ('Activo', 'Convertido', 'Fusionado')),
        CONSTRAINT CK_Carritos_Propietario CHECK (IDUsuario IS NOT NULL OR TokenInvitado IS NOT NULL)
    );

    -- Un solo carrito activo por cliente.
    CREATE UNIQUE INDEX UX_Carritos_IDUsuario_Activo ON dbo.Carritos (IDUsuario)
        WHERE Estado = 'Activo' AND IDUsuario IS NOT NULL;
    CREATE UNIQUE INDEX UX_Carritos_TokenInvitado ON dbo.Carritos (TokenInvitado)
        WHERE TokenInvitado IS NOT NULL;
    CREATE INDEX IX_Carritos_IDUsuario ON dbo.Carritos (IDUsuario);
    CREATE INDEX IX_Carritos_IDCupon ON dbo.Carritos (IDCupon) WHERE IDCupon IS NOT NULL;
    CREATE INDEX IX_Carritos_Estado_UltimaActividad ON dbo.Carritos (Estado, UltimaActividadEn);
END
GO

IF OBJECT_ID(N'dbo.CarritoDetalle', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CarritoDetalle (
        IDCarritoDetalle  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CarritoDetalle PRIMARY KEY,
        IDCarrito         INT               NOT NULL CONSTRAINT FK_CarritoDetalle_Carritos REFERENCES dbo.Carritos (IDCarrito),
        IDVariante        INT               NOT NULL CONSTRAINT FK_CarritoDetalle_Variantes REFERENCES dbo.Variantes (IDVariante),
        Cantidad          INT               NOT NULL,
        AgregadoEn        DATETIME2(3)      NOT NULL CONSTRAINT DF_CarritoDetalle_AgregadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn     DATETIME2(3)      NOT NULL CONSTRAINT DF_CarritoDetalle_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_CarritoDetalle_Carrito_Variante UNIQUE (IDCarrito, IDVariante),
        CONSTRAINT CK_CarritoDetalle_Cantidad CHECK (Cantidad > 0)
    );

    CREATE INDEX IX_CarritoDetalle_IDVariante ON dbo.CarritoDetalle (IDVariante);
END
GO
