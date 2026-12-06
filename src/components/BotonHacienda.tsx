'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

// Acción del owner en Hacienda (confirmar, descartar, marcar presentada…): llama a /api/hacienda y refresca.
export default function BotonHacienda({
  accion, datos, texto, variante = 'linea', confirmar,
}: { accion: string; datos: Record<string, unknown>; texto: string; variante?: 'plasma' | 'linea' | 'peligro'; confirmar?: string }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [armado, setArmado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function ejecutar() {
    if (confirmar && !armado) { setArmado(true); setAviso(confirmar); return; }
    if (enviando) return;
    setArmado(false); setAviso(null); setEnviando(true);
    try {
      const r = await fetch('/api/hacienda', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion, ...datos }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) setAviso(d.error ?? 'No se pudo completar.');
      else if (d.aviso) setAviso(d.aviso);
    } catch {
      setAviso('Sin conexión con la plataforma. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
    empezar(() => router.refresh());
  }

  return (
    <span style={{ display: 'inline-grid', gap: 4 }}>
      <button type="button" className={`btn btn-mini btn-${variante}`} onClick={ejecutar} disabled={pendiente || enviando} aria-busy={pendiente || enviando}>
        {pendiente || enviando ? '…' : armado ? `Confirmar: ${texto}` : texto}
      </button>
      {aviso && <small className="tenue" style={{ fontSize: 12, maxWidth: 280 }} role="status">{aviso}</small>}
    </span>
  );
}
