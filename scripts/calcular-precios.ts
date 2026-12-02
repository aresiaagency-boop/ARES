// Genera, desde src/lib/precios.ts, todo lo que muestra o usa un precio:
//   portal/precios.json                         → construir-portal.mjs (precios y bloques «Por qué este precio»)
//   db/migrations/005_precios_calculados.sql     → catálogo con el que responden, presupuestan y cobran los agentes
//   docs/precios.md                              → el cálculo completo, con fuentes y supuestos
// Uso: npm run precios (no se editan a mano).
import { writeFileSync } from 'node:fs';
import { CALCULOS, FUENTES, P, PRODUCTOS, REGLA_PRECIO, textoTarifas, type Calculo, type IdFuente, type Producto } from '../src/lib/precios';

const eur = (n: number, dec = n % 1 ? 2 : 0) => `${n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })} €`;
const num = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enlaceFuente = (id: IdFuente) => {
  const f = FUENTES[id];
  return f.url ? `<a href="${f.url}" target="_blank" rel="noopener nofollow">${esc(f.texto)}</a>` : esc(f.texto);
};
const fila = (dt: string, dd: string) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;

function costeServir(c: Calculo, p: Producto): string {
  const partes = [`IA ${eur(c.costeIA, 2)}`];
  if (c.costeVideo) partes.push(`vídeo ${eur(c.costeVideo, 2)}`);
  if (c.costeCanal) partes.push(`${p.vozMinutos ? 'voz y WhatsApp' : 'WhatsApp'} ${eur(c.costeCanal, 2)}`);
  partes.push(`servidores ${eur(c.costeInfra)}`, `Stripe ${eur(c.comisionStripe, 2)}`, `${num(p.soporteHoras)} h de soporte`);
  return partes.join(' · ');
}

function bloque(c: Calculo, p: Producto): string {
  const unidad = c.modo === 'unico' ? 'por empresa' : 'al mes';
  if (c.modo === 'tramite') {
    const mejor = Math.max(...(c.tarifas ?? []).map((t) => t.ahorroFrente ?? 0));
    const lineas = (c.tarifas ?? []).map((t) => fila(esc(t.concepto + (t.nota ? ` (${t.nota})` : '')), `${t.desde ? 'desde ' : ''}${eur(t.euros)}${t.año ? '/año' : ''}${t.ahorroFrente ? ` · un ${t.ahorroFrente} % por debajo de la media de un despacho` : ''}`)).join('');
    return `<details class="ar-porque"><summary><span>Por qué estos precios</span><b>hasta un ${mejor} % por debajo de un despacho</b></summary><div class="ar-porque__cuerpo">`
      + `<p class="ar-porque__caso">Precios con IVA incluido; tasas, traducciones y legalizaciones aparte. Un responsable legal confirma la ruta antes de cobrar.</p>`
      + `<dl>${lineas}</dl><p class="ar-porque__fuentes">Fuente: ${p.mercado.map(enlaceFuente).join(' · ')}</p></div></details>`;
  }
  const tareas = p.ahorro.map((t) => `${esc(t.tarea.charAt(0).toLowerCase() + t.tarea.slice(1))} (${num(t.veces)} × ${num(t.minutos)} min)`).join('; ');
  const lineas = [
    fila('Tiempo que recuperas', `${num(c.horasAhorradas)} h ${unidad} × ${eur(c.costeHora, 2)}/h = <b>${eur(Math.round(c.valorTiempo))}</b><small>${tareas}</small>`),
    ...(p.protegido ? [fila('Lo que dejas de perder', `<b>${eur(Math.round(c.valorProtegido))}</b> ${unidad}<small>${esc(p.protegido.como)}</small>`)] : []),
    fila('Lo que cuesta servirte', `<b>${eur(Math.ceil(c.coste))}</b> ${unidad}<small>${costeServir(c, p)} (soporte a ${P.tarifaHora} €/h). Es el coste sin margen; el mínimo del precio añade un margen × ${P.multiplicadorPropio} sobre IA, vídeo y servidores (mensajes y voz, al coste).</small>`),
    fila('Tu retorno', `<b>${num(c.retorno)} € por cada euro</b>${c.porDia ? ` · ${eur(c.porDia, 2)} al día` : ''}`),
    fila('Mercado', p.mercado.map((m) => esc(FUENTES[m].texto)).join('; ')),
  ].join('');
  return `<details class="ar-porque"><summary><span>Por qué ${eur(c.precio)}</span><b>te devuelve ≈ ${eur(Math.round(c.valor))} ${unidad}</b></summary><div class="ar-porque__cuerpo">`
    + `<p class="ar-porque__caso">Caso de cálculo: ${esc(p.cliente.charAt(0).toLowerCase() + p.cliente.slice(1))}.</p><dl>${lineas}</dl>`
    + `<p class="ar-porque__fuentes">Regla: ${esc(REGLA_PRECIO)} Fuentes: ${p.fuentes.map(enlaceFuente).join(' · ')}.</p></div></details>`;
}

