// Lógica determinista de los nodos Code de n8n. Es la misma que src/lib/*.ts (CRM, importes, prueba previa,
// puntuación, enrutado): eval/n8n-codigo.jsonl ejecuta estos textos y los compara con la librería.

export const REGLAS_FIJAS = String.raw`
// Reglas fijas antes del modelo: la baja y «quiero una persona» nunca dependen de la IA.
const quitar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const BAJA = /^(baja|stop|unsubscribe|abmelden)( (por favor|please|bitte))?[\s.!]*$|\b(darme de baja|dame de baja|dadme de baja|me doy de baja|quiero la baja|no me escribas|no me escribais|dejad de escribir|deja de escribirme|dejen de escribir|borra(d)? mis datos|unsubscribe|abmelden|stop (messaging|writing))\b/;
const HUMANO = /\b(persona|humano|alguien del equipo|hablar con (alguien|ronald|un agente)|operador|mensch(en)?|real person|asilo|proteccion internacional)\b/;
return $input.all().map((it) => {
  const t = quitar(it.json.texto);
  const regla = BAJA.test(t) ? 'baja' : HUMANO.test(t) ? 'humano' : 'ia';
  const idioma = /\b(hallo|ich|und|nicht|bitte|danke|wohnung|kostet|guten)\b/.test(t) ? 'de'
    : /\b(the|and|please|thanks|hello|how much|can you|i want|booking)\b/.test(t) ? 'en' : 'es';
  return { json: { ...it.json, regla, idioma } };
});`;

export const NORMALIZAR_EVOLUTION = String.raw`
// Evolution API (v1 y v2) → mensaje limpio. Descarta fromMe (evita el bucle), grupos, estados y vacíos.
const salida = [];
for (const it of $input.all()) {
  const b = it.json.body ?? it.json;
  const evento = String(b.event || '').toLowerCase().replace('_', '.');
  const d = Array.isArray(b.data) ? b.data[0] : b.data;
  if (!d || !d.key || !evento.includes('messages.upsert')) continue;
  if (d.key.fromMe) continue;
  const jid = String(d.key.remoteJid || '');
  if (!jid.endsWith('@s.whatsapp.net')) continue;
  const m = d.message || {};
  const texto = m.conversation || (m.extendedTextMessage && m.extendedTextMessage.text) || (m.imageMessage && m.imageMessage.caption)
    || (m.videoMessage && m.videoMessage.caption) || (m.buttonsResponseMessage && m.buttonsResponseMessage.selectedDisplayText)
    || (m.audioMessage ? '[nota de voz]' : '');
  if (!String(texto).trim()) continue;
  salida.push({ json: { canal: 'whatsapp', externo_id: jid.split('@')[0], nombre: d.pushName || null, texto: String(texto).slice(0, 2000), msg_id: d.key.id || null, instancia: b.instance || null } });
}
return salida;`;

export const PUNTUAR_LEAD = String.raw`
// Igual que src/lib/crm.ts → puntuarLead. El modelo extrae los datos; la nota la pone el código.
const PRIORITARIOS = new Set(['restauracion', 'inmobiliaria', 'clinica', 'servicios', 'construccion']);
const ALTOS = new Set(['growth', 'enterprise', 'agora', 'r4']);
function puntuar(d) {
  if (d.baja) return { puntuacion: 0, temperatura: 'frio', motivos: ['Pidió la baja: no se le escribe.'] };
  if (d.esCompetencia) return { puntuacion: 5, temperatura: 'frio', motivos: ['Parece competencia o proveedor.'] };
  let p = 0; const m = [];
  const suma = (n, motivo) => { p += n; m.push('+' + n + ' ' + motivo); };
  if (d.tieneTelefono) suma(10, 'teléfono');
  if (d.tieneEmail) suma(5, 'email');
  if (d.interes) suma(ALTOS.has(d.interes) ? 20 : 15, 'interés en ' + d.interes);
  if (d.pideDemo) suma(20, 'pide demo');
  if (d.pidePresupuesto) suma(25, 'pide presupuesto');
  if (d.urgencia) suma(15, 'urgencia');
  if (d.sector && PRIORITARIOS.has(d.sector)) suma(10, 'sector ' + d.sector);
  if (d.respondio) suma(10, 'conversación activa');
  if (d.canal === 'whatsapp') suma(5, 'llegó por WhatsApp');
  const puntuacion = Math.min(100, p);
  return { puntuacion, temperatura: puntuacion >= 70 ? 'caliente' : puntuacion >= 40 ? 'templado' : 'frio', motivos: m };
}
return $input.all().map((it) => {
  const j = it.json;
  const d = {
    tieneEmail: Boolean(j.email), tieneTelefono: Boolean(j.telefono), interes: j.interes || null, pideDemo: Boolean(j.pide_demo),
    pidePresupuesto: Boolean(j.pide_presupuesto), urgencia: Boolean(j.urgencia), sector: j.sector || null, canal: j.canal,
    respondio: Boolean(j.respondio), esCompetencia: Boolean(j.es_competencia), baja: Boolean(j.baja),
  };
  return { json: { ...j, ...puntuar(d) } };
});`;

