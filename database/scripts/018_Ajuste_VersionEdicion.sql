-- Versión de edición: detecta guardar sobre datos viejos. No sirve Variantes.Version (ROWVERSION), que cambia
-- con cada reserva y venta y daría conflictos falsos; esta solo avanza cuando alguien edita.
SET NOCOUNT ON;
GO

IF COL_LENGTH(N'dbo.Categorias', N'VersionEdicion') IS NULL
    ALTER TABLE dbo.Categorias ADD VersionEdicion INT NOT NULL CONSTRAINT DF_Categorias_VersionEdicion DEFAULT (1);
GO
IF COL_LENGTH(N'dbo.Productos', N'VersionEdicion') IS NULL
    ALTER TABLE dbo.Productos ADD VersionEdicion INT NOT NULL CONSTRAINT DF_Productos_VersionEdicion DEFAULT (1);
GO
IF COL_LENGTH(N'dbo.Variantes', N'VersionEdicion') IS NULL
    ALTER TABLE dbo.Variantes ADD VersionEdicion INT NOT NULL CONSTRAINT DF_Variantes_VersionEdicion DEFAULT (1);
GO
IF COL_LENGTH(N'dbo.Cupones', N'VersionEdicion') IS NULL
    ALTER TABLE dbo.Cupones ADD VersionEdicion INT NOT NULL CONSTRAINT DF_Cupones_VersionEdicion DEFAULT (1);
GO
