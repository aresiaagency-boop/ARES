import 'server-only';
import { randomBytes } from 'node:crypto';
import type Stripe from 'stripe';
import { q, q1, auditar, num } from './db';
import { esDeAres, importesCobro, lineasDeProducto, parametrosCheckout, type FilaCatalogo, type LineaCobro, type Origen } from './cobros';
import { origenApp, stripe } from './stripe';

type Resultado = { ok: true; url: string } | { ok: false; error: string; status: number; reintentar?: boolean };
const ABRIENDO: Resultado = { ok: false, error: 'Estamos abriendo tu pago seguro: un momento.', status: 409, reintentar: true };
const token = () => randomBytes(18).toString('base64url');

/** Solo se vuelve a una página de la propia app: compara el origen completo, no un prefijo del texto. */
function volverSeguro(v: string | undefined, porDefecto: string): string {
  if (!v) return porDefecto;
  try {
    const u = new URL(v);
    return u.origin === new URL(origenApp()).origin ? u.toString() : porDefecto;
  } catch {
    return porDefecto;
  }
}

type LineaPresupuesto = { concepto: string; cantidad: string; precio: string; recurrente: boolean };
const aCobro = (ls: LineaPresupuesto[]): LineaCobro[] => ls.map((l) => ({ concepto: l.concepto, cantidad: num(l.cantidad), precio: num(l.precio), recurrente: l.recurrente }));

/** Lo que se cobra hoy por un presupuesto (alta + primer mes) y su cuota, en céntimos, y si ya está pagado
 *  por cualquier camino: su enlace /p, su factura /f o un pago confirmado. Lo usan /p, /f y abrirCobro. */
