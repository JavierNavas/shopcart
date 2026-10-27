-- La bitácora también registra borrados físicos (categorías y productos sin historial).
SET NOCOUNT ON;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_Bitacora_Accion' AND definition LIKE '%ELIMINAR%')
BEGIN
    ALTER TABLE dbo.Bitacora DROP CONSTRAINT CK_Bitacora_Accion;
    ALTER TABLE dbo.Bitacora ADD CONSTRAINT CK_Bitacora_Accion
        CHECK (Accion IN ('CREAR', 'MODIFICAR', 'DESACTIVAR', 'REACTIVAR', 'CAMBIAR_ESTADO', 'ELIMINAR'));
END
GO
