-- RF-05 Cupones: gestión (solo ADMIN, con bitácora) y consumo atómico de usos para el checkout.
-- La evaluación contra un carrito está en 025 (FU_Carrito_EvaluarCupon).
SET NOCOUNT ON;
GO

CREATE OR ALTER VIEW dbo.VW_Cupones_Detalle
AS
SELECT
    c.IDCupon, c.Codigo, c.Descripcion, c.Tipo, c.Valor, c.VigenteDesde, c.VigenteHasta, c.MontoMinimo,
    c.LimiteTotal, c.LimitePorCliente, c.UsosActuales, c.IDCategoria, cat.Nombre AS NombreCategoria,
    c.Activo, c.CreadoEn, c.ActualizadoEn, c.VersionEdicion,
    CASE
        WHEN c.Activo = 0 THEN 'INACTIVO'
        WHEN SYSUTCDATETIME() < c.VigenteDesde THEN 'PROGRAMADO'
        WHEN SYSUTCDATETIME() >= c.VigenteHasta THEN 'VENCIDO'
        WHEN c.LimiteTotal IS NOT NULL AND c.UsosActuales >= c.LimiteTotal THEN 'AGOTADO'
        ELSE 'VIGENTE'
    END AS Estado
FROM dbo.Cupones AS c
LEFT JOIN dbo.Categorias AS cat ON cat.IDCategoria = c.IDCategoria;
GO

-- Interno: reglas comunes de crear y actualizar (los CHECK de la tabla son la última defensa).
CREATE OR ALTER PROCEDURE dbo.SP_Cupones_ValidarDatos
    @Tipo             VARCHAR(10),
    @Valor            DECIMAL(18,2),
    @VigenteDesde     DATETIME2(3),
    @VigenteHasta     DATETIME2(3),
    @MontoMinimo      DECIMAL(18,2),
    @LimiteTotal      INT,
    @LimitePorCliente INT,
    @IDCategoria      INT
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL(@Tipo, '') NOT IN ('PORCENTAJE', 'MONTO')
        THROW 50001, 'VALIDACION|El tipo debe ser PORCENTAJE o MONTO', 1;
    IF @Valor IS NULL OR @Valor <= 0 OR (@Tipo = 'PORCENTAJE' AND @Valor > 100)
        THROW 50001, 'VALIDACION|El valor debe ser mayor que cero (y como porcentaje, máximo 100)', 1;
    IF @VigenteDesde IS NULL OR @VigenteHasta IS NULL OR @VigenteHasta <= @VigenteDesde
        THROW 50001, 'VALIDACION|La vigencia debe terminar después de empezar', 1;
    IF @MontoMinimo IS NULL OR @MontoMinimo < 0
        THROW 50001, 'VALIDACION|El monto mínimo no puede ser negativo', 1;
    IF @LimiteTotal <= 0 OR @LimitePorCliente <= 0
        THROW 50001, 'VALIDACION|Los límites de uso deben ser mayores que cero', 1;
    IF @IDCategoria IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Categorias WHERE IDCategoria = @IDCategoria)
        THROW 50001, 'VALIDACION|La categoría no existe', 1;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Cupones_Crear
    @IDUsuarioAccion  INT,
    @Codigo           VARCHAR(30),
    @Descripcion      NVARCHAR(250) = NULL,
    @Tipo             VARCHAR(10),
    @Valor            DECIMAL(18,2),
    @VigenteDesde     DATETIME2(3),
    @VigenteHasta     DATETIME2(3),
    @MontoMinimo      DECIMAL(18,2) = 0,
    @LimiteTotal      INT = NULL,
    @LimitePorCliente INT = NULL,
    @IDCategoria      INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona cupones', 1;

    SET @Codigo = UPPER(TRIM(@Codigo));
    IF LEN(ISNULL(@Codigo, '')) NOT BETWEEN 3 AND 30 OR @Codigo COLLATE Latin1_General_BIN2 LIKE '%[^-A-Z0-9_]%'
        THROW 50001, 'VALIDACION|El código lleva de 3 a 30 letras, números, guion o guion bajo', 1;
    EXEC dbo.SP_Cupones_ValidarDatos @Tipo, @Valor, @VigenteDesde, @VigenteHasta, @MontoMinimo, @LimiteTotal, @LimitePorCliente, @IDCategoria;

    DECLARE @IDCupon INT, @Nuevo NVARCHAR(MAX);
    BEGIN TRY
        BEGIN TRAN;
        IF EXISTS (SELECT 1 FROM dbo.Cupones WITH (UPDLOCK, HOLDLOCK) WHERE Codigo = @Codigo)
            THROW 50708, 'CUPON_DUPLICADO|Ya existe un cupón con ese código', 1;

        INSERT INTO dbo.Cupones (Codigo, Descripcion, Tipo, Valor, VigenteDesde, VigenteHasta, MontoMinimo,
                                 LimiteTotal, LimitePorCliente, IDCategoria)
        VALUES (@Codigo, NULLIF(TRIM(@Descripcion), N''), @Tipo, @Valor, @VigenteDesde, @VigenteHasta, @MontoMinimo,
                @LimiteTotal, @LimitePorCliente, @IDCategoria);
        SET @IDCupon = SCOPE_IDENTITY();

        SET @Nuevo = (SELECT Codigo, Descripcion, Tipo, Valor, VigenteDesde, VigenteHasta, MontoMinimo, LimiteTotal,
                             LimitePorCliente, IDCategoria, Activo
                      FROM dbo.Cupones WHERE IDCupon = @IDCupon FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Cupones', @Entidad = 'Cupon', @IDEntidad = @IDCupon, @Accion = 'CREAR',
            @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601) AND ERROR_MESSAGE() LIKE N'%UQ_Cupones_Codigo%'
            THROW 50708, 'CUPON_DUPLICADO|Ya existe un cupón con ese código', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Cupones_Detalle WHERE IDCupon = @IDCupon;
