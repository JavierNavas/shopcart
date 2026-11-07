-- Catálogo de demostración (solo base ShopCart). Se crea con los mismos SP que usa el API, así
-- la existencia inicial queda en el kardex y cada alta en la bitácora, como en la operación real.
-- 6 categorías × 6 productos × 3 líneas = 108 productos y 324 variantes.
SET NOCOUNT ON;
GO

DECLARE @IDAdmin INT = (SELECT IDUsuario FROM dbo.Usuarios WHERE Correo = N'admin@shopcart.gt');
IF @IDAdmin IS NULL
    THROW 50000, 'Falta el usuario semilla admin@shopcart.gt (900_Seed_Usuarios.sql)', 1;

IF EXISTS (SELECT 1 FROM dbo.Categorias)
BEGIN
    PRINT 'El catálogo ya tiene datos; no se cargan semillas.';
    RETURN;
END

-- Para descartar las filas que devuelven los SP (si no, sqlcmd las imprime todas).
DECLARE @Categoria TABLE (IDCategoria INT, Nombre NVARCHAR(100), Descripcion NVARCHAR(500), Activa BIT,
                          CreadoEn DATETIME2(3), VersionEdicion INT, CantidadProductos INT, CantidadProductosActivos INT);
DECLARE @Producto TABLE (IDProducto INT, IDCategoria INT, NombreCategoria NVARCHAR(100), CategoriaActiva BIT,
                         Nombre NVARCHAR(150), Descripcion NVARCHAR(2000), Activo BIT, CreadoEn DATETIME2(3),
                         ActualizadoEn DATETIME2(3), VersionEdicion INT, Imagenes NVARCHAR(MAX), Variantes NVARCHAR(MAX));

DECLARE @Categorias TABLE (Orden INT PRIMARY KEY, Nombre NVARCHAR(100), Descripcion NVARCHAR(500),
                           Prefijo VARCHAR(3), Atributo NVARCHAR(50), Valores NVARCHAR(200), Imagen NVARCHAR(30));
INSERT INTO @Categorias VALUES
    (1, N'Ropa',        N'Camisas, pantalones y abrigos',      'ROP', N'Talla',  N'["S","M","L"]', N'ropa'),
    (2, N'Calzado',     N'Tenis, zapatos y sandalias',         'CAL', N'Número', N'["38","40","42"]', N'calzado'),
    (3, N'Hogar',       N'Cocina, decoración y limpieza',      'HOG', N'Color',  N'["Blanco","Negro","Gris"]', N'hogar'),
    (4, N'Tecnología',  N'Audio, accesorios y periféricos',    'TEC', N'Color',  N'["Negro","Blanco","Azul"]', N'tecnologia'),
    (5, N'Deportes',    N'Equipo para entrenar y salir',       'DEP', N'Talla',  N'["S","M","L"]', N'deportes'),
    (6, N'Juguetes',    N'Juegos de mesa y juguetes',          'JUG', N'Edad',   N'["3+","6+","9+"]', N'juguetes');

DECLARE @Bases TABLE (Categoria INT, Orden INT, Nombre NVARCHAR(100), Precio DECIMAL(18,2));
INSERT INTO @Bases VALUES
    (1, 1, N'Camisa de algodón', 149), (1, 2, N'Pantalón de mezclilla', 299), (1, 3, N'Playera estampada', 89),
    (1, 4, N'Chumpa impermeable', 449), (1, 5, N'Sudadero con capucha', 259), (1, 6, N'Short casual', 129),
    (2, 1, N'Tenis para correr', 549), (2, 2, N'Zapato formal', 499), (2, 3, N'Sandalia de playa', 99),
    (2, 4, N'Bota de cuero', 749), (2, 5, N'Tenis urbano', 399), (2, 6, N'Pantufla', 79),
    (3, 1, N'Juego de sartenes', 389), (3, 2, N'Licuadora', 449), (3, 3, N'Juego de toallas', 159),
    (3, 4, N'Lámpara de mesa', 199), (3, 5, N'Organizador de cocina', 119), (3, 6, N'Cafetera', 329),
    (4, 1, N'Audífonos inalámbricos', 399), (4, 2, N'Bocina portátil', 349), (4, 3, N'Mouse ergonómico', 189),
    (4, 4, N'Teclado mecánico', 599), (4, 5, N'Cargador rápido', 149), (4, 6, N'Power bank', 249),
    (5, 1, N'Pelota de fútbol', 179), (5, 2, N'Mochila deportiva', 289), (5, 3, N'Tapete de yoga', 199),
    (5, 4, N'Pachón térmico', 129), (5, 5, N'Guantes de gimnasio', 99), (5, 6, N'Licra deportiva', 219),
    (6, 1, N'Rompecabezas 500 piezas', 139), (6, 2, N'Bloques de construcción', 299), (6, 3, N'Juego de mesa familiar', 249),
    (6, 4, N'Carro a control remoto', 399), (6, 5, N'Peluche', 119), (6, 6, N'Set de pintura', 159);

