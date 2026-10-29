-- Las líneas de un carrito (y de un checkout) quedan juntas: el índice agrupado es (dueño, variante) y la PK
-- pasa a no agrupada. Todas las lecturas son "las líneas de este carrito", así cada una es una búsqueda por
-- clave y no recorre las filas de otros carritos.
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'PK_CarritoDetalle' AND type_desc = 'CLUSTERED')
BEGIN
    BEGIN TRAN;
    ALTER TABLE dbo.CarritoDetalle DROP CONSTRAINT UQ_CarritoDetalle_Carrito_Variante;
    ALTER TABLE dbo.CarritoDetalle DROP CONSTRAINT PK_CarritoDetalle;
    ALTER TABLE dbo.CarritoDetalle ADD CONSTRAINT UQ_CarritoDetalle_Carrito_Variante UNIQUE CLUSTERED (IDCarrito, IDVariante);
    ALTER TABLE dbo.CarritoDetalle ADD CONSTRAINT PK_CarritoDetalle PRIMARY KEY NONCLUSTERED (IDCarritoDetalle);
    COMMIT;
END
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'PK_CheckoutDetalle' AND type_desc = 'CLUSTERED')
BEGIN
    BEGIN TRAN;
    ALTER TABLE dbo.CheckoutDetalle DROP CONSTRAINT UQ_CheckoutDetalle_Checkout_Variante;
    ALTER TABLE dbo.CheckoutDetalle DROP CONSTRAINT PK_CheckoutDetalle;
    ALTER TABLE dbo.CheckoutDetalle ADD CONSTRAINT UQ_CheckoutDetalle_Checkout_Variante UNIQUE CLUSTERED (IDCheckout, IDVariante);
    ALTER TABLE dbo.CheckoutDetalle ADD CONSTRAINT PK_CheckoutDetalle PRIMARY KEY NONCLUSTERED (IDCheckoutDetalle);
    COMMIT;
END
GO