export const CALCULAR_IMPORTES = String.raw`
// El modelo propone líneas del catálogo; el precio y los totales salen del catálogo y del código (céntimos).
const ajustes = $('Ajustes').first().json;
const TARIFA = Number(ajustes.TARIFA_HORA || 100);
const IVA = Number(ajustes.IVA_PCT || 21);
const cat = Object.fromEntries($('Catálogo').all().map((i) => [i.json.codigo, i.json]));
const p = $input.first().json.output || $input.first().json;
const lineas = []; const descartadas = [];
for (const l of (p.lineas || [])) {
  const c = cat[l.codigo];
  if (!c) { descartadas.push(String(l.codigo) + ' (no está en el catálogo)'); continue; }
  const cantidad = Number(l.cantidad) > 0 ? Math.min(Math.round(Number(l.cantidad) * 100) / 100, 500) : 1;
  if (c.tipo === 'hora') {
    lineas.push({ codigo: c.codigo, concepto: l.concepto || c.nombre, cantidad, unidad: 'h', precio: Number(c.precio_unidad != null ? c.precio_unidad : TARIFA), recurrente: false });
  } else if (c.precio_mensual != null) {
    lineas.push({ codigo: c.codigo, concepto: l.concepto || (c.nombre + ' — cuota mensual'), cantidad, unidad: 'mes', precio: Number(c.precio_mensual), recurrente: true });
    if (c.alta_unica != null && Number(c.alta_unica) > 0) lineas.push({ codigo: c.codigo, concepto: 'Alta única · ' + c.nombre, cantidad: 1, unidad: 'ud', precio: Number(c.alta_unica), recurrente: false });
  } else if (c.precio_unidad != null) {
    lineas.push({ codigo: c.codigo, concepto: l.concepto || c.nombre, cantidad, unidad: c.unidad || 'ud', precio: Number(c.precio_unidad), recurrente: false });
  } else {
    descartadas.push(String(l.codigo) + ' (servicio a medida: se presupuesta en horas)');
  }
}
let unica = 0, mensual = 0;
for (const l of lineas) { const c = Math.round(l.cantidad * Math.round(l.precio * 100)); if (l.recurrente) mensual += c; else unica += c; }
const ivaU = Math.round(unica * IVA / 100), ivaM = Math.round(mensual * IVA / 100);
const totales = { baseUnica: unica / 100, baseMensual: mensual / 100, ivaUnico: ivaU / 100, ivaMensual: ivaM / 100, totalUnico: (unica + ivaU) / 100, totalMensual: (mensual + ivaM) / 100, ivaPct: IVA };
return [{ json: { ...p, lineas: lineas.map((l, i) => ({ ...l, orden: i + 1 })), descartadas, totales, valido: lineas.length > 0 } }];`;

