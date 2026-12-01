'use client';
import { useEffect } from 'react';

// Cáustica del cristal líquido: pasa la posición del puntero al panel que tiene debajo (--mx/--my),
// una vez por fotograma como mucho. Sin puntero (táctil), el foco se queda en su sitio por defecto.
export default function Liquido() {
  useEffect(() => {
    let pendiente = 0;
    let ultimo: PointerEvent | null = null;
    const pintar = () => {
      pendiente = 0;
      const ev = ultimo;
      const panel = ev && (ev.target as Element | null)?.closest?.('.vidrio');
      if (!ev || !(panel instanceof HTMLElement)) return;
      const r = panel.getBoundingClientRect();
      panel.style.setProperty('--mx', `${ev.clientX - r.left}px`);
      panel.style.setProperty('--my', `${ev.clientY - r.top}px`);
    };
    const mover = (ev: PointerEvent) => { ultimo = ev; if (!pendiente) pendiente = requestAnimationFrame(pintar); };
    document.addEventListener('pointermove', mover, { passive: true });
    return () => { document.removeEventListener('pointermove', mover); if (pendiente) cancelAnimationFrame(pendiente); };
  }, []);
  return null;
}
