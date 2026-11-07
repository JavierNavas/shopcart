-- RF-08: reportes del administrador. Un pedido cuenta como venta desde Pagado en adelante, sin cancelados,
-- y lo devuelto se resta en la fecha del pedido (ADR-03). Las fechas del periodo son días de Guatemala
-- (UTC-6 fijo, ADR-13), ambos incluidos; el filtro va sobre CreadoEn en UTC para usar IX_Pedidos_CreadoEn.
SET NOCOUNT ON;
GO

CREATE OR ALTER VIEW dbo.VW_Reportes_PedidosCompletados
AS
SELECT pe.IDPedido, pe.IDUsuario, pe.CreadoEn,
       CAST(DATEADD(HOUR, -6, pe.CreadoEn) AS DATE) AS FechaLocal,
       pe.Total,
       ISNULL(dv.Reintegrado, 0) AS Reintegrado,
       pe.Total - ISNULL(dv.Reintegrado, 0) AS VentaNeta
FROM dbo.Pedidos AS pe
JOIN dbo.EstadosPedido AS ep ON ep.IDEstadoPedido = pe.IDEstadoPedido
OUTER APPLY (SELECT SUM(d.MontoReintegro) AS Reintegrado FROM dbo.Devoluciones AS d WHERE d.IDPedido = pe.IDPedido) AS dv
WHERE ep.Codigo NOT IN ('PendientePago', 'Cancelado');
GO

-- Líneas de los pedidos completados con lo que quedó vendido (sin el envío, que no es de ningún producto).
CREATE OR ALTER VIEW dbo.VW_Reportes_LineasVendidas
AS
SELECT pc.IDPedido, pc.CreadoEn, pc.FechaLocal, pd.IDPedidoDetalle, pd.IDCategoria, pd.IDVariante, v.IDProducto,
       pd.Cantidad - pd.CantidadDevuelta AS Unidades,
       pd.TotalLinea - ISNULL(dd.Reintegrado, 0) AS VentaNeta
FROM dbo.VW_Reportes_PedidosCompletados AS pc
JOIN dbo.PedidoDetalle AS pd ON pd.IDPedido = pc.IDPedido
JOIN dbo.Variantes AS v ON v.IDVariante = pd.IDVariante
OUTER APPLY (
    SELECT SUM(x.MontoReintegro) AS Reintegrado FROM dbo.DevolucionDetalle AS x WHERE x.IDPedidoDetalle = pd.IDPedidoDetalle
) AS dd;
GO

-- Primer día del periodo al que pertenece una fecha. La semana empieza el lunes (1900-01-01 fue lunes);
-- el doble módulo corrige el residuo negativo de las fechas anteriores a 1900.
CREATE OR ALTER FUNCTION dbo.FU_Reportes_InicioPeriodo (@Fecha DATE, @Agrupacion VARCHAR(10))
RETURNS TABLE
AS
RETURN
SELECT CASE @Agrupacion
           WHEN 'SEMANA' THEN DATEADD(DAY, -((DATEDIFF(DAY, CAST('19000101' AS DATE), @Fecha) % 7 + 7) % 7), @Fecha)
           WHEN 'MES' THEN DATEFROMPARTS(YEAR(@Fecha), MONTH(@Fecha), 1)
           ELSE @Fecha
       END AS Periodo;
GO

-- Interno: solo un administrador activo; el periodo por defecto son los últimos 30 días y se traduce a UTC.
-- Con @Opcional = 1 un periodo vacío se deja sin límite (carritos abandonados).
CREATE OR ALTER PROCEDURE dbo.SP_Reportes_ValidarPeriodo
    @IDUsuarioAccion INT,
    @Desde           DATE OUTPUT,
    @Hasta           DATE OUTPUT,
    @Inicio          DATETIME2(3) OUTPUT,
    @Fin             DATETIME2(3) OUTPUT,
    @Opcional        BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador consulta los reportes', 1;

    IF @Opcional = 1 AND @Desde IS NULL AND @Hasta IS NULL
    BEGIN
        SELECT @Inicio = NULL, @Fin = NULL;
        RETURN;
    END

    SET @Hasta = ISNULL(@Hasta, CAST(DATEADD(HOUR, -6, SYSUTCDATETIME()) AS DATE));
    SET @Desde = ISNULL(@Desde, DATEADD(DAY, -29, @Hasta));
    IF @Desde > @Hasta
        THROW 50001, 'VALIDACION|La fecha inicial no puede ser posterior a la final', 1;
    IF DATEDIFF(DAY, @Desde, @Hasta) > 3660
        THROW 50001, 'VALIDACION|El periodo no puede pasar de 10 años', 1;
    IF @Hasta = '99991231'
        THROW 50001, 'VALIDACION|Fecha final no válida', 1;

    SET @Inicio = DATEADD(HOUR, 6, CAST(@Desde AS DATETIME2(3)));
    SET @Fin = DATEADD(HOUR, 6, CAST(DATEADD(DAY, 1, @Hasta) AS DATETIME2(3)));
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Reportes_Ventas
    @IDUsuarioAccion INT,
    @Agrupacion      VARCHAR(10) = 'DIA',
    @Desde           DATE = NULL,
    @Hasta           DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Inicio DATETIME2(3), @Fin DATETIME2(3);

    EXEC dbo.SP_Reportes_ValidarPeriodo @IDUsuarioAccion, @Desde OUTPUT, @Hasta OUTPUT, @Inicio OUTPUT, @Fin OUTPUT;
    SET @Agrupacion = UPPER(ISNULL(@Agrupacion, 'DIA'));
    IF @Agrupacion NOT IN ('DIA', 'SEMANA', 'MES')
        THROW 50001, 'VALIDACION|La agrupación debe ser DIA, SEMANA o MES', 1;

    DECLARE @Primero DATE = (SELECT Periodo FROM dbo.FU_Reportes_InicioPeriodo(@Desde, @Agrupacion));
    DECLARE @Ultimo DATE = (SELECT Periodo FROM dbo.FU_Reportes_InicioPeriodo(@Hasta, @Agrupacion));
    DECLARE @Pasos INT = CASE @Agrupacion
                             WHEN 'MES' THEN DATEDIFF(MONTH, @Primero, @Ultimo)
                             WHEN 'SEMANA' THEN DATEDIFF(DAY, @Primero, @Ultimo) / 7
                             ELSE DATEDIFF(DAY, @Primero, @Ultimo)
                         END;

    -- Todos los periodos aparecen, aunque no tengan ventas, para que la gráfica no salte días.
    WITH Periodos AS (
        SELECT CASE @Agrupacion
                   WHEN 'MES' THEN DATEADD(MONTH, s.value, @Primero)
                   WHEN 'SEMANA' THEN DATEADD(DAY, 7 * s.value, @Primero)
                   ELSE DATEADD(DAY, s.value, @Primero)
               END AS Periodo
        FROM GENERATE_SERIES(0, @Pasos) AS s
    ),
    Ventas AS (
        SELECT ip.Periodo, COUNT(*) AS Pedidos, SUM(pc.Total) AS Brutas, SUM(pc.Reintegrado) AS Devoluciones,
               SUM(pc.VentaNeta) AS Netas
        FROM dbo.VW_Reportes_PedidosCompletados AS pc
        CROSS APPLY dbo.FU_Reportes_InicioPeriodo(pc.FechaLocal, @Agrupacion) AS ip
        WHERE pc.CreadoEn >= @Inicio AND pc.CreadoEn < @Fin
        GROUP BY ip.Periodo
    )
    SELECT p.Periodo,
           ISNULL(v.Pedidos, 0) AS Pedidos,
           CAST(ISNULL(v.Brutas, 0) AS DECIMAL(18,2)) AS VentasBrutas,
           CAST(ISNULL(v.Devoluciones, 0) AS DECIMAL(18,2)) AS Devoluciones,
           CAST(ISNULL(v.Netas, 0) AS DECIMAL(18,2)) AS VentasNetas,
           CAST(ISNULL(ROUND(v.Netas / NULLIF(v.Pedidos, 0), 2), 0) AS DECIMAL(18,2)) AS TicketPromedio
    FROM Periodos AS p
    LEFT JOIN Ventas AS v ON v.Periodo = p.Periodo
    ORDER BY p.Periodo
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Reportes_Resumen
    @IDUsuarioAccion INT,
    @Desde           DATE = NULL,
    @Hasta           DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Inicio DATETIME2(3), @Fin DATETIME2(3);

    EXEC dbo.SP_Reportes_ValidarPeriodo @IDUsuarioAccion, @Desde OUTPUT, @Hasta OUTPUT, @Inicio OUTPUT, @Fin OUTPUT;

    DECLARE @Horas INT = (SELECT TRY_CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'HorasCarritoAbandonado');
    DECLARE @Limite DATETIME2(3) = DATEADD(HOUR, -ISNULL(@Horas, 24), SYSUTCDATETIME());

    SELECT @Desde AS Desde, @Hasta AS Hasta,
           v.Pedidos,
           CAST(v.Brutas AS DECIMAL(18,2)) AS VentasBrutas,
           CAST(v.Devoluciones AS DECIMAL(18,2)) AS Devoluciones,
           CAST(v.Netas AS DECIMAL(18,2)) AS VentasNetas,
           CAST(ISNULL(ROUND(v.Netas / NULLIF(v.Pedidos, 0), 2), 0) AS DECIMAL(18,2)) AS TicketPromedio,
           u.Unidades AS UnidadesVendidas,
           c.Cancelados AS PedidosCancelados,
           a.Abandonados AS CarritosAbandonados
    FROM (
        SELECT COUNT(*) AS Pedidos, ISNULL(SUM(Total), 0) AS Brutas, ISNULL(SUM(Reintegrado), 0) AS Devoluciones,
               ISNULL(SUM(VentaNeta), 0) AS Netas
        FROM dbo.VW_Reportes_PedidosCompletados
        WHERE CreadoEn >= @Inicio AND CreadoEn < @Fin
    ) AS v
    CROSS JOIN (
        SELECT ISNULL(SUM(Unidades), 0) AS Unidades
        FROM dbo.VW_Reportes_LineasVendidas
        WHERE CreadoEn >= @Inicio AND CreadoEn < @Fin
    ) AS u
    CROSS JOIN (
        SELECT COUNT(*) AS Cancelados
        FROM dbo.Pedidos AS pe
        JOIN dbo.EstadosPedido AS ep ON ep.IDEstadoPedido = pe.IDEstadoPedido
        WHERE ep.Codigo = 'Cancelado' AND pe.CreadoEn >= @Inicio AND pe.CreadoEn < @Fin
    ) AS c
    CROSS JOIN (
        SELECT COUNT(*) AS Abandonados
        FROM dbo.Carritos AS car
        WHERE car.Estado = 'Activo' AND car.UltimaActividadEn >= @Inicio AND car.UltimaActividadEn < @Fin
          AND car.UltimaActividadEn < @Limite
          AND EXISTS (SELECT 1 FROM dbo.CarritoDetalle AS cd WHERE cd.IDCarrito = car.IDCarrito)
    ) AS a
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Reportes_VentasPorCategoria
    @IDUsuarioAccion INT,
    @Desde           DATE = NULL,
    @Hasta           DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Inicio DATETIME2(3), @Fin DATETIME2(3);

    EXEC dbo.SP_Reportes_ValidarPeriodo @IDUsuarioAccion, @Desde OUTPUT, @Hasta OUTPUT, @Inicio OUTPUT, @Fin OUTPUT;

    WITH PorCategoria AS (
        SELECT lv.IDCategoria, COUNT(DISTINCT lv.IDPedido) AS Pedidos, SUM(lv.Unidades) AS Unidades,
               SUM(lv.VentaNeta) AS Ventas
        FROM dbo.VW_Reportes_LineasVendidas AS lv
        WHERE lv.CreadoEn >= @Inicio AND lv.CreadoEn < @Fin
        GROUP BY lv.IDCategoria
        HAVING SUM(lv.Unidades) > 0
    )
    SELECT pc.IDCategoria, ca.Nombre AS Categoria, pc.Pedidos, pc.Unidades,
           CAST(pc.Ventas AS DECIMAL(18,2)) AS Ventas,
           CAST(ISNULL(ROUND(100 * pc.Ventas / NULLIF(SUM(pc.Ventas) OVER (), 0), 2), 0) AS DECIMAL(5,2)) AS Porcentaje
    FROM PorCategoria AS pc
    JOIN dbo.Categorias AS ca ON ca.IDCategoria = pc.IDCategoria
    ORDER BY pc.Ventas DESC, pc.IDCategoria
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Reportes_TopProductos
    @IDUsuarioAccion INT,
    @Desde           DATE = NULL,
    @Hasta           DATE = NULL,
    @Limite          INT = 10
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Inicio DATETIME2(3), @Fin DATETIME2(3);

    EXEC dbo.SP_Reportes_ValidarPeriodo @IDUsuarioAccion, @Desde OUTPUT, @Hasta OUTPUT, @Inicio OUTPUT, @Fin OUTPUT;
    SET @Limite = ISNULL(@Limite, 10);
    IF @Limite NOT BETWEEN 1 AND 50
        THROW 50001, 'VALIDACION|El límite debe estar entre 1 y 50', 1;

    SELECT TOP (@Limite) pr.IDProducto, pr.Nombre AS Producto, ca.Nombre AS Categoria,
           t.Pedidos, t.Unidades, CAST(t.Ventas AS DECIMAL(18,2)) AS Ventas
    FROM (
        SELECT lv.IDProducto, COUNT(DISTINCT lv.IDPedido) AS Pedidos, SUM(lv.Unidades) AS Unidades, SUM(lv.VentaNeta) AS Ventas
        FROM dbo.VW_Reportes_LineasVendidas AS lv
        WHERE lv.CreadoEn >= @Inicio AND lv.CreadoEn < @Fin
        GROUP BY lv.IDProducto
        HAVING SUM(lv.Unidades) > 0
    ) AS t
    JOIN dbo.Productos AS pr ON pr.IDProducto = t.IDProducto
    JOIN dbo.Categorias AS ca ON ca.IDCategoria = pr.IDCategoria
    ORDER BY t.Unidades DESC, t.Ventas DESC, pr.IDProducto
    OPTION (RECOMPILE);
END
GO

-- Carritos activos con productos y sin actividad desde hace @Horas (por defecto el parámetro del sistema),
-- de clientes e invitados. El periodo, opcional, filtra por el día de la última actividad.
CREATE OR ALTER PROCEDURE dbo.SP_Reportes_CarritosAbandonados
    @IDUsuarioAccion INT,
    @Horas           INT = NULL,
    @Desde           DATE = NULL,
    @Hasta           DATE = NULL,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20,
    @OrdenarPor      VARCHAR(20) = 'UltimaActividadEn',
    @Direccion       VARCHAR(4)  = 'DESC'
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Inicio DATETIME2(3), @Fin DATETIME2(3);

    EXEC dbo.SP_Reportes_ValidarPeriodo @IDUsuarioAccion, @Desde OUTPUT, @Hasta OUTPUT, @Inicio OUTPUT, @Fin OUTPUT, 1;
    SET @Horas = ISNULL(@Horas, (SELECT TRY_CAST(Valor AS INT) FROM dbo.Parametros WHERE Clave = 'HorasCarritoAbandonado'));
    IF ISNULL(@Horas, 0) NOT BETWEEN 1 AND 8760
        THROW 50001, 'VALIDACION|Las horas sin actividad deben estar entre 1 y 8760', 1;
    IF ISNULL(@Pagina, 0) < 1 OR ISNULL(@TamanoPagina, 0) NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Paginación no válida', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('UltimaActividadEn', 'Subtotal', 'CantidadArticulos') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;

    DECLARE @Limite DATETIME2(3) = DATEADD(HOUR, -@Horas, SYSUTCDATETIME());

    SELECT car.IDCarrito, car.IDUsuario AS IDCliente,
           CASE WHEN u.IDUsuario IS NULL THEN NULL ELSE CONCAT(u.Nombres, N' ', u.Apellidos) END AS NombreCliente,
           u.Correo AS CorreoCliente,
           car.UltimaActividadEn,
           DATEDIFF(HOUR, car.UltimaActividadEn, SYSUTCDATETIME()) AS HorasSinActividad,
           SUM(cd.Cantidad) AS CantidadArticulos,
           CAST(SUM(cd.Cantidad * v.Precio) AS DECIMAL(18,2)) AS Subtotal,
           COUNT(*) OVER () AS TotalFilas
    FROM dbo.Carritos AS car
    JOIN dbo.CarritoDetalle AS cd ON cd.IDCarrito = car.IDCarrito
    JOIN dbo.Variantes AS v ON v.IDVariante = cd.IDVariante
    LEFT JOIN dbo.Usuarios AS u ON u.IDUsuario = car.IDUsuario
    WHERE car.Estado = 'Activo' AND car.UltimaActividadEn < @Limite
      AND (@Inicio IS NULL OR car.UltimaActividadEn >= @Inicio)
      AND (@Fin IS NULL OR car.UltimaActividadEn < @Fin)
    GROUP BY car.IDCarrito, car.IDUsuario, u.IDUsuario, u.Nombres, u.Apellidos, u.Correo, car.UltimaActividadEn
    ORDER BY
        CASE WHEN @OrdenarPor = 'UltimaActividadEn' AND @Direccion = 'ASC'  THEN car.UltimaActividadEn END ASC,
        CASE WHEN @OrdenarPor = 'UltimaActividadEn' AND @Direccion = 'DESC' THEN car.UltimaActividadEn END DESC,
        CASE WHEN @OrdenarPor = 'Subtotal'          AND @Direccion = 'ASC'  THEN SUM(cd.Cantidad * v.Precio) END ASC,
        CASE WHEN @OrdenarPor = 'Subtotal'          AND @Direccion = 'DESC' THEN SUM(cd.Cantidad * v.Precio) END DESC,
        CASE WHEN @OrdenarPor = 'CantidadArticulos' AND @Direccion = 'ASC'  THEN SUM(cd.Cantidad) END ASC,
        CASE WHEN @OrdenarPor = 'CantidadArticulos' AND @Direccion = 'DESC' THEN SUM(cd.Cantidad) END DESC,
        car.IDCarrito DESC
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO
