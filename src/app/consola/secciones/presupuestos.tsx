import { q, num } from '@/lib/db';
import { euros, importeMostrado } from '@/lib/importes';
import BotonAccion from '@/components/BotonAccion';

type P = { id: number; numero: string | null; titulo: string; brief: string | null; estado: string; base_unica: string; base_mensual: string; iva_pct: string; total_unico: string; total_mensual: string; razonamiento: string | null; token_publico: string | null; creado: string; nombre: string | null; empresa: string | null };
type L = { presupuesto_id: number; concepto: string; cantidad: string; unidad: string; precio: string; recurrente: boolean };
type C = { codigo: string; nombre: string; tipo: string; precio_mensual: string | null; alta_unica: string | null; precio_unidad: string | null; unidad: string | null };

const ESTADO: Record<string, string> = { borrador: '', pendiente_aprobacion: 'oro', aprobado: 'ok', enviado: 'ok', aceptado: 'ok', rechazado: 'mal', caducado: 'mal' };

export default async function SeccionPresupuestos() {
  const ps = await q<P>(`SELECT p.*, k.nombre, k.empresa FROM presupuestos p LEFT JOIN contactos k ON k.id = p.contacto_id ORDER BY p.creado DESC LIMIT 30`);
  const lineas = ps.length ? await q<L>('SELECT presupuesto_id, concepto, cantidad, unidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = ANY($1::bigint[]) ORDER BY orden', [ps.map((p) => p.id)]) : [];
  const catalogo = await q<C>('SELECT codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, unidad FROM catalogo WHERE activo ORDER BY tipo, codigo');

  return (
    <section className="rejilla r3">
      <div className="col2" style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        {ps.length === 0 ? <p className="vidrio panel vacio">Sin presupuestos. Pide uno en la caja de mando o deja que ARES lo derive desde WhatsApp.</p> : ps.map((p) => {
          const ls = lineas.filter((l) => l.presupuesto_id === p.id);
          return (
            <article key={p.id} className="vidrio panel">
              <header>
                <div><span className="mono tenue">{p.numero ?? 'sin número'}</span><h2>{p.titulo}</h2><span className="tenue" style={{ fontSize: 13 }}>{[p.nombre, p.empresa].filter(Boolean).join(' · ')}</span></div>
                <span className={`chip ${ESTADO[p.estado] ?? ''}`}>{p.estado.replace('_', ' ')}</span>
              </header>
              {p.brief && <p className="tenue" style={{ fontSize: 14 }}>«{p.brief}»</p>}
              <table className="tabla">
                <thead><tr><th>Concepto</th><th className="num">Cant.</th><th className="num">Precio</th><th className="num">Importe</th></tr></thead>
                <tbody>{ls.map((l, i) => (
                  <tr key={i}><td>{l.concepto}{l.recurrente && <span className="chip" style={{ marginLeft: 6 }}>mensual</span>}</td><td className="num">{num(l.cantidad)} {l.unidad}</td><td className="num">{euros(l.precio)}</td><td className="num">{euros(importeMostrado(num(l.cantidad), num(l.precio)))}</td></tr>
                ))}</tbody>
              </table>
              <div className="rejilla r2">
                <div className="kpi"><small>Pago único (IVA {num(p.iva_pct)} % incl.)</small><strong>{euros(p.total_unico)}</strong><span>base {euros(p.base_unica)}</span></div>
                <div className="kpi"><small>Cuota mensual (IVA incl.)</small><strong>{euros(p.total_mensual)}</strong><span>base {euros(p.base_mensual)}</span></div>
              </div>
              {p.razonamiento && <><p className="rotulo">Por qué estas líneas</p><p style={{ fontSize: 14 }}>{p.razonamiento}</p></>}
              <div className="acciones">
                {p.estado === 'pendiente_aprobacion' && <BotonAccion accion="presupuesto.aprobar" id={p.id} texto="Aprobar y enviar" variante="plasma" confirmar="HERMES lo enviará al cliente con su enlace." />}
                {p.estado === 'pendiente_aprobacion' && <BotonAccion accion="presupuesto.descartar" id={p.id} texto="Descartar" variante="peligro" />}
                {p.token_publico && <a className="btn btn-linea btn-mini" href={`/p/${p.token_publico}`} target="_blank">Ver como cliente</a>}
              </div>
            </article>
          );
        })}
      </div>
      <div className="vidrio panel">
        <header><h2>Catálogo</h2><span className="rotulo">Del portal</span></header>
        <div className="apila-si-estrecha">
        <table className="tabla">
          <tbody>{catalogo.map((c) => (
            <tr key={c.codigo}><td>{c.nombre}<div className="tenue mono" style={{ fontSize: 11 }}>{c.codigo}</div></td>
              <td className="num">{c.precio_mensual != null ? <>{euros(c.precio_mensual)}<wbr />/mes</> : c.precio_unidad != null ? <>{euros(c.precio_unidad)}<wbr />/{c.unidad}</> : 'a medida'}{c.alta_unica != null && <div className="tenue">+ {euros(c.alta_unica)} alta</div>}</td></tr>
          ))}</tbody>
        </table>
        </div>
        <p className="tenue" style={{ fontSize: 13 }}>Los servicios a medida se presupuestan en horas a {euros(Number(process.env.ARES_TARIFA_HORA ?? 100))}/h. El agente propone líneas; IVA y totales los calcula el código.</p>
      </div>
    </section>
  );
}