function bloquePlanes(): string {
  const planes = ['essential', 'growth', 'enterprise'].map((k) => [CALCULOS[k], PRODUCTOS.find((p) => p.codigo === k)!] as const);
  const filas = planes.map(([c, p]) => `<tr><th>${esc(c.nombre.replace('Plan ', ''))}</th><td>${esc(p.cliente)}</td><td>${costeServir(c, p)}</td><td>${num(c.horasAhorradas)} h → ${eur(Math.round(c.valor))}</td><td><b>${eur(c.precio)}</b><small>alta ${eur(c.alta ?? 0)}</small></td></tr>`).join('');
  return `<details class="ar-porque ar-porque--planes"><summary><span>Cómo se calcula cada plan</span><b>coste real + horas de soporte + valor para ti</b></summary><div class="ar-porque__cuerpo">`
    + `<p class="ar-porque__desliza" aria-hidden="true">Desliza la tabla →</p><div class="ar-porque__tabla" tabindex="0" role="region" aria-label="Cálculo de cada plan"><table><thead><tr><th>Plan</th><th>Caso de cálculo</th><th>Lo que cuesta servirte</th><th>Tiempo que recuperas</th><th>Precio</th></tr></thead><tbody>${filas}</tbody></table></div>`
    + `<p class="ar-porque__fuentes">La voz cuesta ${eur(P.vozEurMinuto, 2)} el minuto y los mensajes de WhatsApp los cobra Meta por envío: se repercuten al coste. El alta son las horas de implantación a ${P.tarifaHora} €/h, menos 10 €. Fuentes: ${(['voz', 'whatsapp', 'claude', 'ineHora', 'stripe'] as IdFuente[]).map(enlaceFuente).join(' · ')}.</p></div></details>`;
}

// 1. portal/precios.json
const portal: Record<string, unknown> = {};
for (const p of PRODUCTOS) {
  const c = CALCULOS[p.codigo];
  portal[p.codigo] = { precio: c.precio, alta: c.alta, modo: c.modo, porque: bloque(c, p), ...(c.tarifas ? { tarifas: Object.fromEntries(c.tarifas.map((t) => [t.clave, t.euros])) } : {}) };
}
portal.planes = { porque: bloquePlanes() };
writeFileSync('portal/precios.json', JSON.stringify(portal, null, 2) + '\n');

