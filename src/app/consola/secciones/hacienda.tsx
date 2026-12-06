import { q, num } from '@/lib/db';
import { diasHasta, estimacionIS, fmtEuros, hoyMadrid, lecturaResultado, pendientesHacienda, rangoTrimestre, resumenIva, trimestreDe, FUENTES, type LineaIva } from '@/lib/hacienda';
import { datosEmpresa, sincronizarCalendario } from '@/lib/hacienda-db';
import { euros } from '@/lib/importes';
import BotonHacienda from '@/components/BotonHacienda';
import FormEmpresa from '@/components/FormEmpresa';
import FormObligacion from '@/components/FormObligacion';
import FormRecibida from '@/components/FormRecibida';
import SubirDocumento from '@/components/SubirDocumento';
import InfoPunto from '@/components/InfoPunto';

type Obl = { modelo: string; periodo: string; nombre: string; organismo: string; vence: string; condicion: string | null; fuente: string | null; estado: string; importe: string | null; justificante_id: number | null; notas: string | null };
type Rec = { id: number; documento_id: number | null; proveedor: string | null; proveedor_nif: string | null; numero: string | null; fecha: string | null; concepto: string | null; categoria: string | null;
  base: string; iva_pct: string | null; iva: string; retencion: string; total: string; deducible: boolean; estado: string; origen: string; avisos: string[]; archivo: string | null; mime: string | null };
type Doc = { id: number; categoria: string; tipo: string | null; nombre: string; mime: string; bytes: number; subido: string; estado: string };

