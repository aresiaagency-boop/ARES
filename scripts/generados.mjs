#!/usr/bin/env node
// Comprueba que los archivos generados están al día, lo mismo que el paso «Generados al día» del CI:
// regenera y compara. Si algo cambia, lo deja regenerado y falla para que se revise y se haga commit.
// Uso: npm run generados (va dentro de npm run check).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const ARCHIVOS = [
  ...readdirSync('n8n').filter((f) => f.endsWith('.json')).map((f) => `n8n/${f}`),
  'public/portal.html', 'docs/bloque-ghl.html',
  'db/migrations/003_estudio_mercado.sql', 'db/migrations/005_precios_calculados.sql',
  'portal/precios.json', 'docs/precios.md',
];
const leer = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);
const antes = Object.fromEntries(ARCHIVOS.map((f) => [f, leer(f)]));

// El portal publicado apunta siempre a la plataforma de producción, como en el CI.
const env = { ...process.env, APP_ORIGEN: '' };
delete env.APP_ORIGEN;
for (const orden of ['precios', 'n8n:generar', 'portal', 'semilla']) execSync(`npm run -s ${orden}`, { stdio: 'ignore', env });

const cambiados = ARCHIVOS.filter((f) => leer(f) !== antes[f]);
if (cambiados.length) {
  console.error(`Generados desfasados (ya regenerados: revísalos y haz commit):\n${cambiados.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`Generados al día (${ARCHIVOS.length} archivos).`);
