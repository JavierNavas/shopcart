-- RF-06: direcciones de entrega del cliente. El IDUsuario sale del JWT; la dirección de otro cliente no
-- existe para él (404). Se desactivan en lugar de borrarse: checkouts y pedidos las referencian.
SET NOCOUNT ON;
GO

CREATE OR ALTER VIEW dbo.VW_Clientes_Direcciones
AS
SELECT IDDireccion, IDUsuario, NombreRecibe, Linea1, Linea2, Zona, Municipio, Departamento, Telefono, Referencias,
       Activa, CreadoEn, ActualizadoEn
FROM dbo.Direcciones;
GO

-- Interno: reglas comunes de crear y modificar.
CREATE OR ALTER PROCEDURE dbo.SP_Clientes_ValidarDireccion
    @IDUsuario     INT,
    @NombreRecibe  NVARCHAR(150),
    @Linea1        NVARCHAR(200),
    @Zona          TINYINT,
    @Municipio     NVARCHAR(80),
    @Departamento  NVARCHAR(50),
    @Telefono      VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;

    IF ISNULL(dbo.FU_Usuarios_RolActivo(@IDUsuario), '') <> 'CLIENTE'
        THROW 50003, 'PERMISO_DENEGADO|Solo los clientes registran direcciones', 1;
    IF LEN(TRIM(ISNULL(@NombreRecibe, N''))) = 0 OR LEN(TRIM(ISNULL(@Linea1, N''))) = 0
       OR LEN(TRIM(ISNULL(@Municipio, N''))) = 0 OR LEN(TRIM(ISNULL(@Departamento, N''))) = 0
        THROW 50001, 'VALIDACION|Nombre de quien recibe, dirección, municipio y departamento son obligatorios', 1;
    IF @Zona IS NOT NULL AND @Zona NOT BETWEEN 1 AND 25
        THROW 50001, 'VALIDACION|La zona debe estar entre 1 y 25', 1;
    IF @Telefono IS NULL OR LEN(@Telefono) < 8 OR @Telefono NOT LIKE '[0-9]%' OR @Telefono LIKE '%[^0-9 +-]%'
        THROW 50001, 'VALIDACION|El teléfono debe tener al menos 8 dígitos', 1;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Clientes_ListarDirecciones
    @IDUsuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT * FROM dbo.VW_Clientes_Direcciones
    WHERE IDUsuario = @IDUsuario AND Activa = 1
    ORDER BY CreadoEn, IDDireccion;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Clientes_CrearDireccion
    @IDUsuario     INT,
    @NombreRecibe  NVARCHAR(150),
    @Linea1        NVARCHAR(200),
    @Linea2        NVARCHAR(200) = NULL,
    @Zona          TINYINT = NULL,
    @Municipio     NVARCHAR(80),
    @Departamento  NVARCHAR(50),
    @Telefono      VARCHAR(20),
    @Referencias   NVARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.SP_Clientes_ValidarDireccion @IDUsuario, @NombreRecibe, @Linea1, @Zona, @Municipio, @Departamento, @Telefono;

    INSERT INTO dbo.Direcciones (IDUsuario, NombreRecibe, Linea1, Linea2, Zona, Municipio, Departamento, Telefono, Referencias)
    VALUES (@IDUsuario, TRIM(@NombreRecibe), TRIM(@Linea1), NULLIF(TRIM(@Linea2), N''), @Zona, TRIM(@Municipio),
            TRIM(@Departamento), TRIM(@Telefono), NULLIF(TRIM(@Referencias), N''));

    SELECT * FROM dbo.VW_Clientes_Direcciones WHERE IDDireccion = SCOPE_IDENTITY();
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Clientes_ActualizarDireccion
    @IDUsuario     INT,
    @IDDireccion   INT,
    @NombreRecibe  NVARCHAR(150),
    @Linea1        NVARCHAR(200),
    @Linea2        NVARCHAR(200) = NULL,
    @Zona          TINYINT = NULL,
    @Municipio     NVARCHAR(80),
    @Departamento  NVARCHAR(50),
    @Telefono      VARCHAR(20),
    @Referencias   NVARCHAR(250) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.SP_Clientes_ValidarDireccion @IDUsuario, @NombreRecibe, @Linea1, @Zona, @Municipio, @Departamento, @Telefono;

    -- Los pedidos guardan su copia de la dirección, así cambiarla no altera pedidos anteriores.
    UPDATE dbo.Direcciones
    SET NombreRecibe = TRIM(@NombreRecibe), Linea1 = TRIM(@Linea1), Linea2 = NULLIF(TRIM(@Linea2), N''), Zona = @Zona,
        Municipio = TRIM(@Municipio), Departamento = TRIM(@Departamento), Telefono = TRIM(@Telefono),
        Referencias = NULLIF(TRIM(@Referencias), N''), ActualizadoEn = SYSUTCDATETIME()
    WHERE IDDireccion = @IDDireccion AND IDUsuario = @IDUsuario AND Activa = 1;
    IF @@ROWCOUNT = 0
        THROW 50004, 'NO_ENCONTRADO|La dirección no existe', 1;

    SELECT * FROM dbo.VW_Clientes_Direcciones WHERE IDDireccion = @IDDireccion;
END
GO

CREATE OR ALTER PROCEDURE dbo.SP_Clientes_EliminarDireccion
    @IDUsuario   INT,
    @IDDireccion INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.Direcciones
    SET Activa = 0, ActualizadoEn = SYSUTCDATETIME()
    WHERE IDDireccion = @IDDireccion AND IDUsuario = @IDUsuario AND Activa = 1;
    IF @@ROWCOUNT = 0
        THROW 50004, 'NO_ENCONTRADO|La dirección no existe', 1;
END
GO
