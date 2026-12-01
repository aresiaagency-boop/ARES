import { redirect } from 'next/navigation';
import { googleListo, sesionOwner } from '@/lib/auth';
import FormularioAcceso from './formulario';
import Emblema from '@/components/Emblema';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Acceso' };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await sesionOwner()) redirect('/consola');
  const { error } = await searchParams;
  return (
    <main className="centro">
      <div className="vidrio tarjeta">
        <Emblema tam={92} className="emblema-acceso" />
        <p className="rotulo">A.R.E.S. · consola de agentes</p>
        <h1>Acceso del owner</h1>
        <p className="tenue">Solo las cuentas de OWNER_EMAILS entran en la consola.</p>
        {error && <p className="aviso">No se pudo entrar. Comprueba que tu cuenta está autorizada.</p>}
        <FormularioAcceso google={googleListo()} claveActiva={(process.env.OWNER_PASSWORD ?? '').length >= 12} />
      </div>
    </main>
  );
}
