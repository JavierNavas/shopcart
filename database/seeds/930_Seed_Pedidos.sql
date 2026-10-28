-- Pedidos de demostración (solo base ShopCart): 38 clientes más y 240 pedidos de los últimos 6 meses,
-- hechos con los mismos SP que usa el API (carrito → checkout → pago → estados → devoluciones), así cada
-- pedido trae su kardex, su historial, su pago y su bitácora reales. Después se mueven las fechas del pedido,
-- su pago, su checkout, su historial y sus devoluciones al día que le toca; el kardex y la bitácora
-- conservan la fecha en que se cargó la semilla (son inmutables). También deja carritos abandonados.
-- Es reproducible: los "azares" salen de un generador con semilla fija.
-- Contraseña de los clientes nuevos (cliente3..cliente40@shopcart.gt): Cliente1234, igual que cliente1.
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF EXISTS (SELECT 1 FROM dbo.Usuarios WHERE Correo = N'cliente40@shopcart.gt')
BEGIN
    PRINT 'Ya están los pedidos de demostración; no se cargan otra vez.';
    RETURN;
END

DECLARE @IDOperador INT = (SELECT IDUsuario FROM dbo.Usuarios WHERE Correo = N'operador@shopcart.gt');
DECLARE @Hash VARCHAR(255) = (SELECT HashContrasena FROM dbo.Usuarios WHERE Correo = N'cliente1@shopcart.gt');
IF @IDOperador IS NULL OR @Hash IS NULL
    THROW 50000, 'Faltan los usuarios semilla (900_Seed_Usuarios.sql)', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.Variantes)
    THROW 50000, 'Falta el catálogo semilla (910_Seed_Catalogo.sql)', 1;

BEGIN TRANSACTION;

-- Generador congruencial (Park-Miller): mismo resultado en cada máquina.
DECLARE @R BIGINT = 20261102;

-- ---------- Clientes y direcciones ----------
DECLARE @Nombres TABLE (N INT IDENTITY(1,1), Nombre NVARCHAR(50));
INSERT INTO @Nombres (Nombre) VALUES (N'Ana'), (N'Luis'), (N'Sofía'), (N'José'), (N'Lucía'), (N'Diego'), (N'Valeria'),
    (N'Andrés'), (N'Camila'), (N'Pablo'), (N'Gabriela'), (N'Javier'), (N'Daniela'), (N'Fernando'), (N'Isabel'),
    (N'Ricardo'), (N'Paola'), (N'Héctor'), (N'Mónica');
DECLARE @Apellidos TABLE (N INT IDENTITY(1,1), Apellido NVARCHAR(50));
INSERT INTO @Apellidos (Apellido) VALUES (N'Pérez'), (N'Morales'), (N'Hernández'), (N'Castillo'), (N'Ramírez'),
    (N'Méndez'), (N'Rodas'), (N'Cifuentes'), (N'Barrios'), (N'Orellana'), (N'Juárez'), (N'Estrada'), (N'Monterroso');
DECLARE @Lugares TABLE (N INT IDENTITY(1,1), Municipio NVARCHAR(80), Departamento NVARCHAR(50), ConZona BIT);
INSERT INTO @Lugares (Municipio, Departamento, ConZona) VALUES (N'Guatemala', N'Guatemala', 1), (N'Guatemala', N'Guatemala', 1),
    (N'Mixco', N'Guatemala', 1), (N'Villa Nueva', N'Guatemala', 1), (N'Quetzaltenango', N'Quetzaltenango', 1),
    (N'Antigua Guatemala', N'Sacatepéquez', 0), (N'Escuintla', N'Escuintla', 1), (N'Cobán', N'Alta Verapaz', 1);

DECLARE @IDRolCliente INT = (SELECT IDRol FROM dbo.Roles WHERE Codigo = 'CLIENTE');
DECLARE @k INT = 3, @IDUsuario INT, @Lugar INT;
WHILE @k <= 40
BEGIN
    INSERT INTO dbo.Usuarios (IDRol, Correo, HashContrasena, Nombres, Apellidos)
    SELECT @IDRolCliente, CONCAT(N'cliente', @k, N'@shopcart.gt'), @Hash,
           (SELECT Nombre FROM @Nombres WHERE N = 1 + @k % 19),
           CONCAT((SELECT Apellido FROM @Apellidos WHERE N = 1 + @k % 13), N' ', (SELECT Apellido FROM @Apellidos WHERE N = 1 + (@k * 7) % 13));
    SET @k += 1;
END

