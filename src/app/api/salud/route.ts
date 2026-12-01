import { sesionOwner } from '@/lib/auth';
import { estadoConexiones } from '@/lib/conexiones';
import { json } from '@/lib/http';

// Estado de las conexiones (solo owner). La ruta pública /api/salud?publico=1 solo dice si la app está viva.
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get('publico') === '1') return json({ ok: true });
  if (!(await sesionOwner())) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  return json({ ok: true, ...(await estadoConexiones()) });
}