const TIPOS_DOC = [
  { valor: 'escritura', texto: 'Escritura de constitución' }, { valor: 'modelo_036', texto: 'Modelo 036 (alta censal)' },
  { valor: 'titularidad_real', texto: 'Acta de titularidad real' }, { valor: 'reta', texto: 'Alta en RETA (Seguridad Social)' },
  { valor: 'domiciliacion', texto: 'Domiciliación bancaria' }, { valor: 'contrato', texto: 'Contrato' }, { valor: 'otro', texto: 'Otro' },
];
const NOMBRE_TIPO = Object.fromEntries(TIPOS_DOC.map((t) => [t.valor, t.texto]).concat([['justificante', 'Justificante de presentación'], ['factura', 'Factura']]));
const fecha = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '—');
const kb = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1000))} kB`);
const otroTrimestre = (p: string, d: number) => { let [a, t] = p.split('-T').map(Number); t += d; if (t < 1) { t = 4; a--; } if (t > 4) { t = 1; a++; } return `${a}-T${t}`; };

export default async function SeccionHacienda({ buscar }: { buscar?: Record<string, string | string[] | undefined> }) {
  const empresa = await datosEmpresa();
  await sincronizarCalendario(empresa);
  const hoy = hoyMadrid();
  const pedido = typeof buscar?.t === 'string' && /^\d{4}-T[1-4]$/.test(buscar.t) ? buscar.t : null;
  const periodo = pedido ?? trimestreDe(hoy);
  const { desde, hasta } = rangoTrimestre(periodo);
  const anio = Number(hoy.slice(0, 4));

  const [obligaciones, recibidas, docs, emitidasT, recibidasT, [sumas], terceros] = await Promise.all([
    q<Obl>(`SELECT modelo, periodo, nombre, organismo, vence::text, condicion, fuente, estado, importe::text, justificante_id, notas FROM obligaciones ORDER BY vence, modelo`),
    q<Rec>(`SELECT r.id, r.documento_id, r.proveedor, r.proveedor_nif, r.numero, r.fecha::text, r.concepto, r.categoria, r.base::text, r.iva_pct::text, r.iva::text, r.retencion::text, r.total::text,
        r.deducible, r.estado, r.origen, r.avisos, d.nombre AS archivo, d.mime
      FROM facturas_recibidas r LEFT JOIN documentos d ON d.id = r.documento_id
      WHERE r.estado <> 'descartada' OR r.creada > now() - interval '30 days'
      ORDER BY (r.estado IN ('revisar','leyendo')) DESC, r.fecha DESC NULLS FIRST, r.id DESC LIMIT 80`),
    q<Doc>(`SELECT id, categoria, tipo, nombre, mime, bytes, subido::text, estado FROM documentos WHERE categoria IN ('empresa','justificante','otro') ORDER BY subido DESC LIMIT 60`),
    q<LineaIva>(`SELECT fecha_expedicion::text AS fecha, base::text, iva_pct::text, iva::text FROM facturas WHERE estado IN ('emitida','enviada','cobrada') AND fecha_expedicion BETWEEN $1::date AND $2::date`, [desde, hasta]),
    q<LineaIva>(`SELECT fecha::text, base::text, iva_pct::text, iva::text, deducible FROM facturas_recibidas WHERE estado = 'confirmada' AND fecha BETWEEN $1::date AND $2::date`, [desde, hasta]),
    q<{ ingresos: string; gastos: string }>(`SELECT
        (SELECT coalesce(sum(base), 0) FROM facturas WHERE estado IN ('emitida','enviada','cobrada') AND extract(year FROM fecha_expedicion) = $1)::text AS ingresos,
        (SELECT coalesce(sum(base), 0) FROM facturas_recibidas WHERE estado = 'confirmada' AND deducible AND extract(year FROM fecha) = $1)::text AS gastos`, [anio]),
    q<{ anio: number; n: number }>(`SELECT anio, count(*)::int AS n FROM (
        SELECT extract(year FROM fecha_expedicion)::int AS anio, receptor->>'nif' AS nif, sum(total) AS s FROM facturas WHERE estado IN ('emitida','enviada','cobrada') AND nullif(receptor->>'nif', '') IS NOT NULL GROUP BY 1, 2
        UNION ALL SELECT extract(year FROM fecha)::int, proveedor_nif, sum(total) FROM facturas_recibidas WHERE estado = 'confirmada' AND proveedor_nif IS NOT NULL GROUP BY 1, 2) t
      WHERE s > 3005.06 GROUP BY anio`),
  ]);

  const iva = resumenIva(periodo, emitidasT, recibidasT);
  const is = estimacionIS(Math.round(num(sumas.ingresos) * 100), Math.round(num(sumas.gastos) * 100), empresa.nueva_creacion === true);
  const porRevisar = recibidas.filter((r) => r.estado === 'revisar' || r.estado === 'leyendo');
  const pendientes = pendientesHacienda({
    hoy, obligaciones, recibidasRevisar: porRevisar.length, recibidasConAvisos: porRevisar.filter((r) => r.avisos?.length).length,
    empresa: empresa as Record<string, unknown>, tiposDocumento: docs.map((d) => d.tipo ?? ''),
  });
  const proxima = obligaciones.find((o) => o.estado === 'pendiente' && o.vence >= hoy);
  const superan = new Map(terceros.map((t) => [String(t.anio), t.n]));
  // La misma factura subida dos veces (p. ej. en PDF y en foto): mismo NIF y número.
  const claves = new Map<string, number>();
  for (const r of recibidas) if (r.estado !== 'descartada' && r.proveedor_nif && r.numero) { const k = `${r.proveedor_nif}|${r.numero}`; claves.set(k, (claves.get(k) ?? 0) + 1); }
  const duplicada = (r: Rec) => r.estado !== 'descartada' && !!r.proveedor_nif && !!r.numero && (claves.get(`${r.proveedor_nif}|${r.numero}`) ?? 0) > 1;

  return (
    <>
      <section className="rejilla r4">
        <div className="vidrio kpi"><small>IVA {periodo.replace('-T', ' · T')} (borrador)</small><strong>{fmtEuros(iva.resultado)}</strong><span>{lecturaResultado(iva)}</span></div>
        <div className="vidrio kpi"><small>Próximo vencimiento</small><strong style={{ fontSize: 22 }}>{proxima ? `${proxima.modelo} · ${fecha(proxima.vence)}` : '—'}</strong><span>{proxima ? `${proxima.nombre} · en ${diasHasta(proxima.vence, hoy)} días` : 'Completa los datos de la empresa'}</span></div>
        <div className="vidrio kpi"><small>Facturas por revisar</small><strong style={{ color: porRevisar.length ? 'var(--ambar)' : undefined }}>{porRevisar.length}</strong><span>solo cuentan las confirmadas</span></div>
        <div className="vidrio kpi"><small>Sociedades {anio} (estimado)</small><strong>{fmtEuros(is.cuota)}</strong><span>base {fmtEuros(is.base)} · tipo {is.tipo} %</span></div>
      </section>

      <section className="vidrio panel">
        <header><h2>Lo que necesita el agente de Hacienda</h2><span className="rotulo">{pendientes.length ? `${pendientes.length} pendiente${pendientes.length === 1 ? '' : 's'}` : 'al día'}</span></header>
        {pendientes.length === 0 ? <p className="vacio">Todo al día: no hay vencimientos en los próximos 15 días ni facturas por revisar.</p> : (
          <ul className="lista-pendientes">
            {pendientes.map((p, i) => <li key={i}><span className={`chip ${p.nivel === 'alta' ? 'mal' : p.nivel === 'media' ? 'pend' : ''}`}>{p.nivel}</span><span>{p.texto}</span>{p.ancla && <a className="btn btn-linea btn-mini" href={`#${p.ancla}`}>Ir</a>}</li>)}
          </ul>
        )}
      </section>

      <section className="rejilla r2-auto">
        <div className="vidrio panel">
          <header><h2>Subir facturas recibidas</h2><span className="rotulo">PDF · foto · XML</span></header>
          <SubirDocumento categoria="factura_recibida" camara texto="Arrastra aquí facturas de proveedores (PDF, JPG, PNG, HEIC) o facturas electrónicas XML (Facturae, UBL)." />
          <p className="tenue" style={{ fontSize: 13 }}>El agente de Facturas (Sonnet 5.5) lee el PDF o la foto; el XML lo lee el código. El código comprueba NIF, tipo, IVA y total, y la factura queda «por revisar» hasta que la confirmes.</p>
        </div>
        <div className="vidrio panel">
          <header>
            <h2>Borrador del IVA · {periodo.replace('-T', ' · T')}</h2>
            <span className="acciones">
              <a className="btn btn-linea btn-mini" href={`?t=${otroTrimestre(periodo, -1)}#iva`} aria-label="Trimestre anterior">←</a>
              <a className="btn btn-linea btn-mini" href={`?t=${otroTrimestre(periodo, 1)}#iva`} aria-label="Trimestre siguiente">→</a>
            </span>
          </header>
          <table className="tabla" id="iva">
            <thead><tr><th>Concepto</th><th className="num">Base</th><th className="num">Cuota</th></tr></thead>
            <tbody>
              {iva.devengado.length === 0 && <tr><td>IVA devengado (facturas emitidas)</td><td className="num">{fmtEuros(0)}</td><td className="num">{fmtEuros(0)}</td></tr>}
              {iva.devengado.map((d) => <tr key={d.tipo}><td>IVA devengado al {d.tipo} %</td><td className="num">{fmtEuros(d.base)}</td><td className="num">{fmtEuros(d.cuota)}</td></tr>)}
              <tr><td>IVA deducible (facturas recibidas confirmadas)</td><td className="num">{fmtEuros(iva.baseDeducible)}</td><td className="num">{fmtEuros(iva.cuotaDeducible)}</td></tr>
              <tr><td><b>Resultado</b></td><td /><td className="num"><b>{fmtEuros(iva.resultado)}</b></td></tr>
            </tbody>
          </table>
          <p className="tenue" style={{ fontSize: 13 }}>{iva.nEmitidas} emitida{iva.nEmitidas === 1 ? '' : 's'} y {iva.nRecibidas} recibida{iva.nRecibidas === 1 ? '' : 's'} del {fecha(iva.desde)} al {fecha(iva.hasta)}. {lecturaResultado(iva)} Calculado por código: el modelo 303 lo presentas tú (o tu gestoría) en la sede de la AEAT.</p>
        </div>
      </section>

      <section className="vidrio panel" id="calendario">
        <header><h2>Calendario fiscal</h2><span className="acciones"><span className="rotulo">según el 036</span><InfoPunto texto={`${FUENTES.HABIL} El calendario sale de las fechas de alta de «Datos de la empresa»; lo que marcas como presentado o no aplicable se conserva.`} /></span></header>
        {obligaciones.length === 0 ? <p className="vacio">Sin calendario: rellena en «Datos de la empresa» las fechas de alta en IVA y en Sociedades (modelo 036).</p> : (
          <div className="fichas-si-no-cabe estrecha">
          <table className="tabla tabla--apilable">
            <thead><tr><th>Vence</th><th>Modelo</th><th>Obligación</th><th>Dónde</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>{obligaciones.map((o) => {
              const dias = diasHasta(o.vence, hoy);
              const nota347 = o.modelo === '347' && o.estado === 'pendiente' ? (superan.get(o.periodo) ? `Con lo registrado, ${superan.get(o.periodo)} cliente(s) o proveedor(es) superan 3.005,06 €: aplica.` : 'Con lo registrado, nadie supera 3.005,06 €: probablemente no aplica.') : null;
              return (
                <tr key={`${o.modelo}-${o.periodo}`}>
                  <td data-campo="Vence" className="mono">{fecha(o.vence)}{o.estado === 'pendiente' && <div className="tenue" style={{ fontSize: 11.5, color: dias < 0 ? 'var(--rojo)' : dias <= 15 ? 'var(--ambar)' : undefined }}>{dias < 0 ? `vencida hace ${-dias} d` : dias === 0 ? 'hoy' : `en ${dias} d`}</div>}</td>
                  <td data-campo="Modelo" className="mono">{o.modelo}</td>
                  <td data-campo="Detalle">{o.nombre}{o.condicion && <div className="tenue" style={{ fontSize: 12.5 }}>{o.condicion}</div>}{nota347 && <div className="tenue" style={{ fontSize: 12.5 }}>{nota347}</div>}{o.fuente && <div className="tenue" style={{ fontSize: 11.5 }}>{o.fuente}</div>}</td>
                  <td data-campo="Dónde">{o.organismo}</td>
                  <td data-campo="Estado"><span className={`chip ${o.estado === 'presentada' ? 'ok' : o.estado === 'no_aplica' ? '' : dias < 0 ? 'mal' : 'pend'}`}>{o.estado.replace('_', ' ')}</span>
                    {o.estado === 'presentada' && <div className="tenue" style={{ fontSize: 12 }}>{o.importe != null ? euros(o.importe) : ''}{o.justificante_id ? <> · <a href={`/api/documentos/${o.justificante_id}`} target="_blank">justificante</a></> : ''}</div>}
                    {o.notas && <div className="tenue partible" style={{ fontSize: 12 }}>{o.notas}</div>}</td>
                  <td data-campo="Acción">
                    <div className="acciones">
                      {o.estado === 'pendiente' ? <>
                        <FormObligacion modelo={o.modelo} periodo={o.periodo} nombre={o.nombre} />
                        <BotonHacienda accion="obligacion.no_aplica" datos={{ modelo: o.modelo, periodo: o.periodo }} texto="No aplica" confirmar="Solo si de verdad no te corresponde (p. ej. 347 sin operaciones de más de 3.005,06 €)." />
                      </> : <BotonHacienda accion="obligacion.reabrir" datos={{ modelo: o.modelo, periodo: o.periodo }} texto="Reabrir" />}
                    </div>
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
          </div>
        )}
      </section>

      <section className="vidrio panel" id="recibidas">
        <header>
          <h2>Facturas recibidas</h2>
          <span className="acciones">
            <a className="btn btn-linea btn-mini" href={`/api/hacienda/libro?tipo=recibidas&anio=${anio}`}>Libro de recibidas {anio} (CSV)</a>
            <a className="btn btn-linea btn-mini" href={`/api/hacienda/libro?tipo=emitidas&anio=${anio}`}>Libro de emitidas {anio} (CSV)</a>
            <FormRecibida etiqueta="Añadir a mano" />
          </span>
        </header>
        {recibidas.length === 0 ? <p className="vacio">Sin facturas recibidas. Súbelas arriba o hazles una foto.</p> : (
          <div className="fichas-si-no-cabe">
          <table className="tabla tabla--apilable">
            <thead><tr><th>Fecha</th><th>Proveedor</th><th>Número</th><th className="num">Base</th><th className="num">IVA</th><th className="num">Total</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>{recibidas.map((r) => (
              <tr key={r.id}>
                <td data-campo="Fecha" className="mono">{fecha(r.fecha)}</td>
                <td data-campo="Proveedor" className="celda-ancha">{r.proveedor ?? '—'}{duplicada(r) && <> <span className="chip mal">posible duplicado</span></>}<div className="tenue mono" style={{ fontSize: 11 }}>{r.proveedor_nif || 'sin NIF'}{r.categoria ? ` · ${r.categoria}` : ''}</div>
                  {r.avisos?.length > 0 && <ul className="avisos-fila">{r.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}</td>
                <td data-campo="Número" className="mono">{r.numero ?? '—'}</td>
                <td data-campo="Base" className="num">{euros(r.base)}</td>
                <td data-campo="IVA" className="num">{euros(r.iva)}{r.iva_pct != null && <div className="tenue" style={{ fontSize: 11 }}>{Number(r.iva_pct)} %</div>}</td>
                <td data-campo="Total" className="num">{euros(r.total)}{num(r.retencion) > 0 && <div className="tenue" style={{ fontSize: 11 }}>ret. {euros(r.retencion)}</div>}</td>
                <td data-campo="Estado"><span className={`chip ${r.estado === 'confirmada' ? 'ok' : r.estado === 'descartada' ? 'mal' : 'pend'}`}>{r.estado === 'leyendo' ? 'leyendo…' : r.estado}</span>
                  <div className="tenue" style={{ fontSize: 11 }}>{r.origen === 'ia' ? 'leída por IA' : r.origen === 'xml' ? 'XML' : 'a mano'}{r.deducible ? '' : ' · no deducible'}</div></td>
                <td data-campo="Acción">
                  <div className="acciones">
                    {r.documento_id && <a className="btn btn-linea btn-mini" href={`/api/documentos/${r.documento_id}`} target="_blank">Ver</a>}
                    {r.estado !== 'descartada' && <FormRecibida etiqueta="Editar" inicial={{ id: r.id, proveedor: r.proveedor, proveedor_nif: r.proveedor_nif, numero: r.numero, fecha: r.fecha, concepto: r.concepto, categoria: r.categoria, base: r.base, iva_pct: r.iva_pct == null ? 21 : Number(r.iva_pct), iva: r.iva, retencion: r.retencion, total: r.total, deducible: r.deducible }} />}
                    {r.estado === 'revisar' && <BotonHacienda accion="recibida.confirmar" datos={{ id: r.id }} texto="Confirmar" variante="plasma" />}
                    {r.estado === 'revisar' && r.documento_id && r.mime && !['application/xml', 'image/heic'].includes(r.mime) && <BotonHacienda accion="recibida.releer" datos={{ id: r.id }} texto="Volver a leer" />}
                    {['confirmada', 'descartada'].includes(r.estado) && <BotonHacienda accion="recibida.reabrir" datos={{ id: r.id }} texto="Reabrir" />}
                    {r.estado !== 'descartada' && <BotonHacienda accion="recibida.descartar" datos={{ id: r.id }} texto="Descartar" confirmar="Deja de contar en Hacienda; queda en el historial." />}
                    {r.estado !== 'confirmada' && <BotonHacienda accion="recibida.borrar" datos={{ id: r.id }} texto="Borrar" variante="peligro" confirmar="Se borra la factura y su archivo. No se puede deshacer." />}
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
          </div>
        )}
      </section>

      <section className="rejilla r2-auto" id="empresa">
        <div className="vidrio panel">
          <header><h2>Datos de la empresa</h2><span className="rotulo">públicos</span></header>
          <p className="tenue" style={{ fontSize: 13 }}>Lo que figura en el Registro Mercantil y en el 036. De aquí salen el calendario fiscal, el aviso legal y las facturas.</p>
          <FormEmpresa datos={empresa as Record<string, unknown>} />
        </div>
        <div className="vidrio panel" id="archivo">
          <header><h2>Archivo de la empresa</h2><span className="rotulo">privado</span></header>
          <p className="tenue" style={{ fontSize: 13 }}>Escrituras, modelos censales, Seguridad Social y justificantes. Solo los ves tú desde la consola; nada de esto se publica.</p>
          {docs.length === 0 ? <p className="vacio">Sin documentos todavía.</p> : (
            <ul className="lista-docs">
              {docs.map((d) => (
                <li key={d.id}>
                  <div><b>{NOMBRE_TIPO[d.tipo ?? ''] ?? d.tipo ?? 'Documento'}</b><div className="tenue mono" style={{ fontSize: 11.5 }}>{d.nombre} · {kb(d.bytes)} · {fecha(d.subido.slice(0, 10))}</div></div>
                  <div className="acciones">
                    <a className="btn btn-linea btn-mini" href={`/api/documentos/${d.id}`} target="_blank">Abrir</a>
                    <BotonHacienda accion="documento.borrar" datos={{ id: d.id }} texto="Borrar" variante="peligro" confirmar="Se borra del archivo. No se puede deshacer." />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <SubirDocumento categoria="empresa" tipos={TIPOS_DOC} texto="Arrastra aquí escrituras, modelos 036, actas o justificantes (PDF o foto)." />
        </div>
      </section>
    </>
  );
}
