import { exigirOwner } from '@/lib/auth';
import { AGENTES } from '@/lib/agentes';
import { MODO } from '@/lib/db';
import { n8nListo } from '@/lib/n8n';
import { stripeListo, ventaAbierta } from '@/lib/stripe';
import Lateral from '@/components/Lateral';

export const dynamic = 'force-dynamic';

export default async function ConsolaLayout({ children }: { children: React.ReactNode }) {
  const owner = await exigirOwner();
  const estado: 'vivo' | 'alerta' = n8nListo() ? 'vivo' : 'alerta';
  const items = [
    { href: '/consola', nombre: 'Mission Control', rol: 'Todo en tiempo real', estado: 'vivo' as const },
    ...AGENTES.map((a) => ({ href: `/consola/${a.id}`, nombre: a.nombre, rol: a.rol, estado })),
    { href: '/consola/cobros', nombre: 'Cobros', rol: 'Stripe → CaixaBank', estado: ventaAbierta() ? ('vivo' as const) : stripeListo() ? ('alerta' as const) : ('apagado' as const) },
    { href: '/consola/conexiones', nombre: 'Conexiones', rol: 'Canales y credenciales', estado: MODO === 'demo' ? ('alerta' as const) : ('vivo' as const) },
  ];
  return (
    <div className="marco">
      <Lateral items={items} email={owner.email} modo={MODO} />
      <main className="principal" id="contenido">{children}</main>
    </div>
  );
}
