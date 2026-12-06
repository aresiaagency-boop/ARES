'use client';
import { useCallback, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Camara from './Camara';

// Subida al archivo: arrastrar, elegir o fotografiar. Las fotos se reducen en el navegador antes de subir
// (Vercel no admite cuerpos de más de 4,5 MB). El formato real lo comprueba el servidor.
type Resultado = { nombre: string; ok: boolean; texto: string };
const ACEPTA = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.xml,.xsig,application/pdf,image/*,application/xml,text/xml';
const MAX = 4_000_000;

async function reducir(f: Blob): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || (f.size < 1_500_000)) return f;
  try {
    const img = await createImageBitmap(f);
    const escala = Math.min(1, 2200 / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala); lienzo.height = Math.round(img.height * escala);
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const b = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85));
    return b && b.size < f.size ? b : f;
  } catch { return f; }
}

export default function SubirDocumento({
  categoria, titulo, tipos, camara = false, texto,
}: { categoria: 'factura_recibida' | 'empresa' | 'justificante'; titulo?: string; tipos?: { valor: string; texto: string }[]; camara?: boolean; texto?: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [subiendo, setSubiendo] = useState(0);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [tipo, setTipo] = useState(tipos?.[0]?.valor ?? '');
  const [abierta, setAbierta] = useState(false);
  const [, refrescar] = useTransition();
  const cerrar = useCallback(() => setAbierta(false), []);

  async function subir(archivos: { blob: Blob; nombre: string; origen: 'consola' | 'camara' }[]) {
    if (!archivos.length) return;
    setSubiendo(archivos.length);
    const nuevos: Resultado[] = [];
    for (const a of archivos) {
      const blob = await reducir(a.blob);
      if (blob.size > MAX) { nuevos.push({ nombre: a.nombre, ok: false, texto: 'Pasa de 4 MB: redúcelo o divídelo.' }); setSubiendo((n) => n - 1); continue; }
      const fd = new FormData();
      fd.set('archivo', blob, a.nombre);
      fd.set('categoria', categoria);
      if (tipo) fd.set('tipo', tipo);
      fd.set('origen', a.origen);
      try {
        const r = await fetch('/api/documentos', { method: 'POST', body: fd });
        const d = await r.json().catch(() => ({}));
        nuevos.push({ nombre: a.nombre, ok: r.ok && d.ok, texto: d.aviso ?? d.error ?? (r.ok ? 'Subido.' : 'No se pudo subir.') });
      } catch {
        nuevos.push({ nombre: a.nombre, ok: false, texto: 'Sin conexión con la plataforma.' });
      }
      setSubiendo((n) => n - 1);
    }
    setResultados((x) => [...nuevos, ...x].slice(0, 6));
    refrescar(() => router.refresh());
  }

  const desdeLista = (lista: FileList | null) => subir([...(lista ?? [])].map((f) => ({ blob: f, nombre: f.name, origen: 'consola' as const })));

  return (
    <div className="subida">
      {titulo && <h3>{titulo}</h3>}
      {tipos && (
        <label className="campo">
          Tipo de documento
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
          </select>
        </label>
      )}
      <div
        className={`zona-subida${encima ? ' encima' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setEncima(true); }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); if (subiendo === 0) desdeLista(e.dataTransfer.files); }}
        aria-busy={subiendo > 0}
      >
        <p>{texto ?? 'Arrastra aquí PDF, fotos (JPG, PNG, HEIC) o facturas electrónicas XML.'}</p>
        <div className="acciones">
          <button type="button" className="btn btn-linea" onClick={() => entrada.current?.click()} disabled={subiendo > 0}>Elegir archivos</button>
          {camara && <button type="button" className="btn btn-plasma" onClick={() => setAbierta(true)} disabled={subiendo > 0}>Hacer foto</button>}
        </div>
        <input ref={entrada} type="file" multiple accept={ACEPTA} className="sr" onChange={(e) => { desdeLista(e.target.files); e.target.value = ''; }} />
        <small className="tenue">Máx. 4 MB por archivo · las fotos se reducen solas</small>
      </div>
      {subiendo > 0 && <p className="tenue" role="status">Subiendo {subiendo} archivo{subiendo === 1 ? '' : 's'}…</p>}
      {resultados.length > 0 && (
        <ul className="resultados-subida" role="status">
          {resultados.map((r, i) => <li key={i} className={r.ok ? 'ok' : 'mal'}><b>{r.nombre}</b> · {r.texto}</li>)}
        </ul>
      )}
      {abierta && <Camara alCerrar={cerrar} alUsar={(b) => { setAbierta(false); subir([{ blob: b, nombre: `factura-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`, origen: 'camara' }]); }} />}
    </div>
  );
}
