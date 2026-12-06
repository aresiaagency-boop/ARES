'use client';
import { useCallback, useState, useTransition } from 'react';
import Modal from './Modal';
import { useRouter } from 'next/navigation';

// Marcar un modelo como presentado: importe, justificante de la AEAT (opcional) y nota. Lo presentas tú en la sede.
export default function FormObligacion({ modelo, periodo, nombre }: { modelo: string; periodo: string; nombre: string }) {
  const router = useRouter();
  const [importe, setImporte] = useState('');
  const [notas, setNotas] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [, refrescar] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const cerrar = useCallback(() => setAbierto(false), []);

  async function marcar() {
    setEnviando(true); setAviso(null);
    try {
      let justificante_id: number | null = null;
      if (archivo) {
        const fd = new FormData();
        fd.set('archivo', archivo, archivo.name); fd.set('categoria', 'justificante'); fd.set('tipo', 'justificante');
        const s = await fetch('/api/documentos', { method: 'POST', body: fd });
        const sd = await s.json().catch(() => ({}));
        if (!s.ok || !sd.ok) { setAviso({ ok: false, texto: sd.error ?? 'No se pudo subir el justificante.' }); return; }
        justificante_id = sd.documento_id;
      }
      const r = await fetch('/api/hacienda', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accion: 'obligacion.presentada', modelo, periodo, importe: importe || null, justificante_id, notas: notas || null }) });
      const d = await r.json().catch(() => ({}));
      setAviso({ ok: r.ok && d.ok, texto: d.aviso ?? d.error ?? 'Hecho.' });
      if (r.ok && d.ok) refrescar(() => router.refresh());
    } catch { setAviso({ ok: false, texto: 'Sin conexión con la plataforma.' }); } finally { setEnviando(false); }
  }

  return (
    <>
      <button type="button" className="btn btn-plasma btn-mini" onClick={() => setAbierto(true)}>Ya la presenté</button>
      {abierto && <Modal titulo={`Presentada: ${nombre}`} alCerrar={cerrar} ancho={560}>
      <p className="tenue" style={{ fontSize: 13 }}>La presentas tú (o tu gestoría) en la sede de la AEAT o del Registro. Aquí guardas el resultado y el justificante.</p>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); marcar(); }}>
        <label className="campo">Importe resultante (€)<input inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} placeholder="0,00" /></label>
        <label className="campo">Justificante (PDF)<input type="file" accept="application/pdf,image/*" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} /></label>
        <label className="campo ancho">Nota<input value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} placeholder="N.º de justificante, gestoría…" /></label>
        <div className="acciones ancho"><button type="submit" className="btn btn-plasma btn-mini" disabled={enviando}>{enviando ? '…' : 'Marcar presentada'}</button></div>
        {aviso && <p className={`respuesta ancho${aviso.ok ? '' : ' mal'}`} role="status">{aviso.texto}</p>}
      </form>
      </Modal>}
    </>
  );
}
