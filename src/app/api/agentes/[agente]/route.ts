import { z } from 'zod';
import { sesionOwner } from '@/lib/auth';
import { agente } from '@/lib/agentes';
import { q1, q, auditar } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { respuestaLocal } from '@/lib/orquestador';
import { json } from '@/lib/http';

export const maxDuration = 60;
const Cuerpo = z.object({ orden: z.string().trim().min(2).max(2000) });

function textoDe(datos: unknown): string {
  if (typeof datos === 'string') return datos;
  if (datos && typeof datos === 'object') {
    const d = datos as Record<string, unknown>;
    if (typeof d.respuesta === 'string') return d.respuesta;
    if (typeof d.output === 'string') return d.output;
    return JSON.stringify(d, null, 2);
  }
  return 'Hecho.';
}

export async function POST(req: Request, { params }: { params: Promise<{ agente: string }> }) {
  const owner = await sesionOwner();
  if (!owner) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const { agente: id } = await params;
  const a = agente(id);
  if (!a) return json({ ok: false, error: 'Agente desconocido.' }, 404);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Escribe una orden de entre 2 y 2.000 caracteres.' }, 400);

  const tarea = await q1<{ id: number }>(
    `INSERT INTO tareas_agente (agente, orden, origen, estado, entrada) VALUES ($1, $2, 'consola', 'en_curso', $3::text::jsonb) RETURNING id`,
    [a.id, p.data.orden, JSON.stringify({ owner: owner.email })],
  );
  await auditar(`owner:${owner.email}`, 'ordenar', `agente:${a.id}`, { tarea: tarea?.id }, a.id);

  if (!n8nListo()) {
    if (a.id === 'ares') {
      const local = respuestaLocal(p.data.orden, true);
      await q(`UPDATE tareas_agente SET estado = 'hecha', salida = $2::text::jsonb, modelo = 'respaldo-local', terminada = now() WHERE id = $1`, [tarea?.id, JSON.stringify(local)]);
      return json({ ok: true, respuesta: `[Respaldo local · n8n sin conectar] Enrutado a: ${local.ruta.agente} (${local.ruta.intencion}).\n\n${local.texto}` });
    }
    await q(`UPDATE tareas_agente SET estado = 'pendiente' WHERE id = $1`, [tarea?.id]);
    return json({ ok: true, respuesta: `n8n aún no está conectado. La orden queda en cola como tarea #${tarea?.id}: el orquestador la recoge en cuanto 00_ARES_ORQUESTADOR esté activo (revisa la cola cada 5 minutos).` });
  }

  const r = await llamarN8n(a.webhook, { accion: 'orden', orden: p.data.orden, origen: 'consola', tarea_id: tarea?.id, owner: owner.email }, 55_000);
  await q(`UPDATE tareas_agente SET estado = $2, salida = $3::text::jsonb, ms = $4, terminada = now() WHERE id = $1`, [
    tarea?.id, r.ok ? 'hecha' : 'error', JSON.stringify(r.ok ? r.datos : { error: r.error }), r.ms,
  ]);
  if (!r.ok) return json({ ok: false, error: `El agente no respondió (${r.error}). La tarea #${tarea?.id} queda registrada con error.` }, 502);
  return json({ ok: true, respuesta: textoDe(r.datos) });
}