// 2. migración del catálogo
const sqlStr = (t: string) => `'${t.replace(/'/g, "''")}'`;
const filasSql = PRODUCTOS.filter((p) => p.modo !== 'tramite').map((p) => {
  const c = CALCULOS[p.codigo];
  return c.modo === 'unico'
    ? `  (${sqlStr(p.codigo)}, NULL, NULL, ${c.precio})`
    : `  (${sqlStr(p.codigo)}, ${c.precio}, ${c.alta ?? 'NULL'}, NULL)`;
});
const porque = PRODUCTOS.filter((p) => p.modo !== 'tramite').map((p) => {
  const c = CALCULOS[p.codigo];
  const r = `${c.nombre} cuesta ${eur(c.precio)}${c.modo === 'mensual' ? ' al mes + IVA' : ' + IVA'}${c.alta ? ` y ${eur(c.alta)} de alta` : ''}. Para ${p.cliente.charAt(0).toLowerCase() + p.cliente.slice(1)}, `
    + `ahorra unas ${num(c.horasAhorradas)} h${c.modo === 'mensual' ? ' al mes' : ''} (≈ ${eur(Math.round(c.valor))}): ${num(c.retorno)} € de retorno por cada euro. `
    + `Servirlo cuesta unos ${eur(Math.ceil(c.coste))}${c.modo === 'mensual' ? ' al mes' : ''}. ${REGLA_PRECIO}`;
  return `  (${sqlStr(`¿Por qué ${c.nombre} cuesta ${eur(c.precio)}?`)}, ${sqlStr(r)})`;
});
writeFileSync('db/migrations/005_precios_calculados.sql', `-- GENERADO por scripts/calcular-precios.ts desde src/lib/precios.ts (npm run precios). No editar a mano.
-- Precios calculados: suelo de coste, valor para el cliente y escalera de precios. Detalle y fuentes: docs/precios.md.
-- Se reaplica en cada despliegue (scripts/migrar.mjs), como la 003: cambiar un supuesto y redesplegar actualiza el catálogo.

UPDATE catalogo c SET precio_mensual = v.mensual::numeric, alta_unica = v.alta::numeric, precio_unidad = coalesce(v.unidad::numeric, c.precio_unidad)
FROM (VALUES
${filasSql.join(',\n')}
) AS v(codigo, mensual, alta, unidad)
WHERE c.codigo = v.codigo;

UPDATE catalogo SET unidad = 'empresa', tipo = 'servicio' WHERE codigo = 'buroinstant';

-- BUROFAST se contrata en su app (sin precio en catálogo para que ningún agente lo sume), pero sus agentes y ARES
-- tienen que decir las mismas tarifas que el portal.
UPDATE catalogo SET descripcion = regexp_replace(descripcion, 'Tarifas por trámite[^:]*:[^.]*\.', ${sqlStr(`Tarifas por trámite (IVA incluido, tasas oficiales aparte): ${textoTarifas('burofast')}; protección internacional gratis y siempre con una persona.`)})
WHERE codigo = 'burofast';
UPDATE conocimiento SET respuesta = ${sqlStr(`IVA incluido; tasas, traducciones y legalizaciones aparte: ${textoTarifas('burofast')}. El precio final es el del presupuesto que confirma un responsable legal. Se paga el 50 % al encargar y el resto al presentar.`)}
WHERE tema = 'burofast' AND pregunta = '¿Cuánto cuesta un trámite con BUROFAST?';

DELETE FROM conocimiento WHERE tema = 'precio-calculado';
INSERT INTO conocimiento (tema, pregunta, respuesta)
SELECT 'precio-calculado', v.pregunta, v.respuesta FROM (VALUES
${porque.join(',\n')}
) AS v(pregunta, respuesta);
`);

