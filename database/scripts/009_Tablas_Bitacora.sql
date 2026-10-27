-- Bitácora de auditoría (RF-09). Inmutable: trigger + DENY al usuario de la aplicación (090).
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Bitacora', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Bitacora (
        IDBitacora     BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Bitacora PRIMARY KEY,
        Modulo         VARCHAR(20)          NOT NULL,
        Entidad        VARCHAR(50)          NOT NULL,
        IDEntidad      BIGINT               NOT NULL,
        Accion         VARCHAR(20)          NOT NULL,
        ValorAnterior  NVARCHAR(MAX)        NULL,
        ValorNuevo     NVARCHAR(MAX)        NULL,
        IDUsuario      INT                  NULL CONSTRAINT FK_Bitacora_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        Fecha          DATETIME2(3)         NOT NULL CONSTRAINT DF_Bitacora_Fecha DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Bitacora_Modulo CHECK (Modulo IN ('Usuarios', 'Catalogo', 'Inventario', 'Cupones', 'Pedidos')),
        CONSTRAINT CK_Bitacora_Accion CHECK (Accion IN ('CREAR', 'MODIFICAR', 'DESACTIVAR', 'REACTIVAR', 'CAMBIAR_ESTADO')),
        CONSTRAINT CK_Bitacora_ValorAnterior CHECK (ValorAnterior IS NULL OR ISJSON(ValorAnterior) = 1),
        CONSTRAINT CK_Bitacora_ValorNuevo CHECK (ValorNuevo IS NULL OR ISJSON(ValorNuevo) = 1)
    );

    CREATE INDEX IX_Bitacora_Modulo_Fecha ON dbo.Bitacora (Modulo, Fecha DESC);
    CREATE INDEX IX_Bitacora_Entidad_IDEntidad ON dbo.Bitacora (Entidad, IDEntidad);
    CREATE INDEX IX_Bitacora_IDUsuario ON dbo.Bitacora (IDUsuario) WHERE IDUsuario IS NOT NULL;
END
GO

CREATE OR ALTER TRIGGER dbo.TR_Bitacora_BloquearCambios
ON dbo.Bitacora
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50901, 'BITACORA_INMUTABLE|La bitácora no puede modificarse ni eliminarse', 1;
END
GO