export const PRUEBA_PREVIA = String.raw`
// Igual que src/lib/estudio.ts → pruebaPrevia + validarHashtags.
const TILDES = /[áéíóúàèìòùäëïöü]/i;
function hashtags(tags, local) {
  const e = []; const vistos = new Set();
  if (tags.length < 3 || tags.length > 8) e.push('Usa entre 3 y 8 hashtags (hay ' + tags.length + ').');
  for (const t of tags) {
    if (!/^#[\p{L}\p{N}_]+$/u.test(t)) e.push(t + ': formato no válido (# y letras o números, sin espacios).');
    if (t !== t.toLowerCase()) e.push(t + ': en minúsculas.');
    if (TILDES.test(t)) e.push(t + ': sin tildes (fragmenta la búsqueda).');
    if (t.length > 31) e.push(t + ': demasiado largo.');
    if (vistos.has(t.toLowerCase())) e.push(t + ': repetido.');
    vistos.add(t.toLowerCase());
  }
  if (local && !tags.some((t) => /(mallorca|palma|baleares|balears|ibiza|menorca)/i.test(t))) e.push('Segmento local: incluye al menos un hashtag geográfico (Mallorca, Palma, Baleares…).');
  return e;
}
const MARCAS = /\b(logo|logotipo|whatsapp|instagram|tiktok|meta|apple|iphone|google|famous|celebrity|real person|elon|messi)\b/i;
const PROMESAS = /(rentabilidad garantizada|revaloriza|hazte rico|ganar dinero seguro|dividendo|100 ?% garantizado)/i;
const TESTIMONIO = /(nuestro cliente .* dice|testimonio real|caso real de)/i;
function prueba(p) {
  const palabras = String(p.gancho || '').trim().split(/\s+/).length;
  const dur = (p.parametros && p.parametros.duration) || 5;
  const vertical = (p.plataformas || []).some((x) => ['instagram', 'tiktok', 'youtube-shorts'].includes(x));
  const h = hashtags(p.hashtags || [], p.local);
  const criterios = [
    { id: 'gancho-corto', ok: palabras <= 16 },
    { id: 'cta', ok: /escribe|entra|reserva|pide|comenta/i.test(p.cta || '') },
    { id: 'hashtags', ok: h.length === 0, nota: h.join(' ') },
    { id: 'duracion', ok: Number.isInteger(dur) && dur >= 4 && dur <= 30 },
    { id: 'formato', ok: !vertical || (p.parametros && p.parametros.aspect_ratio) === '9:16' },
    { id: 'etiqueta-ia', ok: p.etiqueta_ia === true },
    { id: 'sin-marcas', ok: !MARCAS.test(String(p.prompt_video || '').replace(/no logos?|no readable (text|brand names)/gi, '')) },
    { id: 'sin-promesas', ok: !PROMESAS.test(String(p.gancho || '') + ' ' + String(p.descripcion || '')) },
    { id: 'sin-testimonios', ok: !TESTIMONIO.test(p.descripcion || '') },
    { id: 'descripcion', ok: String(p.descripcion || '').length >= 80 && String(p.descripcion || '').length <= 2200 },
  ];
  return { aprobada: criterios.every((c) => c.ok), criterios };
}
return $input.all().map((it) => {
  const p = { ...(it.json.output || it.json), etiqueta_ia: true };
  p.local = ['rest-palma', 'inmo-baleares'].includes(it.json.segmento_codigo || p.segmento_codigo);
  return { json: { ...p, prueba: prueba(p) } };
});`;

export const PUNTUAR_OPORTUNIDADES = String.raw`
// Igual que src/lib/estudio.ts → puntuar (pesos fijos y explicados).
const PESOS = { demanda: 0.3, intencion: 0.25, encaje: 0.2, momentum: 0.15, facilidad: 0.1 };
const lim = (x) => Math.max(0, Math.min(1, Number(x) || 0));
const ops = ($input.first().json.output || $input.first().json).oportunidades || [];
const semana = $now.toFormat("kkkk-'W'WW");
return ops.map((o, i) => {
  const f = Object.fromEntries(Object.keys(PESOS).map((k) => [k, lim(o.factores && o.factores[k])]));
  const puntuacion = Math.round(Object.keys(PESOS).reduce((a, k) => a + PESOS[k] * f[k], 0) * 1000) / 10;
  return { json: { clave: 'radar-' + semana + '-' + (i + 1), titulo: o.titulo, segmento_codigo: o.segmento, angulo: o.angulo, formato: o.formato, puntuacion, desglose: { ...f, base: o.base || '' } } };
}).sort((a, b) => b.json.puntuacion - a.json.puntuacion);`;

export const INTERPRETAR_HF = String.raw`
// Igual que src/lib/higgsfield.ts → interpretar. Solo «completed» con URL cuenta como éxito.
const MOTIVOS = { completed: 'Terminó sin URL de vídeo.', nsfw: 'Contenido moderado por Higgsfield.', failed: 'La generación falló.', canceled: 'La petición fue cancelada.', cancelled: 'La petición fue cancelada.' };
const TERMINALES = new Set(['completed', 'nsfw', 'failed', 'canceled', 'cancelled']);
return $input.all().map((it) => {
  const r = it.json;
  const estado = String(r.status || '');
  const url = r.video && r.video.url;
  if (estado === 'completed' && url) return { json: { request_id: r.request_id, ok: true, terminal: true, url } };
  return { json: { request_id: r.request_id, ok: false, terminal: TERMINALES.has(estado), estado, motivo: MOTIVOS[estado] || ('Estado no terminal: ' + estado + '.') } };
});`;

