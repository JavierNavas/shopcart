-- RF-06/RF-07 Pedidos: el pago crea el pedido en una sola transacción e idempotente por clave (R-01).
SET NOCOUNT ON;
GO

CREATE OR ALTER FUNCTION dbo.FU_Pedidos_Resumen (@IDPedido INT)
RETURNS TABLE
AS
RETURN
SELECT
    pe.IDPedido,
    pe.NumeroPedido,
    e.Codigo AS Estado,
    pe.Subtotal,
    pe.Descuento,
    pe.CostoEnvio,
    pe.Total,
    pe.IVA,
    pe.CodigoCupon,
    pe.CreadoEn,
    (SELECT pe.EntregaNombre AS NombreRecibe, pe.EntregaLinea1 AS Linea1, pe.EntregaLinea2 AS Linea2, pe.EntregaZona AS Zona,
            pe.EntregaMunicipio AS Municipio, pe.EntregaDepartamento AS Departamento, pe.EntregaTelefono AS Telefono
     FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) AS Direccion,
    (SELECT d.IDPedidoDetalle, d.IDVariante, d.SKU, d.NombreProducto, d.DescripcionVariante, d.Cantidad, d.PrecioUnitario,
            d.DescuentoLinea, d.TotalLinea, d.CantidadDevuelta
     FROM dbo.PedidoDetalle AS d
     WHERE d.IDPedido = pe.IDPedido
     ORDER BY d.IDPedidoDetalle
     FOR JSON PATH) AS Lineas
FROM dbo.Pedidos AS pe
JOIN dbo.EstadosPedido AS e ON e.IDEstadoPedido = pe.IDEstadoPedido
WHERE pe.IDPedido = @IDPedido;
GO

