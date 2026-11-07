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
    p.IDCategoria,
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
    -- Lo reservado por este mismo carrito cuenta a su favor: no se agota por sus propias unidades.
    v.ExistenciaFisica - v.ExistenciaReservada + ISNULL(r.Cantidad, 0) AS ExistenciaDisponible,
    CAST(v.Precio * d.Cantidad AS DECIMAL(18,2)) AS TotalLinea,
    CASE
        WHEN v.Activa = 0 OR p.Activo = 0 OR c.Activa = 0 THEN 'NO_DISPONIBLE'
        WHEN d.Cantidad > v.ExistenciaFisica - v.ExistenciaReservada + ISNULL(r.Cantidad, 0) THEN 'EXISTENCIA_INSUFICIENTE'
    END AS Problema,
    d.AgregadoEn
FROM dbo.CarritoDetalle AS d
JOIN dbo.Variantes AS v ON v.IDVariante = d.IDVariante
JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
OUTER APPLY (
    -- Sin mirar el vencimiento: esas unidades siguen en ExistenciaReservada hasta que el job las libere.
    SELECT SUM(l.Cantidad) AS Cantidad
    FROM dbo.Checkouts AS ck
    JOIN dbo.CheckoutDetalle AS l ON l.IDCheckout = ck.IDCheckout
    WHERE ck.IDCarrito = d.IDCarrito AND ck.Estado = 'Activo' AND l.IDVariante = d.IDVariante) AS r;
GO

-- Evalúa un cupón contra un carrito (RF-05). Problema = por qué no aplica (NULL si aplica).
-- Base = líneas vendibles, solo de la categoría del cupón si tiene una; el mínimo se mide contra la base
-- (ADR-09). El descuento nunca pasa de la base, así el total nunca queda negativo.
CREATE OR ALTER FUNCTION dbo.FU_Carrito_EvaluarCupon (@IDCarrito INT, @IDCupon INT)
RETURNS TABLE
AS
RETURN
SELECT
    e.Problema,
    b.Base,
    CAST(CASE
        WHEN e.Problema IS NOT NULL THEN 0
        WHEN cu.Tipo = 'PORCENTAJE' THEN ROUND(b.Base * cu.Valor / 100, 2)
        WHEN cu.Valor < b.Base THEN cu.Valor
        ELSE b.Base
    END AS DECIMAL(18,2)) AS Descuento
FROM (VALUES (1)) AS x (n)
LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = @IDCupon
OUTER APPLY (
    SELECT CAST(ISNULL(SUM(l.TotalLinea), 0) AS DECIMAL(18,2)) AS Base
    FROM dbo.VW_Carrito_Lineas AS l
    WHERE l.IDCarrito = @IDCarrito
      AND ISNULL(l.Problema, '') <> 'NO_DISPONIBLE'
      AND (cu.IDCategoria IS NULL OR l.IDCategoria = cu.IDCategoria)) AS b
OUTER APPLY (
    SELECT COUNT(*) AS Usos
    FROM dbo.CuponUsos AS u
    JOIN dbo.Carritos AS c ON c.IDCarrito = @IDCarrito
    WHERE u.IDCupon = @IDCupon AND u.IDUsuario = c.IDUsuario AND u.LiberadoEn IS NULL) AS uc
CROSS APPLY (
    SELECT CASE
        WHEN cu.IDCupon IS NULL OR cu.Activo = 0 THEN 'CUPON_INVALIDO'
        WHEN SYSUTCDATETIME() < cu.VigenteDesde THEN 'CUPON_NO_VIGENTE'
        WHEN SYSUTCDATETIME() >= cu.VigenteHasta THEN 'CUPON_VENCIDO'
        WHEN cu.LimiteTotal IS NOT NULL AND cu.UsosActuales >= cu.LimiteTotal THEN 'CUPON_AGOTADO'
        WHEN cu.LimitePorCliente IS NOT NULL AND uc.Usos >= cu.LimitePorCliente THEN 'CUPON_LIMITE_CLIENTE'
        WHEN cu.IDCategoria IS NOT NULL AND b.Base = 0 THEN 'CUPON_SIN_PRODUCTOS'
        WHEN b.Base < cu.MontoMinimo THEN 'CUPON_MONTO_MINIMO'
    END AS Problema) AS e;
GO

