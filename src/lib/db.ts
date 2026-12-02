import 'server-only';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

// Una sola función de consulta para toda la app.
// Con DATABASE_URL → PostgreSQL de EasyPanel. Sin ella → PGlite (Postgres real en WASM, en memoria)
// con las mismas migraciones y los datos de db/demo.sql: la consola funciona y se ve en modo demo.

export type Fila = Record<string, unknown>;
export const MODO: 'postgres' | 'demo' = process.env.DATABASE_URL ? 'postgres' : 'demo';

type Global = typeof globalThis & { __aresSql?: postgres.Sql; __aresPglite?: Promise<{ query: (s: string, p?: unknown[]) => Promise<{ rows: Fila[] }> }> };
const g = globalThis as Global;

export function archivosMigracion(): string[] {
  const dir = path.join(process.cwd(), 'db', 'migrations');
  return readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort().map((f) => path.join(dir, f));
}

function cliente(): postgres.Sql {
  if (!g.__aresSql) {
    g.__aresSql = postgres(process.env.DATABASE_URL!, {
      ssl: process.env.DATABASE_SSL === 'off' ? false : 'require',
      max: 5,
      idle_timeout: 20,
      prepare: false,
      // int8 (bigserial, count) como BigInt y normalizar() lo pasa a número: igual que en PGlite (postgres.js lo da como texto).
      types: { bigint: postgres.BigInt },
    });
  }
  return g.__aresSql;
}

async function demo() {
  if (!g.__aresPglite) {
    g.__aresPglite = (async () => {
      const { PGlite } = await import('@electric-sql/pglite');
      const db = new PGlite();
      for (const f of archivosMigracion()) await db.exec(readFileSync(f, 'utf8'));
      await db.exec(readFileSync(path.join(process.cwd(), 'db', 'demo.sql'), 'utf8'));
      return { query: (s: string, p?: unknown[]) => db.query<Fila>(s, p as never) };
    })();
  }
  return g.__aresPglite;
}

const normalizar = (f: Fila): Fila => {
  for (const k of Object.keys(f)) if (typeof f[k] === 'bigint') f[k] = Number(f[k]);
  return f;
};

/** Consulta parametrizada ($1, $2…). Nunca concatenes valores del usuario en el SQL. */
export async function q<T extends Fila = Fila>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (MODO === 'postgres') {
    const filas = await cliente().unsafe(sql, params as postgres.ParameterOrJSON<never>[]);
    return (filas as unknown as Fila[]).map(normalizar) as T[];
  }
  const r = await (await demo()).query(sql, params);
  return r.rows.map(normalizar) as T[];
}

export async function q1<T extends Fila = Fila>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}

export async function auditar(actor: string, accion: string, objeto: string | null, detalle: Record<string, unknown> = {}, agente?: string) {
  await q('INSERT INTO auditoria (actor, agente, accion, objeto, detalle) VALUES ($1, $2, $3, $4, $5::text::jsonb)', [actor, agente ?? null, accion, objeto, JSON.stringify(detalle)]);
}

export async function baseViva(): Promise<boolean> {
  try { await q('SELECT 1'); return true; } catch { return false; }
}

export const num = (v: unknown) => (v == null ? 0 : Number(v));
