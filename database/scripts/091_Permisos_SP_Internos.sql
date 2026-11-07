-- SP internos: solo los llaman otros SP (dentro de su transacción). La aplicación no puede
-- ejecutarlos directo, así no puede saltarse la validación de rol ni de datos.
SET NOCOUNT ON;
GO

DENY EXECUTE ON OBJECT::dbo.SP_Inventario_RegistrarMovimiento TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Catalogo_InsertarVariantes TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Carrito_Resolver TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Cupones_ValidarDatos TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Cupones_RegistrarUso TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Cupones_LiberarUso TO [$(AppUser)];
GO
DENY EXECUTE ON OBJECT::dbo.SP_Clientes_ValidarDireccion TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Checkout_LiberarReserva TO [$(AppUser)];
DENY EXECUTE ON OBJECT::dbo.SP_Checkout_LiberarDeCarrito TO [$(AppUser)];
GO
DENY EXECUTE ON OBJECT::dbo.SP_Reportes_ValidarPeriodo TO [$(AppUser)];
GO