-- Paga un checkout. Una clave de idempotencia por intento (cabecera Idempotency-Key):
--   * misma clave + mismos datos → devuelve el pedido ya creado (Repetido = 1), sin otro pedido ni otro cobro;
--   * misma clave + otros datos → IDEMPOTENCIA_CONTENIDO_DISTINTO;
--   * la otra petición con la misma clave sigue trabajando → espera; si tarda más de 5 s, IDEMPOTENCIA_EN_PROCESO;
--   * un error de negocio queda guardado con la clave y se repite igual (ADR-19).
-- Pedido, detalle, kardex, uso de cupón, pago y clave se guardan juntos o no se guarda nada.
CREATE OR ALTER PROCEDURE dbo.SP_Pedidos_CrearPedido
    @IDUsuario      INT,
    @IDCheckout     INT,
    @Clave          UNIQUEIDENTIFIER,
    @TotalEsperado  DECIMAL(18,2),
    @UltimosDigitos CHAR(4)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET LOCK_TIMEOUT 5000;

    IF @IDUsuario IS NULL OR @IDCheckout IS NULL OR @Clave IS NULL OR @TotalEsperado IS NULL
        THROW 50001, 'VALIDACION|Faltan datos del pago', 1;
    IF @UltimosDigitos IS NULL OR @UltimosDigitos NOT LIKE '[0-9][0-9][0-9][0-9]'
        THROW 50001, 'VALIDACION|Indique los últimos 4 dígitos de la tarjeta', 1;

    -- La huella la calcula la BD a partir de los datos del pago, así el API no puede inventarla.
    DECLARE @Hash VARBINARY(32) = HASHBYTES('SHA2_256',
        CONCAT_WS('|', 'PEDIDO_PAGAR', @IDCheckout, CONVERT(VARCHAR(30), @TotalEsperado), @UltimosDigitos));
    DECLARE @HorasClave INT = (SELECT CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'HorasVigenciaIdempotencia');
    DECLARE @PorcentajeIVA DECIMAL(5,2) = (SELECT CAST(Valor AS DECIMAL(5,2)) FROM dbo.Parametros WHERE Clave = 'PorcentajeIVA');

    DECLARE @EstadoClave VARCHAR(12), @HashGuardado VARBINARY(32), @IDPedido INT, @NumeroError INT, @MensajeError NVARCHAR(400);
    DECLARE @IDCarrito INT, @IDCarritoCheckout INT, @IDDireccion INT, @IDCupon INT, @EstadoCheckout VARCHAR(12), @ExpiraEn DATETIME2(3);
    DECLARE @Subtotal DECIMAL(18,2), @Descuento DECIMAL(18,2), @CostoEnvio DECIMAL(18,2), @Total DECIMAL(18,2);
    DECLARE @IDPendiente INT = (SELECT IDEstadoPedido FROM dbo.EstadosPedido WHERE Codigo = 'PendientePago');
    DECLARE @IDPagado INT = (SELECT IDEstadoPedido FROM dbo.EstadosPedido WHERE Codigo = 'Pagado');
    DECLARE @IDVariante INT, @Cantidad INT, @Menos INT, @Mensaje NVARCHAR(400), @Numero INT, @Nuevo NVARCHAR(MAX);

    BEGIN TRY
        BEGIN TRAN;
        -- UPDLOCK + HOLDLOCK bloquea la clave aunque todavía no exista: dos peticiones con la misma clave se
        -- atienden una después de la otra y la segunda ve el resultado de la primera.
        SELECT @EstadoClave = Estado, @HashGuardado = HashSolicitud, @IDPedido = IDPedido,
               @NumeroError = NumeroError, @MensajeError = MensajeError
        FROM dbo.ClavesIdempotencia WITH (UPDLOCK, HOLDLOCK)
        WHERE IDUsuario = @IDUsuario AND Operacion = 'PEDIDO_PAGAR' AND Clave = @Clave;

        IF @EstadoClave IS NULL
        BEGIN
            -- Primero el candado del carrito (mismo orden que el checkout), luego el checkout.
            EXEC dbo.SP_Carrito_Resolver @IDUsuario, NULL, 0, @IDCarrito OUTPUT;

            SELECT @IDCarritoCheckout = IDCarrito, @IDDireccion = IDDireccion, @IDCupon = IDCupon, @EstadoCheckout = Estado,
                   @ExpiraEn = ExpiraEn, @Subtotal = Subtotal, @Descuento = Descuento, @CostoEnvio = CostoEnvio, @Total = Total
            FROM dbo.Checkouts WITH (UPDLOCK, ROWLOCK)
            WHERE IDCheckout = @IDCheckout AND IDUsuario = @IDUsuario;

            IF @EstadoCheckout IS NULL
                THROW 50004, 'NO_ENCONTRADO|El checkout no existe', 1;
            IF @EstadoCheckout = 'Vencido' OR (@EstadoCheckout = 'Activo' AND @ExpiraEn <= SYSUTCDATETIME())
                THROW 50802, 'CHECKOUT_VENCIDO|La reserva venció; inicie el pago de nuevo', 1;
            IF @EstadoCheckout <> 'Activo'
            BEGIN
                SET @Mensaje = CASE @EstadoCheckout
                    WHEN 'Pagado' THEN N'CHECKOUT_NO_ACTIVO|Este checkout ya fue pagado'
                    ELSE N'CHECKOUT_NO_ACTIVO|Este checkout fue cancelado; inicie el pago de nuevo' END;
                THROW 50806, @Mensaje, 1;
            END
            IF @TotalEsperado <> @Total
            BEGIN
                SET @Mensaje = CONCAT(N'TOTAL_DISTINTO|El total a pagar es Q', FORMAT(@Total, 'N2', 'en-US'), N'; revise el resumen');
                THROW 50803, @Mensaje, 1;
            END
            -- Lo que se paga es lo congelado; si el carrito cambió después, el cliente debe verlo antes de pagar.
            IF @IDCarrito IS NULL OR @IDCarrito <> @IDCarritoCheckout
               OR ISNULL((SELECT IDCupon FROM dbo.Carritos WHERE IDCarrito = @IDCarrito), 0) <> ISNULL(@IDCupon, 0)
               OR EXISTS (
                   SELECT IDVariante, Cantidad FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito
                   EXCEPT
                   SELECT IDVariante, Cantidad FROM dbo.CheckoutDetalle WHERE IDCheckout = @IDCheckout)
               OR EXISTS (
                   SELECT IDVariante, Cantidad FROM dbo.CheckoutDetalle WHERE IDCheckout = @IDCheckout
                   EXCEPT
                   SELECT IDVariante, Cantidad FROM dbo.CarritoDetalle WHERE IDCarrito = @IDCarrito)
                THROW 50804, 'CHECKOUT_DESACTUALIZADO|El carrito cambió después de iniciar el pago; inicie el pago de nuevo', 1;

            -- Pasarela simulada (ADR-01): la tarjeta terminada en 0000 se rechaza para poder demostrar el flujo.
            IF @UltimosDigitos = '0000'
                THROW 50805, 'PAGO_RECHAZADO|La tarjeta fue rechazada; intente con otra tarjeta', 1;

            INSERT INTO dbo.Pedidos
                (IDUsuario, IDCheckout, IDEstadoPedido, IDDireccion, EntregaNombre, EntregaLinea1, EntregaLinea2, EntregaZona,
                 EntregaMunicipio, EntregaDepartamento, EntregaTelefono, IDCupon, CodigoCupon, Subtotal, Descuento, CostoEnvio,
                 Total, IVA)
            SELECT @IDUsuario, @IDCheckout, @IDPendiente, d.IDDireccion, d.NombreRecibe, d.Linea1, d.Linea2, d.Zona,
                   d.Municipio, d.Departamento, d.Telefono, @IDCupon, cu.Codigo, @Subtotal, @Descuento, @CostoEnvio,
                   @Total, ROUND(@Total - @Total / (1 + @PorcentajeIVA / 100), 2)
            FROM dbo.Direcciones AS d
            LEFT JOIN dbo.Cupones AS cu ON cu.IDCupon = @IDCupon
            WHERE d.IDDireccion = @IDDireccion;
            SET @IDPedido = SCOPE_IDENTITY();

            INSERT INTO dbo.PedidoHistorialEstados (IDPedido, IDEstadoAnterior, IDEstadoNuevo, IDUsuario, Comentario)
            VALUES (@IDPedido, NULL, @IDPendiente, @IDUsuario, N'Pedido creado');

            -- Snapshot: nombre, SKU, variante, precio y descuento quedan como estaban al comprar.
            INSERT INTO dbo.PedidoDetalle
                (IDPedido, IDVariante, IDCategoria, SKU, NombreProducto, DescripcionVariante, PrecioUnitario, Cantidad,
                 DescuentoLinea, TotalLinea)
            SELECT @IDPedido, l.IDVariante, p.IDCategoria, v.SKU, p.Nombre,
                   LEFT(ISNULL((SELECT STRING_AGG(CONCAT(a.Nombre, N': ', av.Valor), N', ') WITHIN GROUP (ORDER BY a.Nombre)
                                FROM dbo.VarianteAtributos AS va
                                JOIN dbo.Atributos AS a ON a.IDAtributo = va.IDAtributo
                                JOIN dbo.AtributoValores AS av ON av.IDAtributoValor = va.IDAtributoValor
                                WHERE va.IDVariante = l.IDVariante), N'Única'), 150),
                   l.PrecioUnitario, l.Cantidad, l.DescuentoLinea, l.TotalLinea
            FROM dbo.CheckoutDetalle AS l
            JOIN dbo.Variantes AS v ON v.IDVariante = l.IDVariante
            JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
            WHERE l.IDCheckout = @IDCheckout;

            -- La reserva se convierte en venta: baja la reservada y el kardex registra la salida física.
            DECLARE ventas CURSOR LOCAL FAST_FORWARD FOR
                SELECT IDVariante, Cantidad FROM dbo.CheckoutDetalle WHERE IDCheckout = @IDCheckout ORDER BY IDVariante;
            OPEN ventas;
            FETCH NEXT FROM ventas INTO @IDVariante, @Cantidad;
            WHILE @@FETCH_STATUS = 0
            BEGIN
                UPDATE dbo.Variantes SET ExistenciaReservada = ExistenciaReservada - @Cantidad WHERE IDVariante = @IDVariante;
                SET @Menos = -@Cantidad;
                EXEC dbo.SP_Inventario_RegistrarMovimiento
                    @IDUsuario = @IDUsuario, @IDVariante = @IDVariante, @CodigoTipo = 'VENTA', @Cantidad = @Menos, @IDPedido = @IDPedido;
                FETCH NEXT FROM ventas INTO @IDVariante, @Cantidad;
            END
            CLOSE ventas;
            DEALLOCATE ventas;

            -- Si el cupón se agotó mientras tanto, todo lo anterior se revierte.
            IF @IDCupon IS NOT NULL
                EXEC dbo.SP_Cupones_RegistrarUso @IDCupon, @IDUsuario, @IDPedido, @Descuento;

            IF @Total > 0
                INSERT INTO dbo.Pagos (IDPedido, Monto, Metodo, UltimosDigitos, Resultado, Referencia)
                VALUES (@IDPedido, @Total, 'TARJETA_SIMULADA', @UltimosDigitos, 'Aprobado',
                        CONCAT('SIM-', REPLACE(CONVERT(VARCHAR(36), NEWID()), '-', '')));

            -- El trigger de Pedidos valida la transición contra TransicionesPedido.
            UPDATE dbo.Pedidos SET IDEstadoPedido = @IDPagado, ActualizadoEn = SYSUTCDATETIME() WHERE IDPedido = @IDPedido;
            INSERT INTO dbo.PedidoHistorialEstados (IDPedido, IDEstadoAnterior, IDEstadoNuevo, IDUsuario, Comentario)
            VALUES (@IDPedido, @IDPendiente, @IDPagado, NULL, N'Pago aprobado');

            UPDATE dbo.Checkouts SET Estado = 'Pagado', ActualizadoEn = SYSUTCDATETIME() WHERE IDCheckout = @IDCheckout;
            UPDATE dbo.Carritos SET Estado = 'Convertido' WHERE IDCarrito = @IDCarrito;

            INSERT INTO dbo.ClavesIdempotencia (IDUsuario, Operacion, Clave, HashSolicitud, Estado, IDCheckout, IDPedido, ExpiraEn)
            VALUES (@IDUsuario, 'PEDIDO_PAGAR', @Clave, @Hash, 'Completada', @IDCheckout, @IDPedido,
                    DATEADD(HOUR, @HorasClave, SYSUTCDATETIME()));

            SET @Nuevo = (SELECT NumeroPedido, 'Pagado' AS Estado, Total FROM dbo.Pedidos WHERE IDPedido = @IDPedido
                          FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Pedidos', @Entidad = 'Pedido', @IDEntidad = @IDPedido, @Accion = 'CREAR',
                @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuario;
        END
        COMMIT;
    END TRY
    BEGIN CATCH
        SELECT @Numero = ERROR_NUMBER(), @Mensaje = ERROR_MESSAGE();
        IF @@TRANCOUNT > 0 ROLLBACK;

        IF @Numero IN (2627, 2601)
        BEGIN
            -- Carrera con otra petición de la misma clave: la suya ya se confirmó, se devuelve su resultado.
            SELECT @EstadoClave = Estado, @HashGuardado = HashSolicitud, @IDPedido = IDPedido,
                   @NumeroError = NumeroError, @MensajeError = MensajeError
            FROM dbo.ClavesIdempotencia
            WHERE IDUsuario = @IDUsuario AND Operacion = 'PEDIDO_PAGAR' AND Clave = @Clave;
            IF @EstadoClave IS NULL THROW;
        END
        ELSE IF @Numero = 1222
            THROW 50022, 'IDEMPOTENCIA_EN_PROCESO|Este pago todavía se está procesando; espere un momento y revise sus pedidos', 1;
        ELSE IF @Numero > 50000
        BEGIN
            -- Error de negocio: definitivo para esta clave. Un error interno (50000) no se guarda: se puede reintentar.
            BEGIN TRY
                INSERT INTO dbo.ClavesIdempotencia
                    (IDUsuario, Operacion, Clave, HashSolicitud, Estado, CodigoError, NumeroError, MensajeError, ExpiraEn)
                VALUES (@IDUsuario, 'PEDIDO_PAGAR', @Clave, @Hash, 'Fallida', LEFT(@Mensaje, CHARINDEX('|', @Mensaje + '|') - 1),
                        @Numero, @Mensaje, DATEADD(HOUR, @HorasClave, SYSUTCDATETIME()));
            END TRY
            BEGIN CATCH
                -- Otra petición con la misma clave guardó su resultado primero: se respeta el suyo.
                IF ERROR_NUMBER() NOT IN (2627, 2601) THROW;
            END CATCH;
            THROW @Numero, @Mensaje, 1;
        END
        ELSE
            THROW;
    END CATCH

    IF @EstadoClave IS NOT NULL
    BEGIN
        IF @HashGuardado <> @Hash
            THROW 50021, 'IDEMPOTENCIA_CONTENIDO_DISTINTO|Esta clave de pago ya se usó con otros datos', 1;
        IF @EstadoClave = 'Fallida'
            THROW @NumeroError, @MensajeError, 1;
        SELECT r.*, CAST(1 AS BIT) AS Repetido FROM dbo.FU_Pedidos_Resumen(@IDPedido) AS r;
        RETURN;
    END

    SELECT r.*, CAST(0 AS BIT) AS Repetido FROM dbo.FU_Pedidos_Resumen(@IDPedido) AS r;
END
GO