-- Número y mensaje del error de cada problema de cupón (lo usan aplicar cupón y el checkout).
CREATE OR ALTER FUNCTION dbo.FU_Carrito_ErrorCupon (@IDCupon INT, @Problema VARCHAR(30))
RETURNS TABLE
AS
RETURN
SELECT
    CASE @Problema
        WHEN 'CUPON_INVALIDO' THEN 50701 WHEN 'CUPON_NO_VIGENTE' THEN 50702
        WHEN 'CUPON_VENCIDO' THEN 50703 WHEN 'CUPON_AGOTADO' THEN 50704
        WHEN 'CUPON_LIMITE_CLIENTE' THEN 50705 WHEN 'CUPON_MONTO_MINIMO' THEN 50706
        ELSE 50707 END AS Numero,
    CAST(@Problema + '|' + CASE @Problema
        WHEN 'CUPON_INVALIDO' THEN N'El cupón no existe o no está activo'
        WHEN 'CUPON_NO_VIGENTE' THEN CONCAT(N'El cupón es válido desde el ', FORMAT(cu.VigenteDesde, 'yyyy-MM-dd HH:mm'), N' (UTC)')
        WHEN 'CUPON_VENCIDO' THEN CONCAT(N'El cupón venció el ', FORMAT(cu.VigenteHasta, 'yyyy-MM-dd HH:mm'), N' (UTC)')
        WHEN 'CUPON_AGOTADO' THEN N'El cupón ya alcanzó su límite de usos'
        WHEN 'CUPON_LIMITE_CLIENTE' THEN N'Ya usó este cupón el máximo de veces permitido'
        WHEN 'CUPON_MONTO_MINIMO' THEN CONCAT(N'La compra mínima para este cupón es Q', FORMAT(cu.MontoMinimo, 'N2', 'en-US'),
            CASE WHEN cu.IDCategoria IS NOT NULL THEN CONCAT(N' en productos de ', cat.Nombre) ELSE N'' END)
        ELSE CONCAT(N'El cupón solo aplica a productos de la categoría ', cat.Nombre) END AS NVARCHAR(250)) AS Mensaje
FROM (VALUES (1)) AS x (n)
LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = @IDCupon
LEFT JOIN dbo.Categorias AS cat ON cat.IDCategoria = cu.IDCategoria;
GO

-- Resumen que devuelven todos los SP del carrito: siempre una fila (un carrito inexistente es uno vacío).
-- Lo que ya no se vende no suma al total. Un cupón que dejó de cumplir queda con su problema y sin descuento.
CREATE OR ALTER FUNCTION dbo.FU_Carrito_Resumen (@IDCarrito INT)
RETURNS TABLE
AS
RETURN
SELECT
    CASE WHEN car.IDUsuario IS NULL THEN car.TokenInvitado END AS TokenInvitado,
    ISNULL(t.CantidadArticulos, 0) AS CantidadArticulos,
    ISNULL(t.Subtotal, 0) AS Subtotal,
    ISNULL(ev.Descuento, 0) AS Descuento,
    CAST(ISNULL(t.Subtotal, 0) - ISNULL(ev.Descuento, 0) AS DECIMAL(18,2)) AS Total,
    cu.Codigo AS CodigoCupon,
    ev.Problema AS ProblemaCupon,
    (SELECT TOP (1) ck.IDCheckout FROM dbo.Checkouts AS ck
     WHERE ck.IDCarrito = @IDCarrito AND ck.Estado = 'Activo' AND ck.ExpiraEn > SYSUTCDATETIME()
     ORDER BY ck.IDCheckout DESC) AS IDCheckoutActivo,
    (SELECT TOP (1) DATEDIFF(SECOND, SYSUTCDATETIME(), ck.ExpiraEn) FROM dbo.Checkouts AS ck
     WHERE ck.IDCarrito = @IDCarrito AND ck.Estado = 'Activo' AND ck.ExpiraEn > SYSUTCDATETIME()
     ORDER BY ck.IDCheckout DESC) AS SegundosReserva,
    (SELECT l.IDVariante, l.SKU, l.NombreProducto, l.ImagenUrl, JSON_QUERY(l.Atributos) AS Atributos,
            l.PrecioUnitario, l.Cantidad, l.ExistenciaDisponible, l.TotalLinea, l.Problema
     FROM dbo.VW_Carrito_Lineas AS l
     WHERE l.IDCarrito = @IDCarrito
     ORDER BY l.AgregadoEn, l.IDVariante
     FOR JSON PATH, INCLUDE_NULL_VALUES) AS Lineas
