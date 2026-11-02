import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sql from 'mssql';

// Genera el diagrama entidad-relación (Graphviz) leyendo el catálogo de SQL Server, no a mano.
// Los módulos salen de los scripts database/scripts/NNN_Tablas_<Modulo>.sql que crean cada tabla.
// Uso: database/er/generar.sh (escribe los .dot y el bloque del README, y luego dibuja SVG y PDF).

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DIR_ER = join(RAIZ, 'database', 'er');
const DIR_SCRIPTS = join(RAIZ, 'database', 'scripts');
const README = join(RAIZ, 'README.md');
const INICIO = '<!-- ER:INICIO (generado por database/er/generar.sh; no editar a mano) -->';
const FIN = '<!-- ER:FIN -->';
const ENCABEZADO = '// Generado desde el esquema de SQL Server (database/er/generar.sh). No editar a mano.';
const SIN_MODULO = { numero: '999', nombre: 'Otros' };
// Casi todas las tablas guardan quién hizo la operación: esas líneas van tenues y no acomodan el dibujo.
const TABLA_AUDITORIA = 'Usuarios';
const COLOR_AUDITORIA = '#9aa0a6';
// Color de fondo y de encabezado de cada módulo (se repiten si hay más módulos que colores).
const COLORES = [
  ['#e8f0fe', '#1a73e8'],
  ['#fef7e0', '#e37400'],
  ['#e6f4ea', '#188038'],
  ['#fce8e6', '#c5221f'],
  ['#f3e8fd', '#8430ce'],
  ['#e0f7fa', '#00838f'],
  ['#fff3e0', '#e65100'],
  ['#ede7f6', '#5e35b1'],
  ['#f1f8e9', '#558b2f'],
] as const;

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
  referenciadas: string;
  nulable: boolean;
}

interface Modulo {
  numero: string;
  nombre: string;
  tablas: string[];
}

export interface Diagramas {
  completo: string;
  modulos: { archivo: string; nombre: string; tablas: string[]; dot: string }[];
  readme: string;
}

async function consultar<T>(pool: sql.ConnectionPool, consulta: string): Promise<T[]> {
  return (await pool.request().query<T>(consulta)).recordset;
}

