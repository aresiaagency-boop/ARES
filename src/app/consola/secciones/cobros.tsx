import { q, q1, MODO, num } from '@/lib/db';
import { euros } from '@/lib/importes';
import { cuentaDeLiquidacion, enlaceDashboard, modoStripe, stripeListo, ventaAbierta, webhookListo } from '@/lib/stripe';
import InfoPunto from '@/components/InfoPunto';
import BotonAccion from '@/components/BotonAccion';

type FilaPago = { id: number; origen: string; referencia: string; nombre: string | null; email: string | null; importe: string; importe_mensual: string | null; estado: string; stripe_pago: string | null; stripe_suscripcion: string | null; factura_id: number | null; creado: string; pagado: string | null; livemode: boolean | null; duplicado: boolean };
const ETIQUETA: Record<string, string> = { producto: 'Producto', presupuesto: 'Presupuesto', factura: 'Factura', cuota: 'Cuota' };
const TONO: Record<string, string> = { pagado: 'ok', procesando: 'pend', pendiente: 'pend', fallido: 'mal', reembolsado: 'mal', caducado: '' };

export default async function SeccionCobros() {
  const [pagos, subs, k, cuenta, tareas, errores] = await Promise.all([
    q<FilaPago>('SELECT p.id, p.origen, coalesce(c.nombre, p.referencia) AS referencia, p.nombre, p.email, p.importe, p.importe_mensual, p.estado, p.stripe_pago, p.stripe_suscripcion, p.factura_id, p.creado, p.pagado, p.livemode, p.duplicado FROM pagos p LEFT JOIN catalogo c ON c.codigo = p.referencia ORDER BY p.creado DESC LIMIT 40'),
    q<{ stripe_suscripcion: string; referencia: string; email: string | null; importe_mensual: string; estado: string; creada: string }>('SELECT s.stripe_suscripcion, coalesce(c.nombre, s.referencia) AS referencia, s.email, s.importe_mensual, s.estado, s.creada FROM suscripciones s LEFT JOIN catalogo c ON c.codigo = s.referencia ORDER BY s.creada DESC LIMIT 40'),
    q1<{ mes: string; mrr: string; pendientes: number; fallidos: number }>(`SELECT
      coalesce((SELECT sum(importe) FROM pagos WHERE estado = 'pagado' AND NOT duplicado AND pagado >= date_trunc('month', now())), 0) AS mes,
      coalesce((SELECT sum(importe_mensual) FROM suscripciones WHERE estado = 'activa'), 0) AS mrr,
      (SELECT count(*)::int FROM pagos WHERE estado IN ('pendiente','procesando') AND creado > now() - interval '2 days') AS pendientes,
      (SELECT count(*)::int FROM pagos WHERE estado = 'fallido' AND creado > now() - interval '30 days') AS fallidos`),
    cuentaDeLiquidacion(),
    q<{ id: number; agente: string; orden: string; creada: string }>(`SELECT id, agente, orden, creada FROM tareas_agente WHERE estado = 'espera_aprobacion' AND entrada @> '{"cobro": true}' ORDER BY creada DESC LIMIT 30`),
    // Eventos de Stripe que fallaron y aún no se han procesado bien (Stripe los reintenta durante 3 días).
    // Uno por evento (el último intento), aunque Stripe lo haya reintentado varias veces.
    q<{ objeto: string; tipo: string | null; mensaje: string | null; creada: string; intentos: number }>(`SELECT * FROM (
        SELECT DISTINCT ON (a.objeto) a.objeto, a.detalle->>'tipo' AS tipo, a.detalle->>'mensaje' AS mensaje, a.creada,
          count(*) OVER (PARTITION BY a.objeto)::int AS intentos
        FROM auditoria a
        WHERE a.accion = 'error_webhook' AND a.creada > now() - interval '7 days'
          AND NOT EXISTS (SELECT 1 FROM stripe_eventos e WHERE 'stripe:' || e.id = a.objeto)
        ORDER BY a.objeto, a.creada DESC) x
      ORDER BY creada DESC LIMIT 5`),
  ]);
  const modo = modoStripe();
  const esCaixa = cuenta?.banco ? /caixa/i.test(cuenta.banco) : null;
  const requisitos = [
    { ok: stripeListo(), texto: stripeListo() ? `Clave de Stripe en el servidor (${modo === 'live' ? 'modo real' : modo === 'test' ? 'modo de prueba' : 'tipo desconocido'}).` : 'Falta STRIPE_SECRET_KEY en Vercel.' },
    { ok: webhookListo(), texto: webhookListo() ? 'Webhook firmado configurado.' : 'Falta STRIPE_WEBHOOK_SECRET: crea el webhook en Stripe y pega su secreto en Vercel.' },
    { ok: Boolean(process.env.ARES_NIF), texto: process.env.ARES_NIF ? 'NIF del emisor configurado: se pueden emitir facturas.' : 'Falta ARES_NIF: sin NIF no se abre la venta en línea.' },
    { ok: esCaixa === true, texto: !cuenta ? 'Sin datos de liquidaciones todavía (o Stripe no responde).' : !cuenta.banco ? 'Stripe aún no ha liquidado: revisa la cuenta bancaria en Stripe.' : `Liquida en ${cuenta.banco}${cuenta.ultimas4 ? ` ···· ${cuenta.ultimas4}` : ''}${esCaixa ? '.' : ': no es CaixaBank, revísalo en Stripe.'}` },
  ];

  return (
    <>
      <div className="cabecera">
        <div>
          <p className="rotulo">Pasarela de pago · Stripe → CaixaBank</p>
          <h1>Cobros</h1>
          <p>Cada producto, presupuesto aceptado y factura se paga con Stripe. El importe lo calcula el servidor; Stripe liquida en la cuenta bancaria configurada en Stripe; la factura con Veri*Factu la emites tú desde Facturas.</p>
        </div>
        <div className="acciones">
          {MODO === 'demo' && <span className="banda-modo">MODO DEMO</span>}
          <span className={`chip ${ventaAbierta() ? 'ok' : 'pend'}`}>{ventaAbierta() ? `venta en línea abierta · ${modo === 'live' ? 'real' : 'prueba'}` : 'venta en línea cerrada'}</span>
          <InfoPunto texto="Qué es: la caja de A.R.E.S. Qué hace: abre pagos de Stripe con importes calculados por código, recibe el webhook firmado, crea la proforma y te deja la tarea de emitir la factura. Las suscripciones se cobran solas cada mes. Qué apruebas tú: emitir cada factura y cualquier reembolso o cancelación (en Stripe)." />
        </div>
      </div>

      <section className="rejilla r4" aria-label="Indicadores de cobro">
        <div className="vidrio kpi"><small>Cobrado este mes</small><strong>{euros(num(k?.mes))}</strong><span>IVA incluido</span></div>
        <div className="vidrio kpi"><small>Cuotas activas</small><strong>{euros(num(k?.mrr))}</strong><span>al mes, IVA incluido</span></div>
        <div className="vidrio kpi"><small>En curso</small><strong>{k?.pendientes ?? 0}</strong><span>pagos abiertos o en proceso</span></div>
        <div className="vidrio kpi"><small>Fallidos (30 días)</small><strong style={{ color: k?.fallidos ? 'var(--rojo)' : undefined }}>{k?.fallidos ?? 0}</strong><span>avisa al cliente</span></div>
      </section>

      {errores.length > 0 && (
        <section className="vidrio panel" aria-label="Errores del webhook" style={{ borderColor: 'var(--rojo)' }}>
          <header><h2>Stripe no se ha podido registrar · {errores.length}</h2></header>
          <p className="tenue">Stripe reintenta cada evento durante 3 días y, en cuanto se registra, desaparece de aquí. Si sigue mañana, búscalo en Stripe (Desarrolladores → Eventos) por su id y pásame ese id para revisarlo.</p>
          <ul className="lista-tareas">{errores.map((e) => (
            <li key={e.objeto}><div><span className="chip mal">{e.tipo ?? 'evento'}</span> <span className="mono" style={{ fontSize: 12.5 }}>{e.objeto.replace('stripe:', '')}</span>
              <div className="tenue" style={{ fontSize: 12.5 }}>{e.mensaje}{e.intentos > 1 ? ` · ${e.intentos} intentos` : ''} · {new Date(e.creada).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</div></div></li>
          ))}</ul>
        </section>
      )}

      <section className="vidrio panel" aria-label="Tareas para ti">
        <header><h2>Para ti{tareas.length ? ` · ${tareas.length}` : ''}</h2></header>
        {tareas.length === 0 ? <p className="tenue">Nada pendiente. Aquí aparece lo que deja cada cobro: emitir la factura, activar el servicio, reembolsar un cobro duplicado o avisar de un pago fallido.</p> : (
          <ul className="lista-tareas">{tareas.map((t) => (
            <li key={t.id}>
              <div><span className={`chip ${/duplicado|fall|impag|cancelad|Reembolso/i.test(t.orden) ? 'mal' : 'oro'}`}>{t.agente}</span> {t.orden}
                <div className="tenue" style={{ fontSize: 12.5 }}>{new Date(t.creada).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</div></div>
              <BotonAccion accion="tarea.hecha" id={t.id} texto="Hecho" />
            </li>
          ))}</ul>
        )}
      </section>

      <section className="vidrio panel">
        <header><h2>Puesta en marcha</h2><a className="btn btn-linea btn-mini" href={enlaceDashboard('bancos')} target="_blank" rel="noopener">Cuenta bancaria en Stripe</a></header>
        <ul className="lista-estado">{requisitos.map((r) => <li key={r.texto}><span className={`punto ${r.ok ? 'vivo' : 'alerta'}`} aria-hidden="true" />{r.texto}</li>)}</ul>
        {cuenta?.liquidaciones?.length ? <p className="tenue" style={{ fontSize: 13 }}>Últimas liquidaciones: {cuenta.liquidaciones.map((l) => `${euros(l.importe)} el ${new Date(l.llegada).toLocaleDateString('es-ES')} (${l.estado})`).join(' · ')}</p> : null}
        <p className="tenue" style={{ fontSize: 13 }}>Webhook: <span className="mono">/api/pagos/stripe/webhook</span> con los eventos checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, invoice.paid, invoice.payment_failed, customer.subscription.deleted y charge.refunded. La cuenta de Stripe es compartida: solo se procesan los pagos marcados como de A.R.E.S.</p>
      </section>

      <section className="vidrio panel">
        <header><h2>Pagos</h2>{stripeListo() && <a className="btn btn-linea btn-mini" href={enlaceDashboard('payments')} target="_blank" rel="noopener">Abrir en Stripe</a>}</header>
        {pagos.length === 0 ? <p className="tenue">Todavía no hay pagos. Aparecerán aquí en cuanto un cliente pague un producto, un presupuesto o una factura.</p> : (
          <table className="tabla tabla--apilable">
            <thead><tr><th>Fecha</th><th>Qué</th><th>Cliente</th><th className="num">Importe</th><th>Estado</th><th>Stripe</th></tr></thead>
            <tbody>{pagos.map((p) => (
              <tr key={p.id}>
                <td data-campo="Fecha" className="mono" style={{ fontSize: 12.5 }}>{new Date(p.pagado ?? p.creado).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td data-campo="Qué"><b>{ETIQUETA[p.origen] ?? p.origen}</b> · {p.referencia}{p.livemode === false && <span className="chip" style={{ marginLeft: 6 }}>prueba</span>}</td>
                <td data-campo="Cliente" style={{ fontSize: 13.5 }}>{p.nombre ?? p.email ?? '—'}</td>
                <td data-campo="Importe" className="num">{euros(p.importe)}{p.importe_mensual && <div className="tenue">luego {euros(p.importe_mensual)}/mes</div>}</td>
                <td data-campo="Estado"><span className={`chip ${TONO[p.estado] ?? ''}`}>{p.estado}</span>{p.duplicado && <span className="chip mal" style={{ marginLeft: 6 }} title="El mismo trabajo ya estaba pagado: reembólsalo en Stripe">duplicado</span>}</td>
                <td data-campo="Stripe">{p.stripe_pago ? <a href={enlaceDashboard('payments', p.stripe_pago)} target="_blank" rel="noopener">pago</a> : p.stripe_suscripcion ? <a href={enlaceDashboard('subscriptions', p.stripe_suscripcion)} target="_blank" rel="noopener">suscripción</a> : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>

      <section className="vidrio panel">
        <header><h2>Suscripciones</h2></header>
        {subs.length === 0 ? <p className="tenue">Sin suscripciones todavía. Cada agente o plan contratado en línea crea una que Stripe cobra sola cada mes.</p> : (
          <table className="tabla tabla--apilable">
            <thead><tr><th>Desde</th><th>Producto</th><th>Cliente</th><th className="num">Cuota</th><th>Estado</th></tr></thead>
            <tbody>{subs.map((s) => (
              <tr key={s.stripe_suscripcion}>
                <td data-campo="Desde" className="mono" style={{ fontSize: 12.5 }}>{new Date(s.creada).toLocaleDateString('es-ES')}</td>
                <td data-campo="Producto"><a href={enlaceDashboard('subscriptions', s.stripe_suscripcion)} target="_blank" rel="noopener">{s.referencia}</a></td>
                <td data-campo="Cliente" style={{ fontSize: 13.5 }}>{s.email ?? '—'}</td>
                <td data-campo="Cuota" className="num">{euros(s.importe_mensual)}</td>
                <td data-campo="Estado"><span className={`chip ${s.estado === 'activa' ? 'ok' : s.estado === 'impagada' ? 'mal' : ''}`}>{s.estado}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
