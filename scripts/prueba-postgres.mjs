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
} catch (e) {
  fallos++;
  console.error(`  ✗ error: ${e.message}`);
} finally {
  await sql.end({ timeout: 5 });
}
console.log(fallos ? `prueba:postgres: ${fallos} fallo(s).` : 'prueba:postgres: todo en orden.');
process.exitCode = fallos ? 1 : 0;
