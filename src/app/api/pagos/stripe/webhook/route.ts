import { q1, auditar, transaccion } from '@/lib/db';
import { prepararEvento, procesarEvento } from '@/lib/cobros-registro';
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
  try {
    // Lo que hay que preguntar a Stripe, antes de abrir la transacción (no retiene conexión ni filas mientras espera).
    const previo = await prepararEvento(evento);
    // Todo o nada, también el registro del evento: si algo falla a medias se deshace entero (pago, proforma, tareas y
    // la marca de «procesado»), y el reintento de Stripe lo rehace. Dos entregas a la vez: la segunda espera a la
    // primera y, si esta se confirmó, sale «repetido».
    const nota = await transaccion(async () => {
      const nuevo = await q1<{ id: string }>('INSERT INTO stripe_eventos (id, tipo) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING RETURNING id', [evento.id, evento.type]);
      return nuevo ? procesarEvento(evento, previo) : null;
    });
    return nota === null ? Response.json({ recibido: true, repetido: true }) : Response.json({ recibido: true, nota });
  } catch (e) {
    // Al log del servidor también (sin datos del cliente ni claves): un 500 aquí hace que Stripe reintente.
    const mensaje = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.error(`[stripe] error procesando ${evento.type} ${evento.id}: ${mensaje}`);
    await auditar('sistema', 'error_webhook', `stripe:${evento.id}`, { tipo: evento.type, mensaje }, 'cobros');
    return new Response('Error al procesar el evento.', { status: 500 });
  }
}
