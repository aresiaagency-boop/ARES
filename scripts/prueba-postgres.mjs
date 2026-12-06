#!/usr/bin/env node
// Prueba contra PostgreSQL real con postgres.js, el cliente de producción: cubre lo que PGlite (modo demo y evals)
// no detecta. Uso: DATABASE_URL=… DATABASE_SSL=off node scripts/prueba-postgres.mjs
// En local: npm run prueba:postgres (arranca un PostgreSQL temporal con scripts/postgres-local.sh). En CI: servicio postgres.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

if (!process.env.DATABASE_URL) {
  // Con --exigir (npm run prueba:postgres y CI) no hay verde en falso si PostgreSQL no llegó a arrancar.
  const exigir = process.argv.includes('--exigir');
  console.log(`prueba:postgres: sin DATABASE_URL${exigir ? ': PostgreSQL no arrancó.' : ', no se prueba nada.'}`);
  process.exit(exigir ? 1 : 0);
}
const sql = postgres(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'off' ? false : 'require', max: 1, prepare: false, onnotice: () => {} });
let fallos = 0;
const comprobar = (nombre, cumple, detalle = '') => {
  if (!cumple) fallos++;
  console.log(`${cumple ? '  ✓' : '  ✗'} ${nombre}${cumple ? '' : `  → ${detalle}`}`);
};

try {
  // 1. La convención de la app: un objeto serializado pasa por «$n::text::jsonb» y se guarda como objeto.
  const [a] = await sql.unsafe(`SELECT jsonb_typeof($1::text::jsonb) AS t, $1::text::jsonb @> '{"cobro": true}' AS c`, [JSON.stringify({ cobro: true, lineas: [1] })]);
  comprobar('$n::text::jsonb guarda un objeto y @> lo encuentra', a.t === 'object' && a.c === true, JSON.stringify(a));

  // 2. Ningún «$n::jsonb» sin «::text» en el código de la app (con postgres.js guardaría una cadena JSON).
  const malos = [];
  const recorrer = (dir) => {
    for (const f of readdirSync(dir)) {
      const ruta = path.join(dir, f);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.(ts|tsx|mjs)$/.test(f) && /\$\d+::jsonb\b/.test(readFileSync(ruta, 'utf8'))) malos.push(ruta);
    }
  };
  recorrer('src');
  comprobar('src/ no tiene parámetros $n::jsonb sin ::text', malos.length === 0, malos.join(', '));

  // 3. Las tablas de la app tras las migraciones: una fila guardada a la manera antigua la repara la 008.
  const [vieja] = await sql.unsafe(`INSERT INTO tareas_agente (agente, orden, estado, entrada) VALUES ('crm', 'prueba-postgres', 'hecha', to_jsonb($1::text)) RETURNING id`, [JSON.stringify({ cobro: true })]);
  await sql.unsafe(readFileSync('db/migrations/008_jsonb_reparado.sql', 'utf8'));
  const [rep] = await sql.unsafe(`SELECT jsonb_typeof(entrada) AS t, entrada @> '{"cobro": true}' AS c FROM tareas_agente WHERE id = $1`, [vieja.id]);
  comprobar('la 008 convierte en objeto una entrada guardada como cadena', rep.t === 'object' && rep.c === true, JSON.stringify(rep));
  await sql.unsafe('DELETE FROM tareas_agente WHERE id = $1', [vieja.id]);

  // 4. Ninguna columna jsonb de la base guarda objetos o listas como cadena.
  const cols = await sql.unsafe(`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema() AND data_type = 'jsonb'`);
  const conCadenas = [];
  for (const c of cols) {
    const [n] = await sql.unsafe(`SELECT count(*)::int AS n FROM "${c.table_name}" WHERE jsonb_typeof("${c.column_name}") = 'string' AND left(ltrim("${c.column_name}" #>> '{}'), 1) IN ('{', '[')`);
    if (n.n) conCadenas.push(`${c.table_name}.${c.column_name} (${n.n})`);
  }
  comprobar(`ninguna de las ${cols.length} columnas jsonb guarda JSON como cadena`, conCadenas.length === 0, conCadenas.join(', '));

  // 5. Hacienda (010): el archivo en bytea vuelve byte a byte y un documento da una sola factura recibida,
  //    aunque lleguen dos subidas a la vez (lo que PGlite, de una sola conexión, no puede mostrar).
  const bytes = Buffer.from(Array.from({ length: 70_000 }, (_, i) => (i * 7919) % 256));
  const [doc] = await sql.unsafe(`INSERT INTO documentos (categoria, tipo, nombre, mime, bytes, sha256, contenido) VALUES ('factura_recibida', 'factura', 'prueba.pdf', 'application/pdf', $1, $2, $3) RETURNING id`,
    [bytes.length, `prueba-postgres-${Date.now()}`, bytes]);
  const [vuelta] = await sql.unsafe('SELECT contenido FROM documentos WHERE id = $1', [doc.id]);
  comprobar('bytea: el archivo vuelve byte a byte', Buffer.compare(Buffer.from(vuelta.contenido), bytes) === 0, `${vuelta.contenido?.length} bytes`);
  const otros = Array.from({ length: 4 }, () => postgres(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'off' ? false : 'require', max: 1, prepare: false, onnotice: () => {} }));
  await Promise.all(otros.map((s) => s.unsafe(`INSERT INTO facturas_recibidas (documento_id, avisos) VALUES ($1, $2::text::jsonb) ON CONFLICT (documento_id) WHERE documento_id IS NOT NULL DO NOTHING`, [doc.id, JSON.stringify(['a'])])));
  await Promise.all(otros.map((s) => s.end({ timeout: 5 })));
  const [n] = await sql.unsafe('SELECT count(*)::int AS n, min(jsonb_typeof(avisos)) AS t FROM facturas_recibidas WHERE documento_id = $1', [doc.id]);
  comprobar('4 subidas simultáneas del mismo archivo → 1 factura recibida (avisos como lista)', n.n === 1 && n.t === 'array', JSON.stringify(n));
  // El SQL real del flujo 04 («Documento a leer»): base64 en una sola línea (encode parte cada 76) y fiel al archivo.
  const flujo = JSON.parse(readFileSync('n8n/04_FACTURAS.json', 'utf8'));
  const consulta = flujo.nodes.find((x) => x.name === 'Documento a leer').parameters.query;
  const [rec] = await sql.unsafe(`UPDATE facturas_recibidas SET estado = 'leyendo' WHERE documento_id = $1 RETURNING id`, [doc.id]);
  const [leido] = await sql.unsafe(consulta, [rec.id, doc.id]);
  comprobar('n8n recibe el archivo en base64 de una sola línea e íntegro', !!leido && !leido.b64.includes('\n') && Buffer.compare(Buffer.from(leido.b64, 'base64'), bytes) === 0, leido ? `${leido.b64.length} caracteres` : 'sin fila');
  await sql.unsafe('DELETE FROM documentos WHERE id = $1', [doc.id]);
  const [reaplicar] = await sql.unsafe(`SELECT 1 AS ok`).then(async () => { await sql.unsafe(readFileSync('db/migrations/010_empresa_hacienda.sql', 'utf8')); return [{ ok: true }]; });
  comprobar('la 010 se vuelve a aplicar sin error (idempotente)', reaplicar.ok === true);
} catch (e) {
  fallos++;
  console.error(`  ✗ error: ${e.message}`);
} finally {
  await sql.end({ timeout: 5 });
}
console.log(fallos ? `prueba:postgres: ${fallos} fallo(s).` : 'prueba:postgres: todo en orden.');
process.exitCode = fallos ? 1 : 0;
