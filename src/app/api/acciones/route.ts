import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { sesionOwner } from '@/lib/auth';
import { q, q1, auditar, num } from '@/lib/db';
import { llamarN8n, n8nListo } from '@/lib/n8n';
import { ETAPAS } from '@/lib/crm';
import { puedeEmitir, codigoFactura, codigoPresupuesto, huella, fechaHoraHuso } from '@/lib/facturas';
import { pruebaPrevia } from '@/lib/estudio';
import { generarVideo, higgsfieldListo } from '@/lib/higgsfield';
import { json } from '@/lib/http';

// La puerta humana: toda acción con consecuencias de la consola pasa por aquí y queda auditada.
export const maxDuration = 300;

const Cuerpo = z.object({ accion: z.string().min(3).max(40), id: z.coerce.number().int().positive(), etapa: z.string().optional() });
const token = () => randomBytes(18).toString('base64url');
const hoyMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
const origen = () => (process.env.APP_ORIGEN ?? process.env.NEXTAUTH_URL ?? '').replace(/\/+$/, '');

type Resultado = { ok: boolean; error?: string; aviso?: string; status?: number };
const cambio = (filas: unknown[], error: string): Resultado => (filas.length ? { ok: true } : { ok: false, error, status: 409 });

async function ejecutar(accion: string, id: number, extra: { etapa?: string }, actor: string): Promise<Resultado> {
  switch (accion) {
    // ---------- CRM ----------
    case 'contacto.etapa': {
      if (!extra.etapa || !(ETAPAS as readonly string[]).includes(extra.etapa)) return { ok: false, error: 'Etapa no válida.', status: 400 };
      const r = await q('UPDATE contactos SET etapa = $2, actualizado = now() WHERE id = $1 RETURNING id', [id, extra.etapa]);
      return r.length ? { ok: true } : { ok: false, error: 'Contacto no encontrado.', status: 404 };
    }
    // ---------- ARES ----------
    case 'conversacion.humano':
    case 'conversacion.ia': {
      const estado = accion === 'conversacion.humano' ? 'humano' : 'ia';
      if (!(await q('UPDATE conversaciones SET estado = $2 WHERE id = $1 RETURNING id', [id, estado])).length) return { ok: false, error: 'Conversación no encontrada.', status: 404 };
      if (n8nListo()) await llamarN8n('ares-orquestador', { accion: 'modo', conversacion_id: id, estado }, 10_000);
      return { ok: true, aviso: estado === 'humano' ? 'ARES deja de responder en esta conversación hasta que la devuelvas.' : undefined };
    }
    // ---------- HERMES ----------
    case 'correo.aprobar': {
      // La transición es la cerradura: dos clics a la vez solo aprueban (y envían) una vez.
      if (!(await q(`UPDATE correos SET estado = 'aprobado' WHERE id = $1 AND estado = 'borrador_listo' RETURNING id`, [id])).length)
        return { ok: false, error: 'Este correo no tiene un borrador pendiente.', status: 409 };
      if (!n8nListo()) return { ok: true, aviso: 'Aprobado. HERMES lo enviará en cuanto n8n esté conectado.' };
      const r = await llamarN8n('ares-hermes', { accion: 'enviar', correo_id: id, aprobado_por: actor });
      return r.ok ? { ok: true, aviso: 'Enviado por HERMES.' } : { ok: true, aviso: `Aprobado, pero HERMES no respondió (${r.error}). Queda en cola.` };
    }
    case 'correo.redactar': {
      if (!n8nListo()) return { ok: false, error: 'Redactar necesita n8n (HERMES con Sonnet 5.5).', status: 503 };
      const r = await llamarN8n('ares-hermes', { accion: 'redactar', correo_id: id });
      return r.ok ? { ok: true, aviso: 'HERMES está redactando el borrador.' } : { ok: false, error: r.error, status: 502 };
    }
    case 'correo.archivar':
      return cambio(await q(`UPDATE correos SET estado = 'archivado' WHERE id = $1 AND estado IN ('nuevo','borrador_listo','descartado') RETURNING id`, [id]), 'Solo se archiva un correo sin aprobar ni enviar.');
    // ---------- Presupuestos ----------
    case 'presupuesto.aprobar': {
      const p = await q1<{ estado: string; numero: string | null; token_publico: string | null }>('SELECT estado, numero, token_publico FROM presupuestos WHERE id = $1', [id]);
      if (p?.estado !== 'pendiente_aprobacion') return { ok: false, error: 'Solo se aprueban presupuestos pendientes.', status: 409 };
      const anio = Number(hoyMadrid().slice(0, 4));
      const numero = p.numero ?? codigoPresupuesto(anio, num((await q1<{ n: number }>(`SELECT count(*)::int + 1 AS n FROM presupuestos WHERE numero LIKE $1`, [`P-${anio}-%`]))?.n));
      const tk = p.token_publico ?? token();
      if (!(await q(`UPDATE presupuestos SET estado = 'aprobado', aprobado = now(), numero = $2, token_publico = $3 WHERE id = $1 AND estado = 'pendiente_aprobacion' RETURNING id`, [id, numero, tk])).length)
        return { ok: false, error: 'Otra acción aprobó este presupuesto a la vez.', status: 409 };
      const url = `${origen()}/p/${tk}`;
      if (!n8nListo()) return { ok: true, aviso: `Aprobado. Sin n8n, compártelo tú: ${url}` };
      const r = await llamarN8n('ares-hermes', { accion: 'enviar_presupuesto', presupuesto_id: id, url });
      if (r.ok) { await q(`UPDATE presupuestos SET estado = 'enviado', enviado = now() WHERE id = $1`, [id]); return { ok: true, aviso: 'Aprobado y enviado por HERMES.' }; }
      return { ok: true, aviso: `Aprobado; HERMES no respondió. Enlace para el cliente: ${url}` };
    }
    case 'presupuesto.descartar':
      return cambio(await q(`UPDATE presupuestos SET estado = 'rechazado', respondido = now() WHERE id = $1 AND estado = 'pendiente_aprobacion' RETURNING id`, [id]), 'Solo se descarta un presupuesto pendiente.');
    // ---------- Facturas ----------
    case 'factura.emitir': {
      const f = await q1<{ estado: string; receptor: { nif?: string }; total: string; iva: string; tipo: string }>('SELECT estado, receptor, total, iva, tipo FROM facturas WHERE id = $1', [id]);
      if (f?.estado !== 'proforma') return { ok: false, error: 'Solo se emite una proforma.', status: 409 };
      const lineas = num((await q1<{ n: number }>('SELECT count(*)::int AS n FROM factura_lineas WHERE factura_id = $1', [id]))?.n);
      const bloqueo = puedeEmitir({ receptorNif: f.receptor?.nif, lineas, total: num(f.total) });
      if (!bloqueo.puede) return { ok: false, error: bloqueo.motivos.join(' '), status: 409 };
      const fecha = hoyMadrid();
      const serie = `${process.env.ARES_SERIE_FACTURAS ?? 'A'}-${fecha.slice(0, 4)}`;
      const previa = await q1<{ huella: string }>(`SELECT huella FROM facturas WHERE huella IS NOT NULL ORDER BY registro_ts DESC, id DESC LIMIT 1`);
      const numero = num((await q1<{ n: number }>('SELECT coalesce(max(numero), 0)::int + 1 AS n FROM facturas WHERE serie = $1', [serie]))?.n);
      const codigo = codigoFactura(serie.split('-')[0], Number(fecha.slice(0, 4)), numero);
      const ts = fechaHoraHuso(new Date());
      const h = huella({ nifEmisor: process.env.ARES_NIF!, numSerie: codigo, fechaExpedicion: fecha, tipo: f.tipo, cuotaTotal: num(f.iva), importeTotal: num(f.total), huellaAnterior: previa?.huella ?? '', fechaHoraHusoGenRegistro: ts });
      const r = await q(`UPDATE facturas SET serie = $2, numero = $3, codigo = $4, fecha_expedicion = $5::date, vencimiento = $5::date + 15, huella = $6, huella_anterior = $7,
        registro_ts = $8::timestamptz, estado = 'emitida', emitida = now(), token_publico = coalesce(token_publico, $9) WHERE id = $1 AND estado = 'proforma' RETURNING id`,
        [id, serie, numero, codigo, fecha, h, previa?.huella ?? null, ts, token()]);
      if (!r.length) return { ok: false, error: 'Otra acción emitió esta factura a la vez.', status: 409 };
      // Si ya se cobró con Stripe, la factura nace cobrada.
      // También si se pagó por el enlace de su presupuesto (es el mismo trabajo y el mismo importe).
      const pagada = await q1<{ pagado: string }>(`SELECT coalesce(
          (SELECT pagado FROM pagos WHERE factura_id = $1 AND estado = 'pagado' ORDER BY pagado DESC LIMIT 1),
          (SELECT p.pagado FROM facturas f JOIN presupuestos p ON p.id = f.presupuesto_id WHERE f.id = $1)) AS pagado`, [id]).then((x) => (x?.pagado ? x : null));
      if (pagada) await q(`UPDATE facturas SET estado = 'cobrada', cobrada = $2 WHERE id = $1 AND estado = 'emitida'`, [id, pagada.pagado]);
      if (n8nListo()) await llamarN8n('ares-facturas', { accion: 'emitida', factura_id: id }, 10_000);
      return { ok: true, aviso: `Emitida ${codigo}${pagada ? ' y marcada como cobrada (pagada con Stripe)' : ''}.` };
    }
    // ---------- Tareas que un cobro deja al owner (emitir, activar, reembolsar en Stripe) ----------
    case 'tarea.hecha':
      return cambio(await q(`UPDATE tareas_agente SET estado = 'hecha', terminada = now(), salida = jsonb_build_object('cerrada_por', $2::text) WHERE id = $1 AND estado = 'espera_aprobacion' AND entrada @> '{"cobro": true}' RETURNING id`, [id, actor]), 'Esa tarea ya estaba cerrada.');
    case 'factura.cobrada':
      return cambio(await q(`UPDATE facturas SET estado = 'cobrada', cobrada = now() WHERE id = $1 AND estado IN ('emitida','enviada') RETURNING id`, [id]), 'Solo se cobra una factura emitida.');
    // ---------- Estudio Viral ----------
    case 'oportunidad.guion': {
      if (!n8nListo()) return { ok: false, error: 'Escribir el guion necesita n8n (05_ESTUDIO_VIRAL con Opus 5.5).', status: 503 };
      if (!(await q(`UPDATE oportunidades SET estado = 'producir' WHERE id = $1 AND estado = 'propuesta' RETURNING id`, [id])).length)
        return { ok: false, error: 'Esta oportunidad ya tiene guion o está descartada.', status: 409 };
      const r = await llamarN8n('ares-estudio-viral', { accion: 'guion', oportunidad_id: id }, 55_000);
      if (!r.ok) { await q(`UPDATE oportunidades SET estado = 'propuesta' WHERE id = $1 AND estado = 'producir'`, [id]); return { ok: false, error: r.error, status: 502 }; }
      return { ok: true, aviso: 'Guion en preparación: aparecerá como pieza pendiente de producción.' };
    }
    case 'oportunidad.descartar':
      return cambio(await q(`UPDATE oportunidades SET estado = 'descartada' WHERE id = $1 AND estado = 'propuesta' RETURNING id`, [id]), 'Solo se descarta una oportunidad propuesta.');
    case 'pieza.producir': {
      const p = await q1<{ estado: string; prompt_video: string; parametros: { duration?: number; resolution?: '480p' | '720p'; aspect_ratio?: '9:16'; generate_audio?: boolean }; gancho: string; descripcion: string; cta: string; hashtags: string[]; plataformas: string[]; etiqueta_ia: boolean; segmento_codigo: string | null }>('SELECT * FROM piezas WHERE id = $1', [id]);
      if (p?.estado !== 'pendiente_produccion') return { ok: false, error: 'La pieza no está lista para producir.', status: 409 };
      const prueba = pruebaPrevia({ ...p, local: ['rest-palma', 'inmo-baleares'].includes(p.segmento_codigo ?? '') });
      if (!prueba.aprobada) return { ok: false, error: `No pasa la prueba previa: ${prueba.criterios.filter((c) => !c.ok).map((c) => c.nota).join(' ')}`, status: 422 };
      const motor = process.env.ESTUDIO_MOTOR === 'sdk' ? 'sdk' : 'n8n';
      if (motor === 'n8n' && !n8nListo()) return { ok: false, error: 'Producir necesita n8n (05_ESTUDIO_VIRAL) o ESTUDIO_MOTOR=sdk con HF_CREDENTIALS.', status: 503 };
      if (motor === 'sdk' && !higgsfieldListo()) return { ok: false, error: 'Falta HF_CREDENTIALS en el servidor.', status: 503 };
      // Reclamar la pieza antes de gastar créditos: un segundo clic encuentra 'en_produccion' y no genera otro vídeo.
      if (!(await q(`UPDATE piezas SET estado = 'en_produccion', motivo_fallo = NULL, hf_request_id = NULL WHERE id = $1 AND estado = 'pendiente_produccion' RETURNING id`, [id])).length)
        return { ok: false, error: 'Esta pieza ya se está produciendo.', status: 409 };
      if (motor === 'n8n') {
        const r = await llamarN8n('ares-estudio-viral', { accion: 'producir', pieza_id: id, aprobado_por: actor });
        if (!r.ok) { await q(`UPDATE piezas SET estado = 'pendiente_produccion', hf_request_id = NULL WHERE id = $1 AND estado = 'en_produccion'`, [id]); return { ok: false, error: r.error, status: 502 }; }
        return { ok: true, aviso: 'Enviada a Seedance 2.5. El vídeo aparecerá aquí para que lo apruebes.' };
      }
      const v = await generarVideo({ prompt: p.prompt_video, ...p.parametros });
      if (v.ok) {
        await q(`UPDATE piezas SET estado = 'pendiente_aprobacion', media_url = $2, hf_request_id = $3 WHERE id = $1`, [id, v.url, v.requestId]);
        return { ok: true, aviso: 'Vídeo generado. Revísalo y apruébalo.' };
      }
      await q(`UPDATE piezas SET estado = 'fallida', motivo_fallo = $2, hf_request_id = $3 WHERE id = $1`, [id, v.motivo, v.requestId ?? null]);
      return { ok: false, error: v.motivo, status: 502 };
    }
    case 'pieza.aprobar':
      return cambio(await q(`UPDATE piezas SET estado = 'aprobada' WHERE id = $1 AND estado = 'pendiente_aprobacion' RETURNING id`, [id]), 'Solo se aprueba un vídeo pendiente de aprobación.');
    case 'pieza.rechazar':
      return cambio(await q(`UPDATE piezas SET estado = 'rechazada' WHERE id = $1 AND estado IN ('guion','pendiente_produccion','pendiente_aprobacion') RETURNING id`, [id]), 'Esta pieza ya no se puede rechazar.');
    case 'pieza.publicar': {
      const p = await q1<{ plataformas: string[] }>(`UPDATE piezas SET estado = 'programada' WHERE id = $1 AND estado = 'aprobada' RETURNING plataformas`, [id]);
      if (!p) return { ok: false, error: 'Solo se publica una pieza aprobada.', status: 409 };
      const conectadas = (await q<{ canal: string }>(`SELECT canal FROM conexiones WHERE estado = 'conectado' AND canal = ANY($1::text[])`, [p.plataformas])).map((x) => x.canal);
      for (const plat of p.plataformas) {
        await q(`INSERT INTO publicaciones (pieza_id, plataforma, estado) VALUES ($1, $2, $3)`, [id, plat, conectadas.includes(plat) ? 'programada' : 'simulada']);
      }
      if (conectadas.length && n8nListo()) await llamarN8n('ares-estudio-viral', { accion: 'publicar', pieza_id: id, plataformas: conectadas });
      return { ok: true, aviso: conectadas.length ? `Programada en: ${conectadas.join(', ')}.` : 'Publicación simulada: conecta Instagram o TikTok para publicar de verdad.' };
    }
    default:
      return { ok: false, error: 'Acción desconocida.', status: 400 };
  }
}

export async function POST(req: Request) {
  const owner = await sesionOwner();
  if (!owner) return json({ ok: false, error: 'Inicia sesión.' }, 401);
  const p = Cuerpo.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return json({ ok: false, error: 'Petición no válida.' }, 400);
  const actor = `owner:${owner.email}`;
  try {
    const r = await ejecutar(p.data.accion, p.data.id, { etapa: p.data.etapa }, actor);
    await auditar(actor, p.data.accion, `id:${p.data.id}`, { ok: r.ok, error: r.error ?? null, etapa: p.data.etapa ?? null });
    return json({ ok: r.ok, error: r.error, aviso: r.aviso }, r.ok ? 200 : r.status ?? 400);
  } catch (e) {
    await auditar(actor, p.data.accion, `id:${p.data.id}`, { ok: false, error: e instanceof Error ? e.message : 'error' });
    return json({ ok: false, error: 'Error interno al ejecutar la acción.' }, 500);
  }
}
