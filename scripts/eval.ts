// Evaluaciones de A.R.E.S. — «lo que no se mide no mejora».
// Ejecuta eval/*.jsonl contra la librería (src/lib) Y contra el código real de los nodos Code de n8n
// (n8n/fuente/logica.mjs): si la consola y n8n dejan de calcular lo mismo, falla.
// Uso: npm run eval            (resultados en eval/resultados/ultimo.json)
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { clasificarLocal, detectarIdioma, respuestaLocal } from '../src/lib/orquestador';
import { puntuarLead, type DatosLead } from '../src/lib/crm';
import { totales } from '../src/lib/importes';
import { nifValido, huella, puedeEmitir, codigoFactura, type DatosHuella } from '../src/lib/facturas';
import { validarHashtags, pruebaPrevia, puntuar, demandaDesdeVolumen, momentumDesde, type PiezaParaPrueba, type Factores } from '../src/lib/estudio';
import { OPORTUNIDADES, PIEZAS, puntuacionDe } from '../src/lib/estudio-datos';
import * as N8N from '../n8n/fuente/logica.mjs';
import { CALCULOS, P as PARAMS, PRODUCTOS, REGLA_PRECIO, textoTarifa } from '../src/lib/precios';
import { esDeAres, importesCobro, lineasDeProducto, modoClave, parametrosCheckout, type FilaCatalogo, type LineaCobro } from '../src/lib/cobros';
import { validarRecibida, calendarioFiscal, habil, resumenIva, leerFacturaXml, type DatosRecibida, type DatosFiscales, type LineaIva } from '../src/lib/hacienda';

