import 'server-only';
import { randomBytes } from 'node:crypto';
import type Stripe from 'stripe';
import { q, q1, auditar, num } from './db';
import { esDeAres, importesCobro, lineasDeProducto, parametrosCheckout, type FilaCatalogo, type LineaCobro, type Origen } from './cobros';
import { origenApp, stripe } from './stripe';

type Resultado = { ok: true; url: string } | { ok: false; error: string; status: number };
const token = () => randomBytes(18).toString('base64url');

/** Prepara el cobro de un producto, un presupuesto aceptado o una factura emitida y abre la sesión de Stripe. */
export async function abrirCobro(e: { producto?: string; presupuesto?: string; factura?: string; email?: string | null; volver?: string }): Promise<Resultado> {
  let origen: Origen, referencia: string, titulo: string, lineas: LineaCobro[], ivaPct = 21;
  let presupuestoId: number | null = null, facturaId: number | null = null, contactoId: number | null = null;
  let volver = `${origenApp()}/#planes`;

  if (e.producto) {
    const c = await q1<FilaCatalogo>('SELECT codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, activo FROM catalogo WHERE codigo = $1', [e.producto]);
    const r = lineasDeProducto(c ?? undefined);
    if ('error' in r) return { ok: false, error: r.error, status: 400 };
    origen = 'producto'; referencia = c!.codigo; titulo = c!.nombre; lineas = r.lineas;
    volver = `${origenApp()}/#agentes`;
  } else if (e.presupuesto) {
    const p = await q1<{ id: number; numero: string; titulo: string; estado: string; pagado: string | null; iva_pct: string; contacto_id: number | null }>(
      'SELECT id, numero, titulo, estado, pagado, iva_pct, contacto_id FROM presupuestos WHERE token_publico = $1', [e.presupuesto]);
    if (!p) return { ok: false, error: 'Presupuesto no encontrado.', status: 404 };
    if (p.estado !== 'aceptado') return { ok: false, error: 'Primero acepta el presupuesto.', status: 409 };
    if (p.pagado) return { ok: false, error: 'Este presupuesto ya está pagado.', status: 409 };
    const ls = await q<{ concepto: string; cantidad: string; precio: string; recurrente: boolean }>('SELECT concepto, cantidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden', [p.id]);
    origen = 'presupuesto'; referencia = p.numero; titulo = `${p.titulo} (${p.numero})`; ivaPct = num(p.iva_pct);
    lineas = ls.map((l) => ({ concepto: l.concepto, cantidad: num(l.cantidad), precio: num(l.precio), recurrente: l.recurrente }));
    presupuestoId = p.id; contactoId = p.contacto_id;
    volver = `${origenApp()}/p/${e.presupuesto}`;
  } else if (e.factura) {
    const f = await q1<{ id: number; codigo: string | null; estado: string; concepto: string | null; iva_pct: string; contacto_id: number | null }>(
      'SELECT id, codigo, estado, concepto, iva_pct, contacto_id FROM facturas WHERE token_publico = $1', [e.factura]);
    if (!f) return { ok: false, error: 'Factura no encontrada.', status: 404 };
    if (!['emitida', 'enviada'].includes(f.estado)) return { ok: false, error: f.estado === 'cobrada' ? 'Esta factura ya está cobrada.' : 'Esta factura aún no se puede pagar.', status: 409 };
    const ls = await q<{ concepto: string; cantidad: string; precio: string }>('SELECT concepto, cantidad, precio FROM factura_lineas WHERE factura_id = $1 ORDER BY orden', [f.id]);
    origen = 'factura'; referencia = f.codigo!; titulo = `Factura ${f.codigo}`; ivaPct = num(f.iva_pct);
    lineas = ls.map((l) => ({ concepto: l.concepto, cantidad: num(l.cantidad), precio: num(l.precio), recurrente: false }));
    facturaId = f.id; contactoId = f.contacto_id;
    volver = `${origenApp()}/f/${e.factura}`;
  } else {
    return { ok: false, error: 'Falta qué pagar.', status: 400 };
  }

  const imp = importesCobro(lineas, ivaPct);
  if (imp.ahora <= 0) return { ok: false, error: 'No hay nada que cobrar.', status: 409 };
  const pago = await q1<{ id: number }>(`INSERT INTO pagos (origen, referencia, presupuesto_id, factura_id, contacto_id, email, modo, importe, importe_mensual, iva_pct, lineas)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb) RETURNING id`,
    [origen, referencia, presupuestoId, facturaId, contactoId, e.email ?? null, imp.mensual > 0 ? 'subscription' : 'payment', imp.ahora / 100, imp.mensual ? imp.mensual / 100 : null, ivaPct, JSON.stringify(lineas)]);
  const params = parametrosCheckout({ origen, referencia, titulo, lineas, ivaPct, email: e.email, pagoId: pago!.id, urlOk: `${origenApp()}/pago/ok`, urlCancelar: e.volver && e.volver.startsWith(origenApp()) ? e.volver : volver });
  try {
    const sesion = await stripe().checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams, { idempotencyKey: `ares-pago-${pago!.id}` });
    await q('UPDATE pagos SET stripe_sesion = $2, livemode = $3 WHERE id = $1', [pago!.id, sesion.id, sesion.livemode]);
    await auditar('cliente', 'abrir_cobro', `pago:${pago!.id}`, { origen, referencia, importe: imp.ahora / 100 }, 'cobros');
    return { ok: true, url: sesion.url! };
  } catch (err) {
    await q(`UPDATE pagos SET estado = 'fallido' WHERE id = $1`, [pago!.id]);
    const msg = err instanceof Error ? err.message : String(err);
    await auditar('sistema', 'error_cobro', `pago:${pago!.id}`, { mensaje: msg.slice(0, 300) }, 'cobros');
    return { ok: false, error: 'Stripe no ha podido abrir el pago. Inténtalo de nuevo o escríbenos por WhatsApp.', status: 502 };
  }
}

