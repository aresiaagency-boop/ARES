import { z } from 'zod';
import { q, q1, auditar } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { puntuarLead } from '@/lib/crm';
import { cabecerasCors, dentroDeRitmo, ipDe, json } from '@/lib/http';

// Formulario «Cuéntanos qué se te escapa» del portal → contacto en el CRM + aviso al agente CRM.
const Cuerpo = z.object({
  nombre: z.string().trim().min(2).max(120),
  empresa: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().email().max(200).optional().or(z.literal('')),
  telefono: z.string().trim().regex(/^\+?[0-9 ]{9,18}$/).optional().or(z.literal('')),
  sector: z.enum(['restauracion', 'inmobiliaria', 'clinica', 'servicios', 'comercio', 'constitucion', 'extranjeria', 'comunidad', 'construccion', 'otro']).default('otro'),
  mensaje: z.string().trim().min(5).max(1500),
  acepta_privacidad: z.literal(true),
  acepta_comercial: z.boolean().default(false),
  web: z.string().max(500).optional(), // trampa para bots: una persona nunca la rellena
});

const INTERES = /(flydish|hefesto|buroinstant|burofast|[aá]gora|\br4\b|essential|growth|enterprise|estudio|v[ií]deo)/i;

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cabecerasCors(req.headers.get('origin')) });
}

export async function POST(req: Request) {
  const cors = cabecerasCors(req.headers.get('origin'));
  if (!dentroDeRitmo(`lead:${ipDe(req)}`, 5)) return json({ ok: false, error: 'Has enviado varios formularios seguidos. Prueba en un minuto.' }, 429, cors);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Revisa los campos: nombre, mensaje, un email o teléfono válido y la casilla de privacidad.' }, 400, cors);
  const d = p.data;
  if (d.web) return json({ ok: true, respuesta: 'Recibido.' }, 200, cors); // bot: respuesta normal, sin guardar nada
  d.telefono = d.telefono?.replace(/\s/g, '') ?? '';
  if (!d.email && !d.telefono) return json({ ok: false, error: 'Déjanos un email o un teléfono para contestarte.' }, 400, cors);

  const interesMatch = d.mensaje.match(INTERES)?.[1]?.toLowerCase().replace('á', 'a').replace(/v[ií]deo/, 'estudio-4k').replace(/^estudio$/, 'estudio-4k');
  const nota = puntuarLead({
    tieneEmail: Boolean(d.email), tieneTelefono: Boolean(d.telefono), interes: interesMatch ?? null,
    pideDemo: /demo|ver(lo)?|probar/i.test(d.mensaje), pidePresupuesto: /presupuesto|precio|cu[aá]nto/i.test(d.mensaje),
    urgencia: /urgente|cuanto antes|esta semana|ya mismo/i.test(d.mensaje), sector: d.sector, canal: 'web',
  });

  const existente = await q1<{ id: number }>(`SELECT id FROM contactos WHERE ($1 <> '' AND lower(email) = lower($1)) OR ($2 <> '' AND telefono IN ($2, ltrim($2, '+'), '+' || ltrim($2, '+'))) LIMIT 1`, [d.email ?? '', d.telefono ?? '']);
  const c = existente
    ? await q1<{ id: number }>(`UPDATE contactos SET nombre = coalesce(nombre, $2), empresa = coalesce(nullif($3,''), empresa), sector = coalesce(sector, $4),
        puntuacion = greatest(puntuacion, $5), temperatura = CASE WHEN greatest(puntuacion, $5) >= 70 THEN 'caliente' WHEN greatest(puntuacion, $5) >= 40 THEN 'templado' ELSE 'frio' END,
        -- Una baja solo la deshace el equipo: el formulario no puede reactivar a quien la pidió (cualquiera puede escribir un email ajeno).
        consentimiento_comercial = CASE WHEN baja IS NULL THEN consentimiento_comercial OR $6 ELSE false END, actualizado = now() WHERE id = $1 RETURNING id`,
        [existente.id, d.nombre, d.empresa, d.sector, nota.puntuacion, d.acepta_comercial])
    : await q1<{ id: number }>(`INSERT INTO contactos (nombre, empresa, email, telefono, sector, origen, temperatura, puntuacion, interes, notas, consentimiento_comercial)
        VALUES ($1, nullif($2,''), nullif($3,''), nullif($4,''), $5, 'web', $6, $7, $8, $9, $10) RETURNING id`,
        [d.nombre, d.empresa, d.email ?? '', d.telefono, d.sector, nota.temperatura, nota.puntuacion, interesMatch ?? null, `Formulario web: ${nota.motivos.join(', ')}`, d.acepta_comercial]);

  await q(`INSERT INTO interacciones (contacto_id, canal, direccion, resumen, agente) VALUES ($1, 'web', 'entrante', $2, 'crm')`, [c!.id, d.mensaje.slice(0, 500)]);
  const tarea = await q1<{ id: number }>(`INSERT INTO tareas_agente (agente, orden, origen, estado, entrada) VALUES ('crm', 'Nuevo lead desde el portal', 'web', $2, $1::text::jsonb) RETURNING id`,
    [JSON.stringify({ contacto_id: c!.id }), n8nListo() ? 'en_curso' : 'pendiente']);
  await auditar('sistema', 'lead_web', `contacto:${c!.id}`, { temperatura: nota.temperatura }, 'crm');
  if (n8nListo()) {
    const r = await llamarN8n('ares-crm', { accion: 'lead_web', contacto_id: c!.id, mensaje: d.mensaje }, 8_000);
    if (!r.ok) await q(`UPDATE tareas_agente SET estado = 'pendiente' WHERE id = $1 AND estado = 'en_curso'`, [tarea!.id]); // vuelve a la cola
  }

  return json({ ok: true, respuesta: 'Recibido. Te contestamos en menos de 24 horas laborables (normalmente mucho antes).' }, 200, cors);
}
