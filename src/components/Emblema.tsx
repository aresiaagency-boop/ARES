// Emblema de A.R.E.S. en oro (public/ares-oro.webp, generado por scripts/logo-oro.py) con su destello.
export default function Emblema({ tam = 34, className = '' }: { tam?: number; className?: string }) {
  return (
    <span className={`emblema ${className}`.trim()} style={{ width: tam, height: tam }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ares-oro.webp" alt="" width={tam} height={tam} decoding="async" />
    </span>
  );
}
