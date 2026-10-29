import { z } from 'zod';

const obligatorio = (max: number, mensaje: string) =>
  z.string(mensaje).trim().min(1, mensaje).max(max, `Máximo ${max} caracteres`);
const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .nullish()
    .transform((v) => v || null);

export const direccionBody = z.object({
  nombreRecibe: obligatorio(150, 'Indique el nombre de quien recibe'),
  linea1: obligatorio(200, 'Indique la dirección'),
  linea2: opcional(200),
  zona: z
    .number('Debe ser un número')
    .int('Debe ser un entero')
    .min(1, 'Zona de 1 a 25')
    .max(25, 'Zona de 1 a 25')
    .nullish(),
  municipio: obligatorio(80, 'Indique el municipio'),
  departamento: obligatorio(50, 'Indique el departamento'),
  telefono: z
    .string('Indique un teléfono')
    .trim()
    .regex(/^[0-9][0-9 +-]{7,19}$/, 'El teléfono debe tener al menos 8 dígitos'),
  referencias: opcional(250),
});

export type DireccionBody = z.infer<typeof direccionBody>;
