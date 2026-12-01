#!/usr/bin/env node
// Valida los flujos de /n8n antes de importarlos: estructura, conexiones, subnodos de IA,
// respuestas de webhook alcanzables, código compilable, rutas únicas y ausencia de secretos.
import { readFileSync, readdirSync } from 'node:fs';

const TIPOS = {
  'n8n-nodes-base.webhook': [2], 'n8n-nodes-base.respondToWebhook': [1.1], 'n8n-nodes-base.code': [2], 'n8n-nodes-base.postgres': [2.5],
  'n8n-nodes-base.postgresTool': [2.5], 'n8n-nodes-base.set': [3.4], 'n8n-nodes-base.httpRequest': [4.2], 'n8n-nodes-base.httpRequestTool': [4.2],
  'n8n-nodes-base.if': [2.2], 'n8n-nodes-base.switch': [3.2], 'n8n-nodes-base.scheduleTrigger': [1.2], 'n8n-nodes-base.gmailTrigger': [1.2],
  'n8n-nodes-base.gmail': [2.1], 'n8n-nodes-base.noOp': [1], 'n8n-nodes-base.stickyNote': [1],
  '@n8n/n8n-nodes-langchain.agent': [1.7], '@n8n/n8n-nodes-langchain.chainLlm': [1.5], '@n8n/n8n-nodes-langchain.lmChatAnthropic': [1.3],
  '@n8n/n8n-nodes-langchain.lmChatOpenAi': [1.2], '@n8n/n8n-nodes-langchain.outputParserStructured': [1.2], '@n8n/n8n-nodes-langchain.memoryPostgresChat': [1.3],
};
const DISPARADORES = new Set(['n8n-nodes-base.webhook', 'n8n-nodes-base.scheduleTrigger', 'n8n-nodes-base.gmailTrigger']);
const SUBNODOS = { ai_languageModel: ['lmChatAnthropic', 'lmChatOpenAi'], ai_outputParser: ['outputParserStructured'], ai_memory: ['memoryPostgresChat'], ai_tool: ['postgresTool', 'httpRequestTool'] };
const SECRETOS = /(sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[bp]-[0-9A-Za-z-]{10,}|ghp_[A-Za-z0-9]{30,})/;
const MODELOS_VALIDOS = new Set(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'gpt-5-mini']);

const errores = [];
const avisos = [];
const rutas = new Map();
const archivos = readdirSync('n8n').filter((f) => /^\d{2}_.+\.json$/.test(f)).sort();
if (archivos.length !== 6) errores.push(`Se esperaban 6 flujos y hay ${archivos.length}.`);

for (const archivo of archivos) {
  const err = (m) => errores.push(`${archivo}: ${m}`);
  const texto = readFileSync(`n8n/${archivo}`, 'utf8');
  let w;
  try { w = JSON.parse(texto); } catch (e) { err(`JSON no válido (${e.message})`); continue; }
  if (SECRETOS.test(texto)) err('contiene algo con forma de secreto (clave, token o certificado).');
  if (texto.includes('REEMPLAZAR')) avisos.push(`${archivo}: tiene valores REEMPLAZAR en «Ajustes» (URL de Evolution y WhatsApp del owner).`);
  if (!w.name || !Array.isArray(w.nodes) || typeof w.connections !== 'object') { err('faltan name, nodes o connections.'); continue; }

  const porNombre = new Map();
  const ids = new Set();
  for (const n of w.nodes) {
    if (porNombre.has(n.name)) err(`nombre de nodo repetido: ${n.name}`);
    if (ids.has(n.id)) err(`id repetido: ${n.id}`);
    porNombre.set(n.name, n); ids.add(n.id);
    if (!TIPOS[n.type]) err(`tipo desconocido: ${n.type} (${n.name})`);
    else if (!TIPOS[n.type].includes(n.typeVersion)) err(`versión ${n.typeVersion} no prevista para ${n.type} (${n.name})`);
    if (!Array.isArray(n.position) || n.position.length !== 2) err(`posición no válida en ${n.name}`);
    for (const [tipo, c] of Object.entries(n.credentials ?? {})) if (!c?.name) err(`credencial ${tipo} sin nombre en ${n.name}`);
    if (n.type === 'n8n-nodes-base.webhook') {
      const p = n.parameters.path;
      if (rutas.has(p)) err(`ruta de webhook repetida «${p}» (también en ${rutas.get(p)})`);
      rutas.set(p, archivo);
      if (!n.webhookId) err(`webhook sin webhookId: ${n.name}`);
      if (n.parameters.authentication !== 'headerAuth' && p !== 'ares-higgsfield') err(`webhook sin autenticación: ${n.name}`);
    }
    if (n.type === 'n8n-nodes-base.code') {
      try { new Function('$input', '$', '$now', '$json', n.parameters.jsCode); } catch (e) { err(`código que no compila en «${n.name}»: ${e.message}`); }
    }
    if (n.type.endsWith('lmChatAnthropic') || n.type.endsWith('lmChatOpenAi')) {
      if (!MODELOS_VALIDOS.has(n.parameters.model?.value)) err(`modelo no previsto en ${n.name}: ${n.parameters.model?.value}`);
    }
    // Expresiones con llaves equilibradas
    const recorrer = (v, ruta) => {
      if (typeof v === 'string' && v.startsWith('=') && (v.match(/\{\{/g) ?? []).length !== (v.match(/\}\}/g) ?? []).length) err(`llaves {{ }} desequilibradas en ${n.name} → ${ruta}`);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) recorrer(x, `${ruta}.${k}`);
    };
    recorrer(n.parameters, 'parameters');
  }

  // Conexiones
  const entrantes = new Map();
  const salientesMain = new Map();
  const subA = new Map(); // subnodo → raíces
  for (const [origen, tipos] of Object.entries(w.connections)) {
    if (!porNombre.has(origen)) err(`conexión desde nodo inexistente: ${origen}`);
    for (const [tipo, salidas] of Object.entries(tipos)) {
      salidas.forEach((destinos) => destinos.forEach((d) => {
        if (!porNombre.has(d.node)) err(`conexión hacia nodo inexistente: ${origen} → ${d.node}`);
        if (d.type !== tipo) err(`tipo de conexión incoherente ${origen} → ${d.node}`);
        if (tipo === 'main') {
          entrantes.set(d.node, (entrantes.get(d.node) ?? 0) + 1);
          salientesMain.set(origen, [...(salientesMain.get(origen) ?? []), d.node]);
        } else {
          const n = porNombre.get(origen);
          if (n && !SUBNODOS[tipo]?.some((s) => n.type.endsWith(s))) err(`${origen} no puede conectarse como ${tipo}`);
          subA.set(origen, [...(subA.get(origen) ?? []), d.node]);
          const raiz = porNombre.get(d.node);
          if (raiz) raiz.__ia = { ...(raiz.__ia ?? {}), [tipo]: (raiz.__ia?.[tipo] ?? 0) + 1 };
        }
      }));
    }
  }
  for (const n of w.nodes) {
    const esSub = Object.values(SUBNODOS).flat().some((s) => n.type.endsWith(s));
    if (esSub && !subA.has(n.name)) err(`subnodo de IA sin conectar: ${n.name}`);
    if (esSub && (subA.get(n.name)?.length ?? 0) > 1) err(`subnodo conectado a varias raíces: ${n.name}`);
    if (!esSub && !DISPARADORES.has(n.type) && n.type !== 'n8n-nodes-base.stickyNote' && !entrantes.has(n.name)) err(`nodo huérfano (sin entrada): ${n.name}`);
    if (n.type.endsWith('.agent') || n.type.endsWith('.chainLlm')) {
      if (n.__ia?.ai_languageModel !== 1) err(`${n.name} necesita exactamente un modelo (tiene ${n.__ia?.ai_languageModel ?? 0})`);
      if (n.type.endsWith('.chainLlm') && n.parameters.hasOutputParser && n.__ia?.ai_outputParser !== 1) err(`${n.name} pide parser y no lo tiene`);
    }
    delete n.__ia;
  }
  // Cada webhook con «responseNode» debe alcanzar al menos un «Respond to Webhook»
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.webhook' && x.parameters.responseMode === 'responseNode')) {
    const vistos = new Set([n.name]);
    const cola = [n.name];
    let alcanza = false;
    while (cola.length) {
      const a = cola.shift();
      for (const b of salientesMain.get(a) ?? []) {
        if (porNombre.get(b)?.type === 'n8n-nodes-base.respondToWebhook') alcanza = true;
        if (!vistos.has(b)) { vistos.add(b); cola.push(b); }
      }
    }
    if (!alcanza) err(`el webhook «${n.name}» no llega a ningún «Respond to Webhook»`);
  }
  console.log(`✓ ${archivo}: ${w.nodes.length} nodos, ${Object.keys(w.connections).length} orígenes de conexión`);
}

for (const a of new Set(avisos)) console.log(`  aviso: ${a}`);
if (errores.length) {
  console.error(`\n${errores.length} errores:`);
  for (const e of errores) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log(`\nFlujos válidos. Webhooks: ${[...rutas.keys()].map((r) => '/webhook/' + r).join(', ')}`);
