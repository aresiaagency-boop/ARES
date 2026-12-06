'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Ventana sobre toda la página. Va a document.body: dentro de un panel de cristal (backdrop-filter)
// un position: fixed quedaría encerrado en el panel.
export default function Modal({ titulo, alCerrar, children, ancho = 760 }: { titulo: string; alCerrar: () => void; children: React.ReactNode; ancho?: number }) {
  const [montado, setMontado] = useState(false);
  const marco = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setMontado(true);
    const origen = document.activeElement as HTMLElement | null;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { alCerrar(); return; }
      if (e.key !== 'Tab' || !marco.current) return;
      // El Tab no sale de la ventana mientras está abierta.
      const foco = [...marco.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null || x.classList.contains('sr'));
      if (!foco.length) return;
      const primero = foco[0], ultimo = foco[foco.length - 1];
      if (e.shiftKey && (document.activeElement === primero || !marco.current.contains(document.activeElement))) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && (document.activeElement === ultimo || !marco.current.contains(document.activeElement))) { e.preventDefault(); primero.focus(); }
    };
    window.addEventListener('keydown', tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = antes; if (origen?.isConnected) origen.focus(); };
  }, [alCerrar]);
  if (!montado) return null;
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => { if (e.target === e.currentTarget) alCerrar(); }}>
      <div ref={marco} className="modal__marco vidrio" style={{ width: `min(${ancho}px, 100%)` }}>
        <header><h2>{titulo}</h2><button type="button" className="btn btn-linea btn-mini" onClick={alCerrar} autoFocus>Cerrar</button></header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