FROM (VALUES (1)) AS x (n)
LEFT JOIN dbo.Carritos AS car ON car.IDCarrito = @IDCarrito
LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = car.IDCupon
OUTER APPLY (
    SELECT SUM(l.Cantidad) AS CantidadArticulos, CAST(SUM(l.TotalLinea) AS DECIMAL(18,2)) AS Subtotal
    FROM dbo.VW_Carrito_Lineas AS l
    WHERE l.IDCarrito = @IDCarrito AND ISNULL(l.Problema, '') <> 'NO_DISPONIBLE') AS t
OUTER APPLY (SELECT e.Problema, e.Descuento FROM dbo.FU_Carrito_EvaluarCupon(@IDCarrito, car.IDCupon) AS e WHERE car.IDCupon IS NOT NULL) AS ev;
GO

-- Interno: carrito activo del dueño. Con @Crear = 1 lo crea si no existe.
-- Dentro de una transacción toma un candado de aplicación por dueño (sp_getapplock) hasta el final de la
-- transacción: las peticiones simultáneas del mismo dueño se atienden en fila, sin crear dos carritos ni
-- deadlocks por bloqueos de rango. Un token desconocido, fusionado o convertido no da acceso a nada:
-- agregar crea un carrito con token nuevo.
CREATE OR ALTER PROCEDURE dbo.SP_Carrito_Resolver
    @IDUsuario     INT,
    @TokenInvitado UNIQUEIDENTIFIER,
    @Crear         BIT,
    @IDCarrito     INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @IDCarrito = NULL;

    IF @IDUsuario IS NOT NULL AND ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuario), '') <> 'CLIENTE'
        THROW 50003, 'PERMISO_DENEGADO|Solo los clientes tienen carrito', 1;

    IF @@TRANCOUNT > 0 AND (@IDUsuario IS NOT NULL OR @TokenInvitado IS NOT NULL)
    BEGIN
        DECLARE @Recurso NVARCHAR(255) = CASE WHEN @IDUsuario IS NOT NULL
            THEN CONCAT(N'carrito:u:', @IDUsuario) ELSE CONCAT(N'carrito:t:', @TokenInvitado) END;
        DECLARE @Resultado INT;
        EXEC @Resultado = sp_getapplock @Resource = @Recurso, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        IF @Resultado < 0
            THROW 50000, 'ERROR_INTERNO|El carrito está ocupado, intente de nuevo', 1;
    END

    IF @IDUsuario IS NOT NULL
    BEGIN
        SELECT @IDCarrito = IDCarrito
        FROM dbo.Carritos WITH (UPDLOCK)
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
        FROM dbo.Carritos WITH (UPDLOCK)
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
    SET XACT_ABORT ON;

    -- También en transacción: el candado del carrito evita leerlo a medias mientras otra petición lo cambia.
    DECLARE @IDCarrito INT;
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, @TokenInvitado, 0, @IDCarrito OUTPUT;
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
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
        -- Antes de medir: un cambio deja obsoleto lo congelado y devuelve sus unidades. Si se rechaza, se revierte.
        EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;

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
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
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

        -- La misma cantidad con una reserva vigente no cambia nada: lo reservado sigue a nombre del cliente.
        IF EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS d
                   JOIN dbo.Checkouts AS c ON c.IDCarrito = d.IDCarrito AND c.Estado = 'Activo'
                   WHERE d.IDCarrito = @IDCarrito AND d.IDVariante = @IDVariante AND d.Cantidad = @Cantidad)
        BEGIN
            SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
            COMMIT;
            RETURN;
        END

        EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;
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
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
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
        EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;

        DELETE FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito AND IDVariante = @IDVariante;
        IF @@ROWCOUNT = 0
            THROW 50004, 'NO_ENCONTRADO|El producto no está en el carrito', 1;

        UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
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
        EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;
        IF @IDCarrito IS NOT NULL
        BEGIN
            DELETE FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito;
            UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        END
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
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
            -- Lo reservado por este cliente cuenta como disponible para él, igual que en su carrito.
            DECLARE @Entrantes TABLE (IDVariante INT PRIMARY KEY, Cantidad INT, Disponible INT);
            INSERT INTO @Entrantes (IDVariante, Cantidad, Disponible)
            SELECT g.IDVariante, g.Cantidad, dbo.FU_Carrito_DisponibleVenta(g.IDVariante) + ISNULL(r.Cantidad, 0)
            FROM dbo.CarritoDetalle AS g
            OUTER APPLY (SELECT SUM(cd.Cantidad) AS Cantidad
                         FROM dbo.Checkouts AS c
                         JOIN dbo.CheckoutDetalle AS cd ON cd.IDCheckout = c.IDCheckout
                         WHERE c.IDCarrito = @IDCarrito AND c.Estado = 'Activo' AND cd.IDVariante = g.IDVariante) AS r
            WHERE g.IDCarrito = @IDInvitado;
            DELETE FROM @Entrantes WHERE ISNULL(Disponible, 0) <= 0;

            -- La reserva se libera solo si la fusión de verdad cambia el carrito.
            IF EXISTS (SELECT 1 FROM @Entrantes AS e
                       LEFT JOIN dbo.CarritoDetalle AS d ON d.IDCarrito = @IDCarrito AND d.IDVariante = e.IDVariante
                       WHERE LEAST(ISNULL(d.Cantidad, 0) + e.Cantidad, e.Disponible, 1000) > ISNULL(d.Cantidad, 0))
                EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;

            UPDATE d
            SET Cantidad = GREATEST(d.Cantidad, LEAST(d.Cantidad + e.Cantidad, e.Disponible, 1000)),
                ActualizadoEn = SYSUTCDATETIME()
            FROM dbo.CarritoDetalle AS d
            JOIN @Entrantes AS e ON e.IDVariante = d.IDVariante
            WHERE d.IDCarrito = @IDCarrito;

            INSERT INTO dbo.CarritoDetalle (IDCarrito, IDVariante, Cantidad)
            SELECT @IDCarrito, e.IDVariante, LEAST(e.Cantidad, e.Disponible, 1000)
            FROM @Entrantes AS e
            WHERE NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS d WHERE d.IDCarrito = @IDCarrito AND d.IDVariante = e.IDVariante)
            -- Solo nested loops: la FK se valida con un seek de su propia fila (ADR-39); un merge join recorría la tabla padre
            -- y dos transacciones simultáneas se bloqueaban esperando cada una la fila sin confirmar de la otra.
            OPTION (LOOP JOIN);

            UPDATE dbo.Carritos SET Estado = 'Fusionado', UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDInvitado;
            UPDATE dbo.Carritos SET UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        END
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

