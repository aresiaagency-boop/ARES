'use client';
import { useState } from 'react';

export default function Decision({ token }: { token: string }) {
  const [estado, setEstado] = useState<'libre' | 'enviando' | 'hecho'>('libre');
  const [texto, setTexto] = useState<string | null>(null);
  const [nif, setNif] = useState('');
  const [razon, setRazon] = useState('');

  async function decidir(decision: 'aceptar' | 'rechazar') {
    setEstado('enviando');
    const r = await fetch(`/api/presupuestos/${token}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ decision, nif, razon_social: razon }) });
    const d = await r.json().catch(() => ({}));
    setTexto(d.respuesta ?? d.error ?? 'Hecho.');
    setEstado(r.ok ? 'hecho' : 'libre');
  }

  if (estado === 'hecho') return <p className="respuesta" role="status">{texto}</p>;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="rejilla r2">
        <label className="campo">Razón social (para la factura)<input value={razon} onChange={(e) => setRazon(e.target.value)} maxLength={160} /></label>
        <label className="campo">NIF / CIF<input value={nif} onChange={(e) => setNif(e.target.value)} maxLength={15} /></label>
      </div>
      <div className="acciones">
        <button className="btn btn-plasma" disabled={estado === 'enviando'} onClick={() => decidir('aceptar')}>Aceptar presupuesto</button>
        <button className="btn btn-linea" disabled={estado === 'enviando'} onClick={() => decidir('rechazar')}>No me interesa</button>
      </div>
      {texto && <p className="aviso" role="alert">{texto}</p>}
    </div>
  );
}
