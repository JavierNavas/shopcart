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
            pe.EntregaMunicipio AS Municipio, pe.EntregaDepartamento AS Departamento, pe.EntregaTelefono AS Telefono,
            pe.EntregaReferencias AS Referencias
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
                    ELSE N'CHECKOUT_NO_ACTIVO|La reserva se liberó porque cambió el carrito o se canceló el pago; vuelve al carrito para continuar' END;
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
            -- La dirección pudo eliminarse después de iniciar el pago: no se envía a una dirección borrada.
            IF NOT EXISTS (SELECT 1 FROM dbo.Direcciones WHERE IDDireccion = @IDDireccion AND IDUsuario = @IDUsuario AND Activa = 1)
                THROW 50804, 'CHECKOUT_DESACTUALIZADO|La dirección de entrega ya no está disponible; inicie el pago de nuevo', 1;

            -- Pasarela simulada (ADR-01): la tarjeta terminada en 0000 se rechaza para poder demostrar el flujo.
            IF @UltimosDigitos = '0000'
                THROW 50805, 'PAGO_RECHAZADO|La tarjeta fue rechazada; intente con otra tarjeta', 1;

            INSERT INTO dbo.Pedidos
                (IDUsuario, IDCheckout, IDEstadoPedido, IDDireccion, EntregaNombre, EntregaLinea1, EntregaLinea2, EntregaZona,
                 EntregaMunicipio, EntregaDepartamento, EntregaTelefono, EntregaReferencias, IDCupon, CodigoCupon, Subtotal,
                 Descuento, CostoEnvio, Total, IVA)
            SELECT @IDUsuario, @IDCheckout, @IDPendiente, d.IDDireccion, d.NombreRecibe, d.Linea1, d.Linea2, d.Zona,
                   d.Municipio, d.Departamento, d.Telefono, d.Referencias, @IDCupon, cu.Codigo, @Subtotal, @Descuento, @CostoEnvio,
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
            WHERE l.IDCheckout = @IDCheckout
            -- Solo nested loops: la FK hacia Pedidos se valida con un seek de su propia fila. Con un estimado alto
            -- (checkouts nuevos fuera del histograma) el optimizador elegía un merge join que recorría PK_Pedidos
            -- y dos pagos simultáneos se bloqueaban esperando cada uno el pedido sin confirmar del otro.
            OPTION (LOOP JOIN);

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

-- RF-07: historial de estados con quién hizo cada cambio (NULL = el sistema, por ejemplo el pago aprobado).
CREATE OR ALTER VIEW dbo.VW_Pedidos_Historial
AS
SELECT
    h.IDPedidoHistorialEstado,
    h.IDPedido,
    a.Codigo AS EstadoAnterior,
    n.Codigo AS EstadoNuevo,
    h.IDUsuario,
    CONCAT_WS(N' ', u.Nombres, u.Apellidos) AS NombreUsuario,
    r.Codigo AS RolUsuario,
    h.Comentario,
    h.Fecha
FROM dbo.PedidoHistorialEstados AS h
LEFT JOIN dbo.EstadosPedido AS a ON a.IDEstadoPedido = h.IDEstadoAnterior
JOIN dbo.EstadosPedido AS n ON n.IDEstadoPedido = h.IDEstadoNuevo
LEFT JOIN dbo.Usuarios AS u ON u.IDUsuario = h.IDUsuario
LEFT JOIN dbo.Roles AS r ON r.IDRol = u.IDRol;
GO

