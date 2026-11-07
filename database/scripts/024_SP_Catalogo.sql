-- Catálogo (RF-02). Solo un ADMIN activo modifica; la búsqueda y el detalle son públicos.
-- Los cambios quedan en bitácora (RF-09). Las variantes llegan como JSON y se leen con OPENJSON:
-- siguen siendo parámetros tipados, no hay SQL dinámico.
-- Formato de una variante: {"sku":"CAM-M-ROJ","precio":149.90,"existenciaInicial":5,"atributos":{"Talla":"M","Color":"Rojo"}}
SET NOCOUNT ON;
GO

CREATE OR ALTER VIEW dbo.VW_Catalogo_Categorias
AS
SELECT
    c.IDCategoria,
    c.Nombre,
    c.Descripcion,
    c.Activa,
    c.CreadoEn,
    c.VersionEdicion,
    (SELECT COUNT(*) FROM dbo.Productos AS p WHERE p.IDCategoria = c.IDCategoria) AS CantidadProductos,
    -- Lo que ve la tienda: productos activos con al menos una variante activa.
    (SELECT COUNT(*) FROM dbo.Productos AS p
     WHERE p.IDCategoria = c.IDCategoria AND p.Activo = 1
       AND EXISTS (SELECT 1 FROM dbo.Variantes AS v WHERE v.IDProducto = p.IDProducto AND v.Activa = 1)) AS CantidadProductosActivos
FROM dbo.Categorias AS c;
GO

-- Detalle de un producto con imágenes y variantes (con sus atributos) como JSON anidado.
-- @SoloActivas = 1 deja fuera las variantes desactivadas (vista de la tienda).
CREATE OR ALTER FUNCTION dbo.FU_Catalogo_DetalleProducto (@IDProducto INT, @SoloActivas BIT)
RETURNS TABLE
AS
RETURN
SELECT
    p.IDProducto,
    p.IDCategoria,
    c.Nombre AS NombreCategoria,
    c.Activa AS CategoriaActiva,
    p.Nombre,
    p.Descripcion,
    p.Activo,
    p.CreadoEn,
    p.ActualizadoEn,
    p.VersionEdicion,
    (SELECT i.Url, i.Orden
     FROM dbo.ProductoImagenes AS i
     WHERE i.IDProducto = p.IDProducto
     ORDER BY i.Orden
     FOR JSON PATH) AS Imagenes,
    (SELECT
         v.IDVariante,
         v.SKU,
         v.Precio,
         v.Activa,
         v.VersionEdicion,
         v.ExistenciaFisica,
         v.ExistenciaReservada,
         v.ExistenciaFisica - v.ExistenciaReservada AS ExistenciaDisponible,
         (SELECT a.Nombre AS Atributo, av.Valor
          FROM dbo.VarianteAtributos AS va
          JOIN dbo.Atributos AS a ON a.IDAtributo = va.IDAtributo
          JOIN dbo.AtributoValores AS av ON av.IDAtributoValor = va.IDAtributoValor
          WHERE va.IDVariante = v.IDVariante
          ORDER BY a.Nombre
          FOR JSON PATH) AS Atributos
     FROM dbo.Variantes AS v
     WHERE v.IDProducto = p.IDProducto AND (@SoloActivas = 0 OR v.Activa = 1)
     ORDER BY v.Precio, v.SKU
     FOR JSON PATH) AS Variantes
FROM dbo.Productos AS p
JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
WHERE p.IDProducto = @IDProducto;
GO

-- ==== Categorías ====

CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_CrearCategoria
    @IDUsuarioAccion INT,
    @Nombre          NVARCHAR(100),
    @Descripcion     NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @NombreLimpio NVARCHAR(100) = TRIM(@Nombre);
    DECLARE @IDCategoria INT;
    DECLARE @Nuevo NVARCHAR(MAX);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF LEN(ISNULL(@NombreLimpio, N'')) = 0
        THROW 50001, 'VALIDACION|El nombre de la categoría es obligatorio', 1;

    BEGIN TRY
        BEGIN TRAN;

        -- La collation de la base no distingue mayúsculas: "Ropa" y "ROPA" son la misma categoría.
        IF EXISTS (SELECT 1 FROM dbo.Categorias WITH (UPDLOCK, HOLDLOCK) WHERE Nombre = @NombreLimpio)
            THROW 50501, 'CATEGORIA_DUPLICADA|Ya existe una categoría con ese nombre', 1;

        INSERT INTO dbo.Categorias (Nombre, Descripcion)
        VALUES (@NombreLimpio, NULLIF(TRIM(@Descripcion), N''));
        SET @IDCategoria = SCOPE_IDENTITY();

        SET @Nuevo = (SELECT Nombre, Descripcion, Activa FROM dbo.Categorias WHERE IDCategoria = @IDCategoria
                      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Catalogo', @Entidad = 'Categoria', @IDEntidad = @IDCategoria, @Accion = 'CREAR',
            @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601)
            THROW 50501, 'CATEGORIA_DUPLICADA|Ya existe una categoría con ese nombre', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Catalogo_Categorias WHERE IDCategoria = @IDCategoria;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_ActualizarCategoria
    @IDUsuarioAccion INT,
    @IDCategoria     INT,
    @Nombre          NVARCHAR(100),
    @Descripcion     NVARCHAR(500) = NULL,
    @Activa          BIT,
    @VersionEdicion  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @NombreLimpio NVARCHAR(100) = TRIM(@Nombre);
    DECLARE @DescripcionLimpia NVARCHAR(500) = NULLIF(TRIM(@Descripcion), N'');
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);
    DECLARE @ActivaAnterior BIT;
    DECLARE @VersionActual INT;
    DECLARE @Accion VARCHAR(20);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF LEN(ISNULL(@NombreLimpio, N'')) = 0 OR @Activa IS NULL OR @VersionEdicion IS NULL
        THROW 50001, 'VALIDACION|Nombre y estado de la categoría son obligatorios', 1;

    BEGIN TRY
        BEGIN TRAN;

        SELECT @ActivaAnterior = Activa,
               @VersionActual = VersionEdicion,
               @Anterior = (SELECT c2.Nombre, c2.Descripcion, c2.Activa FROM dbo.Categorias AS c2
                            WHERE c2.IDCategoria = @IDCategoria FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)
        FROM dbo.Categorias WITH (UPDLOCK)
        WHERE IDCategoria = @IDCategoria;

        IF @ActivaAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|La categoría no existe', 1;
        IF @VersionActual <> @VersionEdicion
            THROW 50005, 'EDICION_DESACTUALIZADA|Otra persona cambió este dato mientras lo editabas; tus cambios no se guardaron', 1;
        IF EXISTS (SELECT 1 FROM dbo.Categorias WITH (UPDLOCK, HOLDLOCK)
                   WHERE Nombre = @NombreLimpio AND IDCategoria <> @IDCategoria)
            THROW 50501, 'CATEGORIA_DUPLICADA|Ya existe una categoría con ese nombre', 1;

        UPDATE dbo.Categorias
        SET Nombre = @NombreLimpio, Descripcion = @DescripcionLimpia, Activa = @Activa, ActualizadoEn = SYSUTCDATETIME()
        WHERE IDCategoria = @IDCategoria;

        SET @Nuevo = (SELECT Nombre, Descripcion, Activa FROM dbo.Categorias WHERE IDCategoria = @IDCategoria
                      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        -- Comparación binaria: un cambio solo de mayúsculas también se registra.
        IF @Nuevo COLLATE Latin1_General_BIN2 <> @Anterior COLLATE Latin1_General_BIN2
        BEGIN
            SET @Accion = CASE
                WHEN @ActivaAnterior = 1 AND @Activa = 0 THEN 'DESACTIVAR'
                WHEN @ActivaAnterior = 0 AND @Activa = 1 THEN 'REACTIVAR'
                ELSE 'MODIFICAR' END;
            UPDATE dbo.Categorias SET VersionEdicion = VersionEdicion + 1 WHERE IDCategoria = @IDCategoria;
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Catalogo', @Entidad = 'Categoria', @IDEntidad = @IDCategoria, @Accion = @Accion,
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601)
            THROW 50501, 'CATEGORIA_DUPLICADA|Ya existe una categoría con ese nombre', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Catalogo_Categorias WHERE IDCategoria = @IDCategoria;
END
GO

