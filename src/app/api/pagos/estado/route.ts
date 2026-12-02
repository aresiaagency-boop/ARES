import { cabecerasCors, json } from '@/lib/http';
import { modoStripe, ventaAbierta } from '@/lib/stripe';

export const dynamic = 'force-dynamic';

// Público: el portal pregunta si ya se cobra en línea y quién es el titular (datos que la LSSI exige mostrar).
export function GET(req: Request) {
  const activos = ventaAbierta();
  return json({
    ok: true, activos, modo: activos ? modoStripe() : null,
    titular: activos ? { razon: process.env.ARES_RAZON_SOCIAL ?? null, nif: process.env.ARES_NIF ?? null, domicilio: process.env.ARES_DOMICILIO ?? null } : null,
  }, 200, cabecerasCors(req.headers.get('origin')));
}
