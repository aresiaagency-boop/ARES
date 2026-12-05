import Link from 'next/link';
import { q, num, MODO } from '@/lib/db';
import { AGENTES } from '@/lib/agentes';
import { estadoConexiones } from '@/lib/conexiones';
import { euros } from '@/lib/importes';
import InfoPunto from '@/components/InfoPunto';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mission Control' };

const hace = (d: unknown) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(String(d)).getTime()) / 1000));
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
};

export default async function MissionControl() {
  const [k] = await q<Record<string, number>>(`SELECT
    (SELECT count(*)::int FROM contactos WHERE baja IS NULL AND etapa NOT IN ('ganado','perdido')) AS activos,
    (SELECT count(*)::int FROM contactos WHERE temperatura = 'caliente' AND baja IS NULL) AS calientes,
    (SELECT count(*)::int FROM mensajes WHERE creado > now() - interval '24 hours') AS mensajes24,
    (SELECT count(*)::int FROM presupuestos WHERE estado = 'pendiente_aprobacion') AS p_pend,
    (SELECT count(*)::int FROM correos WHERE estado = 'borrador_listo') AS c_pend,
    (SELECT count(*)::int FROM piezas WHERE estado IN ('pendiente_produccion','pendiente_aprobacion')) AS v_pend,
    (SELECT count(*)::int FROM facturas WHERE estado IN ('proforma','pendiente_aprobacion')) AS f_pend,
    (SELECT count(*)::int FROM tareas_agente WHERE estado = 'espera_aprobacion' AND entrada @> '{"cobro": true}') AS t_pend,
    (SELECT coalesce(sum(total_mensual),0)::float FROM presupuestos WHERE estado IN ('aprobado','enviado','pendiente_aprobacion')) AS mrr_pipe,
    (SELECT count(*)::int FROM oportunidades WHERE estado IN ('propuesta','producir')) AS oportunidades,
    (SELECT coalesce(sum(importe),0)::float FROM pagos WHERE estado = 'pagado' AND NOT duplicado AND pagado >= date_trunc('month', now())) AS cobrado_mes`);

  const porAgente = await q<{ agente: string; n: number; ultima: string | null; errores: number }>(
    `SELECT agente, count(*)::int AS n, max(creada) AS ultima, count(*) FILTER (WHERE estado = 'error')::int AS errores FROM tareas_agente WHERE creada > now() - interval '7 days' GROUP BY agente`);
  const actividad = await q<{ id: number; actor: string; accion: string; objeto: string | null; creada: string }>('SELECT id, actor, accion, objeto, creada FROM auditoria ORDER BY creada DESC LIMIT 10');
  const aprobaciones = await q<{ tipo: string; id: number; titulo: string; href: string; creada: string }>(`
    SELECT 'Presupuesto' AS tipo, id, coalesce(numero,'') || ' · ' || titulo AS titulo, '/consola/presupuestos' AS href, creado AS creada FROM presupuestos WHERE estado = 'pendiente_aprobacion'
    UNION ALL SELECT 'Correo', id, coalesce(asunto,'(sin asunto)'), '/consola/hermes', recibido FROM correos WHERE estado = 'borrador_listo'
    UNION ALL SELECT 'Vídeo', id, titulo, '/consola/estudio-viral', creada FROM piezas WHERE estado IN ('pendiente_produccion','pendiente_aprobacion')
    UNION ALL SELECT CASE WHEN EXISTS (SELECT 1 FROM pagos g WHERE g.factura_id = facturas.id AND g.estado = 'pagado') THEN 'Factura pagada' ELSE 'Factura' END, id, coalesce(concepto,'Factura'), '/consola/facturas', creada FROM facturas WHERE estado IN ('proforma','pendiente_aprobacion')
    UNION ALL SELECT 'Tarea de cobro', id, orden, '/consola/cobros', creada FROM tareas_agente WHERE estado = 'espera_aprobacion' AND entrada @> '{"cobro": true}'
    UNION ALL SELECT * FROM (SELECT DISTINCT ON (objeto) 'Error de Stripe', id, 'Un evento de Stripe no se pudo registrar: ' || coalesce(detalle->>'tipo', ''), '/consola/cobros', creada FROM auditoria a
      WHERE accion = 'error_webhook' AND creada > now() - interval '7 days' AND NOT EXISTS (SELECT 1 FROM stripe_eventos e WHERE 'stripe:' || e.id = a.objeto)
      ORDER BY objeto, creada DESC) ultimo_intento
    ORDER BY creada DESC LIMIT 12`);
  const { conexiones, n8n } = await estadoConexiones();
  const pendientes = num(k.p_pend) + num(k.c_pend) + num(k.v_pend) + num(k.f_pend) + num(k.t_pend);

  return (
    <>
      <div className="cabecera">
        <div>
          <p className="rotulo">Mission Control</p>
          <h1>Todos los agentes, en un vistazo</h1>
          <p>ARES orquesta; cada agente trabaja su sección y te deja aquí lo que necesita tu aprobación. Nada con consecuencias sale sin ti.</p>
        </div>
        <div className="acciones">
          {MODO === 'demo' && <span className="banda-modo">MODO DEMO · datos de ejemplo</span>}
          <InfoPunto texto="Mission Control reúne en tiempo real los indicadores de los seis agentes, la cola de aprobaciones humanas, la actividad reciente y el estado de cada conexión (n8n, PostgreSQL, WhatsApp, Gmail, Higgsfield…)." />
        </div>
      </div>

      <section className="rejilla r6" aria-label="Indicadores">
        <div className="vidrio kpi"><small>Contactos activos</small><strong>{k.activos}</strong><span>{k.calientes} calientes</span></div>
        <div className="vidrio kpi"><small>Mensajes 24 h</small><strong>{k.mensajes24}</strong><span>WhatsApp y web</span></div>
        <div className="vidrio kpi"><small>Esperan tu aprobación</small><strong style={{ color: pendientes ? 'var(--oro)' : undefined }}>{pendientes}</strong><span>presupuestos, correos, vídeos, facturas, cobros</span></div>
        <div className="vidrio kpi"><small>Cuota mensual en juego</small><strong>{euros(k.mrr_pipe)}</strong><span>presupuestos abiertos, IVA incl.</span></div>
        <a className="vidrio kpi" href="/consola/cobros"><small>Cobrado este mes</small><strong>{euros(k.cobrado_mes)}</strong><span>Stripe → CaixaBank</span></a>
        <div className="vidrio kpi"><small>n8n</small><strong style={{ fontSize: 22 }}>{n8n === null ? 'Sin configurar' : n8n ? 'En línea' : 'Sin respuesta'}</strong><span>{n8n ? 'agentes conectados' : 'respaldo local activo'}</span></div>
      </section>

      <section className="rejilla r3" aria-label="Agentes">
        {AGENTES.map((a) => {
          const s = porAgente.find((x) => x.agente === a.id);
          return (
            <Link key={a.id} href={`/consola/${a.id}`} className="vidrio agente">
              <header><span className="rol">{a.rol}</span><span className={`punto ${n8n ? 'vivo' : 'alerta'}`} aria-hidden="true" /></header>
              <h3>{a.nombre}</h3>
              <p className="modelo">{a.modelo}</p>
              <div className="numeros"><span><b>{s?.n ?? 0}</b>tareas 7 d</span><span><b>{s?.errores ?? 0}</b>errores</span><span>{s?.ultima ? hace(s.ultima) : 'sin actividad'}</span></div>
            </Link>
          );
        })}
      </section>

      <section className="rejilla r2">
        <div className="vidrio panel">
          <header><h2>Cola de aprobación</h2><span className="chip oro">Puerta humana</span></header>
          {aprobaciones.length === 0 ? <p className="vacio">Nada pendiente. Los agentes no tienen nada esperando por ti.</p> : (
            <ul className="lista">{aprobaciones.map((x) => (
              <li key={`${x.tipo}-${x.id}`}><Link href={x.href}><b>{x.tipo}</b> · {x.titulo}</Link><small>{hace(x.creada)}</small></li>
            ))}</ul>
          )}
        </div>
        <div className="vidrio panel">
          <header><h2>Actividad</h2><span className="rotulo">Auditoría</span></header>
          {actividad.length === 0 ? <p className="vacio">Sin actividad todavía.</p> : (
            <ul className="lista">{actividad.map((x) => (
              <li key={x.id}><span><b>{x.actor}</b> · {x.accion}{x.objeto ? ` · ${x.objeto}` : ''}</span><small>{hace(x.creada)}</small></li>
            ))}</ul>
          )}
        </div>
      </section>

      <section className="vidrio panel" aria-label="Conexiones">
        <header><h2>Conexiones</h2><Link className="btn btn-linea btn-mini" href="/consola/conexiones">Ver detalle</Link></header>
        <div className="etiquetas">
          {conexiones.map((c) => <span key={c.canal} className={`chip ${c.estado === 'conectado' ? 'ok' : c.estado === 'error' ? 'mal' : 'pend'}`} title={c.detalle}>{c.nombre}</span>)}
        </div>
      </section>
    </>
  );
}
