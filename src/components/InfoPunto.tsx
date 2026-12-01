// Punto de información de cada sección: qué es y qué hace el agente. Accesible con teclado.
export default function InfoPunto({ texto, etiqueta = 'Qué hace esta sección' }: { texto: string; etiqueta?: string }) {
  return (
    <span className="info" tabIndex={0} role="note" aria-label={`${etiqueta}: ${texto}`}>
      i
      <span aria-hidden="true">{texto}</span>
    </span>
  );
}
