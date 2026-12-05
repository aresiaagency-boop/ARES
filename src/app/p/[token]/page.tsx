import { notFound } from 'next/navigation';
import { q, q1, num } from '@/lib/db';
import { euros, importeMostrado } from '@/lib/importes';
import Decision from './decision';
import Emblema from '@/components/Emblema';
import BotonPago from '@/components/BotonPago';
import { ventaAbierta } from '@/lib/stripe';
import { situacionPresupuesto } from '@/lib/cobros-registro';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Presupuesto', robots: { index: false } };

export default async function PresupuestoPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) notFound();
  const p = await q1<{ id: number; numero: string | null; titulo: string; estado: string; pagado: string | null; base_unica: string; base_mensual: string; iva_pct: string; total_unico: string; total_mensual: string; razonamiento: string | null; creado: string; validez_dias: number; nombre: string | null; empresa: string | null }>(
    `SELECT p.*, k.nombre, k.empresa FROM presupuestos p LEFT JOIN contactos k ON k.id = p.contacto_id WHERE p.token_publico = $1 AND p.estado <> 'pendiente_aprobacion' AND p.estado <> 'borrador'`, [token]);
  if (!p) notFound();
  const lineas = await q<{ concepto: string; cantidad: string; unidad: string; precio: string; recurrente: boolean }>('SELECT concepto, cantidad, unidad, precio, recurrente FROM presupuesto_lineas WHERE presupuesto_id = $1 ORDER BY orden', [p.id]);
  const valido = new Date(new Date(p.creado).getTime() + p.validez_dias * 86_400_000);
  // Lo que Stripe cobrará hoy (alta + primer mes, un solo redondeo de IVA) y si ya se pagó por /p o por su factura.
  const cobro = await situacionPresupuesto(p.id);
  const pagado = p.pagado ? new Date(p.pagado) : cobro.pagado ? 'factura' : null;

  return (
    <main>
      <article className="vidrio documento">
        <header style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div><Emblema tam={56} /><p className="rotulo" style={{ marginTop: 10 }}>A.R.E.S. · Presupuesto {p.numero}</p><h1 style={{ fontSize: 30, marginTop: 8 }}>{p.titulo}</h1>
            <p className="tenue">Para {[p.nombre, p.empresa].filter(Boolean).join(' · ') || 'cliente'} · válido hasta el {valido.toLocaleDateString('es-ES')}</p></div>
          <span className={`chip ${p.estado === 'aceptado' ? 'ok' : p.estado === 'rechazado' || p.estado === 'caducado' ? 'mal' : 'oro'}`} style={{ alignSelf: 'flex-start' }}>{p.estado}</span>
        </header>
        <table className="tabla tabla--apilable">
          <thead><tr><th>Concepto</th><th className="num">Cantidad</th><th className="num">Precio</th><th className="num">Importe</th></tr></thead>
          <tbody>{lineas.map((l, i) => <tr key={i}><td data-campo="Concepto">{l.concepto}{l.recurrente && !/mensual/i.test(l.concepto) ? ' · mensual' : ''}</td><td data-campo="Cantidad" className="num">{num(l.cantidad)} {l.unidad}</td><td data-campo="Precio" className="num">{euros(l.precio)}</td><td data-campo="Importe" className="num">{euros(importeMostrado(num(l.cantidad), num(l.precio)))}</td></tr>)}</tbody>
        </table>
        <div className="totales">
          <span>Base pago único</span><span>{euros(p.base_unica)}</span>
          <span>IVA {num(p.iva_pct)} %</span><span>{euros(num(p.total_unico) - num(p.base_unica))}</span>
          <span>Total pago único</span><b>{euros(p.total_unico)}</b>
          <span>Cuota mensual (IVA incl.)</span><b>{euros(p.total_mensual)}</b>
        </div>
        {p.razonamiento && <p style={{ fontSize: 14.5 }}><b>Por qué esta propuesta:</b> {p.razonamiento}</p>}
        <p className="tenue" style={{ fontSize: 13 }}>Pago mensual sin permanencia. Si no te convence en los primeros 30 días, te devolvemos el 50 %. Datos tratados con contrato de encargado del tratamiento (RGPD).</p>
        {['aprobado', 'enviado'].includes(p.estado) && <Decision token={token} />}
        {p.estado === 'aceptado' && !pagado && ventaAbierta() && (
          <BotonPago tipo="presupuesto" token={token} texto={`Pagar ${euros(cobro.ahora / 100)} y activar`}
            detalle={cobro.mensual ? `Hoy pagas el pago único y el primer mes (${euros(cobro.ahora / 100)}, IVA incluido). Después, ${euros(cobro.mensual / 100)} al mes hasta que lo canceles.` : undefined} />
        )}
        {pagado && <p className="chip ok" style={{ justifySelf: 'start' }}>{pagado instanceof Date ? `Pagado el ${pagado.toLocaleDateString('es-ES')}` : 'Pagado con su factura'}</p>}
      </article>
    </main>
  );
}
