import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { q, q1, auditar, num } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { totales } from '@/lib/importes';
import { dentroDeRitmo, ipDe, json } from '@/lib/http';

// El cliente acepta o rechaza su presupuesto desde el enlace público.
// Al aceptar: proforma automática (líneas únicas + primer mes de las recurrentes) y el contacto pasa a Negociación.
const Cuerpo = z.object({ decision: z.enum(['aceptar', 'rechazar']), nif: z.string().trim().max(15).optional(), razon_social: z.string().trim().max(160).optional() });

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!dentroDeRitmo(`p:${ipDe(req)}`, 10)) return json({ ok: false, error: 'Demasiados intentos.' }, 429);
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return json({ ok: false, error: 'Enlace no válido.' }, 404);
  const b = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!b.success) return json({ ok: false, error: 'Petición no válida.' }, 400);

  const p = await q1<{ id: number; numero: string; estado: string; contacto_id: number | null; titulo: string; iva_pct: string; creado: string; validez_dias: number }>(
    'SELECT id, numero, estado, contacto_id, titulo, iva_pct, creado, validez_dias FROM presupuestos WHERE token_publico = $1', [token]);
  if (!p) return json({ ok: false, error: 'Presupuesto no encontrado.' }, 404);
  if (!['aprobado', 'enviado'].includes(p.estado)) return json({ ok: false, error: `Este presupuesto ya está ${p.estado.replace('_', ' ')}.` }, 409);
  const caducado = Date.now() > new Date(p.creado).getTime() + p.validez_dias * 86_400_000;
  if (caducado) { await q(`UPDATE presupuestos SET estado = 'caducado' WHERE id = $1`, [p.id]); return json({ ok: false, error: 'El presupuesto ha caducado. Escríbenos y te lo renovamos.' }, 410); }

  if (b.data.decision === 'rechazar') {
    const r = await q1<{ id: number }>(`UPDATE presupuestos SET estado = 'rechazado', respondido = now() WHERE id = $1 AND estado IN ('aprobado','enviado') RETURNING id`, [p.id]);
    if (!r) return json({ ok: false, error: 'Este presupuesto ya se ha respondido.' }, 409);
    await auditar('cliente', 'rechazar', `presupuesto:${p.numero}`, {}, 'presupuestos');
    if (n8nListo()) await llamarN8n('ares-crm', { accion: 'presupuesto_rechazado', presupuesto_id: p.id }, 8_000);
    return json({ ok: true, respuesta: 'Gracias por responder. Si quieres ajustar algo, escríbenos por WhatsApp.' });
  }

  const lineas = await q<{ concepto: string; cantidad: string; precio: string; recurrente: boolean }>('SELECT concepto, cantidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden', [p.id]);
  const iva = num(p.iva_pct);
  const t = totales(lineas.map((l) => ({ cantidad: num(l.cantidad), precio: num(l.precio) })), iva); // proforma: todo como pago del primer periodo
  const contacto = p.contacto_id ? await q1<{ nombre: string | null; empresa: string | null; email: string | null }>('SELECT nombre, empresa, email FROM contactos WHERE id = $1', [p.contacto_id]) : null;
  const receptor = { nombre: b.data.razon_social || contacto?.empresa || contacto?.nombre || '', nif: (b.data.nif ?? '').toUpperCase(), email: contacto?.email ?? '' };

  // El cambio de estado es el cerrojo: dos clics a la vez no pueden crear dos proformas.
  const aceptado = await q1<{ id: number }>(`UPDATE presupuestos SET estado = 'aceptado', respondido = now() WHERE id = $1 AND estado IN ('aprobado','enviado') RETURNING id`, [p.id]);
  if (!aceptado) return json({ ok: false, error: 'Este presupuesto ya se ha respondido.' }, 409);
  const f = await q1<{ id: number }>(`INSERT INTO facturas (estado, presupuesto_id, contacto_id, receptor, concepto, base, iva_pct, iva, total, token_publico, notas)
    VALUES ('proforma', $1, $2, $3::text::jsonb, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [p.id, p.contacto_id, JSON.stringify(receptor), `${p.titulo} (${p.numero})`, t.baseUnica, iva, t.ivaUnico, t.totalUnico, randomBytes(18).toString('base64url'), 'Proforma generada al aceptar el presupuesto. Incluye el primer mes de las cuotas.']);
  for (const [i, l] of lineas.entries()) {
    await q('INSERT INTO factura_lineas (factura_id, concepto, cantidad, precio, orden) VALUES ($1, $2, $3, $4, $5)', [f!.id, l.recurrente ? `${l.concepto} (primer mes)` : l.concepto, num(l.cantidad), num(l.precio), i + 1]);
  }
  if (p.contacto_id) await q(`UPDATE contactos SET etapa = 'negociacion', temperatura = 'caliente', puntuacion = greatest(puntuacion, 85), actualizado = now() WHERE id = $1`, [p.contacto_id]);
  await auditar('cliente', 'aceptar', `presupuesto:${p.numero}`, { proforma: f!.id }, 'presupuestos');
  if (n8nListo()) await llamarN8n('ares-facturas', { accion: 'presupuesto_aceptado', presupuesto_id: p.id, factura_id: f!.id }, 8_000);
  return json({ ok: true, respuesta: 'Presupuesto aceptado. En breve te llega la proforma y te escribimos para la puesta en marcha.' });
}