END
GO

-- El código no cambia (lo guardan los pedidos). El límite total no puede quedar por debajo de lo usado.
CREATE OR ALTER PROCEDURE dbo.SP_Cupones_Actualizar
    @IDUsuarioAccion  INT,
    @IDCupon          INT,
    @Descripcion      NVARCHAR(250) = NULL,
    @Tipo             VARCHAR(10),
    @Valor            DECIMAL(18,2),
    @VigenteDesde     DATETIME2(3),
    @VigenteHasta     DATETIME2(3),
    @MontoMinimo      DECIMAL(18,2) = 0,
    @LimiteTotal      INT = NULL,
    @LimitePorCliente INT = NULL,
    @IDCategoria      INT = NULL,
    @Activo           BIT,
    @VersionEdicion   INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona cupones', 1;
    IF @Activo IS NULL OR @VersionEdicion IS NULL
        THROW 50001, 'VALIDACION|Indique si el cupón está activo y la versión que se editó', 1;
    EXEC dbo.SP_Cupones_ValidarDatos @Tipo, @Valor, @VigenteDesde, @VigenteHasta, @MontoMinimo, @LimiteTotal, @LimitePorCliente, @IDCategoria;

    DECLARE @Usos INT, @ActivoAnterior BIT, @VersionActual INT, @Anterior NVARCHAR(MAX), @Nuevo NVARCHAR(MAX), @Mensaje NVARCHAR(200);
    BEGIN TRY
        BEGIN TRAN;
        SELECT @Usos = UsosActuales, @ActivoAnterior = Activo, @VersionActual = VersionEdicion
        FROM dbo.Cupones WITH (UPDLOCK) WHERE IDCupon = @IDCupon;
        IF @Usos IS NULL
            THROW 50004, 'NO_ENCONTRADO|El cupón no existe', 1;
        IF @VersionActual <> @VersionEdicion
            THROW 50005, 'EDICION_DESACTUALIZADA|Otra persona cambió este dato mientras lo editabas; tus cambios no se guardaron', 1;
        IF @LimiteTotal < @Usos
        BEGIN
            SET @Mensaje = CONCAT(N'VALIDACION|El límite total no puede ser menor que los usos actuales (', @Usos, N')');
            THROW 50001, @Mensaje, 1;
        END

        -- Sin Activo: así se distingue un cambio de datos de solo activar o desactivar.
        SET @Anterior = (SELECT Descripcion, Tipo, Valor, VigenteDesde, VigenteHasta, MontoMinimo, LimiteTotal,
                                LimitePorCliente, IDCategoria
                         FROM dbo.Cupones WHERE IDCupon = @IDCupon FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        UPDATE dbo.Cupones
        SET Descripcion = NULLIF(TRIM(@Descripcion), N''), Tipo = @Tipo, Valor = @Valor, VigenteDesde = @VigenteDesde,
            VigenteHasta = @VigenteHasta, MontoMinimo = @MontoMinimo, LimiteTotal = @LimiteTotal,
            LimitePorCliente = @LimitePorCliente, IDCategoria = @IDCategoria, Activo = @Activo,
            ActualizadoEn = SYSUTCDATETIME()
        WHERE IDCupon = @IDCupon;

        SET @Nuevo = (SELECT Descripcion, Tipo, Valor, VigenteDesde, VigenteHasta, MontoMinimo, LimiteTotal,
                             LimitePorCliente, IDCategoria
                      FROM dbo.Cupones WHERE IDCupon = @IDCupon FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        IF @Nuevo COLLATE Latin1_General_BIN2 <> @Anterior COLLATE Latin1_General_BIN2 OR @Activo <> @ActivoAnterior
            UPDATE dbo.Cupones SET VersionEdicion = VersionEdicion + 1 WHERE IDCupon = @IDCupon;

        IF @Nuevo COLLATE Latin1_General_BIN2 <> @Anterior COLLATE Latin1_General_BIN2
        BEGIN
            SET @Anterior = JSON_MODIFY(@Anterior, '$.Activo', CAST(@ActivoAnterior AS BIT));
            SET @Nuevo = JSON_MODIFY(@Nuevo, '$.Activo', CAST(@Activo AS BIT));
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Cupones', @Entidad = 'Cupon', @IDEntidad = @IDCupon, @Accion = 'MODIFICAR',
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END
        ELSE IF @Activo <> @ActivoAnterior
        BEGIN
            DECLARE @Accion VARCHAR(20) = CASE WHEN @Activo = 1 THEN 'REACTIVAR' ELSE 'DESACTIVAR' END;
            SET @Anterior = CONCAT(N'{"Activo":', IIF(@ActivoAnterior = 1, N'true', N'false'), N'}');
            SET @Nuevo = CONCAT(N'{"Activo":', IIF(@Activo = 1, N'true', N'false'), N'}');
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Cupones', @Entidad = 'Cupon', @IDEntidad = @IDCupon, @Accion = @Accion,
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Cupones_Detalle WHERE IDCupon = @IDCupon;
END
GO

-- Con usos o referenciado por un checkout o pedido se desactiva (no se pierde el historial); si no, se borra
-- y se quita de los carritos que lo tenían aplicado.
CREATE OR ALTER PROCEDURE dbo.SP_Cupones_Eliminar
    @IDUsuarioAccion INT,
    @IDCupon         INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona cupones', 1;

    DECLARE @ActivoAnterior BIT, @Anterior NVARCHAR(MAX), @Resultado VARCHAR(12);
    BEGIN TRY
        BEGIN TRAN;
        SELECT @ActivoAnterior = Activo FROM dbo.Cupones WITH (UPDLOCK) WHERE IDCupon = @IDCupon;
        IF @ActivoAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|El cupón no existe', 1;

        SET @Anterior = (SELECT Codigo, Descripcion, Tipo, Valor, VigenteDesde, VigenteHasta, MontoMinimo, LimiteTotal,
                                LimitePorCliente, IDCategoria, Activo, UsosActuales
                         FROM dbo.Cupones WHERE IDCupon = @IDCupon FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        IF EXISTS (SELECT 1 FROM dbo.CuponUsos WITH (UPDLOCK, HOLDLOCK) WHERE IDCupon = @IDCupon)
           OR EXISTS (SELECT 1 FROM dbo.Checkouts WITH (UPDLOCK, HOLDLOCK) WHERE IDCupon = @IDCupon)
           OR EXISTS (SELECT 1 FROM dbo.Pedidos WITH (UPDLOCK, HOLDLOCK) WHERE IDCupon = @IDCupon)
        BEGIN
            SET @Resultado = 'DESACTIVADO';
            IF @ActivoAnterior = 1
            BEGIN
                UPDATE dbo.Cupones SET Activo = 0, VersionEdicion = VersionEdicion + 1, ActualizadoEn = SYSUTCDATETIME() WHERE IDCupon = @IDCupon;
                EXEC dbo.SP_Bitacora_Registrar
                    @Modulo = 'Cupones', @Entidad = 'Cupon', @IDEntidad = @IDCupon, @Accion = 'DESACTIVAR',
                    @ValorAnterior = @Anterior, @ValorNuevo = N'{"Activo":false}', @IDUsuario = @IDUsuarioAccion;
            END
        END
        ELSE
        BEGIN
            SET @Resultado = 'ELIMINADO';
            UPDATE dbo.Carritos SET IDCupon = NULL WHERE IDCupon = @IDCupon;
            DELETE FROM dbo.Cupones WHERE IDCupon = @IDCupon;
            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Cupones', @Entidad = 'Cupon', @IDEntidad = @IDCupon, @Accion = 'ELIMINAR',
                @ValorAnterior = @Anterior, @IDUsuario = @IDUsuarioAccion;
        END
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT @Resultado AS Accion;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Cupones_Listar
    @IDUsuarioAccion INT,
    @Texto           NVARCHAR(100) = NULL,
    @Activo          BIT = NULL,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20,
    @OrdenarPor      VARCHAR(20) = 'CreadoEn',
    @Direccion       VARCHAR(4)  = 'DESC'
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona cupones', 1;
    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Paginación no válida', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('Codigo', 'VigenteHasta', 'UsosActuales', 'CreadoEn') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;

    DECLARE @Patron NVARCHAR(310) = CASE WHEN NULLIF(TRIM(@Texto), N'') IS NULL THEN NULL ELSE
        N'%' + REPLACE(REPLACE(REPLACE(TRIM(@Texto), N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%' END;

    SELECT d.*, COUNT(*) OVER () AS TotalFilas
    FROM dbo.VW_Cupones_Detalle AS d
    WHERE (@Patron IS NULL OR d.Codigo LIKE @Patron OR d.Descripcion LIKE @Patron)
      AND (@Activo IS NULL OR d.Activo = @Activo)
    ORDER BY
        CASE WHEN @OrdenarPor = 'Codigo'       AND @Direccion = 'ASC'  THEN d.Codigo END ASC,
        CASE WHEN @OrdenarPor = 'Codigo'       AND @Direccion = 'DESC' THEN d.Codigo END DESC,
        CASE WHEN @OrdenarPor = 'VigenteHasta' AND @Direccion = 'ASC'  THEN d.VigenteHasta END ASC,
        CASE WHEN @OrdenarPor = 'VigenteHasta' AND @Direccion = 'DESC' THEN d.VigenteHasta END DESC,
        CASE WHEN @OrdenarPor = 'UsosActuales' AND @Direccion = 'ASC'  THEN d.UsosActuales END ASC,
        CASE WHEN @OrdenarPor = 'UsosActuales' AND @Direccion = 'DESC' THEN d.UsosActuales END DESC,
        CASE WHEN @OrdenarPor = 'CreadoEn'     AND @Direccion = 'ASC'  THEN d.CreadoEn END ASC,
        CASE WHEN @OrdenarPor = 'CreadoEn'     AND @Direccion = 'DESC' THEN d.CreadoEn END DESC,
        d.IDCupon DESC
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Cupones_Obtener
    @IDUsuarioAccion INT,
    @IDCupon         INT
AS
BEGIN
    SET NOCOUNT ON;
    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador gestiona cupones', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Cupones WHERE IDCupon = @IDCupon)
        THROW 50004, 'NO_ENCONTRADO|El cupón no existe', 1;
    SELECT * FROM dbo.VW_Cupones_Detalle WHERE IDCupon = @IDCupon;
END
GO

-- Interno (lo llama el checkout dentro de su transacción): consume un uso del cupón para un pedido.
-- UPDLOCK sobre la fila del cupón serializa a todos los que lo consumen a la vez, así el límite total
-- y el límite por cliente se respetan con concurrencia; el UPDATE condicional y el CHECK son la última defensa.
CREATE OR ALTER PROCEDURE dbo.SP_Cupones_RegistrarUso
    @IDCupon        INT,
    @IDUsuario      INT,
    @IDPedido       INT,
    @MontoDescuento DECIMAL(18,2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Cupones_RegistrarUso requiere una transacción', 1;

    DECLARE @Activo BIT, @Desde DATETIME2(3), @Hasta DATETIME2(3), @LimiteCliente INT;
    SELECT @Activo = Activo, @Desde = VigenteDesde, @Hasta = VigenteHasta, @LimiteCliente = LimitePorCliente
    FROM dbo.Cupones WITH (UPDLOCK, ROWLOCK)
    WHERE IDCupon = @IDCupon;

    IF ISNULL(@Activo, 0) = 0
        THROW 50701, 'CUPON_INVALIDO|El cupón no existe o no está activo', 1;
    IF SYSUTCDATETIME() < @Desde
        THROW 50702, 'CUPON_NO_VIGENTE|El cupón todavía no está vigente', 1;
    IF SYSUTCDATETIME() >= @Hasta
        THROW 50703, 'CUPON_VENCIDO|El cupón ya venció', 1;
    IF @LimiteCliente IS NOT NULL
       AND (SELECT COUNT(*) FROM dbo.CuponUsos WITH (UPDLOCK, HOLDLOCK)
            WHERE IDCupon = @IDCupon AND IDUsuario = @IDUsuario AND LiberadoEn IS NULL) >= @LimiteCliente
        THROW 50705, 'CUPON_LIMITE_CLIENTE|Ya usó este cupón el máximo de veces permitido', 1;

    UPDATE dbo.Cupones
    SET UsosActuales = UsosActuales + 1, ActualizadoEn = SYSUTCDATETIME()
    WHERE IDCupon = @IDCupon AND (LimiteTotal IS NULL OR UsosActuales < LimiteTotal);
    IF @@ROWCOUNT = 0
        THROW 50704, 'CUPON_AGOTADO|El cupón ya alcanzó su límite de usos', 1;

    INSERT INTO dbo.CuponUsos (IDCupon, IDUsuario, IDPedido, MontoDescuento)
    VALUES (@IDCupon, @IDUsuario, @IDPedido, @MontoDescuento);
END
GO

-- Interno: devuelve el uso de un pedido cancelado (ADR-10). Repetirlo no descuenta dos veces.
CREATE OR ALTER PROCEDURE dbo.SP_Cupones_LiberarUso
    @IDPedido INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @@TRANCOUNT = 0
        THROW 50000, 'ERROR_INTERNO|SP_Cupones_LiberarUso requiere una transacción', 1;

    -- Mismo orden de bloqueo que RegistrarUso (primero el cupón, luego sus usos) para no provocar deadlocks.
    DECLARE @IDCupon INT = (SELECT IDCupon FROM dbo.CuponUsos WHERE IDPedido = @IDPedido);
    IF @IDCupon IS NULL RETURN;
    SELECT @IDCupon = IDCupon FROM dbo.Cupones WITH (UPDLOCK, ROWLOCK) WHERE IDCupon = @IDCupon;

    UPDATE dbo.CuponUsos SET LiberadoEn = SYSUTCDATETIME() WHERE IDPedido = @IDPedido AND LiberadoEn IS NULL;
    IF @@ROWCOUNT = 0 RETURN;
    UPDATE dbo.Cupones
    SET UsosActuales = UsosActuales - 1, ActualizadoEn = SYSUTCDATETIME()
    WHERE IDCupon = @IDCupon;
END
GO
