// Piezas comunes para generar los flujos de n8n de A.R.E.S.
// Los flujos se generan (npm run n8n:generar) para que IDs, conexiones y lógica compartida no se desalineen.
import { createHash } from 'node:crypto';

export const N8N_URL = 'https://ares-n8n.7dklrk.easypanel.host';
export const APP_URL = 'https://aresiasystem.vercel.app';

// Credenciales: n8n pide asignarlas al importar. Los nombres son los que hay que crear (ver n8n/README.md).
export const CRED = {
  postgres: { postgres: { id: 'ares-postgres', name: 'ARES Postgres' } },
  anthropic: { anthropicApi: { id: 'ares-anthropic', name: 'Anthropic ARES' } },
  openai: { openAiApi: { id: 'ares-openai', name: 'OpenAI ARES' } },
  appKey: { httpHeaderAuth: { id: 'ares-app-key', name: 'ARES App → n8n' } },
  evolution: { httpHeaderAuth: { id: 'ares-evolution', name: 'Evolution API ARES' } },
  evolutionEntrada: { httpHeaderAuth: { id: 'ares-evolution-entrada', name: 'Evolution → n8n' } },
  gmail: { gmailOAuth2: { id: 'ares-gmail', name: 'Gmail ARES' } },
  higgsfield: { httpHeaderAuth: { id: 'ares-higgsfield', name: 'Higgsfield API' } },
};

// Modelos según el trabajo (CLAUDE.md): Haiku enruta/clasifica, Sonnet conversa/redacta, Opus lo complejo, Fable planifica.
export const MODELOS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5', fable: 'claude-fable-5-2', openai: 'gpt-5-mini' };