-- Una categoría con productos no se borra: se desactiva con SP_Catalogo_ActualizarCategoria.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_EliminarCategoria
    @IDUsuarioAccion INT,
    @IDCategoria     INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Anterior NVARCHAR(MAX);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;

    BEGIN TRY
        BEGIN TRAN;

        SET @Anterior = (SELECT Nombre, Descripcion, Activa FROM dbo.Categorias WITH (UPDLOCK)
                         WHERE IDCategoria = @IDCategoria FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        IF @Anterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|La categoría no existe', 1;
        IF EXISTS (SELECT 1 FROM dbo.Productos WITH (UPDLOCK, HOLDLOCK) WHERE IDCategoria = @IDCategoria)
            THROW 50502, 'CATEGORIA_CON_PRODUCTOS|La categoría tiene productos; desactívela en lugar de eliminarla', 1;
        IF EXISTS (SELECT 1 FROM dbo.Cupones WITH (UPDLOCK, HOLDLOCK) WHERE IDCategoria = @IDCategoria)
            THROW 50505, 'CATEGORIA_CON_CUPONES|La categoría está asociada a cupones; desactívela en lugar de eliminarla', 1;

        DELETE FROM dbo.Categorias WHERE IDCategoria = @IDCategoria;

        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Catalogo', @Entidad = 'Categoria', @IDEntidad = @IDCategoria, @Accion = 'ELIMINAR',
            @ValorAnterior = @Anterior, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT 'ELIMINADO' AS Accion;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_ListarCategorias
    @IncluirInactivas BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    SELECT IDCategoria, Nombre, Descripcion, Activa, CreadoEn, VersionEdicion, CantidadProductos, CantidadProductosActivos
    FROM dbo.VW_Catalogo_Categorias
    WHERE @IncluirInactivas = 1 OR Activa = 1
    ORDER BY Nombre;
END
GO

-- ==== Variantes (interno) ====

-- Interno (DENY a la aplicación en 091). Valida e inserta un arreglo JSON de variantes dentro de la
-- transacción del llamador: atributos y valores nuevos se crean al vuelo y la existencia inicial
-- entra al kardex como ENTRADA.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_InsertarVariantes
    @IDUsuario  INT,
    @IDProducto INT,
    @Variantes  NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Catalogo_InsertarVariantes requiere una transacción', 1;
    IF ISJSON(@Variantes) <> 1 OR LEFT(LTRIM(@Variantes), 1) <> N'['
        THROW 50001, 'VALIDACION|Las variantes deben ser un arreglo JSON', 1;

    DECLARE @Lista TABLE (
        Fila               INT PRIMARY KEY,
        EsObjeto           BIT,
        SKU                NVARCHAR(100),
        PrecioTexto        NVARCHAR(50),
        Precio             DECIMAL(18,2),
        ExistenciaTexto    NVARCHAR(50),
        ExistenciaInicial  INT,
        Atributos          NVARCHAR(MAX),
        IDVariante         INT NULL);

    INSERT INTO @Lista (Fila, EsObjeto, SKU, PrecioTexto, Precio, ExistenciaTexto, ExistenciaInicial, Atributos)
    SELECT
        CAST(j.[key] AS INT),
        CASE WHEN j.[type] = 5 THEN 1 ELSE 0 END,
        UPPER(TRIM(JSON_VALUE(j.[value], '$.sku'))),
        JSON_VALUE(j.[value], '$.precio'),
        TRY_CAST(JSON_VALUE(j.[value], '$.precio') AS DECIMAL(18,2)),
        JSON_VALUE(j.[value], '$.existenciaInicial'),
        TRY_CAST(ISNULL(JSON_VALUE(j.[value], '$.existenciaInicial'), N'0') AS INT),
        JSON_QUERY(j.[value], '$.atributos')
    FROM OPENJSON(@Variantes) AS j;

    IF NOT EXISTS (SELECT 1 FROM @Lista)
        THROW 50001, 'VALIDACION|El producto necesita al menos una variante', 1;
    IF EXISTS (SELECT 1 FROM @Lista WHERE EsObjeto = 0)
        THROW 50001, 'VALIDACION|Cada variante debe ser un objeto', 1;
    -- Solo A-Z, 0-9, punto, guion y guion bajo (comparación binaria: "Ł" no pasa como "L").
    IF EXISTS (SELECT 1 FROM @Lista
               WHERE LEN(ISNULL(SKU, N'')) = 0 OR LEN(SKU) > 50
                  OR SKU COLLATE Latin1_General_BIN2 LIKE N'%[^-A-Z0-9._]%')
        THROW 50001, 'VALIDACION|El SKU es obligatorio, de máximo 50 caracteres, con solo letras, números, punto, guion o guion bajo', 1;
    -- El precio debe ser positivo y tener a lo sumo 2 decimales (no se redondea en silencio).
    IF EXISTS (SELECT 1 FROM @Lista
               WHERE Precio IS NULL OR Precio <= 0
                  OR TRY_CAST(PrecioTexto AS DECIMAL(38,10)) <> CAST(Precio AS DECIMAL(38,10)))
        THROW 50001, 'VALIDACION|El precio debe ser mayor que cero y con máximo 2 decimales', 1;
    IF EXISTS (SELECT 1 FROM @Lista WHERE ExistenciaInicial IS NULL OR ExistenciaInicial < 0)
        THROW 50001, 'VALIDACION|La existencia inicial debe ser un entero mayor o igual a cero', 1;
    IF EXISTS (SELECT SKU FROM @Lista GROUP BY SKU HAVING COUNT(*) > 1)
        THROW 50001, 'VALIDACION|Hay SKU repetidos en la petición', 1;
    IF EXISTS (SELECT 1 FROM @Lista WHERE Atributos IS NULL AND JSON_VALUE(@Variantes, CONCAT('$[', Fila, '].atributos')) IS NOT NULL)
        THROW 50001, 'VALIDACION|Los atributos deben ser un objeto {"Atributo":"Valor"}', 1;

    DECLARE @Atributos TABLE (Fila INT, Atributo NVARCHAR(100), Valor NVARCHAR(100), Tipo INT,
                              IDAtributo INT NULL, IDAtributoValor INT NULL);

    INSERT INTO @Atributos (Fila, Atributo, Valor, Tipo)
    SELECT l.Fila, TRIM(a.[key]), TRIM(a.[value]), a.[type]
    FROM @Lista AS l
    CROSS APPLY OPENJSON(l.Atributos) AS a
    WHERE l.Atributos IS NOT NULL;

    IF EXISTS (SELECT 1 FROM @Lista WHERE Atributos IS NOT NULL AND LEFT(LTRIM(Atributos), 1) <> N'{')
        OR EXISTS (SELECT 1 FROM @Atributos
                   WHERE Tipo <> 1 OR LEN(Atributo) = 0 OR LEN(Atributo) > 50 OR LEN(ISNULL(Valor, N'')) = 0 OR LEN(Valor) > 50)
        THROW 50001, 'VALIDACION|Cada atributo necesita nombre y valor de texto (máximo 50 caracteres)', 1;
    IF EXISTS (SELECT Fila, Atributo FROM @Atributos GROUP BY Fila, Atributo HAVING COUNT(*) > 1)
        THROW 50001, 'VALIDACION|Una variante no puede repetir un atributo', 1;

    IF EXISTS (SELECT 1 FROM dbo.Variantes WITH (UPDLOCK, HOLDLOCK) WHERE SKU IN (SELECT SKU FROM @Lista))
        THROW 50503, 'SKU_DUPLICADO|Ya existe una variante con ese SKU', 1;

    -- Atributos y valores nuevos (se reutilizan si ya existen).
    INSERT INTO dbo.Atributos (Nombre)
    SELECT DISTINCT a.Atributo
    FROM @Atributos AS a
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Atributos AS x WITH (UPDLOCK, HOLDLOCK) WHERE x.Nombre = a.Atributo);

    UPDATE a SET IDAtributo = x.IDAtributo
    FROM @Atributos AS a
    JOIN dbo.Atributos AS x ON x.Nombre = a.Atributo;

    INSERT INTO dbo.AtributoValores (IDAtributo, Valor)
    SELECT DISTINCT a.IDAtributo, a.Valor
    FROM @Atributos AS a
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AtributoValores AS x WITH (UPDLOCK, HOLDLOCK)
                      WHERE x.IDAtributo = a.IDAtributo AND x.Valor = a.Valor);

    UPDATE a SET IDAtributoValor = x.IDAtributoValor
    FROM @Atributos AS a
    JOIN dbo.AtributoValores AS x ON x.IDAtributo = a.IDAtributo AND x.Valor = a.Valor;

    -- Dos variantes del mismo producto no pueden tener la misma combinación de atributos.
    -- La "firma" de una variante es la lista ordenada de sus pares atributo:valor.
    DECLARE @Firmas TABLE (Firma NVARCHAR(4000), Nueva BIT);

    INSERT INTO @Firmas (Firma, Nueva)
    SELECT ISNULL(f.Firma, N''), 1
    FROM @Lista AS l
    OUTER APPLY (
        SELECT STRING_AGG(CONCAT(a.IDAtributo, ':', a.IDAtributoValor), ',') WITHIN GROUP (ORDER BY a.IDAtributo) AS Firma
        FROM @Atributos AS a WHERE a.Fila = l.Fila) AS f;

    INSERT INTO @Firmas (Firma, Nueva)
    SELECT ISNULL(f.Firma, N''), 0
    FROM dbo.Variantes AS v WITH (UPDLOCK)
    OUTER APPLY (
        SELECT STRING_AGG(CONCAT(va.IDAtributo, ':', va.IDAtributoValor), ',') WITHIN GROUP (ORDER BY va.IDAtributo) AS Firma
        FROM dbo.VarianteAtributos AS va WHERE va.IDVariante = v.IDVariante) AS f
    WHERE v.IDProducto = @IDProducto;

    IF EXISTS (SELECT Firma FROM @Firmas GROUP BY Firma HAVING COUNT(*) > 1)
        THROW 50504, 'COMBINACION_DUPLICADA|Ya existe una variante con esa combinación de atributos', 1;

    DECLARE @Fila INT = (SELECT MIN(Fila) FROM @Lista);
    DECLARE @IDVariante INT;
    DECLARE @Existencia INT;

    WHILE @Fila IS NOT NULL
    BEGIN
        INSERT INTO dbo.Variantes (IDProducto, SKU, Precio)
        SELECT @IDProducto, SKU, Precio FROM @Lista WHERE Fila = @Fila;
        SET @IDVariante = SCOPE_IDENTITY();

        INSERT INTO dbo.VarianteAtributos (IDVariante, IDAtributo, IDAtributoValor)
        SELECT @IDVariante, IDAtributo, IDAtributoValor FROM @Atributos WHERE Fila = @Fila
        -- Solo nested loops: la FK se valida con un seek de su propia fila (ADR-39); un merge join recorría la tabla padre
        -- y dos transacciones simultáneas se bloqueaban esperando cada una la fila sin confirmar de la otra.
        OPTION (LOOP JOIN);

        SET @Existencia = (SELECT ExistenciaInicial FROM @Lista WHERE Fila = @Fila);
        IF @Existencia > 0
            EXEC dbo.SP_Inventario_RegistrarMovimiento
                @IDUsuario = @IDUsuario, @IDVariante = @IDVariante, @CodigoTipo = 'ENTRADA',
                @Cantidad = @Existencia, @Motivo = N'Existencia inicial';

        UPDATE @Lista SET IDVariante = @IDVariante WHERE Fila = @Fila;
        SET @Fila = (SELECT MIN(Fila) FROM @Lista WHERE Fila > @Fila);
    END
