-- SP interno de bitácora. Lo llaman los SP de escritura dentro de su propia transacción.
-- La aplicación no puede ejecutarlo directo (DENY en 090), así no puede escribir registros falsos.
SET NOCOUNT ON;
GO

CREATE OR ALTER PROCEDURE dbo.SP_Bitacora_Registrar
    @Modulo         VARCHAR(20),
    @Entidad        VARCHAR(50),
    @IDEntidad      BIGINT,
    @Accion         VARCHAR(20),
    @ValorAnterior  NVARCHAR(MAX) = NULL,
    @ValorNuevo     NVARCHAR(MAX) = NULL,
    @IDUsuario      INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    INSERT INTO dbo.Bitacora (Modulo, Entidad, IDEntidad, Accion, ValorAnterior, ValorNuevo, IDUsuario)
    VALUES (@Modulo, @Entidad, @IDEntidad, @Accion, @ValorAnterior, @ValorNuevo, @IDUsuario);
END
GO

-- RF-09: consulta para el administrador. Quién lo hizo sale de Usuarios (NULL = el sistema).
CREATE OR ALTER VIEW dbo.VW_Bitacora_Detalle
AS
SELECT b.IDBitacora, b.Modulo, b.Entidad, b.IDEntidad, b.Accion, b.ValorAnterior, b.ValorNuevo, b.Fecha,
       b.IDUsuario, CONCAT(u.Nombres, N' ', u.Apellidos) AS NombreUsuario, u.Correo AS CorreoUsuario,
       r.Codigo AS RolUsuario
FROM dbo.Bitacora AS b
LEFT JOIN dbo.Usuarios AS u ON u.IDUsuario = b.IDUsuario
LEFT JOIN dbo.Roles AS r ON r.IDRol = u.IDRol;
GO

CREATE OR ALTER PROCEDURE dbo.SP_Bitacora_Listar
    @IDUsuarioAccion INT,
    @Modulo          VARCHAR(20) = NULL,
    @Entidad         VARCHAR(50) = NULL,
    @IDEntidad       BIGINT = NULL,
    @IDUsuario       INT = NULL,
    @Accion          VARCHAR(20) = NULL,
    @Desde           DATETIME2(3) = NULL,
    @Hasta           DATETIME2(3) = NULL,
    @Pagina          INT = 1,
    @TamanoPagina    INT = 20,
    @OrdenarPor      VARCHAR(20) = 'Fecha',
    @Direccion       VARCHAR(4)  = 'DESC'
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuarioAccion), '') <> 'ADMIN'
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador consulta la bitácora', 1;
    IF @Modulo IS NOT NULL AND @Modulo NOT IN ('Usuarios', 'Catalogo', 'Inventario', 'Cupones', 'Pedidos')
        THROW 50001, 'VALIDACION|Módulo no válido: Usuarios, Catalogo, Inventario, Cupones o Pedidos', 1;
    IF @Accion IS NOT NULL AND @Accion NOT IN ('CREAR', 'MODIFICAR', 'DESACTIVAR', 'REACTIVAR', 'CAMBIAR_ESTADO', 'ELIMINAR')
        THROW 50001, 'VALIDACION|Acción no válida', 1;
    IF @Desde IS NOT NULL AND @Hasta IS NOT NULL AND @Desde > @Hasta
        THROW 50001, 'VALIDACION|La fecha inicial no puede ser posterior a la final', 1;
    IF ISNULL(@Pagina, 0) < 1 OR ISNULL(@TamanoPagina, 0) NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Paginación no válida', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('Fecha', 'Modulo', 'Accion') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;

    -- Filtros opcionales: RECOMPILE deja usar IX_Bitacora_Modulo_Fecha o IX_Bitacora_Entidad_IDEntidad según lo que llegue.
    SELECT d.*, COUNT(*) OVER () AS TotalFilas
    FROM dbo.VW_Bitacora_Detalle AS d
    WHERE (@Modulo IS NULL OR d.Modulo = @Modulo)
      AND (@Entidad IS NULL OR d.Entidad = @Entidad)
      AND (@IDEntidad IS NULL OR d.IDEntidad = @IDEntidad)
      AND (@IDUsuario IS NULL OR d.IDUsuario = @IDUsuario)
      AND (@Accion IS NULL OR d.Accion = @Accion)
      AND (@Desde IS NULL OR d.Fecha >= @Desde)
      AND (@Hasta IS NULL OR d.Fecha < @Hasta)
    ORDER BY
        CASE WHEN @OrdenarPor = 'Fecha'  AND @Direccion = 'ASC'  THEN d.Fecha END ASC,
        CASE WHEN @OrdenarPor = 'Fecha'  AND @Direccion = 'DESC' THEN d.Fecha END DESC,
        CASE WHEN @OrdenarPor = 'Modulo' AND @Direccion = 'ASC'  THEN d.Modulo END ASC,
        CASE WHEN @OrdenarPor = 'Modulo' AND @Direccion = 'DESC' THEN d.Modulo END DESC,
        CASE WHEN @OrdenarPor = 'Accion' AND @Direccion = 'ASC'  THEN d.Accion END ASC,
        CASE WHEN @OrdenarPor = 'Accion' AND @Direccion = 'DESC' THEN d.Accion END DESC,
        d.IDBitacora DESC
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO
