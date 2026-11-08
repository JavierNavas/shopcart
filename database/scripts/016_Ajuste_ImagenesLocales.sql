-- El catálogo de demostración usa imágenes locales, servidas por la web bajo /catalogo/.
-- Así funciona sin internet y cada imagen corresponde a la categoría del producto.
SET NOCOUNT ON;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ProductoImagenes_Url')
    ALTER TABLE dbo.ProductoImagenes DROP CONSTRAINT CK_ProductoImagenes_Url;
GO

-- Una sola regla para la tabla y los SP: URL http(s) o archivo directo dentro de /catalogo/.
CREATE OR ALTER FUNCTION dbo.FU_Catalogo_ImagenValida (@Url NVARCHAR(500))
RETURNS BIT
AS
BEGIN
    RETURN IIF(@Url LIKE N'http%'
               OR (@Url LIKE N'/catalogo/%'
                   AND SUBSTRING(@Url, 11, 500) NOT LIKE N'%[^a-zA-Z0-9.-]%'
                   AND @Url NOT LIKE N'%..%'), 1, 0);
END;
GO

ALTER TABLE dbo.ProductoImagenes ADD CONSTRAINT CK_ProductoImagenes_Url
    CHECK (dbo.FU_Catalogo_ImagenValida(Url) = 1);
GO

-- Bases creadas antes de este ajuste: reemplaza las fotos al azar de las semillas anteriores.
-- El código (ROP-11) trae el prefijo de la categoría; cualquier otra URL se respeta.
UPDATE i
SET Url = CONCAT(N'/catalogo/', c.Archivo, N'.svg')
FROM dbo.ProductoImagenes AS i
INNER JOIN (VALUES ('ROP-', N'ropa'), ('CAL-', N'calzado'), ('HOG-', N'hogar'),
                   ('TEC-', N'tecnologia'), ('DEP-', N'deportes'), ('JUG-', N'juguetes'))
    AS c (Prefijo, Archivo) ON SUBSTRING(i.Url, 28, 4) = c.Prefijo
WHERE i.Url LIKE N'https://picsum.photos/seed/%';
GO
