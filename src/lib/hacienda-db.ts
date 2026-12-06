import 'server-only';
import { createHash } from 'node:crypto';
import { q, q1 } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { calendarioFiscal, hoyMadrid, leerFacturaXml, validarRecibida, type DatosFiscales, type Recibida } from '@/lib/hacienda';

// Acceso a datos de Hacienda: archivo de documentos, facturas recibidas y calendario fiscal.

export const MAX_BYTES = 4_000_000; // Vercel corta los cuerpos de más de 4,5 MB.

export const CAMPOS_EMPRESA = [
  'razon_social', 'nif', 'euid', 'domicilio_social', 'registro', 'cnae', 'iae', 'objeto_social', 'constitucion', 'inicio_actividad',
  'alta_iva', 'alta_is', 'regimen_iva', 'administracion', 'capital_social', 'cierre_ejercicio', 'unipersonal', 'nueva_creacion', 'notario',
] as const;
export type DatosEmpresa = Partial<Record<(typeof CAMPOS_EMPRESA)[number], string | number | boolean | null>>;

/** Datos de la sociedad: los de la base y, si faltan, los de Vercel (ARES_*). */
export async function datosEmpresa(): Promise<DatosEmpresa> {
  const fila = await q1<{ datos: DatosEmpresa }>('SELECT datos FROM empresa WHERE id = 1');
  const d = { ...(fila?.datos ?? {}) };
  d.razon_social ??= process.env.ARES_RAZON_SOCIAL ?? null;
  d.nif ??= process.env.ARES_NIF ?? null;
  d.domicilio_social ??= process.env.ARES_DOMICILIO ?? null;
  return d;
}

export const fiscales = (d: DatosEmpresa): DatosFiscales => ({
  constitucion: typeof d.constitucion === 'string' ? d.constitucion : null,
  alta_iva: typeof d.alta_iva === 'string' ? d.alta_iva : null,
  alta_is: typeof d.alta_is === 'string' ? d.alta_is : null,
  regimen_iva: typeof d.regimen_iva === 'string' ? d.regimen_iva : null,
  nueva_creacion: d.nueva_creacion === true,
  unipersonal: d.unipersonal === true,
});

/** Recalcula el calendario y lo guarda sin tocar lo que el owner ya marcó (presentada / no aplica). */
export async function sincronizarCalendario(d?: DatosEmpresa): Promise<void> {
  const datos = d ?? (await datosEmpresa());
  const hoy = hoyMadrid();
  const hasta = new Date(Date.parse(`${hoy}T00:00:00Z`) + 400 * 86_400_000).toISOString().slice(0, 10);
  const lista = calendarioFiscal(fiscales(datos), hasta);
  await q(`INSERT INTO obligaciones (modelo, periodo, nombre, organismo, vence, condicion, fuente)
    SELECT modelo, periodo, nombre, organismo, vence::date, condicion, fuente
    FROM jsonb_to_recordset($1::text::jsonb) AS x(modelo text, periodo text, nombre text, organismo text, vence text, condicion text, fuente text)
    ON CONFLICT (modelo, periodo) DO UPDATE SET nombre = EXCLUDED.nombre, organismo = EXCLUDED.organismo, vence = EXCLUDED.vence,
      condicion = EXCLUDED.condicion, fuente = EXCLUDED.fuente`, [JSON.stringify(lista)]);
  // Si cambian las fechas de alta, lo pendiente que ya no toca desaparece (lo marcado por el owner se queda).
  await q(`DELETE FROM obligaciones o WHERE o.estado = 'pendiente'
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text($1::text::jsonb) k WHERE k = o.modelo || '|' || o.periodo)`,
  [JSON.stringify(lista.map((o) => `${o.modelo}|${o.periodo}`))]);
}

// ---------------------------------------------------------------- documentos
export type Formato = { mime: string; lectura: 'pdf' | 'imagen' | 'xml' | 'heic' };

