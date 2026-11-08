-- Administración de usuarios (RF-01, solo ADMIN). Contrato: specs/001-modelo-datos-auth/contracts/sp-auth-usuarios.md
-- Cada SP recibe @IDUsuarioAccion (sale del JWT en el API) y vuelve a comprobar que sea un ADMIN activo.
SET NOCOUNT ON;
GO

-- Rol de un usuario activo; NULL si no existe o está desactivado. Todos los SP verifican permisos con ella.
CREATE OR ALTER FUNCTION dbo.FU_Usuarios_RolActivo (@IDUsuario INT)
RETURNS VARCHAR(20)
AS
BEGIN
    RETURN (
        SELECT r.Codigo
        FROM dbo.Usuarios AS u
        JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
        WHERE u.IDUsuario = @IDUsuario AND u.Activo = 1);
END
GO

CREATE OR ALTER FUNCTION dbo.FU_Usuarios_EsAdminActivo (@IDUsuario INT)
RETURNS BIT
AS
BEGIN
    RETURN CASE WHEN dbo.FU_Usuarios_RolActivo(@IDUsuario) = 'ADMIN' THEN 1 ELSE 0 END;
END
GO

-- Lo que un administrador puede ver de un usuario: nunca el hash de la contraseña.
CREATE OR ALTER VIEW dbo.VW_Usuarios_Detalle
AS
SELECT
    u.IDUsuario,
    u.Correo,
    u.Nombres,
    u.Apellidos,
    u.Telefono,
    r.Codigo AS CodigoRol,
    u.Activo,
    u.IntentosFallidos,
    u.BloqueadoHasta,
    u.UltimoAccesoEn,
    u.CreadoEn
FROM dbo.Usuarios AS u
JOIN dbo.Roles AS r ON r.IDRol = u.IDRol;
GO