END
GO

-- ==== Productos ====

CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_CrearProducto
    @IDUsuarioAccion INT,
    @IDCategoria     INT,
    @Nombre          NVARCHAR(150),
    @Descripcion     NVARCHAR(2000) = NULL,
    @Imagenes        NVARCHAR(MAX) = NULL,
    @Variantes       NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDProducto INT;
    DECLARE @Nuevo NVARCHAR(MAX);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF LEN(TRIM(ISNULL(@Nombre, N''))) = 0
        THROW 50001, 'VALIDACION|El nombre del producto es obligatorio', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Categorias WHERE IDCategoria = @IDCategoria)
        THROW 50001, 'VALIDACION|La categoría no existe', 1;
    IF @Imagenes IS NOT NULL AND (ISJSON(@Imagenes) <> 1 OR LEFT(LTRIM(@Imagenes), 1) <> N'['
        OR EXISTS (SELECT 1 FROM OPENJSON(@Imagenes) WHERE [type] <> 1 OR dbo.FU_Catalogo_ImagenValida([value]) = 0 OR LEN([value]) > 500))
        THROW 50001, 'VALIDACION|Las imágenes deben ser un arreglo de URL http(s) o rutas bajo /catalogo/', 1;

    BEGIN TRY
        BEGIN TRAN;

        INSERT INTO dbo.Productos (IDCategoria, Nombre, Descripcion)
        VALUES (@IDCategoria, TRIM(@Nombre), NULLIF(TRIM(@Descripcion), N''));
        SET @IDProducto = SCOPE_IDENTITY();

        INSERT INTO dbo.ProductoImagenes (IDProducto, Url, Orden)
        SELECT @IDProducto, [value], CAST([key] AS INT)
        FROM OPENJSON(@Imagenes)
        WHERE @Imagenes IS NOT NULL;

        EXEC dbo.SP_Catalogo_InsertarVariantes @IDUsuario = @IDUsuarioAccion, @IDProducto = @IDProducto, @Variantes = @Variantes;

        SET @Nuevo = (
            SELECT p.IDCategoria, p.Nombre, p.Descripcion, p.Activo,
                   (SELECT v.SKU, v.Precio FROM dbo.Variantes AS v WHERE v.IDProducto = p.IDProducto FOR JSON PATH) AS Variantes
            FROM dbo.Productos AS p WHERE p.IDProducto = @IDProducto
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Catalogo', @Entidad = 'Producto', @IDEntidad = @IDProducto, @Accion = 'CREAR',
            @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601) AND ERROR_MESSAGE() LIKE N'%UQ_Variantes_SKU%'
            THROW 50503, 'SKU_DUPLICADO|Ya existe una variante con ese SKU', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Catalogo_DetalleProducto(@IDProducto, 0);