/** El formato lo decide el contenido, no el nombre ni lo que diga el navegador. */
export function formatoDe(b: Uint8Array): Formato | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (ascii(0, 5) === '%PDF-') return { mime: 'application/pdf', lectura: 'pdf' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', lectura: 'imagen' };
  if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return { mime: 'image/png', lectura: 'imagen' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { mime: 'image/webp', lectura: 'imagen' };
  if (ascii(4, 4) === 'ftyp' && /^(heic|heix|heif|mif1|msf1|hevc)$/.test(ascii(8, 4))) return { mime: 'image/heic', lectura: 'heic' };
  const inicio = new TextDecoder().decode(b.slice(0, 200)).replace(/^﻿/, '').trimStart();
  if (inicio.startsWith('<?xml') || /^<([\w-]+:)?(Facturae|Invoice)\b/.test(inicio)) return { mime: 'application/xml', lectura: 'xml' };
  return null;
}

export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
export const nombreSeguro = (n: string) => n.normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'documento';

/** Inserta la factura recibida que sale de un documento y, si hace falta, pide la lectura al agente de Facturas (n8n). */
export async function recibidaDesdeDocumento(documentoId: number, formato: Formato, contenido: Uint8Array): Promise<{ id: number; estado: string; aviso?: string }> {
  const ya = await q1<{ id: number; estado: string }>('SELECT id, estado FROM facturas_recibidas WHERE documento_id = $1 ORDER BY id LIMIT 1', [documentoId]);
  if (ya) return { ...ya, aviso: 'Este archivo ya estaba subido: abre su factura en Hacienda.' };

  if (formato.lectura === 'xml') {
    const leida = leerFacturaXml(new TextDecoder().decode(contenido));
    const v = leida ? validarRecibida(leida) : null;
    const avisos = v ? v.avisos : ['El XML no es una factura Facturae ni UBL: rellena los datos a mano.'];
    const r = await insertarRecibida(documentoId, v?.datos ?? null, avisos, 'xml', 'revisar', leida);
    await q(`UPDATE documentos SET estado = 'leido' WHERE id = $1`, [documentoId]);
    return { id: r.id, estado: 'revisar', aviso: v ? 'Factura electrónica leída por código. Revísala y confírmala.' : avisos[0] };
  }
  if (formato.lectura === 'heic') {
    const aviso = 'Foto en formato HEIC: el agente no la lee. Rellena los datos o vuelve a subirla en JPG (en el iPhone: Ajustes → Cámara → Formatos → Más compatible).';
    return { id: (await insertarRecibida(documentoId, null, [aviso], 'manual', 'revisar', null)).id, estado: 'revisar', aviso };
  }
  const r = await insertarRecibida(documentoId, null, [], 'ia', 'leyendo', null);
  if (!r.nueva) return { id: r.id, estado: 'leyendo', aviso: 'Este archivo ya estaba subido: abre su factura en Hacienda.' };
  return { id: r.id, ...(await pedirLectura(r.id, documentoId)) };
}

export async function pedirLectura(recibidaId: number, documentoId: number): Promise<{ estado: string; aviso?: string }> {
  if (!n8nListo()) {
    const aviso = 'El agente de Facturas aún no está conectado (n8n): rellena los datos a mano o vuelve a pedir la lectura cuando lo esté.';
    await q(`UPDATE facturas_recibidas SET estado = 'revisar', avisos = $2::text::jsonb WHERE id = $1`, [recibidaId, JSON.stringify([aviso])]);
    return { estado: 'revisar', aviso };
  }
  await q(`UPDATE facturas_recibidas SET estado = 'leyendo', avisos = '[]'::jsonb WHERE id = $1`, [recibidaId]);
  await q(`UPDATE documentos SET estado = 'leyendo' WHERE id = $1`, [documentoId]);
  const r = await llamarN8n('ares-facturas', { accion: 'leer_recibida', recibida_id: recibidaId, documento_id: documentoId }, 15_000);
  if (r.ok) return { estado: 'leyendo', aviso: 'El agente de Facturas la está leyendo (unos segundos). Después la revisas y la confirmas.' };
  const aviso = `El agente de Facturas no respondió (${r.error}). Rellena los datos a mano o vuelve a pedir la lectura.`;
  await q(`UPDATE facturas_recibidas SET estado = 'revisar', avisos = $2::text::jsonb WHERE id = $1`, [recibidaId, JSON.stringify([aviso])]);
  await q(`UPDATE documentos SET estado = 'error', error = $2 WHERE id = $1`, [documentoId, r.error ?? 'sin respuesta']);
  return { estado: 'revisar', aviso };
}

/** Devuelve el id y si la creó esta llamada (con subidas simultáneas, solo una la crea). */
async function insertarRecibida(documentoId: number, d: Recibida | null, avisos: string[], origen: string, estado: string, extraido: unknown): Promise<{ id: number; nueva: boolean }> {
  const fila = await q1<{ id: number }>(`INSERT INTO facturas_recibidas (documento_id, proveedor, proveedor_nif, numero, fecha, concepto, base, iva_pct, iva, retencion, total, origen, estado, avisos, extraido)
    VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14::text::jsonb, $15::text::jsonb)
    ON CONFLICT (documento_id) WHERE documento_id IS NOT NULL DO NOTHING RETURNING id`, [
    documentoId, d?.proveedor ?? null, d?.proveedor_nif ?? null, d?.numero ?? null, d?.fecha ?? null, d?.concepto ?? null,
    d?.base ?? 0, d?.iva_pct ?? null, d?.iva ?? 0, d?.retencion ?? 0, d?.total ?? 0, origen, estado, JSON.stringify(avisos),
    extraido == null ? null : JSON.stringify(extraido),
  ]);
  if (fila) return { id: fila.id, nueva: true };
  const ya = await q1<{ id: number }>('SELECT id FROM facturas_recibidas WHERE documento_id = $1', [documentoId]);
  return { id: ya!.id, nueva: false };
}
