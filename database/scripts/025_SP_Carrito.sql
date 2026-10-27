-- RF-04 Carrito: el dueño es un cliente (IDUsuario del JWT) o un invitado (token UUID que genera la BD).
-- Los montos se calculan aquí con DECIMAL(18,2); el API solo los muestra.
SET NOCOUNT ON;
GO

-- Existencia disponible de una variante que se puede vender (variante, producto y categoría activos);
-- NULL si no está a la venta.
CREATE OR ALTER FUNCTION dbo.FU_Carrito_DisponibleVenta (@IDVariante INT)
RETURNS INT
AS
BEGIN
    RETURN (
        SELECT v.ExistenciaFisica - v.ExistenciaReservada
        FROM dbo.Variantes AS v
        JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
        JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
        WHERE v.IDVariante = @IDVariante AND v.Activa = 1 AND p.Activo = 1 AND c.Activa = 1);
END
GO

-- Líneas del carrito con el precio actual y el problema que impediría pagarlas.
CREATE OR ALTER VIEW dbo.VW_Carrito_Lineas
AS
SELECT
    d.IDCarrito,
    v.IDVariante,
    v.SKU,
    p.Nombre AS NombreProducto,
    (SELECT TOP (1) i.Url FROM dbo.ProductoImagenes AS i WHERE i.IDProducto = p.IDProducto ORDER BY i.Orden) AS ImagenUrl,
    (SELECT a.Nombre AS Atributo, av.Valor
     FROM dbo.VarianteAtributos AS va
     JOIN dbo.Atributos AS a ON a.IDAtributo = va.IDAtributo
     JOIN dbo.AtributoValores AS av ON av.IDAtributoValor = va.IDAtributoValor
     WHERE va.IDVariante = v.IDVariante
     ORDER BY a.Nombre
     FOR JSON PATH) AS Atributos,
    v.Precio AS PrecioUnitario,
    d.Cantidad,
    v.ExistenciaFisica - v.ExistenciaReservada AS ExistenciaDisponible,
    CAST(v.Precio * d.Cantidad AS DECIMAL(18,2)) AS TotalLinea,
    CASE
        WHEN v.Activa = 0 OR p.Activo = 0 OR c.Activa = 0 THEN 'NO_DISPONIBLE'
        WHEN d.Cantidad > v.ExistenciaFisica - v.ExistenciaReservada THEN 'EXISTENCIA_INSUFICIENTE'
    END AS Problema,
    d.AgregadoEn
FROM dbo.CarritoDetalle AS d
JOIN dbo.Variantes AS v ON v.IDVariante = d.IDVariante
JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria;
GO

-- Resumen que devuelven todos los SP del carrito: siempre una fila (un carrito inexistente es uno vacío).
-- Lo que ya no se vende no suma al total. El descuento llega con los cupones (RF-05).
CREATE OR ALTER FUNCTION dbo.FU_Carrito_Resumen (@IDCarrito INT)
RETURNS TABLE
AS
RETURN
SELECT
    (SELECT c.TokenInvitado FROM dbo.Carritos AS c WHERE c.IDCarrito = @IDCarrito AND c.IDUsuario IS NULL) AS TokenInvitado,
    ISNULL(t.CantidadArticulos, 0) AS CantidadArticulos,
    ISNULL(t.Subtotal, 0) AS Subtotal,
    CAST(0 AS DECIMAL(18,2)) AS Descuento,
    ISNULL(t.Subtotal, 0) AS Total,
    (SELECT l.IDVariante, l.SKU, l.NombreProducto, l.ImagenUrl, JSON_QUERY(l.Atributos) AS Atributos,
            l.PrecioUnitario, l.Cantidad, l.ExistenciaDisponible, l.TotalLinea, l.Problema
     FROM dbo.VW_Carrito_Lineas AS l
     WHERE l.IDCarrito = @IDCarrito
     ORDER BY l.AgregadoEn, l.IDVariante
     FOR JSON PATH, INCLUDE_NULL_VALUES) AS Lineas
FROM (SELECT SUM(l.Cantidad) AS CantidadArticulos, CAST(SUM(l.TotalLinea) AS DECIMAL(18,2)) AS Subtotal
      FROM dbo.VW_Carrito_Lineas AS l
      WHERE l.IDCarrito = @IDCarrito AND ISNULL(l.Problema, '') <> 'NO_DISPONIBLE') AS t;
GO

-- Interno: carrito activo del dueño. Con @Crear = 1 lo crea si no existe (dentro de la transacción del
-- llamador, con UPDLOCK + HOLDLOCK para que dos peticiones simultáneas no creen dos carritos).
-- Un token desconocido, fusionado o convertido no da acceso a nada: se crea un carrito con token nuevo.
CREATE OR ALTER PROCEDURE dbo.SP_Carrito_Resolver
    @IDUsuario     INT,
    @TokenInvitado UNIQUEIDENTIFIER,
    @Crear         BIT,
    @IDCarrito     INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @IDCarrito = NULL;

    IF @IDUsuario IS NOT NULL
    BEGIN
        IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuario), '') <> 'CLIENTE'
            THROW 50003, 'PERMISO_DENEGADO|Solo los clientes tienen carrito', 1;

        SELECT @IDCarrito = IDCarrito
        FROM dbo.Carritos WITH (UPDLOCK, HOLDLOCK)
        WHERE IDUsuario = @IDUsuario AND Estado = 'Activo';

        IF @IDCarrito IS NULL AND @Crear = 1
        BEGIN
            INSERT INTO dbo.Carritos (IDUsuario) VALUES (@IDUsuario);
            SET @IDCarrito = SCOPE_IDENTITY();
        END
        RETURN;
    END

    IF @TokenInvitado IS NOT NULL
        SELECT @IDCarrito = IDCarrito
        FROM dbo.Carritos WITH (UPDLOCK, HOLDLOCK)
        WHERE TokenInvitado = @TokenInvitado AND IDUsuario IS NULL AND Estado = 'Activo';

    IF @IDCarrito IS NULL AND @Crear = 1
    BEGIN
        INSERT INTO dbo.Carritos (TokenInvitado) VALUES (NEWID());
        SET @IDCarrito = SCOPE_IDENTITY();
    END
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Carrito_Obtener
    @IDUsuario     INT = NULL,
    @TokenInvitado UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @IDCarrito INT;
    EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 0, @IDCarrito OUTPUT;
    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO

-- Agrega unidades a la línea de la variante (la crea si no existe). Nunca más que lo disponible.
CREATE OR ALTER PROCEDURE dbo.SP_Carrito_AgregarItem
    @IDUsuario     INT = NULL,
    @TokenInvitado UNIQUEIDENTIFIER = NULL,
    @IDVariante    INT,
    @Cantidad      INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Cantidad IS NULL OR @Cantidad < 1 OR @Cantidad > 1000
        THROW 50001, 'VALIDACION|La cantidad debe estar entre 1 y 1000', 1;

    DECLARE @IDCarrito INT, @Disponible INT, @Nueva INT, @Mensaje NVARCHAR(200);
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 1, @IDCarrito OUTPUT;

        SET @Disponible = dbo.FU_Carrito_DisponibleVenta(@IDVariante);
        IF @Disponible IS NULL
            THROW 50004, 'NO_ENCONTRADO|La variante no existe o no está a la venta', 1;

        SET @Nueva = @Cantidad + ISNULL(
            (SELECT Cantidad FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante), 0);
        IF @Nueva > 1000
            THROW 50001, 'VALIDACION|Máximo 1000 unidades por producto', 1;
        IF @Nueva > @Disponible
        BEGIN
            SET @Mensaje = CONCAT(N'EXISTENCIA_INSUFICIENTE|Solo hay ', @Disponible, N' disponibles');
            THROW 50601, @Mensaje, 1;
        END

        UPDATE dbo.CarritoDetalle SET Cantidad = @Nueva, ActualizadoEn = SYSUTCDATETIME()
        WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante;
        IF @@ROWCOUNT = 0
            INSERT INTO dbo.CarritoDetalle (IDCarrito, IDVariante, Cantidad) VALUES (@IDCarrito, @IDVariante, @Nueva);

        UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Carrito_CambiarCantidad
    @IDUsuario     INT = NULL,
    @TokenInvitado UNIQUEIDENTIFIER = NULL,
    @IDVariante    INT,
    @Cantidad      INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Cantidad IS NULL OR @Cantidad < 1 OR @Cantidad > 1000
        THROW 50001, 'VALIDACION|La cantidad debe estar entre 1 y 1000', 1;

    DECLARE @IDCarrito INT, @Disponible INT, @Mensaje NVARCHAR(200);
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 0, @IDCarrito OUTPUT;

        IF NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante)
            THROW 50004, 'NO_ENCONTRADO|El producto no está en el carrito', 1;

        SET @Disponible = dbo.FU_Carrito_DisponibleVenta(@IDVariante);
        IF @Disponible IS NULL
            THROW 50004, 'NO_ENCONTRADO|La variante ya no está a la venta; quítela del carrito', 1;
        IF @Cantidad > @Disponible
        BEGIN
            SET @Mensaje = CONCAT(N'EXISTENCIA_INSUFICIENTE|Solo hay ', @Disponible, N' disponibles');
            THROW 50601, @Mensaje, 1;
        END

        UPDATE dbo.CarritoDetalle SET Cantidad = @Cantidad, ActualizadoEn = SYSUTCDATETIME()
        WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante;
        UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Carrito_QuitarItem
    @IDUsuario     INT = NULL,
    @TokenInvitado UNIQUEIDENTIFIER = NULL,
    @IDVariante    INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDCarrito INT;
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 0, @IDCarrito OUTPUT;

        DELETE FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante;
        IF @@ROWCOUNT = 0
            THROW 50004, 'NO_ENCONTRADO|El producto no está en el carrito', 1;

        UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Carrito_Vaciar
    @IDUsuario     INT = NULL,
    @TokenInvitado UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDCarrito INT;
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 0, @IDCarrito OUTPUT;
        IF @IDCarrito IS NOT NULL
        BEGIN
            DELETE FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito;
            UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        END
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO

-- Al iniciar sesión: pasa las líneas del invitado al cliente. Las cantidades se suman topadas a lo
-- disponible (sin bajar lo que el cliente ya tenía) y lo que ya no se vende se descarta.
-- El carrito de invitado queda Fusionado, así repetir la llamada no duplica nada.
CREATE OR ALTER PROCEDURE dbo.SP_Carrito_Fusionar
    @IDUsuario     INT,
    @TokenInvitado UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @IDUsuario IS NULL OR @TokenInvitado IS NULL
        THROW 50001, 'VALIDACION|Se necesita la sesión del cliente y el token del invitado', 1;

    DECLARE @IDCarrito INT, @IDInvitado INT;
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 1, @IDCarrito OUTPUT;

        SELECT @IDInvitado = IDCarrito
        FROM dbo.Carritos WITH (UPDLOCK, HOLDLOCK)
        WHERE TokenInvitado = @TokenInvitado AND IDUsuario IS NULL AND Estado = 'Activo';

        IF @IDInvitado IS NOT NULL
        BEGIN
            DECLARE @Entrantes TABLE (IDVariante INT PRIMARY KEY, Cantidad INT, Disponible INT);
            INSERT INTO @Entrantes (IDVariante, Cantidad, Disponible)
            SELECT g.IDVariante, g.Cantidad, dbo.FU_Carrito_DisponibleVenta(g.IDVariante)
            FROM dbo.CarritoDetalle AS g
            WHERE g.IDCarrito = @IDInvitado;
            DELETE FROM @Entrantes WHERE ISNULL(Disponible, 0) <= 0;

            UPDATE d
            SET Cantidad = GREATEST(d.Cantidad, LEAST(d.Cantidad + e.Cantidad, e.Disponible, 1000)),
                ActualizadoEn = SYSUTCDATETIME()
            FROM dbo.CarritoDetalle AS d
            JOIN @Entrantes AS e ON e.IDVariante = d.IDVariante
            WHERE d.IDCarrito = @IDCarrito;

            INSERT INTO dbo.CarritoDetalle (IDCarrito, IDVariante, Cantidad)
            SELECT @IDCarrito, e.IDVariante, LEAST(e.Cantidad, e.Disponible, 1000)
            FROM @Entrantes AS e
            WHERE NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS d WHERE d.IDCarrito = @IDCarrito AND d.IDVariante = e.IDVariante);

            UPDATE dbo.Carritos SET Estado = 'Fusionado', UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDInvitado;
            UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        END
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
END
GO
