-- Cupones de demostración (solo base ShopCart), creados con el mismo SP que usa el API.
SET NOCOUNT ON;
GO

DECLARE @IDAdmin INT = (SELECT IDUsuario FROM dbo.Usuarios WHERE Correo = N'admin@shopcart.gt');
IF @IDAdmin IS NULL
    THROW 50000, 'Falta el usuario semilla admin@shopcart.gt (900_Seed_Usuarios.sql)', 1;

IF EXISTS (SELECT 1 FROM dbo.Cupones)
BEGIN
    PRINT 'Ya hay cupones; no se cargan semillas.';
    RETURN;
END

-- Para descartar la fila que devuelve el SP (si no, sqlcmd la imprime).
DECLARE @Fila TABLE (IDCupon INT, Codigo VARCHAR(30), Descripcion NVARCHAR(250), Tipo VARCHAR(10), Valor DECIMAL(18,2),
                     VigenteDesde DATETIME2(3), VigenteHasta DATETIME2(3), MontoMinimo DECIMAL(18,2), LimiteTotal INT,
                     LimitePorCliente INT, UsosActuales INT, IDCategoria INT, NombreCategoria NVARCHAR(100), Activo BIT,
                     CreadoEn DATETIME2(3), ActualizadoEn DATETIME2(3), VersionEdicion INT, Estado VARCHAR(12));

DECLARE @Hoy DATETIME2(3) = SYSUTCDATETIME();
DECLARE @EnUnAnio DATETIME2(3) = DATEADD(YEAR, 1, @Hoy), @Ayer DATETIME2(3) = DATEADD(DAY, -1, @Hoy),
        @HaceUnMes DATETIME2(3) = DATEADD(MONTH, -1, @Hoy), @EnUnaSemana DATETIME2(3) = DATEADD(DAY, 7, @Hoy);
DECLARE @IDRopa INT = (SELECT IDCategoria FROM dbo.Categorias WHERE Nombre = N'Ropa');

INSERT INTO @Fila EXEC dbo.SP_Cupones_Crear @IDUsuarioAccion = @IDAdmin, @Codigo = 'BIENVENIDA10',
    @Descripcion = N'10 % en tu primera compra', @Tipo = 'PORCENTAJE', @Valor = 10,
    @VigenteDesde = @Ayer, @VigenteHasta = @EnUnAnio, @LimitePorCliente = 1;
INSERT INTO @Fila EXEC dbo.SP_Cupones_Crear @IDUsuarioAccion = @IDAdmin, @Codigo = 'AHORRA50',
    @Descripcion = N'Q50 de descuento en compras desde Q300', @Tipo = 'MONTO', @Valor = 50,
    @VigenteDesde = @Ayer, @VigenteHasta = @EnUnAnio, @MontoMinimo = 300, @LimiteTotal = 100;
INSERT INTO @Fila EXEC dbo.SP_Cupones_Crear @IDUsuarioAccion = @IDAdmin, @Codigo = 'ROPA20',
    @Descripcion = N'20 % en ropa', @Tipo = 'PORCENTAJE', @Valor = 20,
    @VigenteDesde = @Ayer, @VigenteHasta = @EnUnAnio, @IDCategoria = @IDRopa;
INSERT INTO @Fila EXEC dbo.SP_Cupones_Crear @IDUsuarioAccion = @IDAdmin, @Codigo = 'VENCIDO5',
    @Descripcion = N'Ejemplo de cupón vencido', @Tipo = 'PORCENTAJE', @Valor = 5,
    @VigenteDesde = @HaceUnMes, @VigenteHasta = @Ayer;
INSERT INTO @Fila EXEC dbo.SP_Cupones_Crear @IDUsuarioAccion = @IDAdmin, @Codigo = 'PROXIMAMENTE',
    @Descripcion = N'Ejemplo de cupón que todavía no empieza', @Tipo = 'MONTO', @Valor = 25,
    @VigenteDesde = @EnUnaSemana, @VigenteHasta = @EnUnAnio;

DECLARE @Total INT = (SELECT COUNT(*) FROM @Fila);
PRINT CONCAT('Cupones semilla: ', @Total);
GO
