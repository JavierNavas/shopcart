import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';

// Genera el diagrama entidad-relación (Mermaid) leyendo el catálogo de SQL Server, no a mano.
// Los módulos salen de los scripts database/scripts/NNN_Tablas_<Modulo>.sql que crean cada tabla.
// Uso: database/er/generar.sh (escribe los .mmd y el bloque del README, y luego dibuja SVG y PNG).

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DIR_ER = join(RAIZ, 'database', 'er');
const DIR_SCRIPTS = join(RAIZ, 'database', 'scripts');
const README = join(RAIZ, 'README.md');
const INICIO = '<!-- ER:INICIO (generado por database/er/generar.sh; no editar a mano) -->';
const FIN = '<!-- ER:FIN -->';
const ENCABEZADO = '%% Generado desde el esquema de SQL Server (database/er/generar.sh). No editar a mano.';
const SIN_MODULO = { numero: '999', nombre: 'Otros' };

interface Columna {
  tabla: string;
  columna: string;
  tipo: string;
  max_length: number;
  precision: number;
  scale: number;
  is_nullable: boolean;
  is_identity: boolean;
  is_computed: boolean;
  defecto: string | null;
}

interface Indice {
  tabla: string;
  indice: string;
  is_primary_key: boolean;
  has_filter: boolean;
  columnas: string;
}

interface LlaveForanea {
  hija: string;
  padre: string;
  columnas: string;
  nulable: boolean;
}

interface Modulo {
  numero: string;
  nombre: string;
  tablas: string[];
}

export interface Diagramas {
  completo: string;
  modulos: { archivo: string; nombre: string; tablas: string[]; mmd: string }[];
  readme: string;
}

async function consultar<T>(pool: sql.ConnectionPool, consulta: string): Promise<T[]> {
  return (await pool.request().query<T>(consulta)).recordset;
}

async function leerCatalogo(pool: sql.ConnectionPool) {
  const columnas = await consultar<Columna>(pool, `
    SELECT t.name AS tabla, c.name AS columna, ty.name AS tipo, c.max_length, c.precision, c.scale,
           c.is_nullable, c.is_identity, c.is_computed, dc.definition AS defecto
    FROM sys.tables t
    JOIN sys.columns c ON c.object_id = t.object_id
    JOIN sys.types ty ON ty.user_type_id = c.user_type_id
    LEFT JOIN sys.default_constraints dc ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE t.name <> 'SchemaVersiones'
    ORDER BY t.name, c.column_id`);
  const indices = await consultar<Indice>(pool, `
    SELECT t.name AS tabla, i.name AS indice, i.is_primary_key, i.has_filter,
           STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS columnas
    FROM sys.indexes i
    JOIN sys.tables t ON t.object_id = i.object_id
    JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
    JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.is_unique = 1 AND t.name <> 'SchemaVersiones'
    GROUP BY t.name, i.name, i.is_primary_key, i.has_filter
    ORDER BY t.name, i.name`);
  const foraneas = await consultar<LlaveForanea>(pool, `
    SELECT OBJECT_NAME(fk.parent_object_id) AS hija, OBJECT_NAME(fk.referenced_object_id) AS padre,
           STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY fkc.constraint_column_id) AS columnas,
           CAST(MAX(CAST(c.is_nullable AS INT)) AS BIT) AS nulable
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    GROUP BY fk.name, fk.parent_object_id, fk.referenced_object_id
    ORDER BY hija, columnas`);
  return { columnas, indices, foraneas };
}

/** Módulo de cada tabla según el script NNN_Tablas_<Modulo>.sql que la crea (en el orden de los scripts). */
async function leerModulos(tablas: Set<string>): Promise<Modulo[]> {
  const modulos: Modulo[] = [];
  const asignadas = new Set<string>();
  for (const archivo of (await readdir(DIR_SCRIPTS)).sort()) {
    const coincidencia = /^(\d{3})_Tablas_(\w+)\.sql$/.exec(archivo);
    if (!coincidencia?.[1] || !coincidencia[2]) continue;
    const texto = await readFile(join(DIR_SCRIPTS, archivo), 'utf8');
    const creadas = [...texto.matchAll(/CREATE TABLE (?:dbo\.)?\[?(\w+)\]?/g)]
      .map((m) => m[1] ?? '')
      .filter((t) => tablas.has(t) && !asignadas.has(t));
    creadas.forEach((t) => asignadas.add(t));
    if (creadas.length) modulos.push({ numero: coincidencia[1], nombre: coincidencia[2], tablas: creadas });
  }
  const resto = [...tablas].filter((t) => !asignadas.has(t)).sort();
  if (resto.length) modulos.push({ ...SIN_MODULO, tablas: resto });
  return modulos;
}

