import 'server-only';
import { NextResponse } from 'next/server';

// CORS solo para los endpoints públicos que usa el bloque de GoHighLevel (chat, leads y pagos).
export function origenPermitido(origen: string | null): string | null {
  if (!origen) return null;
  const lista = [process.env.APP_ORIGEN, ...(process.env.ARES_ORIGENES_PERMITIDOS ?? '').split(',')]
    .map((o) => o?.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return lista.includes(origen) ? origen : null;
}

export function cabecerasCors(origen: string | null): Record<string, string> {
  const ok = origenPermitido(origen);
  return ok ? { 'Access-Control-Allow-Origin': ok, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' } : {};
}

export const json = (datos: unknown, status = 200, cabeceras: Record<string, string> = {}) =>
  NextResponse.json(datos, { status, headers: { 'cache-control': 'no-store', ...cabeceras } });

// Límite de ritmo sencillo por IP (memoria de la instancia). Suficiente para frenar abusos del chat público.
const cubos = new Map<string, { n: number; desde: number }>();
export function dentroDeRitmo(clave: string, maximo = 20, ventanaMs = 60_000): boolean {
  const ahora = Date.now();
  const c = cubos.get(clave);
  if (!c || ahora - c.desde > ventanaMs) { cubos.set(clave, { n: 1, desde: ahora }); return true; }
  c.n += 1;
  return c.n <= maximo;
}

export const ipDe = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