export const NORMALIZAR_CORREO = String.raw`
// Gmail (simple=false) → correo limpio para HERMES.
return $input.all().map((it) => {
  const j = it.json;
  const deTexto = (j.from && (j.from.text || (j.from.value && j.from.value[0] && j.from.value[0].address))) || j.From || '';
  const email = (String(deTexto).match(/[\w.+-]+@[\w.-]+\.\w+/) || [''])[0].toLowerCase();
  const cuerpo = String(j.text || j.textPlain || j.snippet || '').replace(/\n{3,}/g, '\n\n').slice(0, 6000);
  return { json: { mensaje_id: j.id, hilo_id: j.threadId, de: email || String(deTexto), de_nombre: String(deTexto).replace(/<.*>/, '').trim(), para: (j.to && j.to.text) || '', asunto: String(j.subject || j.Subject || '(sin asunto)').slice(0, 300), cuerpo } };
});`;

export const PETICION_LECTURA = String.raw`
// Prepara la lectura de una factura recibida con Claude (Sonnet 5.5): PDF como documento, foto como imagen.
// El modelo solo transcribe; las cuentas y los avisos los pone el nodo siguiente (VALIDAR_RECIBIDA).
const IMAGENES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const PROMPT = 'Eres el lector de facturas de A.R.E.S. Lee esta factura RECIBIDA por ARES IA SYSTEMS S.L. (el cliente) y transcribe los datos del PROVEEDOR que la emite. '
  + 'Devuelve solo un objeto JSON, sin texto alrededor, con estas claves: proveedor, proveedor_nif, numero, fecha (AAAA-MM-DD), concepto (máx. 120 caracteres), '
  + 'base, iva_pct, iva, retencion, total (números con punto decimal, sin símbolo de moneda), es_factura (true/false), legible (true/false), notas. '
  + 'Si un dato no aparece, pon null: no lo calcules ni lo inventes. Si hay varios tipos de IVA, pon en notas cada base y cuota y deja iva_pct a null.';
return $input.all().map((it) => {
  const d = it.json;
  const tipo = d.mime === 'application/pdf' ? 'document' : IMAGENES.includes(d.mime) ? 'image' : null;
  if (!tipo) return { json: { recibida_id: d.recibida_id, documento_id: d.documento_id, sin_lectura: 'Formato ' + d.mime + ': el agente no puede leerlo; rellena los datos a mano o súbela en PDF o JPG.' } };
  return { json: { recibida_id: d.recibida_id, documento_id: d.documento_id, peticion: {
    model: 'claude-sonnet-5-5', max_tokens: 1200, temperature: 0,
    messages: [{ role: 'user', content: [{ type: tipo, source: { type: 'base64', media_type: d.mime, data: d.b64 } }, { type: 'text', text: PROMPT }] }],
  } } };
});`;