function tipoSql(c: Columna): { tipo: string; detalle?: string } {
  const nombre = c.tipo.toUpperCase();
  if (nombre === 'TIMESTAMP') return { tipo: 'ROWVERSION' };
  if (['DECIMAL', 'NUMERIC'].includes(nombre)) {
    // Mermaid no admite comas en el tipo: la precisión completa va en el comentario.
    return { tipo: nombre, detalle: `${nombre}(${c.precision},${c.scale})` };
  }
  if (['VARCHAR', 'CHAR', 'VARBINARY', 'BINARY', 'NVARCHAR', 'NCHAR'].includes(nombre)) {
    const largo = c.max_length === -1 ? 'MAX' : nombre.startsWith('N') ? c.max_length / 2 : c.max_length;
    return { tipo: `${nombre}(${largo})` };
  }
  if (['DATETIME2', 'DATETIMEOFFSET', 'TIME'].includes(nombre)) return { tipo: `${nombre}(${c.scale})` };
  return { tipo: nombre };
}

function sinParentesis(definicion: string): string {
  let texto = definicion.trim();
  while (texto.startsWith('(') && texto.endsWith(')')) texto = texto.slice(1, -1);
  return texto.replaceAll('"', "'");
}

function construir(
  columnas: Columna[],
  indices: Indice[],
  foraneas: LlaveForanea[],
): { entidad: (tabla: string, conColumnas: boolean) => string; relacion: (fk: LlaveForanea) => string } {
  const unicas = indices.filter((i) => !i.is_primary_key);
  const enPk = new Set(indices.filter((i) => i.is_primary_key).flatMap((i) => i.columnas.split(',').map((c) => `${i.tabla}.${c}`)));
  const enFk = new Set(foraneas.flatMap((f) => f.columnas.split(',').map((c) => `${f.hija}.${c}`)));

  function atributo(c: Columna): string {
    const clave = `${c.tabla}.${c.columna}`;
    const propias = unicas.filter((i) => i.tabla === c.tabla && i.columnas.split(',').includes(c.columna));
    const llaves = [
      enPk.has(clave) && 'PK',
      enFk.has(clave) && 'FK',
      propias.some((i) => i.columnas === c.columna && !i.has_filter) && 'UK',
    ].filter(Boolean);
    const { tipo, detalle } = tipoSql(c);
    const notas = [
      detalle,
      c.is_nullable && 'NULL',
      c.is_identity && 'IDENTITY',
      c.is_computed && 'calculada',
      c.defecto && `DEFAULT ${sinParentesis(c.defecto)}`,
      ...propias
        .filter((i) => i.columnas !== c.columna || i.has_filter)
        .map((i) => `único ${i.has_filter ? 'filtrado ' : ''}(${i.columnas.split(',').join(', ')})`),
    ].filter(Boolean);
    const partes = [tipo, c.columna, llaves.join(', '), notas.length ? `"${notas.join(' · ')}"` : ''];
    return `        ${partes.filter(Boolean).join(' ')}`;
  }

  function entidad(tabla: string, conColumnas: boolean): string {
    if (!conColumnas) return `    ${tabla}`;
    const propias = columnas.filter((c) => c.tabla === tabla).map(atributo);
    return [`    ${tabla} {`, ...propias, '    }'].join('\n');
  }

  function relacion(fk: LlaveForanea): string {
    const padre = fk.nulable ? '|o' : '||';
    const unoAUno = indices.some((i) => i.tabla === fk.hija && i.columnas === fk.columnas && !i.has_filter);
    const hija = unoAUno ? 'o|' : 'o{';
    return `    ${fk.padre} ${padre}--${hija} ${fk.hija} : "${fk.columnas.split(',').join(', ')}"`;
  }

  return { entidad, relacion };
}

function documento(titulo: string, cuerpo: string[]): string {
  return ['---', `title: ${titulo}`, '---', ENCABEZADO, 'erDiagram', ...cuerpo, ''].join('\n');
}

