#!/usr/bin/env node
// Aplica db/migrations/*.sql en orden contra DATABASE_URL. Se ejecuta en cada build de Vercel.
// Sin DATABASE_URL no hace nada (la app usa PGlite en modo demo).
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

if (!process.env.DATABASE_URL) {
  console.log('migrar: sin DATABASE_URL → modo demo, no se migra nada.');
  process.exit(0);
}

const sql = postgres(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'off' ? false : 'require', max: 1, onnotice: () => {} });
const dir = path.join(process.cwd(), 'db', 'migrations');
const archivos = readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();

try {
  await sql`CREATE TABLE IF NOT EXISTS ares_migraciones (nombre text PRIMARY KEY, aplicada timestamptz NOT NULL DEFAULT now())`;
  const hechas = new Set((await sql`SELECT nombre FROM ares_migraciones`).map((r) => r.nombre));
  for (const f of archivos) {
    // Las migraciones son idempotentes. Las generadas (003 estudio de mercado, 005 precios calculados) se reaplican siempre.
    if (hechas.has(f) && !/^00[35]_/.test(f)) continue;
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(path.join(dir, f), 'utf8'));
      await tx`INSERT INTO ares_migraciones (nombre) VALUES (${f}) ON CONFLICT (nombre) DO UPDATE SET aplicada = now()`;
    });
    console.log(`migrar: ${f} ✓`);
  }
  console.log('migrar: base al día.');
} catch (e) {
  console.error('migrar: error →', e.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
