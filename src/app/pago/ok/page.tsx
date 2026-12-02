import Link from 'next/link';
import Emblema from '@/components/Emblema';
import { stripe, stripeListo } from '@/lib/stripe';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pago · A.R.E.S.', robots: { index: false } };

// Vuelta de Stripe. El estado se consulta a Stripe: la página no da por bueno un pago que no ha llegado.
export default async function PagoOk({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  let estado: 'pagado' | 'procesando' | 'desconocido' = 'desconocido';
  if (s && /^cs_[A-Za-z0-9_]+$/.test(s) && stripeListo()) {
    try {
      const sesion = await stripe().checkout.sessions.retrieve(s);
      if (sesion.metadata?.app === 'ares') estado = sesion.payment_status === 'unpaid' ? 'procesando' : sesion.status === 'complete' ? 'pagado' : 'desconocido';
    } catch { /* sesión inexistente o Stripe no responde: se queda en desconocido */ }
  }
  const textos = {
    pagado: ['Pago recibido', 'Gracias. Te escribimos hoy para poner en marcha tu servicio y te enviamos la factura con Veri*Factu.'],
    procesando: ['Pago en proceso', 'Tu banco está confirmando el pago (puede tardar unos días con adeudo SEPA). Te avisamos en cuanto llegue.'],
    desconocido: ['No podemos confirmar el pago', 'Si has pagado, te escribimos en cuanto Stripe nos lo confirme. Si algo falló, escríbenos por WhatsApp.'],
  }[estado];
  return (
    <main className="centro">
      <div className="vidrio tarjeta" style={{ textAlign: 'center' }}>
        <Emblema tam={84} className="emblema-acceso" />
        <p className="rotulo">A.R.E.S. · pago con Stripe</p>
        <h1>{textos[0]}</h1>
        <p>{textos[1]}</p>
        <Link className="btn btn-plasma" href="/">Volver al portal</Link>
      </div>
    </main>
  );
}