export async function generarDiagramas(pool: sql.ConnectionPool): Promise<Diagramas> {
  const { columnas, indices, foraneas } = await leerCatalogo(pool);
  const modulos = await leerModulos(new Set(columnas.map((c) => c.tabla)));
  const orden = modulos.flatMap((m) => m.tablas);
  const posicion = (t: string) => orden.indexOf(t);
  const fks = [...foraneas].sort((a, b) => posicion(a.hija) - posicion(b.hija) || posicion(a.padre) - posicion(b.padre));
  const { entidad, relacion } = construir(columnas, indices, fks);

  const completo = documento('ShopCart — modelo entidad-relación completo', [
    ...orden.map((t) => entidad(t, true)),
    ...fks.map(relacion),
  ]);

  const porModulo = modulos.map((m) => {
    const propias = new Set(m.tablas);
    const relacionadas = fks.filter((f) => propias.has(f.hija) || propias.has(f.padre));
    const vecinas = [...new Set(relacionadas.flatMap((f) => [f.hija, f.padre]))]
      .filter((t) => !propias.has(t))
      .sort((a, b) => posicion(a) - posicion(b));
    const mmd = documento(`ShopCart — ${m.nombre}`, [
      ...m.tablas.map((t) => entidad(t, true)),
      ...vecinas.map((t) => entidad(t, false)),
      ...relacionadas.map(relacion),
    ]);
    return { archivo: `${m.numero}_${m.nombre}.mmd`, nombre: m.nombre, tablas: m.tablas, mmd };
  });

  const readme = [
    INICIO,
    `**${orden.length} tablas, ${columnas.length} columnas y ${foraneas.length} llaves foráneas**, dibujadas a partir del`,
    'catálogo de SQL Server (no a mano). Clic en la imagen para abrirla en SVG y ampliarla sin perder calidad.',
    '',
    '[![Modelo entidad-relación completo de ShopCart](database/er/ShopCart.svg)](database/er/ShopCart.svg)',
    '',
    'Descargas: [SVG](database/er/ShopCart.svg) · [PNG alta resolución](database/er/ShopCart.png) ·',
    '[fuente Mermaid](database/er/ShopCart.mmd).',
    '',
    '**Cómo leerlo:** `PK` llave primaria · `FK` llave foránea · `UK` valor único · `NULL` acepta nulos',
    '(si no lo dice, es `NOT NULL`) · `DEFAULT` valor por defecto · `único (A, B)` restricción única compuesta.',
    'En las líneas, `||` = exactamente uno, `|o` = cero o uno, `o{` = cero o muchos; la etiqueta es la columna',
    'de la llave foránea.',
    '',
    '#### Por módulo',
    '',
    'Cada imagen muestra las tablas del módulo con sus columnas y, sin columnas, las tablas de otros',
    'módulos con las que se relaciona.',
    '',
    ...porModulo.flatMap((m) => {
      const svg = `database/er/${m.archivo.replace(/\.mmd$/, '.svg')}`;
      return [
        `<details><summary><b>${m.nombre}</b> — ${m.tablas.join(', ')}</summary>`,
        '',
        `[![Módulo ${m.nombre}](${svg})](${svg})`,
        '',
        '</details>',
        '',
      ];
    }),
    FIN,
  ].join('\n');

  return { completo, modulos: porModulo, readme };
}

async function escribir(d: Diagramas): Promise<void> {
  const vigentes = new Set(['ShopCart.mmd', ...d.modulos.map((m) => m.archivo)]);
  // Borra los diagramas (y sus imágenes) de módulos que ya no existen.
  for (const archivo of await readdir(DIR_ER)) {
    const base = archivo.replace(/\.(mmd|svg|png)$/, '.mmd');
    if (/\.(mmd|svg|png)$/.test(archivo) && !vigentes.has(base)) await rm(join(DIR_ER, archivo));
  }
  await writeFile(join(DIR_ER, 'ShopCart.mmd'), d.completo);
  for (const m of d.modulos) await writeFile(join(DIR_ER, m.archivo), m.mmd);

  const readme = await readFile(README, 'utf8');
  const inicio = readme.indexOf(INICIO);
  const fin = readme.indexOf(FIN);
  if (inicio === -1 || fin === -1) throw new Error(`README.md no tiene los marcadores ${INICIO} … ${FIN}`);
  await writeFile(README, readme.slice(0, inicio) + d.readme + readme.slice(fin + FIN.length));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pool = await new sql.ConnectionPool({
    server: process.env.DB_HOST ?? 'db',
    port: Number(process.env.DB_PORT ?? 1433),
    database: process.env.DB_NAME ?? 'ShopCart',
    user: 'sa',
    password: process.env.MSSQL_SA_PASSWORD ?? '',
    options: { encrypt: true, trustServerCertificate: true },
  }).connect();
  try {
    const diagramas = await generarDiagramas(pool);
    await escribir(diagramas);
    console.log(`Diagrama ER: ShopCart.mmd + ${diagramas.modulos.length} módulos en database/er`);
  } finally {
    await pool.close();
  }
}
