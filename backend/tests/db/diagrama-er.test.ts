import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type sql from 'mssql';
import { conexionAdmin } from '../helpers/db.js';
import { DIR_ER, RAIZ, generarDiagramas, type Diagramas } from '../../scripts/diagrama-er.js';

// El diagrama entidad-relación versionado (database/er) debe coincidir con el esquema real de SQL Server.
// Si falla: `docker compose --profile dev run --rm dev npm --prefix backend run er` y luego `database/er/render.sh`.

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
      expect(diagramas.completo, tabla).toMatch(new RegExp(`\\n {4}${tabla} \\{\\n {8}\\S+ ID\\S+ PK`));
    }
  });

  it('dibuja una relación por cada llave foránea', async () => {
    const fks = (
      await admin.request().query<{ hija: string; padre: string; columnas: string }>(`
        SELECT OBJECT_NAME(fk.parent_object_id) AS hija, OBJECT_NAME(fk.referenced_object_id) AS padre,
               STRING_AGG(COL_NAME(fkc.parent_object_id, fkc.parent_column_id), ', ')
                 WITHIN GROUP (ORDER BY fkc.constraint_column_id) AS columnas
        FROM sys.foreign_keys fk
        JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
        GROUP BY fk.object_id, fk.parent_object_id, fk.referenced_object_id`)
    ).recordset;
    expect(fks.length).toBeGreaterThan(0);
    for (const { hija, padre, columnas } of fks) {
      expect(diagramas.completo).toMatch(new RegExp(`\\n {4}${padre} \\S{6} ${hija} : "${columnas}"`));
    }
  });

  it('marca los montos con su tipo exacto DECIMAL(18,2)', () => {
    expect(diagramas.completo).toMatch(/DECIMAL Total "DECIMAL\(18,2\)/);
  });

  it('los archivos versionados en database/er coinciden con el esquema', async () => {
    expect(await leer(join(DIR_ER, 'ShopCart.mmd'))).toBe(diagramas.completo);
    for (const { archivo, mmd } of diagramas.modulos) {
      expect(await leer(join(DIR_ER, archivo)), archivo).toBe(mmd);
    }
    const versionados = (await readdir(DIR_ER)).filter((f) => f.endsWith('.mmd')).sort();
    expect(versionados).toEqual(['ShopCart.mmd', ...diagramas.modulos.map((m) => m.archivo)].sort());
  });

  it('las imágenes se generaron a partir de los diagramas actuales', async () => {
    const archivos = (await readdir(DIR_ER)).filter((f) => f.endsWith('.mmd')).sort();
    const hash = createHash('sha256');
    for (const archivo of archivos) {
      hash.update(await leer(join(DIR_ER, archivo)));
      const base = archivo.replace(/\.mmd$/, '');
      expect(await readdir(DIR_ER)).toEqual(expect.arrayContaining([`${base}.svg`, `${base}.png`]));
    }
    expect((await leer(join(DIR_ER, 'huella.txt'))).trim()).toBe(hash.digest('hex'));
  });

  it('el diagrama completo se entrega también en PDF', async () => {
    expect(await readdir(DIR_ER)).toContain('ShopCart.pdf');
  });

  it('el README muestra la imagen completa y la de cada módulo', async () => {
    const readme = await leer(join(RAIZ, 'README.md'));
    expect(readme).toContain('database/er/ShopCart.svg');
    expect(readme.indexOf('database/er/ShopCart.pdf')).toBeGreaterThan(-1);
    expect(readme.indexOf('database/er/ShopCart.pdf')).toBeLessThan(readme.indexOf('## Índice'));
    for (const { archivo } of diagramas.modulos) {
      expect(readme).toContain(`database/er/${archivo.replace(/\.mmd$/, '.svg')}`);
    }
  });
});
