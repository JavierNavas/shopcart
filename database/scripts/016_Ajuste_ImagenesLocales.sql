-- El catálogo de demostración usa imágenes locales, servidas por la web bajo /catalogo/.
-- Así funciona sin internet y cada imagen corresponde a la categoría del producto.
SET NOCOUNT ON;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = N'CK_ProductoImagenes_Url' AND [definition] NOT LIKE N'%catalogo%')
    ALTER TABLE dbo.ProductoImagenes DROP CONSTRAINT CK_ProductoImagenes_Url;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ProductoImagenes_Url')
    ALTER TABLE dbo.ProductoImagenes ADD CONSTRAINT CK_ProductoImagenes_Url
        CHECK (Url LIKE N'http%' OR (Url LIKE N'/catalogo/%' AND Url NOT LIKE N'%..%'));
GO

-- Bases creadas antes de este ajuste: reemplaza las fotos al azar de las semillas anteriores.
-- El código de producto (ROP-11) trae el prefijo de la categoría.
UPDATE dbo.ProductoImagenes
SET Url = CONCAT(N'/catalogo/',
                 CASE SUBSTRING(Url, 28, 3)
                     WHEN 'ROP' THEN N'ropa'
                     WHEN 'CAL' THEN N'calzado'
                     WHEN 'HOG' THEN N'hogar'
                     WHEN 'TEC' THEN N'tecnologia'
                     WHEN 'DEP' THEN N'deportes'
                     ELSE N'juguetes'
                 END, N'.svg')
WHERE Url LIKE N'https://picsum.photos/seed/%';
GO