async function leerCatalogo(pool: sql.ConnectionPool) {
  const columnas = await consultar<Columna>(
    pool,
    `
    SELECT t.name AS tabla, c.name AS columna, ty.name AS tipo, c.max_length, c.precision, c.scale,
           c.is_nullable, c.is_identity, c.is_computed, dc.definition AS defecto
    FROM sys.tables t
    JOIN sys.columns c ON c.object_id = t.object_id
    JOIN sys.types ty ON ty.user_type_id = c.user_type_id
    LEFT JOIN sys.default_constraints dc ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE t.name <> 'SchemaVersiones'
    ORDER BY t.name, c.column_id`,
  );
  const indices = await consultar<Indice>(
    pool,
    `
    SELECT t.name AS tabla, i.name AS indice, i.is_primary_key, i.has_filter,
           STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY ic.key_ordinal) AS columnas
    FROM sys.indexes i
    JOIN sys.tables t ON t.object_id = i.object_id
    JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
    JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.is_unique = 1 AND t.name <> 'SchemaVersiones'
    GROUP BY t.name, i.name, i.is_primary_key, i.has_filter
    ORDER BY t.name, i.name`,
  );
  const foraneas = await consultar<LlaveForanea>(
    pool,
    `
    SELECT OBJECT_NAME(fk.parent_object_id) AS hija, OBJECT_NAME(fk.referenced_object_id) AS padre,
           STRING_AGG(c.name, ',') WITHIN GROUP (ORDER BY fkc.constraint_column_id) AS columnas,
           STRING_AGG(r.name, ',') WITHIN GROUP (ORDER BY fkc.constraint_column_id) AS referenciadas,
           CAST(MAX(CAST(c.is_nullable AS INT)) AS BIT) AS nulable
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    JOIN sys.columns r ON r.object_id = fkc.referenced_object_id AND r.column_id = fkc.referenced_column_id
    GROUP BY fk.name, fk.parent_object_id, fk.referenced_object_id
    ORDER BY hija, columnas`,
  );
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

function tipoSql(c: Columna): string {
  const nombre = c.tipo.toUpperCase();
  if (nombre === 'TIMESTAMP') return 'ROWVERSION';
  if (['DECIMAL', 'NUMERIC'].includes(nombre)) return `${nombre}(${c.precision},${c.scale})`;
  if (['VARCHAR', 'CHAR', 'VARBINARY', 'BINARY', 'NVARCHAR', 'NCHAR'].includes(nombre)) {
    const largo = c.max_length === -1 ? 'MAX' : nombre.startsWith('N') ? c.max_length / 2 : c.max_length;
    return `${nombre}(${largo})`;
  }
  if (['DATETIME2', 'DATETIMEOFFSET', 'TIME'].includes(nombre)) return `${nombre}(${c.scale})`;
  return nombre;
}

function sinParentesis(definicion: string): string {
  let texto = definicion.trim();
  while (texto.startsWith('(') && texto.endsWith(')')) texto = texto.slice(1, -1);
  return texto;
}

function escapar(texto: string): string {
  return texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function construir(
  columnas: Columna[],
  indices: Indice[],
  foraneas: LlaveForanea[],
  colorDe: (tabla: string) => string,
) {
  const unicas = indices.filter((i) => !i.is_primary_key);
  const enPk = new Set(
    indices.filter((i) => i.is_primary_key).flatMap((i) => i.columnas.split(',').map((c) => `${i.tabla}.${c}`)),
  );
  const enFk = new Set(foraneas.flatMap((f) => f.columnas.split(',').map((c) => `${f.hija}.${c}`)));

  function fila(c: Columna): string {
    const clave = `${c.tabla}.${c.columna}`;
    const propias = unicas.filter((i) => i.tabla === c.tabla && i.columnas.split(',').includes(c.columna));
    const llaves = [
      enPk.has(clave) && 'PK',
      enFk.has(clave) && 'FK',
      propias.some((i) => i.columnas === c.columna && !i.has_filter) && 'UK',
    ].filter(Boolean);
    const notas = [
      c.is_nullable && 'NULL',
      c.is_identity && 'IDENTITY',
      c.is_computed && 'calculada',
      c.defecto && `DEFAULT ${sinParentesis(c.defecto)}`,
      ...propias
        .filter((i) => i.columnas !== c.columna || i.has_filter)
        .map((i) => `único ${i.has_filter ? 'filtrado ' : ''}(${i.columnas.split(',').join(', ')})`),
    ].filter((n): n is string => Boolean(n));
    const nombre = enPk.has(clave) ? `<b>${c.columna}</b>` : enFk.has(clave) ? `<i>${c.columna}</i>` : c.columna;
    const celdas = [
      `<td port="${c.columna}" align="left">${nombre}</td>`,
      `<td align="left"><font color="#5f6368">${tipoSql(c)}</font></td>`,
      llaves.length ? `<td align="left"><font color="#1a73e8"><b>${llaves.join(', ')}</b></font></td>` : '<td></td>',
      notas.length
        ? `<td align="left"><font color="#80868b" point-size="10">${escapar(notas.join(' · '))}</font></td>`
        : '<td></td>',
    ];
    return `<tr>${celdas.join('')}</tr>`;
  }

  function tabla(nombre: string, cabecera: string, sangria: string): string {
    const filas = columnas.filter((c) => c.tabla === nombre).map(fila);
    const titulo = `<tr><td colspan="4" bgcolor="${cabecera}"><font color="white" point-size="14"><b>${nombre}</b></font></td></tr>`;
    return `${sangria}${nombre} [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="4" bgcolor="white">${titulo}${filas.join('')}</table>>];`;
  }

  /** Tabla de otro módulo: solo el nombre, en gris. */
  function vecina(nombre: string): string {
    return `  ${nombre} [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="6" bgcolor="#f1f3f4"><tr><td><font color="#5f6368"><b>${nombre}</b></font></td></tr></table>>];`;
  }

  /**
   * Línea de la columna FK a la columna referenciada: pata de gallo = muchos; punteada = FK opcional (NULL).
   * Lleva el color del módulo de la tabla hija, salvo las de auditoría hacia Usuarios (gris, sin peso en el dibujo).
   */
  function relacion(fk: LlaveForanea, conPuerto: (t: string) => boolean): string {
    const unoAUno = indices.some((i) => i.tabla === fk.hija && i.columnas === fk.columnas && !i.has_filter);
    const origen = conPuerto(fk.hija) ? `${fk.hija}:${fk.columnas.split(',')[0]}` : fk.hija;
    const destino = conPuerto(fk.padre) ? `${fk.padre}:${fk.referenciadas.split(',')[0]}` : fk.padre;
    const auditoria = fk.padre === TABLA_AUDITORIA;
    const atributos = [
      `arrowtail=${unoAUno ? 'teeodot' : 'crowodot'}`,
      `arrowhead=${fk.nulable ? 'teeodot' : 'teetee'}`,
      `style=${fk.nulable ? 'dashed' : 'solid'}`,
      `color="${auditoria ? COLOR_AUDITORIA : colorDe(fk.hija)}"`,
      ...(auditoria ? ['penwidth=0.8', 'constraint=false'] : []),
      `tooltip="${fk.hija}(${fk.columnas}) → ${fk.padre}(${fk.referenciadas})"`,
    ];
    return `  ${origen} -> ${destino} [${atributos.join(', ')}];`;
  }

  return { tabla, vecina, relacion };
}

function documento(titulo: string, cuerpo: string[]): string {
  return [
    ENCABEZADO,
    'digraph ER {',
    `  graph [label=<<b>${titulo}</b>>, labelloc=t, fontsize=28, fontname="DejaVu Sans", rankdir=LR, nodesep=0.5, ranksep=1.2, pad=0.5, bgcolor=white];`,
    '  node [shape=plain, fontname="DejaVu Sans", fontsize=12];',
    '  edge [color="#5f6368", arrowsize=0.9, penwidth=1.2, dir=both];',
    ...cuerpo,
    '}',
    '',
  ].join('\n');
}

export async function generarDiagramas(pool: sql.ConnectionPool): Promise<Diagramas> {
  const { columnas, indices, foraneas } = await leerCatalogo(pool);
  const modulos = await leerModulos(new Set(columnas.map((c) => c.tabla)));
  const orden = modulos.flatMap((m) => m.tablas);
  const posicion = (t: string) => orden.indexOf(t);
  const fks = [...foraneas].sort(
    (a, b) => posicion(a.hija) - posicion(b.hija) || posicion(a.padre) - posicion(b.padre),
  );
  const colores = (i: number) => COLORES[i % COLORES.length] ?? COLORES[0];
  const cabeceraDe = new Map(modulos.flatMap((m, i) => m.tablas.map((t) => [t, colores(i)[1]] as const)));
  const { tabla, vecina, relacion } = construir(columnas, indices, fks, (t) => cabeceraDe.get(t) ?? '#5f6368');

  function grupo(m: Modulo, i: number): string[] {
    const [fondo, cabecera] = colores(i);
    return [
      `  subgraph cluster_${m.numero} {`,
      `    label=<<b>${m.nombre}</b>>; fontsize=22; style="rounded,filled"; fillcolor="${fondo}"; color="${cabecera}"; penwidth=2;`,
      ...m.tablas.map((t) => tabla(t, cabecera, '    ')),
      '  }',
    ];
  }

  const completo = documento('ShopCart — modelo entidad-relación', [
    ...modulos.flatMap(grupo),
    ...fks.map((f) => relacion(f, () => true)),
  ]);

  const porModulo = modulos.map((m, i) => {
    const propias = new Set(m.tablas);
    const relacionadas = fks.filter((f) => propias.has(f.hija) || propias.has(f.padre));
    const vecinas = [...new Set(relacionadas.flatMap((f) => [f.hija, f.padre]))]
      .filter((t) => !propias.has(t))
      .sort((a, b) => posicion(a) - posicion(b));
    const dot = documento(`ShopCart — ${m.nombre}`, [
      ...grupo(m, i),
      ...vecinas.map(vecina),
      ...relacionadas.map((f) => relacion(f, (t) => propias.has(t))),
    ]);
    return { archivo: `${m.numero}_${m.nombre}.dot`, nombre: m.nombre, tablas: m.tablas, dot };
  });

  const readme = [
    INICIO,
    `**${orden.length} tablas, ${columnas.length} columnas y ${foraneas.length} llaves foráneas**, dibujadas a partir del`,
    'catálogo de SQL Server (no a mano) y agrupadas por módulo. Clic en la imagen para abrirla a tamaño real.',
    '',
    '[![Modelo entidad-relación completo de ShopCart](database/er/ShopCart.svg)](database/er/ShopCart.svg)',
    '',
    'Descargas: [PDF](database/er/ShopCart.pdf) · [SVG](database/er/ShopCart.svg) ·',
    '[fuente Graphviz](database/er/ShopCart.dot).',
    '',
    '**Cómo leerlo:** cada recuadro de color es un módulo. En cada tabla, **negrita** = llave primaria,',
    '*cursiva* = llave foránea; `PK` llave primaria · `FK` llave foránea · `UK` valor único · `NULL` acepta nulos',
    '(si no lo dice, es `NOT NULL`) · `DEFAULT` valor por defecto · `único (A, B)` restricción única compuesta.',
    'Cada línea va de la columna FK a la columna que referencia: la pata de gallo marca el lado "muchos",',
    'la línea doble el lado "uno", y la línea punteada indica que la FK es opcional (acepta `NULL`).',
    'Cada línea tiene el color del módulo de la tabla que guarda la FK, para seguirla con la vista; las que',
    `van a \`${TABLA_AUDITORIA}\` (quién hizo cada operación) son grises y delgadas para no tapar las demás.`,
    '',
    '#### Por módulo',
    '',
    'Cada imagen muestra las tablas del módulo con sus columnas y, en gris, las tablas de otros módulos',
    'con las que se relaciona.',
    '',
    ...porModulo.flatMap((m) => {
      const svg = `database/er/${m.archivo.replace(/\.dot$/, '.svg')}`;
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
  // Borra fuentes e imágenes de diagramas que ya no existen (y las de formatos anteriores).
  const vigentes = new Set(['ShopCart.dot', ...d.modulos.map((m) => m.archivo)]);
  for (const archivo of await readdir(DIR_ER)) {
    if (/\.(mmd|png)$/.test(archivo)) await rm(join(DIR_ER, archivo));
    else if (/\.(dot|svg)$/.test(archivo) && !vigentes.has(archivo.replace(/\.svg$/, '.dot'))) {
      await rm(join(DIR_ER, archivo));
    }
  }
  await writeFile(join(DIR_ER, 'ShopCart.dot'), d.completo);
  for (const m of d.modulos) await writeFile(join(DIR_ER, m.archivo), m.dot);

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
    console.log(`Diagrama ER: ShopCart.dot + ${diagramas.modulos.length} módulos en database/er`);
  } finally {
    await pool.close();
  }
}