export async function situacionPresupuesto(id: number): Promise<{ pagado: boolean; ahora: number; mensual: number }> {
  const p = await q1<{ pagado: string | null; iva_pct: string; cobrada: boolean; pago: boolean }>(`SELECT p.pagado, p.iva_pct,
      EXISTS (SELECT 1 FROM facturas f WHERE f.presupuesto_id = p.id AND f.estado = 'cobrada') AS cobrada,
      EXISTS (SELECT 1 FROM pagos g WHERE g.presupuesto_id = p.id AND g.estado = 'pagado') AS pago
    FROM presupuestos p WHERE p.id = $1`, [id]);
  const ls = await q<LineaPresupuesto>('SELECT concepto, cantidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden', [id]);
  const imp = importesCobro(aCobro(ls), num(p?.iva_pct ?? 21));
  return { pagado: !!(p?.pagado || p?.cobrada || p?.pago), ahora: imp.ahora, mensual: imp.mensual };
}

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
    if ((await situacionPresupuesto(p.id)).pagado) return { ok: false, error: 'Este presupuesto ya está pagado.', status: 409 };
    const ls = await q<LineaPresupuesto>('SELECT concepto, cantidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden', [p.id]);
    origen = 'presupuesto'; referencia = p.numero; titulo = `${p.titulo} (${p.numero})`; ivaPct = num(p.iva_pct);
    lineas = aCobro(ls);
    presupuestoId = p.id; contactoId = p.contacto_id;
    volver = `${origenApp()}/p/${e.presupuesto}`;
  } else if (e.factura) {
    const f = await q1<{ id: number; codigo: string | null; estado: string; concepto: string | null; iva_pct: string; contacto_id: number | null; presupuesto_id: number | null }>(
      'SELECT id, codigo, estado, concepto, iva_pct, contacto_id, presupuesto_id FROM facturas WHERE token_publico = $1', [e.factura]);
    if (!f) return { ok: false, error: 'Factura no encontrada.', status: 404 };
    if (!['emitida', 'enviada'].includes(f.estado)) return { ok: false, error: f.estado === 'cobrada' ? 'Esta factura ya está cobrada.' : 'Esta factura aún no se puede pagar.', status: 409 };
    if (f.presupuesto_id) {
      // La factura de un presupuesto aceptado cubre lo mismo que su enlace /p: se paga por ese único camino
      // (un solo cobro, que además pone en marcha la cuota). Así no hay dos pagos por el mismo trabajo.
      const pt = await q1<{ token_publico: string; estado: string }>('SELECT token_publico, estado FROM presupuestos WHERE id = $1', [f.presupuesto_id]);
      if (pt?.estado === 'aceptado') return abrirCobro({ presupuesto: pt.token_publico, email: e.email, volver: volverSeguro(e.volver, `${origenApp()}/f/${e.factura}`) });
    }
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
  if (presupuestoId || facturaId) {
    const abierto = await pagoAbierto(presupuestoId, facturaId, imp.ahora);
    if (abierto) return abierto;
  }
  // Los índices únicos de la 007 dejan un solo pago abierto por presupuesto o factura: si otro clic se adelantó,
  // no se abre una segunda sesión de Stripe, se reutiliza la suya.
  const pago = await q1<{ id: number }>(`INSERT INTO pagos (origen, referencia, presupuesto_id, factura_id, contacto_id, email, modo, importe, importe_mensual, iva_pct, lineas)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text::jsonb) ON CONFLICT DO NOTHING RETURNING id`,
    [origen, referencia, presupuestoId, facturaId, contactoId, e.email ?? null, imp.mensual > 0 ? 'subscription' : 'payment', imp.ahora / 100, imp.mensual ? imp.mensual / 100 : null, ivaPct, JSON.stringify(lineas)]);
  if (!pago) return (await pagoAbierto(presupuestoId, facturaId, imp.ahora)) ?? ABRIENDO;
  const params = parametrosCheckout({ origen, referencia, titulo, lineas, ivaPct, email: e.email, pagoId: pago!.id, urlOk: `${origenApp()}/pago/ok`, urlCancelar: volverSeguro(e.volver, volver) });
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

/** Si ya hay un cobro en marcha para lo mismo, se reutiliza su sesión de Stripe (o se avisa) en vez de abrir otra:
 *  dos pestañas o dos enlaces no pueden acabar en dos cargos. */
async function pagoAbierto(presupuestoId: number | null, facturaId: number | null, ahora: number): Promise<Resultado | null> {
  const previos = await q<{ id: number; estado: string; stripe_sesion: string | null; reciente: boolean }>(`SELECT id, estado, stripe_sesion, creado > now() - interval '90 seconds' AS reciente FROM pagos
    WHERE estado IN ('pendiente','procesando') AND (presupuesto_id = $1 OR factura_id = $2) ORDER BY id DESC`, [presupuestoId, facturaId]);
  for (const g of previos) {
    if (g.estado === 'procesando') return { ok: false, error: 'Tu pago se está confirmando (adeudo o transferencia). Te avisamos en cuanto llegue.', status: 409 };
    if (!g.stripe_sesion) {
      // Otra petición lo está abriendo ahora mismo (espera a Stripe): no se toca, se pide reintentar.
      if (g.reciente) return ABRIENDO;
      await q(`UPDATE pagos SET estado = 'fallido' WHERE id = $1 AND estado = 'pendiente' AND stripe_sesion IS NULL`, [g.id]);
      continue;
    }
    let s: Stripe.Checkout.Session;
    try {
      s = await stripe().checkout.sessions.retrieve(g.stripe_sesion);
    } catch {
      return { ok: false, error: 'No podemos comprobar tu pago anterior ahora mismo. Inténtalo en unos minutos.', status: 502 };
    }
    if (s.status === 'complete') return { ok: false, error: 'Tu pago se está confirmando. En unos segundos verás el presupuesto como pagado.', status: 409 };
    if (s.status === 'open' && s.url && (s.amount_total == null || s.amount_total === ahora)) return { ok: true, url: s.url };
    if (s.status === 'open') await stripe().checkout.sessions.expire(s.id).catch(() => undefined);
    await q(`UPDATE pagos SET estado = 'caducado' WHERE id = $1 AND estado = 'pendiente'`, [g.id]);
  }
  return null;
}

/** PaymentIntent con el que se pagó una factura de Stripe (cuotas y primer cobro de una suscripción). */
async function piDeFactura(factura: string): Promise<string | null> {
  return stripe().invoicePayments.list({ invoice: factura, limit: 1 }).then((r) => {
    const x = r.data[0]?.payment?.payment_intent;
    return typeof x === 'string' ? x : x?.id ?? null;
  }).catch(() => null);
}

/** Los cargos de las cuotas los crea Stripe Billing sin nuestra metadata: un reembolso es nuestro si su PaymentIntent
 *  es de un pago registrado aquí (la cuenta de Stripe es compartida, así que nunca se adivina). */
async function cargoNuestro(ev: Stripe.Event): Promise<boolean> {
  if (ev.type !== 'charge.refunded') return false;
  const ch = ev.data.object as Stripe.Charge;
  const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
  return !!pi && !!(await q1('SELECT 1 FROM pagos WHERE stripe_pago = $1', [pi]));
}

type Pago = { id: number; origen: Origen | 'cuota'; referencia: string; presupuesto_id: number | null; factura_id: number | null; contacto_id: number | null; estado: string; lineas: LineaCobro[]; iva_pct: string; importe_mensual: string | null; modo: string };

/** Lo que hay que pedir a Stripe para procesar un evento, resuelto ANTES de la transacción: dentro de ella una
 *  llamada lenta retendría la conexión y las filas bloqueadas (y en modo demo pararía toda la app). */
export type Previo = { pi: string | null };
export async function prepararEvento(ev: Stripe.Event): Promise<Previo> {
  if (!esDeAres(ev.data.object as unknown as Parameters<typeof esDeAres>[0])) return { pi: null };
  if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    const s = ev.data.object as Stripe.Checkout.Session;
    // En modo suscripción Checkout no trae payment_intent: el del primer cobro está en su factura inicial.
    const directo = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id;
    const factura = typeof s.invoice === 'string' ? s.invoice : s.invoice?.id;
    return { pi: directo ?? (factura ? await piDeFactura(factura) : null) };
  }
  if (ev.type === 'invoice.paid') return { pi: await piDeFactura((ev.data.object as Stripe.Invoice).id) };
  return { pi: null };
}

