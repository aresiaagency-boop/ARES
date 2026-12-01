'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

// Botón de aprobación humana: llama a /api/acciones y refresca la sección.
export default function BotonAccion({
  accion, id, texto, variante = 'linea', datos, confirmar,
}: { accion: string; id: number | string; texto: string; variante?: 'plasma' | 'linea' | 'peligro'; datos?: Record<string, unknown>; confirmar?: string }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [armado, setArmado] = useState(false);

  async function ejecutar() {
    if (confirmar && !armado) { setArmado(true); setAviso(confirmar); return; }
    setArmado(false);
    setAviso(null);
    const r = await fetch('/api/acciones', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion, id, ...datos }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) setAviso(d.error ?? 'No se pudo completar.');
    else if (d.aviso) setAviso(d.aviso);
    empezar(() => router.refresh());
  }

  return (
    <span style={{ display: 'inline-grid', gap: 4 }}>
      <button type="button" className={`btn btn-mini btn-${variante}`} onClick={ejecutar} disabled={pendiente}>
        {pendiente ? '…' : armado ? `Confirmar: ${texto}` : texto}
      </button>
      {aviso && <small className="tenue" style={{ fontSize: 12, maxWidth: 280 }} role="status">{aviso}</small>}
    </span>
  );
}
