#!/usr/bin/env node
// Prueba de punta a punta de los cobros contra la app en marcha y el Stripe simulado (scripts/stripe-simulado.py):
// presupuesto → aceptar → emitir → clics simultáneos en /p y /f → pago → y CADA tipo de evento del webhook,
// que debe responder 200 (un 500 deja a Stripe reintentando y al owner sin saberlo).
// Uso: node scripts/prueba-cobros.mjs http://localhost:3300   (lo lanza scripts/prueba-cobros.sh)
import { createHmac, randomUUID } from 'node:crypto';

const B = (process.argv[2] ?? 'http://localhost:3300').replace(/\/$/, '');
const S = 'http://127.0.0.1:12111';
const WH = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_pruebalocal';
let ok = 0, ko = 0;
let errorProvocado = false; // el fallo a medias de la sección 3c deja su línea en el log a propósito
const comprobar = (nombre, cumple, detalle = '') => {
  cumple ? ok++ : ko++;
  console.log(`${cumple ? '  ✓' : '  ✗'} ${nombre}${cumple ? '' : `  → ${String(detalle).slice(0, 300)}`}`);
};
const ip = () => ({ 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
const json = (r) => r.json().catch(() => ({}));
const post = (url, cuerpo, cab = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cab }, body: JSON.stringify(cuerpo) });

// Sesión del owner (proveedor «owner» de NextAuth)
let cookies = '';
const guardar = (r) => { for (const c of r.headers.getSetCookie?.() ?? []) cookies += `${c.split(';')[0]}; `; };
const conSesion = (url, init = {}) => fetch(url, { ...init, headers: { ...(init.headers ?? {}), cookie: cookies }, redirect: 'manual' });
{
  const r = await fetch(`${B}/api/auth/csrf`); guardar(r);
  const { csrfToken } = await r.json();
  const login = await fetch(`${B}/api/auth/callback/owner`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookies },
    body: new URLSearchParams({ csrfToken, email: process.env.OWNER_EMAILS ?? 'owner@ares.test', password: process.env.OWNER_PASSWORD ?? 'clave-de-prueba', json: 'true' }) });
  guardar(login);
}
const accion = (a, id) => conSesion(`${B}/api/acciones`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: a, id }) });

async function webhook(tipo, objeto, firma = true) {
  const cuerpo = JSON.stringify({ id: `evt_p_${randomUUID().slice(0, 12)}`, object: 'event', type: tipo, data: { object: objeto } });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', firma ? WH : 'whsec_otro').update(`${t}.${cuerpo}`).digest('hex');
  const r = await fetch(`${B}/api/pagos/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${v1}` }, body: cuerpo });
  return { status: r.status, texto: await r.text(), cuerpo };
}
const sesion = async (url) => (await fetch(`${S}/v1/checkout/sessions/${url.split('/').pop()}`)).json();
const pagar = async (ses, extra = {}) => {
  await fetch(`${S}/__simular/completar/${ses.id}`, { method: 'POST' });
  return webhook('checkout.session.completed', { ...ses, status: 'complete', payment_status: 'paid', ...extra });
};

// 1. Presupuesto de demo: aprobar, aceptar (una sola vez) y emitir su factura
comprobar('aprobar el presupuesto de demo', (await accion('presupuesto.aprobar', 1)).ok);
const acepta = await post(`${B}/api/presupuestos/demo-p-0001`, { decision: 'aceptar', nif: 'B07123458', razon_social: 'Inmo Demo SL' }, ip());
const otraVez = await post(`${B}/api/presupuestos/demo-p-0001`, { decision: 'aceptar' }, ip());
comprobar('aceptar una vez (y la segunda, 409)', acepta.ok && otraVez.status === 409, `${acepta.status} ${otraVez.status}`);
let emitida = false;
for (let id = 1; id <= 6 && !emitida; id++) emitida = (await accion('factura.emitir', id)).ok;
comprobar('emitir la factura del presupuesto (receptor con NIF)', emitida);
const ftok = ((await (await conSesion(`${B}/consola/facturas`)).text()).match(/\/f\/([A-Za-z0-9_-]{16,})/) ?? [])[1];
comprobar('enlace público /f de la factura', !!ftok);

