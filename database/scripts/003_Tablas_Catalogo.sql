-- Catálogo: categorías, productos, imágenes, atributos y variantes vendibles.
SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Categorias', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Categorias (
        IDCategoria    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Categorias PRIMARY KEY,
        Nombre         NVARCHAR(100)     NOT NULL CONSTRAINT UQ_Categorias_Nombre UNIQUE,
        Descripcion    NVARCHAR(500)     NULL,
        Activa         BIT               NOT NULL CONSTRAINT DF_Categorias_Activa DEFAULT (1),
        CreadoEn       DATETIME2(3)      NOT NULL CONSTRAINT DF_Categorias_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Categorias_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Categorias_Nombre CHECK (LEN(TRIM(Nombre)) > 0)
    );
END
GO

IF OBJECT_ID(N'dbo.Productos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Productos (
        IDProducto     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Productos PRIMARY KEY,
        IDCategoria    INT               NOT NULL CONSTRAINT FK_Productos_Categorias REFERENCES dbo.Categorias (IDCategoria),
        Nombre         NVARCHAR(150)     NOT NULL,
        Descripcion    NVARCHAR(2000)    NULL,
        Activo         BIT               NOT NULL CONSTRAINT DF_Productos_Activo DEFAULT (1),
        CreadoEn       DATETIME2(3)      NOT NULL CONSTRAINT DF_Productos_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn  DATETIME2(3)      NOT NULL CONSTRAINT DF_Productos_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Productos_Nombre CHECK (LEN(TRIM(Nombre)) > 0)
    );

    CREATE INDEX IX_Productos_IDCategoria_Activo ON dbo.Productos (IDCategoria, Activo);
    CREATE INDEX IX_Productos_Nombre ON dbo.Productos (Nombre);
END
GO

IF OBJECT_ID(N'dbo.ProductoImagenes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProductoImagenes (
        IDProductoImagen  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ProductoImagenes PRIMARY KEY,
        IDProducto        INT               NOT NULL CONSTRAINT FK_ProductoImagenes_Productos REFERENCES dbo.Productos (IDProducto),
        Url               NVARCHAR(500)     NOT NULL,
        Orden             INT               NOT NULL CONSTRAINT DF_ProductoImagenes_Orden DEFAULT (0),
        CONSTRAINT UQ_ProductoImagenes_Producto_Orden UNIQUE (IDProducto, Orden),
        CONSTRAINT CK_ProductoImagenes_Url CHECK (Url LIKE N'http%'),
        CONSTRAINT CK_ProductoImagenes_Orden CHECK (Orden >= 0)
    );
END
GO

IF OBJECT_ID(N'dbo.Atributos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Atributos (
        IDAtributo  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Atributos PRIMARY KEY,
        Nombre      NVARCHAR(50)      NOT NULL CONSTRAINT UQ_Atributos_Nombre UNIQUE,
        CONSTRAINT CK_Atributos_Nombre CHECK (LEN(TRIM(Nombre)) > 0)
    );
END
GO

IF OBJECT_ID(N'dbo.AtributoValores', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AtributoValores (
        IDAtributoValor  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AtributoValores PRIMARY KEY,
        IDAtributo       INT               NOT NULL CONSTRAINT FK_AtributoValores_Atributos REFERENCES dbo.Atributos (IDAtributo),
        Valor            NVARCHAR(50)      NOT NULL,
        CONSTRAINT UQ_AtributoValores_Atributo_Valor UNIQUE (IDAtributo, Valor),
        -- Destino de la FK compuesta de VarianteAtributos: garantiza que el valor sea de ese atributo.
        CONSTRAINT UQ_AtributoValores_Atributo_ID UNIQUE (IDAtributo, IDAtributoValor),
        CONSTRAINT CK_AtributoValores_Valor CHECK (LEN(TRIM(Valor)) > 0)
    );
END
GO

IF OBJECT_ID(N'dbo.Variantes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Variantes (
        IDVariante           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Variantes PRIMARY KEY,
        IDProducto           INT               NOT NULL CONSTRAINT FK_Variantes_Productos REFERENCES dbo.Productos (IDProducto),
        SKU                  VARCHAR(50)       NOT NULL CONSTRAINT UQ_Variantes_SKU UNIQUE,
        Precio               DECIMAL(18,2)     NOT NULL,
        ExistenciaFisica     INT               NOT NULL CONSTRAINT DF_Variantes_ExistenciaFisica DEFAULT (0),
        ExistenciaReservada  INT               NOT NULL CONSTRAINT DF_Variantes_ExistenciaReservada DEFAULT (0),
        Activa               BIT               NOT NULL CONSTRAINT DF_Variantes_Activa DEFAULT (1),
        [Version]            ROWVERSION        NOT NULL,
        CreadoEn             DATETIME2(3)      NOT NULL CONSTRAINT DF_Variantes_CreadoEn DEFAULT (SYSUTCDATETIME()),
        ActualizadoEn        DATETIME2(3)      NOT NULL CONSTRAINT DF_Variantes_ActualizadoEn DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Variantes_SKU
            CHECK (SKU COLLATE Latin1_General_BIN2 = UPPER(SKU) COLLATE Latin1_General_BIN2
               AND CHARINDEX(' ', SKU) = 0 AND LEN(SKU) > 0),
        CONSTRAINT CK_Variantes_Precio CHECK (Precio > 0),
        CONSTRAINT CK_Variantes_ExistenciaFisica CHECK (ExistenciaFisica >= 0),
        CONSTRAINT CK_Variantes_ExistenciaReservada CHECK (ExistenciaReservada >= 0),
        CONSTRAINT CK_Variantes_ReservadaMenorFisica CHECK (ExistenciaReservada <= ExistenciaFisica)
    );

    CREATE INDEX IX_Variantes_IDProducto_Activa ON dbo.Variantes (IDProducto, Activa)
        INCLUDE (Precio, ExistenciaFisica, ExistenciaReservada);
END
GO

IF OBJECT_ID(N'dbo.VarianteAtributos', N'U') IS NULL
BEGIN
    -- Tabla puente con PK compuesta: una variante tiene un solo valor por atributo.
    CREATE TABLE dbo.VarianteAtributos (
        IDVariante       INT NOT NULL CONSTRAINT FK_VarianteAtributos_Variantes REFERENCES dbo.Variantes (IDVariante),
        IDAtributo       INT NOT NULL,
        IDAtributoValor  INT NOT NULL,
        CONSTRAINT PK_VarianteAtributos PRIMARY KEY (IDVariante, IDAtributo),
        CONSTRAINT FK_VarianteAtributos_AtributoValores FOREIGN KEY (IDAtributo, IDAtributoValor)
            REFERENCES dbo.AtributoValores (IDAtributo, IDAtributoValor)
    );

    CREATE INDEX IX_VarianteAtributos_IDAtributo_IDAtributoValor
        ON dbo.VarianteAtributos (IDAtributo, IDAtributoValor);
END
GO