// 3. docs/precios.md
const md: string[] = [
  '# Precios de A.R.E.S. — cálculo y fuentes',
  '',
  '> Generado por `npm run precios` desde `src/lib/precios.ts`. Cambia un supuesto allí y se recalculan el portal, el catálogo y este documento.',
  '',
  '## La regla',
  `1. **Suelo** — lo que cuesta servir al cliente: IA, vídeo y servidores × ${P.multiplicadorPropio} (margen bruto ≥ 66 %), mensajes de WhatsApp y minutos de voz al coste (los cobra un tercero), soporte a ${P.tarifaHora} €/h y la comisión de Stripe.`,
  `2. **Valor** — horas que el cliente deja de dedicar × su coste laboral real (INE) + lo que deja de perder.`,
  `3. **Objetivo** — el mayor entre el suelo y el ${P.captura * 100} % del valor. Cuando el suelo manda, el precio supera ese ${P.captura * 100} %: el retorno de cada producto está en la tabla.`,
  `4. **Escalera** — ${P.escalera.join(', ')} €: el escalón más cercano al objetivo que no quede más de un ${P.toleranciaSuelo * 100} % por debajo del suelo (el suelo lleva margen, así que el precio sigue por encima de lo que cuesta servir).`,
  `5. **Alta** — horas de implantación × ${P.tarifaHora} € − 10 €.`,
  '',
  `Lo que se publica: «${REGLA_PRECIO}»`,
  '',
  '## Resultado',
  '',
  '| Producto | Caso de cálculo | Cuesta servir | Suelo | Valor para el cliente | Precio | Alta | Retorno | Margen tras proveedores |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...PRODUCTOS.filter((p) => p.modo !== 'tramite').map((p) => {
    const c = CALCULOS[p.codigo];
    return `| ${c.nombre} | ${p.cliente} | ${eur(c.coste, 2)} | ${eur(c.suelo, 2)} | ${eur(c.valor, 2)} | **${eur(c.precio)}**${c.modo === 'unico' ? ' (pago único)' : '/mes'} | ${c.alta ? eur(c.alta) : '—'} | ${num(c.retorno)}× | ${c.margen} % |`;
  }),
  '',
  'BUROFAST fija sus tarifas en su propia app (IVA incluido, tasas aparte):',
  '',
  ...(CALCULOS.burofast.tarifas ?? []).map((t) => `- ${t.concepto}: **${eur(t.euros)}**${t.ahorroFrente ? ` — un ${t.ahorroFrente} % por debajo de la media de los despachos` : ''}`),
  '',
  '## Desglose por producto',
];
for (const p of PRODUCTOS.filter((x) => x.modo !== 'tramite')) {
  const c = CALCULOS[p.codigo];
  md.push('', `### ${c.nombre} — ${eur(c.precio)}${c.modo === 'mensual' ? '/mes' : ''}`, '', `Caso: ${p.cliente}.`, '',
    '| Concepto | Importe |', '| --- | ---: |',
    ...p.usos.map((u) => `| IA · ${u.para} (${u.modelo}, ${num(u.veces)} × ${num(u.entrada)}/${num(u.salida)} tokens) | incluido abajo |`),
    `| IA total | ${eur(c.costeIA, 2)} |`,
    ...(c.costeVideo ? [`| Vídeo Seedance 2.5 (${p.videos} × ${P.higgsfield.creditosVideo8s} créditos × ${P.higgsfield.repeticion} por repeticiones) | ${eur(c.costeVideo, 2)} |`] : []),
    ...(c.costeCanal ? [`| WhatsApp${p.vozMinutos ? ` y voz (${num(p.vozMinutos)} min)` : ''} | ${eur(c.costeCanal, 2)} |`] : []),
    `| Servidores | ${eur(c.costeInfra)} |`, `| Soporte (${num(p.soporteHoras)} h × ${P.tarifaHora} €) | ${eur(c.soporte)} |`,
    `| **Suelo** (con Stripe) | **${eur(c.suelo, 2)}** |`,
    ...p.ahorro.map((t) => `| Ahorro · ${t.tarea} (${num(t.veces)} × ${num(t.minutos)} min) | ${num((t.veces * t.minutos) / 60)} h |`),
    `| Tiempo × ${eur(c.costeHora, 2)}/h | ${eur(c.valorTiempo, 2)} |`,
    ...(p.protegido ? [`| ${p.protegido.como} | ${eur(c.valorProtegido, 2)} |`] : []),
    `| **Valor** | **${eur(c.valor, 2)}** |`,
    `| Precio = escalón de max(suelo, valor × ${P.captura}) | **${eur(c.precio)}** |`,
    '', `Mercado: ${p.mercado.map((m) => FUENTES[m].texto).join('; ')}.`);
}
md.push('', '## Supuestos sin fuente pública', '',
  `- Tipo de cambio: ${P.eurPorUsd} € por dólar (redondeo prudente al alza del coste).`,
  `- Servidores: ${P.infraBase} € por cliente (un VPS de ~15 €/mes compartido entre cinco clientes, más Vercel y dominio).`,
  `- Horas efectivas en hostelería: ${P.horasAnualesHosteleria} al año → ${eur(P.costeHora.hosteleria, 2)}/h.`,
  `- Vídeo: 1 de cada 2 piezas se rehace (factor ${P.higgsfield.repeticion}).`,
  '- Volúmenes y minutos por tarea de cada caso de cálculo (ver arriba): son estimaciones para un cliente tipo; el diagnóstico de cada cliente los sustituye por los suyos.',
  '- FLYDISH: el recordatorio y la reconfirmación evitan 1 de cada 4 ausencias.',
  '', '## Fuentes', '', ...Object.values(FUENTES).map((f) => `- ${f.texto}${f.url ? ` — ${f.url}` : ''}`), '');
writeFileSync('docs/precios.md', md.join('\n'));
console.log('Precios calculados →', PRODUCTOS.map((p) => `${p.codigo} ${CALCULOS[p.codigo].precio}`).join(' · '));
