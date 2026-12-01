import { z } from 'zod';
import { q, q1 } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { respuestaLocal, clasificarLocal } from '@/lib/orquestador';
import { cabecerasCors, dentroDeRitmo, ipDe, json } from '@/lib/http';

// Chat público del portal («Habla con ARES»). Canal 'web' del orquestador.
export const maxDuration = 30;
const Cuerpo = z.object({ sesion: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/), mensaje: z.string().trim().min(1).max(1000) });

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cabecerasCors(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const cors = cabecerasCors(req.headers.get('origin'));
  if (!dentroDeRitmo(`chat:${ipDe(req)}`, 20)) return json({ ok: false, error: 'Demasiados mensajes seguidos. Espera un minuto.' }, 429, cors);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Mensaje no válido.' }, 400, cors);
  const { sesion, mensaje } = p.data;

  const conv = await q1<{ id: number; estado: string }>(
    `INSERT INTO conversaciones (canal, externo_id) VALUES ('web', $1) ON CONFLICT (canal, externo_id) DO UPDATE SET ultima = now() RETURNING id, estado`, [sesion]);
  const previos = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM mensajes WHERE conversacion_id = $1 AND rol = 'agente'`, [conv!.id]);
  const ruta = clasificarLocal(mensaje);
  await q(`INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino) VALUES ($1, 'cliente', $2, $3, $4)`, [conv!.id, mensaje, ruta.intencion, ruta.agente]);

  if (conv!.estado === 'humano') {
    return json({ ok: true, respuesta: 'Una persona del equipo está llevando esta conversación y te contestará por aquí.' }, 200, cors);
  }

  let respuesta: string | null = null;
  if (n8nListo()) {
    const r = await llamarN8n('ares-orquestador', { canal: 'web', externo_id: sesion, conversacion_id: conv!.id, texto: mensaje, primer_mensaje: (previos?.n ?? 0) === 0 }, 25_000);
    const d = r.datos as { respuesta?: string } | null;
    if (r.ok && d?.respuesta) respuesta = d.respuesta; // n8n ya guardó la respuesta del agente
  }
  if (!respuesta) {
    const local = respuestaLocal(mensaje, (previos?.n ?? 0) === 0);
    respuesta = local.texto;
    await q(`INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino) VALUES ($1, 'agente', $2, $3, $4)`, [conv!.id, respuesta, local.ruta.intencion, local.ruta.agente]);
    if (local.ruta.intencion === 'humano' || local.ruta.intencion === 'soporte') await q(`UPDATE conversaciones SET estado = 'humano' WHERE id = $1`, [conv!.id]);
  }
  return json({ ok: true, respuesta }, 200, cors);
}