DECLARE @Lineas TABLE (Orden INT, Nombre NVARCHAR(20), Factor DECIMAL(4,2));
INSERT INTO @Lineas VALUES (1, N'Básica', 1.00), (2, N'Sport', 1.25), (3, N'Premium', 1.60);

DECLARE @c INT = 1, @IDCategoria INT, @Nombre NVARCHAR(100), @Descripcion NVARCHAR(500),
        @Prefijo VARCHAR(3), @Atributo NVARCHAR(50), @Valores NVARCHAR(200), @Imagen NVARCHAR(30);

WHILE @c <= 6
BEGIN
    SELECT @Nombre = Nombre, @Descripcion = Descripcion, @Prefijo = Prefijo, @Atributo = Atributo, @Valores = Valores, @Imagen = Imagen
    FROM @Categorias WHERE Orden = @c;

    DELETE FROM @Categoria;
    INSERT INTO @Categoria
    EXEC dbo.SP_Catalogo_CrearCategoria @IDUsuarioAccion = @IDAdmin, @Nombre = @Nombre, @Descripcion = @Descripcion;
    SET @IDCategoria = (SELECT IDCategoria FROM @Categoria);

    DECLARE @b INT = 1;
    WHILE @b <= 6
    BEGIN
        DECLARE @l INT = 1;
        WHILE @l <= 3
        BEGIN
            DECLARE @NombreProducto NVARCHAR(150), @Precio DECIMAL(18,2), @Codigo VARCHAR(20), @Variantes NVARCHAR(MAX),
                    @Imagenes NVARCHAR(MAX), @DescProducto NVARCHAR(2000);

            SELECT @NombreProducto = CONCAT(b.Nombre, N' ', ln.Nombre),
                   -- Precio terminado en .90, como en las tiendas.
                   @Precio = CEILING(b.Precio * ln.Factor) - 0.10,
                   @Codigo = CONCAT(@Prefijo, '-', b.Orden, ln.Orden)
            FROM @Bases AS b CROSS JOIN @Lineas AS ln
            WHERE b.Categoria = @c AND b.Orden = @b AND ln.Orden = @l;

            SET @DescProducto = CONCAT(@NombreProducto, N'. Precio incluye IVA.');
            SET @Imagenes = CONCAT(N'["/catalogo/', @Imagen, N'.svg"]');

            -- Tres variantes por producto; la existencia inicial varía (algunas quedan agotadas).
            SET @Variantes = (
                SELECT
                    CONCAT(@Codigo, '-', UPPER(REPLACE(REPLACE(v.[value], '+', 'MAS'), ' ', ''))) AS sku,
                    @Precio + CAST(v.[key] AS INT) * 10 AS precio,
                    (ABS(CHECKSUM(@Codigo, v.[value])) % 25) * CASE WHEN (@b + @l + CAST(v.[key] AS INT)) % 7 = 0 THEN 0 ELSE 1 END
                        AS existenciaInicial,
                    JSON_QUERY(CONCAT(N'{"', @Atributo, N'":"', v.[value], N'"}')) AS atributos
                FROM OPENJSON(@Valores) AS v
                FOR JSON PATH);

            DELETE FROM @Producto;
            INSERT INTO @Producto
            EXEC dbo.SP_Catalogo_CrearProducto
                @IDUsuarioAccion = @IDAdmin, @IDCategoria = @IDCategoria, @Nombre = @NombreProducto,
                @Descripcion = @DescProducto, @Imagenes = @Imagenes, @Variantes = @Variantes;

            SET @l += 1;
        END
        SET @b += 1;
    END
    SET @c += 1;
END

DECLARE @TotalProductos INT = (SELECT COUNT(*) FROM dbo.Productos);
DECLARE @TotalVariantes INT = (SELECT COUNT(*) FROM dbo.Variantes);
PRINT CONCAT('Catálogo semilla: ', @TotalProductos, ' productos, ', @TotalVariantes, ' variantes.');
GO
