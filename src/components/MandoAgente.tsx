'use client';
import { useState } from 'react';

// Caja de mando: el owner da una orden en lenguaje natural al agente de la sección.
export default function MandoAgente({ agente, nombre, ejemplos }: { agente: string; nombre: string; ejemplos: string[] }) {
  const [orden, setOrden] = useState('');
  const [estado, setEstado] = useState<'libre' | 'enviando'>('libre');
  const [respuesta, setRespuesta] = useState<{ ok: boolean; texto: string } | null>(null);

  async function enviar(texto = orden) {
    if (!texto.trim()) return;
    setEstado('enviando');
    setRespuesta(null);
    try {
      const r = await fetch(`/api/agentes/${agente}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orden: texto }) });
      const d = await r.json();
      setRespuesta({ ok: r.ok && d.ok, texto: d.respuesta ?? d.error ?? 'Sin respuesta.' });
      if (r.ok) setOrden('');
    } catch {
      setRespuesta({ ok: false, texto: 'No se pudo contactar con la consola.' });
    } finally {
      setEstado('libre');
    }
  }

  return (
    <form className="mando vidrio panel" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <header><h2>Ordena a {nombre}</h2><span className="rotulo">Lenguaje natural</span></header>
      <label className="sr" htmlFor={`orden-${agente}`}>Orden para {nombre}</label>
      <textarea id={`orden-${agente}`} value={orden} onChange={(e) => setOrden(e.target.value)} placeholder={ejemplos[0]} maxLength={2000}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) enviar(); }} />
      <div className="sugerencias">
        {ejemplos.map((x) => <button type="button" key={x} onClick={() => setOrden(x)}>{x}</button>)}
      </div>
      <div className="acciones">
        <button className="btn btn-plasma" type="submit" disabled={estado === 'enviando' || !orden.trim()}>{estado === 'enviando' ? 'Trabajando…' : 'Enviar orden'}</button>
        <span className="tenue mono" style={{ fontSize: 12, alignSelf: 'center' }}>Ctrl + Enter</span>
      </div>
      {respuesta && <div className={`respuesta${respuesta.ok ? '' : ' mal'}`} role="status">{respuesta.texto}</div>}
    </form>
  );
}