const uid = (semilla) => {
  const h = createHash('sha1').update(semilla).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

export class Flujo {
  constructor(nombre, descripcion) {
    this.nombre = nombre;
    this.w = {
      name: nombre,
      nodes: [],
      connections: {},
      settings: { executionOrder: 'v1', timezone: 'Europe/Madrid', saveManualExecutions: true, callerPolicy: 'workflowsFromSameOwner' },
      staticData: null,
      pinData: {},
      meta: { templateCredsSetupCompleted: false, descripcion },
      tags: [{ name: 'A.R.E.S.' }],
      active: false,
    };
  }
  nodo(name, type, typeVersion, parameters, position, extra = {}) {
    if (this.w.nodes.some((n) => n.name === name)) throw new Error(`Nodo repetido: ${name}`);
    this.w.nodes.push({ parameters, id: uid(`${this.nombre}/${name}`), name, type, typeVersion, position, ...extra });
    return name;
  }
  con(de, a, { salida = 0, entrada = 0, tipo = 'main' } = {}) {
    const c = (this.w.connections[de] ??= {});
    const lista = (c[tipo] ??= []);
    while (lista.length <= salida) lista.push([]);
    lista[salida].push({ node: a, type: tipo, index: entrada });
  }
  cadena(...nombres) { for (let i = 0; i < nombres.length - 1; i++) this.con(nombres[i], nombres[i + 1]); }
  ia(subnodo, raiz, tipo) { this.con(subnodo, raiz, { tipo }); }
  nota(texto, position, ancho = 420, alto = 220) {
    return this.nodo(`Nota ${this.w.nodes.length + 1}`, 'n8n-nodes-base.stickyNote', 1, { content: texto, width: ancho, height: alto, color: 4 }, position);
  }
  json() { return this.w; }
}

// ---------- constructores de nodos ----------
export const webhook = (f, name, path, pos, { auth = 'app', responder = true } = {}) =>
  f.nodo(name, 'n8n-nodes-base.webhook', 2, {
    httpMethod: 'POST', path, authentication: 'headerAuth', responseMode: responder ? 'responseNode' : 'onReceived', options: {},
  }, pos, { webhookId: uid(`webhook/${path}`), credentials: auth === 'evolution' ? CRED.evolutionEntrada : CRED.appKey });

export const responder = (f, name, cuerpo, pos, codigo = 200) =>
  f.nodo(name, 'n8n-nodes-base.respondToWebhook', 1.1, { respondWith: 'json', responseBody: `={{ JSON.stringify(${cuerpo}) }}`, options: { responseCode: codigo } }, pos);

export const codigo = (f, name, jsCode, pos, modo = 'runOnceForAllItems') =>
  f.nodo(name, 'n8n-nodes-base.code', 2, { mode: modo, jsCode }, pos);

export const sql = (f, name, query, params, pos, extra = {}) =>
  f.nodo(name, 'n8n-nodes-base.postgres', 2.5, {
    operation: 'executeQuery', query, options: params ? { queryReplacement: `={{ ${params} }}` } : {},
  }, pos, { credentials: CRED.postgres, alwaysOutputData: true, ...extra });

export const ajustes = (f, pos, extra = [], nombre = 'Ajustes') => f.nodo(nombre, 'n8n-nodes-base.set', 3.4, {
  assignments: {
    assignments: [
      ['APP_URL', APP_URL], ['N8N_URL', N8N_URL],
      ['EVOLUTION_URL', 'https://REEMPLAZAR-evolution-api.7dklrk.easypanel.host'], ['INSTANCIA', 'ares'],
      ['OWNER_WHATSAPP', 'REEMPLAZAR_whatsapp_del_owner_con_prefijo_34'],
      ...extra,
    ].map(([name, value]) => ({ id: uid(`ajuste/${name}`), name, value, type: 'string' })),
  },
  includeOtherFields: true, options: {},
}, pos);

export const http = (f, name, { metodo = 'POST', url, cuerpo, cred = 'appKey', timeout = 30000 }, pos, extra = {}) =>
  f.nodo(name, 'n8n-nodes-base.httpRequest', 4.2, {
    method: metodo, url, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    ...(cuerpo ? { sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify(${cuerpo}) }}` } : {}),
    options: { timeout },
  }, pos, { credentials: CRED[cred], ...extra });

export const avisoOwner = (f, name, texto, pos) =>
  http(f, name, {
    url: `={{ $('Ajustes').first().json.EVOLUTION_URL }}/message/sendText/{{ $('Ajustes').first().json.INSTANCIA }}`,
    cuerpo: `{ number: $('Ajustes').first().json.OWNER_WHATSAPP, text: ${texto} }`, cred: 'evolution', timeout: 15000,
  }, pos, { onError: 'continueRegularOutput' });

export const modelo = (f, name, clave, pos, { maxTokens = 1500, temperatura = 0.3 } = {}) => clave === 'openai'
  ? f.nodo(name, '@n8n/n8n-nodes-langchain.lmChatOpenAi', 1.2, { model: { __rl: true, mode: 'id', value: MODELOS.openai }, options: { maxTokens, temperature: temperatura } }, pos, { credentials: CRED.openai })
  : f.nodo(name, '@n8n/n8n-nodes-langchain.lmChatAnthropic', 1.3, { model: { __rl: true, mode: 'id', value: MODELOS[clave] }, options: { maxTokensToSample: maxTokens, temperature: temperatura } }, pos, { credentials: CRED.anthropic });

export const agenteIA = (f, name, texto, sistema, pos, { iteraciones = 6, conError = false } = {}) =>
  f.nodo(name, '@n8n/n8n-nodes-langchain.agent', 1.7, {
    // Un texto con {{ }} solo se evalúa como expresión si empieza por «=».
    promptType: 'define', text: texto, options: { systemMessage: sistema.includes('{{') ? `=${sistema}` : sistema, maxIterations: iteraciones },
  }, pos, conError ? { onError: 'continueErrorOutput' } : {});

export const cadenaIA = (f, name, texto, sistema, pos) =>
  f.nodo(name, '@n8n/n8n-nodes-langchain.chainLlm', 1.5, {
    promptType: 'define', text: texto, hasOutputParser: true,
    messages: { messageValues: [{ type: 'SystemMessagePromptTemplate', message: sistema }] },
  }, pos, { retryOnFail: true, maxTries: 2 });

export const esquema = (f, name, schema, pos) =>
  f.nodo(name, '@n8n/n8n-nodes-langchain.outputParserStructured', 1.2, { schemaType: 'manual', inputSchema: JSON.stringify(schema, null, 2) }, pos);

export const memoria = (f, name, clave, pos) =>
  f.nodo(name, '@n8n/n8n-nodes-langchain.memoryPostgresChat', 1.3, { sessionIdType: 'customKey', sessionKey: clave, tableName: 'n8n_chat_ares', contextWindowLength: 12 }, pos, { credentials: CRED.postgres });

export const herramientaSql = (f, name, descripcion, query, pos, params) =>
  f.nodo(name, 'n8n-nodes-base.postgresTool', 2.5, {
    descriptionType: 'manual', toolDescription: descripcion, operation: 'executeQuery', query,
    options: params ? { queryReplacement: `={{ ${params} }}` } : {},
  }, pos, { credentials: CRED.postgres });

export const herramientaAgente = (f, name, descripcion, ruta, cuerpo, pos) =>
  f.nodo(name, 'n8n-nodes-base.httpRequestTool', 4.2, {
    toolDescription: descripcion, method: 'POST', url: `${N8N_URL}/webhook/${ruta}`,
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify(${cuerpo}) }}`, options: { timeout: 60000 },
  }, pos, { credentials: CRED.appKey });

export const si = (f, name, expresion, pos) => f.nodo(name, 'n8n-nodes-base.if', 2.2, {
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 },
    conditions: [{ id: uid(`${name}/c`), leftValue: `={{ ${expresion} }}`, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and',
  },
  options: {},
}, pos);

/** Switch por el valor de un campo. Las salidas siguen el orden de `valores`; la última es «otro». */
export const segun = (f, name, campo, valores, pos) => f.nodo(name, 'n8n-nodes-base.switch', 3.2, {
  rules: {
    values: valores.map((v) => ({
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 },
        conditions: [{ id: uid(`${name}/${v}`), leftValue: `={{ ${campo} }}`, rightValue: v, operator: { type: 'string', operation: 'equals' } }],
        combinator: 'and',
      },
      renameOutput: true, outputKey: v,
    })),
  },
  options: { fallbackOutput: 'extra', renameFallbackOutput: 'otro' },
}, pos);

export const programa = (f, name, regla, pos) => f.nodo(name, 'n8n-nodes-base.scheduleTrigger', 1.2, { rule: { interval: [regla] } }, pos);

/** Llamada directa a la API de Anthropic (credencial «Anthropic ARES»): para leer PDF e imágenes, que los nodos de chat no admiten. */
export const httpAnthropic = (f, name, cuerpo, pos, extra = {}) =>
  f.nodo(name, 'n8n-nodes-base.httpRequest', 4.2, {
    method: 'POST', url: 'https://api.anthropic.com/v1/messages',
    authentication: 'predefinedCredentialType', nodeCredentialType: 'anthropicApi',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'anthropic-version', value: '2023-06-01' }] },
    sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify(${cuerpo}) }}`,
    options: { timeout: 120000 },
  }, pos, { credentials: CRED.anthropic, onError: 'continueRegularOutput', ...extra });
