import { randomBytes, randomUUID } from 'node:crypto';
import sql from 'mssql';

// Fábricas de datos para tests. Cada test usa datos únicos, así no hay que limpiar la base
// entre tests (la bitácora es inmutable) y las suites son independientes.

export function sufijo(): string {
  return randomBytes(5).toString('hex');
}

export function correoUnico(prefijo = 'usuario'): string {
  return `${prefijo}.${sufijo()}@prueba.gt`;
}

/** Hash argon2id con formato válido; los tests de BD no verifican contraseñas. */
export function hashFalso(): string {
  return '$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaGhhc2hoYXNoaGFzaGhhc2g';
}

export function hashToken(): Buffer {
  return randomBytes(32);
}

export { randomUUID };

export type CodigoRol = 'CLIENTE' | 'OPERADOR' | 'ADMIN';

/** Inserta un usuario directamente con la conexión admin (solo para preparar datos). */
export async function crearUsuarioDirecto(
  admin: sql.ConnectionPool,
  opciones: { rol?: CodigoRol; activo?: boolean; correo?: string } = {},
): Promise<{ idUsuario: number; correo: string }> {
  const correo = opciones.correo ?? correoUnico(opciones.rol?.toLowerCase());
  const resultado = await admin
    .request()
    .input('Correo', sql.NVarChar(254), correo)
    .input('Hash', sql.VarChar(255), hashFalso())
    .input('Rol', sql.VarChar(20), opciones.rol ?? 'CLIENTE')
    .input('Activo', sql.Bit, opciones.activo ?? true)
    .query<{ IDUsuario: number }>(`
      INSERT INTO dbo.Usuarios (IDRol, Correo, HashContrasena, Nombres, Apellidos, Activo)
      OUTPUT inserted.IDUsuario
      SELECT IDRol, @Correo, @Hash, N'Prueba', N'Usuario', @Activo
      FROM dbo.Roles WHERE Codigo = @Rol;`);
  const fila = resultado.recordset[0];
  if (!fila) throw new Error(`Rol inexistente: ${opciones.rol}`);
  return { idUsuario: fila.IDUsuario, correo };
}