-- Una dirección por cliente que no tenga, con el SP del API.
DECLARE @Clientes TABLE (N INT IDENTITY(1,1), IDUsuario INT, IDDireccion INT NULL, UsoBienvenida BIT DEFAULT 0);
INSERT INTO @Clientes (IDUsuario)
SELECT u.IDUsuario FROM dbo.Usuarios AS u JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
WHERE r.Codigo = 'CLIENTE' AND u.Correo LIKE N'cliente%@shopcart.gt' ORDER BY u.IDUsuario;

DECLARE @n INT = 1, @Total INT = (SELECT COUNT(*) FROM @Clientes), @Nombre NVARCHAR(150), @Linea1 NVARCHAR(200),
        @Zona TINYINT, @Municipio NVARCHAR(80), @Departamento NVARCHAR(50), @Telefono VARCHAR(20);
WHILE @n <= @Total
BEGIN
    SELECT @IDUsuario = c.IDUsuario, @Nombre = CONCAT(u.Nombres, N' ', u.Apellidos)
    FROM @Clientes AS c JOIN dbo.Usuarios AS u ON u.IDUsuario = c.IDUsuario WHERE c.N = @n;
    IF NOT EXISTS (SELECT 1 FROM dbo.Direcciones WHERE IDUsuario = @IDUsuario AND Activa = 1)
    BEGIN
        SET @R = (@R * 48271) % 2147483647;
        SET @Lugar = 1 + @R % 8;
        SELECT @Municipio = Municipio, @Departamento = Departamento,
               @Zona = CASE WHEN ConZona = 1 THEN 1 + @R % 18 END
        FROM @Lugares WHERE N = @Lugar;
        SET @Linea1 = CONCAT(1 + @R % 20, N'a. avenida ', 1 + @R % 40, N'-', 10 + @R % 89);
        SET @Telefono = CONCAT(CASE @R % 3 WHEN 0 THEN '5' WHEN 1 THEN '4' ELSE '3' END, RIGHT(CONCAT('0000000', @R % 10000000), 7));
        EXEC dbo.SP_Clientes_CrearDireccion @IDUsuario = @IDUsuario, @NombreRecibe = @Nombre, @Linea1 = @Linea1,
            @Zona = @Zona, @Municipio = @Municipio, @Departamento = @Departamento, @Telefono = @Telefono;
    END
    UPDATE @Clientes SET IDDireccion = (SELECT MIN(IDDireccion) FROM dbo.Direcciones WHERE IDUsuario = @IDUsuario AND Activa = 1)
    WHERE N = @n;
    SET @n += 1;
END

-- ---------- Pedidos ----------
DECLARE @i INT = 1, @Pedidos INT = 240, @Dias INT, @Cuando DATETIME2(3), @Lineas INT, @l INT, @IDVariante INT,
        @Cantidad INT, @IDCheckout INT, @TotalCheckout DECIMAL(18,2), @IDPedido INT, @IDCarrito INT, @Clave UNIQUEIDENTIFIER,
        @Suerte INT, @Pasos INT, @Intervalo INT, @IDDireccion INT, @Cliente INT, @IDDetalle INT, @JsonDevolucion NVARCHAR(MAX);
DECLARE @HoyLocal DATE = CAST(DATEADD(HOUR, -6, SYSUTCDATETIME()) AS DATE);

WHILE @i <= @Pedidos
BEGIN
    -- Del más antiguo (hace 180 días) al más reciente (ayer), así los números SC- siguen el orden de las fechas.
    SET @Dias = 180 - (@i - 1) * 179 / (@Pedidos - 1);
    SET @R = (@R * 48271) % 2147483647;
    -- Entre las 08:00 y las 22:00 de Guatemala (14:00 a 04:00 UTC).
    SET @Cuando = DATEADD(MINUTE, 14 * 60 + @R % (14 * 60), CAST(DATEADD(DAY, -@Dias, @HoyLocal) AS DATETIME2(3)));

    SET @R = (@R * 48271) % 2147483647;
    SET @Cliente = 1 + @R % @Total;
    SELECT @IDUsuario = IDUsuario, @IDDireccion = IDDireccion FROM @Clientes WHERE N = @Cliente;

    SET @R = (@R * 48271) % 2147483647;
    SET @Lineas = 1 + @R % 3;
    SET @l = 1;
    WHILE @l <= @Lineas
    BEGIN
        SET @R = (@R * 48271) % 2147483647;
        SET @Cantidad = 1 + @R % 2;
        -- Una variante a la venta con existencia de sobra; las agotadas del catálogo se quedan agotadas.
        SELECT TOP (1) @IDVariante = v.IDVariante
        FROM dbo.Variantes AS v
        JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
        JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
        WHERE v.Activa = 1 AND p.Activo = 1 AND c.Activa = 1 AND v.ExistenciaFisica - v.ExistenciaReservada >= 3
          AND NOT EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS cd JOIN dbo.Carritos AS ca ON ca.IDCarrito = cd.IDCarrito
                          WHERE ca.IDUsuario = @IDUsuario AND ca.Estado = 'Activo' AND cd.IDVariante = v.IDVariante)
        ORDER BY ABS(CHECKSUM(v.IDVariante * 7919 + @R)), v.IDVariante;
        EXEC dbo.SP_Carrito_AgregarItem @IDUsuario = @IDUsuario, @IDVariante = @IDVariante, @Cantidad = @Cantidad;
        SET @l += 1;
    END

    -- Un tercio de los clientes nuevos usa el cupón de bienvenida en su primera compra.
    IF @Cliente > 2 AND @R % 3 = 0 AND (SELECT UsoBienvenida FROM @Clientes WHERE N = @Cliente) = 0
    BEGIN
        EXEC dbo.SP_Carrito_AplicarCupon @IDUsuario = @IDUsuario, @Codigo = 'BIENVENIDA10';
        UPDATE @Clientes SET UsoBienvenida = 1 WHERE N = @Cliente;
    END
    UPDATE @Clientes SET UsoBienvenida = 1 WHERE N = @Cliente AND @Cliente > 2;

    EXEC dbo.SP_Checkout_Iniciar @IDUsuario = @IDUsuario, @IDDireccion = @IDDireccion;
    SELECT @IDCheckout = IDCheckout, @TotalCheckout = Total, @IDCarrito = IDCarrito
    FROM dbo.Checkouts WHERE IDUsuario = @IDUsuario AND Estado = 'Activo';
    SET @Clave = NEWID();
    EXEC dbo.SP_Pedidos_CrearPedido @IDUsuario = @IDUsuario, @IDCheckout = @IDCheckout, @Clave = @Clave,
        @TotalEsperado = @TotalCheckout, @UltimosDigitos = '4242';
    SET @IDPedido = (SELECT IDPedido FROM dbo.Pedidos WHERE IDCheckout = @IDCheckout);

    -- Hasta dónde llegó: 8 % se cancelaron. Los de la última semana siguen en camino (Pagado, EnPreparacion
    -- o Despachado, para que el operador tenga trabajo en la demo); los anteriores se entregaron y 8 % tuvo
    -- una devolución.
    SET @R = (@R * 48271) % 2147483647;
    SET @Suerte = @R % 100;
    IF @Suerte < 8
        EXEC dbo.SP_Pedidos_CambiarEstado @IDUsuarioAccion = @IDOperador, @IDPedido = @IDPedido, @Estado = 'Cancelado',
            @Comentario = N'El cliente pidió cancelar';
    ELSE IF NOT (@Dias <= 7 AND @Suerte < 40)
    BEGIN
        EXEC dbo.SP_Pedidos_CambiarEstado @IDUsuarioAccion = @IDOperador, @IDPedido = @IDPedido, @Estado = 'EnPreparacion';
        IF @Dias > 7 OR @Suerte >= 70
            EXEC dbo.SP_Pedidos_CambiarEstado @IDUsuarioAccion = @IDOperador, @IDPedido = @IDPedido, @Estado = 'Despachado';
        IF @Dias > 7
            EXEC dbo.SP_Pedidos_CambiarEstado @IDUsuarioAccion = @IDOperador, @IDPedido = @IDPedido, @Estado = 'Entregado';
        IF @Dias > 7 AND @Suerte < 16
        BEGIN
            SELECT TOP (1) @IDDetalle = IDPedidoDetalle FROM dbo.PedidoDetalle WHERE IDPedido = @IDPedido ORDER BY IDPedidoDetalle;
            SET @JsonDevolucion = CONCAT(N'[{"IDPedidoDetalle":', @IDDetalle, N',"Cantidad":1}]');
            EXEC dbo.SP_Pedidos_RegistrarDevolucion @IDUsuarioAccion = @IDOperador, @IDPedido = @IDPedido,
                @Motivo = N'Talla o modelo distinto al esperado', @Lineas = @JsonDevolucion;
        END
    END;

    -- Fechas reales del pedido: pago al minuto; cada cambio de estado, hasta un día y medio después del
    -- anterior, sin pasar de ahora.
    SELECT @Pasos = COUNT(*) FROM dbo.PedidoHistorialEstados WHERE IDPedido = @IDPedido;
    SET @Intervalo = IIF(@Pasos <= 2, 0, DATEDIFF(MINUTE, @Cuando, SYSUTCDATETIME()) / @Pasos);
    IF @Intervalo > 36 * 60 SET @Intervalo = 36 * 60;
    WITH h AS (
        SELECT Fecha, ROW_NUMBER() OVER (ORDER BY IDPedidoHistorialEstado) AS Paso
        FROM dbo.PedidoHistorialEstados WHERE IDPedido = @IDPedido
    )
    UPDATE h SET Fecha = CASE WHEN Paso = 1 THEN @Cuando
                              WHEN Paso = 2 THEN DATEADD(MINUTE, 1, @Cuando)
                              ELSE DATEADD(MINUTE, (Paso - 2) * @Intervalo, @Cuando) END;
    UPDATE dbo.Pedidos
    SET CreadoEn = @Cuando,
        ActualizadoEn = (SELECT MAX(Fecha) FROM dbo.PedidoHistorialEstados WHERE IDPedido = @IDPedido)
    WHERE IDPedido = @IDPedido;
    UPDATE dbo.Pagos SET CreadoEn = DATEADD(MINUTE, 1, @Cuando) WHERE IDPedido = @IDPedido;
    UPDATE dbo.Devoluciones
    SET CreadoEn = (SELECT MAX(Fecha) FROM dbo.PedidoHistorialEstados WHERE IDPedido = @IDPedido)
    WHERE IDPedido = @IDPedido;
    UPDATE dbo.Checkouts
    SET CreadoEn = DATEADD(MINUTE, -3, @Cuando), ActualizadoEn = DATEADD(MINUTE, 1, @Cuando),
        ExpiraEn = DATEADD(MINUTE, 12, @Cuando)
    WHERE IDCheckout = @IDCheckout;
    UPDATE dbo.Carritos
    SET CreadoEn = DATEADD(MINUTE, -25, @Cuando), UltimaActividadEn = DATEADD(MINUTE, -4, @Cuando)
    WHERE IDCarrito = @IDCarrito;

    SET @i += 1;
