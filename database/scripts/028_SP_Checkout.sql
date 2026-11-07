-- RF-06 Checkout: congela el carrito (precios, descuento y envío) y reserva la existencia por
-- MinutosReserva. CheckoutDetalle es la reserva mientras el checkout está Activo (ADR-20).
-- Orden de bloqueo en todo el módulo: candado del carrito → checkout → variantes por IDVariante → cupón.
SET NOCOUNT ON;
GO

CREATE OR ALTER FUNCTION dbo.FU_Checkout_Resumen (@IDCheckout INT)
RETURNS TABLE
AS
RETURN
SELECT
    ck.IDCheckout,
    -- Uno vencido que el job todavía no procesó ya se muestra como vencido.
    CASE WHEN ck.Estado = 'Activo' AND ck.ExpiraEn <= SYSUTCDATETIME() THEN 'Vencido' ELSE ck.Estado END AS Estado,
    ck.Subtotal,
    ck.Descuento,
    ck.CostoEnvio,
    ck.Total,
    cu.Codigo AS CodigoCupon,
    ck.ExpiraEn,
    CASE WHEN ck.Estado = 'Activo' AND ck.ExpiraEn > SYSUTCDATETIME()
         THEN DATEDIFF(SECOND, SYSUTCDATETIME(), ck.ExpiraEn) ELSE 0 END AS SegundosRestantes,
    (SELECT d.IDDireccion, d.NombreRecibe, d.Linea1, d.Linea2, d.Zona, d.Municipio, d.Departamento, d.Telefono, d.Referencias
     FROM dbo.Direcciones AS d
     WHERE d.IDDireccion = ck.IDDireccion
     FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) AS Direccion,
    (SELECT l.IDVariante, v.SKU, p.Nombre AS NombreProducto, l.Cantidad, l.PrecioUnitario, l.DescuentoLinea, l.TotalLinea
     FROM dbo.CheckoutDetalle AS l
     JOIN dbo.Variantes AS v ON v.IDVariante = l.IDVariante
     JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
     WHERE l.IDCheckout = ck.IDCheckout
     ORDER BY l.IDCheckoutDetalle
     FOR JSON PATH) AS Lineas
FROM dbo.Checkouts AS ck
LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = ck.IDCupon
WHERE ck.IDCheckout = @IDCheckout;
GO

-- Interno: termina un checkout Activo (Cancelado, Vencido) y devuelve su reserva, variante por variante en
-- orden de IDVariante. Si ya no estaba Activo no hace nada, así nunca se libera dos veces.
CREATE OR ALTER PROCEDURE dbo.SP_Checkout_LiberarReserva
    @IDCheckout INT,
    @Estado     VARCHAR(12)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Checkout_LiberarReserva requiere una transacción', 1;

    UPDATE dbo.Checkouts SET Estado = @Estado, ActualizadoEn = SYSUTCDATETIME()
    WHERE IDCheckout = @IDCheckout AND Estado = 'Activo';
    IF @@ROWCOUNT = 0 RETURN;

    DECLARE @IDVariante INT, @Cantidad INT;
    DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
        SELECT IDVariante, Cantidad FROM dbo.CheckoutDetalle WHERE IDCheckout = @IDCheckout ORDER BY IDVariante;
    OPEN lineas;
    FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        UPDATE dbo.Variantes
        SET ExistenciaReservada = ExistenciaReservada - @Cantidad, ActualizadoEn = SYSUTCDATETIME()
        WHERE IDVariante = @IDVariante;
        FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
    END
    CLOSE lineas;
    DEALLOCATE lineas;
END
GO

-- Interno: el carrito cambió, así que lo congelado ya no coincide y sus unidades vuelven a la venta.
-- Corre con el candado del carrito tomado; si el cambio se rechaza, la transacción lo revierte todo.
CREATE OR ALTER PROCEDURE dbo.SP_Checkout_LiberarDeCarrito
    @IDCarrito INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Checkout_LiberarDeCarrito requiere una transacción', 1;

    DECLARE @IDCheckout INT;
    DECLARE activos CURSOR LOCAL STATIC FOR
        SELECT IDCheckout FROM dbo.Checkouts WHERE IDCarrito = @IDCarrito AND Estado = 'Activo';
    OPEN activos;
    FETCH NEXT FROM activos INTO @IDCheckout;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC dbo.SP_Checkout_LiberarReserva @IDCheckout, 'Cancelado';
        FETCH NEXT FROM activos INTO @IDCheckout;
    END
    CLOSE activos;
    DEALLOCATE activos;