END
GO

-- Reemplaza los datos del producto. @Imagenes = NULL deja las imágenes como están.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_ActualizarProducto
    @IDUsuarioAccion INT,
    @IDProducto      INT,
    @IDCategoria     INT,
    @Nombre          NVARCHAR(150),
    @Descripcion     NVARCHAR(2000) = NULL,
    @Activo          BIT,
    @Imagenes        NVARCHAR(MAX) = NULL,
    @VersionEdicion  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ActivoAnterior BIT;
    DECLARE @VersionActual INT;
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);
    DECLARE @Accion VARCHAR(20);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF LEN(TRIM(ISNULL(@Nombre, N''))) = 0 OR @Activo IS NULL OR @VersionEdicion IS NULL
        THROW 50001, 'VALIDACION|Nombre y estado del producto son obligatorios', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Categorias WHERE IDCategoria = @IDCategoria)
        THROW 50001, 'VALIDACION|La categoría no existe', 1;
    IF @Imagenes IS NOT NULL AND (ISJSON(@Imagenes) <> 1 OR LEFT(LTRIM(@Imagenes), 1) <> N'['
        OR EXISTS (SELECT 1 FROM OPENJSON(@Imagenes) WHERE [type] <> 1 OR dbo.FU_Catalogo_ImagenValida([value]) = 0 OR LEN([value]) > 500))
        THROW 50001, 'VALIDACION|Las imágenes deben ser un arreglo de URL http(s) o rutas bajo /catalogo/', 1;

    BEGIN TRY
        BEGIN TRAN;

        SELECT @ActivoAnterior = Activo, @VersionActual = VersionEdicion
        FROM dbo.Productos WITH (UPDLOCK) WHERE IDProducto = @IDProducto;
        IF @ActivoAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|El producto no existe', 1;
        IF @VersionActual <> @VersionEdicion
            THROW 50005, 'EDICION_DESACTUALIZADA|Otra persona cambió este dato mientras lo editabas; tus cambios no se guardaron', 1;

        SET @Anterior = (
            SELECT p.IDCategoria, p.Nombre, p.Descripcion, p.Activo,
                   (SELECT i.Url FROM dbo.ProductoImagenes AS i WHERE i.IDProducto = p.IDProducto ORDER BY i.Orden FOR JSON PATH) AS Imagenes
            FROM dbo.Productos AS p WHERE p.IDProducto = @IDProducto
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        UPDATE dbo.Productos
        SET IDCategoria = @IDCategoria, Nombre = TRIM(@Nombre), Descripcion = NULLIF(TRIM(@Descripcion), N''),
            Activo = @Activo, ActualizadoEn = SYSUTCDATETIME()
        WHERE IDProducto = @IDProducto;

        IF @Imagenes IS NOT NULL
        BEGIN
            DELETE FROM dbo.ProductoImagenes WHERE IDProducto = @IDProducto;
            INSERT INTO dbo.ProductoImagenes (IDProducto, Url, Orden)
            SELECT @IDProducto, [value], CAST([key] AS INT) FROM OPENJSON(@Imagenes);
        END

        SET @Nuevo = (
            SELECT p.IDCategoria, p.Nombre, p.Descripcion, p.Activo,
                   (SELECT i.Url FROM dbo.ProductoImagenes AS i WHERE i.IDProducto = p.IDProducto ORDER BY i.Orden FOR JSON PATH) AS Imagenes
            FROM dbo.Productos AS p WHERE p.IDProducto = @IDProducto
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        -- Comparación binaria: un cambio solo de mayúsculas también se registra.
        IF @Nuevo COLLATE Latin1_General_BIN2 <> @Anterior COLLATE Latin1_General_BIN2
        BEGIN
            SET @Accion = CASE
                WHEN @ActivoAnterior = 1 AND @Activo = 0 THEN 'DESACTIVAR'
                WHEN @ActivoAnterior = 0 AND @Activo = 1 THEN 'REACTIVAR'
                ELSE 'MODIFICAR' END;
            UPDATE dbo.Productos SET VersionEdicion = VersionEdicion + 1 WHERE IDProducto = @IDProducto;
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Catalogo', @Entidad = 'Producto', @IDEntidad = @IDProducto, @Accion = @Accion,
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Catalogo_DetalleProducto(@IDProducto, 0);
END
GO

-- RF-02: un producto con historial (kardex, pedidos, carritos o checkouts) no se borra, se desactiva.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_EliminarProducto
    @IDUsuarioAccion INT,
    @IDProducto      INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ActivoAnterior BIT;
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Resultado VARCHAR(12);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;

    BEGIN TRY
        BEGIN TRAN;

        SELECT @ActivoAnterior = Activo FROM dbo.Productos WITH (UPDLOCK) WHERE IDProducto = @IDProducto;
        IF @ActivoAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|El producto no existe', 1;

        SET @Anterior = (
            SELECT p.IDCategoria, p.Nombre, p.Descripcion, p.Activo,
                   (SELECT v.SKU, v.Precio FROM dbo.Variantes AS v WHERE v.IDProducto = p.IDProducto FOR JSON PATH) AS Variantes
            FROM dbo.Productos AS p WHERE p.IDProducto = @IDProducto
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        IF EXISTS (
            SELECT 1
            FROM dbo.Variantes AS v
            WHERE v.IDProducto = @IDProducto
              -- HOLDLOCK: nadie puede agregar la variante a un carrito o pedido entre esta revisión y el borrado.
              AND (   EXISTS (SELECT 1 FROM dbo.Kardex AS k WITH (UPDLOCK, HOLDLOCK) WHERE k.IDVariante = v.IDVariante)
                   OR EXISTS (SELECT 1 FROM dbo.PedidoDetalle AS pd WITH (UPDLOCK, HOLDLOCK) WHERE pd.IDVariante = v.IDVariante)
                   OR EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS cd WITH (UPDLOCK, HOLDLOCK) WHERE cd.IDVariante = v.IDVariante)
                   OR EXISTS (SELECT 1 FROM dbo.CheckoutDetalle AS ck WITH (UPDLOCK, HOLDLOCK) WHERE ck.IDVariante = v.IDVariante)))
        BEGIN
            SET @Resultado = 'DESACTIVADO';
            IF @ActivoAnterior = 1
            BEGIN
                UPDATE dbo.Productos SET Activo = 0, VersionEdicion = VersionEdicion + 1, ActualizadoEn = SYSUTCDATETIME() WHERE IDProducto = @IDProducto;
                EXEC dbo.SP_Bitacora_Registrar
                    @Modulo = 'Catalogo', @Entidad = 'Producto', @IDEntidad = @IDProducto, @Accion = 'DESACTIVAR',
                    @ValorAnterior = @Anterior, @ValorNuevo = N'{"Activo":false}', @IDUsuario = @IDUsuarioAccion;
            END
        END
        ELSE
        BEGIN
            SET @Resultado = 'ELIMINADO';
            DELETE va FROM dbo.VarianteAtributos AS va
            JOIN dbo.Variantes AS v ON v.IDVariante = va.IDVariante
            WHERE v.IDProducto = @IDProducto;
            DELETE FROM dbo.Variantes WHERE IDProducto = @IDProducto;
            DELETE FROM dbo.ProductoImagenes WHERE IDProducto = @IDProducto;
            DELETE FROM dbo.Productos WHERE IDProducto = @IDProducto;
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Catalogo', @Entidad = 'Producto', @IDEntidad = @IDProducto, @Accion = 'ELIMINAR',
                @ValorAnterior = @Anterior, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT @Resultado AS Accion;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_AgregarVariante
    @IDUsuarioAccion INT,
    @IDProducto      INT,
    @Variante        NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Nuevo NVARCHAR(MAX);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF ISJSON(@Variante) <> 1 OR LEFT(LTRIM(@Variante), 1) <> N'{'
        THROW 50001, 'VALIDACION|La variante debe ser un objeto JSON', 1;

    BEGIN TRY
        BEGIN TRAN;

        IF NOT EXISTS (SELECT 1 FROM dbo.Productos WITH (UPDLOCK) WHERE IDProducto = @IDProducto)
            THROW 50004, 'NO_ENCONTRADO|El producto no existe', 1;

        DECLARE @Arreglo NVARCHAR(MAX) = CONCAT(N'[', @Variante, N']');
        EXEC dbo.SP_Catalogo_InsertarVariantes @IDUsuario = @IDUsuarioAccion, @IDProducto = @IDProducto, @Variantes = @Arreglo;

        DECLARE @IDVariante INT = (SELECT IDVariante FROM dbo.Variantes WHERE SKU = UPPER(TRIM(JSON_VALUE(@Variante, '$.sku'))));
        SET @Nuevo = (SELECT SKU, Precio FROM dbo.Variantes WHERE IDVariante = @IDVariante FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Catalogo', @Entidad = 'Variante', @IDEntidad = @IDVariante, @Accion = 'CREAR',
            @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601) AND ERROR_MESSAGE() LIKE N'%UQ_Variantes_SKU%'
            THROW 50503, 'SKU_DUPLICADO|Ya existe una variante con ese SKU', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Catalogo_DetalleProducto(@IDProducto, 0);
END
GO

-- Cambia precio y estado de una variante. El SKU y los atributos no cambian (los referencian los pedidos).
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_ActualizarVariante
    @IDUsuarioAccion INT,
    @IDVariante      INT,
    @Precio          DECIMAL(18,2),
    @Activa          BIT,
    @VersionEdicion  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDProducto INT;
    DECLARE @PrecioAnterior DECIMAL(18,2);
    DECLARE @ActivaAnterior BIT;
    DECLARE @VersionActual INT;
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);
    DECLARE @Accion VARCHAR(20);

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona el catálogo', 1;
    IF @Precio IS NULL OR @Precio <= 0 OR @Activa IS NULL OR @VersionEdicion IS NULL
        THROW 50001, 'VALIDACION|El precio debe ser mayor que cero y el estado es obligatorio', 1;

    BEGIN TRY
        BEGIN TRAN;

        SELECT @IDProducto = IDProducto, @PrecioAnterior = Precio, @ActivaAnterior = Activa,
               @VersionActual = VersionEdicion
        FROM dbo.Variantes WITH (UPDLOCK)
        WHERE IDVariante = @IDVariante;

        IF @IDProducto IS NULL
            THROW 50004, 'NO_ENCONTRADO|La variante no existe', 1;
        IF @VersionActual <> @VersionEdicion
            THROW 50005, 'EDICION_DESACTUALIZADA|Otra persona cambió este dato mientras lo editabas; tus cambios no se guardaron', 1;

        UPDATE dbo.Variantes
        SET Precio = @Precio, Activa = @Activa, ActualizadoEn = SYSUTCDATETIME(),
            VersionEdicion = VersionEdicion + IIF(@Precio <> @PrecioAnterior OR @Activa <> @ActivaAnterior, 1, 0)
        WHERE IDVariante = @IDVariante;

        -- RF-09: el cambio de precio se registra con su valor anterior y nuevo.
        IF @Precio <> @PrecioAnterior
        BEGIN
            SET @Anterior = (SELECT @PrecioAnterior AS Precio FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Nuevo = (SELECT @Precio AS Precio FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Catalogo', @Entidad = 'Variante', @IDEntidad = @IDVariante, @Accion = 'MODIFICAR',
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        IF @Activa <> @ActivaAnterior
        BEGIN
            SET @Accion = CASE WHEN @Activa = 1 THEN 'REACTIVAR' ELSE 'DESACTIVAR' END;
            SET @Anterior = (SELECT @ActivaAnterior AS Activa FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Nuevo = (SELECT @Activa AS Activa FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Catalogo', @Entidad = 'Variante', @IDEntidad = @IDVariante, @Accion = @Accion,
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Catalogo_DetalleProducto(@IDProducto, 0);
END
GO

-- ==== Tienda ====

-- @Publico = 1: solo productos activos de categorías activas y sus variantes activas.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_ObtenerProducto
    @IDProducto INT,
    @Publico    BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.Productos AS p
        JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
        WHERE p.IDProducto = @IDProducto AND (@Publico = 0 OR (p.Activo = 1 AND c.Activa = 1)))
        THROW 50004, 'NO_ENCONTRADO|El producto no existe', 1;

    SELECT * FROM dbo.FU_Catalogo_DetalleProducto(@IDProducto, @Publico);
END
GO

-- RF-02: búsqueda con texto, categoría, rango de precio, disponibilidad, orden y paginación.
-- El precio de un producto es el menor de sus variantes activas; el orden sale de una lista blanca.
CREATE OR ALTER PROCEDURE dbo.SP_Catalogo_BuscarProductos
    @Texto            NVARCHAR(100) = NULL,
    @IDCategoria      INT           = NULL,
    @PrecioMin        DECIMAL(18,2) = NULL,
    @PrecioMax        DECIMAL(18,2) = NULL,
    @SoloDisponibles  BIT           = 0,
    @IncluirInactivos BIT           = 0,
    @Pagina           INT           = 1,
    @TamanoPagina     INT           = 20,
    @OrdenarPor       VARCHAR(20)   = 'Nombre',
    @Direccion        VARCHAR(4)    = 'ASC'
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Página o tamaño de página fuera de rango', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('Nombre', 'Precio', 'Recientes') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;
    IF @PrecioMin < 0 OR @PrecioMax < 0 OR @PrecioMin > @PrecioMax
        THROW 50001, 'VALIDACION|Rango de precio inválido', 1;

    DECLARE @Patron NVARCHAR(310) = CASE WHEN NULLIF(TRIM(@Texto), N'') IS NULL THEN NULL ELSE
        N'%' + REPLACE(REPLACE(REPLACE(TRIM(@Texto), N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%' END;

    WITH Resumen AS (
        SELECT
            v.IDProducto,
            MIN(v.Precio) AS PrecioDesde,
            MAX(v.Precio) AS PrecioHasta,
            SUM(v.ExistenciaFisica - v.ExistenciaReservada) AS ExistenciaDisponible
        FROM dbo.Variantes AS v
        WHERE @IncluirInactivos = 1 OR v.Activa = 1
        GROUP BY v.IDProducto
    )
    SELECT
        p.IDProducto,
        p.Nombre,
        p.Descripcion,
        p.IDCategoria,
        c.Nombre AS NombreCategoria,
        r.PrecioDesde,
        r.PrecioHasta,
        r.ExistenciaDisponible,
        CAST(CASE WHEN r.ExistenciaDisponible > 0 THEN 1 ELSE 0 END AS BIT) AS Disponible,
        (SELECT TOP (1) i.Url FROM dbo.ProductoImagenes AS i WHERE i.IDProducto = p.IDProducto ORDER BY i.Orden) AS ImagenUrl,
        p.Activo,
        p.CreadoEn,
        COUNT(*) OVER () AS TotalFilas
    FROM dbo.Productos AS p
    JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
    JOIN Resumen AS r ON r.IDProducto = p.IDProducto
    WHERE (@IncluirInactivos = 1 OR (p.Activo = 1 AND c.Activa = 1))
      AND (@IDCategoria IS NULL OR p.IDCategoria = @IDCategoria)
      AND (@Patron IS NULL
           OR p.Nombre LIKE @Patron
           OR p.Descripcion LIKE @Patron
           OR EXISTS (SELECT 1 FROM dbo.Variantes AS vs
                      WHERE vs.IDProducto = p.IDProducto AND vs.SKU LIKE @Patron AND (@IncluirInactivos = 1 OR vs.Activa = 1)))
      AND (@PrecioMin IS NULL OR r.PrecioDesde >= @PrecioMin)
      AND (@PrecioMax IS NULL OR r.PrecioDesde <= @PrecioMax)
      AND (@SoloDisponibles = 0 OR r.ExistenciaDisponible > 0)
    ORDER BY
        CASE WHEN @OrdenarPor = 'Nombre'    AND @Direccion = 'ASC'  THEN p.Nombre      END ASC,
        CASE WHEN @OrdenarPor = 'Nombre'    AND @Direccion = 'DESC' THEN p.Nombre      END DESC,
        CASE WHEN @OrdenarPor = 'Precio'    AND @Direccion = 'ASC'  THEN r.PrecioDesde END ASC,
        CASE WHEN @OrdenarPor = 'Precio'    AND @Direccion = 'DESC' THEN r.PrecioDesde END DESC,
        CASE WHEN @OrdenarPor = 'Recientes' AND @Direccion = 'ASC'  THEN p.CreadoEn    END ASC,
        CASE WHEN @OrdenarPor = 'Recientes' AND @Direccion = 'DESC' THEN p.CreadoEn    END DESC,
        p.IDProducto
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS
    FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO
