import { q, num } from '@/lib/db';
import { euros } from '@/lib/importes';
import { puedeEmitir } from '@/lib/facturas';
import BotonAccion from '@/components/BotonAccion';
import SubirDocumento from '@/components/SubirDocumento';

type F = { id: number; codigo: string | null; serie: string; estado: string; concepto: string | null; receptor: { nombre?: string; nif?: string; email?: string }; base: string; iva: string; total: string; huella: string | null; fecha_expedicion: string | null; vencimiento: string | null; token_publico: string | null; creada: string; lineas: number };

export default async function SeccionFacturas() {
  const fs = await q<F>(`SELECT f.*, (SELECT count(*)::int FROM factura_lineas l WHERE l.factura_id = f.id) AS lineas FROM facturas f ORDER BY f.creada DESC LIMIT 40`);
  const [r] = await q<{ pendiente: number; vencido: number; cobrado30: number }>(`SELECT
    coalesce(sum(total) FILTER (WHERE estado IN ('emitida','enviada')),0)::float AS pendiente,
    coalesce(sum(total) FILTER (WHERE estado IN ('emitida','enviada') AND vencimiento < current_date),0)::float AS vencido,
    coalesce(sum(total) FILTER (WHERE estado = 'cobrada' AND cobrada > now() - interval '30 days'),0)::float AS cobrado30 FROM facturas`);
  const nifListo = Boolean(process.env.ARES_NIF);
  const recibidas = await q<{ id: number; proveedor: string | null; fecha: string | null; total: string; estado: string; origen: string; avisos: string[] }>(
    `SELECT id, proveedor, fecha::text, total::text, estado, origen, avisos FROM facturas_recibidas WHERE estado <> 'descartada' ORDER BY creada DESC LIMIT 6`);

  return (
    <>
      <section className="rejilla r4">
        <div className="vidrio kpi"><small>Pendiente de cobro</small><strong>{euros(r.pendiente)}</strong><span>emitidas y enviadas</span></div>
        <div className="vidrio kpi"><small>Vencido</small><strong style={{ color: r.vencido ? 'var(--rojo)' : undefined }}>{euros(r.vencido)}</strong><span>recordatorio cortés de Facturas</span></div>
        <div className="vidrio kpi"><small>Cobrado 30 días</small><strong>{euros(r.cobrado30)}</strong><span>conciliado</span></div>
        <div className="vidrio kpi"><small>Emisor</small><strong style={{ fontSize: 18 }}>{nifListo ? 'NIF configurado' : 'Solo proformas'}</strong><span>{process.env.ARES_RAZON_SOCIAL ?? 'ARES IA SYSTEMS S.L.'}</span></div>
      </section>
      {!nifListo && <p className="aviso">Falta ARES_NIF en Vercel: el agente solo genera proformas, sin número de serie ni huella. Añade ARES_NIF en Vercel y redespliega: el botón «Emitir» quedará activo.</p>}
      <section className="vidrio panel">
        <header><h2>Facturas</h2><span className="rotulo">Serie {process.env.ARES_SERIE_FACTURAS ?? 'A'}</span></header>
        {fs.length === 0 ? <p className="vacio">Sin facturas. Se crean como proforma cuando un cliente acepta un presupuesto.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabla">
              <thead><tr><th>Código</th><th>Cliente</th><th>Concepto</th><th className="num">Base</th><th className="num">IVA</th><th className="num">Total</th><th>Estado</th><th>Acción</th></tr></thead>
              <tbody>{fs.map((f) => {
                const bloqueo = puedeEmitir({ receptorNif: f.receptor?.nif, lineas: f.lineas, total: num(f.total) });
                return (
                  <tr key={f.id}>
                    <td className="mono">{f.codigo ?? 'proforma'}{f.huella && <div className="tenue" style={{ fontSize: 10.5 }} title={f.huella}>huella {f.huella.slice(0, 10)}…</div>}</td>
                    <td>{f.receptor?.nombre ?? '—'}<div className="tenue mono" style={{ fontSize: 11 }}>{f.receptor?.nif || 'sin NIF'}</div></td>
                    <td>{f.concepto ?? '—'}</td>
                    <td className="num">{euros(f.base)}</td><td className="num">{euros(f.iva)}</td><td className="num">{euros(f.total)}</td>
                    <td><span className={`chip ${f.estado === 'cobrada' ? 'ok' : f.estado === 'proforma' ? 'oro' : f.estado === 'anulada' ? 'mal' : ''}`}>{f.estado}</span></td>
                    <td>
                      <div className="acciones">
                        {f.estado === 'proforma' && (bloqueo.puede
                          ? <BotonAccion accion="factura.emitir" id={f.id} texto="Emitir" variante="plasma" confirmar="Se asigna número correlativo y huella. No se puede deshacer: solo rectificar." />
                          : <span className="tenue" style={{ fontSize: 12 }} title={bloqueo.motivos.join(' ')}>No emitible: {bloqueo.motivos[0]}</span>)}
                        {['emitida', 'enviada'].includes(f.estado) && <BotonAccion accion="factura.cobrada" id={f.id} texto="Marcar cobrada" />}
                        {f.token_publico && <a className="btn btn-linea btn-mini" href={`/f/${f.token_publico}`} target="_blank">Ver</a>}
                      </div>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>
      <section className="rejilla r2">
        <div className="vidrio panel">
          <header><h2>Facturas recibidas</h2><span className="rotulo">PDF · foto · XML</span></header>
          <SubirDocumento categoria="factura_recibida" camara texto="Arrastra aquí la factura de un proveedor o hazle una foto: el agente la lee y la deja en Hacienda para que la confirmes." />
        </div>
        <div className="vidrio panel">
          <header><h2>Últimas recibidas</h2><a className="btn btn-linea btn-mini" href="/consola/hacienda#recibidas">Ver en Hacienda</a></header>
          {recibidas.length === 0 ? <p className="vacio">Aún no has subido ninguna.</p> : (
            <ul className="lista-docs">
              {recibidas.map((r) => (
                <li key={r.id}>
                  <div><b>{r.proveedor ?? 'Proveedor por leer'}</b><div className="tenue mono" style={{ fontSize: 11.5 }}>{r.fecha ? r.fecha.split('-').reverse().join('/') : 'sin fecha'} · {euros(r.total)}{r.avisos?.length ? ` · ${r.avisos.length} aviso${r.avisos.length === 1 ? '' : 's'}` : ''}</div></div>
                  <span className={`chip ${r.estado === 'confirmada' ? 'ok' : 'pend'}`}>{r.estado === 'leyendo' ? 'leyendo…' : r.estado}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="vidrio panel">
        <h2>Veri*Factu y factura electrónica</h2>
        <p style={{ fontSize: 14 }}>Calendario legal vigente (Real Decreto-ley 15/2025): sociedades desde el 1-ene-2027 y resto de obligados desde el 1-jul-2027. Hacienda anunció el 5-oct-2026 su aplazamiento a octubre de 2028, alineado con la factura electrónica B2B (Orden HAC/1028/2026); el cambio aún debe publicarse como norma en el BOE. Por eso la plataforma ya numera de forma correlativa e inalterable y encadena cada registro con su huella SHA-256; la remisión a la AEAT queda desactivada hasta tener NIF, certificado y validación previa.</p>
      </section>
    </>
  );
}