END
GO

-- Inicia el pago: valida el carrito, reemplaza el checkout activo anterior y reserva cada variante con un
-- UPDATE condicional (sin leer y luego escribir). Con la última unidad, dos clientes a la vez: el segundo
-- espera al primero, ve que ya no alcanza y recibe EXISTENCIA_INSUFICIENTE. Nunca hay sobreventa.
CREATE OR ALTER PROCEDURE dbo.SP_Checkout_Iniciar
    @IDUsuario   INT,
    @IDDireccion INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @IDUsuario IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Inicie sesión para pagar', 1;

    DECLARE @IDCarrito INT, @IDCupon INT, @IDCategoriaCupon INT, @IDCheckout INT, @IDAnterior INT;
    DECLARE @Problema VARCHAR(30), @Producto NVARCHAR(150), @Disponible INT, @Numero INT, @Mensaje NVARCHAR(400);
    DECLARE @Subtotal DECIMAL(18,2), @Descuento DECIMAL(18,2) = 0, @Base DECIMAL(18,2), @CostoEnvio DECIMAL(18,2);
    DECLARE @IDVariante INT, @Cantidad INT;
    DECLARE @Minutos INT = (SELECT CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'MinutosReserva');
    DECLARE @MaxMinutos INT = (SELECT CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'MaxMinutosReservaSinPagar');
    DECLARE @Envio DECIMAL(18,2) = (SELECT CAST(Valor AS DECIMAL(18,2)) FROM dbo.Parametros WHERE Clave = 'CostoEnvio');
    DECLARE @EnvioGratis DECIMAL(18,2) = (SELECT CAST(Valor AS DECIMAL(18,2)) FROM dbo.Parametros WHERE Clave = 'MontoEnvioGratis');

    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 0, @IDCarrito OUTPUT;

        IF NOT EXISTS (SELECT 1 FROM dbo.Direcciones WHERE IDDireccion = @IDDireccion AND IDUsuario = @IDUsuario AND Activa = 1)
            THROW 50004, 'NO_ENCONTRADO|La dirección no existe', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito)
            THROW 50602, 'CARRITO_VACIO|Agregue productos antes de pagar', 1;

        -- Antes de tocar nada: quien llega al tope conserva la reserva que ya tiene. Cuenta el tiempo que cada
        -- reserva retuvo existencia en las últimas 6 horas: al liberarla, ActualizadoEn marca su fin. Lo pagado no cuenta.
        IF (SELECT ISNULL(SUM(DATEDIFF(SECOND, CreadoEn, LEAST(ExpiraEn, IIF(Estado = 'Activo', SYSUTCDATETIME(), ActualizadoEn)))), 0)
            FROM dbo.Checkouts
            WHERE IDUsuario = @IDUsuario AND Estado <> 'Pagado' AND CreadoEn > DATEADD(HOUR, -6, SYSUTCDATETIME())) >= @MaxMinutos * 60
            THROW 50809, 'DEMASIADAS_RESERVAS|Llevas demasiado tiempo con productos reservados sin pagar; intenta de nuevo en unas horas', 1;

        -- Un solo checkout activo por cliente: el anterior se cancela y devuelve su reserva (antes de medir lo
        -- disponible, para que su propia reserva no cuente como agotada).
        DECLARE anteriores CURSOR LOCAL STATIC FOR
            SELECT IDCheckout FROM dbo.Checkouts WHERE IDUsuario = @IDUsuario AND Estado = 'Activo';
        OPEN anteriores;
        FETCH NEXT FROM anteriores INTO @IDAnterior;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            EXEC dbo.SP_Checkout_LiberarReserva @IDAnterior, 'Cancelado';
            FETCH NEXT FROM anteriores INTO @IDAnterior;
        END
        CLOSE anteriores;
        DEALLOCATE anteriores;

        SELECT TOP (1) @Problema = Problema, @Producto = NombreProducto, @Disponible = ExistenciaDisponible
        FROM dbo.VW_Carrito_Lineas
        WHERE IDCarrito = @IDCarrito AND Problema IS NOT NULL
        ORDER BY CASE Problema WHEN 'NO_DISPONIBLE' THEN 0 ELSE 1 END, AgregadoEn;
        IF @Problema = 'NO_DISPONIBLE'
        BEGIN
            SET @Mensaje = CONCAT(N'CARRITO_CON_PROBLEMAS|"', @Producto, N'" ya no está a la venta; quítelo del carrito');
            THROW 50808, @Mensaje, 1;
        END
        IF @Problema = 'EXISTENCIA_INSUFICIENTE'
        BEGIN
            SET @Mensaje = CONCAT(N'EXISTENCIA_INSUFICIENTE|Solo quedan ', IIF(@Disponible < 0, 0, @Disponible), N' unidades de "', @Producto, N'"');
            THROW 50801, @Mensaje, 1;
        END

        SELECT @IDCupon = c.IDCupon, @IDCategoriaCupon = cu.IDCategoria
        FROM dbo.Carritos AS c
        LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = c.IDCupon
        WHERE c.IDCarrito = @IDCarrito;
        IF @IDCupon IS NOT NULL
        BEGIN
            SELECT @Problema = Problema, @Descuento = Descuento, @Base = Base FROM dbo.FU_Carrito_EvaluarCupon(@IDCarrito, @IDCupon);
            IF @Problema IS NOT NULL
            BEGIN
                SELECT @Numero = Numero, @Mensaje = Mensaje FROM dbo.FU_Carrito_ErrorCupon(@IDCupon, @Problema);
                THROW @Numero, @Mensaje, 1;
            END
        END

        SET @Subtotal = (SELECT Subtotal FROM dbo.FU_Carrito_Resumen(@IDCarrito));
        SET @CostoEnvio = IIF(@Subtotal - @Descuento >= @EnvioGratis, 0, @Envio);

        INSERT INTO dbo.Checkouts (IDUsuario, IDCarrito, IDDireccion, IDCupon, Subtotal, Descuento, CostoEnvio, Total, ExpiraEn)
        VALUES (@IDUsuario, @IDCarrito, @IDDireccion, @IDCupon, @Subtotal, @Descuento, @CostoEnvio,
                @Subtotal - @Descuento + @CostoEnvio, DATEADD(MINUTE, @Minutos, SYSUTCDATETIME()));
        SET @IDCheckout = SCOPE_IDENTITY();

        -- El descuento se reparte entre las líneas que lo reciben en proporción a su total; la línea mayor
        -- absorbe el redondeo, así la suma de las líneas es exactamente el descuento del carrito.
        WITH lineas AS (
            SELECT l.IDVariante, l.Cantidad, l.PrecioUnitario, l.TotalLinea,
                   CASE WHEN @Descuento > 0 AND (@IDCategoriaCupon IS NULL OR l.IDCategoria = @IDCategoriaCupon)
                        THEN 1 ELSE 0 END AS Recibe
            FROM dbo.VW_Carrito_Lineas AS l
            WHERE l.IDCarrito = @IDCarrito),
        proporcion AS (
            SELECT *, CAST(IIF(Recibe = 1, ROUND(@Descuento * TotalLinea / @Base, 2), 0) AS DECIMAL(18,2)) AS Parte,
                   ROW_NUMBER() OVER (PARTITION BY Recibe ORDER BY TotalLinea DESC, IDVariante) AS Orden
            FROM lineas),
        repartido AS (
            SELECT IDVariante, Cantidad, PrecioUnitario, TotalLinea,
                   CASE WHEN Recibe = 1 AND Orden = 1
                        THEN @Descuento - (SUM(Parte) OVER (PARTITION BY Recibe) - Parte)
                        ELSE Parte END AS DescuentoLinea
            FROM proporcion)
        INSERT INTO dbo.CheckoutDetalle (IDCheckout, IDVariante, Cantidad, PrecioUnitario, DescuentoLinea, TotalLinea)
        SELECT @IDCheckout, IDVariante, Cantidad, PrecioUnitario, DescuentoLinea, TotalLinea - DescuentoLinea
        FROM repartido
        -- Solo nested loops: la FK se valida con un seek de su propia fila (ADR-39); un merge join recorría la tabla padre
        -- y dos transacciones simultáneas se bloqueaban esperando cada una la fila sin confirmar de la otra.
        OPTION (LOOP JOIN);

        DECLARE reservas CURSOR LOCAL FAST_FORWARD FOR
            SELECT IDVariante, Cantidad FROM dbo.CheckoutDetalle WHERE IDCheckout = @IDCheckout ORDER BY IDVariante;
        OPEN reservas;
        FETCH NEXT FROM reservas INTO @IDVariante, @Cantidad;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            UPDATE dbo.Variantes
            SET ExistenciaReservada = ExistenciaReservada + @Cantidad, ActualizadoEn = SYSUTCDATETIME()
            WHERE IDVariante = @IDVariante AND ExistenciaFisica - ExistenciaReservada >= @Cantidad;
            IF @@ROWCOUNT = 0
            BEGIN
                SELECT @Disponible = v.ExistenciaFisica - v.ExistenciaReservada, @Producto = p.Nombre
                FROM dbo.Variantes AS v JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
                WHERE v.IDVariante = @IDVariante;
                SET @Mensaje = CONCAT(N'EXISTENCIA_INSUFICIENTE|Solo quedan ', @Disponible, N' unidades de "', @Producto,
                    N'"; otro cliente acaba de comprarlas');
                THROW 50801, @Mensaje, 1;
            END
            FETCH NEXT FROM reservas INTO @IDVariante, @Cantidad;
        END
        CLOSE reservas;
        DEALLOCATE reservas;

        SELECT * FROM dbo.FU_Checkout_Resumen(@IDCheckout);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Checkout_Obtener
    @IDUsuario  INT,
    @IDCheckout INT
