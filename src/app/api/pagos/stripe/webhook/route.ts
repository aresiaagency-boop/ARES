import { q, q1, auditar, transaccion } from '@/lib/db';
import { procesarEvento } from '@/lib/cobros-registro';
import { verificarEvento, webhookListo } from '@/lib/stripe';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Webhook firmado de Stripe. Cada evento se procesa una vez (stripe_eventos); si algo falla se libera
// para que Stripe lo reintente. La cuenta es compartida: lo que no es de A.R.E.S. se ignora.
export async function POST(req: Request) {
  if (!webhookListo()) return new Response('Webhook no configurado.', { status: 503 });
  const cuerpo = await req.text();
  let evento;
  try {
    evento = verificarEvento(cuerpo, req.headers.get('stripe-signature'));
  } catch {
    return new Response('Firma no válida.', { status: 400 });
  }
  const nuevo = await q1<{ id: string }>('INSERT INTO stripe_eventos (id, tipo) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING RETURNING id', [evento.id, evento.type]);
  if (!nuevo) return Response.json({ recibido: true, repetido: true });
  try {
    // Todo o nada: si algo falla a medias (p. ej. tras marcar el pago como pagado), se deshace y el reintento de
    // Stripe lo vuelve a procesar entero en vez de encontrar «ya estaba pagado» sin proforma ni tarea.
    const nota = await transaccion(() => procesarEvento(evento));
    return Response.json({ recibido: true, nota });
  } catch (e) {
    // Al log del servidor también (sin datos del cliente ni claves): un 500 aquí hace que Stripe reintente.
    console.error(`[stripe] error procesando ${evento.type} ${evento.id}: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`);
    await q('DELETE FROM stripe_eventos WHERE id = $1', [evento.id]);
    await auditar('sistema', 'error_webhook', `stripe:${evento.id}`, { tipo: evento.type, mensaje: (e instanceof Error ? e.message : String(e)).slice(0, 300) }, 'cobros');
    return new Response('Error al procesar el evento.', { status: 500 });
  }
}
