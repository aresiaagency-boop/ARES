'use client';
import { useCallback, useState, useTransition } from 'react';
import Modal from './Modal';
import { useRouter } from 'next/navigation';

// Editar o añadir a mano una factura recibida. Al guardar, el servidor recalcula y comprueba (el código, no la IA).
export type RecibidaForm = {
  id?: number; proveedor?: string | null; proveedor_nif?: string | null; numero?: string | null; fecha?: string | null; concepto?: string | null;
  categoria?: string | null; base?: string | number | null; iva_pct?: string | number | null; iva?: string | number | null;
  retencion?: string | number | null; total?: string | number | null; deducible?: boolean | null;
};
const CATEGORIAS = ['software', 'hosting', 'local', 'suministros', 'material', 'servicios profesionales', 'publicidad', 'viajes', 'formación', 'otros'];
const v = (x: unknown) => (x == null ? '' : String(x));

export default function FormRecibida({ inicial, etiqueta }: { inicial?: RecibidaForm; etiqueta: string }) {
  const router = useRouter();
  const [f, setF] = useState<RecibidaForm>(inicial ?? { deducible: true, iva_pct: 21 });
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [, refrescar] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const cerrar = useCallback(() => setAbierto(false), []);
  const cambia = (k: keyof RecibidaForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function guardar(confirmar: boolean) {
    setEnviando(true); setAviso(null);
    try {
      const r = await fetch('/api/hacienda', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'recibida.guardar', recibida: { ...f, confirmar } }) });
      const d = await r.json().catch(() => ({}));
      setAviso({ ok: r.ok && d.ok, texto: d.aviso ?? d.error ?? 'Hecho.' });
      if (r.ok && d.ok) refrescar(() => router.refresh());
    } catch { setAviso({ ok: false, texto: 'Sin conexión con la plataforma.' }); } finally { setEnviando(false); }
  }

  const id = inicial?.id ?? 'nueva';
  return (
    <>
      <button type="button" className="btn btn-linea btn-mini" onClick={() => { setF(inicial ?? { deducible: true, iva_pct: 21 }); setAviso(null); setAbierto(true); }}>{etiqueta}</button>
      {abierto && <Modal titulo={inicial?.id ? `Factura recibida · ${inicial.proveedor ?? 'sin proveedor'}` : 'Añadir factura recibida'} alCerrar={cerrar}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); guardar(false); }}>
        <label className="campo">Proveedor<input value={v(f.proveedor)} onChange={cambia('proveedor')} maxLength={200} /></label>
        <label className="campo">NIF del proveedor<input value={v(f.proveedor_nif)} onChange={cambia('proveedor_nif')} maxLength={30} autoCapitalize="characters" /></label>
        <label className="campo">Número<input value={v(f.numero)} onChange={cambia('numero')} maxLength={60} /></label>
        <label className="campo">Fecha<input type="date" value={v(f.fecha)} onChange={cambia('fecha')} /></label>
        <label className="campo ancho">Concepto<input value={v(f.concepto)} onChange={cambia('concepto')} maxLength={300} /></label>
        <label className="campo">Categoría
          <select value={v(f.categoria)} onChange={cambia('categoria')}>
            <option value="">—</option>{CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="campo">Base (€)<input inputMode="decimal" value={v(f.base)} onChange={cambia('base')} /></label>
        <label className="campo">Tipo IVA
          <select value={v(f.iva_pct)} onChange={cambia('iva_pct')}>
            {[...new Set(['21', '10', '4', '0', ...(f.iva_pct != null && f.iva_pct !== '' ? [String(Number(f.iva_pct))] : [])])].map((t) => <option key={t} value={t}>{t} %</option>)}
          </select>
        </label>
        <label className="campo">IVA (€)<input inputMode="decimal" value={v(f.iva)} onChange={cambia('iva')} placeholder="se calcula" /></label>
        <label className="campo">Retención (€)<input inputMode="decimal" value={v(f.retencion)} onChange={cambia('retencion')} placeholder="0" /></label>
        <label className="campo">Total (€)<input inputMode="decimal" value={v(f.total)} onChange={cambia('total')} placeholder="se calcula" /></label>
        <label className="campo casilla"><input type="checkbox" checked={f.deducible !== false} onChange={cambia('deducible')} id={`ded-${id}`} /> Gasto deducible (afecto a la actividad)</label>
        <div className="acciones ancho">
          <button type="submit" className="btn btn-linea btn-mini" disabled={enviando}>Guardar para revisar</button>
          <button type="button" className="btn btn-plasma btn-mini" disabled={enviando} onClick={() => guardar(true)}>Guardar y confirmar</button>
        </div>
        {aviso && <p className={`respuesta ancho${aviso.ok ? '' : ' mal'}`} role="status">{aviso.texto}</p>}
      </form>
      </Modal>}
    </>
  );
}
