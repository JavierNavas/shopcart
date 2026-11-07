-- Tope del tiempo que un cliente retiene existencia sin pagar: sin él, renovar la reserva al vencer dejaría
-- unidades fuera de venta indefinidamente. Se mide tiempo y no intentos: editar el carrito libera en segundos.
SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Parametros WHERE Clave = 'MaxMinutosReservaSinPagar')
    INSERT INTO dbo.Parametros (Clave, Valor, TipoDato, Descripcion)
    VALUES ('MaxMinutosReservaSinPagar', N'60', 'ENTERO', N'Minutos de reserva sin pagar que un cliente puede acumular en 6 horas');
GO