AS
BEGIN
    SET NOCOUNT ON;

    -- READCOMMITTEDLOCK espera a un pago en curso, que toma la fila antes de revisar el vencimiento: una foto
    -- previa lo mostraría como vencido justo cuando se está cobrando.
    IF NOT EXISTS (SELECT 1 FROM dbo.Checkouts WITH (READCOMMITTEDLOCK) WHERE IDCheckout = @IDCheckout AND IDUsuario = @IDUsuario)
        THROW 50004, 'NO_ENCONTRADO|El checkout no existe', 1;
    SELECT * FROM dbo.FU_Checkout_Resumen(@IDCheckout);
END
GO

-- El cliente decide soltar su reserva desde el carrito, sin esperar a que venza.
CREATE OR ALTER PROCEDURE dbo.SP_Checkout_Cancelar
    @IDUsuario  INT,
    @IDCheckout INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDCarrito INT, @Estado VARCHAR(12), @Mensaje NVARCHAR(200);
    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 0, @IDCarrito OUTPUT;

        SELECT @Estado = Estado FROM dbo.Checkouts WITH (UPDLOCK, ROWLOCK)
        WHERE IDCheckout = @IDCheckout AND IDUsuario = @IDUsuario;
        IF @Estado IS NULL
            THROW 50004, 'NO_ENCONTRADO|El checkout no existe', 1;
        IF @Estado <> 'Activo'
        BEGIN
            SET @Mensaje = CONCAT(N'CHECKOUT_NO_ACTIVO|El checkout ya está ', LOWER(@Estado));
            THROW 50806, @Mensaje, 1;
        END

        EXEC dbo.SP_Checkout_LiberarReserva @IDCheckout, 'Cancelado';
        SELECT * FROM dbo.FU_Checkout_Resumen(@IDCheckout);
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO

-- Job (cada minuto desde el API): libera las reservas vencidas, una transacción corta por checkout.
-- READPAST salta el checkout que se está pagando en ese momento; el pago revisa el vencimiento por su cuenta.
CREATE OR ALTER PROCEDURE dbo.SP_Checkout_LiberarReservasVencidas
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Liberados INT = 0, @IDCheckout INT;
    BEGIN TRY
        WHILE 1 = 1
        BEGIN
            SET @IDCheckout = NULL;
            BEGIN TRAN;
            SELECT TOP (1) @IDCheckout = IDCheckout
            FROM dbo.Checkouts WITH (UPDLOCK, READPAST, ROWLOCK)
            WHERE Estado = 'Activo' AND ExpiraEn <= SYSUTCDATETIME()
            ORDER BY ExpiraEn;

            IF @IDCheckout IS NULL
            BEGIN
                COMMIT;
                BREAK;
            END

            EXEC dbo.SP_Checkout_LiberarReserva @IDCheckout, 'Vencido';
            COMMIT;
            SET @Liberados += 1;
        END
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT @Liberados AS Liberados;
END
GO
