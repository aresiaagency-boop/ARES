import { z } from 'zod';
import { sesionOwner } from '@/lib/auth';
import { q, q1, auditar, transaccion } from '@/lib/db';
import { json } from '@/lib/http';
import { nifValido } from '@/lib/facturas';
import { aNumero, esFecha, validarRecibida } from '@/lib/hacienda';
import { CAMPOS_EMPRESA, datosEmpresa, pedirLectura, sincronizarCalendario } from '@/lib/hacienda-db';

// Acciones del owner en Hacienda. Todo queda auditado; la IA nunca confirma ni presenta nada.
export const maxDuration = 30;

const id = z.coerce.number().int().positive();
const importe = z.union([z.number(), z.string()]).optional().nullable();
const Recibida = z.object({
  id: id.optional(),
  proveedor: z.string().max(200).optional().nullable(), proveedor_nif: z.string().max(30).optional().nullable(),
  numero: z.string().max(60).optional().nullable(), fecha: z.string().max(10).optional().nullable(),
  concepto: z.string().max(300).optional().nullable(), categoria: z.string().max(40).optional().nullable(),
  base: importe, iva_pct: importe, iva: importe, retencion: importe, total: importe,
  deducible: z.boolean().optional(), confirmar: z.boolean().optional(),
});
const Cuerpo = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('recibida.guardar'), recibida: Recibida }),
  z.object({ accion: z.enum(['recibida.confirmar', 'recibida.descartar', 'recibida.reabrir', 'recibida.borrar', 'recibida.releer', 'documento.borrar']), id }),
  z.object({ accion: z.enum(['obligacion.presentada', 'obligacion.no_aplica', 'obligacion.reabrir']), modelo: z.string().max(10), periodo: z.string().max(10),
    importe: importe, justificante_id: id.optional().nullable(), notas: z.string().max(500).optional().nullable() }),
  z.object({ accion: z.literal('empresa.guardar'), datos: z.record(z.string(), z.union([z.string().max(600), z.number(), z.boolean(), z.null()])) }),
]);
type Resultado = { ok: boolean; error?: string; aviso?: string; status?: number; id?: number };