export const VALIDAR_RECIBIDA = String.raw`
// Igual que src/lib/hacienda.ts → validarRecibida. La IA transcribe; el código completa, comprueba y avisa. Nunca confirma.
const TIPOS = [0, 4, 10, 21];
const c = (x) => Math.round(x * 100);
const e = (x) => x / 100;
const fmt = (x) => (x / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const aNumero = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[\s€]/g, '').replace(/eur$/i, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const nifValido = (nif) => {
  const n = nif.toUpperCase().replace(/[\s-]/g, '');
  const letras = 'TRWAGMYFPDXBNJZSQVHLCKE';
  if (/^\d{8}[A-Z]$/.test(n)) return letras[Number(n.slice(0, 8)) % 23] === n[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(n)) return letras[Number('XYZ'.indexOf(n[0]) + n.slice(1, 8)) % 23] === n[8];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(n)) {
    const d = n.slice(1, 8).split('').map(Number);
    let suma = 0;
    d.forEach((x, i) => { if (i % 2 === 0) { const y = x * 2; suma += Math.floor(y / 10) + (y % 10); } else suma += x; });
    const control = (10 - (suma % 10)) % 10;
    return n[8] === String(control) || n[8] === 'JABCDEFGHI'[control];
  }
  return false;
};
const normalizarNif = (v) => {
  if (typeof v !== 'string') return null;
  const n = v.toUpperCase().replace(/[\s.\-/]/g, '');
  if (!n) return null;
  if (n.startsWith('ES') && nifValido(n.slice(2))) return n.slice(2);
  return n;
};
const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const texto = (v, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

function validar(d) {
  const avisos = [];
  let base = aNumero(d.base), iva = aNumero(d.iva), total = aNumero(d.total), pct = aNumero(d.iva_pct);
  const ret = aNumero(d.retencion) ?? 0;
  const retC = c(ret);
  if (pct == null && base != null && iva != null && base > 0) {
    const calc = (iva / base) * 100;
    const t = TIPOS.find((x) => Math.abs(x - calc) < 0.3);
    if (t != null) pct = t;
  }
  if (base == null && total != null && pct != null) base = e(Math.round(((c(total) + retC) * 100) / (100 + pct)));
  if (iva == null && base != null && pct != null) iva = e(Math.round((c(base) * pct) / 100));
  if (base != null && iva == null && pct == null) iva = 0;
  if (total == null && base != null && iva != null) total = e(c(base) + c(iva) - retC);
  const datos = {
    proveedor: texto(d.proveedor), proveedor_nif: normalizarNif(d.proveedor_nif), numero: texto(d.numero, 60),
    fecha: esFecha(d.fecha) ? d.fecha : null, concepto: texto(d.concepto, 300),
    base: base ?? 0, iva_pct: pct, iva: iva ?? 0, retencion: ret, total: total ?? 0,
  };
  if (!datos.proveedor) avisos.push('Falta el nombre del proveedor.');
  if (!datos.proveedor_nif) avisos.push('Falta el NIF del proveedor: sin él la factura no da derecho a deducir el IVA.');
  else if (!nifValido(datos.proveedor_nif)) {
    avisos.push(/^[A-Z]{2}[0-9A-Z]{2,13}$/.test(datos.proveedor_nif)
      ? 'NIF extranjero (' + datos.proveedor_nif + '): revisa si es una adquisición intracomunitaria o con inversión del sujeto pasivo.'
      : 'El NIF del proveedor no es válido.');
  }
  if (!datos.numero) avisos.push('Falta el número de factura.');
  if (!datos.fecha) avisos.push('Falta la fecha de la factura.');
  else if (datos.fecha > hoy) avisos.push('La fecha de la factura es posterior a hoy.');
  if (!(c(datos.base) > 0) && !(c(datos.total) > 0)) avisos.push('Sin importes: rellena base, IVA y total.');
  if (pct != null && !TIPOS.includes(pct)) avisos.push('Tipo de IVA del ' + pct + ' %: poco habitual, compruébalo.');
  if (pct != null && base != null && iva != null) {
    const esperado = Math.round((c(base) * pct) / 100);
    if (Math.abs(esperado - c(iva)) > 2) avisos.push('El IVA no cuadra: ' + fmt(c(base)) + ' al ' + pct + ' % son ' + fmt(esperado) + ', y la factura dice ' + fmt(c(iva)) + '.');
  }
  if (base != null && iva != null && total != null) {
    const suma = c(base) + c(iva) - retC;
    if (Math.abs(suma - c(total)) > 2) avisos.push('El total no cuadra: base ' + fmt(c(base)) + ' + IVA ' + fmt(c(iva)) + (retC ? ' − retención ' + fmt(retC) : '') + ' = ' + fmt(suma) + ', y la factura dice ' + fmt(c(total)) + '.');
  }
  return { datos, avisos };
}

const ref = $('Petición de lectura').first().json;
return $input.all().map((it) => {
  const r = it.json;
  if (ref.sin_lectura) return { json: { recibida_id: ref.recibida_id, documento_id: ref.documento_id, ok: false, estado_doc: 'revisar', datos: {}, avisos: [ref.sin_lectura], extraido: null } };
  const bruto = Array.isArray(r.content) ? r.content.filter((b) => b.type === 'text').map((b) => b.text).join('') : '';
  let leido = null;
  try { leido = JSON.parse(bruto.replace(/^\s*\x60{3}(?:json)?/i, '').replace(/\x60{3}\s*$/, '').trim()); } catch (err) { leido = null; }
  if (!leido || typeof leido !== 'object') {
    const motivo = r.error ? ('El lector no respondió (' + (r.error.message || r.error.type || 'error') + ').') : 'El lector no devolvió datos legibles.';
    return { json: { recibida_id: ref.recibida_id, documento_id: ref.documento_id, ok: false, estado_doc: 'error', datos: {}, avisos: [motivo + ' Rellena los datos a mano.'], extraido: null } };
  }
  const v = validar(leido);
  if (leido.es_factura === false) v.avisos.unshift('El documento no parece una factura.');
  if (leido.legible === false) v.avisos.unshift('La imagen no se lee bien: revisa cada dato o haz otra foto.');
  if (typeof leido.notas === 'string' && leido.notas.trim()) v.avisos.push('Nota del lector: ' + leido.notas.trim().slice(0, 300));
  return { json: { recibida_id: ref.recibida_id, documento_id: ref.documento_id, ok: true, estado_doc: 'leido', datos: v.datos, avisos: v.avisos, extraido: leido } };
});`;
