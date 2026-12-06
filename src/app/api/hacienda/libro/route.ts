import { sesionOwner } from '@/lib/auth';
import { q, auditar } from '@/lib/db';
import { json } from '@/lib/http';

// Libros registro de IVA en CSV (Excel en español: punto y coma, coma decimal, UTF-8 con BOM).
const dec = (v: unknown) => (v == null || v === '' ? '' : Number(v).toFixed(2).replace('.', ','));
// Texto que empieza por = + - @ (o tabulador) se abriría en Excel como fórmula: se neutraliza con un apóstrofo.
const texto = (v: unknown) => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
const celda = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (filas: unknown[][]) => '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';

export async function GET(req: Request) {
  const owner = await sesionOwner();
  if (!owner) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const url = new URL(req.url);
  const tipo = url.searchParams.get('tipo') === 'emitidas' ? 'emitidas' : 'recibidas';
  const anio = Number(url.searchParams.get('anio'));
  if (!Number.isInteger(anio) || anio < 2020 || anio > 2100) return json({ ok: false, error: 'Año no válido.' }, 400);
  const desde = `${anio}-01-01`, hasta = `${anio}-12-31`;

  let filas: unknown[][];
  if (tipo === 'recibidas') {
    const r = await q<Record<string, unknown>>(`SELECT fecha::text, numero, proveedor_nif, proveedor, concepto, base, iva_pct, iva, retencion, total, deducible
      FROM facturas_recibidas WHERE estado = 'confirmada' AND fecha BETWEEN $1::date AND $2::date ORDER BY fecha, id`, [desde, hasta]);
    filas = [['Fecha', 'Número', 'NIF proveedor', 'Proveedor', 'Concepto', 'Base imponible', 'Tipo IVA %', 'Cuota IVA', 'Retención', 'Total', 'Deducible'],
      ...r.map((x) => [x.fecha, texto(x.numero), texto(x.proveedor_nif), texto(x.proveedor), texto(x.concepto), dec(x.base), dec(x.iva_pct), dec(x.iva), dec(x.retencion), dec(x.total), x.deducible ? 'Sí' : 'No'])];
  } else {
    const r = await q<Record<string, unknown>>(`SELECT fecha_expedicion::text AS fecha, codigo, receptor->>'nif' AS nif, receptor->>'nombre' AS nombre, concepto, base, iva_pct, iva, total, estado
      FROM facturas WHERE estado IN ('emitida','enviada','cobrada') AND fecha_expedicion BETWEEN $1::date AND $2::date ORDER BY serie, numero`, [desde, hasta]);
    filas = [['Fecha', 'Número', 'NIF cliente', 'Cliente', 'Concepto', 'Base imponible', 'Tipo IVA %', 'Cuota IVA', 'Total', 'Estado'],
      ...r.map((x) => [x.fecha, texto(x.codigo), texto(x.nif), texto(x.nombre), texto(x.concepto), dec(x.base), dec(x.iva_pct), dec(x.iva), dec(x.total), x.estado])];
  }
  await auditar(`owner:${owner.email}`, 'exportar_libro', `libro:${tipo}/${anio}`, { filas: filas.length - 1 }, 'hacienda');
  return new Response(csv(filas), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="libro-${tipo}-${anio}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
}
