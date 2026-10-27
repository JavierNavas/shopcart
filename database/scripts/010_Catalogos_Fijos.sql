-- Catálogos fijos con IDs estables. MERGE por código: re-ejecutar no duplica ni pisa IDs.
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRAN;

-- Roles
SET IDENTITY_INSERT dbo.Roles ON;
MERGE dbo.Roles AS t
USING (VALUES
    (1, 'CLIENTE',  N'Cliente'),
    (2, 'OPERADOR', N'Operador'),
    (3, 'ADMIN',    N'Administrador')
) AS s (IDRol, Codigo, Nombre)
ON t.Codigo = s.Codigo
WHEN MATCHED THEN
    UPDATE SET Nombre = s.Nombre
WHEN NOT MATCHED THEN
    INSERT (IDRol, Codigo, Nombre) VALUES (s.IDRol, s.Codigo, s.Nombre);
SET IDENTITY_INSERT dbo.Roles OFF;

-- Estados de pedido
SET IDENTITY_INSERT dbo.EstadosPedido ON;
MERGE dbo.EstadosPedido AS t
USING (VALUES
    (1, 'PendientePago',   N'Pendiente de pago',      1, 0),
    (2, 'Pagado',          N'Pagado',                 2, 0),
    (3, 'EnPreparacion',   N'En preparación',         3, 0),
    (4, 'Despachado',      N'Despachado',             4, 0),
    (5, 'Entregado',       N'Entregado',              5, 0),
    (6, 'Cancelado',       N'Cancelado',              6, 1),
    (7, 'DevueltoParcial', N'Devuelto parcialmente',  7, 0),
    (8, 'Devuelto',        N'Devuelto',               8, 1)
) AS s (IDEstadoPedido, Codigo, Nombre, Orden, EsFinal)
ON t.Codigo = s.Codigo
WHEN MATCHED THEN
    UPDATE SET Nombre = s.Nombre, Orden = s.Orden, EsFinal = s.EsFinal
WHEN NOT MATCHED THEN
    INSERT (IDEstadoPedido, Codigo, Nombre, Orden, EsFinal)
    VALUES (s.IDEstadoPedido, s.Codigo, s.Nombre, s.Orden, s.EsFinal);
SET IDENTITY_INSERT dbo.EstadosPedido OFF;

-- Tipos de movimiento de inventario
SET IDENTITY_INSERT dbo.TiposMovimiento ON;
MERGE dbo.TiposMovimiento AS t
USING (VALUES
    (1, 'ENTRADA',         N'Entrada por compra',        1, 0),
    (2, 'VENTA',           N'Salida por venta',         -1, 0),
    (3, 'AJUSTE_POSITIVO', N'Ajuste positivo',           1, 1),
    (4, 'AJUSTE_NEGATIVO', N'Ajuste negativo',          -1, 1),
    (5, 'DEVOLUCION',      N'Devolución de cliente',     1, 0),
    (6, 'CANCELACION',     N'Reintegro por cancelación', 1, 0)
) AS s (IDTipoMovimiento, Codigo, Nombre, Signo, RequiereMotivo)
ON t.Codigo = s.Codigo
WHEN MATCHED THEN
    UPDATE SET Nombre = s.Nombre, Signo = s.Signo, RequiereMotivo = s.RequiereMotivo
WHEN NOT MATCHED THEN
    INSERT (IDTipoMovimiento, Codigo, Nombre, Signo, RequiereMotivo)
    VALUES (s.IDTipoMovimiento, s.Codigo, s.Nombre, s.Signo, s.RequiereMotivo);
SET IDENTITY_INSERT dbo.TiposMovimiento OFF;

-- Parámetros (si ya existen se conserva el valor: puede haberlo cambiado un administrador)
MERGE dbo.Parametros AS t
USING (VALUES
    ('MinutosReserva',            N'15',     'ENTERO',  N'Minutos que dura la reserva de existencia durante el checkout'),
    ('HorasCarritoAbandonado',    N'24',     'ENTERO',  N'Horas sin actividad para considerar abandonado un carrito'),
    ('PorcentajeIVA',             N'12.00',  'DECIMAL', N'IVA incluido en los precios publicados'),
    ('CostoEnvio',                N'35.00',  'DECIMAL', N'Costo fijo de envío en quetzales'),
    ('MontoEnvioGratis',          N'250.00', 'DECIMAL', N'Subtotal desde el cual el envío es gratis'),
    ('MaxIntentosLogin',          N'4',      'ENTERO',  N'Intentos fallidos de inicio de sesión antes de bloquear la cuenta'),
    ('MinutosBloqueoLogin',       N'60',     'ENTERO',  N'Minutos que dura el bloqueo de la cuenta'),
    ('HorasVigenciaIdempotencia', N'24',     'ENTERO',  N'Horas que se conserva una clave de idempotencia')
) AS s (Clave, Valor, TipoDato, Descripcion)
ON t.Clave = s.Clave
WHEN MATCHED THEN
    UPDATE SET TipoDato = s.TipoDato, Descripcion = s.Descripcion
WHEN NOT MATCHED THEN
    INSERT (Clave, Valor, TipoDato, Descripcion) VALUES (s.Clave, s.Valor, s.TipoDato, s.Descripcion);

-- Transiciones de pedido (ADR-02)
MERGE dbo.TransicionesPedido AS t
USING (
    SELECT o.IDEstadoPedido AS IDEstadoOrigen, d.IDEstadoPedido AS IDEstadoDestino, v.EsAutomatica
    FROM (VALUES
        ('PendientePago',   'Pagado',          1),
        ('PendientePago',   'Cancelado',       1),
        ('Pagado',          'EnPreparacion',   0),
        ('Pagado',          'Cancelado',       0),
        ('EnPreparacion',   'Despachado',      0),
        ('EnPreparacion',   'Cancelado',       0),
        ('Despachado',      'Entregado',       0),
        ('Entregado',       'DevueltoParcial', 0),
        ('Entregado',       'Devuelto',        0),
        ('DevueltoParcial', 'Devuelto',        0)
    ) AS v (Origen, Destino, EsAutomatica)
    JOIN dbo.EstadosPedido AS o ON o.Codigo = v.Origen
    JOIN dbo.EstadosPedido AS d ON d.Codigo = v.Destino
) AS s
ON t.IDEstadoOrigen = s.IDEstadoOrigen AND t.IDEstadoDestino = s.IDEstadoDestino
WHEN MATCHED THEN
    UPDATE SET EsAutomatica = s.EsAutomatica
WHEN NOT MATCHED THEN
    INSERT (IDEstadoOrigen, IDEstadoDestino, EsAutomatica)
    VALUES (s.IDEstadoOrigen, s.IDEstadoDestino, s.EsAutomatica);

-- Roles que pueden ejecutar cada transición
MERGE dbo.TransicionPedidoRoles AS t
USING (
    SELECT tp.IDTransicionPedido, r.IDRol
    FROM (VALUES
        ('PendientePago', 'Cancelado',       'CLIENTE'),
        ('Pagado',        'EnPreparacion',   'OPERADOR'),
        ('Pagado',        'EnPreparacion',   'ADMIN'),
        ('Pagado',        'Cancelado',       'CLIENTE'),
        ('Pagado',        'Cancelado',       'OPERADOR'),
        ('Pagado',        'Cancelado',       'ADMIN'),
        ('EnPreparacion', 'Despachado',      'OPERADOR'),
        ('EnPreparacion', 'Despachado',      'ADMIN'),
        ('EnPreparacion', 'Cancelado',       'OPERADOR'),
        ('EnPreparacion', 'Cancelado',       'ADMIN'),
        ('Despachado',    'Entregado',       'OPERADOR'),
        ('Despachado',    'Entregado',       'ADMIN'),
        ('Entregado',     'DevueltoParcial', 'OPERADOR'),
        ('Entregado',     'DevueltoParcial', 'ADMIN'),
        ('Entregado',     'Devuelto',        'OPERADOR'),
        ('Entregado',     'Devuelto',        'ADMIN'),
        ('DevueltoParcial', 'Devuelto',      'OPERADOR'),
        ('DevueltoParcial', 'Devuelto',      'ADMIN')
    ) AS v (Origen, Destino, Rol)
    JOIN dbo.EstadosPedido AS o ON o.Codigo = v.Origen
    JOIN dbo.EstadosPedido AS d ON d.Codigo = v.Destino
    JOIN dbo.TransicionesPedido AS tp ON tp.IDEstadoOrigen = o.IDEstadoPedido AND tp.IDEstadoDestino = d.IDEstadoPedido
    JOIN dbo.Roles AS r ON r.Codigo = v.Rol
) AS s
ON t.IDTransicionPedido = s.IDTransicionPedido AND t.IDRol = s.IDRol
WHEN NOT MATCHED THEN
    INSERT (IDTransicionPedido, IDRol) VALUES (s.IDTransicionPedido, s.IDRol);

COMMIT;
GO
