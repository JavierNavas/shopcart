-- Al cambiar el rol de un usuario se revocan sus refresh tokens (el rol viaja dentro del access token).
SET NOCOUNT ON;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_RefreshTokens_MotivoRevocacion' AND definition LIKE '%CAMBIO_ROL%')
BEGIN
    ALTER TABLE dbo.RefreshTokens DROP CONSTRAINT CK_RefreshTokens_MotivoRevocacion;
    ALTER TABLE dbo.RefreshTokens ADD CONSTRAINT CK_RefreshTokens_MotivoRevocacion
        CHECK (MotivoRevocacion IN ('ROTADO', 'REUSO', 'LOGOUT', 'DESACTIVADO', 'CAMBIO_ROL'));
END
GO