-- RF-05: aplica un cupón al carrito del cliente (uno por carrito: aplicar otro lo reemplaza).
-- Cada motivo de rechazo tiene su propio código. El uso se consume recién al crear el pedido.
CREATE OR ALTER PROCEDURE dbo.SP_Carrito_AplicarCupon
    @IDUsuario INT,
    @Codigo    VARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @IDUsuario IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Inicie sesión para usar un cupón', 1;

    DECLARE @IDCarrito INT, @IDCupon INT, @Problema VARCHAR(30), @Numero INT, @Mensaje NVARCHAR(250);
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 0, @IDCarrito OUTPUT;
        IF NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito)
            THROW 50602, 'CARRITO_VACIO|Agregue productos antes de aplicar un cupón', 1;

        SET @IDCupon = (SELECT IDCupon FROM dbo.Cupones WHERE Codigo = UPPER(TRIM(@Codigo)));
        SET @Problema = (SELECT Problema FROM dbo.FU_Carrito_EvaluarCupon(@IDCarrito, @IDCupon));

        IF @Problema IS NOT NULL
        BEGIN
            SELECT @Numero = Numero, @Mensaje = Mensaje FROM dbo.FU_Carrito_ErrorCupon(@IDCupon, @Problema);
            THROW @Numero, @Mensaje, 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Carritos WHERE IDCarrito = @IDCarrito AND IDCupon = @IDCupon)
            EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;
        UPDATE dbo.Carritos SET IDCupon = @IDCupon, UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Carrito_QuitarCupon
    @IDUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @IDUsuario IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Inicie sesión para usar un cupón', 1;

    DECLARE @IDCarrito INT;
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 0, @IDCarrito OUTPUT;
        IF EXISTS (SELECT 1 FROM dbo.Carritos WHERE IDCarrito = @IDCarrito AND IDCupon IS NOT NULL)
            EXEC dbo.SP_Checkout_LiberarDeCarrito @IDCarrito;
        UPDATE dbo.Carritos SET IDCupon = NULL, UltimaActividadEn = SYSUTCDATETIME() WHERE IDCarrito = @IDCarrito;
        -- Dentro de la transacción (con el candado del carrito): nadie más lo toca mientras se lee.
        SELECT * FROM dbo.FU_Carrito_Resumen(@IDCarrito);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO
