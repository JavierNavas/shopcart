-- Estados y transiciones de pedido, checkout (con su detalle congelado = reserva), pedidos,
-- historial de estados, pagos y devoluciones.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.EstadosPedido', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstadosPedido (
        IDEstadoPedido  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EstadosPedido PRIMARY KEY,
        Codigo          VARCHAR(20)       NOT NULL CONSTRAINT UQ_EstadosPedido_Codigo UNIQUE,
        Nombre          NVARCHAR(50)      NOT NULL,
        Orden           TINYINT           NOT NULL,
        EsFinal         BIT               NOT NULL CONSTRAINT DF_EstadosPedido_EsFinal DEFAULT (0)
    );
END
GO

IF OBJECT_ID(N'dbo.TransicionesPedido', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TransicionesPedido (
        IDTransicionPedido  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TransicionesPedido PRIMARY KEY,
        IDEstadoOrigen      INT               NOT NULL CONSTRAINT FK_TransicionesPedido_EstadosPedido_Origen REFERENCES dbo.EstadosPedido (IDEstadoPedido),
        IDEstadoDestino     INT               NOT NULL CONSTRAINT FK_TransicionesPedido_EstadosPedido_Destino REFERENCES dbo.EstadosPedido (IDEstadoPedido),
        -- 1 = la ejecuta el sistema (resultado del pago), sin necesidad de un rol.
        EsAutomatica        BIT               NOT NULL CONSTRAINT DF_TransicionesPedido_EsAutomatica DEFAULT (0),
        CONSTRAINT UQ_TransicionesPedido_Origen_Destino UNIQUE (IDEstadoOrigen, IDEstadoDestino),
        CONSTRAINT CK_TransicionesPedido_Distintos CHECK (IDEstadoOrigen <> IDEstadoDestino)
    );
END
GO

IF OBJECT_ID(N'dbo.TransicionPedidoRoles', N'U') IS NULL
BEGIN
    -- Tabla puente con PK compuesta: qué roles pueden ejecutar cada transición.
    CREATE TABLE dbo.TransicionPedidoRoles (
        IDTransicionPedido  INT NOT NULL CONSTRAINT FK_TransicionPedidoRoles_TransicionesPedido REFERENCES dbo.TransicionesPedido (IDTransicionPedido),
        IDRol               INT NOT NULL CONSTRAINT FK_TransicionPedidoRoles_Roles REFERENCES dbo.Roles (IDRol),
        CONSTRAINT PK_TransicionPedidoRoles PRIMARY KEY (IDTransicionPedido, IDRol)
    );
END
GO

IF OBJECT_ID(N'dbo.Checkouts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Checkouts (
        IDCheckout     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Checkouts PRIMARY KEY,
        IDUsuario      INT               NOT NULL CONSTRAINT FK_Checkouts_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        IDCarrito      INT               NOT NULL CONSTRAINT FK_Checkouts_Carritos REFERENCES dbo.Carritos (IDCarrito),
        IDDireccion    INT               NOT NULL CONSTRAINT FK_Checkouts_Direcciones REFERENCES dbo.Direcciones (IDDireccion),
        IDCupon        INT               NULL CONSTRAINT FK_Checkouts_Cupones REFERENCES dbo.Cupones (IDCupon),
        Subtotal       DECIMAL(18,2)     NOT NULL,
        Descuento      DECIMAL(18,2)     NOT NULL CONSTRAINT DF_Checkouts_Descuento DEFAULT (0),
        CostoEnvio     DECIMAL(18,2)     NOT NULL,
        Total          DECIMAL(18,2)     NOT NULL,
        Estado         VARCHAR(12)       NOT NULL CONSTRAINT DF_Checkouts_Estado DEFAULT ('Activo'),
        ExpiraEn       DATETIME2(3)      NOT NULL,
        CreadoEn       DATETIME2(3)      NOT NULL CONSTRAINT DF_Checkouts_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Checkouts_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Checkouts_Subtotal CHECK (Subtotal >= 0),
        CONSTRAINT CK_Checkouts_Descuento CHECK (Descuento >= 0 AND Descuento <= Subtotal),
        CONSTRAINT CK_Checkouts_CostoEnvio CHECK (CostoEnvio >= 0),
        CONSTRAINT CK_Checkouts_Total CHECK (Total >= 0 AND Total = Subtotal - Descuento + CostoEnvio),
        CONSTRAINT CK_Checkouts_Estado CHECK (Estado IN ('Activo', 'Pagado', 'Vencido', 'Cancelado'))
    );

    CREATE INDEX IX_Checkouts_IDUsuario ON dbo.Checkouts (IDUsuario);
    CREATE INDEX IX_Checkouts_IDCarrito ON dbo.Checkouts (IDCarrito);
    CREATE INDEX IX_Checkouts_IDDireccion ON dbo.Checkouts (IDDireccion);
    CREATE INDEX IX_Checkouts_IDCupon ON dbo.Checkouts (IDCupon) WHERE IDCupon IS NOT NULL;
    -- Job de liberación de reservas vencidas.
    CREATE INDEX IX_Checkouts_Estado_ExpiraEn ON dbo.Checkouts (ExpiraEn) WHERE Estado = 'Activo';
END
GO

IF OBJECT_ID(N'dbo.CheckoutDetalle', N'U') IS NULL
BEGIN
    -- Líneas congeladas del checkout; mientras el checkout está Activo son la reserva de existencia.
    CREATE TABLE dbo.CheckoutDetalle (
        IDCheckoutDetalle  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CheckoutDetalle PRIMARY KEY,
        IDCheckout         INT               NOT NULL CONSTRAINT FK_CheckoutDetalle_Checkouts REFERENCES dbo.Checkouts (IDCheckout),
        IDVariante         INT               NOT NULL CONSTRAINT FK_CheckoutDetalle_Variantes REFERENCES dbo.Variantes (IDVariante),
        Cantidad           INT               NOT NULL,
        PrecioUnitario     DECIMAL(18,2)     NOT NULL,
        DescuentoLinea     DECIMAL(18,2)     NOT NULL CONSTRAINT DF_CheckoutDetalle_DescuentoLinea DEFAULT (0),
        TotalLinea         DECIMAL(18,2)     NOT NULL,
        CONSTRAINT UQ_CheckoutDetalle_Checkout_Variante UNIQUE (IDCheckout, IDVariante),
        CONSTRAINT CK_CheckoutDetalle_Cantidad CHECK (Cantidad > 0),
        CONSTRAINT CK_CheckoutDetalle_PrecioUnitario CHECK (PrecioUnitario > 0),
        CONSTRAINT CK_CheckoutDetalle_DescuentoLinea CHECK (DescuentoLinea >= 0),
        CONSTRAINT CK_CheckoutDetalle_TotalLinea
            CHECK (TotalLinea >= 0 AND TotalLinea = PrecioUnitario * Cantidad - DescuentoLinea)
    );

    CREATE INDEX IX_CheckoutDetalle_IDVariante ON dbo.CheckoutDetalle (IDVariante);
END
GO

IF OBJECT_ID(N'dbo.Pedidos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Pedidos (
        IDPedido             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Pedidos PRIMARY KEY,
        NumeroPedido         AS CAST('SC-' + RIGHT('00000000' + CAST(IDPedido AS VARCHAR(10)), 8) AS VARCHAR(20)) PERSISTED
                             CONSTRAINT UQ_Pedidos_NumeroPedido UNIQUE,
        IDUsuario            INT               NOT NULL CONSTRAINT FK_Pedidos_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        IDCheckout           INT               NOT NULL CONSTRAINT FK_Pedidos_Checkouts REFERENCES dbo.Checkouts (IDCheckout)
                                               CONSTRAINT UQ_Pedidos_IDCheckout UNIQUE,
        IDEstadoPedido       INT               NOT NULL CONSTRAINT FK_Pedidos_EstadosPedido REFERENCES dbo.EstadosPedido (IDEstadoPedido),
        IDDireccion          INT               NOT NULL CONSTRAINT FK_Pedidos_Direcciones REFERENCES dbo.Direcciones (IDDireccion),
        -- Copia congelada de la dirección al momento de la compra.
        EntregaNombre        NVARCHAR(150)     NOT NULL,
        EntregaLinea1        NVARCHAR(200)     NOT NULL,
        EntregaLinea2        NVARCHAR(200)     NULL,
        EntregaZona          TINYINT           NULL,
        EntregaMunicipio     NVARCHAR(80)      NOT NULL,
        EntregaDepartamento  NVARCHAR(50)      NOT NULL,
        EntregaTelefono      VARCHAR(20)       NOT NULL,
        IDCupon              INT               NULL CONSTRAINT FK_Pedidos_Cupones REFERENCES dbo.Cupones (IDCupon),
        CodigoCupon          VARCHAR(30)       NULL,
        Subtotal             DECIMAL(18,2)     NOT NULL,
        Descuento            DECIMAL(18,2)     NOT NULL CONSTRAINT DF_Pedidos_Descuento DEFAULT (0),
        CostoEnvio           DECIMAL(18,2)     NOT NULL,
        Total                DECIMAL(18,2)     NOT NULL,
        -- IVA informativo, ya incluido en el total.
        IVA                  DECIMAL(18,2)     NOT NULL,
        CreadoEn             DATETIME2(3)      NOT NULL CONSTRAINT DF_Pedidos_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn        DATETIME2(3)      NOT NULL CONSTRAINT DF_Pedidos_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Pedidos_Subtotal CHECK (Subtotal >= 0),
        CONSTRAINT CK_Pedidos_Descuento CHECK (Descuento >= 0 AND Descuento <= Subtotal),
        CONSTRAINT CK_Pedidos_CostoEnvio CHECK (CostoEnvio >= 0),
        CONSTRAINT CK_Pedidos_Total CHECK (Total >= 0 AND Total = Subtotal - Descuento + CostoEnvio),
        CONSTRAINT CK_Pedidos_IVA CHECK (IVA >= 0 AND IVA <= Total)
    );

    CREATE INDEX IX_Pedidos_IDUsuario_CreadoEn ON dbo.Pedidos (IDUsuario, CreadoEn DESC);
    CREATE INDEX IX_Pedidos_IDEstadoPedido_CreadoEn ON dbo.Pedidos (IDEstadoPedido, CreadoEn) INCLUDE (Total);
    CREATE INDEX IX_Pedidos_CreadoEn ON dbo.Pedidos (CreadoEn) INCLUDE (IDEstadoPedido, Total);
    CREATE INDEX IX_Pedidos_IDDireccion ON dbo.Pedidos (IDDireccion);
    CREATE INDEX IX_Pedidos_IDCupon ON dbo.Pedidos (IDCupon) WHERE IDCupon IS NOT NULL;
END
GO

-- Segunda barrera de RF-07: ningún cambio de estado fuera de TransicionesPedido, venga de donde venga.
CREATE OR ALTER TRIGGER dbo.TR_Pedidos_ValidarTransicion
ON dbo.Pedidos
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(IDEstadoPedido)
        RETURN;

    IF EXISTS (
        SELECT 1
        FROM inserted AS i
        JOIN deleted AS d ON d.IDPedido = i.IDPedido
        WHERE i.IDEstadoPedido <> d.IDEstadoPedido
          AND NOT EXISTS (
              SELECT 1
              FROM dbo.TransicionesPedido AS t
              WHERE t.IDEstadoOrigen = d.IDEstadoPedido
                AND t.IDEstadoDestino = i.IDEstadoPedido))
    BEGIN
        THROW 50301, 'TRANSICION_INVALIDA|Transición de estado no permitida', 1;
    END
END
GO

IF OBJECT_ID(N'dbo.PedidoDetalle', N'U') IS NULL
BEGIN
    -- Todo congelado al momento de la compra.
    CREATE TABLE dbo.PedidoDetalle (
        IDPedidoDetalle      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PedidoDetalle PRIMARY KEY,
        IDPedido             INT               NOT NULL CONSTRAINT FK_PedidoDetalle_Pedidos REFERENCES dbo.Pedidos (IDPedido),
        IDVariante           INT               NOT NULL CONSTRAINT FK_PedidoDetalle_Variantes REFERENCES dbo.Variantes (IDVariante),
        IDCategoria          INT               NOT NULL CONSTRAINT FK_PedidoDetalle_Categorias REFERENCES dbo.Categorias (IDCategoria),
        SKU                  VARCHAR(50)       NOT NULL,
        NombreProducto       NVARCHAR(150)     NOT NULL,
        DescripcionVariante  NVARCHAR(150)     NOT NULL,
        PrecioUnitario       DECIMAL(18,2)     NOT NULL,
        Cantidad             INT               NOT NULL,
        DescuentoLinea       DECIMAL(18,2)     NOT NULL CONSTRAINT DF_PedidoDetalle_DescuentoLinea DEFAULT (0),
        TotalLinea           DECIMAL(18,2)     NOT NULL,
        -- Redundancia controlada: permite que la BD garantice "no devolver más de lo vendido".
        CantidadDevuelta     INT               NOT NULL CONSTRAINT DF_PedidoDetalle_CantidadDevuelta DEFAULT (0),
        CONSTRAINT UQ_PedidoDetalle_Pedido_Variante UNIQUE (IDPedido, IDVariante),
        CONSTRAINT CK_PedidoDetalle_Cantidad CHECK (Cantidad > 0),
        CONSTRAINT CK_PedidoDetalle_PrecioUnitario CHECK (PrecioUnitario > 0),
        CONSTRAINT CK_PedidoDetalle_DescuentoLinea CHECK (DescuentoLinea >= 0),
        CONSTRAINT CK_PedidoDetalle_TotalLinea
            CHECK (TotalLinea >= 0 AND TotalLinea = PrecioUnitario * Cantidad - DescuentoLinea),
        CONSTRAINT CK_PedidoDetalle_CantidadDevuelta CHECK (CantidadDevuelta BETWEEN 0 AND Cantidad)
    );

    CREATE INDEX IX_PedidoDetalle_IDVariante ON dbo.PedidoDetalle (IDVariante);
    CREATE INDEX IX_PedidoDetalle_IDCategoria ON dbo.PedidoDetalle (IDCategoria);
END
GO

IF OBJECT_ID(N'dbo.PedidoHistorialEstados', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PedidoHistorialEstados (
        IDPedidoHistorialEstado  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PedidoHistorialEstados PRIMARY KEY,
        IDPedido                 INT               NOT NULL CONSTRAINT FK_PedidoHistorialEstados_Pedidos REFERENCES dbo.Pedidos (IDPedido),
        IDEstadoAnterior         INT               NULL CONSTRAINT FK_PedidoHistorialEstados_EstadosPedido_Anterior REFERENCES dbo.EstadosPedido (IDEstadoPedido),
        IDEstadoNuevo            INT               NOT NULL CONSTRAINT FK_PedidoHistorialEstados_EstadosPedido_Nuevo REFERENCES dbo.EstadosPedido (IDEstadoPedido),
        IDUsuario                INT               NULL CONSTRAINT FK_PedidoHistorialEstados_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        Comentario               NVARCHAR(250)     NULL,
        Fecha                    DATETIME2(3)      NOT NULL CONSTRAINT DF_PedidoHistorialEstados_Fecha DEFAULT (SYSUTCDATETIME())
    );

    CREATE INDEX IX_PedidoHistorialEstados_IDPedido_Fecha ON dbo.PedidoHistorialEstados (IDPedido, Fecha);
    CREATE INDEX IX_PedidoHistorialEstados_IDUsuario ON dbo.PedidoHistorialEstados (IDUsuario) WHERE IDUsuario IS NOT NULL;
END
GO

IF OBJECT_ID(N'dbo.Pagos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Pagos (
        IDPago          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Pagos PRIMARY KEY,
        IDPedido        INT               NOT NULL CONSTRAINT FK_Pagos_Pedidos REFERENCES dbo.Pedidos (IDPedido)
                                          CONSTRAINT UQ_Pagos_IDPedido UNIQUE,
        Monto           DECIMAL(18,2)     NOT NULL,
        Metodo          VARCHAR(20)       NOT NULL,
        UltimosDigitos  CHAR(4)           NULL,
        Resultado       VARCHAR(10)       NOT NULL,
        Referencia      VARCHAR(40)       NOT NULL CONSTRAINT UQ_Pagos_Referencia UNIQUE,
        CreadoEn        DATETIME2(3)      NOT NULL CONSTRAINT DF_Pagos_CreadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Pagos_Monto CHECK (Monto > 0),
        CONSTRAINT CK_Pagos_Metodo CHECK (Metodo IN ('TARJETA_SIMULADA')),
        CONSTRAINT CK_Pagos_UltimosDigitos CHECK (UltimosDigitos LIKE '[0-9][0-9][0-9][0-9]'),
        CONSTRAINT CK_Pagos_Resultado CHECK (Resultado IN ('Aprobado', 'Rechazado'))
    );
END
GO

IF OBJECT_ID(N'dbo.Devoluciones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Devoluciones (
        IDDevolucion    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Devoluciones PRIMARY KEY,
        IDPedido        INT               NOT NULL CONSTRAINT FK_Devoluciones_Pedidos REFERENCES dbo.Pedidos (IDPedido),
        IDUsuario       INT               NOT NULL CONSTRAINT FK_Devoluciones_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        Motivo          NVARCHAR(250)     NOT NULL,
        MontoReintegro  DECIMAL(18,2)     NOT NULL,
        CreadoEn        DATETIME2(3)      NOT NULL CONSTRAINT DF_Devoluciones_CreadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Devoluciones_Motivo CHECK (LEN(TRIM(Motivo)) > 0),
        CONSTRAINT CK_Devoluciones_MontoReintegro CHECK (MontoReintegro >= 0)
    );

    CREATE INDEX IX_Devoluciones_IDPedido ON dbo.Devoluciones (IDPedido);
    CREATE INDEX IX_Devoluciones_IDUsuario ON dbo.Devoluciones (IDUsuario);
END
GO

IF OBJECT_ID(N'dbo.DevolucionDetalle', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DevolucionDetalle (
        IDDevolucionDetalle  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DevolucionDetalle PRIMARY KEY,
        IDDevolucion         INT               NOT NULL CONSTRAINT FK_DevolucionDetalle_Devoluciones REFERENCES dbo.Devoluciones (IDDevolucion),
        IDPedidoDetalle      INT               NOT NULL CONSTRAINT FK_DevolucionDetalle_PedidoDetalle REFERENCES dbo.PedidoDetalle (IDPedidoDetalle),
        Cantidad             INT               NOT NULL,
        MontoReintegro       DECIMAL(18,2)     NOT NULL,
        CONSTRAINT UQ_DevolucionDetalle_Devolucion_PedidoDetalle UNIQUE (IDDevolucion, IDPedidoDetalle),
        CONSTRAINT CK_DevolucionDetalle_Cantidad CHECK (Cantidad > 0),
        CONSTRAINT CK_DevolucionDetalle_MontoReintegro CHECK (MontoReintegro >= 0)
    );

    CREATE INDEX IX_DevolucionDetalle_IDPedidoDetalle ON dbo.DevolucionDetalle (IDPedidoDetalle);
END
GO

IF OBJECT_ID(N'dbo.ClavesIdempotencia', N'U') IS NULL
BEGIN
    -- Una clave por (cliente, operación): una petición repetida se reconoce como la misma transacción.
    -- "En proceso" no se guarda: es la transacción todavía abierta que bloquea la fila (research R-01).
    CREATE TABLE dbo.ClavesIdempotencia (
        IDClaveIdempotencia  BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ClavesIdempotencia PRIMARY KEY,
        IDUsuario            INT                  NOT NULL CONSTRAINT FK_ClavesIdempotencia_Usuarios REFERENCES dbo.Usuarios (IDUsuario),
        Operacion            VARCHAR(20)          NOT NULL,
        Clave                UNIQUEIDENTIFIER     NOT NULL,
        -- SHA-256 del contenido de la solicitud; VARBINARY para poder exigir los 32 bytes.
        HashSolicitud        VARBINARY(32)        NOT NULL,
        Estado               VARCHAR(12)          NOT NULL,
        IDCheckout           INT                  NULL CONSTRAINT FK_ClavesIdempotencia_Checkouts REFERENCES dbo.Checkouts (IDCheckout),
        IDPedido             INT                  NULL CONSTRAINT FK_ClavesIdempotencia_Pedidos REFERENCES dbo.Pedidos (IDPedido),
        CodigoError          VARCHAR(60)          NULL,
        CreadaEn             DATETIME2(3)         NOT NULL CONSTRAINT DF_ClavesIdempotencia_CreadaEn DEFAULT (SYSUTCDATETIME()),
        ExpiraEn             DATETIME2(3)         NOT NULL,
        CONSTRAINT UQ_ClavesIdempotencia_Usuario_Operacion_Clave UNIQUE (IDUsuario, Operacion, Clave),
        CONSTRAINT CK_ClavesIdempotencia_Operacion CHECK (Operacion IN ('CHECKOUT_INICIAR', 'PEDIDO_PAGAR')),
        CONSTRAINT CK_ClavesIdempotencia_HashSolicitud CHECK (DATALENGTH(HashSolicitud) = 32),
        CONSTRAINT CK_ClavesIdempotencia_Estado CHECK (Estado IN ('Completada', 'Fallida')),
        CONSTRAINT CK_ClavesIdempotencia_Resultado CHECK (
            (Estado = 'Completada' AND (IDCheckout IS NOT NULL OR IDPedido IS NOT NULL) AND CodigoError IS NULL)
            OR (Estado = 'Fallida' AND CodigoError IS NOT NULL)),
        CONSTRAINT CK_ClavesIdempotencia_Expiracion CHECK (ExpiraEn > CreadaEn)
    );

    CREATE INDEX IX_ClavesIdempotencia_ExpiraEn ON dbo.ClavesIdempotencia (ExpiraEn);
    CREATE INDEX IX_ClavesIdempotencia_IDCheckout ON dbo.ClavesIdempotencia (IDCheckout) WHERE IDCheckout IS NOT NULL;
    CREATE INDEX IX_ClavesIdempotencia_IDPedido ON dbo.ClavesIdempotencia (IDPedido) WHERE IDPedido IS NOT NULL;
END
GO

IF OBJECT_ID(N'dbo.FK_CuponUsos_Pedidos', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.CuponUsos
        ADD CONSTRAINT FK_CuponUsos_Pedidos FOREIGN KEY (IDPedido) REFERENCES dbo.Pedidos (IDPedido);
END
GO