END

-- ---------- Carritos abandonados: 10 de clientes y 4 de invitados ----------
SET @k = 1;
WHILE @k <= 14
BEGIN
    SET @R = (@R * 48271) % 2147483647;
    SELECT TOP (1) @IDVariante = v.IDVariante
    FROM dbo.Variantes AS v
    JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto
    JOIN dbo.Categorias AS c ON c.IDCategoria = p.IDCategoria
    WHERE v.Activa = 1 AND p.Activo = 1 AND c.Activa = 1 AND v.ExistenciaFisica - v.ExistenciaReservada >= 3
    ORDER BY ABS(CHECKSUM(v.IDVariante * 104729 + @R)), v.IDVariante;

    IF @k <= 10
    BEGIN
        SET @IDUsuario = (SELECT IDUsuario FROM @Clientes WHERE N = @Total - @k + 1);
        EXEC dbo.SP_Carrito_AgregarItem @IDUsuario = @IDUsuario, @IDVariante = @IDVariante, @Cantidad = 1;
        SET @IDCarrito = (SELECT IDCarrito FROM dbo.Carritos WHERE IDUsuario = @IDUsuario AND Estado = 'Activo');
    END
    ELSE
    BEGIN
        EXEC dbo.SP_Carrito_AgregarItem @IDUsuario = NULL, @TokenInvitado = NULL, @IDVariante = @IDVariante, @Cantidad = 2;
        SET @IDCarrito = (SELECT MAX(IDCarrito) FROM dbo.Carritos WHERE IDUsuario IS NULL);
    END

    -- Entre 1 y 12 días sin actividad.
    UPDATE dbo.Carritos
    SET UltimaActividadEn = DATEADD(HOUR, -(26 + @k * 19), SYSUTCDATETIME()),
        CreadoEn = DATEADD(HOUR, -(27 + @k * 19), SYSUTCDATETIME())
    WHERE IDCarrito = @IDCarrito;
    UPDATE dbo.CarritoDetalle
    SET AgregadoEn = DATEADD(HOUR, -(26 + @k * 19), SYSUTCDATETIME()), ActualizadoEn = DATEADD(HOUR, -(26 + @k * 19), SYSUTCDATETIME())
    WHERE IDCarrito = @IDCarrito;
    SET @k += 1;
END

COMMIT TRANSACTION;
PRINT CONCAT('Pedidos de demostración cargados: ', @Pedidos, ' pedidos y 14 carritos abandonados.');
GO
