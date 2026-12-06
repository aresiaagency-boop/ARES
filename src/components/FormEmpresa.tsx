'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

// Datos públicos de la sociedad. De las fechas de alta sale el calendario fiscal.
const CAMPOS: { k: string; texto: string; tipo?: 'date' | 'check'; ancho?: boolean }[] = [
  { k: 'razon_social', texto: 'Razón social' }, { k: 'nif', texto: 'NIF' }, { k: 'euid', texto: 'EUID' },
  { k: 'domicilio_social', texto: 'Domicilio social', ancho: true }, { k: 'registro', texto: 'Datos registrales', ancho: true },
  { k: 'cnae', texto: 'CNAE' }, { k: 'iae', texto: 'Epígrafe IAE' }, { k: 'regimen_iva', texto: 'Régimen de IVA' },
  { k: 'objeto_social', texto: 'Objeto social', ancho: true },
  { k: 'constitucion', texto: 'Constitución', tipo: 'date' }, { k: 'inicio_actividad', texto: 'Inicio de actividad', tipo: 'date' },
  { k: 'alta_iva', texto: 'Alta en IVA (036)', tipo: 'date' }, { k: 'alta_is', texto: 'Alta en Sociedades (036)', tipo: 'date' },
  { k: 'administracion', texto: 'Órgano de administración' }, { k: 'capital_social', texto: 'Capital social (€)' },
  { k: 'notario', texto: 'Escritura (notario y protocolo)', ancho: true },
  { k: 'unipersonal', texto: 'Sociedad unipersonal', tipo: 'check' }, { k: 'nueva_creacion', texto: 'Entidad de nueva creación (IS 15 %)', tipo: 'check' },
];

export default function FormEmpresa({ datos }: { datos: Record<string, unknown> }) {
  const router = useRouter();
  const [f, setF] = useState<Record<string, unknown>>(datos);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [, refrescar] = useTransition();

  async function guardar() {
    setEnviando(true); setAviso(null);
    const limpio: Record<string, unknown> = {};
    for (const c of CAMPOS) limpio[c.k] = c.tipo === 'check' ? f[c.k] === true : c.k === 'capital_social' && f[c.k] !== '' && f[c.k] != null ? Number(String(f[c.k]).replace(',', '.')) : (f[c.k] ?? null);
    try {
      const r = await fetch('/api/hacienda', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'empresa.guardar', datos: limpio }) });
      const d = await r.json().catch(() => ({}));
      setAviso({ ok: r.ok && d.ok, texto: d.aviso ?? d.error ?? 'Hecho.' });
      if (r.ok && d.ok) refrescar(() => router.refresh());
    } catch { setAviso({ ok: false, texto: 'Sin conexión con la plataforma.' }); } finally { setEnviando(false); }
  }

  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      {CAMPOS.map((c) => c.tipo === 'check' ? (
        <label key={c.k} className="campo casilla ancho"><input type="checkbox" checked={f[c.k] === true} onChange={(e) => setF((x) => ({ ...x, [c.k]: e.target.checked }))} /> {c.texto}</label>
      ) : (
        <label key={c.k} className={`campo${c.ancho ? ' ancho' : ''}`}>{c.texto}
          <input type={c.tipo ?? 'text'} value={f[c.k] == null ? '' : String(f[c.k])} onChange={(e) => setF((x) => ({ ...x, [c.k]: e.target.value }))} maxLength={600} />
        </label>
      ))}
      <div className="acciones ancho"><button type="submit" className="btn btn-plasma btn-mini" disabled={enviando}>{enviando ? '…' : 'Guardar datos'}</button></div>
      {aviso && <p className={`respuesta ancho${aviso.ok ? '' : ' mal'}`} role="status">{aviso.texto}</p>}
    </form>
  );
}