/** Procesa un evento verificado. Devuelve una nota para el registro; los efectos son idempotentes. */
export async function procesarEvento(ev: Stripe.Event, previo: Previo = { pi: null }): Promise<string> {
  const obj = ev.data.object as unknown as Record<string, unknown>;
  if (!esDeAres(obj as Parameters<typeof esDeAres>[0]) && !(await cargoNuestro(ev))) return 'ignorado: no es de A.R.E.S.';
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
      return marcarPagado(pago, s, previo.pi);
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
      const sub = inv.parent?.subscription_details?.subscription;
      const subId = typeof sub === 'string' ? sub : sub?.id;
      if (inv.billing_reason === 'subscription_create') {
        // El pago lo registra checkout.session.completed; aquí solo se asegura su PaymentIntent (puede llegar antes o después).
        const pi = subId ? previo.pi : null;
        if (pi) await q(`UPDATE pagos SET stripe_pago = coalesce(stripe_pago, $2) WHERE stripe_suscripcion = $1 AND origen <> 'cuota'`, [subId, pi]);
        return 'primera cuota: la registra checkout.session.completed';
      }
      const s = subId ? await q1<{ referencia: string; contacto_id: number | null; email: string | null; lineas: LineaCobro[]; importe_mensual: string; iva_pct: string | null }>(
        'SELECT s.*, g.iva_pct FROM suscripciones s LEFT JOIN pagos g ON g.id = s.pago_id WHERE s.stripe_suscripcion = $1', [subId]) : null;
      if (!s) {
        // Nunca en silencio: o es la suscripción de un cobro duplicado que sigue viva, o algo que el owner debe mirar.
        const dup = subId ? await q1<{ referencia: string }>('SELECT referencia FROM pagos WHERE stripe_suscripcion = $1 AND duplicado LIMIT 1', [subId]) : null;
        await tarea('cobros', dup
          ? `Se ha cobrado una cuota de la suscripción duplicada ${subId} (${dup.referencia}): cancélala en Stripe y reembolsa esta cuota (${inv.id}).`
          : `Cuota cobrada de una suscripción sin registro aquí (${subId ?? 'sin id'}, ${inv.id}): revísala en Stripe.`, { factura_stripe: inv.id, suscripcion: subId });
        return dup ? 'cuota de suscripción duplicada: tarea para el owner' : 'cuota sin suscripción local: tarea para el owner';
      }
      const ya = await q1<{ id: number }>('SELECT id FROM pagos WHERE stripe_factura = $1', [inv.id]);
      if (ya) return 'cuota ya registrada';
      const iva = num(s.iva_pct ?? 21);
      const trabajo = (await q1<{ nombre: string }>('SELECT nombre FROM catalogo WHERE codigo = $1', [s.referencia]))?.nombre ?? s.referencia;
      const pi = previo.pi;
      const p = await q1<{ id: number }>(`INSERT INTO pagos (origen, referencia, contacto_id, email, modo, importe, importe_mensual, iva_pct, lineas, estado, stripe_suscripcion, stripe_factura, stripe_pago, livemode, pagado)
        VALUES ('cuota', $1, $2, $3, 'subscription', $4, $5, $6, $7::text::jsonb, 'pagado', $8, $9, $10, $11, now()) RETURNING id`,
        [s.referencia, s.contacto_id, s.email, inv.amount_paid / 100, num(s.importe_mensual), iva, JSON.stringify(s.lineas), subId, inv.id, pi, inv.livemode]);
      const factura = await proforma({ contactoId: s.contacto_id, receptor: { nombre: inv.customer_name ?? '', nif: inv.customer_tax_ids?.[0]?.value ?? '', email: inv.customer_email ?? s.email ?? '' }, concepto: `Cuota mensual · ${trabajo}`, lineas: s.lineas, ivaPct: iva, nota: `Cuota cobrada con Stripe (${inv.id}).` });
      await q('UPDATE pagos SET factura_id = $2 WHERE id = $1', [p!.id, factura]);
      // Una cuota que llega tarde (reintento) no resucita una suscripción ya cancelada.
      await q(`UPDATE suscripciones SET estado = 'activa' WHERE stripe_suscripcion = $1 AND estado <> 'cancelada'`, [subId]);
      await tarea('facturas', `Emitir la factura de la cuota de ${trabajo} (cobrada con Stripe).`, { pago_id: p!.id, factura_id: factura });
      await auditar('stripe', 'cuota_cobrada', `pago:${p!.id}`, { referencia: s.referencia, importe: inv.amount_paid / 100 }, 'cobros');
      return 'cuota registrada';
    }
    case 'invoice.payment_failed': {
      const inv = ev.data.object as Stripe.Invoice;
      const sub = inv.parent?.subscription_details?.subscription;
      const subId = typeof sub === 'string' ? sub : sub?.id;
      // Un aviso de impago tardío (reintento de Stripe) no cambia una suscripción que ya se canceló.
      if (subId) await q(`UPDATE suscripciones SET estado = 'impagada' WHERE stripe_suscripcion = $1 AND estado <> 'cancelada'`, [subId]);
      await tarea('cobros', `Cobro fallido de la cuota ${inv.number ?? inv.id}: Stripe reintentará; avisa al cliente.`, { factura_stripe: inv.id, suscripcion: subId });
      return 'cuota impagada';
    }
    case 'customer.subscription.deleted': {
      const sub = ev.data.object as Stripe.Subscription;
      const local = await q(`UPDATE suscripciones SET estado = 'cancelada', cancelada = now() WHERE stripe_suscripcion = $1 AND estado <> 'cancelada' RETURNING stripe_suscripcion`, [sub.id]);
      if (!local.length) {
        // Nada que desactivar: era la suscripción de un cobro duplicado, ya estaba cancelada o no es de aquí.
        const motivo = (await q1('SELECT 1 FROM pagos WHERE stripe_suscripcion = $1 AND duplicado', [sub.id])) ? 'duplicada'
          : (await q1('SELECT 1 FROM suscripciones WHERE stripe_suscripcion = $1', [sub.id])) ? 'ya cancelada' : 'sin registro local';
        await auditar('stripe', 'suscripcion_cancelada_sin_cambios', sub.id, { motivo }, 'cobros');
        return `suscripción ${motivo}: nada que desactivar`;
      }
      await tarea('cobros', `Suscripción cancelada (${sub.id}): desactiva el servicio y cierra el ciclo con el cliente.`, { suscripcion: sub.id });
      return 'suscripción cancelada';
    }
    case 'charge.refunded': {
      const ch = ev.data.object as Stripe.Charge;
      const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
      const r = pi && ch.refunded ? await q<{ duplicado: boolean; referencia: string }>(`UPDATE pagos SET estado = 'reembolsado' WHERE stripe_pago = $1 RETURNING duplicado, referencia`, [pi]) : [];
      if (r.length && r.every((x) => x.duplicado)) {
        await auditar('stripe', 'duplicado_reembolsado', pi ?? ch.id, { referencia: r[0].referencia }, 'cobros');
        return 'reembolso del cobro duplicado registrado';
      }
      await tarea('facturas', `Reembolso en Stripe (${ch.id}${r[0] ? `, ${r[0].referencia}` : ''}): si su factura ya estaba emitida, emite la rectificativa; si era proforma, anúlala.`, { cargo: ch.id });
      return 'reembolso registrado';
    }
    default:
      return `sin acción para ${ev.type}`;
  }
}

async function marcarPagado(pago: Pago, s: Stripe.Checkout.Session, piPrevio: string | null): Promise<string> {
  // Si Stripe dice que está pagado, es dinero real aunque aquí constara como fallido o caducado (una sesión que se
  // pagó mientras se daba por perdida): se registra y el cerrojo del presupuesto o la factura decide si es un duplicado.
  const cambio = await q1<{ id: number }>(`UPDATE pagos SET estado = 'pagado', pagado = now() WHERE id = $1 AND estado IN ('pendiente','procesando','fallido','caducado') RETURNING id`, [pago.id]);
  if (!cambio) return 'ya estaba pagado';
  const d = s.customer_details;
  const email = d?.email?.toLowerCase() ?? null;
  const nombre = d?.name?.trim() || null;
  const nif = d?.tax_ids?.[0]?.value?.toUpperCase() ?? null;
  const dir = d?.address ? [d.address.line1, d.address.line2, d.address.postal_code, d.address.city, d.address.country].filter(Boolean).join(', ') : '';
  const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id ?? null;
  const piId = (typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id) ?? piPrevio;

  // Contacto: el que ya teníamos o uno nuevo. Pagar no es dar consentimiento comercial.
  // Se busca por email y por teléfono (Checkout pide los dos): quien ya escribió por WhatsApp y paga con otro email
  // es el mismo contacto, y un INSERT chocaría con el teléfono único.
  let contacto = pago.contacto_id;
  const telefono = d?.phone?.replace(/\s/g, '') || null;
  const buscar = async () => (await q1<{ id: number }>(`SELECT id FROM contactos WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND telefono IN ($2, ltrim($2, '+'), '+' || ltrim($2, '+'))) ORDER BY id LIMIT 1`, [email, telefono]))?.id ?? null;
  if (!contacto && (email || telefono)) contacto = await buscar();
  if (!contacto) contacto = (await q1<{ id: number }>(`INSERT INTO contactos (nombre, email, telefono, origen, etapa, temperatura, puntuacion, interes) VALUES ($1, $2, $3, 'web', 'ganado', 'caliente', 100, $4) ON CONFLICT DO NOTHING RETURNING id`, [nombre, email, telefono, pago.origen === 'producto' ? pago.referencia : null]))?.id ?? await buscar();
  else await q(`UPDATE contactos SET etapa = 'ganado', temperatura = 'caliente', puntuacion = 100, actualizado = now() WHERE id = $1`, [contacto]);

  await q('UPDATE pagos SET contacto_id = $2, email = $3, nombre = $4, nif = $5, stripe_suscripcion = $6, stripe_pago = $7, livemode = $8 WHERE id = $1',
    [pago.id, contacto, email, nombre, nif, subId, piId, s.livemode]);

  const receptor = { nombre: nombre ?? '', nif: nif ?? '', email: email ?? '', domicilio: dir };
  let facturaId = pago.factura_id;
  let nombreTrabajo = pago.referencia;
  if (pago.origen === 'producto') {
    const producto = (await q1<{ nombre: string }>('SELECT nombre FROM catalogo WHERE codigo = $1', [pago.referencia]))?.nombre ?? pago.referencia;
    facturaId = await proforma({ contactoId: contacto, receptor, concepto: producto, lineas: pago.lineas, ivaPct: num(pago.iva_pct), nota: `Pagada con Stripe (${s.id}).` });
    nombreTrabajo = producto;
    await tarea('crm', `Activar ${producto} para ${nombre || email || 'el cliente'}: ya ha pagado.`, { pago_id: pago.id, contacto_id: contacto });
  } else if (pago.origen === 'presupuesto') {
    const primero = await q1<{ id: number }>('UPDATE presupuestos SET pagado = now() WHERE id = $1 AND pagado IS NULL RETURNING id', [pago.presupuesto_id]);
    if (!primero) return duplicado(pago, piId, s.id, subId);
    // Su factura (la proforma que nació al aceptar): si el owner ya la emitió, queda cobrada; si no, nacerá cobrada al emitirla.
    const f = await q1<{ id: number; estado: string }>(`SELECT id, estado FROM facturas WHERE presupuesto_id = $1 AND estado IN ('proforma','emitida','enviada','cobrada') ORDER BY id DESC LIMIT 1`, [pago.presupuesto_id]);
    facturaId = f?.id ?? null;
    if (f && ['emitida', 'enviada'].includes(f.estado)) await q(`UPDATE facturas SET estado = 'cobrada', cobrada = now() WHERE id = $1 AND estado IN ('emitida','enviada')`, [f.id]);
    await tarea('crm', `Poner en marcha ${pago.referencia}: el cliente ha pagado.`, { pago_id: pago.id, presupuesto_id: pago.presupuesto_id });
  } else if (pago.origen === 'factura') {
    const cobrada = await q1<{ presupuesto_id: number | null }>(`UPDATE facturas SET estado = 'cobrada', cobrada = now() WHERE id = $1 AND estado IN ('emitida','enviada') RETURNING presupuesto_id`, [pago.factura_id]);
    if (!cobrada) return duplicado(pago, piId, s.id, subId);
    if (cobrada.presupuesto_id) await q('UPDATE presupuestos SET pagado = coalesce(pagado, now()) WHERE id = $1', [cobrada.presupuesto_id]);
  }
  if (facturaId) await q('UPDATE pagos SET factura_id = $2 WHERE id = $1', [pago.id, facturaId]);
  const pendienteDeEmitir = facturaId ? (await q1<{ estado: string }>('SELECT estado FROM facturas WHERE id = $1', [facturaId]))?.estado === 'proforma' : false;
  if (pendienteDeEmitir && pago.origen !== 'factura') await tarea('facturas', `Emitir la factura de ${nombreTrabajo} (pagada con Stripe).`, { pago_id: pago.id, factura_id: facturaId });

  if (subId) {
    const recurrentes = pago.lineas.filter((l) => l.recurrente);
    await q(`INSERT INTO suscripciones (stripe_suscripcion, pago_id, referencia, contacto_id, email, importe_mensual, lineas) VALUES ($1, $2, $3, $4, $5, $6, $7::text::jsonb)
      ON CONFLICT (stripe_suscripcion) DO NOTHING`, [subId, pago.id, pago.referencia, contacto, email, num(pago.importe_mensual), JSON.stringify(recurrentes)]);
  }
  await auditar('stripe', 'cobro', `pago:${pago.id}`, { origen: pago.origen, referencia: pago.referencia }, 'cobros');
  return 'pagado';
}

/** Un segundo cobro por algo ya pagado (dos pestañas a la vez, o /p y /f antes de este arreglo). No se reembolsa solo:
 *  reembolsos y cancelaciones los hace el owner en Stripe, así que se le deja la tarea con todo lo necesario. */
async function duplicado(pago: Pago, pi: string | null, sesion: string, subId: string | null): Promise<string> {
  await q(`UPDATE pagos SET duplicado = true, stripe_pago = coalesce(stripe_pago, $2), stripe_suscripcion = coalesce(stripe_suscripcion, $3) WHERE id = $1`, [pago.id, pi, subId]);
  const cargo = pi ? `el pago ${pi}` : `el cargo de la sesión ${sesion}`;
  await tarea('cobros', `Cobro duplicado de ${pago.referencia}: ya estaba pagado. Reembolsa ${cargo} en Stripe${subId ? ` y cancela la suscripción ${subId}` : ''}.`, { pago_id: pago.id, pago_stripe: pi, sesion, suscripcion: subId });
  await auditar('stripe', 'cobro_duplicado', `pago:${pago.id}`, { referencia: pago.referencia, pago_stripe: pi, sesion }, 'cobros');
  return 'duplicado: tarea de reembolso para el owner';
}

/** Proforma (no es factura fiscal): el owner la revisa y la emite con Veri*Factu desde la consola. */
async function proforma(e: { contactoId: number | null; receptor: Record<string, string>; concepto: string; lineas: LineaCobro[]; ivaPct: number; nota: string }): Promise<number> {
  const imp = importesCobro(e.lineas, e.ivaPct);
  const f = await q1<{ id: number }>(`INSERT INTO facturas (estado, contacto_id, receptor, concepto, base, iva_pct, iva, total, token_publico, notas)
    VALUES ('proforma', $1, $2::text::jsonb, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [e.contactoId, JSON.stringify(e.receptor), e.concepto, imp.base / 100, e.ivaPct, imp.iva / 100, imp.ahora / 100, token(), e.nota]);
  for (const [i, l] of e.lineas.entries()) {
    await q('INSERT INTO factura_lineas (factura_id, concepto, cantidad, precio, orden) VALUES ($1, $2, $3, $4, $5)', [f!.id, l.recurrente ? `${l.concepto} (mes en curso)` : l.concepto, l.cantidad, l.precio, i + 1]);
  }
  return f!.id;
}

/** Lo que un cobro deja al owner (emitir, activar, reembolsar, avisar). Nace «espera_aprobacion»: no entra en la cola
 *  de n8n (ningún agente puede reembolsar ni emitir) y se ve en Cobros y en Mission Control hasta que el owner la cierra. */
async function tarea(agente: string, orden: string, entrada: Record<string, unknown>) {
  await q(`INSERT INTO tareas_agente (agente, orden, origen, estado, entrada) VALUES ($1, $2, 'web', 'espera_aprobacion', $3::text::jsonb)`, [agente, orden, JSON.stringify({ ...entrada, cobro: true })]);
}
