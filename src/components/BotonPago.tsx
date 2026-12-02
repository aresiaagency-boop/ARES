'use client';
import { useState } from 'react';

// Abre el pago de Stripe. Solo envía QUÉ se paga (el token); el importe lo calcula el servidor.
export default function BotonPago({ tipo, token, texto, detalle }: { tipo: 'presupuesto' | 'factura'; token: string; texto: string; detalle?: string }) {
  const [estado, setEstado] = useState<'listo' | 'abriendo' | 'error'>('listo');
  const [error, setError] = useState('');
  async function pagar() {
    if (estado === 'abriendo') return;
    setEstado('abriendo');
    try {
      // Si otra pestaña está abriendo este mismo pago, el servidor pide reintentar y devuelve su misma sesión.
      for (let intento = 0; intento < 6; intento++) {
        const r = await fetch('/api/pagos/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ [tipo]: token }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.url) { window.location.assign(d.url); return; }
        if (!d.reintentar || intento === 5) { setError(d.error ?? 'No se pudo abrir el pago.'); break; }
        await new Promise((ok) => setTimeout(ok, 2000));
      }
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.');
    }
    setEstado('error');
  }
  return (
    <div className="pago">
      <button type="button" className="btn btn-plasma" onClick={pagar} disabled={estado === 'abriendo'} aria-busy={estado === 'abriendo'}>
        {estado === 'abriendo' ? 'Abriendo el pago seguro…' : texto}
      </button>
      {detalle && <p style={{ fontSize: 13.5 }}>{detalle}</p>}
      <p className="tenue" style={{ fontSize: 12.5 }}>Pago seguro con Stripe: tarjeta o el método que elijas. La factura con Veri*Factu te llega de A.R.E.S.</p>
      {error && <p className="aviso" role="alert">{error}</p>}
    </div>
  );
}
