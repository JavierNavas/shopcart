-- Autenticación (RF-01). Contrato: specs/001-modelo-datos-auth/contracts/sp-auth-usuarios.md
SET NOCOUNT ON;
GO

-- Devuelve lo necesario para verificar la contraseña en el API (argon2). 0 filas = no existe.
CREATE OR ALTER PROCEDURE dbo.SP_Auth_ObtenerCredenciales
    @Correo NVARCHAR(254)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        u.IDUsuario,
        u.HashContrasena,
        r.Codigo AS CodigoRol,
        u.Activo,
        u.BloqueadoHasta
    FROM dbo.Usuarios AS u
    JOIN dbo.Roles AS r ON r.IDRol = u.IDRol
    WHERE u.Correo = LOWER(TRIM(@Correo));
END
GO
