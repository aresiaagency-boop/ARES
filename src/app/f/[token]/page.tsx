import { notFound } from 'next/navigation';
import { q, q1, num } from '@/lib/db';
import { euros, importeMostrado } from '@/lib/importes';
import Emblema from '@/components/Emblema';
import BotonPago from '@/components/BotonPago';
import { ventaAbierta } from '@/lib/stripe';
import { situacionPresupuesto } from '@/lib/cobros-registro';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Factura', robots: { index: false } };

export default async function FacturaPublica({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) notFound();
  const f = await q1<{ id: number; codigo: string | null; estado: string; receptor: { nombre?: string; nif?: string }; concepto: string | null; fecha_expedicion: string | null; vencimiento: string | null; base: string; iva_pct: string; iva: string; total: string; huella: string | null; presupuesto_id: number | null }>(
    'SELECT * FROM facturas WHERE token_publico = $1', [token]);
  if (!f) notFound();
  const lineas = await q<{ concepto: string; cantidad: string; precio: string }>('SELECT concepto, cantidad, precio FROM factura_lineas WHERE factura_id = $1 ORDER BY orden', [f.id]);
  const proforma = f.estado === 'proforma';
  // La factura de un presupuesto se paga por el mismo cobro que su enlace /p (alta + primer mes, y arranca la cuota).
  const delPresupuesto = f.presupuesto_id ? await situacionPresupuesto(f.presupuesto_id) : null;
  const pagable = ['emitida', 'enviada'].includes(f.estado) && !delPresupuesto?.pagado && ventaAbierta();

  return (
    <main>
      <article className="vidrio documento">
        <header style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Emblema tam={56} />
            <p className="rotulo" style={{ marginTop: 10 }}>{proforma ? 'Factura proforma' : `Factura ${f.codigo}`}</p>
            <h1 style={{ fontSize: 28, marginTop: 8 }}>{process.env.ARES_RAZON_SOCIAL ?? 'ARES IA SYSTEMS S.L.'}</h1>
            <p className="tenue" style={{ fontSize: 13 }}>{process.env.ARES_NIF ? `NIF ${process.env.ARES_NIF} · ` : ''}{process.env.ARES_DOMICILIO ?? 'Palma (Illes Balears)'}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p><b>{f.receptor?.nombre ?? ''}</b></p>
            <p className="mono tenue">{f.receptor?.nif ?? ''}</p>
            {f.fecha_expedicion && <p className="tenue">Fecha {new Date(f.fecha_expedicion).toLocaleDateString('es-ES')}</p>}
            {f.vencimiento && <p className="tenue">Vence {new Date(f.vencimiento).toLocaleDateString('es-ES')}</p>}
          </div>
        </header>
        {proforma && <p className="aviso">Documento proforma: no es una factura. La factura definitiva se emite con número de serie cuando corresponde.</p>}
        <table className="tabla tabla--apilable">
          <thead><tr><th>Concepto</th><th className="num">Cantidad</th><th className="num">Precio</th><th className="num">Importe</th></tr></thead>
          <tbody>{lineas.map((l, i) => <tr key={i}><td data-campo="Concepto">{l.concepto}</td><td data-campo="Cantidad" className="num">{num(l.cantidad)}</td><td data-campo="Precio" className="num">{euros(l.precio)}</td><td data-campo="Importe" className="num">{euros(importeMostrado(num(l.cantidad), num(l.precio)))}</td></tr>)}</tbody>
        </table>
        <div className="totales">
          <span>Base imponible</span><span>{euros(f.base)}</span>
          <span>IVA {num(f.iva_pct)} %</span><span>{euros(f.iva)}</span>
          <span>Total</span><b>{euros(f.total)}</b>
        </div>
        {pagable && (delPresupuesto
          ? <BotonPago tipo="factura" token={token} texto={`Pagar ${euros(delPresupuesto.ahora / 100)}`}
              detalle={delPresupuesto.mensual ? `Incluye el primer mes. Al pagar se activa la cuota de ${euros(delPresupuesto.mensual / 100)} al mes (IVA incluido), sin permanencia.` : undefined} />
          : <BotonPago tipo="factura" token={token} texto={`Pagar ${euros(f.total)}`} />)}
        {(f.estado === 'cobrada' || (delPresupuesto?.pagado && f.estado !== 'proforma')) && <p className="chip ok" style={{ justifySelf: 'start' }}>Cobrada</p>}
        {f.huella && <p className="mono tenue" style={{ fontSize: 11, wordBreak: 'break-all' }}>Huella del registro: {f.huella}</p>}
      </article>
    </main>
  );
}
