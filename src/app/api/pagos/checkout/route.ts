import { z } from 'zod';
import { abrirCobro } from '@/lib/cobros-registro';
import { ventaAbierta } from '@/lib/stripe';
import { cabecerasCors, dentroDeRitmo, ipDe, json } from '@/lib/http';

export const dynamic = 'force-dynamic';

// Abre el pago de Stripe. El navegador solo dice QUÉ pagar; el importe lo calcula el servidor.
const Cuerpo = z.object({
  producto: z.string().regex(/^[a-z0-9-]{2,32}$/).optional(),
  presupuesto: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  factura: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  email: z.string().trim().email().max(160).optional(),
}).refine((b) => [b.producto, b.presupuesto, b.factura].filter(Boolean).length === 1, 'Indica una sola cosa que pagar.');

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cabecerasCors(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const cors = cabecerasCors(req.headers.get('origin'));
  if (!dentroDeRitmo(`pago:${ipDe(req)}`, 8)) return json({ ok: false, error: 'Demasiados intentos. Espera un minuto.' }, 429, cors);
  if (!ventaAbierta()) return json({ ok: false, error: 'El pago en línea aún no está activo: reserva por WhatsApp y te activamos.' }, 503, cors);
  const b = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!b.success) return json({ ok: false, error: 'Petición no válida.' }, 400, cors);
  const r = await abrirCobro({ ...b.data, volver: req.headers.get('referer') ?? undefined });
  return r.ok ? json({ ok: true, url: r.url }, 200, cors) : json({ ok: false, error: r.error, ...(r.reintentar ? { reintentar: true } : {}) }, r.status, cors);
}
