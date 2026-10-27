-- Inventario: tipos de movimiento y kardex (historial de cada cambio de existencia).
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.TiposMovimiento', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TiposMovimiento (
        IDTipoMovimiento  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TiposMovimiento PRIMARY KEY,
        Codigo            VARCHAR(20)       NOT NULL CONSTRAINT UQ_TiposMovimiento_Codigo UNIQUE,
        Nombre            NVARCHAR(50)      NOT NULL,
        Signo             SMALLINT          NOT NULL,
        RequiereMotivo    BIT               NOT NULL CONSTRAINT DF_TiposMovimiento_RequiereMotivo DEFAULT (0),
        CONSTRAINT CK_TiposMovimiento_Signo CHECK (Signo IN (1, -1))
    );
END
GO

IF OBJECT_ID(N'dbo.Kardex', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Kardex (
        IDKardex              BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Kardex PRIMARY KEY,
        IDVariante            INT                  NOT NULL CONSTRAINT FK_Kardex_Variantes REFERENCES dbo.Variantes (IDVariante),
        IDTipoMovimiento      INT                  NOT NULL CONSTRAINT FK_Kardex_TiposMovimiento REFERENCES dbo.TiposMovimiento (IDTipoMovimiento),
        -- Con signo: la suma de Cantidad por variante es su existencia física.
        Cantidad              INT                  NOT NULL,
        ExistenciaAnterior    INT                  NOT NULL,
        ExistenciaResultante  INT                  NOT NULL,
        Motivo                NVARCHAR(250)        NULL,
        IDUsuario             INT                  NULL CONSTRAINT FK_Kardex_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        IDPedido              INT                  NULL CONSTRAINT FK_Kardex_Pedidos REFERENCES dbo.Pedidos (IDPedido),
        IDDevolucion          INT                  NULL CONSTRAINT FK_Kardex_Devoluciones REFERENCES dbo.Devoluciones (IDDevolucion),
        Fecha                 DATETIME2(3)         NOT NULL CONSTRAINT DF_Kardex_Fecha DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Kardex_Cantidad CHECK (Cantidad <> 0),
        CONSTRAINT CK_Kardex_ExistenciaAnterior CHECK (ExistenciaAnterior >= 0),
        CONSTRAINT CK_Kardex_ExistenciaResultante
            CHECK (ExistenciaResultante >= 0 AND ExistenciaResultante = ExistenciaAnterior + Cantidad)
    );

    CREATE INDEX IX_Kardex_IDVariante_Fecha ON dbo.Kardex (IDVariante, Fecha);
    CREATE INDEX IX_Kardex_IDUsuario ON dbo.Kardex (IDUsuario) WHERE IDUsuario IS NOT NULL;
    CREATE INDEX IX_Kardex_IDPedido ON dbo.Kardex (IDPedido) WHERE IDPedido IS NOT NULL;
    CREATE INDEX IX_Kardex_IDDevolucion ON dbo.Kardex (IDDevolucion) WHERE IDDevolucion IS NOT NULL;
END
GO

-- RF-03: el signo debe coincidir con el tipo y los ajustes exigen motivo, también en la BD.
CREATE OR ALTER TRIGGER dbo.TR_Kardex_ValidarMovimiento
ON dbo.Kardex
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM inserted AS i
        JOIN dbo.TiposMovimiento AS t ON t.IDTipoMovimiento = i.IDTipoMovimiento
        WHERE SIGN(i.Cantidad) <> t.Signo
           OR (t.RequiereMotivo = 1 AND LEN(TRIM(ISNULL(i.Motivo, N''))) = 0))
    BEGIN
        THROW 50401, 'MOVIMIENTO_INVALIDO|El signo no coincide con el tipo de movimiento o falta el motivo', 1;
    END
END
GO
