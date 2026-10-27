-- Parámetros de configuración del negocio (valores en 010_Catalogos_Fijos.sql).
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Parametros', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Parametros (
        IDParametro    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Parametros PRIMARY KEY,
        Clave          VARCHAR(50)       NOT NULL CONSTRAINT UQ_Parametros_Clave UNIQUE,
        Valor          NVARCHAR(100)     NOT NULL,
        TipoDato       VARCHAR(10)       NOT NULL,
        Descripcion    NVARCHAR(250)     NOT NULL,
        ActualizadoEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Parametros_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Parametros_TipoDato CHECK (TipoDato IN ('ENTERO', 'DECIMAL', 'TEXTO'))
    );
END
GO
