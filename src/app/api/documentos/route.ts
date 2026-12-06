import { sesionOwner } from '@/lib/auth';
import { q1, auditar } from '@/lib/db';
import { json } from '@/lib/http';
import { MAX_BYTES, formatoDe, nombreSeguro, recibidaDesdeDocumento, sha256 } from '@/lib/hacienda-db';
import { leerFacturaXml } from '@/lib/hacienda';

// Subida al archivo de la empresa: facturas recibidas (PDF, foto, XML), documentos de la sociedad y justificantes.
export const maxDuration = 30;

const CATEGORIAS = ['factura_recibida', 'empresa', 'justificante', 'otro'] as const;
const TIPOS = ['factura', 'ticket', 'escritura', 'modelo_036', 'reta', 'titularidad_real', 'domiciliacion', 'justificante', 'contrato', 'otro'] as const;

export async function POST(req: Request) {
  const owner = await sesionOwner();
  if (!owner) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const largo = Number(req.headers.get('content-length') ?? 0);
  if (largo > MAX_BYTES + 64_000) return json({ ok: false, error: 'El archivo pasa de 4 MB. Si es una foto, la cámara de la consola ya la reduce; si es un PDF, compártelo más ligero.' }, 413);

  const form = await req.formData().catch(() => null);
  const archivo = form?.get('archivo');
  if (!(archivo instanceof File)) return json({ ok: false, error: 'Falta el archivo.' }, 400);
  const categoria = String(form?.get('categoria') ?? 'factura_recibida') as (typeof CATEGORIAS)[number];
  if (!CATEGORIAS.includes(categoria)) return json({ ok: false, error: 'Categoría no válida.' }, 400);
  const tipoPedido = String(form?.get('tipo') ?? '');
  const tipo = (TIPOS as readonly string[]).includes(tipoPedido) ? tipoPedido : categoria === 'factura_recibida' ? 'factura' : 'otro';
  const origen = form?.get('origen') === 'camara' ? 'camara' : 'consola';

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (!bytes.length) return json({ ok: false, error: 'El archivo está vacío.' }, 400);
  if (bytes.length > MAX_BYTES) return json({ ok: false, error: 'El archivo pasa de 4 MB.' }, 413);
  const formato = formatoDe(bytes);
  if (!formato) return json({ ok: false, error: 'Formato no admitido: sube PDF, JPG, PNG, WEBP, HEIC o factura electrónica XML (Facturae o UBL).' }, 415);
  // Un XML solo se admite si es una factura electrónica (Facturae o UBL) y como factura recibida.
  if (formato.lectura === 'xml' && (categoria !== 'factura_recibida' || !leerFacturaXml(new TextDecoder().decode(bytes)))) {
    return json({ ok: false, error: 'Ese XML no es una factura electrónica Facturae ni UBL.' }, 415);
  }

  const huella = sha256(bytes);
  const nombre = nombreSeguro(archivo.name || `${categoria}.${formato.mime.split('/')[1]}`);
  const nuevo = await q1<{ id: number }>(`INSERT INTO documentos (categoria, tipo, nombre, mime, bytes, sha256, contenido, origen)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (sha256) DO NOTHING RETURNING id`,
  [categoria, tipo, nombre, formato.mime, bytes.length, huella, Buffer.from(bytes), origen]);
  const doc = nuevo ?? (await q1<{ id: number }>('SELECT id FROM documentos WHERE sha256 = $1', [huella]));
  if (!doc) return json({ ok: false, error: 'No se pudo guardar el archivo.' }, 500);
  await auditar(`owner:${owner.email}`, nuevo ? 'subir_documento' : 'subir_documento_repetido', `documento:${doc.id}`, { categoria, tipo, mime: formato.mime, bytes: bytes.length }, 'hacienda');

  if (categoria !== 'factura_recibida') {
    return json({ ok: true, documento_id: doc.id, aviso: nuevo ? 'Guardado en el archivo de la empresa.' : 'Este archivo ya estaba en el archivo.' });
  }
  const r = await recibidaDesdeDocumento(doc.id, formato, bytes);
  return json({ ok: true, documento_id: doc.id, recibida_id: r.id, estado: r.estado, aviso: r.aviso });
}
