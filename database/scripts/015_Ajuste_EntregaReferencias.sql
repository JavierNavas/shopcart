-- El pedido congela también las referencias de la dirección (por ejemplo, "portón negro").
SET NOCOUNT ON;
GO

IF COL_LENGTH(N'dbo.Pedidos', N'EntregaReferencias') IS NULL
    ALTER TABLE dbo.Pedidos ADD EntregaReferencias NVARCHAR(250) NULL;
GO
