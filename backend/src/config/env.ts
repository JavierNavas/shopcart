import { z } from 'zod';

// Configuración validada al arrancar: si falta una variable, el proceso falla con un mensaje claro.
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.url(),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(1433),
  DB_NAME: z.string().min(1),
  DB_APP_USER: z.string().min(1),
  DB_APP_PASSWORD: z.string().min(1),
  // SQL Server en Docker usa un certificado autofirmado; con uno real se pone "false".
  DB_TRUST_SERVER_CERTIFICATE: z.stringbool().default(true),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  // Segundos en que se acepta la cookie anterior si la respuesta del refresh se perdió.
  REFRESH_GRACIA_SEGUNDOS: z.coerce.number().int().min(0).max(60).default(10),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(10),
  // Seguro por defecto. Solo se apaga para correr por http en local: Safari rechaza ahí una cookie Secure.
  COOKIE_SECURE: z.stringbool().default(true),
});

export type Env = z.infer<typeof esquema>;

function cargar(): Env {
  const resultado = esquema.safeParse(process.env);
  if (!resultado.success) {
    const detalle = resultado.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuración inválida:\n${detalle}`);
  }
  return resultado.data;
}

export const env = cargar();
