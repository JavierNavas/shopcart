-- Tope de reservas sin pagar: sin él, repetir «Reservar y pagar» retendría existencia indefinidamente.
SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Parametros WHERE Clave = 'MaxReservasPorHora')
    INSERT INTO dbo.Parametros (Clave, Valor, TipoDato, Descripcion)
    VALUES ('MaxReservasPorHora', N'10', 'ENTERO', N'Reservas sin pagar que un cliente puede iniciar en una hora');
GO