CREATE OR ALTER PROCEDURE dbo.SP_Usuarios_CrearUsuarioInterno
    @IDUsuarioAccion INT,
    @Correo          NVARCHAR(254),
    @HashContrasena  VARCHAR(255),
    @Nombres         NVARCHAR(100),
    @Apellidos       NVARCHAR(100),
    @CodigoRol       VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @CorreoNormalizado NVARCHAR(254) = LOWER(TRIM(@Correo));
    DECLARE @IDRol INT = (SELECT IDRol FROM dbo.Roles WHERE Codigo = @CodigoRol);
    DECLARE @IDUsuario INT;
    DECLARE @ValorNuevo NVARCHAR(MAX);

    IF dbo.FU_Usuarios_EsAdminActivo(@IDUsuarioAccion) = 0
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador activo puede crear usuarios', 1;
    IF @IDRol IS NULL
        THROW 50001, 'VALIDACION|El rol no existe', 1;

    BEGIN TRY
        BEGIN TRAN;

        IF EXISTS (
            SELECT 1
            FROM dbo.Usuarios WITH (UPDLOCK, HOLDLOCK)
            WHERE Correo = @CorreoNormalizado)
            THROW 50101, 'CORREO_EN_USO|El correo ya está registrado', 1;

        INSERT INTO dbo.Usuarios (IDRol, Correo, HashContrasena, Nombres, Apellidos)
        VALUES (@IDRol, @CorreoNormalizado, @HashContrasena, TRIM(@Nombres), TRIM(@Apellidos));

        SET @IDUsuario = SCOPE_IDENTITY();

        SET @ValorNuevo = (
            SELECT IDUsuario, Correo, Nombres, Apellidos, CodigoRol, Activo
            FROM dbo.VW_Usuarios_Detalle
            WHERE IDUsuario = @IDUsuario
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        EXEC dbo.SP_Bitacora_Registrar
            @Modulo = 'Usuarios', @Entidad = 'Usuario', @IDEntidad = @IDUsuario, @Accion = 'CREAR',
            @ValorNuevo = @ValorNuevo, @IDUsuario = @IDUsuarioAccion;

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        IF ERROR_NUMBER() IN (2627, 2601)
            THROW 50101, 'CORREO_EN_USO|El correo ya está registrado', 1;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Usuarios_Detalle WHERE IDUsuario = @IDUsuario;
END
GO

-- Activa o desactiva. Al desactivar revoca todas las sesiones.
-- Los admins activos se leen con UPDLOCK + HOLDLOCK antes de todo: dos admins que se desactivan
-- entre sí a la vez quedan en fila, y el segundo ya ve el resultado del primero (FR-016).
CREATE OR ALTER PROCEDURE dbo.SP_Usuarios_CambiarEstado
    @IDUsuarioAccion INT,
    @IDUsuario       INT,
    @Activo          BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDRolAdmin INT = (SELECT IDRol FROM dbo.Roles WHERE Codigo = 'ADMIN');
    DECLARE @AdminsActivos INT;
    DECLARE @ActivoAnterior BIT;
    DECLARE @IDRol INT;
    DECLARE @Accion VARCHAR(20);
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);

    BEGIN TRY
        BEGIN TRAN;

        SELECT @AdminsActivos = COUNT(*)
        FROM dbo.Usuarios WITH (UPDLOCK, HOLDLOCK)
        WHERE IDRol = @IDRolAdmin AND Activo = 1;

        IF dbo.FU_Usuarios_EsAdminActivo(@IDUsuarioAccion) = 0
            THROW 50003, 'PERMISO_DENEGADO|Solo un administrador activo puede cambiar el estado', 1;

        SELECT @ActivoAnterior = Activo, @IDRol = IDRol
        FROM dbo.Usuarios WITH (UPDLOCK)
        WHERE IDUsuario = @IDUsuario;

        IF @ActivoAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|El usuario no existe', 1;

        IF @ActivoAnterior <> @Activo
        BEGIN
            IF @Activo = 0 AND @IDRol = @IDRolAdmin AND @AdminsActivos <= 1
                THROW 50201, 'ULTIMO_ADMIN|No se puede desactivar al último administrador activo', 1;

            -- Primero los tokens y después el usuario: el mismo orden que SP_Auth_RotarRefreshToken,
            -- así un refresh simultáneo espera en lugar de causar un deadlock.
            IF @Activo = 0
                UPDATE dbo.RefreshTokens
                SET RevocadoEn = SYSUTCDATETIME(), MotivoRevocacion = 'DESACTIVADO'
                WHERE IDUsuario = @IDUsuario AND RevocadoEn IS NULL;

            UPDATE dbo.Usuarios
            SET Activo = @Activo, ActualizadoEn = SYSUTCDATETIME()
            WHERE IDUsuario = @IDUsuario;

            SET @Anterior = (SELECT @ActivoAnterior AS Activo FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Nuevo = (SELECT @Activo AS Activo FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Accion = CASE WHEN @Activo = 1 THEN 'REACTIVAR' ELSE 'DESACTIVAR' END;

            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Usuarios', @Entidad = 'Usuario', @IDEntidad = @IDUsuario, @Accion = @Accion,
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Usuarios_Detalle WHERE IDUsuario = @IDUsuario;
END
GO

-- Cambia el rol con la misma protección del último admin y revoca las sesiones del usuario.
CREATE OR ALTER PROCEDURE dbo.SP_Usuarios_CambiarRol
    @IDUsuarioAccion INT,
    @IDUsuario       INT,
    @CodigoRol       VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @IDRolAdmin INT = (SELECT IDRol FROM dbo.Roles WHERE Codigo = 'ADMIN');
    DECLARE @IDRolNuevo INT = (SELECT IDRol FROM dbo.Roles WHERE Codigo = @CodigoRol);
    DECLARE @AdminsActivos INT;
    DECLARE @IDRolAnterior INT;
    DECLARE @Activo BIT;
    DECLARE @Anterior NVARCHAR(MAX);
    DECLARE @Nuevo NVARCHAR(MAX);

    IF @IDRolNuevo IS NULL
        THROW 50001, 'VALIDACION|El rol no existe', 1;

    BEGIN TRY
        BEGIN TRAN;

        SELECT @AdminsActivos = COUNT(*)
        FROM dbo.Usuarios WITH (UPDLOCK, HOLDLOCK)
        WHERE IDRol = @IDRolAdmin AND Activo = 1;

        IF dbo.FU_Usuarios_EsAdminActivo(@IDUsuarioAccion) = 0
            THROW 50003, 'PERMISO_DENEGADO|Solo un administrador activo puede cambiar roles', 1;

        SELECT @IDRolAnterior = IDRol, @Activo = Activo
        FROM dbo.Usuarios WITH (UPDLOCK)
        WHERE IDUsuario = @IDUsuario;

        IF @IDRolAnterior IS NULL
            THROW 50004, 'NO_ENCONTRADO|El usuario no existe', 1;

        IF @IDRolAnterior <> @IDRolNuevo
        BEGIN
            IF @IDRolAnterior = @IDRolAdmin AND @Activo = 1 AND @AdminsActivos <= 1
                THROW 50201, 'ULTIMO_ADMIN|No se puede quitar el rol al último administrador activo', 1;

            UPDATE dbo.RefreshTokens
            SET RevocadoEn = SYSUTCDATETIME(), MotivoRevocacion = 'CAMBIO_ROL'
            WHERE IDUsuario = @IDUsuario AND RevocadoEn IS NULL;

            UPDATE dbo.Usuarios
            SET IDRol = @IDRolNuevo, ActualizadoEn = SYSUTCDATETIME()
            WHERE IDUsuario = @IDUsuario;

            SET @Anterior = (
                SELECT Codigo AS CodigoRol FROM dbo.Roles WHERE IDRol = @IDRolAnterior
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            SET @Nuevo = (SELECT @CodigoRol AS CodigoRol FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

            EXEC dbo.SP_Bitacora_Registrar
                @Modulo = 'Usuarios', @Entidad = 'Usuario', @IDEntidad = @IDUsuario, @Accion = 'MODIFICAR',
                @ValorAnterior = @Anterior, @ValorNuevo = @Nuevo, @IDUsuario = @IDUsuarioAccion;
        END

        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH

    SELECT * FROM dbo.VW_Usuarios_Detalle WHERE IDUsuario = @IDUsuario;
END
GO

-- Listado paginado. El orden sale de una lista blanca con CASE: no hay SQL dinámico.
CREATE OR ALTER PROCEDURE dbo.SP_Usuarios_Listar
    @IDUsuarioAccion INT,
    @Busqueda        NVARCHAR(100) = NULL,
    @CodigoRol       VARCHAR(20)   = NULL,
    @Activo          BIT           = NULL,
    @Pagina          INT           = 1,
    @TamanoPagina    INT           = 20,
    @OrdenarPor      VARCHAR(20)   = 'CreadoEn',
    @Direccion       VARCHAR(4)    = 'DESC'
AS
BEGIN
    SET NOCOUNT ON;

    IF dbo.FU_Usuarios_EsAdminActivo(@IDUsuarioAccion) = 0
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador activo puede listar usuarios', 1;
    IF @Pagina < 1 OR @TamanoPagina NOT BETWEEN 1 AND 100
        THROW 50001, 'VALIDACION|Página o tamaño de página fuera de rango', 1;
    IF ISNULL(@OrdenarPor, '') NOT IN ('Correo', 'Nombres', 'CreadoEn') OR ISNULL(@Direccion, '') NOT IN ('ASC', 'DESC')
        THROW 50001, 'VALIDACION|Orden no permitido', 1;
    IF @CodigoRol IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Codigo = @CodigoRol)
        THROW 50001, 'VALIDACION|El rol no existe', 1;

    -- Los comodines que escriba el usuario se buscan literalmente.
    DECLARE @Patron NVARCHAR(310) = CASE WHEN NULLIF(TRIM(@Busqueda), N'') IS NULL THEN NULL ELSE
        N'%' + REPLACE(REPLACE(REPLACE(TRIM(@Busqueda), N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%' END;

    SELECT
        v.IDUsuario, v.Correo, v.Nombres, v.Apellidos, v.Telefono, v.CodigoRol, v.Activo,
        v.UltimoAccesoEn, v.CreadoEn,
        COUNT(*) OVER () AS TotalFilas
    FROM dbo.VW_Usuarios_Detalle AS v
    WHERE (@Patron IS NULL OR v.Correo LIKE @Patron OR v.Nombres LIKE @Patron OR v.Apellidos LIKE @Patron)
      AND (@CodigoRol IS NULL OR v.CodigoRol = @CodigoRol)
      AND (@Activo IS NULL OR v.Activo = @Activo)
    ORDER BY
        CASE WHEN @OrdenarPor = 'Correo'   AND @Direccion = 'ASC'  THEN v.Correo   END ASC,
        CASE WHEN @OrdenarPor = 'Correo'   AND @Direccion = 'DESC' THEN v.Correo   END DESC,
        CASE WHEN @OrdenarPor = 'Nombres'  AND @Direccion = 'ASC'  THEN v.Nombres  END ASC,
        CASE WHEN @OrdenarPor = 'Nombres'  AND @Direccion = 'DESC' THEN v.Nombres  END DESC,
        CASE WHEN @OrdenarPor = 'CreadoEn' AND @Direccion = 'ASC'  THEN v.CreadoEn END ASC,
        CASE WHEN @OrdenarPor = 'CreadoEn' AND @Direccion = 'DESC' THEN v.CreadoEn END DESC,
        v.IDUsuario
    OFFSET (@Pagina - 1) * @TamanoPagina ROWS
    FETCH NEXT @TamanoPagina ROWS ONLY
    OPTION (RECOMPILE);
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Usuarios_Obtener
    @IDUsuarioAccion INT,
    @IDUsuario       INT
AS
BEGIN
    SET NOCOUNT ON;

    IF dbo.FU_Usuarios_EsAdminActivo(@IDUsuarioAccion) = 0
        THROW 50003, 'PERMISO_DENEGADO|Solo un administrador activo puede ver usuarios', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE IDUsuario = @IDUsuario)
        THROW 50004, 'NO_ENCONTRADO|El usuario no existe', 1;

    SELECT * FROM dbo.VW_Usuarios_Detalle WHERE IDUsuario = @IDUsuario;
END
GO
