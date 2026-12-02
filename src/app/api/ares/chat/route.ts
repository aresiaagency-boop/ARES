import { z } from 'zod';
import { q, q1, auditar } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { respuestaLocal, clasificarLocal, detectarIdioma, CERRADA } from '@/lib/orquestador';
import { cabecerasCors, dentroDeRitmo, ipDe, json } from '@/lib/http';

// Chat público del portal («Habla con ARES»). Canal 'web' del orquestador.
export const maxDuration = 30;
const Cuerpo = z.object({ sesion: z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/), mensaje: z.string().trim().min(1).max(1000), presentado: z.boolean().optional() });
const BIENVENIDA = 'Hola, soy ARES, la inteligencia artificial de A.R.E.S. ¿Qué se te escapa en tu negocio? También puedo prepararte un presupuesto o reservarte una demo.';

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cabecerasCors(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const cors = cabecerasCors(req.headers.get('origin'));
  if (!dentroDeRitmo(`chat:${ipDe(req)}`, 20)) return json({ ok: false, error: 'Demasiados mensajes seguidos. Espera un minuto.' }, 429, cors);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Mensaje no válido.' }, 400, cors);
  const { sesion, mensaje, presentado } = p.data;

  const conv = await q1<{ id: number; estado: string }>(
    `INSERT INTO conversaciones (canal, externo_id) VALUES ('web', $1) ON CONFLICT (canal, externo_id) DO UPDATE SET ultima = now() RETURNING id, estado`, [sesion]);
  let previos = await q1<{ n: number }>(`SELECT count(*)::int AS n FROM mensajes WHERE conversacion_id = $1 AND rol = 'agente'`, [conv!.id]);
  // El widget ya se presentó como IA en su burbuja de bienvenida: queda registrada y ARES no se presenta dos veces.
  if (presentado && (previos?.n ?? 0) === 0) {
    await q(`INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino) VALUES ($1, 'agente', $2, 'saludo', 'ares')`, [conv!.id, BIENVENIDA]);
    previos = { n: 1 };
  }
  const ruta = clasificarLocal(mensaje);
  await q(`INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino) VALUES ($1, 'cliente', $2, $3, $4)`, [conv!.id, mensaje, ruta.intencion, ruta.agente]);

  if (conv!.estado === 'cerrada') {
    // En el idioma en que habla (sus últimos mensajes, no solo este: «?» no dice nada del idioma).
    const suyos = await q1<{ t: string | null }>(`SELECT string_agg(texto, ' ') AS t FROM (SELECT texto FROM mensajes WHERE conversacion_id = $1 AND rol = 'cliente' ORDER BY id DESC LIMIT 4) m`, [conv!.id]);
    return json({ ok: true, respuesta: CERRADA[detectarIdioma(suyos?.t ?? mensaje)] }, 200, cors);
  }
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
    if (local.ruta.intencion === 'baja') {
      // Igual que «Aplicar baja» en n8n/00_ARES_ORQUESTADOR: la baja se cumple aunque n8n no responda (LSSI art. 21).
      await q(`UPDATE contactos SET baja = coalesce(baja, now()), consentimiento_comercial = false, actualizado = now() WHERE id = (SELECT contacto_id FROM conversaciones WHERE id = $1)`, [conv!.id]);
      await q(`UPDATE conversaciones SET estado = 'cerrada' WHERE id = $1`, [conv!.id]);
      await auditar('agente:ares', 'baja', `conversacion:${conv!.id}`, { canal: 'web', respaldo: true }, 'ares');
    }
  }
  return json({ ok: true, respuesta }, 200, cors);
}
