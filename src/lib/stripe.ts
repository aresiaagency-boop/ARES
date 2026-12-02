import 'server-only';
import Stripe from 'stripe';
import { modoClave } from './cobros';

// Stripe en el servidor. Las claves solo se leen del entorno (Vercel / .env.local) y nunca se registran ni se muestran.
let cliente: Stripe | null = null;
export function stripe(): Stripe {
  const clave = process.env.STRIPE_SECRET_KEY;
  if (!clave) throw new Error('Falta STRIPE_SECRET_KEY.');
  // STRIPE_HOST_PRUEBAS: solo para pruebas locales contra un servidor simulado; con una clave real se ignora.
  const pruebas = process.env.STRIPE_HOST_PRUEBAS && modoClave(clave) !== 'live' ? new URL(process.env.STRIPE_HOST_PRUEBAS) : null;
  cliente ??= new Stripe(clave, {
    appInfo: { name: 'A.R.E.S. plataforma' }, maxNetworkRetries: 2, timeout: 20_000,
    ...(pruebas ? { host: pruebas.hostname, port: Number(pruebas.port), protocol: pruebas.protocol.replace(':', '') as 'http' } : {}),
  });
  return cliente;
}

export const stripeListo = () => Boolean(process.env.STRIPE_SECRET_KEY);
export const webhookListo = () => Boolean(process.env.STRIPE_WEBHOOK_SECRET);
export const modoStripe = () => modoClave(process.env.STRIPE_SECRET_KEY);

/** Se cobra en línea cuando hay clave de Stripe, webhook firmado y NIF del emisor (sin NIF no hay factura). */
export function ventaAbierta(): boolean {
  return stripeListo() && webhookListo() && Boolean(process.env.ARES_NIF);
}

export function origenApp(): string {
  return (process.env.APP_ORIGEN || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export function verificarEvento(cuerpo: string, firma: string | null): Stripe.Event {
  if (!firma) throw new Error('Sin firma de Stripe.');
  return stripe().webhooks.constructEvent(cuerpo, firma, process.env.STRIPE_WEBHOOK_SECRET!);
}

/** Cuenta a la que Stripe liquida (banco y últimas cifras), según las últimas liquidaciones. */
export async function cuentaDeLiquidacion(): Promise<{ banco: string | null; ultimas4: string | null; liquidaciones: { importe: number; llegada: string; estado: string }[] } | null> {
  if (!stripeListo()) return null;
  try {
    const lista = await stripe().payouts.list({ limit: 5, expand: ['data.destination'] });
    const destino = lista.data.find((p) => p.destination && typeof p.destination !== 'string')?.destination as { bank_name?: string | null; last4?: string } | undefined;
    return {
      banco: destino?.bank_name ?? null,
      ultimas4: destino?.last4 ?? null,
      liquidaciones: lista.data.map((p) => ({ importe: p.amount / 100, llegada: new Date(p.arrival_date * 1000).toISOString().slice(0, 10), estado: p.status })),
    };
  } catch {
    return null;
  }
}

export function enlaceDashboard(tipo: 'payments' | 'subscriptions' | 'payouts' | 'webhooks' | 'apikeys' | 'bancos', id?: string): string {
  const base = `https://dashboard.stripe.com/${modoStripe() === 'test' ? 'test/' : ''}`;
  if (tipo === 'webhooks') return `${base}workbench/webhooks`;
  if (tipo === 'apikeys') return `${base}apikeys`;
  if (tipo === 'bancos') return 'https://dashboard.stripe.com/settings/payouts';
  return `${base}${tipo}${id ? `/${id}` : ''}`;
}
