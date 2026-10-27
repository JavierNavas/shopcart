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
