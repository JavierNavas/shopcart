-- Usuarios de prueba (solo base ShopCart, nunca ShopCart_Test). Contraseñas en el README:
--   admin@shopcart.gt / Admin1234 · operador@shopcart.gt / Operador1234 · cliente1|cliente2@shopcart.gt / Cliente1234
-- Los hashes son argon2id (m=19456, t=2, p=1), los mismos parámetros que usa el API.
SET NOCOUNT ON;
GO

MERGE dbo.Usuarios AS destino
USING (
    SELECT s.Correo, r.IDRol, s.HashContrasena, s.Nombres, s.Apellidos
    FROM (VALUES
        (N'admin@shopcart.gt',    'ADMIN',    '$argon2id$v=19$m=19456,p=1,t=2$MUwVLjkE/MujD2qYXIXeEQ$qwVVWdCazxMddUKl7xpOXbfhI9/4C6uH2AciDKWVIhk', N'Admin',    N'ShopCart'),
        (N'operador@shopcart.gt', 'OPERADOR', '$argon2id$v=19$m=19456,p=1,t=2$os9gkwHfegTrjJ2ICUd72A$6edlZcxB77AkRg5BqdEukzahp3BE5wV1PxmM0y2zrww', N'Olga',     N'Operadora'),
        (N'cliente1@shopcart.gt', 'CLIENTE',  '$argon2id$v=19$m=19456,p=1,t=2$/Qam6TXWhi6N1nWGWcaKxA$5PowaYqb+cYPHKUYYttwdr1LwIyYo1Gp8dzrSsIEn90', N'Carlos',   N'López'),
        (N'cliente2@shopcart.gt', 'CLIENTE',  '$argon2id$v=19$m=19456,p=1,t=2$/Qam6TXWhi6N1nWGWcaKxA$5PowaYqb+cYPHKUYYttwdr1LwIyYo1Gp8dzrSsIEn90', N'María',    N'García')
    ) AS s (Correo, CodigoRol, HashContrasena, Nombres, Apellidos)
    JOIN dbo.Roles AS r ON r.Codigo = s.CodigoRol
) AS origen
ON destino.Correo = origen.Correo
WHEN NOT MATCHED THEN
    INSERT (IDRol, Correo, HashContrasena, Nombres, Apellidos)
    VALUES (origen.IDRol, origen.Correo, origen.HashContrasena, origen.Nombres, origen.Apellidos);
GO