-- Detalle completo: resumen, cliente, historial y devoluciones (con sus líneas).
CREATE OR ALTER FUNCTION dbo.FU_Pedidos_Detalle (@IDPedido INT)
RETURNS TABLE
AS
RETURN
SELECT
    r.*,
    (SELECT u.IDUsuario, CONCAT_WS(N' ', u.Nombres, u.Apellidos) AS Nombre, u.Correo
     FROM dbo.Usuarios AS u
     WHERE u.IDUsuario = pe.IDUsuario
     FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) AS Cliente,
    (SELECT h.EstadoAnterior, h.EstadoNuevo, h.IDUsuario, h.NombreUsuario, h.RolUsuario, h.Comentario, h.Fecha
     FROM dbo.VW_Pedidos_Historial AS h
     WHERE h.IDPedido = pe.IDPedido
     ORDER BY h.Fecha, h.IDPedidoHistorialEstado
     FOR JSON PATH, INCLUDE_NULL_VALUES) AS Historial,
    (SELECT dv.IDDevolucion, dv.Motivo, dv.MontoReintegro, dv.IDUsuario, dv.CreadoEn,
            (SELECT dd.IDPedidoDetalle, dd.Cantidad, dd.MontoReintegro
             FROM dbo.DevolucionDetalle AS dd
             WHERE dd.IDDevolucion = dv.IDDevolucion
             ORDER BY dd.IDPedidoDetalle
             FOR JSON PATH) AS Lineas
     FROM dbo.Devoluciones AS dv
     WHERE dv.IDPedido = pe.IDPedido
     ORDER BY dv.IDDevolucion
     FOR JSON PATH) AS Devoluciones
FROM dbo.FU_Pedidos_Resumen(@IDPedido) AS r
JOIN dbo.Pedidos AS pe ON pe.IDPedido = r.IDPedido;
GO

-- Un cliente solo ve los suyos (el filtro está aquí, no en el API); operador y administrador ven todos.
CREATE OR ALTER PROCEDURE dbo.SP_Pedidos_Listar
    @IDUsuarioAccion INT,
    @Estado          VARCHAR(20) = NULL,
    @IDCliente       INT = NULL,
    @Desde           DATETIME2(3) = NULL,
    @Hasta           DATETIME2(3) = NULL,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20,
    @OrdenarPor      VARCHAR(20) = 'CreadoEn',
    @Direccion       VARCHAR(4)  = 'DESC'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Rol VARCHAR(20) = dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion);
    IF @Rol IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Usuario inactivo', 1;
    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Paginación no válida', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('NumeroPedido', 'Total', 'CreadoEn') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;
    IF @Rol = 'CLIENTE'
        SET @IDCliente = @IDUsuarioAccion;

    SELECT
        pe.IDPedido,
        pe.NumeroPedido,
        e.Codigo AS Estado,
        pe.Total,
        (SELECT SUM(d.Cantidad) FROM dbo.PedidoDetalle AS d WHERE d.IDPedido = pe.IDPedido) AS CantidadArticulos,
        pe.CreadoEn,
        pe.IDUsuario AS IDCliente,
        CONCAT_WS(N' ', u.Nombres, u.Apellidos) AS NombreCliente,
        u.Correo AS CorreoCliente,
        COUNT(*) OVER () AS TotalFilas
    FROM dbo.Pedidos AS pe
    JOIN dbo.EstadosPedido AS e ON e.IDEstadoPedido = pe.IDEstadoPedido
    JOIN dbo.Usuarios AS u ON u.IDUsuario = pe.IDUsuario
    WHERE (@IDCliente IS NULL OR pe.IDUsuario = @IDCliente)
      AND (@Estado IS NULL OR e.Codigo = @Estado)
      AND (@Desde IS NULL OR pe.CreadoEn >= @Desde)
      AND (@Hasta IS NULL OR pe.CreadoEn < @Hasta)
    ORDER BY
        CASE WHEN @OrdenarPor = 'NumeroPedido' AND @Direccion = 'ASC'  THEN pe.NumeroPedido END ASC,
        CASE WHEN @OrdenarPor = 'NumeroPedido' AND @Direccion = 'DESC' THEN pe.NumeroPedido END DESC,
        CASE WHEN @OrdenarPor = 'Total'        AND @Direccion = 'ASC'  THEN pe.Total END ASC,
        CASE WHEN @OrdenarPor = 'Total'        AND @Direccion = 'DESC' THEN pe.Total END DESC,
        CASE WHEN @OrdenarPor = 'CreadoEn'     AND @Direccion = 'ASC'  THEN pe.CreadoEn END ASC,
        CASE WHEN @OrdenarPor = 'CreadoEn'     AND @Direccion = 'DESC' THEN pe.CreadoEn END DESC,
        pe.IDPedido DESC
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Pedidos_Obtener
    @IDUsuarioAccion INT,
    @IDPedido        INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Rol VARCHAR(20) = dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion);
    IF @Rol IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Usuario inactivo', 1;
    -- El pedido de otro cliente responde igual que uno que no existe (ADR-17).
    IF NOT EXISTS (SELECT 1 FROM dbo.Pedidos WHERE IDPedido = @IDPedido AND (@Rol <> 'CLIENTE' OR IDUsuario = @IDUsuarioAccion))
        THROW 50004, 'NO_ENCONTRADO|El pedido no existe', 1;

    SELECT * FROM dbo.FU_Pedidos_Detalle(@IDPedido);
END
GO

-- RF-07: cambio de estado validado dos veces (aquí contra TransicionesPedido y el rol, y en el trigger de
-- Pedidos). Cancelar devuelve la existencia con kardex CANCELACION y libera el uso del cupón (ADR-10).
-- Orden de bloqueo: pedido → variantes por IDVariante → cupón.
CREATE OR ALTER PROCEDURE dbo.SP_Pedidos_CambiarEstado
    @IDUsuarioAccion INT,
    @IDPedido        INT,
    @Estado          VARCHAR(20),
    @Comentario      NVARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Rol VARCHAR(20) = dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion);
    DECLARE @IDNuevo INT, @NombreNuevo NVARCHAR(50), @CodigoNuevo VARCHAR(20);
    SELECT @IDNuevo = IDEstadoPedido, @NombreNuevo = Nombre, @CodigoNuevo = Codigo FROM dbo.EstadosPedido WHERE Codigo = @Estado;

    IF @Rol IS NULL
        THROW 50003, 'PERMISO_DENEGADO|Usuario inactivo', 1;
    IF @IDNuevo IS NULL
        THROW 50001, 'VALIDACION|Estado de pedido desconocido', 1;

    DECLARE @IDActual INT, @CodigoActual VARCHAR(20), @NombreActual NVARCHAR(50), @IDTransicion INT;
    DECLARE @IDVariante INT, @Cantidad INT, @Mensaje NVARCHAR(400), @Anterior NVARCHAR(MAX), @Nuevo NVARCHAR(MAX);
    SET @Comentario = NULLIF(TRIM(@Comentario), N'');

    BEGIN TRY
        BEGIN TRAN;
        -- UPDLOCK: dos cambios del mismo pedido (por ejemplo, cancelar y despachar a la vez) van en fila.
        SELECT @IDActual = pe.IDEstadoPedido, @CodigoActual = e.Codigo, @NombreActual = e.Nombre
        FROM dbo.Pedidos AS pe WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.EstadosPedido AS e ON e.IDEstadoPedido = pe.IDEstadoPedido
        WHERE pe.IDPedido = @IDPedido AND (@Rol <> 'CLIENTE' OR pe.IDUsuario = @IDUsuarioAccion);
        IF @IDActual IS NULL
            THROW 50004, 'NO_ENCONTRADO|El pedido no existe', 1;

        IF @CodigoNuevo IN ('DevueltoParcial', 'Devuelto')
            THROW 50301, 'TRANSICION_INVALIDA|Las devoluciones se registran con su detalle (POST /pedidos/{id}/devoluciones)', 1;

        SELECT @IDTransicion = IDTransicionPedido FROM dbo.TransicionesPedido
        WHERE IDEstadoOrigen = @IDActual AND IDEstadoDestino = @IDNuevo;
        IF @IDTransicion IS NULL
        BEGIN
            SET @Mensaje = CASE
                WHEN @CodigoNuevo = 'Cancelado' AND @CodigoActual IN ('Despachado', 'Entregado', 'DevueltoParcial', 'Devuelto')
                    THEN N'TRANSICION_INVALIDA|El pedido ya fue despachado; ya no se puede cancelar'
                ELSE CONCAT(N'TRANSICION_INVALIDA|Un pedido "', @NombreActual, N'" no puede pasar a "', @NombreNuevo, N'"') END;
            THROW 50301, @Mensaje, 1;
        END
        IF NOT EXISTS (
            SELECT 1 FROM dbo.TransicionPedidoRoles AS tr JOIN dbo.Roles AS r ON r.IDRol = tr.IDRol
            WHERE tr.IDTransicionPedido = @IDTransicion AND r.Codigo = @Rol)
        BEGIN
            SET @Mensaje = CONCAT(N'PERMISO_DENEGADO|Su rol no puede pasar un pedido de "', @NombreActual, N'" a "', @NombreNuevo, N'"');
            THROW 50003, @Mensaje, 1;
        END

        UPDATE dbo.Pedidos SET IDEstadoPedido = @IDNuevo, ActualizadoEn = SYSUTCDATETIME() WHERE IDPedido = @IDPedido;
        INSERT INTO dbo.PedidoHistorialEstados (IDPedido, IDEstadoAnterior, IDEstadoNuevo, IDUsuario, Comentario)
        VALUES (@IDPedido, @IDActual, @IDNuevo, @IDUsuarioAccion, @Comentario);

        IF @CodigoNuevo = 'Cancelado'
        BEGIN
            DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
                SELECT IDVariante, Cantidad - CantidadDevuelta FROM dbo.PedidoDetalle
                WHERE IDPedido = @IDPedido AND Cantidad > CantidadDevuelta
                ORDER BY IDVariante;
            OPEN lineas;
            FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
            WHILE @@FETCH_STATUS = 0
            BEGIN
                EXEC dbo.SP_Inventario_RegistrarMovimiento
                    @IDUsuario = @IDUsuarioAccion, @IDVariante = @IDVariante, @CodigoTipo = 'CANCELACION',
                    @Cantidad = @Cantidad, @Motivo = @Comentario, @IDPedido = @IDPedido;
                FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
            END
            CLOSE lineas;
            DEALLOCATE lineas;

            EXEC dbo.SP_Cupones_LiberarUso @IDPedido;
        END

        SET @Anterior = (SELECT @CodigoActual AS Estado FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        SET @Nuevo = (SELECT @CodigoNuevo AS Estado, @Comentario AS Comentario FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Pedidos', @Entidad = 'Pedido', @IDEntidad = @IDPedido, @Accion = 'CAMBIAR_ESTADO',
            @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Pedidos_Detalle(@IDPedido);
END
GO

-- RF-07: devolución total o parcial por línea (la registra quien recibe la mercadería: OPERADOR o ADMIN).
-- @Lineas = JSON [{ "IDPedidoDetalle": 1, "Cantidad": 2 }]. Nunca más de lo vendido menos lo ya devuelto:
-- el UPDLOCK del pedido serializa dos devoluciones simultáneas y el CHECK de PedidoDetalle es la última defensa.
-- Reintegro: TotalLinea (ya con su parte del descuento) prorrateado por unidad; al completar la línea se
-- reintegra lo que falte, así la suma cuadra al centavo. El envío no se reintegra y el uso del cupón no se
-- devuelve (ADR-10).
CREATE OR ALTER PROCEDURE dbo.SP_Pedidos_RegistrarDevolucion
    @IDUsuarioAccion INT,
    @IDPedido        INT,
    @Motivo          NVARCHAR(250),
    @Lineas          NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo un operador o administrador registra devoluciones', 1;
    IF LEN(TRIM(ISNULL(@Motivo, N''))) = 0
        THROW 50001, 'VALIDACION|Indique el motivo de la devolución', 1;
    IF ISJSON(@Lineas) <> 1
        THROW 50001, 'VALIDACION|Las líneas a devolver no son válidas', 1;

    DECLARE @Devolver TABLE (
        IDPedidoDetalle INT PRIMARY KEY, IDVariante INT NULL, Cantidad INT NOT NULL, MontoReintegro DECIMAL(18,2) NULL);
    -- La misma línea repetida en la lista se suma.
    INSERT INTO @Devolver (IDPedidoDetalle, Cantidad)
    SELECT IDPedidoDetalle, SUM(Cantidad)
    FROM OPENJSON(@Lineas) WITH (IDPedidoDetalle INT, Cantidad INT)
    GROUP BY IDPedidoDetalle;

    IF NOT EXISTS (SELECT 1 FROM @Devolver)
       OR EXISTS (SELECT 1 FROM @Devolver WHERE IDPedidoDetalle IS NULL OR Cantidad IS NULL OR Cantidad < 1)
        THROW 50001, 'VALIDACION|Indique al menos una línea con cantidad mayor que cero', 1;

    DECLARE @CodigoActual VARCHAR(20), @IDActual INT, @IDDevolucion INT, @IDNuevo INT, @Mensaje NVARCHAR(400);
    DECLARE @IDVariante INT, @Cantidad INT, @Anterior NVARCHAR(MAX), @Nuevo NVARCHAR(MAX);
    SET @Motivo = TRIM(@Motivo);

    BEGIN TRY
        BEGIN TRAN;
        SELECT @IDActual = pe.IDEstadoPedido, @CodigoActual = e.Codigo
        FROM dbo.Pedidos AS pe WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.EstadosPedido AS e ON e.IDEstadoPedido = pe.IDEstadoPedido
        WHERE pe.IDPedido = @IDPedido;
        IF @IDActual IS NULL
            THROW 50004, 'NO_ENCONTRADO|El pedido no existe', 1;
        IF @CodigoActual NOT IN ('Entregado', 'DevueltoParcial')
            THROW 50901, 'PEDIDO_NO_DEVOLVIBLE|Solo se pueden devolver pedidos entregados', 1;

        IF EXISTS (SELECT 1 FROM @Devolver AS l
                   WHERE NOT EXISTS (SELECT 1 FROM dbo.PedidoDetalle AS d
                                     WHERE d.IDPedidoDetalle = l.IDPedidoDetalle AND d.IDPedido = @IDPedido))
            THROW 50004, 'NO_ENCONTRADO|Una de las líneas no pertenece a este pedido', 1;

        SELECT TOP (1) @Mensaje = CONCAT(N'DEVOLUCION_EXCEDIDA|Solo quedan ', d.Cantidad - d.CantidadDevuelta,
            N' unidades por devolver de "', d.NombreProducto, N'"')
        FROM @Devolver AS l
        JOIN dbo.PedidoDetalle AS d ON d.IDPedidoDetalle = l.IDPedidoDetalle
        WHERE l.Cantidad > d.Cantidad - d.CantidadDevuelta;
        IF @Mensaje IS NOT NULL
            THROW 50902, @Mensaje, 1;

        UPDATE l
        SET IDVariante = d.IDVariante,
            MontoReintegro = CASE
                WHEN d.CantidadDevuelta + l.Cantidad = d.Cantidad
                    THEN d.TotalLinea - ISNULL((SELECT SUM(dd.MontoReintegro) FROM dbo.DevolucionDetalle AS dd
                                                WHERE dd.IDPedidoDetalle = d.IDPedidoDetalle), 0)
                ELSE ROUND(d.TotalLinea * l.Cantidad / d.Cantidad, 2) END
        FROM @Devolver AS l
        JOIN dbo.PedidoDetalle AS d ON d.IDPedidoDetalle = l.IDPedidoDetalle;

        INSERT INTO dbo.Devoluciones (IDPedido, IDUsuario, Motivo, MontoReintegro)
        SELECT @IDPedido, @IDUsuarioAccion, @Motivo, SUM(MontoReintegro) FROM @Devolver;
        SET @IDDevolucion = SCOPE_IDENTITY();

        INSERT INTO dbo.DevolucionDetalle (IDDevolucion, IDPedidoDetalle, Cantidad, MontoReintegro)
        SELECT @IDDevolucion, IDPedidoDetalle, Cantidad, MontoReintegro FROM @Devolver
        -- Solo nested loops: la FK se valida con un seek de su propia fila (ADR-39); un merge join recorría la tabla padre
        -- y dos transacciones simultáneas se bloqueaban esperando cada una la fila sin confirmar de la otra.
        OPTION (LOOP JOIN);

        UPDATE d SET CantidadDevuelta = d.CantidadDevuelta + l.Cantidad
        FROM dbo.PedidoDetalle AS d
        JOIN @Devolver AS l ON l.IDPedidoDetalle = d.IDPedidoDetalle;

        DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
            SELECT IDVariante, Cantidad FROM @Devolver ORDER BY IDVariante;
        OPEN lineas;
        FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            EXEC dbo.SP_Inventario_RegistrarMovimiento
                @IDUsuario = @IDUsuarioAccion, @IDVariante = @IDVariante, @CodigoTipo = 'DEVOLUCION',
                @Cantidad = @Cantidad, @Motivo = @Motivo, @IDPedido = @IDPedido, @IDDevolucion = @IDDevolucion;
            FETCH NEXT FROM lineas INTO @IDVariante, @Cantidad;
        END
        CLOSE lineas;
        DEALLOCATE lineas;

        SET @Nuevo = (SELECT @IDDevolucion AS IDDevolucion, @Motivo AS Motivo,
                             (SELECT SUM(MontoReintegro) FROM @Devolver) AS MontoReintegro,
                             (SELECT IDPedidoDetalle, Cantidad, MontoReintegro FROM @Devolver FOR JSON PATH) AS Lineas
                      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Pedidos', @Entidad = 'Devolucion', @IDEntidad = @IDDevolucion, @Accion = 'CREAR',
            @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;

        -- Devuelto cuando ya no queda nada por devolver; si no, DevueltoParcial (que no cambia en devoluciones siguientes).
        SET @IDNuevo = (SELECT IDEstadoPedido FROM dbo.EstadosPedido
                        WHERE Codigo = IIF(EXISTS (SELECT 1 FROM dbo.PedidoDetalle WHERE IDPedido = @IDPedido AND CantidadDevuelta < Cantidad),
                                           'DevueltoParcial', 'Devuelto'));
        IF @IDNuevo <> @IDActual
        BEGIN
            UPDATE dbo.Pedidos SET IDEstadoPedido = @IDNuevo, ActualizadoEn = SYSUTCDATETIME() WHERE IDPedido = @IDPedido;
            INSERT INTO dbo.PedidoHistorialEstados (IDPedido, IDEstadoAnterior, IDEstadoNuevo, IDUsuario, Comentario)
            VALUES (@IDPedido, @IDActual, @IDNuevo, @IDUsuarioAccion, LEFT(CONCAT(N'Devolución #', @IDDevolucion, N': ', @Motivo), 250));

            SET @Anterior = (SELECT @CodigoActual AS Estado FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Nuevo = (SELECT Codigo AS Estado FROM dbo.EstadosPedido WHERE IDEstadoPedido = @IDNuevo FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Pedidos', @Entidad = 'Pedido', @IDEntidad = @IDPedido, @Accion = 'CAMBIAR_ESTADO',
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.FU_Pedidos_Detalle(@IDPedido);
END
GO
