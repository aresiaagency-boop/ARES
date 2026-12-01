'use client';
import { useState } from 'react';
import { signIn } from 'next-auth/react';

export default function FormularioAcceso({ google, claveActiva }: { google: boolean; claveActiva: boolean }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const r = await signIn('owner', { email: String(f.get('email')), password: String(f.get('password')), redirect: false, callbackUrl: '/consola' });
    if (r?.ok && !r.error) window.location.href = '/consola';
    else { setError('Email o clave incorrectos.'); setEnviando(false); }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {google && <button className="btn btn-plasma" type="button" onClick={() => signIn('google', { callbackUrl: '/consola' })}>Entrar con Google</button>}
      {claveActiva ? (
        <form onSubmit={entrar} style={{ display: 'grid', gap: 12 }}>
          <label className="campo">Email<input name="email" type="email" autoComplete="username" required /></label>
          <label className="campo">Clave<input name="password" type="password" autoComplete="current-password" required minLength={12} /></label>
          <button className={`btn ${google ? 'btn-linea' : 'btn-plasma'}`} type="submit" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar con clave'}</button>
          {error && <p className="aviso" role="alert">{error}</p>}
        </form>
      ) : !google && <p className="aviso">Configura GOOGLE_CLIENT_ID/SECRET o OWNER_PASSWORD (12+ caracteres) en Vercel para poder entrar.</p>}
    </div>
  );
}
