import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

// Una sola función de consulta para toda la app.
// Con DATABASE_URL → PostgreSQL de EasyPanel. Sin ella → PGlite (Postgres real en WASM, en memoria)
// con las mismas migraciones y los datos de db/demo.sql: la consola funciona y se ve en modo demo.

export type Fila = Record<string, unknown>;
export const MODO: 'postgres' | 'demo' = process.env.DATABASE_URL ? 'postgres' : 'demo';

type Ejecutor = (sql: string, params: unknown[]) => Promise<Fila[]>;
type Demo = { query: (s: string, p?: unknown[]) => Promise<{ rows: Fila[] }>; transaccion: <T>(fn: (ej: Ejecutor) => Promise<T>) => Promise<T> };
type Global = typeof globalThis & { __aresSql?: postgres.Sql; __aresPglite?: Promise<Demo> };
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
      return {
        query: (s: string, p?: unknown[]) => db.query<Fila>(s, p as never),
        transaccion: <T,>(fn: (ej: Ejecutor) => Promise<T>) => db.transaction((tx) => fn(async (s, p) => (await tx.query<Fila>(s, p as never)).rows)),
      };
    })();
  }
  return g.__aresPglite;
}

const normalizar = (f: Fila): Fila => {
  for (const k of Object.keys(f)) if (typeof f[k] === 'bigint') f[k] = Number(f[k]);
  return f;
};

// Dentro de transaccion(), toda q() de esa ejecución (aunque venga de funciones anidadas) va por la misma transacción.
const enTransaccion = new AsyncLocalStorage<Ejecutor>();

/** Todo o nada: si fn lanza, se deshace cada cambio que hizo (p. ej. un pago marcado «pagado» sin su proforma),
 *  y quien llamó puede reintentar desde cero. Las transacciones anidadas se unen a la de fuera. */
export async function transaccion<T>(fn: () => Promise<T>): Promise<T> {
  if (enTransaccion.getStore()) return fn();
  if (MODO === 'postgres') {
    return (await cliente().begin((tx) => enTransaccion.run(async (s, p) => (await tx.unsafe(s, p as postgres.ParameterOrJSON<never>[])) as unknown as Fila[], fn))) as T;
  }
  return (await demo()).transaccion((ej) => enTransaccion.run(ej, fn));
}

/** Consulta parametrizada ($1, $2…). Nunca concatenes valores del usuario en el SQL. */
export async function q<T extends Fila = Fila>(sql: string, params: unknown[] = []): Promise<T[]> {
  const tx = enTransaccion.getStore();
  if (tx) return (await tx(sql, params)).map(normalizar) as T[];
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