type Pago = { id: number; origen: Origen | 'cuota'; referencia: string; presupuesto_id: number | null; factura_id: number | null; contacto_id: number | null; estado: string; lineas: LineaCobro[]; iva_pct: string; importe_mensual: string | null; modo: string };

/** Procesa un evento verificado. Devuelve una nota para el registro; los efectos son idempotentes. */
export async function procesarEvento(ev: Stripe.Event): Promise<string> {
  const obj = ev.data.object as unknown as Record<string, unknown>;
  if (!esDeAres(obj as Parameters<typeof esDeAres>[0])) return 'ignorado: no es de A.R.E.S.';
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const s = ev.data.object as Stripe.Checkout.Session;
      const pago = await q1<Pago>('SELECT * FROM pagos WHERE stripe_sesion = $1', [s.id]);
      if (!pago) return 'sin pago local para la sesión';
      if (s.payment_status === 'unpaid') {
        await q(`UPDATE pagos SET estado = 'procesando' WHERE id = $1 AND estado = 'pendiente'`, [pago.id]);
        return 'procesando (pago diferido)';
      }
      return marcarPagado(pago, s);
    }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      const s = ev.data.object as Stripe.Checkout.Session;
      const estado = ev.type === 'checkout.session.expired' ? 'caducado' : 'fallido';
      await q(`UPDATE pagos SET estado = $2 WHERE stripe_sesion = $1 AND estado IN ('pendiente','procesando')`, [s.id, estado]);
      if (estado === 'fallido') await tarea('cobros', `El pago de la sesión ${s.id} ha fallado: contacta con el cliente.`, { sesion: s.id });
      return estado;
    }
    case 'invoice.paid': {
      const inv = ev.data.object as Stripe.Invoice;
      if (inv.billing_reason === 'subscription_create') return 'primera cuota: la registra checkout.session.completed';
      const sub = inv.parent?.subscription_details?.subscription;
      const subId = typeof sub === 'string' ? sub : sub?.id;
      const s = subId ? await q1<{ referencia: string; contacto_id: number | null; email: string | null; lineas: LineaCobro[]; importe_mensual: string }>('SELECT * FROM suscripciones WHERE stripe_suscripcion = $1', [subId]) : null;
      if (!s) return 'cuota sin suscripción local';
      const ya = await q1<{ id: number }>('SELECT id FROM pagos WHERE stripe_factura = $1', [inv.id]);
      if (ya) return 'cuota ya registrada';
      const p = await q1<{ id: number }>(`INSERT INTO pagos (origen, referencia, contacto_id, email, modo, importe, importe_mensual, lineas, estado, stripe_suscripcion, stripe_factura, livemode, pagado)
        VALUES ('cuota', $1, $2, $3, 'subscription', $4, $5, $6::jsonb, 'pagado', $7, $8, $9, now()) RETURNING id`,
        [s.referencia, s.contacto_id, s.email, inv.amount_paid / 100, num(s.importe_mensual), JSON.stringify(s.lineas), subId, inv.id, inv.livemode]);
      const factura = await proforma({ contactoId: s.contacto_id, receptor: { nombre: inv.customer_name ?? '', nif: inv.customer_tax_ids?.[0]?.value ?? '', email: inv.customer_email ?? s.email ?? '' }, concepto: `Cuota mensual · ${s.referencia}`, lineas: s.lineas, nota: `Cuota cobrada con Stripe (${inv.id}).` });
      await q('UPDATE pagos SET factura_id = $2 WHERE id = $1', [p!.id, factura]);
      await q(`UPDATE suscripciones SET estado = 'activa' WHERE stripe_suscripcion = $1`, [subId]);
      await tarea('facturas', `Emitir la factura de la cuota de ${s.referencia} (cobrada con Stripe).`, { pago_id: p!.id, factura_id: factura });
      await auditar('stripe', 'cuota_cobrada', `pago:${p!.id}`, { referencia: s.referencia, importe: inv.amount_paid / 100 }, 'cobros');
      return 'cuota registrada';
    }
    case 'invoice.payment_failed': {
      const inv = ev.data.object as Stripe.Invoice;
      const sub = inv.parent?.subscription_details?.subscription;
      const subId = typeof sub === 'string' ? sub : sub?.id;
      if (subId) await q(`UPDATE suscripciones SET estado = 'impagada' WHERE stripe_suscripcion = $1`, [subId]);
      await tarea('cobros', `Cobro fallido de la cuota ${inv.number ?? inv.id}: Stripe reintentará; avisa al cliente.`, { factura_stripe: inv.id, suscripcion: subId });
      return 'cuota impagada';
    }
    case 'customer.subscription.deleted': {
      const sub = ev.data.object as Stripe.Subscription;
      await q(`UPDATE suscripciones SET estado = 'cancelada', cancelada = now() WHERE stripe_suscripcion = $1`, [sub.id]);
      await tarea('cobros', `Suscripción cancelada (${sub.id}): desactiva el servicio y cierra el ciclo con el cliente.`, { suscripcion: sub.id });
      return 'suscripción cancelada';
    }
    case 'charge.refunded': {
      const ch = ev.data.object as Stripe.Charge;
      const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
      if (pi && ch.refunded) await q(`UPDATE pagos SET estado = 'reembolsado' WHERE stripe_pago = $1`, [pi]);
      await tarea('facturas', `Reembolso en Stripe (${ch.id}): si la factura ya estaba emitida, emite la rectificativa.`, { cargo: ch.id });
      return 'reembolso registrado';
    }
    default:
      return `sin acción para ${ev.type}`;
  }
}

async function marcarPagado(pago: Pago, s: Stripe.Checkout.Session): Promise<string> {
  const cambio = await q1<{ id: number }>(`UPDATE pagos SET estado = 'pagado', pagado = now() WHERE id = $1 AND estado IN ('pendiente','procesando') RETURNING id`, [pago.id]);
  if (!cambio) return 'ya estaba pagado';
  const d = s.customer_details;
  const email = d?.email?.toLowerCase() ?? null;
  const nombre = d?.name ?? null;
  const nif = d?.tax_ids?.[0]?.value?.toUpperCase() ?? null;
  const dir = d?.address ? [d.address.line1, d.address.line2, d.address.postal_code, d.address.city, d.address.country].filter(Boolean).join(', ') : '';
  const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id ?? null;
  const piId = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? null;

  // Contacto: el que ya teníamos o uno nuevo. Pagar no es dar consentimiento comercial.
  let contacto = pago.contacto_id;
  if (!contacto && email) contacto = (await q1<{ id: number }>('SELECT id FROM contactos WHERE lower(email) = $1 ORDER BY id LIMIT 1', [email]))?.id ?? null;
  if (!contacto) contacto = (await q1<{ id: number }>(`INSERT INTO contactos (nombre, email, telefono, origen, etapa, temperatura, puntuacion, interes) VALUES ($1, $2, $3, 'web', 'ganado', 'caliente', 100, $4) RETURNING id`, [nombre, email, d?.phone ?? null, pago.origen === 'producto' ? pago.referencia : null]))!.id;
  else await q(`UPDATE contactos SET etapa = 'ganado', temperatura = 'caliente', puntuacion = 100, actualizado = now() WHERE id = $1`, [contacto]);

  await q('UPDATE pagos SET contacto_id = $2, email = $3, nombre = $4, nif = $5, stripe_suscripcion = $6, stripe_pago = $7, livemode = $8 WHERE id = $1',
    [pago.id, contacto, email, nombre, nif, subId, piId, s.livemode]);

  const receptor = { nombre: nombre ?? '', nif: nif ?? '', email: email ?? '', domicilio: dir };
  let facturaId = pago.factura_id;
  if (pago.origen === 'producto') {
    facturaId = await proforma({ contactoId: contacto, receptor, concepto: pago.referencia, lineas: pago.lineas, nota: `Pagada con Stripe (${s.id}).` });
    const producto = (await q1<{ nombre: string }>('SELECT nombre FROM catalogo WHERE codigo = $1', [pago.referencia]))?.nombre ?? pago.referencia;
    await tarea('crm', `Activar ${producto} para ${nombre ?? email ?? 'el cliente'}: ya ha pagado.`, { pago_id: pago.id, contacto_id: contacto });
  } else if (pago.origen === 'presupuesto') {
    await q('UPDATE presupuestos SET pagado = now() WHERE id = $1', [pago.presupuesto_id]);
    facturaId = (await q1<{ id: number }>(`SELECT id FROM facturas WHERE presupuesto_id = $1 AND estado = 'proforma' ORDER BY id DESC LIMIT 1`, [pago.presupuesto_id]))?.id ?? null;
    await tarea('crm', `Poner en marcha ${pago.referencia}: el cliente ha pagado.`, { pago_id: pago.id, presupuesto_id: pago.presupuesto_id });
  } else if (pago.origen === 'factura') {
    await q(`UPDATE facturas SET estado = 'cobrada', cobrada = now() WHERE id = $1 AND estado IN ('emitida','enviada')`, [pago.factura_id]);
  }
  if (facturaId) await q('UPDATE pagos SET factura_id = $2 WHERE id = $1', [pago.id, facturaId]);
  if (facturaId && pago.origen !== 'factura') await tarea('facturas', `Emitir la factura de ${pago.referencia} (pagada con Stripe).`, { pago_id: pago.id, factura_id: facturaId });

  if (subId) {
    const recurrentes = pago.lineas.filter((l) => l.recurrente);
    await q(`INSERT INTO suscripciones (stripe_suscripcion, pago_id, referencia, contacto_id, email, importe_mensual, lineas) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      ON CONFLICT (stripe_suscripcion) DO NOTHING`, [subId, pago.id, pago.referencia, contacto, email, num(pago.importe_mensual), JSON.stringify(recurrentes)]);
  }
  await auditar('stripe', 'cobro', `pago:${pago.id}`, { origen: pago.origen, referencia: pago.referencia }, 'cobros');
  return 'pagado';
}

/** Proforma (no es factura fiscal): el owner la revisa y la emite con Veri*Factu desde la consola. */
async function proforma(e: { contactoId: number | null; receptor: Record<string, string>; concepto: string; lineas: LineaCobro[]; nota: string }): Promise<number> {
  const imp = importesCobro(e.lineas);
  const f = await q1<{ id: number }>(`INSERT INTO facturas (estado, contacto_id, receptor, concepto, base, iva_pct, iva, total, token_publico, notas)
    VALUES ('proforma', $1, $2::jsonb, $3, $4, 21, $5, $6, $7, $8) RETURNING id`,
    [e.contactoId, JSON.stringify(e.receptor), e.concepto, imp.base / 100, imp.iva / 100, imp.ahora / 100, token(), e.nota]);
  for (const [i, l] of e.lineas.entries()) {
    await q('INSERT INTO factura_lineas (factura_id, concepto, cantidad, precio, orden) VALUES ($1, $2, $3, $4, $5)', [f!.id, l.recurrente ? `${l.concepto} (mes en curso)` : l.concepto, l.cantidad, l.precio, i + 1]);
  }
  return f!.id;
}

async function tarea(agente: string, orden: string, entrada: Record<string, unknown>) {
  await q(`INSERT INTO tareas_agente (agente, orden, origen, estado, entrada) VALUES ($1, $2, 'web', 'pendiente', $3::jsonb)`, [agente, orden, JSON.stringify(entrada)]);
}
