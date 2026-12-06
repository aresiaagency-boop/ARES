import { sesionOwner } from '@/lib/auth';
import { q1 } from '@/lib/db';
import { json } from '@/lib/http';

// Descarga de un documento del archivo. Solo el owner; nunca se cachea.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sesionOwner())) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return json({ ok: false, error: 'Documento no válido.' }, 400);
  const d = await q1<{ nombre: string; mime: string; contenido: Uint8Array | Buffer }>('SELECT nombre, mime, contenido FROM documentos WHERE id = $1', [id]);
  if (!d) return json({ ok: false, error: 'Documento no encontrado.' }, 404);
  const verEnLinea = d.mime === 'application/pdf' || ['image/jpeg', 'image/png', 'image/webp'].includes(d.mime);
  const nombre = encodeURIComponent(d.nombre);
  return new Response(new Uint8Array(d.contenido), {
    headers: {
      'content-type': d.mime,
      'content-disposition': `${verEnLinea ? 'inline' : 'attachment'}; filename*=UTF-8''${nombre}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      // El visor de PDF de Chrome no abre en un documento con «sandbox»: la política estricta va en el resto.
      ...(d.mime === 'application/pdf' ? {} : { 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }),
    },
  });
}
