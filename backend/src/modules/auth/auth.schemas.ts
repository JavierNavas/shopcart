import { z } from 'zod';

export const correo = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('El correo no es válido').max(254, 'El correo es demasiado largo'));

// FR-001: misma política que el login de VTEX/Cemaco (ADR-16).
export const contrasenaSegura = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128, 'La contraseña es demasiado larga')
  .regex(/[A-ZÁÉÍÓÚÑ]/, 'La contraseña debe incluir al menos una letra mayúscula')
  .regex(/[a-záéíóúñ]/, 'La contraseña debe incluir al menos una letra minúscula')
  .regex(/[0-9]/, 'La contraseña debe incluir al menos un número');

export const nombre = z.string().trim().min(1, 'Es obligatorio').max(100, 'Máximo 100 caracteres');

export const registroBody = z.object({
  correo,
  contrasena: contrasenaSegura,
  nombres: nombre,
  apellidos: nombre,
  telefono: z
    .string()
    .trim()
    .regex(/^[0-9]{8,15}$/, 'Teléfono de 8 a 15 dígitos')
    .optional(),
});

export const loginBody = z.object({
  correo: z.string().trim().toLowerCase().max(254),
  contrasena: z.string().min(1, 'Es obligatoria').max(128),
});

export type RegistroBody = z.infer<typeof registroBody>;
export type LoginBody = z.infer<typeof loginBody>;
