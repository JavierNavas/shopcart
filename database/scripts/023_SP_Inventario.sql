-- Inventario (RF-03). Toda variación de existencia física pasa por SP_Inventario_RegistrarMovimiento,
-- que escribe kardex y bitácora en la misma transacción: así la existencia siempre es la suma del kardex.
SET NOCOUNT ON;
GO

-- Existencia de cada variante con su disponible (física - reservada).
CREATE OR ALTER VIEW dbo.VW_Inventario_Existencias
AS
SELECT
    v.IDVariante,
    v.IDProducto,
    v.SKU,
    p.Nombre AS NombreProducto,
    v.ExistenciaFisica,
    v.ExistenciaReservada,
    v.ExistenciaFisica - v.ExistenciaReservada AS ExistenciaDisponible,
    v.Activa,
    p.Activo AS ProductoActivo
FROM dbo.Variantes AS v
JOIN dbo.Productos AS p ON p.IDProducto = v.IDProducto;
GO

-- RF-03-AC1: variantes cuya existencia no coincide con la suma del kardex. Debe estar vacía.
CREATE OR ALTER VIEW dbo.VW_Inventario_DiferenciasKardex
AS
SELECT
    v.IDVariante,
    v.SKU,
    v.ExistenciaFisica,
    ISNULL(k.SumaKardex, 0) AS SumaKardex
FROM dbo.Variantes AS v
LEFT JOIN (
    SELECT IDVariante, SUM(Cantidad) AS SumaKardex
    FROM dbo.Kardex
    GROUP BY IDVariante
) AS k ON k.IDVariante = v.IDVariante
WHERE v.ExistenciaFisica <> ISNULL(k.SumaKardex, 0);
GO

-- Interno (DENY a la aplicación en 091). Debe llamarse dentro de una transacción abierta.
-- @Cantidad lleva signo: positiva suma, negativa resta.
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_RegistrarMovimiento
    @IDUsuario     INT,
    @IDVariante    INT,
    @CodigoTipo    VARCHAR(20),
    @Cantidad      INT,
    @Motivo        NVARCHAR(250) = NULL,
    @IDPedido      INT = NULL,
    @IDDevolucion  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Inventario_RegistrarMovimiento requiere una transacción', 1;

    DECLARE @IDTipo INT = (SELECT IDTipoMovimiento FROM dbo.TiposMovimiento WHERE Codigo = @CodigoTipo);
    DECLARE @Fisica INT;
    DECLARE @Reservada INT;
    DECLARE @Nueva INT;
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);

    -- UPDLOCK: dos movimientos de la misma variante se hacen uno después del otro.
    SELECT @Fisica = ExistenciaFisica, @Reservada = ExistenciaReservada
    FROM dbo.Variantes WITH (UPDLOCK, ROWLOCK)
    WHERE IDVariante = @IDVariante;

    IF @Fisica IS NULL
        THROW 50004, 'NO_ENCONTRADO|La variante no existe', 1;

    SET @Nueva = @Fisica + @Cantidad;
    IF @Nueva < 0 OR @Nueva < @Reservada
        THROW 50402, 'EXISTENCIA_INSUFICIENTE|El movimiento dejaría la existencia en negativo o por debajo de lo reservado', 1;

    UPDATE dbo.Variantes
    SET ExistenciaFisica = @Nueva, ActualizadoEn = SYSUTCDATETIME()
    WHERE IDVariante = @IDVariante;

    -- El trigger del kardex valida que el signo coincida con el tipo y que haya motivo si se exige.
    INSERT INTO dbo.Kardex
        (IDVariante, IDTipoMovimiento, Cantidad, ExistenciaAnterior, ExistenciaResultante, Motivo, IDUsuario, IDPedido, IDDevolucion)
    VALUES
        (@IDVariante, @IDTipo, @Cantidad, @Fisica, @Nueva, NULLIF(TRIM(@Motivo), N''), @IDUsuario, @IDPedido, @IDDevolucion);

    SET @Anterior = (SELECT @Fisica AS ExistenciaFisica FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    SET @Nuevo = (
        SELECT @Nueva AS ExistenciaFisica, @CodigoTipo AS Movimiento, @Cantidad AS Cantidad,
               NULLIF(TRIM(@Motivo), N'') AS Motivo
        FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

    EXEC dbo.SP_Bitacora_Registrar
        @Modulo = 'Inventario', @Entidad = 'Variante', @IDEntidad = @IDVariante, @Accion = 'MODIFICAR',
        @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuario;
END
GO

-- RF-03: entrada por compra (OPERADOR o ADMIN).
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_RegistrarEntrada
    @IDUsuarioAccion INT,
    @IDVariante      INT,
    @Cantidad        INT,
    @Motivo          NVARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo operadores y administradores mueven inventario', 1;
    IF @Cantidad IS NULL OR @Cantidad <= 0
        THROW 50001, 'VALIDACION|La cantidad de una entrada debe ser mayor que cero', 1;

    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Inventario_RegistrarMovimiento
            @IDUsuario = @IDUsuarioAccion, @IDVariante = @IDVariante, @CodigoTipo = 'ENTRADA',
            @Cantidad = @Cantidad, @Motivo = @Motivo;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT IDVariante, SKU, ExistenciaFisica, ExistenciaReservada, ExistenciaDisponible
    FROM dbo.VW_Inventario_Existencias
    WHERE IDVariante = @IDVariante;
END
GO

-- RF-03-AC2: ajuste manual con motivo obligatorio; la cantidad lleva signo.
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_AjustarExistencia
    @IDUsuarioAccion INT,
    @IDVariante      INT,
    @Cantidad        INT,
    @Motivo          NVARCHAR(250)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo operadores y administradores mueven inventario', 1;
    IF @Cantidad IS NULL OR @Cantidad = 0
        THROW 50001, 'VALIDACION|La cantidad del ajuste no puede ser cero', 1;
    IF LEN(TRIM(ISNULL(@Motivo, N''))) = 0
        THROW 50001, 'VALIDACION|El ajuste exige un motivo', 1;

    DECLARE @CodigoTipo VARCHAR(20) = CASE WHEN @Cantidad > 0 THEN 'AJUSTE_POSITIVO' ELSE 'AJUSTE_NEGATIVO' END;

    BEGIN TRY
        BEGIN TRAN;
        EXEC dbo.SP_Inventario_RegistrarMovimiento
            @IDUsuario = @IDUsuarioAccion, @IDVariante = @IDVariante, @CodigoTipo = @CodigoTipo,
            @Cantidad = @Cantidad, @Motivo = @Motivo;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT IDVariante, SKU, ExistenciaFisica, ExistenciaReservada, ExistenciaDisponible
    FROM dbo.VW_Inventario_Existencias
    WHERE IDVariante = @IDVariante;
END
GO

-- Kardex de una variante, del más reciente al más antiguo.
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_ListarKardex
    @IDUsuarioAccion INT,
    @IDVariante      INT,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo operadores y administradores consultan el kardex', 1;
    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Página o tamaño de página fuera de rango', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Variantes WHERE IDVariante = @IDVariante)
        THROW 50004, 'NO_ENCONTRADO|La variante no existe', 1;

    SELECT
        k.IDKardex,
        k.Fecha,
        t.Codigo AS CodigoTipo,
        t.Nombre AS NombreTipo,
        k.Cantidad,
        k.ExistenciaAnterior,
        k.ExistenciaResultante,
        k.Motivo,
        k.IDUsuario,
        u.Correo AS CorreoUsuario,
        k.IDPedido,
        k.IDDevolucion,
        COUNT(*) OVER () AS TotalFilas
    FROM dbo.Kardex AS k
    JOIN dbo.TiposMovimiento AS t ON t.IDTipoMovimiento = k.IDTipoMovimiento
    LEFT JOIN dbo.Usuarios AS u ON u.IDUsuario = k.IDUsuario
    WHERE k.IDVariante = @IDVariante
    ORDER BY k.Fecha DESC, k.IDKardex DESC
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS
    FETCH NEXT @TamanoPagina ROWS ONLY;
END
GO

-- Existencias para el operador: búsqueda por SKU o producto y filtro de agotados.
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_ListarExistencias
    @IDUsuarioAccion INT,
    @Busqueda        NVARCHAR(100) = NULL,
    @SoloAgotados    BIT = 0,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20,
    @OrdenarPor      VARCHAR(20) = 'ExistenciaDisponible',
    @Direccion       VARCHAR(4)  = 'ASC',
    @IDVariante      INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo operadores y administradores consultan existencias', 1;
    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Página o tamaño de página fuera de rango', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('SKU', 'NombreProducto', 'ExistenciaDisponible') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;

    DECLARE @Patron NVARCHAR(310) = CASE WHEN NULLIF(TRIM(@Busqueda), N'') IS NULL THEN NULL ELSE
        N'%' + REPLACE(REPLACE(REPLACE(TRIM(@Busqueda), N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%' END;

    SELECT
        e.IDVariante, e.IDProducto, e.SKU, e.NombreProducto,
        e.ExistenciaFisica, e.ExistenciaReservada, e.ExistenciaDisponible, e.Activa, e.ProductoActivo,
        COUNT(*) OVER () AS TotalFilas
    FROM dbo.VW_Inventario_Existencias AS e
    WHERE (@Patron IS NULL OR e.SKU LIKE @Patron OR e.NombreProducto LIKE @Patron)
      AND (@SoloAgotados = 0 OR e.ExistenciaDisponible = 0)
      AND (@IDVariante IS NULL OR e.IDVariante = @IDVariante)
    ORDER BY
        CASE WHEN @OrdenarPor = 'SKU'                  AND @Direccion = 'ASC'  THEN e.SKU END ASC,
        CASE WHEN @OrdenarPor = 'SKU'                  AND @Direccion = 'DESC' THEN e.SKU END DESC,
        CASE WHEN @OrdenarPor = 'NombreProducto'       AND @Direccion = 'ASC'  THEN e.NombreProducto END ASC,
        CASE WHEN @OrdenarPor = 'NombreProducto'       AND @Direccion = 'DESC' THEN e.NombreProducto END DESC,
        CASE WHEN @OrdenarPor = 'ExistenciaDisponible' AND @Direccion = 'ASC'  THEN e.ExistenciaDisponible END ASC,
        CASE WHEN @OrdenarPor = 'ExistenciaDisponible' AND @Direccion = 'DESC' THEN e.ExistenciaDisponible END DESC,
        e.SKU
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS
    FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO

-- RF-03-AC1 para la API: lista las diferencias (vacío = todo cuadra).
CREATE OR ALTER PROCEDURE dbo.SP_Inventario_VerificarKardex
    @IDUsuarioAccion INT
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') NOT IN ('OPERADOR', 'ADMIN')
        THROW 50003, 'PERMISO_DENEGADO|Solo operadores y administradores verifican el kardex', 1;

    SELECT IDVariante, SKU, ExistenciaFisica, SumaKardex
    FROM dbo.VW_Inventario_DiferenciasKardex
    ORDER BY IDVariante;
END
GO