async function ejecutar(c: z.infer<typeof Cuerpo>): Promise<Resultado> {
  switch (c.accion) {
    case 'recibida.guardar': {
      const r = c.recibida;
      const v = validarRecibida(r);
      if (v.datos.fecha == null && r.fecha) return { ok: false, error: 'La fecha no es válida (AAAA-MM-DD).', status: 400 };
      if (r.confirmar && (!v.datos.fecha || !(v.datos.base > 0))) return { ok: false, error: 'Para confirmar hacen falta al menos la fecha y la base.', status: 400 };
      const estado = r.confirmar ? 'confirmada' : 'revisar';
      const valores = [v.datos.proveedor, v.datos.proveedor_nif, v.datos.numero, v.datos.fecha, v.datos.concepto, r.categoria ?? null,
        v.datos.base, v.datos.iva_pct, v.datos.iva, v.datos.retencion, v.datos.total, r.deducible ?? true, estado, JSON.stringify(v.avisos)];
      if (r.id) {
        const f = await q1<{ id: number }>(`UPDATE facturas_recibidas SET proveedor = $2, proveedor_nif = $3, numero = $4, fecha = $5::date, concepto = $6, categoria = $7,
          base = $8, iva_pct = $9, iva = $10, retencion = $11, total = $12, deducible = $13, estado = $14, avisos = $15::text::jsonb,
          confirmada = CASE WHEN $14 = 'confirmada' THEN coalesce(confirmada, now()) ELSE NULL END
          WHERE id = $1 AND estado <> 'descartada' RETURNING id`, [r.id, ...valores]);
        if (!f) return { ok: false, error: 'Factura no encontrada o descartada.', status: 404 };
        return { ok: true, id: f.id, aviso: v.avisos.length ? `Guardada con ${v.avisos.length} aviso${v.avisos.length === 1 ? '' : 's'}: ${v.avisos[0]}` : estado === 'confirmada' ? 'Confirmada: ya cuenta en el IVA del trimestre.' : 'Guardada.' };
      }
      const f = await q1<{ id: number }>(`INSERT INTO facturas_recibidas (proveedor, proveedor_nif, numero, fecha, concepto, categoria, base, iva_pct, iva, retencion, total, deducible, estado, avisos, origen, confirmada)
        VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::text::jsonb, 'manual', CASE WHEN $13 = 'confirmada' THEN now() END) RETURNING id`, valores);
      return { ok: true, id: f!.id, aviso: v.avisos.length ? `Añadida con avisos: ${v.avisos[0]}` : 'Añadida.' };
    }
    case 'recibida.confirmar': {
      const f = await q1<{ fecha: string | null; base: string }>(`SELECT fecha::text, base::text FROM facturas_recibidas WHERE id = $1 AND estado = 'revisar'`, [c.id]);
      if (!f) return { ok: false, error: 'Solo se confirma una factura pendiente de revisar.', status: 409 };
      if (!f.fecha || !(Number(f.base) > 0)) return { ok: false, error: 'Rellena al menos la fecha y la base antes de confirmar.', status: 400 };
      const r = await q(`UPDATE facturas_recibidas SET estado = 'confirmada', confirmada = now() WHERE id = $1 AND estado = 'revisar' RETURNING id`, [c.id]);
      return r.length ? { ok: true, aviso: 'Confirmada: ya cuenta en el IVA del trimestre.' } : { ok: false, error: 'Otra acción la cambió a la vez.', status: 409 };
    }
    case 'recibida.descartar': {
      const r = await q(`UPDATE facturas_recibidas SET estado = 'descartada', confirmada = NULL WHERE id = $1 AND estado IN ('revisar','confirmada','leyendo') RETURNING id`, [c.id]);
      return r.length ? { ok: true, aviso: 'Descartada: no cuenta en Hacienda (queda en el historial).' } : { ok: false, error: 'No se puede descartar.', status: 409 };
    }
    case 'recibida.reabrir': {
      const r = await q(`UPDATE facturas_recibidas SET estado = 'revisar', confirmada = NULL WHERE id = $1 AND estado IN ('confirmada','descartada') RETURNING id`, [c.id]);
      return r.length ? { ok: true } : { ok: false, error: 'No se puede reabrir.', status: 409 };
    }
    case 'recibida.borrar':
      return transaccion(async () => {
        // Una factura confirmada se conserva (obligación de conservar justificantes): primero se reabre o se descarta.
        const f = await q1<{ documento_id: number | null }>(`DELETE FROM facturas_recibidas WHERE id = $1 AND estado <> 'confirmada' RETURNING documento_id`, [c.id]);
        if (!f) return { ok: false, error: 'Factura no encontrada o confirmada: una confirmada se reabre o se descarta antes de borrarla.', status: 409 };
        if (f.documento_id) await q(`DELETE FROM documentos d WHERE d.id = $1 AND d.categoria = 'factura_recibida'
          AND NOT EXISTS (SELECT 1 FROM facturas_recibidas r WHERE r.documento_id = d.id) AND NOT EXISTS (SELECT 1 FROM obligaciones o WHERE o.justificante_id = d.id)`, [f.documento_id]);
        return { ok: true, aviso: 'Borrada, con su archivo.' };
      });
    case 'recibida.releer': {
      const f = await q1<{ documento_id: number | null; mime: string | null }>(`SELECT r.documento_id, d.mime FROM facturas_recibidas r LEFT JOIN documentos d ON d.id = r.documento_id WHERE r.id = $1 AND r.estado IN ('revisar','leyendo')`, [c.id]);
      if (!f?.documento_id) return { ok: false, error: 'Solo se vuelve a leer una factura con archivo y pendiente de revisar.', status: 409 };
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(f.mime ?? '')) return { ok: false, error: 'Este formato no lo lee el agente: rellena los datos a mano.', status: 409 };
      const r = await pedirLectura(c.id, f.documento_id);
      return { ok: true, aviso: r.aviso };
    }
    case 'documento.borrar': {
      // El archivo de una factura recibida se borra con la factura (y solo si no está confirmada).
      const r = await q(`DELETE FROM documentos WHERE id = $1 AND categoria <> 'factura_recibida' RETURNING id`, [c.id]);
      return r.length ? { ok: true, aviso: 'Documento borrado del archivo.' } : { ok: false, error: 'Documento no encontrado (el archivo de una factura se borra desde la factura).', status: 404 };
    }
    case 'obligacion.presentada': {
      const vacio = c.importe == null || c.importe === '';
      const imp = vacio ? null : aNumero(c.importe);
      if (!vacio && imp == null) return { ok: false, error: 'Importe no válido.', status: 400 };
      if (c.justificante_id && !(await q1('SELECT 1 FROM documentos WHERE id = $1', [c.justificante_id]))) return { ok: false, error: 'El justificante no está en el archivo.', status: 400 };
      const r = await q(`UPDATE obligaciones SET estado = 'presentada', importe = $3, justificante_id = $4, notas = $5, actualizada = now()
        WHERE modelo = $1 AND periodo = $2 AND estado = 'pendiente' RETURNING modelo`, [c.modelo, c.periodo, imp, c.justificante_id ?? null, c.notas ?? null]);
      return r.length ? { ok: true, aviso: 'Marcada como presentada.' } : { ok: false, error: 'Solo se marca como presentada una obligación pendiente (si no aplica o ya estaba, reábrela primero).', status: 409 };
    }
    case 'obligacion.no_aplica': {
      const r = await q(`UPDATE obligaciones SET estado = 'no_aplica', notas = $3, actualizada = now() WHERE modelo = $1 AND periodo = $2 AND estado = 'pendiente' RETURNING modelo`, [c.modelo, c.periodo, c.notas ?? null]);
      return r.length ? { ok: true, aviso: 'Marcada como «no aplica».' } : { ok: false, error: 'Solo se marca una obligación pendiente.', status: 409 };
    }
    case 'obligacion.reabrir': {
      const r = await q(`UPDATE obligaciones SET estado = 'pendiente', importe = NULL, justificante_id = NULL, notas = NULL, actualizada = now() WHERE modelo = $1 AND periodo = $2 AND estado <> 'pendiente' RETURNING modelo`, [c.modelo, c.periodo]);
      return r.length ? { ok: true } : { ok: false, error: 'Ya está pendiente.', status: 409 };
    }
    case 'empresa.guardar': {
      const limpio: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(c.datos)) {
        if (!(CAMPOS_EMPRESA as readonly string[]).includes(k)) continue;
        limpio[k] = typeof v === 'string' ? v.trim() || null : v;
      }
      if (typeof limpio.nif === 'string' && !nifValido(limpio.nif)) return { ok: false, error: 'El NIF de la sociedad no es válido.', status: 400 };
      for (const k of ['constitucion', 'inicio_actividad', 'alta_iva', 'alta_is']) if (limpio[k] != null && !esFecha(limpio[k])) return { ok: false, error: `La fecha «${k}» no es válida (AAAA-MM-DD).`, status: 400 };
      await q(`UPDATE empresa SET datos = datos || $1::text::jsonb, actualizado = now() WHERE id = 1`, [JSON.stringify(limpio)]);
      await sincronizarCalendario(await datosEmpresa());
      return { ok: true, aviso: 'Datos de la empresa guardados; calendario fiscal recalculado.' };
    }
  }
}

export async function POST(req: Request) {
  const owner = await sesionOwner();
  if (!owner) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Petición no válida.' }, 400);
  const r = await ejecutar(p.data);
  const objeto = 'id' in p.data && typeof p.data.id === 'number' ? `${p.data.accion.split('.')[0]}:${p.data.id}`
    : 'modelo' in p.data ? `obligacion:${p.data.modelo}/${p.data.periodo}` : p.data.accion === 'recibida.guardar' ? `recibida:${r.id ?? p.data.recibida.id ?? 'nueva'}` : 'empresa';
  await auditar(`owner:${owner.email}`, p.data.accion, objeto, { ok: r.ok, error: r.error }, 'hacienda');
  return json({ ok: r.ok, error: r.error, aviso: r.aviso, id: r.id }, r.ok ? 200 : (r.status ?? 400));
}
