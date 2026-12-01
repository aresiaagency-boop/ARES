'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import Emblema from './Emblema';

type Item = { href: string; nombre: string; rol: string; estado: 'vivo' | 'alerta' | 'error' | 'apagado' };

export default function Lateral({ items, email, modo }: { items: Item[]; email: string; modo: string }) {
  const ruta = usePathname();
  return (
    <aside className="lateral" aria-label="Secciones de la consola">
      <Link className="marca" href="/consola"><Emblema tam={36} />A.R.E.S.</Link>
      <nav className="nav">
        {items.map((it) => (
          <Link key={it.href} href={it.href} aria-current={ruta === it.href ? 'page' : undefined}>
            <span className={`punto ${it.estado === 'vivo' ? 'vivo' : it.estado === 'alerta' ? 'alerta' : it.estado === 'error' ? 'error' : ''}`} aria-hidden="true" />
            <span><b>{it.nombre}</b><small>{it.rol}</small></span>
          </Link>
        ))}
      </nav>
      <div className="pie">
        <span>{email}</span>
        <span>Base: {modo === 'demo' ? 'demo (PGlite)' : 'PostgreSQL'}</span>
        <div className="acciones">
          <Link className="btn btn-linea btn-mini" href="/" target="_blank">Portal</Link>
          <button type="button" className="btn btn-linea btn-mini" onClick={() => signOut({ callbackUrl: '/login' })}>Salir</button>
        </div>
      </div>
    </aside>
  );
}