// 2. Ocho clics a la vez mezclando /p y /f: una sola sesión de Stripe
const clics = await Promise.all(Array.from({ length: 8 }, (_, i) => post(`${B}/api/pagos/checkout`, i % 2 ? { factura: ftok } : { presupuesto: 'demo-p-0001' }, ip()).then(async (r) => ({ s: r.status, d: await json(r) }))));
const urls = new Set(clics.filter((c) => c.s === 200).map((c) => c.d.url));
comprobar('8 clics simultáneos: una sola sesión', urls.size === 1 && clics.every((c) => c.s === 200 || (c.s === 409 && c.d.reintentar)), JSON.stringify(clics.map((c) => c.s)));
await new Promise((ok) => setTimeout(ok, 300));
const otra = await json(await post(`${B}/api/pagos/checkout`, { factura: ftok }, ip()));
comprobar('al reintentar, la misma sesión', urls.has(otra.url), JSON.stringify(otra));
const ses = await sesion(otra.url);
comprobar('Stripe cobra lo que se anuncia (alta + primer mes)', ses.amount_total === 120637, ses.amount_total);

// 3. Pago con un cliente que ya existía por teléfono y paga con otro email (no debe chocar con el teléfono único)
const cliente = { customer_details: { email: 'otro-email@ejemplo-demo.de', name: 'Jonas', phone: '+49170000002', tax_ids: [{ value: 'B07123458' }] } };
let r = await pagar(ses, { subscription: 'sub_P1', invoice: 'in_P1', ...cliente });
comprobar('checkout.session.completed con cuota → 200 pagado', r.status === 200 && /pagado/.test(r.texto), r.texto);
r = await webhook('invoice.paid', { id: 'in_P1', object: 'invoice', billing_reason: 'subscription_create', amount_paid: 120637, livemode: false, parent: { subscription_details: { subscription: 'sub_P1', metadata: { app: 'ares' } } } });
comprobar('invoice.paid (alta) → 200', r.status === 200, r.texto);
r = await webhook('invoice.paid', { id: 'in_P2', object: 'invoice', billing_reason: 'subscription_cycle', amount_paid: 23837, livemode: false, customer_email: 'otro-email@ejemplo-demo.de', parent: { subscription_details: { subscription: 'sub_P1', metadata: { app: 'ares' } } } });
comprobar('invoice.paid (cuota) → 200 con proforma', r.status === 200 && /cuota/.test(r.texto), r.texto);
r = await webhook('invoice.payment_failed', { id: 'in_P3', object: 'invoice', billing_reason: 'subscription_cycle', livemode: false, parent: { subscription_details: { subscription: 'sub_P1', metadata: { app: 'ares' } } } });
comprobar('invoice.payment_failed → 200', r.status === 200, r.texto);
r = await webhook('charge.refunded', { id: 'ch_P2', object: 'charge', refunded: true, payment_intent: 'pi_in_P2', metadata: {} });
comprobar('charge.refunded de una cuota → 200 reembolso', r.status === 200 && /reembolso/.test(r.texto), r.texto);
r = await webhook('customer.subscription.deleted', { id: 'sub_P1', object: 'subscription', metadata: { app: 'ares' } });
comprobar('customer.subscription.deleted → 200 cancelada', r.status === 200 && /cancelada/.test(r.texto), r.texto);
r = await webhook('customer.subscription.deleted', { id: 'sub_P1', object: 'subscription', metadata: { app: 'ares' } });
comprobar('cancelarla otra vez → 200 sin desactivar', r.status === 200 && /ya cancelada/.test(r.texto), r.texto);
// Avisos tardíos de una suscripción ya cancelada (Stripe reintenta): no la resucitan ni la marcan impagada.
const estadoSub = async (sub) => {
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import('postgres');
    const sql = postgres(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'off' ? false : 'require', max: 1, onnotice: () => {} });
    try { return (await sql`SELECT estado FROM suscripciones WHERE stripe_suscripcion = ${sub}`)[0]?.estado ?? null; } finally { await sql.end({ timeout: 5 }); }
  }
  const html = await (await conSesion(`${B}/consola/cobros`)).text();
  return (html.match(new RegExp(`${sub}[\\s\\S]{0,1500}?>(activa|impagada|cancelada)<`)) ?? [])[1] ?? null;
};
r = await webhook('invoice.payment_failed', { id: 'in_P4', object: 'invoice', billing_reason: 'subscription_cycle', livemode: false, parent: { subscription_details: { subscription: 'sub_P1', metadata: { app: 'ares' } } } });
comprobar('impago tardío de una suscripción cancelada → sigue cancelada', r.status === 200 && (await estadoSub('sub_P1')) === 'cancelada', `${r.texto} · ${await estadoSub('sub_P1')}`);
r = await webhook('invoice.paid', { id: 'in_P5', object: 'invoice', billing_reason: 'subscription_cycle', amount_paid: 23837, livemode: false, customer_email: 'otro-email@ejemplo-demo.de', parent: { subscription_details: { subscription: 'sub_P1', metadata: { app: 'ares' } } } });
comprobar('cuota tardía de una suscripción cancelada → sigue cancelada', r.status === 200 && (await estadoSub('sub_P1')) === 'cancelada', `${r.texto} · ${await estadoSub('sub_P1')}`);

// Stripe lento no para la app: lo que se pide a Stripe va antes de la transacción (en demo, PGlite bloquearía todo).
await fetch(`${S}/__simular/retraso/2`, { method: 'POST' });
const lento = webhook('invoice.paid', { id: 'in_lento', object: 'invoice', billing_reason: 'subscription_create', amount_paid: 100, livemode: false, parent: { subscription_details: { subscription: 'sub_lento', metadata: { app: 'ares' } } } });
await new Promise((ok) => setTimeout(ok, 500));
const t0 = Date.now();
const pLento = await fetch(`${B}/p/demo-p-0001`);
const espera = Date.now() - t0;
const rl = await lento;
await fetch(`${S}/__simular/retraso/0`, { method: 'POST' });
comprobar('con Stripe tardando 2 s, el resto de la app responde al momento', pLento.ok && espera < 1200 && rl.status === 200, `${espera} ms · webhook ${rl.status}`);

// 3b. Cliente que escribió por WhatsApp (teléfono guardado sin «+») y paga un producto con otro email:
// el pago no hereda contacto, así que aquí sí se prueba la búsqueda por teléfono. No debe nacer otro contacto.
const NOMBRE_WA = 'Cliente WhatsApp Prueba';
const lead = await post(`${B}/api/leads`, { nombre: NOMBRE_WA, telefono: '34655443322', sector: 'restauracion', mensaje: 'Quiero FLYDISH para mi bar', acepta_privacidad: true }, ip());
const veces = async () => ((await (await conSesion(`${B}/consola/crm`)).text()).match(new RegExp(NOMBRE_WA, 'g')) ?? []).length;
const antesWa = await veces();
const prodWa = await json(await post(`${B}/api/pagos/checkout`, { producto: 'flydish' }, ip()));
r = await pagar(await sesion(prodWa.url ?? ''), { payment_intent: 'pi_wa', customer_details: { email: 'otro-wa@ejemplo-demo.es', name: NOMBRE_WA, phone: '+34655443322' } });
comprobar('cliente de WhatsApp paga con otro email → 200 pagado', lead.ok && r.status === 200 && /pagado/.test(r.texto), `${lead.status} ${r.texto}`);
comprobar('…y se reutiliza su contacto (no se duplica)', antesWa > 0 && (await veces()) === antesWa, `${antesWa} → ${await veces()}`);
const lead2 = await post(`${B}/api/leads`, { nombre: NOMBRE_WA, telefono: '+34 655 443 322', sector: 'restauracion', mensaje: 'Vuelvo a escribir desde la web', acepta_privacidad: true }, ip());
comprobar('el formulario con «+34…» reconoce al contacto de WhatsApp «34…»', lead2.ok && (await veces()) === antesWa, `${lead2.status} · ${antesWa} → ${await veces()}`);

// 3c. Solo con PostgreSQL (CI y prueba:cobros:postgres): un fallo a medias se deshace entero y el reintento lo rehace.
if (process.env.DATABASE_URL) {
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'off' ? false : 'require', max: 1, onnotice: () => {} });
  try {
    const prodF = await json(await post(`${B}/api/pagos/checkout`, { producto: 'hefesto' }, ip()));
    const sf = await sesion(prodF.url ?? '');
    await fetch(`${S}/__simular/completar/${sf.id}`, { method: 'POST' });
    const ev = { ...sf, status: 'complete', payment_status: 'paid', payment_intent: 'pi_fallo', customer_details: { email: 'fallo@ejemplo-demo.es', name: 'Fallo Prueba' } };
    await sql.unsafe(`CREATE OR REPLACE FUNCTION prueba_falla() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'fallo provocado'; END $$ LANGUAGE plpgsql;
      CREATE TRIGGER prueba_falla BEFORE INSERT ON tareas_agente FOR EACH ROW EXECUTE FUNCTION prueba_falla();`);
    const cuerpo = JSON.stringify({ id: 'evt_fallo_a_medias', object: 'event', type: 'checkout.session.completed', data: { object: ev } });
    const enviar = async () => {
      const t = Math.floor(Date.now() / 1000);
      const v1 = createHmac('sha256', WH).update(`${t}.${cuerpo}`).digest('hex');
      const res = await fetch(`${B}/api/pagos/stripe/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${v1}` }, body: cuerpo });
      return { status: res.status, texto: await res.text() };
    };
    r = await enviar();
    const [tras] = await sql`SELECT g.estado, (SELECT count(*)::int FROM contactos WHERE email = 'fallo@ejemplo-demo.es') AS contactos, (SELECT count(*)::int FROM facturas WHERE notas LIKE ${'%' + sf.id + '%'}) AS proformas FROM pagos g WHERE g.stripe_sesion = ${sf.id}`;
    comprobar('fallo a medias → 500 y no queda nada a medias', r.status === 500 && tras.estado === 'pendiente' && tras.contactos === 0 && tras.proformas === 0, JSON.stringify({ r, tras }));
    await sql.unsafe('DROP TRIGGER prueba_falla ON tareas_agente');
    r = await enviar();
    const [luego] = await sql`SELECT g.estado, (SELECT count(*)::int FROM facturas WHERE notas LIKE ${'%' + sf.id + '%'}) AS proformas FROM pagos g WHERE g.stripe_sesion = ${sf.id}`;
    comprobar('el reintento de Stripe (mismo evento) lo registra entero', r.status === 200 && luego.estado === 'pagado' && luego.proformas === 1, JSON.stringify({ r, luego }));
    errorProvocado = true;
  } finally {
    await sql.unsafe('DROP TRIGGER IF EXISTS prueba_falla ON tareas_agente').catch(() => {});
    await sql.end({ timeout: 5 });
  }
}

// 4. Producto con adeudo SEPA: procesando → otro checkout del mismo cliente sigue abierto; éxito y fallo
const prod = await json(await post(`${B}/api/pagos/checkout`, { producto: 'flydish' }, ip()));
const sp = await sesion(prod.url ?? '');
r = await webhook('checkout.session.completed', { ...sp, status: 'complete', payment_status: 'unpaid', payment_intent: 'pi_sepa', customer_details: { email: 'nuevo@ejemplo-demo.es', name: 'Bar Demo' } });
comprobar('SEPA en curso → 200 procesando', r.status === 200 && /procesando/.test(r.texto), r.texto);
r = await webhook('checkout.session.async_payment_succeeded', { ...sp, status: 'complete', payment_status: 'paid', payment_intent: 'pi_sepa', customer_details: { email: 'nuevo@ejemplo-demo.es', name: 'Bar Demo' } });
comprobar('async_payment_succeeded → 200 pagado', r.status === 200 && /pagado/.test(r.texto), r.texto);
const prod2 = await json(await post(`${B}/api/pagos/checkout`, { producto: 'hefesto' }, ip()));
const sp2 = await sesion(prod2.url ?? '');
r = await webhook('checkout.session.async_payment_failed', { ...sp2, status: 'complete', payment_status: 'unpaid' });
comprobar('async_payment_failed → 200', r.status === 200, r.texto);
const prod3 = await json(await post(`${B}/api/pagos/checkout`, { producto: 'r4' }, ip()));
r = await webhook('checkout.session.expired', { ...(await sesion(prod3.url ?? '')), status: 'expired' });
comprobar('checkout.session.expired → 200', r.status === 200, r.texto);

// 5. Lo que no es de A.R.E.S., firmas y repeticiones
r = await webhook('checkout.session.completed', { id: 'cs_otra', object: 'checkout.session', metadata: { app: 'flydish' }, payment_status: 'paid' });
comprobar('evento de otra app → 200 ignorado', r.status === 200 && /ignorado/.test(r.texto), r.texto);
r = await webhook('checkout.session.completed', { id: 'cs_x', metadata: { app: 'ares' } }, false);
comprobar('firma falsa → 400', r.status === 400, r.status);
const rep = await webhook('charge.refunded', { id: 'ch_nadie', object: 'charge', refunded: true, payment_intent: 'pi_nadie', metadata: {} });
comprobar('reembolso ajeno → 200 ignorado', rep.status === 200 && /ignorado/.test(rep.texto), rep.texto);

// 6. Lo que ve el owner
const cobros = await (await conSesion(`${B}/consola/cobros`)).text();
comprobar('Cobros lista las tareas del cobro («Para ti»)', /Poner en marcha P-2026-0001/.test(cobros) && /Activar FLYDISH/.test(cobros), '');
comprobar('ningún evento de Stripe quedó sin registrar', !/Stripe no se ha podido registrar/.test(cobros), '');
comprobar('Mission Control cuenta las tareas de cobro', /Tarea de cobro/.test(await (await conSesion(`${B}/consola`)).text()), '');
const p = await (await fetch(`${B}/p/demo-p-0001`)).text();
comprobar('/p queda pagado y sin botón', /Pagado/.test(p) && !/Pagar 1206/.test(p), '');

console.log(`\nprueba:cobros: ${ok} bien, ${ko} fallos.`);
if (errorProvocado) console.log('prueba:cobros: error provocado evt_fallo_a_medias');
process.exitCode = ko ? 1 : 0;
