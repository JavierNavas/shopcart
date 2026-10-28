-- Un fallo guardado con su clave se repite igual (ADR-19): número y mensaje exactos del error original.
SET NOCOUNT ON;
GO

IF COL_LENGTH(N'dbo.ClavesIdempotencia', N'NumeroError') IS NULL
    ALTER TABLE dbo.ClavesIdempotencia ADD
        NumeroError   INT            NULL,
        MensajeError  NVARCHAR(400)  NULL;
GO