type R = { conjunto: string; caso: string; ok: boolean; detalle?: string };
const resultados: R[] = [];
const leer = <T>(f: string): T[] => readFileSync(`eval/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
const anotar = (conjunto: string, caso: string, ok: boolean, detalle?: string) => resultados.push({ conjunto, caso, ok, detalle: ok ? undefined : detalle });
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Ejecuta el texto de un nodo Code de n8n con $input, $() y $now simulados. */
function nodoCode(js: string, items: Record<string, unknown>[], nodos: Record<string, Record<string, unknown>[]> = {}) {
  const $input = { all: () => items.map((json) => ({ json })), first: () => ({ json: items[0] }) };
  const $ = (n: string) => ({ first: () => ({ json: nodos[n]?.[0] }), all: () => (nodos[n] ?? []).map((json) => ({ json })), isExecuted: n in nodos });
  const $now = { toFormat: () => '2026-W49' };
  return (new Function('$input', '$', '$now', js)($input, $, $now) as { json: Record<string, unknown> }[]).map((x) => x.json);
}

// ---------- Orquestador ----------
for (const c of leer<{ texto: string; intencion: string }>('orquestador.jsonl')) {
  const r = clasificarLocal(c.texto);
  anotar('orquestador', c.texto, r.intencion === c.intencion, `esperaba ${c.intencion}, salió ${r.intencion}`);
  const regla = nodoCode(N8N.REGLAS_FIJAS, [{ texto: c.texto }])[0].regla;
  const esperada = ['baja', 'humano'].includes(c.intencion) ? c.intencion : 'ia';
  anotar('orquestador·n8n', c.texto, regla === esperada, `n8n Reglas fijas: esperaba ${esperada}, salió ${regla}`);
}
for (const [texto, idioma, frase] of [['Hola, ¿qué hacéis?', 'es', 'inteligencia artificial'], ['Hallo, was kostet das?', 'de', 'die KI'], ['Hello, how much is it?', 'en', 'AI assistant']] as const) {
  const r = respuestaLocal(texto, true);
  anotar('orquestador', `se presenta como IA (${idioma})`, r.texto.includes(frase), r.texto);
}
anotar('orquestador', 'no se presenta dos veces', !respuestaLocal('Hola', false).texto.includes('soy ARES'));
for (const [texto, idioma] of [['unsubscribe', 'en'], ['STOP', 'es'], ['abmelden', 'de']] as const) {
  const r = respuestaLocal(texto, false);
  anotar('orquestador', `la baja «${texto}» se confirma en su idioma (${idioma})`, r.ruta.intencion === 'baja' && detectarIdioma(texto) === idioma, `${detectarIdioma(texto)} · ${r.texto}`);
}
for (const c of leer<{ texto: string; contiene: string[]; noContiene?: string[] }>('productos.jsonl')) {
  const r = respuestaLocal(c.texto, false).texto;
  const falta = c.contiene.filter((x) => !r.includes(x)), sobra = (c.noContiene ?? []).filter((x) => r.includes(x));
  anotar('productos', c.texto, !falta.length && !sobra.length, `falta ${falta.join(', ') || '—'} · sobra ${sobra.join(', ') || '—'} · «${r}»`);
}

// ---------- CRM ----------
for (const c of leer<{ datos: DatosLead; puntuacion: number; temperatura: string }>('crm.jsonl')) {
  const r = puntuarLead(c.datos);
  const nombre = JSON.stringify(c.datos);
  anotar('crm', nombre, r.puntuacion === c.puntuacion && r.temperatura === c.temperatura, `esperaba ${c.puntuacion}/${c.temperatura}, salió ${r.puntuacion}/${r.temperatura}`);
  const d = c.datos;
  const n = nodoCode(N8N.PUNTUAR_LEAD, [{ email: d.tieneEmail ? 'a@b.es' : '', telefono: d.tieneTelefono ? '600000000' : '', interes: d.interes, pide_demo: d.pideDemo, pide_presupuesto: d.pidePresupuesto, urgencia: d.urgencia, sector: d.sector, canal: d.canal, respondio: d.respondio, es_competencia: d.esCompetencia, baja: d.baja }])[0];
  anotar('crm·n8n', nombre, n.puntuacion === r.puntuacion && n.temperatura === r.temperatura, `n8n ${n.puntuacion}/${n.temperatura} ≠ lib ${r.puntuacion}/${r.temperatura}`);
}

// ---------- Presupuestos (catálogo real de las migraciones) ----------
const db = new PGlite();
for (const f of readdirSync('db/migrations').filter((x) => x.endsWith('.sql') && !x.startsWith('003')).sort()) await db.exec(readFileSync(`db/migrations/${f}`, 'utf8'));
const catalogo = (await db.query<Record<string, unknown>>('SELECT codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, unidad FROM catalogo')).rows;

// ---------- Precios calculados: una sola fuente para el portal, el catálogo y ARES ----------
const portalHtml = readFileSync('public/portal.html', 'utf8');
const textoPrecios = respuestaLocal('¿Cuánto cuesta?', false).texto;
for (const p of PRODUCTOS.filter((x) => x.modo !== 'tramite')) {
  const c = CALCULOS[p.codigo];
  const fila = catalogo.find((x) => x.codigo === p.codigo);
  const enCatalogo = c.modo === 'unico' ? Number(fila?.precio_unidad) : Number(fila?.precio_mensual);
  anotar('precios', `${p.codigo}: no baja del suelo`, c.precio >= c.suelo * (1 - PARAMS.toleranciaSuelo), `precio ${c.precio} < suelo ${c.suelo}`);
  anotar('precios', `${p.codigo}: está en la escalera`, PARAMS.escalera.includes(c.precio), `${c.precio}`);
  anotar('precios', `${p.codigo}: el cliente recupera más de lo que paga`, c.retorno > 1 && c.valor > c.precio, `retorno ${c.retorno}`);
  anotar('precios', `${p.codigo}: cubre lo que cuesta servir (proveedores + soporte)`, c.precio > c.coste, `precio ${c.precio} ≤ coste ${c.coste}`);
  anotar('precios', `${p.codigo}: alta = horas × tarifa − 10`, c.alta === (p.altaHoras ? p.altaHoras * PARAMS.tarifaHora - 10 : null), `${c.alta}`);
  anotar('precios', `${p.codigo}: el catálogo cobra lo calculado`, enCatalogo === c.precio && (c.alta == null || Number(fila?.alta_unica) === c.alta), `catálogo ${enCatalogo}/${fila?.alta_unica} ≠ ${c.precio}/${c.alta}`);
  anotar('precios', `${p.codigo}: el portal enseña el precio y su porqué`, portalHtml.includes(`${c.precio.toLocaleString('es-ES')} €`) && portalHtml.includes(`data-compra="${p.codigo}"`) || p.codigo === 'buroinstant', 'falta en public/portal.html');
  if (p.modo === 'mensual' && !['flydish', 'hefesto', 'agora', 'r4'].includes(p.codigo) || ['flydish', 'agora', 'r4'].includes(p.codigo))
    anotar('precios', `${p.codigo}: ARES dice el mismo precio`, textoPrecios.includes(`${c.precio.toLocaleString('es-ES')} €`), textoPrecios);
}
anotar('precios', 'el Estudio Viral y la demo usan los precios calculados', !/\b101 €/.test(readFileSync('db/migrations/003_estudio_mercado.sql', 'utf8')) && readFileSync('db/migrations/003_estudio_mercado.sql', 'utf8').includes(`FLYDISH · ${CALCULOS.flydish.precio} €/mes`), 'quedan 101 € en la 003');
anotar('precios', 'el portal ya no anuncia precios antiguos', !/data-precio="(101|897) €\/mes/.test(portalHtml) && !portalHtml.includes('conversaciones ilimitadas'), 'quedan precios antiguos');
anotar('precios', 'BUROFAST no entra en el catálogo con precio', catalogo.find((x) => x.codigo === 'burofast')?.precio_mensual == null && catalogo.find((x) => x.codigo === 'burofast')?.precio_unidad == null);
// Lo publicado sobre la regla tiene que ser lo que el cálculo cumple (fichas, catálogo de los agentes y ARES).
const migracion005 = readFileSync('db/migrations/005_precios_calculados.sql', 'utf8');
const preciosPortal = JSON.parse(readFileSync('portal/precios.json', 'utf8')) as Record<string, { precio?: number; porque?: string }>;
const fichas = Object.values(preciosPortal).map((x) => x.porque ?? '').join('\n');
anotar('precios', 'la regla publicada es la que se comprueba', [fichas, migracion005, textoPrecios].every((t) => !/quinta parte|como mucho el 20/.test(t)) && textoPrecios.includes(REGLA_PRECIO) && migracion005.includes(REGLA_PRECIO.replace(/'/g, "''")), 'regla distinta o promesa del 20 %');
// Datos estructurados (JSON-LD) del portal: cada oferta con precio dice el precio calculado.
const ofertas = [...portalHtml.matchAll(/\{ "@type": "Offer", "name": "([^"]+)", "price": "(\d+)"/g)].map((m) => ({ nombre: m[1], precio: Number(m[2]) }));
const CODIGO_OFERTA: Record<string, string> = { 'FLYDISH Maître': 'flydish', 'HEFESTO Immobilien': 'hefesto', BUROFAST: 'burofast', 'ÁGORA HISPANA': 'agora', 'Plataforma R4': 'r4' };
for (const o of ofertas.filter((x) => x.nombre !== 'BUROINSTANT')) {
  const cod = CODIGO_OFERTA[o.nombre];
  anotar('precios', `JSON-LD: ${o.nombre} con el precio calculado`, !!cod && o.precio === CALCULOS[cod]?.precio, `${o.precio} ≠ ${cod ? CALCULOS[cod]?.precio : 'sin código'}`);
}
anotar('precios', 'JSON-LD: están las 5 ofertas con precio', ofertas.length >= 6, `${ofertas.length}`);
// BUROFAST: sus tarifas viven en src/lib/precios.ts y de ahí salen el portal, el catálogo de los agentes y ARES.
const descBurofast = String(catalogo.find((x) => x.codigo === 'burofast') ? (await db.query<{ descripcion: string }>(`SELECT descripcion FROM catalogo WHERE codigo = 'burofast'`)).rows[0].descripcion : '');
for (const t of CALCULOS.burofast.tarifas ?? []) {
  anotar('precios', `BUROFAST ${t.clave}: la misma tarifa en el portal y en el catálogo`, portalHtml.includes(`${t.euros.toLocaleString('es-ES')}&nbsp;€`) || portalHtml.includes(`${t.euros.toLocaleString('es-ES')} € IVA incluido`), `${t.euros} € no está en el portal`);
  anotar('precios', `BUROFAST ${t.clave}: en el catálogo de los agentes`, descBurofast.includes(textoTarifa(t)), descBurofast.slice(0, 120));
}
anotar('precios', 'el HTML del portal no escribe precios a mano', !/[0-9](&nbsp;| )?€/.test(readFileSync('portal/integracion.html', 'utf8').replace(/\{\{[^}]+\}\}/g, '')), 'hay un precio escrito en portal/integracion.html');
const resBurofast = respuestaLocal('¿Cuánto cuesta la nacionalidad?', false).texto;
anotar('precios', 'ARES dice las tarifas de BUROFAST calculadas', ['cita', 'renovacion', 'nacionalidad'].every((k) => resBurofast.includes(`${CALCULOS.burofast.tarifas!.find((t) => t.clave === k)!.euros} €`)), resBurofast);

// ---------- postgres.js (producción) guarda «$n::jsonb» con JSON.stringify como cadena: la app pasa por ::text ----------
{
  const malos: string[] = [];
  const recorrer = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const ruta = `${dir}/${f.name}`;
      if (f.isDirectory()) recorrer(ruta);
      else if (/\.(ts|tsx)$/.test(f.name) && /\$\d+::jsonb\b/.test(readFileSync(ruta, 'utf8'))) malos.push(ruta);
    }
  };
  recorrer('src');
  anotar('cobros', 'ningún parámetro $n::jsonb sin ::text en src/ (postgres.js lo guardaría como cadena)', malos.length === 0, malos.join(', '));
}

// ---------- Un solo cobro abierto por trabajo (migración 007): lo que usa abrirCobro con ON CONFLICT DO NOTHING ----------
{
  const pid = (await db.query<{ id: number }>(`INSERT INTO presupuestos (titulo, estado) VALUES ('eval 007', 'aceptado') RETURNING id`)).rows[0].id;
  const abrir = async () => (await db.query<{ id: number }>(`INSERT INTO pagos (origen, referencia, presupuesto_id, modo, importe) VALUES ('presupuesto', 'eval', $1, 'payment', 1) ON CONFLICT DO NOTHING RETURNING id`, [pid])).rows.length;
  anotar('cobros', '007: el primer clic abre el cobro', (await abrir()) === 1);
  anotar('cobros', '007: un segundo clic no abre otro mientras el primero está abierto', (await abrir()) === 0);
  await db.query(`UPDATE pagos SET estado = 'caducado' WHERE presupuesto_id = $1`, [pid]);
  anotar('cobros', '007: caducado el anterior, se puede volver a abrir', (await abrir()) === 1);
  await db.query(`UPDATE pagos SET estado = 'pagado' WHERE presupuesto_id = $1 AND estado = 'pendiente'`, [pid]);
  anotar('cobros', '007: un pago cerrado no bloquea (el cerrojo del pagado está en presupuestos.pagado)', (await abrir()) === 1);
}

// ---------- Cobros con Stripe: importes del servidor, nunca del navegador ----------
for (const c of leer<{ caso: string; producto?: string; lineas?: LineaCobro[]; modo?: string; importes?: number[]; proforma?: number; error?: boolean; metadata?: Record<string, string>; parent?: unknown; deAres?: boolean; clave?: string; modo_clave?: string | null }>('cobros.jsonl')) {
  if ('deAres' in c) { anotar('cobros', c.caso, esDeAres({ metadata: c.metadata, parent: c.parent as never }) === c.deAres); continue; }
  if ('modo_clave' in c) { anotar('cobros', c.caso, modoClave(c.clave) === c.modo_clave, `${modoClave(c.clave)}`); continue; }
  let lineas = c.lineas;
  if (c.producto) {
    const r = lineasDeProducto(catalogo.find((x) => x.codigo === c.producto) as FilaCatalogo | undefined);
    if (c.error) { anotar('cobros', c.caso, 'error' in r, 'se ha vendido en línea'); continue; }
    if ('error' in r) { anotar('cobros', c.caso, false, r.error); continue; }
    lineas = r.lineas;
  }
  const p = parametrosCheckout({ origen: c.producto ? 'producto' : 'presupuesto', referencia: 'x', titulo: 'x', lineas: lineas!, pagoId: 1, urlOk: 'https://a/ok', urlCancelar: 'https://a/' });
  const importes = p.line_items.map((l) => l.price_data.unit_amount);
  const proforma = c.proforma == null || importesCobro(lineas!).ahora === c.proforma;
  anotar('cobros', c.caso, p.mode === c.modo && JSON.stringify(importes) === JSON.stringify(c.importes) && proforma && p.metadata.app === 'ares',
    `${p.mode} ${JSON.stringify(importes)} (esperado ${c.modo} ${JSON.stringify(c.importes)}; proforma ${importesCobro(lineas!).ahora})`);
}
for (const c of leer<{ caso: string; lineas: unknown[]; totalUnico: number; totalMensual: number; descartadas: number; valido?: boolean }>('presupuestos.jsonl')) {
  const r = nodoCode(N8N.CALCULAR_IMPORTES, [{ output: { titulo: c.caso, lineas: c.lineas, razonamiento: '' } }], { Ajustes: [{ TARIFA_HORA: '100', IVA_PCT: '21' }], 'Catálogo': catalogo })[0] as {
    totales: { totalUnico: number; totalMensual: number }; descartadas: string[]; valido: boolean; lineas: { cantidad: number; precio: number; recurrente: boolean }[];
  };
  const lib = totales(r.lineas, 21);
  anotar('presupuestos', c.caso,
    r.totales.totalUnico === c.totalUnico && r.totales.totalMensual === c.totalMensual && r.descartadas.length === c.descartadas && r.valido === (c.valido ?? true),
    `n8n → único ${r.totales.totalUnico}, mensual ${r.totales.totalMensual}, descartadas ${r.descartadas.length}, válido ${r.valido}`);
  anotar('presupuestos·lib', c.caso, lib.totalUnico === r.totales.totalUnico && lib.totalMensual === r.totales.totalMensual, `lib ${lib.totalUnico}/${lib.totalMensual} ≠ n8n`);
}
anotar('presupuestos', 'céntimos sin error de coma flotante', totales([{ cantidad: 3, precio: 0.1 }], 21).totalUnico === 0.36);

// ---------- Facturas ----------
for (const c of leer<Record<string, unknown>>('facturas.jsonl')) {
  if (c.tipo === 'nif') anotar('facturas', `NIF ${c.nif || '(vacío)'}`, nifValido(String(c.nif)) === c.valido, `nifValido(${c.nif}) ≠ ${c.valido}`);
  if (c.tipo === 'huella-aeat') { const h = huella(c.datos as DatosHuella); anotar('facturas', 'huella = ejemplo oficial AEAT', h === c.huella, h); }
  if (c.tipo === 'emitir') {
    const r = puedeEmitir({ receptorNif: String(c.receptorNif), lineas: Number(c.lineas), total: Number(c.total) }, String(c.nifEmisor));
    anotar('facturas', `emitir ${c.nifEmisor || 'sin NIF'}/${c.receptorNif || 'sin NIF'}/${c.lineas} líneas`, r.puede === c.puede, r.motivos.join(' '));
  }
  if (c.tipo === 'codigo') anotar('facturas', String(c.codigo), codigoFactura(String(c.serie), Number(c.anio), Number(c.numero)) === c.codigo);
}
{
  const base: DatosHuella = { nifEmisor: 'B12345674', numSerie: 'A-2026-0001', fechaExpedicion: '2026-12-01', tipo: 'F1', cuotaTotal: 21, importeTotal: 121, huellaAnterior: '', fechaHoraHusoGenRegistro: '2026-12-01T22:00:00+01:00' };
  const h1 = huella(base);
  const h2 = huella({ ...base, numSerie: 'A-2026-0002', huellaAnterior: h1 });
  anotar('facturas', 'huella encadenada cambia con la anterior', h2 !== huella({ ...base, numSerie: 'A-2026-0002', huellaAnterior: '' }));
  anotar('facturas', 'huella: 64 hex en mayúsculas', /^[0-9A-F]{64}$/.test(h1));
}

// ---------- Estudio Viral ----------
const piezaBase = (p: Record<string, unknown>) => p as unknown as PiezaParaPrueba;
for (const c of leer<Record<string, unknown>>('estudio-viral.jsonl')) {
  if (c.tipo === 'hashtags') { const r = validarHashtags(c.tags as string[], { local: Boolean(c.local) }); anotar('estudio', `hashtags ${(c.tags as string[]).join(' ')}`, r.ok === c.ok, r.errores.join(' ')); }
  if (c.tipo === 'prueba') {
    const r = pruebaPrevia(piezaBase(c.pieza as Record<string, unknown>));
    const fallan = r.criterios.filter((x) => !x.ok).map((x) => x.id);
    anotar('estudio', `prueba previa (${c.aprobada ? 'buena' : 'mala'})`, r.aprobada === c.aprobada && (!c.fallan || igual([...fallan].sort(), [...(c.fallan as string[])].sort())), `fallan: ${fallan.join(', ')}`);
    const pz = c.pieza as Record<string, unknown>;
    // En n8n toda pieza nace etiquetada como IA: se compara con la lib en las mismas condiciones.
    const n = nodoCode(N8N.PRUEBA_PREVIA, [{ output: pz, segmento_codigo: pz.local ? 'rest-palma' : 'pyme-servicios' }])[0].prueba as { aprobada: boolean; criterios: { id: string; ok: boolean }[] };
    const r2 = pruebaPrevia(piezaBase({ ...pz, etiqueta_ia: true }));
    anotar('estudio·n8n', `prueba previa (${c.aprobada ? 'buena' : 'mala'})`, n.aprobada === r2.aprobada && igual(n.criterios.map((x) => x.ok), r2.criterios.map((x) => x.ok)), `n8n ${JSON.stringify(n.criterios.map((x) => x.ok))} ≠ lib ${JSON.stringify(r2.criterios.map((x) => x.ok))}`);
  }
  if (c.tipo === 'puntuar') {
    const p = puntuar(c.factores as Factores);
    anotar('estudio', `puntuar ${JSON.stringify(c.factores)}`, p === c.puntuacion, `salió ${p}`);
    const n = nodoCode(N8N.PUNTUAR_OPORTUNIDADES, [{ output: { oportunidades: [{ titulo: 't', segmento: 's', angulo: 'a', formato: 'f', factores: c.factores, base: '' }] } }])[0];
    anotar('estudio·n8n', `puntuar ${JSON.stringify(c.factores)}`, n.puntuacion === p, `n8n ${n.puntuacion} ≠ ${p}`);
  }
  if (c.tipo === 'demanda') { const d = demandaDesdeVolumen(Number(c.busquedas)); anotar('estudio', `demanda(${c.busquedas})`, d >= Number(c.min) && d <= Number(c.max), `salió ${d}`); }
  if (c.tipo === 'momentum') { const m = momentumDesde({ crecimientoPct: c.crecimientoPct as number, outlierX: c.outlierX as number }); anotar('estudio', `momentum ${JSON.stringify(c)}`, Math.abs(m - Number(c.esperado)) < 1e-9, `salió ${m}`); }
}
// La semilla SQL del estudio de mercado debe coincidir con los datos (nadie la editó a mano).
const semilla = readFileSync('db/migrations/003_estudio_mercado.sql', 'utf8');
for (const o of OPORTUNIDADES) anotar('estudio·semilla', o.titulo, semilla.includes(`'${o.clave}'`) && semilla.includes(`, ${puntuacionDe(o)}, `), 'regenera con npm run semilla');
for (const p of PIEZAS) anotar('estudio·semilla', `pieza «${p.titulo}» pasa la prueba previa`, pruebaPrevia({ ...p, etiqueta_ia: true }).aprobada);

// ---------- Higgsfield ----------
for (const c of leer<{ respuesta: Record<string, unknown>; ok: boolean; terminal?: boolean }>('higgsfield.jsonl')) {
  const n = nodoCode(N8N.INTERPRETAR_HF, [c.respuesta])[0];
  anotar('higgsfield', String(c.respuesta.status), n.ok === c.ok && (c.terminal === undefined || n.terminal === c.terminal), JSON.stringify(n));
}

// ---------- Evolution API ----------
for (const c of leer<{ caso: string; payload: unknown; pasa: boolean; externo_id?: string; texto?: string }>('evolution.jsonl')) {
  const r = nodoCode(N8N.NORMALIZAR_EVOLUTION, [{ body: c.payload }]);
  anotar('evolution', c.caso, c.pasa ? r.length === 1 && r[0].externo_id === c.externo_id && r[0].texto === c.texto : r.length === 0, JSON.stringify(r));
}

// ---------- Hacienda ----------
type CasoH = { tipo: string; caso?: string; datos?: Record<string, unknown>; avisos?: string[]; esperado?: unknown; fecha?: string; hasta?: string;
  periodo?: string; emitidas?: LineaIva[]; recibidas?: LineaIva[]; xml?: string; nulo?: boolean; mime?: string; bloque?: string | null;
  respuesta?: Record<string, unknown>; ok?: boolean; primerAviso?: string };
const subconjunto = (obj: Record<string, unknown>, esperado: Record<string, unknown>) => Object.entries(esperado).every(([k, v]) => igual(obj[k], v));
for (const c of leer<CasoH>('hacienda.jsonl')) {
  if (c.tipo === 'recibida' || c.tipo === 'xml') {
    let datos = c.datos as DatosRecibida;
    if (c.tipo === 'xml') {
      const x = leerFacturaXml(c.xml!);
      if (c.nulo) { anotar('hacienda·xml', c.caso!, x === null, JSON.stringify(x)); continue; }
      if (!x) { anotar('hacienda·xml', c.caso!, false, 'no se leyó'); continue; }
      datos = x;
    }
    const v = validarRecibida(datos);
    const conjunto = c.tipo === 'xml' ? 'hacienda·xml' : 'hacienda';
    anotar(conjunto, `${c.caso}: avisos`, igual(v.avisos, c.avisos), JSON.stringify(v.avisos));
    if (c.esperado) anotar(conjunto, `${c.caso}: datos`, subconjunto(v.datos as unknown as Record<string, unknown>, c.esperado as Record<string, unknown>), JSON.stringify(v.datos));
    // El nodo de n8n debe dar exactamente lo mismo a partir de la respuesta del lector.
    const n = nodoCode(N8N.VALIDAR_RECIBIDA, [{ content: [{ type: 'text', text: JSON.stringify(datos) }] }], { 'Petición de lectura': [{ recibida_id: 1, documento_id: 2 }] })[0];
    anotar('hacienda·n8n', c.caso!, igual(n.datos, v.datos) && igual(n.avisos, v.avisos), `n8n ${JSON.stringify(n)} ≠ lib ${JSON.stringify(v)}`);
  }
  if (c.tipo === 'habil') anotar('hacienda·plazos', `hábil(${c.fecha})`, habil(c.fecha!) === c.esperado, habil(c.fecha!));
  if (c.tipo === 'calendario') {
    const cal = calendarioFiscal(c.datos as DatosFiscales, c.hasta!).map((o) => `${o.vence} ${o.modelo} ${o.periodo}`);
    anotar('hacienda·plazos', c.caso!, igual(cal, c.esperado), JSON.stringify(cal));
  }
  if (c.tipo === 'iva') {
    const r = resumenIva(c.periodo!, c.emitidas!, c.recibidas!);
    anotar('hacienda·iva', c.periodo!, subconjunto(r as unknown as Record<string, unknown>, c.esperado as Record<string, unknown>), JSON.stringify(r));
  }
  if (c.tipo === 'lectura') {
    const n = nodoCode(N8N.PETICION_LECTURA, [{ recibida_id: 1, documento_id: 2, mime: c.mime, b64: 'AAAA' }])[0] as { peticion?: { model: string; messages: { content: { type: string }[] }[] }; sin_lectura?: string };
    const bloque = n.peticion?.messages[0].content[0].type ?? null;
    anotar('hacienda·n8n', c.caso!, bloque === c.bloque && (!n.peticion || n.peticion.model === 'claude-sonnet-5-5') && (c.bloque !== null || Boolean(n.sin_lectura)), JSON.stringify(n).slice(0, 200));
  }
  if (c.tipo === 'respuesta') {
    const n = nodoCode(N8N.VALIDAR_RECIBIDA, [c.respuesta!], { 'Petición de lectura': [{ recibida_id: 1, documento_id: 2 }] })[0] as { ok: boolean; avisos: string[] };
    const okAvisos = c.avisos ? igual(n.avisos, c.avisos) : c.primerAviso ? n.avisos[0] === c.primerAviso : true;
    anotar('hacienda·n8n', c.caso!, n.ok === c.ok && okAvisos, JSON.stringify(n));
  }
}

// ---------- Informe ----------
const fallos = resultados.filter((r) => !r.ok);
const porConjunto = Object.entries(resultados.reduce<Record<string, [number, number]>>((a, r) => { a[r.conjunto] ??= [0, 0]; a[r.conjunto][r.ok ? 0 : 1]++; return a; }, {}));
for (const [c, [ok, mal]] of porConjunto) console.log(`${mal ? '✗' : '✓'} ${c.padEnd(18)} ${ok}/${ok + mal}`);
mkdirSync('eval/resultados', { recursive: true });
writeFileSync('eval/resultados/ultimo.json', JSON.stringify({ fecha: new Date().toISOString(), total: resultados.length, fallos: fallos.length, resultados }, null, 2));
if (fallos.length) {
  console.error(`\n${fallos.length} fallos:`);
  for (const f of fallos) console.error(`  ✗ [${f.conjunto}] ${f.caso} → ${f.detalle}`);
  process.exit(1);
}
console.log(`\n${resultados.length} comprobaciones, 0 fallos.`);
