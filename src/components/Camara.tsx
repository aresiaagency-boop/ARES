'use client';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal';

// Cámara para fotografiar facturas: vista en vivo (cámara trasera en el móvil) → foto → usar o repetir.
// Si el navegador no da acceso a la cámara, ofrece la cámara del sistema (input con capture).
export default function Camara({ alUsar, alCerrar }: { alUsar: (foto: Blob) => void; alCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lista, setLista] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError('Este navegador no da acceso directo a la cámara.'); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (!vivo) { s.getTracks().forEach((t) => t.stop()); return; }
        flujo.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); setLista(true); }
      } catch (e) {
        setError(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Sin permiso para usar la cámara: permítelo en el navegador o usa la cámara del sistema.' : 'No se encontró ninguna cámara disponible.');
      }
    })();
    return () => { vivo = false; flujo.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  function disparar() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const escala = Math.min(1, 2200 / Math.max(v.videoWidth, v.videoHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(v.videoWidth * escala);
    lienzo.height = Math.round(v.videoHeight * escala);
    lienzo.getContext('2d')!.drawImage(v, 0, 0, lienzo.width, lienzo.height);
    lienzo.toBlob((b) => { if (b) setFoto({ blob: b, url: URL.createObjectURL(b) }); }, 'image/jpeg', 0.88);
  }

  return (
    <Modal titulo="Foto de la factura" alCerrar={alCerrar} ancho={720}>
        {error ? (
          <div className="camara__alternativa">
            <p className="aviso">{error}</p>
            <label className="btn btn-plasma">
              Abrir la cámara del sistema
              <input type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => { const f = e.target.files?.[0]; if (f) alUsar(f); }} />
            </label>
          </div>
        ) : foto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="camara__vista" src={foto.url} alt="Foto tomada de la factura" />
            <div className="acciones">
              <button type="button" className="btn btn-plasma" onClick={() => alUsar(foto.blob)}>Usar esta foto</button>
              <button type="button" className="btn btn-linea" onClick={() => setFoto(null)}>Repetir</button>
            </div>
          </>
        ) : (
          <>
            <video ref={video} className="camara__vista" playsInline muted aria-label="Vista de la cámara" />
            <p className="tenue" style={{ fontSize: 13 }}>Encuadra la factura entera, con luz y sin sombras. Una foto por página.</p>
            <div className="acciones">
              <button type="button" className="btn btn-plasma" onClick={disparar} disabled={!lista}>{lista ? 'Hacer foto' : 'Abriendo la cámara…'}</button>
            </div>
          </>
        )}
    </Modal>
  );
}
