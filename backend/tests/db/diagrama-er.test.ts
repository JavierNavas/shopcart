import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin } from '../helpers/db.js';
import { DIR_ER, RAIZ, generarDiagramas, type Diagramas } from '../../scripts/diagrama-er.js';

// El diagrama entidad-relación versionado (database/er) debe coincidir con el esquema real de SQL Server.
// Si falla: `database/er/generar.sh` (con la base levantada) y commitear database/er + README.md.

let admin: sql.ConnectionPool;
let diagramas: Diagramas;

async function leer(ruta: string): Promise<string> {
  return readFile(ruta, 'utf8');
}

beforeAll(async () => {
  admin = await conexionAdmin();
  diagramas = await generarDiagramas(admin);
});

describe('diagrama entidad-relación', () => {
  it('incluye todas las tablas del modelo con su llave primaria', async () => {
    const tablas = (
      await admin.request().query<{ name: string }>("SELECT name FROM sys.tables WHERE name <> 'SchemaVersiones'")
    ).recordset.map((t) => t.name);
    expect(tablas.length).toBeGreaterThan(0);
    for (const tabla of tablas) {
      expect(diagramas.completo, tabla).toMatch(
        new RegExp(`\\n {4}${tabla} \\[label=<[^\\n]*<b>${tabla}</b>[^\\n]*<b>PK`),
      );
    }
  });

  it('dibuja una relación por cada llave foránea, de la columna FK a la columna referenciada', async () => {
    const fks = (
      await admin.request().query<{ hija: string; padre: string; columna: string; referenciada: string }>(`
        SELECT OBJECT_NAME(fk.parent_object_id) AS hija, OBJECT_NAME(fk.referenced_object_id) AS padre,
               COL_NAME(fkc.parent_object_id, fkc.parent_column_id) AS columna,
               COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS referenciada
        FROM sys.foreign_keys fk
        JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
        WHERE fkc.constraint_column_id = 1`)
    ).recordset;
    expect(fks.length).toBeGreaterThan(0);
    for (const { hija, padre, columna, referenciada } of fks) {
      expect(diagramas.completo).toContain(`\n  ${hija}:${columna} -> ${padre}:${referenciada} [`);
    }
  });

  it('cada relación lleva el color del módulo de la tabla que tiene la FK', () => {
    // Pedidos (módulo 007) usa el encabezado #e65100; Carritos (006) usa #00838f.
    expect(diagramas.completo).toMatch(/\n {2}Pedidos:IDCheckout -> Checkouts:IDCheckout \[[^\n]*color="#e65100"/);
    expect(diagramas.completo).toMatch(/\n {2}Carritos:IDCupon -> Cupones:IDCupon \[[^\n]*color="#00838f"/);
  });

  it('las relaciones hacia Usuarios van en gris tenue y no deciden la posición de las tablas', () => {
    const haciaUsuarios = diagramas.completo.split('\n').filter((l) => / -> Usuarios:/.test(l));
    expect(haciaUsuarios.length).toBeGreaterThan(0);
    for (const linea of haciaUsuarios) {
      expect(linea).toContain('color="#9aa0a6"');
      expect(linea).toContain('constraint=false');
    }
  });

  it('muestra los montos con su tipo exacto DECIMAL(18,2)', () => {
    expect(diagramas.completo).toMatch(/port="Total"[^\n]*DECIMAL\(18,2\)/);
  });

  it('los archivos versionados en database/er coinciden con el esquema', async () => {
    expect(await leer(join(DIR_ER, 'ShopCart.dot'))).toBe(diagramas.completo);
    for (const { archivo, dot } of diagramas.modulos) {
      expect(await leer(join(DIR_ER, archivo)), archivo).toBe(dot);
    }
    const versionados = (await readdir(DIR_ER)).filter((f) => f.endsWith('.dot')).sort();
    expect(versionados).toEqual(['ShopCart.dot', ...diagramas.modulos.map((m) => m.archivo)].sort());
  });

  it('las imágenes (SVG y el PDF completo) se generaron a partir de los diagramas actuales', async () => {
    const contenido = await readdir(DIR_ER);
    const fuentes = contenido.filter((f) => f.endsWith('.dot')).sort();
    const hash = createHash('sha256');
    for (const archivo of fuentes) {
      hash.update(await leer(join(DIR_ER, archivo)));
      expect(contenido).toContain(archivo.replace(/\.dot$/, '.svg'));
    }
    expect(contenido).toContain('ShopCart.pdf');
    expect(contenido.filter((f) => /\.(mmd|png)$/.test(f))).toEqual([]);
    expect((await leer(join(DIR_ER, 'huella.txt'))).trim()).toBe(hash.digest('hex'));
  });

  it('el README enlaza el PDF al inicio y muestra la imagen completa y la de cada módulo', async () => {
    const readme = await leer(join(RAIZ, 'README.md'));
    expect(readme.indexOf('database/er/ShopCart.pdf')).toBeGreaterThan(-1);
    expect(readme.indexOf('database/er/ShopCart.pdf')).toBeLessThan(readme.indexOf('## Índice'));
    expect(readme).toContain('database/er/ShopCart.svg');
    for (const { archivo } of diagramas.modulos) {
      expect(readme).toContain(`database/er/${archivo.replace(/\.dot$/, '.svg')}`);
    }
  });
});
