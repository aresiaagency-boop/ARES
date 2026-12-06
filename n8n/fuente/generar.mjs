#!/usr/bin/env node
// Genera los 7 flujos de n8n de A.R.E.S. en /n8n. Uso: npm run n8n:generar
import { writeFileSync } from 'node:fs';
import {
  Flujo, webhook, responder, codigo, sql, ajustes, http, avisoOwner, modelo, agenteIA, cadenaIA, esquema, memoria,
  herramientaSql, herramientaAgente, si, segun, programa, httpAnthropic,
} from './comun.mjs';
import { REGLAS_FIJAS, NORMALIZAR_EVOLUTION, PUNTUAR_LEAD, CALCULAR_IMPORTES, PRUEBA_PREVIA, PUNTUAR_OPORTUNIDADES, INTERPRETAR_HF, NORMALIZAR_CORREO, PETICION_LECTURA, VALIDAR_RECIBIDA } from './logica.mjs';

const A = (n) => `$('${n}').first().json`;
const ITEM = (n) => `$('${n}').item.json`;

// =====================================================================================
// 00 · ARES — orquestador de WhatsApp (Evolution API), chat web y cola de la consola
// =====================================================================================
function ares() {
  const f = new Flujo('00 · ARES — Orquestador (WhatsApp · web · consola)', 'Recibe WhatsApp y chat web, aplica reglas fijas, clasifica con Haiku 5.5, responde con Sonnet 5.5 usando a los demás agentes como herramientas y entrega por el mismo canal.');
  f.nota('## ARES · orquestador\nWhatsApp → **/webhook/ares-whatsapp** (Evolution API, cabecera x-ares-key).\nWeb y consola → **/webhook/ares-orquestador**.\nReglas fijas antes del modelo: baja inmediata (LSSI art. 21) y paso a persona. ARES se presenta como IA (art. 50 RIA).\nRespaldo: si Anthropic falla, responde OpenAI sin herramientas.', [-80, -420], 520, 240);

  // Entradas
  webhook(f, 'WhatsApp (Evolution)', 'ares-whatsapp', [0, 0], { auth: 'evolution', responder: false });
  codigo(f, 'Normalizar Evolution', NORMALIZAR_EVOLUTION, [220, 0]);
  webhook(f, 'Web y consola', 'ares-orquestador', [0, 300]);
  segun(f, '¿Qué llega?', '$json.body.accion || "chat"', ['chat', 'orden', 'modo'], [220, 300]);
  codigo(f, 'Normalizar web', `return $input.all().map((it) => { const b = it.json.body; return { json: { canal: 'web', externo_id: String(b.externo_id), texto: String(b.texto || '').slice(0, 1000), nombre: null, msg_id: null, ya_registrado: true } }; });`, [440, 220]);
  f.cadena('WhatsApp (Evolution)', 'Normalizar Evolution');
  f.con('Web y consola', '¿Qué llega?');
  f.con('¿Qué llega?', 'Normalizar web', { salida: 0 });

  ajustes(f, [660, 100]);
  f.con('Normalizar Evolution', 'Ajustes');
  f.con('Normalizar web', 'Ajustes');

  sql(f, 'Registrar mensaje', `WITH c AS (
  INSERT INTO conversaciones (canal, externo_id) VALUES ($1, $2)
  ON CONFLICT (canal, externo_id) DO UPDATE SET ultima = now()
  RETURNING id, estado, contacto_id
), ins AS (
  INSERT INTO mensajes (conversacion_id, rol, texto, externo_msg_id)
  SELECT id, 'cliente', $3, nullif($4, '') FROM c WHERE NOT $5::boolean
  ON CONFLICT (externo_msg_id) WHERE externo_msg_id IS NOT NULL DO NOTHING
  RETURNING id
)
SELECT c.id AS conversacion_id, c.estado, c.contacto_id,
  ($5::boolean OR EXISTS (SELECT 1 FROM ins)) AS nuevo,
  (SELECT count(*)::int FROM mensajes m WHERE m.conversacion_id = c.id AND m.rol = 'agente') AS respuestas_previas
FROM c;`, `[$json.canal, $json.externo_id, $json.texto, $json.msg_id || '', Boolean($json.ya_registrado)]`, [880, 100]);
  f.con('Ajustes', 'Registrar mensaje');

  si(f, '¿Nuevo y en modo IA?', `$json.nuevo === true && $json.estado === 'ia'`, [1100, 100]);
  f.con('Registrar mensaje', '¿Nuevo y en modo IA?');
  codigo(f, 'Unificar entrada', `return [{ json: { ...${A('Ajustes')}, ...$input.first().json } }];`, [1320, 60]);
  f.con('¿Nuevo y en modo IA?', 'Unificar entrada', { salida: 0 });
  si(f, '¿Es web?', `${A('Ajustes')}.canal === 'web'`, [1320, 280]);
  f.con('¿Nuevo y en modo IA?', '¿Es web?', { salida: 1 });
  responder(f, 'Responder: modo humano', `{ ok: true, respuesta: $('Registrar mensaje').first().json.estado === 'cerrada'
    ? 'Pediste la baja y esta conversación está cerrada: no te escribiremos. Si quieres que te atendamos de nuevo, escríbenos a aresiaagency@gmail.com.'
    : 'Una persona del equipo está llevando esta conversación y te contestará por aquí.' }`, [1540, 260]);
  f.con('¿Es web?', 'Responder: modo humano', { salida: 0 });

  codigo(f, 'Reglas fijas', REGLAS_FIJAS, [1540, 60]);
  f.con('Unificar entrada', 'Reglas fijas');
  segun(f, 'Regla', '$json.regla', ['baja', 'humano', 'ia'], [1760, 60]);
  f.con('Reglas fijas', 'Regla');

  // Baja: inmediata y sin modelo
  sql(f, 'Aplicar baja', `UPDATE contactos SET baja = now(), consentimiento_comercial = false, actualizado = now()
WHERE id = (SELECT contacto_id FROM conversaciones WHERE id = $1) OR ($2 = 'whatsapp' AND telefono IN ($3, '+' || $3));
UPDATE conversaciones SET estado = 'cerrada' WHERE id = $1;
SELECT 'Hecho: no volveremos a escribirte. Si quieres que borremos tus datos, dilo aquí o en aresiaagency@gmail.com.' AS respuesta, 'baja' AS intencion, 'ares' AS agente_destino;`,
  `[${A('Unificar entrada')}.conversacion_id, ${A('Unificar entrada')}.canal, ${A('Unificar entrada')}.externo_id]`, [1980, -160]);
  f.con('Regla', 'Aplicar baja', { salida: 0 });
  // Humano
  sql(f, 'Pasar a humano', `UPDATE conversaciones SET estado = 'humano' WHERE id = $1;
INSERT INTO auditoria (actor, agente, accion, objeto) VALUES ('agente:ares', 'ares', 'pasar_a_humano', 'conversacion:' || $1);
SELECT 'Te paso con una persona del equipo. Te escribirá por aquí en cuanto esté disponible (horario de Palma).' AS respuesta, 'humano' AS intencion, 'humano' AS agente_destino;`,
  `[${A('Unificar entrada')}.conversacion_id]`, [1980, 20]);
  f.con('Regla', 'Pasar a humano', { salida: 1 });
  avisoOwner(f, 'Avisar al owner (humano)', `'ARES: ' + ${A('Unificar entrada')}.canal + ' ' + ${A('Unificar entrada')}.externo_id + ' quiere hablar con una persona: «' + ${A('Unificar entrada')}.texto + '»'`, [2200, 20]);
  f.con('Pasar a humano', 'Avisar al owner (humano)');

  // Clasificación (Haiku 5.5)
  cadenaIA(f, 'Clasificar (Haiku 5.5)', `={{ $json.texto }}`,
    'Clasificas mensajes que llegan a A.R.E.S. (agencia de agentes de IA de Palma). Devuelve solo el JSON pedido. Intenciones: presupuesto (quiere una propuesta cerrada), precios (pregunta cuánto cuesta algo del catálogo), reserva_demo (quiere ver una demo o una reunión), factura (pregunta por una factura o un pago), contenido (vídeos, redes, Estudio 4K), soporte (algo no funciona), saludo, consulta (todo lo demás). Extrae solo lo que el mensaje dice; no inventes.',
    [1980, 220]);
  f.con('Regla', 'Clasificar (Haiku 5.5)', { salida: 2 });
  modelo(f, 'Haiku 5.5', 'haiku', [1940, 440], { maxTokens: 400, temperatura: 0 });
  esquema(f, 'Esquema clasificación', {
    type: 'object', required: ['intencion', 'idioma'],
    properties: {
      intencion: { type: 'string', enum: ['presupuesto', 'precios', 'reserva_demo', 'factura', 'contenido', 'soporte', 'saludo', 'consulta'] },
      idioma: { type: 'string', enum: ['es', 'en', 'de'] },
      sector: { type: ['string', 'null'], enum: ['restauracion', 'inmobiliaria', 'clinica', 'servicios', 'comercio', 'constitucion', 'otro', null] },
      interes: { type: ['string', 'null'], description: 'flydish, hefesto, buroinstant, burofast, agora, r4, essential, growth, enterprise, estudio-4k o null' },
      urgencia: { type: 'boolean' },
      resumen: { type: 'string', description: 'Una frase.' },
    },
  }, [2100, 440]);
  f.ia('Haiku 5.5', 'Clasificar (Haiku 5.5)', 'ai_languageModel');
  f.ia('Esquema clasificación', 'Clasificar (Haiku 5.5)', 'ai_outputParser');

  // Respuesta (Sonnet 5.5) con los agentes como herramientas
  const sistemaAres = `Eres ARES, el asistente de inteligencia artificial de A.R.E.S. (Autonomous Reasoning & Execution Systems), empresa de software con IA de Palma de Mallorca. Lema: «Recuperamos tu tiempo».
Reglas que nunca rompes:
1. Si es tu primera respuesta en la conversación, empieza diciendo que eres una IA («Hola, soy ARES, la inteligencia artificial de A.R.E.S.»). Lo exige el artículo 50 del Reglamento europeo de IA.
2. Responde en el idioma del cliente (es, en, de). Mensajes cortos: como mucho 3 frases y una pregunta.
3. Precios, plazos y condiciones salen SOLO de la herramienta catalogo_y_conocimiento. Si algo no está, di que lo confirma una persona del equipo. No inventes clientes, cifras ni casos.
4. Presupuestos: usa agente_presupuestos con un brief de una frase (sector, tamaño, qué se le escapa). Nunca calcules importes tú: el presupuesto lo revisa una persona antes de enviarse.
5. Demos y contactos: usa agente_crm para registrar o actualizar al contacto con lo que haya dicho y propón dos franjas.
6. AR€S no se vende ni promete rentabilidad. No das asesoramiento legal, fiscal ni médico: lo derivas a una persona.
7. No pidas datos sensibles (salud, DNI, tarjetas, contraseñas).
8. Productos del ecosistema: FLYDISH (restaurantes), HEFESTO (inmobiliarias), BUROINSTANT (crear empresa), BUROFAST (extranjería), ÁGORA HISPANA (comunidades y asociaciones) y la plataforma R4 (construcción y rehabilitación). Sus precios, en catalogo_y_conocimiento.
9. Extranjería (residencia, NIE/TIE, arraigo, nacionalidad, reagrupación, visados): no la tramitas tú ni das asesoramiento; presenta BUROFAST y su asistente HESTIA (https://burofast.vercel.app/es). Un responsable legal confirma la ruta antes de cobrar. Asilo o protección internacional: siempre una persona y sin coste; si hay peligro, 112.
Contexto del mensaje: canal {{ $('Unificar entrada').first().json.canal }}, intención {{ $json.output.intencion }}, idioma {{ $json.output.idioma }}, respuestas previas {{ $('Unificar entrada').first().json.respuestas_previas }}.`;
  agenteIA(f, 'ARES responde (Sonnet 5.5)', `={{ $('Unificar entrada').first().json.texto }}`, sistemaAres, [2340, 220], { conError: true });
  f.con('Clasificar (Haiku 5.5)', 'ARES responde (Sonnet 5.5)');
  modelo(f, 'Sonnet 5.5', 'sonnet', [2200, 520], { maxTokens: 700, temperatura: 0.4 });
  memoria(f, 'Memoria de conversación', `={{ $('Unificar entrada').first().json.canal + ':' + $('Unificar entrada').first().json.externo_id }}`, [2340, 520]);
  herramientaSql(f, 'catalogo_y_conocimiento', 'Catálogo de A.R.E.S. (agentes, planes, servicios con precio) y preguntas frecuentes publicadas. Úsala antes de dar cualquier precio, plazo o condición.',
    `SELECT 'catalogo' AS fuente, codigo AS clave, nombre AS titulo, descripcion AS texto, precio_mensual, alta_unica, precio_unidad, unidad FROM catalogo WHERE activo
UNION ALL SELECT 'faq', tema, pregunta, respuesta, NULL, NULL, NULL, NULL FROM conocimiento WHERE activo;`, [2480, 520]);
  herramientaAgente(f, 'agente_presupuestos', 'Pide al agente de Presupuestos (Opus 5.5) una propuesta cerrada. Pásale un brief de una frase con sector, tamaño y qué se le escapa al negocio.', 'ares-presupuestos',
    `{ accion: 'brief', brief: $fromAI('brief', 'Una frase: sector, tamaño y problema del negocio', 'string'), canal: $('Unificar entrada').first().json.canal, externo_id: $('Unificar entrada').first().json.externo_id, contacto_id: $('Unificar entrada').first().json.contacto_id }`, [2620, 520]);
  herramientaAgente(f, 'agente_crm', 'Registra o actualiza al contacto en el CRM con lo que haya dicho (nombre, empresa, sector, interés, si pide demo o presupuesto, urgencia).', 'ares-crm',
    `{ accion: 'alta', canal: $('Unificar entrada').first().json.canal, externo_id: $('Unificar entrada').first().json.externo_id, nombre: $fromAI('nombre', 'Nombre de la persona si lo ha dicho', 'string'), empresa: $fromAI('empresa', 'Empresa si la ha dicho', 'string'), sector: $fromAI('sector', 'restauracion, inmobiliaria, clinica, servicios, comercio, constitucion, extranjeria, comunidad, construccion u otro', 'string'), interes: $fromAI('interes', 'flydish, hefesto, buroinstant, burofast, agora, r4, essential, growth, enterprise, estudio-4k o vacío', 'string'), pide_demo: $fromAI('pide_demo', 'true si pide demo o reunión', 'boolean'), pide_presupuesto: $fromAI('pide_presupuesto', 'true si pide presupuesto', 'boolean'), urgencia: $fromAI('urgencia', 'true si hay prisa', 'boolean'), respondio: true }`, [2760, 520]);
  f.ia('Sonnet 5.5', 'ARES responde (Sonnet 5.5)', 'ai_languageModel');
  f.ia('Memoria de conversación', 'ARES responde (Sonnet 5.5)', 'ai_memory');
  for (const h of ['catalogo_y_conocimiento', 'agente_presupuestos', 'agente_crm']) f.ia(h, 'ARES responde (Sonnet 5.5)', 'ai_tool');

  // Respaldo OpenAI (sin herramientas: solo informa y ofrece una persona)
  agenteIA(f, 'Respaldo (OpenAI)', `={{ $('Unificar entrada').first().json.texto }}`,
    'Eres ARES, la IA de A.R.E.S. (Palma de Mallorca). Estás en modo respaldo: no tienes acceso al catálogo. Preséntate como IA, no des precios ni plazos, ofrece que una persona del equipo conteste en breve y pide en una frase a qué se dedica su negocio. Responde en el idioma del cliente, en 2 frases.',
    [2580, 300]);
  f.con('ARES responde (Sonnet 5.5)', 'Respaldo (OpenAI)', { salida: 1 });
  modelo(f, 'OpenAI respaldo', 'openai', [2580, 700], { maxTokens: 300 });
  f.ia('OpenAI respaldo', 'Respaldo (OpenAI)', 'ai_languageModel');

  codigo(f, 'Preparar respuesta', `const e = ${A('Unificar entrada')};
const clas = $('Clasificar (Haiku 5.5)').isExecuted ? ($('Clasificar (Haiku 5.5)').first().json.output || {}) : {};
const j = $input.first().json;
const destino = { presupuesto: 'presupuestos', factura: 'facturas', reserva_demo: 'crm', contenido: 'estudio-viral', soporte: 'humano' };
return [{ json: { ...e, respuesta: String(j.respuesta || j.output || '').trim(), intencion: j.intencion || clas.intencion || 'consulta', agente_destino: j.agente_destino || destino[clas.intencion] || 'ares' } }];`, [2860, 120]);
  f.con('ARES responde (Sonnet 5.5)', 'Preparar respuesta', { salida: 0 });
  f.con('Respaldo (OpenAI)', 'Preparar respuesta');
  f.con('Aplicar baja', 'Preparar respuesta');
  f.con('Avisar al owner (humano)', 'Preparar respuesta');

  sql(f, 'Guardar respuesta', `INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino) VALUES ($1, 'agente', $2, $3, $4);
UPDATE mensajes SET intencion = $3, agente_destino = $4 WHERE id = (SELECT max(id) FROM mensajes WHERE conversacion_id = $1 AND rol = 'cliente');
INSERT INTO tareas_agente (agente, orden, origen, estado, salida, modelo, terminada) VALUES ('ares', 'Mensaje de ' || $5, $5, 'hecha', jsonb_build_object('intencion', $3, 'derivado', $4), '${'claude-sonnet-5-5'}', now());
SELECT $5 AS canal;`, `[$json.conversacion_id, $json.respuesta, $json.intencion, $json.agente_destino, $json.canal]`, [3080, 120]);
  f.con('Preparar respuesta', 'Guardar respuesta');
  segun(f, 'Canal de salida', '$json.canal', ['whatsapp', 'web'], [3300, 120]);
  f.con('Guardar respuesta', 'Canal de salida');
  http(f, 'Enviar por WhatsApp', {
    url: `={{ ${A('Ajustes')}.EVOLUTION_URL }}/message/sendText/{{ ${A('Ajustes')}.INSTANCIA }}`,
    cuerpo: `{ number: ${A('Preparar respuesta')}.externo_id, text: ${A('Preparar respuesta')}.respuesta }`, cred: 'evolution',
  }, [3520, 20], { retryOnFail: true, maxTries: 3 });
  f.con('Canal de salida', 'Enviar por WhatsApp', { salida: 0 });
  responder(f, 'Responder al chat web', `{ ok: true, respuesta: ${A('Preparar respuesta')}.respuesta }`, [3520, 220]);
  f.con('Canal de salida', 'Responder al chat web', { salida: 1 });

  // Órdenes del owner desde la consola
  agenteIA(f, 'ARES · consola (Sonnet 5.5)', `={{ $json.body.orden }}`,
    'Eres ARES y hablas con el owner de A.R.E.S. desde la consola. Respondes con datos reales de la base (herramienta conversaciones_recientes). Resume, prioriza y propone acciones; para cualquier envío a clientes, devuelve un borrador y recuerda que lo aprueba el owner. Español, directo, sin relleno.',
    [440, 420]);
  f.con('¿Qué llega?', 'ARES · consola (Sonnet 5.5)', { salida: 1 });
  modelo(f, 'Sonnet 5.5 consola', 'sonnet', [380, 640]);
  herramientaSql(f, 'conversaciones_recientes', 'Conversaciones y mensajes de las últimas N horas con el contacto, la intención y si están en modo IA o humano.',
    `SELECT c.id, c.canal, c.externo_id, c.estado, k.nombre, k.empresa, k.temperatura, m.rol, m.texto, m.intencion, m.creado
FROM conversaciones c LEFT JOIN contactos k ON k.id = c.contacto_id JOIN mensajes m ON m.conversacion_id = c.id
WHERE m.creado > now() - ($1 || ' hours')::interval ORDER BY c.id, m.creado LIMIT 300;`, [520, 640], `[$fromAI('horas', 'Horas hacia atrás (por defecto 24)', 'number') || 24]`);
  f.ia('Sonnet 5.5 consola', 'ARES · consola (Sonnet 5.5)', 'ai_languageModel');
  f.ia('conversaciones_recientes', 'ARES · consola (Sonnet 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [660, 420]);
  f.con('ARES · consola (Sonnet 5.5)', 'Responder a la consola');
  responder(f, 'Responder: modo', `{ ok: true }`, [440, 560]);
  f.con('¿Qué llega?', 'Responder: modo', { salida: 2 });
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [440, 700], 400);
  f.con('¿Qué llega?', 'Responder: no reconocido', { salida: 3 });

  // Cola: órdenes que la consola dejó pendientes mientras n8n no respondía
  programa(f, 'Cola cada 5 min', { field: 'minutes', minutesInterval: 5 }, [0, 900]);
  sql(f, 'Tareas pendientes', `UPDATE tareas_agente SET estado = 'en_curso' WHERE id IN (
  SELECT id FROM tareas_agente WHERE estado = 'pendiente' AND creada > now() - interval '3 days'
    AND agente IN ('ares','hermes','crm','presupuestos','facturas','hacienda','estudio-viral')
  ORDER BY creada LIMIT 10 FOR UPDATE SKIP LOCKED
) RETURNING id, agente, orden, entrada;`, null, [220, 900]);
  f.con('Cola cada 5 min', 'Tareas pendientes');
  si(f, '¿Hay tareas?', 'Boolean($json.id)', [440, 900]);
  f.con('Tareas pendientes', '¿Hay tareas?');
  http(f, 'Despachar al agente', {
    url: `={{ '${'https://ares-n8n.7dklrk.easypanel.host'}/webhook/' + ({ ares: 'ares-orquestador', hermes: 'ares-hermes', crm: 'ares-crm', presupuestos: 'ares-presupuestos', facturas: 'ares-facturas', hacienda: 'ares-hacienda', 'estudio-viral': 'ares-estudio-viral' })[$json.agente] }}`,
    cuerpo: `Object.assign({ accion: $json.orden === 'Nuevo lead desde el portal' ? 'lead_web' : 'orden', orden: $json.orden, tarea_id: $json.id }, $json.entrada || {})`, timeout: 90000,
  }, [660, 900], { onError: 'continueRegularOutput' });
  f.con('¿Hay tareas?', 'Despachar al agente', { salida: 0 });
  sql(f, 'Cerrar tarea', `UPDATE tareas_agente SET estado = CASE WHEN $2 THEN 'hecha' ELSE 'error' END, salida = $3::jsonb, terminada = now() WHERE id = $1;`,
    `[$('Tareas pendientes').item.json.id, !$json.error, JSON.stringify($json)]`, [880, 900]);
  f.con('Despachar al agente', 'Cerrar tarea');
  return f.json();
}

// =====================================================================================
// 01 · HERMES — agente de Gmail
// =====================================================================================
function hermes() {
  const f = new Flujo('01 · HERMES — Gmail', 'Lee el Gmail de A.R.E.S., clasifica, crea leads en el CRM y redacta respuestas. Nunca envía sin aprobación del owner.');
  f.nota('## HERMES · Gmail\nCada 5 min lee los no leídos de INBOX. Haiku 5.5 clasifica; Sonnet 5.5 redacta.\nEnvía SOLO correos con estado **aprobado** (el owner aprueba en la consola).\n/webhook/ares-hermes → redactar · enviar · enviar_presupuesto · orden.', [-80, -360], 520, 200);
  f.nodo('Gmail: no leídos', 'n8n-nodes-base.gmailTrigger', 1.2, {
    pollTimes: { item: [{ mode: 'everyX', value: 5, unit: 'minutes' }] }, simple: false, filters: { labelIds: ['INBOX'], readStatus: 'unread' }, options: {},
  }, [0, 0], { credentials: { gmailOAuth2: { id: 'ares-gmail', name: 'Gmail ARES' } } });
  codigo(f, 'Normalizar correo', NORMALIZAR_CORREO, [220, 0]);
  sql(f, 'Registrar correo', `INSERT INTO correos (mensaje_id, hilo_id, de, para, asunto, resumen) VALUES ($1, $2, $3, $4, $5, left($6, 280))
ON CONFLICT (mensaje_id) DO NOTHING RETURNING id;`, `[$json.mensaje_id, $json.hilo_id, $json.de, $json.para, $json.asunto, $json.cuerpo]`, [440, 0]);
  si(f, '¿Correo nuevo?', 'Boolean($json.id)', [660, 0]);
  f.cadena('Gmail: no leídos', 'Normalizar correo', 'Registrar correo', '¿Correo nuevo?');
  cadenaIA(f, 'Clasificar correo (Haiku 5.5)', `=De: {{ $('Normalizar correo').item.json.de }}\nAsunto: {{ $('Normalizar correo').item.json.asunto }}\n\n{{ $('Normalizar correo').item.json.cuerpo }}`,
    'Clasificas correos que llegan a aresiaagency@gmail.com (A.R.E.S., agencia de agentes de IA en Palma). Categorías: lead (un negocio interesado en contratar), cliente (un cliente actual), proveedor, factura (facturas o cobros), administracion (gestoría, AEAT, bancos, registros), spam, otro. Prioridad alta si es un lead, un cliente con un problema o una fecha legal. Devuelve solo el JSON. No inventes datos del remitente.',
    [880, -20]);
  f.con('¿Correo nuevo?', 'Clasificar correo (Haiku 5.5)', { salida: 0 });
  modelo(f, 'Haiku 5.5', 'haiku', [820, 200], { maxTokens: 500, temperatura: 0 });
  esquema(f, 'Esquema correo', {
    type: 'object', required: ['categoria', 'prioridad', 'resumen', 'necesita_respuesta'],
    properties: {
      categoria: { type: 'string', enum: ['lead', 'cliente', 'proveedor', 'factura', 'administracion', 'spam', 'otro'] },
      prioridad: { type: 'string', enum: ['alta', 'media', 'baja'] }, resumen: { type: 'string' }, necesita_respuesta: { type: 'boolean' },
      contacto: { type: 'object', properties: { nombre: { type: ['string', 'null'] }, empresa: { type: ['string', 'null'] }, telefono: { type: ['string', 'null'] }, sector: { type: ['string', 'null'] }, interes: { type: ['string', 'null'] } } },
    },
  }, [960, 200]);
  f.ia('Haiku 5.5', 'Clasificar correo (Haiku 5.5)', 'ai_languageModel');
  f.ia('Esquema correo', 'Clasificar correo (Haiku 5.5)', 'ai_outputParser');
  sql(f, 'Guardar clasificación', `UPDATE correos SET categoria = $2, prioridad = $3, resumen = $4, estado = CASE WHEN $2 = 'spam' THEN 'descartado' ELSE estado END WHERE id = $1 RETURNING id, categoria;`,
    `[$('Registrar correo').item.json.id, $json.output.categoria, $json.output.prioridad, $json.output.resumen]`, [1100, -20]);
  f.con('Clasificar correo (Haiku 5.5)', 'Guardar clasificación');
  si(f, '¿Es lead?', `$('Clasificar correo (Haiku 5.5)').item.json.output.categoria === 'lead'`, [1320, -120]);
  f.con('Guardar clasificación', '¿Es lead?');
  http(f, 'Alta en CRM', {
    url: `https://ares-n8n.7dklrk.easypanel.host/webhook/ares-crm`,
    cuerpo: `{ accion: 'alta', canal: 'gmail', email: $('Normalizar correo').item.json.de, nombre: ($('Clasificar correo (Haiku 5.5)').item.json.output.contacto || {}).nombre || $('Normalizar correo').item.json.de_nombre, empresa: ($('Clasificar correo (Haiku 5.5)').item.json.output.contacto || {}).empresa, telefono: ($('Clasificar correo (Haiku 5.5)').item.json.output.contacto || {}).telefono, sector: ($('Clasificar correo (Haiku 5.5)').item.json.output.contacto || {}).sector, interes: ($('Clasificar correo (Haiku 5.5)').item.json.output.contacto || {}).interes, correo_id: $('Registrar correo').item.json.id }`,
  }, [1540, -200], { onError: 'continueRegularOutput' });
  f.con('¿Es lead?', 'Alta en CRM', { salida: 0 });
  si(f, '¿Necesita respuesta?', `$('Clasificar correo (Haiku 5.5)').item.json.output.necesita_respuesta === true && $('Clasificar correo (Haiku 5.5)').item.json.output.categoria !== 'spam'`, [1540, 0]);
  f.con('¿Es lead?', '¿Necesita respuesta?', { salida: 1 });
  f.con('Alta en CRM', '¿Necesita respuesta?');
  codigo(f, 'Preparar borrador', `return [{ json: { correo_id: $('Registrar correo').item.json.id, de: $('Normalizar correo').item.json.de, asunto: $('Normalizar correo').item.json.asunto, cuerpo: $('Normalizar correo').item.json.cuerpo } }];`, [1760, -20], 'runOnceForEachItem');
  f.con('¿Necesita respuesta?', 'Preparar borrador', { salida: 0 });

  // Rama de webhook
  webhook(f, 'Órdenes para HERMES', 'ares-hermes', [0, 420]);
  segun(f, 'Acción HERMES', '$json.body.accion', ['redactar', 'enviar', 'enviar_presupuesto', 'orden'], [220, 420]);
  f.con('Órdenes para HERMES', 'Acción HERMES');
  sql(f, 'Correo a redactar', `SELECT id AS correo_id, de, asunto, resumen AS cuerpo FROM correos WHERE id = $1;`, `[$json.body.correo_id]`, [440, 300]);
  f.con('Acción HERMES', 'Correo a redactar', { salida: 0 });

  // Redacción (Sonnet 5.5) — compartida por la bandeja y por la orden «redactar»
  agenteIA(f, 'Redactar (Sonnet 5.5)', `=Redacta la respuesta a este correo.\nDe: {{ $json.de }}\nAsunto: {{ $json.asunto }}\n\n{{ $json.cuerpo }}`,
    'Eres HERMES, el agente de correo de A.R.E.S. (agentes de IA, Palma de Mallorca). Redactas respuestas en nombre del equipo, en el idioma del remitente, cálidas y breves (máx. 120 palabras), firmadas «Un saludo, A.R.E.S.». Precios y condiciones solo de la herramienta catalogo_y_conocimiento. Si piden algo legal, fiscal o un compromiso que no está en el catálogo, di que una persona del equipo lo confirma. Propón siempre un siguiente paso concreto (demo de 20 minutos, presupuesto). Devuelve solo el cuerpo del correo.',
    [1980, 160]);
  f.con('Preparar borrador', 'Redactar (Sonnet 5.5)');
  f.con('Correo a redactar', 'Redactar (Sonnet 5.5)');
  modelo(f, 'Sonnet 5.5', 'sonnet', [1920, 380], { maxTokens: 600 });
  herramientaSql(f, 'catalogo_y_conocimiento', 'Catálogo de A.R.E.S. y preguntas frecuentes publicadas.', `SELECT nombre, descripcion, precio_mensual, alta_unica, precio_unidad, unidad FROM catalogo WHERE activo UNION ALL SELECT pregunta, respuesta, NULL, NULL, NULL, NULL FROM conocimiento WHERE activo;`, [2060, 380]);
  f.ia('Sonnet 5.5', 'Redactar (Sonnet 5.5)', 'ai_languageModel');
  f.ia('catalogo_y_conocimiento', 'Redactar (Sonnet 5.5)', 'ai_tool');
  sql(f, 'Guardar borrador', `UPDATE correos SET borrador_respuesta = $2, estado = 'borrador_listo' WHERE id = $1 RETURNING id, asunto;
INSERT INTO auditoria (actor, agente, accion, objeto) VALUES ('agente:hermes', 'hermes', 'redactar', 'correo:' || $1);`,
    `[$('Preparar borrador').isExecuted ? $('Preparar borrador').item.json.correo_id : $('Correo a redactar').item.json.correo_id, $json.output]`, [2200, 160]);
  f.con('Redactar (Sonnet 5.5)', 'Guardar borrador');
  ajustes(f, [2420, 160]);
  f.con('Guardar borrador', 'Ajustes');
  avisoOwner(f, 'Avisar: borrador listo', `'HERMES: borrador listo para «' + ($json.asunto || 'correo') + '». Apruébalo en la consola: ' + ${A('Ajustes')}.APP_URL + '/consola/hermes'`, [2640, 160]);
  f.con('Ajustes', 'Avisar: borrador listo');
  si(f, '¿Vino de la consola?', `$('Correo a redactar').isExecuted`, [2860, 160]);
  f.con('Avisar: borrador listo', '¿Vino de la consola?');
  responder(f, 'Responder: borrador', `{ ok: true, respuesta: 'Borrador listo para aprobar.' }`, [3080, 120]);
  f.con('¿Vino de la consola?', 'Responder: borrador', { salida: 0 });

  // Enviar un correo aprobado: responde en el hilo o envía uno nuevo
  sql(f, 'Correo aprobado', `SELECT id, mensaje_id, hilo_id, de, para, asunto, borrador_respuesta FROM correos WHERE id = $1 AND estado = 'aprobado';`, `[$json.body.correo_id]`, [440, 460]);
  f.con('Acción HERMES', 'Correo aprobado', { salida: 1 });
  si(f, '¿Hay correo aprobado?', 'Boolean($json.id)', [660, 460]);
  f.con('Correo aprobado', '¿Hay correo aprobado?');
  si(f, '¿Responde a un hilo?', 'Boolean($json.mensaje_id)', [880, 460]);
  f.con('¿Hay correo aprobado?', '¿Responde a un hilo?', { salida: 0 });
  f.nodo('Gmail: responder', 'n8n-nodes-base.gmail', 2.1, { resource: 'message', operation: 'reply', messageId: '={{ $json.mensaje_id }}', emailType: 'text', message: '={{ $json.borrador_respuesta }}', options: { appendAttribution: false } }, [1100, 400], { credentials: { gmailOAuth2: { id: 'ares-gmail', name: 'Gmail ARES' } } });
  f.nodo('Gmail: enviar nuevo', 'n8n-nodes-base.gmail', 2.1, { resource: 'message', operation: 'send', sendTo: '={{ $json.para }}', subject: '={{ $json.asunto }}', emailType: 'text', message: '={{ $json.borrador_respuesta }}', options: { appendAttribution: false } }, [1100, 540], { credentials: { gmailOAuth2: { id: 'ares-gmail', name: 'Gmail ARES' } } });
  f.con('¿Responde a un hilo?', 'Gmail: responder', { salida: 0 });
  f.con('¿Responde a un hilo?', 'Gmail: enviar nuevo', { salida: 1 });
  sql(f, 'Marcar enviado', `UPDATE correos SET estado = 'enviado', enviado = now() WHERE id = $1;
INSERT INTO auditoria (actor, agente, accion, objeto) VALUES ('agente:hermes', 'hermes', 'enviar', 'correo:' || $1);`, `[$('Correo aprobado').item.json.id]`, [1320, 460]);
  f.con('Gmail: responder', 'Marcar enviado');
  f.con('Gmail: enviar nuevo', 'Marcar enviado');
  responder(f, 'Responder: enviado', `{ ok: true, respuesta: 'Enviado.' }`, [1540, 460]);
  f.con('Marcar enviado', 'Responder: enviado');
  responder(f, 'Responder: no aprobado', `{ ok: false, error: 'El correo no está aprobado.' }`, [880, 620], 409);
  f.con('¿Hay correo aprobado?', 'Responder: no aprobado', { salida: 1 });

  // Enviar un presupuesto aprobado (el owner ya lo aprobó en la consola)
  sql(f, 'Presupuesto a enviar', `SELECT p.id, p.numero, p.titulo, p.total_unico, p.total_mensual, k.nombre, k.email FROM presupuestos p LEFT JOIN contactos k ON k.id = p.contacto_id WHERE p.id = $1 AND p.estado IN ('aprobado','enviado');`, `[$json.body.presupuesto_id]`, [440, 760]);
  f.con('Acción HERMES', 'Presupuesto a enviar', { salida: 2 });
  si(f, '¿Tiene email?', 'Boolean($json.email)', [660, 760]);
  f.con('Presupuesto a enviar', '¿Tiene email?');
  f.nodo('Gmail: presupuesto', 'n8n-nodes-base.gmail', 2.1, {
    resource: 'message', operation: 'send', sendTo: '={{ $json.email }}', subject: '=Tu presupuesto de A.R.E.S. · {{ $json.numero }}', emailType: 'html',
    message: `=<p>Hola{{ $json.nombre ? ', ' + $json.nombre : '' }}:</p><p>Aquí tienes tu presupuesto <b>{{ $json.numero }}</b> — {{ $json.titulo }}.</p><p>Puedes verlo y aceptarlo aquí: <a href="{{ $('Órdenes para HERMES').first().json.body.url }}">{{ $('Órdenes para HERMES').first().json.body.url }}</a></p><p>Pago mensual sin permanencia. Si tienes cualquier duda, responde a este correo o escríbenos por WhatsApp.</p><p>Un saludo,<br>A.R.E.S.</p>`,
    options: { appendAttribution: false },
  }, [880, 720], { credentials: { gmailOAuth2: { id: 'ares-gmail', name: 'Gmail ARES' } } });
  f.con('¿Tiene email?', 'Gmail: presupuesto', { salida: 0 });
  responder(f, 'Responder: presupuesto enviado', `{ ok: true, respuesta: 'Presupuesto enviado.' }`, [1100, 720]);
  f.con('Gmail: presupuesto', 'Responder: presupuesto enviado');
  responder(f, 'Responder: sin email', `{ ok: false, error: 'El contacto no tiene email: comparte el enlace por WhatsApp.' }`, [880, 880], 422);
  f.con('¿Tiene email?', 'Responder: sin email', { salida: 1 });

  // Órdenes del owner
  agenteIA(f, 'HERMES · consola (Sonnet 5.5)', `={{ $json.body.orden }}`, 'Eres HERMES y hablas con el owner. Respondes sobre la bandeja con la herramienta bandeja (datos reales). Si te pide redactar algo, devuelve el borrador en la respuesta: nunca envías nada desde aquí. Español, directo.', [440, 1040]);
  f.con('Acción HERMES', 'HERMES · consola (Sonnet 5.5)', { salida: 3 });
  modelo(f, 'Sonnet 5.5 consola', 'sonnet', [380, 1260]);
  herramientaSql(f, 'bandeja', 'Correos de los últimos N días con categoría, prioridad, estado y resumen.', `SELECT id, de, asunto, categoria, prioridad, estado, resumen, recibido FROM correos WHERE recibido > now() - ($1 || ' days')::interval ORDER BY recibido DESC LIMIT 100;`, [520, 1260], `[$fromAI('dias', 'Días hacia atrás (por defecto 2)', 'number') || 2]`);
  f.ia('Sonnet 5.5 consola', 'HERMES · consola (Sonnet 5.5)', 'ai_languageModel');
  f.ia('bandeja', 'HERMES · consola (Sonnet 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [660, 1040]);
  f.con('HERMES · consola (Sonnet 5.5)', 'Responder a la consola');
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [440, 1180], 400);
  f.con('Acción HERMES', 'Responder: no reconocido', { salida: 4 });
  return f.json();
}

// =====================================================================================
// 02 · CRM
// =====================================================================================
function crm() {
  const f = new Flujo('02 · CRM — contactos y embudo', 'Alta y deduplicado de contactos, puntuación determinista, siguiente acción con Sonnet 5.5 y resumen diario al owner.');
  f.nota('## CRM\n/webhook/ares-crm → alta · lead_web · presupuesto_rechazado · orden.\nLa puntuación la pone el código (igual que src/lib/crm.ts), no el modelo.\nNunca escribe a un contacto: solo propone y avisa al owner.', [-80, -340], 480, 180);
  webhook(f, 'Órdenes para CRM', 'ares-crm', [0, 0]);
  ajustes(f, [220, 0]);
  f.con('Órdenes para CRM', 'Ajustes');
  segun(f, 'Acción CRM', '$json.body.accion', ['alta', 'lead_web', 'presupuesto_rechazado', 'orden'], [440, 0]);
  f.con('Ajustes', 'Acción CRM');

  codigo(f, 'Datos del contacto', `return [{ json: { ...$json.body, telefono: $json.body.telefono || ($json.body.canal === 'whatsapp' ? $json.body.externo_id : null) } }];`, [660, -160]);
  f.con('Acción CRM', 'Datos del contacto', { salida: 0 });
  codigo(f, 'Puntuar', PUNTUAR_LEAD, [880, -160]);
  f.con('Datos del contacto', 'Puntuar');
  sql(f, 'Alta o actualización', `WITH existente AS (
  SELECT id FROM contactos WHERE (nullif($3,'') IS NOT NULL AND lower(email) = lower($3)) OR (nullif($4,'') IS NOT NULL AND telefono IN ($4, ltrim($4, '+'), '+' || ltrim($4, '+'))) LIMIT 1
), upd AS (
  UPDATE contactos k SET nombre = coalesce(nullif($1,''), k.nombre), empresa = coalesce(nullif($2,''), k.empresa), email = coalesce(k.email, nullif($3,'')),
    sector = coalesce(nullif($5,''), k.sector), interes = coalesce(nullif($6,''), k.interes), puntuacion = greatest(k.puntuacion, $7),
    temperatura = CASE WHEN greatest(k.puntuacion, $7) >= 70 THEN 'caliente' WHEN greatest(k.puntuacion, $7) >= 40 THEN 'templado' ELSE 'frio' END, actualizado = now()
  FROM existente e WHERE k.id = e.id RETURNING k.id, k.temperatura, k.puntuacion
), ins AS (
  INSERT INTO contactos (nombre, empresa, email, telefono, sector, interes, puntuacion, temperatura, origen, notas)
  SELECT nullif($1,''), nullif($2,''), nullif($3,''), nullif($4,''), nullif($5,''), nullif($6,''), $7, $8, $9, $10
  WHERE NOT EXISTS (SELECT 1 FROM existente) RETURNING id, temperatura, puntuacion
)
SELECT * FROM upd UNION ALL SELECT * FROM ins;`,
  `[$json.nombre || '', $json.empresa || '', $json.email || '', $json.telefono || '', $json.sector || '', $json.interes || '', $json.puntuacion, $json.temperatura, ['web','whatsapp','gmail','manual'].includes($json.canal) ? $json.canal : 'manual', 'Puntuación: ' + ($json.motivos || []).join(', ')]`, [1100, -160]);
  f.con('Puntuar', 'Alta o actualización');
  sql(f, 'Enlazar conversación', `UPDATE conversaciones SET contacto_id = $1 WHERE canal = $2 AND externo_id = $3 AND contacto_id IS NULL;
INSERT INTO interacciones (contacto_id, canal, direccion, resumen, agente) VALUES ($1, $2, 'entrante', 'Alta/actualización desde ' || $2, 'crm');
SELECT $1::bigint AS contacto_id;`, `[$json.id, $('Datos del contacto').first().json.canal || 'manual', $('Datos del contacto').first().json.externo_id || '']`, [1320, -160]);
  f.con('Alta o actualización', 'Enlazar conversación');
  responder(f, 'Responder: alta', `{ ok: true, contacto_id: $json.contacto_id, temperatura: $('Alta o actualización').first().json.temperatura, respuesta: 'Contacto registrado.' }`, [1540, -160]);
  f.con('Enlazar conversación', 'Responder: alta');

  // Lead del portal: siguiente acción propuesta + aviso al owner
  sql(f, 'Lead web', `SELECT k.*, (SELECT resumen FROM interacciones i WHERE i.contacto_id = k.id ORDER BY creada DESC LIMIT 1) AS ultimo_mensaje FROM contactos k WHERE id = $1;`, `[$json.body.contacto_id]`, [660, 40]);
  f.con('Acción CRM', 'Lead web', { salida: 1 });
  cadenaIA(f, 'Siguiente acción (Sonnet 5.5)', `=Contacto: {{ JSON.stringify($json) }}`,
    'Eres el agente CRM de A.R.E.S. Propón la siguiente acción comercial para este contacto (una frase), en cuántos días hacerla y un borrador de primer mensaje (máx. 60 palabras, se presenta como A.R.E.S., sin presión, propone una demo de 20 minutos). Solo con lo que dice el contacto: no inventes. El owner decide si lo envía.',
    [880, 40]);
  f.con('Lead web', 'Siguiente acción (Sonnet 5.5)');
  modelo(f, 'Sonnet 5.5', 'sonnet', [820, 260], { maxTokens: 500 });
  esquema(f, 'Esquema acción', { type: 'object', required: ['proxima_accion', 'dias', 'borrador'], properties: { proxima_accion: { type: 'string' }, dias: { type: 'integer', minimum: 0, maximum: 14 }, borrador: { type: 'string' } } }, [960, 260]);
  f.ia('Sonnet 5.5', 'Siguiente acción (Sonnet 5.5)', 'ai_languageModel');
  f.ia('Esquema acción', 'Siguiente acción (Sonnet 5.5)', 'ai_outputParser');
  sql(f, 'Guardar acción', `UPDATE contactos SET proxima_accion = $2, proxima_fecha = now() + ($3 || ' days')::interval, actualizado = now() WHERE id = $1 RETURNING nombre, empresa, temperatura, puntuacion;`,
    `[$('Lead web').first().json.id, $json.output.proxima_accion, String($json.output.dias)]`, [1100, 40]);
  f.con('Siguiente acción (Sonnet 5.5)', 'Guardar acción');
  avisoOwner(f, 'Avisar: lead nuevo', `'CRM: lead ' + $json.temperatura + ' (' + $json.puntuacion + ') — ' + ($json.nombre || '') + ($json.empresa ? ' · ' + $json.empresa : '') + '\\nSiguiente: ' + $('Siguiente acción (Sonnet 5.5)').first().json.output.proxima_accion + '\\nBorrador: ' + $('Siguiente acción (Sonnet 5.5)').first().json.output.borrador`, [1320, 40]);
  f.con('Guardar acción', 'Avisar: lead nuevo');
  responder(f, 'Responder: lead', `{ ok: true }`, [1540, 40]);
  f.con('Avisar: lead nuevo', 'Responder: lead');

  sql(f, 'Presupuesto rechazado', `UPDATE contactos SET etapa = 'negociacion', proxima_accion = 'Llamar: rechazó el presupuesto, entender el motivo', proxima_fecha = now() + interval '1 day', actualizado = now()
WHERE id = (SELECT contacto_id FROM presupuestos WHERE id = $1) RETURNING nombre, empresa;`, `[$json.body.presupuesto_id]`, [660, 220]);
  f.con('Acción CRM', 'Presupuesto rechazado', { salida: 2 });
  avisoOwner(f, 'Avisar: rechazo', `'CRM: ' + ($json.nombre || 'un contacto') + ' rechazó su presupuesto. Te dejé una llamada para mañana.'`, [880, 380]);
  f.con('Presupuesto rechazado', 'Avisar: rechazo');
  responder(f, 'Responder: rechazo', `{ ok: true }`, [1100, 380]);
  f.con('Avisar: rechazo', 'Responder: rechazo');

  agenteIA(f, 'CRM · consola (Sonnet 5.5)', `={{ $json.body.orden }}`, 'Eres el agente CRM de A.R.E.S. y hablas con el owner. Consulta la herramienta contactos (datos reales). Puedes proponer cambios de etapa; marcar ganado o perdido lo hace el owner. Español, directo, en lista si hay varios contactos.', [660, 520]);
  f.con('Acción CRM', 'CRM · consola (Sonnet 5.5)', { salida: 3 });
  modelo(f, 'Sonnet 5.5 consola', 'sonnet', [600, 740]);
  herramientaSql(f, 'contactos', 'Contactos con etapa, temperatura, puntuación, interés y siguiente acción. Filtra por texto (nombre, empresa, sector o etapa) o vacío para todos.',
    `SELECT id, nombre, empresa, sector, etapa, temperatura, puntuacion, interes, proxima_accion, proxima_fecha, origen FROM contactos WHERE baja IS NULL AND ($1 = '' OR concat_ws(' ', nombre, empresa, sector, etapa, temperatura) ILIKE '%' || $1 || '%') ORDER BY puntuacion DESC LIMIT 100;`,
    [740, 740], `[$fromAI('filtro', 'Texto para filtrar o vacío', 'string') || '']`);
  f.ia('Sonnet 5.5 consola', 'CRM · consola (Sonnet 5.5)', 'ai_languageModel');
  f.ia('contactos', 'CRM · consola (Sonnet 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [880, 520]);
  f.con('CRM · consola (Sonnet 5.5)', 'Responder a la consola');
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [660, 880], 400);
  f.con('Acción CRM', 'Responder: no reconocido', { salida: 4 });

  // Resumen diario 08:30
  programa(f, 'Cada día 08:30', { field: 'cronExpression', expression: '30 8 * * *' }, [0, 1100]);
  ajustes(f, [220, 1100], [], 'Ajustes (diario)');
  f.con('Cada día 08:30', 'Ajustes (diario)');
  sql(f, 'Pendientes de hoy', `SELECT coalesce(nombre, email, telefono) AS quien, empresa, temperatura, puntuacion, coalesce(proxima_accion, 'SIN SIGUIENTE ACCIÓN') AS accion
FROM contactos WHERE baja IS NULL AND etapa NOT IN ('ganado','perdido') AND (proxima_fecha < now() + interval '1 day' OR (temperatura = 'caliente' AND proxima_accion IS NULL))
ORDER BY puntuacion DESC LIMIT 15;`, null, [440, 1100]);
  f.con('Ajustes (diario)', 'Pendientes de hoy');
  codigo(f, 'Componer resumen', `const filas = $input.all().map((i) => i.json).filter((x) => x.quien);
if (!filas.length) return [];
return [{ json: { texto: 'CRM · hoy (' + filas.length + '):\\n' + filas.map((x) => '• ' + x.quien + (x.empresa ? ' (' + x.empresa + ')' : '') + ' · ' + x.temperatura + ' ' + x.puntuacion + ' → ' + x.accion).join('\\n') } }];`, [660, 1100]);
  f.con('Pendientes de hoy', 'Componer resumen');
  http(f, 'Enviar resumen', { url: `={{ $('Ajustes (diario)').first().json.EVOLUTION_URL }}/message/sendText/{{ $('Ajustes (diario)').first().json.INSTANCIA }}`, cuerpo: `{ number: $('Ajustes (diario)').first().json.OWNER_WHATSAPP, text: $json.texto }`, cred: 'evolution' }, [880, 1100], { onError: 'continueRegularOutput' });
  f.con('Componer resumen', 'Enviar resumen');
  return f.json();
}

// =====================================================================================
// 03 · Presupuestos
// =====================================================================================
function presupuestos() {
  const f = new Flujo('03 · Presupuestos — propuestas cerradas', 'Opus 5.5 elige líneas del catálogo y estima horas; el código pone precios y totales; queda pendiente de aprobación del owner.');
  f.nota('## Presupuestos\n/webhook/ares-presupuestos → brief · orden.\nOpus 5.5 propone **códigos del catálogo** y horas; los precios salen del catálogo y los totales del código (céntimos, IVA 21 %).\nEstado final: **pendiente_aprobacion**. Nada sale sin el owner.', [-80, -340], 500, 190);
  webhook(f, 'Órdenes para Presupuestos', 'ares-presupuestos', [0, 0]);
  ajustes(f, [220, 0], [['TARIFA_HORA', '100'], ['IVA_PCT', '21']]);
  f.con('Órdenes para Presupuestos', 'Ajustes');
  sql(f, 'Catálogo', `SELECT codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, unidad, descripcion FROM catalogo WHERE activo ORDER BY tipo, codigo;`, null, [440, 0], { executeOnce: true });
  f.con('Ajustes', 'Catálogo');
  codigo(f, 'Preparar brief', `const b = $('Órdenes para Presupuestos').first().json.body;
const catalogo = $('Catálogo').all().map((i) => i.json);
return [{ json: { brief: b.brief || b.orden, canal: b.canal || 'consola', externo_id: b.externo_id || null, contacto_id: b.contacto_id || null, tarea_id: b.tarea_id || null,
  catalogo: catalogo.map((c) => c.codigo + ' | ' + c.nombre + ' | ' + c.tipo + ' | ' + (c.precio_mensual != null ? c.precio_mensual + ' €/mes' : c.precio_unidad != null ? c.precio_unidad + ' €/' + c.unidad : 'a medida (en horas)') + (c.alta_unica ? ' + alta ' + c.alta_unica + ' €' : '') + ' | ' + c.descripcion).join('\\n') } }];`, [660, 0]);
  f.con('Catálogo', 'Preparar brief');
  cadenaIA(f, 'Proponer líneas (Opus 5.5)', `=Brief del cliente: {{ $json.brief }}\n\nCatálogo (código | nombre | tipo | precio | descripción):\n{{ $json.catalogo }}`,
    `Eres el agente de Presupuestos de A.R.E.S. Diseñas la propuesta más sencilla que resuelve el problema del cliente.
Reglas:
- Usa SOLO códigos del catálogo. Agentes: flydish (restauración), hefesto (inmobiliaria), agora (comunidades, asociaciones, federaciones), r4 (construcción y rehabilitación); si no encaja, el plan Essential, Growth o Enterprise según volumen y canales.
- Nunca uses burofast: los trámites de extranjería se contratan en BUROFAST, donde un responsable legal confirma la ruta y el precio. Si el brief es de extranjería, devuélvelo en preguntas.
- Los servicios «a medida» NO llevan precio propio: inclúyelos como horas con el código hora-ares (concepto claro, p. ej. «Implantación de recepcionista de voz») y estima horas realistas (8–60).
- Cantidad de un agente = número de locales/oficinas si lo dice el brief.
- No pongas precios: el sistema los toma del catálogo. No inventes descuentos.
- Razonamiento: 2–3 frases que el cliente entienda (qué problema resuelve cada línea).
- Si falta un dato clave, inclúyelo en preguntas.`,
    [880, 0]);
  f.con('Preparar brief', 'Proponer líneas (Opus 5.5)');
  modelo(f, 'Opus 5.5', 'opus', [820, 220], { maxTokens: 1500, temperatura: 0.2 });
  esquema(f, 'Esquema propuesta', {
    type: 'object', required: ['titulo', 'lineas', 'razonamiento'],
    properties: {
      titulo: { type: 'string' },
      lineas: { type: 'array', minItems: 1, items: { type: 'object', required: ['codigo', 'cantidad'], properties: { codigo: { type: 'string' }, concepto: { type: 'string' }, cantidad: { type: 'number' } } } },
      razonamiento: { type: 'string' }, preguntas: { type: 'array', items: { type: 'string' } },
    },
  }, [960, 220]);
  f.ia('Opus 5.5', 'Proponer líneas (Opus 5.5)', 'ai_languageModel');
  f.ia('Esquema propuesta', 'Proponer líneas (Opus 5.5)', 'ai_outputParser');
  codigo(f, 'Calcular importes', CALCULAR_IMPORTES, [1100, 0]);
  f.con('Proponer líneas (Opus 5.5)', 'Calcular importes');
  si(f, '¿Propuesta válida?', '$json.valido === true', [1320, 0]);
  f.con('Calcular importes', '¿Propuesta válida?');
  sql(f, 'Guardar presupuesto', `WITH p AS (
  INSERT INTO presupuestos (contacto_id, titulo, brief, estado, base_unica, base_mensual, iva_pct, total_unico, total_mensual, razonamiento, creado_por)
  VALUES (coalesce(nullif($1,'')::bigint, (SELECT contacto_id FROM conversaciones WHERE canal = $11 AND externo_id = $12)), $2, $3, 'pendiente_aprobacion', $4, $5, $6, $7, $8, $9, 'agente') RETURNING id
), l AS (
  INSERT INTO presupuesto_lineas (presupuesto_id, codigo, concepto, cantidad, unidad, precio, recurrente, orden)
  SELECT p.id, x.codigo, x.concepto, x.cantidad, x.unidad, x.precio, x.recurrente, x.orden FROM p, jsonb_to_recordset($10::jsonb)
    AS x(codigo text, concepto text, cantidad numeric, unidad text, precio numeric, recurrente boolean, orden int) RETURNING presupuesto_id
)
SELECT DISTINCT p.id FROM p LEFT JOIN l ON l.presupuesto_id = p.id;`,
  `[String($('Preparar brief').first().json.contacto_id || ''), $json.titulo, $('Preparar brief').first().json.brief, $json.totales.baseUnica, $json.totales.baseMensual, $json.totales.ivaPct, $json.totales.totalUnico, $json.totales.totalMensual, $json.razonamiento + ($json.preguntas && $json.preguntas.length ? ' Pendiente de confirmar: ' + $json.preguntas.join(' ') : ''), JSON.stringify($json.lineas), $('Preparar brief').first().json.canal, $('Preparar brief').first().json.externo_id || '']`, [1540, -80]);
  f.con('¿Propuesta válida?', 'Guardar presupuesto', { salida: 0 });
  sql(f, 'Auditar', `INSERT INTO auditoria (actor, agente, accion, objeto, detalle) VALUES ('agente:presupuestos', 'presupuestos', 'proponer', 'presupuesto:' || $1, $2::jsonb);`,
    `[$json.id, JSON.stringify({ descartadas: $('Calcular importes').first().json.descartadas })]`, [1760, -80]);
  f.con('Guardar presupuesto', 'Auditar');
  avisoOwner(f, 'Avisar: presupuesto pendiente', `'Presupuestos: «' + $('Calcular importes').first().json.titulo + '» listo para aprobar. Único ' + $('Calcular importes').first().json.totales.totalUnico + ' € · mensual ' + $('Calcular importes').first().json.totales.totalMensual + ' € (IVA incl.). ' + $('Ajustes').first().json.APP_URL + '/consola/presupuestos'`, [1980, -80]);
  f.con('Auditar', 'Avisar: presupuesto pendiente');
  responder(f, 'Responder: presupuesto', `{ ok: true, respuesta: $('Preparar brief').first().json.canal === 'consola'
    ? 'Presupuesto «' + $('Calcular importes').first().json.titulo + '» listo para tu aprobación: único ' + $('Calcular importes').first().json.totales.totalUnico + ' €, mensual ' + $('Calcular importes').first().json.totales.totalMensual + ' € (IVA incl.).'
    : 'He preparado tu presupuesto. Una persona del equipo lo revisa y te llega en breve con un enlace para verlo y aceptarlo.' }`, [2200, -80]);
  f.con('Avisar: presupuesto pendiente', 'Responder: presupuesto');
  responder(f, 'Responder: sin líneas', `{ ok: false, respuesta: 'No he podido armar un presupuesto con el catálogo: ' + ($json.descartadas || []).join(', ') + '. Lo revisa una persona.' }`, [1540, 120], 422);
  f.con('¿Propuesta válida?', 'Responder: sin líneas', { salida: 1 });
  return f.json();
}

// =====================================================================================
// 04 · Facturas
// =====================================================================================
function facturas() {
  const f = new Flujo('04 · Facturas — facturación y cobros', 'Avisa de presupuestos aceptados y facturas emitidas, prepara los correos para el cliente (los aprueba el owner) y recuerda las vencidas.');
  f.nota('## Facturas\nLa numeración y la huella SHA-256 las asigna la app al **emitir** (src/lib/facturas.ts), nunca n8n.\nAquí: avisos, correos al cliente como **borrador** para HERMES, recordatorios corteses de vencidas (9:00) y **lectura de facturas recibidas** (Sonnet 5.5 transcribe; el código comprueba; el owner confirma).', [-80, -320], 520, 190);
  webhook(f, 'Órdenes para Facturas', 'ares-facturas', [0, 0]);
  ajustes(f, [220, 0]);
  f.con('Órdenes para Facturas', 'Ajustes');
  segun(f, 'Acción Facturas', '$json.body.accion', ['presupuesto_aceptado', 'emitida', 'orden', 'leer_recibida'], [440, 0]);
  f.con('Ajustes', 'Acción Facturas');

  sql(f, 'Factura y cliente', `SELECT f.id, f.codigo, f.estado, f.total, f.concepto, f.token_publico, f.receptor, k.nombre, k.email FROM facturas f LEFT JOIN contactos k ON k.id = f.contacto_id WHERE f.id = $1;`,
    `[$json.body.factura_id]`, [660, -60]);
  f.con('Acción Facturas', 'Factura y cliente', { salida: 0 });
  f.con('Acción Facturas', 'Factura y cliente', { salida: 1 });
  sql(f, 'Borrador para el cliente', `INSERT INTO correos (de, para, asunto, resumen, categoria, prioridad, contacto_id, borrador_respuesta, estado)
SELECT 'aresiaagency@gmail.com', $2, $3, $4, 'cliente', 'alta', (SELECT contacto_id FROM facturas WHERE id = $1), $5, 'borrador_listo' WHERE nullif($2,'') IS NOT NULL
RETURNING id;`,
  `[$json.id, $json.email || '', ($json.estado === 'proforma' ? 'Tu proforma de A.R.E.S.' : 'Tu factura ' + $json.codigo + ' de A.R.E.S.'), ($json.estado === 'proforma' ? 'Proforma tras aceptar presupuesto' : 'Factura emitida ' + $json.codigo), 'Hola' + ($json.nombre ? ', ' + $json.nombre : '') + ':\\n\\n' + ($json.estado === 'proforma' ? 'Gracias por aceptar el presupuesto. Aquí tienes la proforma: ' : 'Aquí tienes tu factura ' + $json.codigo + ': ') + $('Ajustes').first().json.APP_URL + '/f/' + $json.token_publico + '\\n\\nTe escribimos para la puesta en marcha.\\n\\nUn saludo,\\nA.R.E.S.']`, [880, -60]);
  f.con('Factura y cliente', 'Borrador para el cliente');
  avisoOwner(f, 'Avisar al owner', `'Facturas: ' + ($('Factura y cliente').first().json.estado === 'proforma' ? 'presupuesto ACEPTADO → proforma' : 'factura ' + $('Factura y cliente').first().json.codigo + ' emitida') + ' (' + $('Factura y cliente').first().json.total + ' €). Correo al cliente listo para aprobar en ' + $('Ajustes').first().json.APP_URL + '/consola/hermes'`, [1100, -60]);
  f.con('Borrador para el cliente', 'Avisar al owner');
  responder(f, 'Responder: ok', `{ ok: true }`, [1320, -60]);
  f.con('Avisar al owner', 'Responder: ok');

  agenteIA(f, 'Facturas · consola (Sonnet 5.5)', `={{ $json.body.orden }}`, 'Eres el agente de Facturas de A.R.E.S. y hablas con el owner. Usa la herramienta facturas (datos reales). No emites ni anulas: eso lo hace el owner en la consola. Para previsiones de caja, suma cuotas mensuales de presupuestos aceptados y facturas pendientes, y di qué supuestos usas.', [660, 220]);
  f.con('Acción Facturas', 'Facturas · consola (Sonnet 5.5)', { salida: 2 });
  modelo(f, 'Sonnet 5.5 consola', 'sonnet', [600, 440]);
  herramientaSql(f, 'facturas', 'Facturas y proformas con estado, totales, vencimiento y cliente; y presupuestos aceptados con su cuota mensual.',
    `SELECT 'factura' AS tipo, coalesce(codigo, 'proforma') AS ref, estado, total::text AS importe, vencimiento::text, receptor->>'nombre' AS cliente FROM facturas
UNION ALL SELECT 'presupuesto', numero, estado, total_mensual::text || ' €/mes', NULL, titulo FROM presupuestos WHERE estado IN ('aceptado','enviado','aprobado') ORDER BY 1, 2 LIMIT 200;`, [740, 440]);
  f.ia('Sonnet 5.5 consola', 'Facturas · consola (Sonnet 5.5)', 'ai_languageModel');
  f.ia('facturas', 'Facturas · consola (Sonnet 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [880, 220]);
  f.con('Facturas · consola (Sonnet 5.5)', 'Responder a la consola');
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [660, 560], 400);
  f.con('Acción Facturas', 'Responder: no reconocido', { salida: 4 });

  // Lectura de una factura recibida: responde enseguida a la app y sigue leyendo.
  responder(f, 'Responder: leyendo', `{ ok: true, leyendo: true }`, [660, 1240]);
  f.con('Acción Facturas', 'Responder: leyendo', { salida: 3 });
  sql(f, 'Documento a leer', `SELECT r.id AS recibida_id, d.id AS documento_id, d.mime, translate(encode(d.contenido, 'base64'), E'\\n', '') AS b64
FROM facturas_recibidas r JOIN documentos d ON d.id = r.documento_id WHERE r.id = $1 AND d.id = $2 AND r.estado IN ('leyendo','revisar');`,
  `[$('Órdenes para Facturas').first().json.body.recibida_id, $('Órdenes para Facturas').first().json.body.documento_id]`, [880, 1240]);
  f.con('Responder: leyendo', 'Documento a leer');
  si(f, '¿Hay documento?', 'Boolean($json.documento_id)', [1100, 1240]);
  f.con('Documento a leer', '¿Hay documento?');
  codigo(f, 'Petición de lectura', PETICION_LECTURA, [1320, 1220]);
  f.con('¿Hay documento?', 'Petición de lectura', { salida: 0 });
  si(f, '¿Se puede leer?', 'Boolean($json.peticion)', [1540, 1220]);
  f.con('Petición de lectura', '¿Se puede leer?');
  httpAnthropic(f, 'Leer con Claude (Sonnet 5.5)', '$json.peticion', [1760, 1160]);
  f.con('¿Se puede leer?', 'Leer con Claude (Sonnet 5.5)', { salida: 0 });
  codigo(f, 'Validar factura recibida', VALIDAR_RECIBIDA, [1980, 1220]);
  f.con('Leer con Claude (Sonnet 5.5)', 'Validar factura recibida');
  f.con('¿Se puede leer?', 'Validar factura recibida', { salida: 1 });
  sql(f, 'Guardar lectura', `WITH r AS (
  UPDATE facturas_recibidas SET proveedor = coalesce($2, proveedor), proveedor_nif = coalesce($3, proveedor_nif), numero = coalesce($4, numero),
    fecha = coalesce($5::date, fecha), concepto = coalesce($6, concepto), base = coalesce($7, base), iva_pct = coalesce($8, iva_pct),
    iva = coalesce($9, iva), retencion = coalesce($10, retencion), total = coalesce($11, total),
    avisos = $12::jsonb, extraido = $13::jsonb, estado = 'revisar', origen = 'ia'
  WHERE id = $1 AND estado = 'leyendo' RETURNING documento_id
)
UPDATE documentos SET estado = $14 WHERE id = (SELECT documento_id FROM r);`,
  `[$json.recibida_id, $json.datos.proveedor ?? null, $json.datos.proveedor_nif ?? null, $json.datos.numero ?? null, $json.datos.fecha ?? null, $json.datos.concepto ?? null, $json.ok ? $json.datos.base : null, $json.ok ? $json.datos.iva_pct : null, $json.ok ? $json.datos.iva : null, $json.ok ? $json.datos.retencion : null, $json.ok ? $json.datos.total : null, JSON.stringify($json.avisos), JSON.stringify($json.extraido), $json.estado_doc]`, [2200, 1220]);
  f.con('Validar factura recibida', 'Guardar lectura');

  // Vencidas
  programa(f, 'Cada día 09:00', { field: 'cronExpression', expression: '0 9 * * 1-5' }, [0, 760]);
  sql(f, 'Vencidas sin recordatorio', `SELECT f.id, f.codigo, f.total, f.vencimiento, k.nombre, k.email FROM facturas f LEFT JOIN contactos k ON k.id = f.contacto_id
WHERE f.estado IN ('emitida','enviada') AND f.vencimiento < current_date AND k.email IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM correos c WHERE c.para = k.email AND c.asunto LIKE 'Recordatorio%' || f.codigo || '%' AND c.recibido > now() - interval '7 days') LIMIT 20;`, null, [220, 760]);
  f.con('Cada día 09:00', 'Vencidas sin recordatorio');
  si(f, '¿Hay vencidas?', 'Boolean($json.id)', [440, 760]);
  f.con('Vencidas sin recordatorio', '¿Hay vencidas?');
  cadenaIA(f, 'Recordatorio cortés (Sonnet 5.5)', `=Factura {{ $json.codigo }} de {{ $json.total }} €, vencida el {{ $json.vencimiento }}. Cliente: {{ $json.nombre }}.`,
    'Redactas un recordatorio de pago cortés de A.R.E.S. (máx. 70 palabras): amable, sin reproches, recuerda el importe y la fecha, ofrece resolver dudas y firma «Un saludo, A.R.E.S.». Devuelve solo el JSON.', [660, 760]);
  f.con('¿Hay vencidas?', 'Recordatorio cortés (Sonnet 5.5)', { salida: 0 });
  modelo(f, 'Sonnet 5.5 recordatorio', 'sonnet', [600, 980], { maxTokens: 300 });
  esquema(f, 'Esquema recordatorio', { type: 'object', required: ['cuerpo'], properties: { cuerpo: { type: 'string' } } }, [740, 980]);
  f.ia('Sonnet 5.5 recordatorio', 'Recordatorio cortés (Sonnet 5.5)', 'ai_languageModel');
  f.ia('Esquema recordatorio', 'Recordatorio cortés (Sonnet 5.5)', 'ai_outputParser');
  sql(f, 'Recordatorio como borrador', `INSERT INTO correos (de, para, asunto, resumen, categoria, prioridad, borrador_respuesta, estado) VALUES ('aresiaagency@gmail.com', $1, 'Recordatorio de pago · ' || $2, 'Recordatorio de factura vencida', 'cliente', 'media', $3, 'borrador_listo');`,
    `[$('Vencidas sin recordatorio').item.json.email, $('Vencidas sin recordatorio').item.json.codigo, $json.output.cuerpo]`, [880, 760]);
  f.con('Recordatorio cortés (Sonnet 5.5)', 'Recordatorio como borrador');
  return f.json();
}

// =====================================================================================
// 05 · Estudio Viral — marketing con Higgsfield
// =====================================================================================
function estudio() {
  const f = new Flujo('05 · Estudio Viral — radar, guion y vídeo (Higgsfield Seedance 2.5)', 'Radar semanal con Fable 5.2, guiones y prompts con Opus 5.5, prueba previa por código, vídeo con Seedance 2.5 y aprobación del owner antes de publicar.');
  f.nota('## Estudio Viral\n/webhook/ares-estudio-viral → guion · producir · publicar · orden.\n/webhook/ares-higgsfield ← aviso de Higgsfield (se vuelve a consultar el estado con nuestra clave: no se confía en el cuerpo).\nRecuperación por sondeo cada 10 min. Producir solo llega con aprobación del owner (gasta créditos).', [-80, -360], 540, 200);
  webhook(f, 'Órdenes para Estudio Viral', 'ares-estudio-viral', [0, 0]);
  ajustes(f, [220, 0]);
  f.con('Órdenes para Estudio Viral', 'Ajustes');
  segun(f, 'Acción Estudio', '$json.body.accion', ['guion', 'producir', 'publicar', 'orden'], [440, 0]);
  f.con('Ajustes', 'Acción Estudio');

  // F4 · guion
  sql(f, 'Oportunidad y segmento', `SELECT o.id AS oportunidad_id, o.titulo, o.angulo, o.formato, o.desglose, s.codigo AS segmento_codigo, s.nombre AS segmento, s.dolor, s.deseo, s.objeciones, s.producto_ares, s.hashtags, s.ganchos, s.cta, s.idioma,
  (SELECT string_agg(termino || ' ' || metrica::text, '; ') FROM senales x WHERE x.segmento_codigo = s.codigo) AS senales
FROM oportunidades o LEFT JOIN segmentos s ON s.codigo = o.segmento_codigo WHERE o.id = $1;`, `[$json.body.oportunidad_id]`, [660, -200]);
  f.con('Acción Estudio', 'Oportunidad y segmento', { salida: 0 });
  cadenaIA(f, 'Guion y prompt (Opus 5.5)', `=Oportunidad: {{ JSON.stringify($json) }}`,
    `Eres el director creativo del Estudio Viral de A.R.E.S. Escribes UNA pieza vertical para Reels/TikTok que vende el producto del segmento a dueños de negocio (compradores), no a programadores.
Reglas:
- Gancho de 0–3 s en el idioma del segmento, máximo 16 palabras, con el dolor o el resultado concreto. Nada de clickbait falso.
- Guion de 4 bloques (0–3 s, 3–8 s, 8–12 s, 12–15 s) con plano, voz y texto en pantalla. El último bloque lleva la CTA y el rótulo «Contenido generado con IA».
- prompt_video en inglés para Seedance 2.5: escena cinematográfica vertical, luz, cámara, sonido ambiente; termina con «No logos, no readable text.». Sin marcas, logotipos, apps reales ni personas reales o famosas.
- parametros: duration entero 4–15, resolution "720p", aspect_ratio "9:16", generate_audio true.
- descripcion 150–600 caracteres que acaba con la CTA. 4–6 hashtags en minúsculas, sin tildes, mezcla de nicho y local si el segmento es local.
- Nunca prometas rentabilidad, nunca inventes testimonios ni clientes.`,
    [880, -200]);
  f.con('Oportunidad y segmento', 'Guion y prompt (Opus 5.5)');
  modelo(f, 'Opus 5.5', 'opus', [820, 20], { maxTokens: 2500, temperatura: 0.7 });
  esquema(f, 'Esquema pieza', {
    type: 'object', required: ['titulo', 'gancho', 'guion', 'prompt_video', 'parametros', 'descripcion', 'hashtags', 'cta', 'plataformas'],
    properties: {
      titulo: { type: 'string' }, gancho: { type: 'string' },
      guion: { type: 'array', minItems: 3, maxItems: 5, items: { type: 'object', required: ['t', 'plano', 'voz', 'texto'], properties: { t: { type: 'string' }, plano: { type: 'string' }, voz: { type: 'string' }, texto: { type: 'string' } } } },
      prompt_video: { type: 'string' },
      parametros: { type: 'object', required: ['duration', 'resolution', 'aspect_ratio'], properties: { duration: { type: 'integer', minimum: 4, maximum: 30 }, resolution: { type: 'string', enum: ['480p', '720p'] }, aspect_ratio: { type: 'string', enum: ['9:16', '1:1', '16:9'] }, generate_audio: { type: 'boolean' } } },
      descripcion: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } }, cta: { type: 'string' },
      plataformas: { type: 'array', items: { type: 'string', enum: ['instagram', 'tiktok', 'youtube-shorts', 'facebook', 'linkedin'] } },
    },
  }, [960, 20]);
  f.ia('Opus 5.5', 'Guion y prompt (Opus 5.5)', 'ai_languageModel');
  f.ia('Esquema pieza', 'Guion y prompt (Opus 5.5)', 'ai_outputParser');
  codigo(f, 'Preparar prueba', `return [{ json: { ...$json.output, segmento_codigo: $('Oportunidad y segmento').first().json.segmento_codigo } }];`, [1100, -200]);
  f.con('Guion y prompt (Opus 5.5)', 'Preparar prueba');
  codigo(f, 'Prueba previa', PRUEBA_PREVIA, [1320, -200]);
  f.con('Preparar prueba', 'Prueba previa');
  sql(f, 'Guardar pieza', `INSERT INTO piezas (oportunidad_id, segmento_codigo, titulo, gancho, guion, prompt_video, parametros, descripcion, hashtags, cta, plataformas, etiqueta_ia, prueba, estado)
VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8, $9::text[], $10, $11::text[], true, $12::jsonb, CASE WHEN $13 THEN 'pendiente_produccion' ELSE 'guion' END) RETURNING id, estado;
UPDATE oportunidades SET estado = 'producida' WHERE id = $1;`,
  `[$('Oportunidad y segmento').first().json.oportunidad_id, $json.segmento_codigo, $json.titulo, $json.gancho, JSON.stringify($json.guion), $json.prompt_video, JSON.stringify($json.parametros), $json.descripcion, '{' + ($json.hashtags || []).map((h) => '"' + h.replace(/"/g, '') + '"').join(',') + '}', $json.cta, '{' + ($json.plataformas || []).join(',') + '}', JSON.stringify($json.prueba), $json.prueba.aprobada]`, [1540, -200]);
  f.con('Prueba previa', 'Guardar pieza');
  responder(f, 'Responder: guion', `{ ok: true, respuesta: 'Pieza «' + $('Prueba previa').first().json.titulo + '» escrita' + ($('Prueba previa').first().json.prueba.aprobada ? ' y lista para producir.' : '; no pasa la prueba previa, revísala.') }`, [1760, -200]);
  f.con('Guardar pieza', 'Responder: guion');

  // F6 · producir con Seedance 2.5 (el owner ya aprobó el gasto en la consola)
  // Reserva atómica: solo la primera llamada encuentra hf_request_id vacío; una repetición no gasta créditos otra vez.
  sql(f, 'Pieza a producir', `UPDATE piezas SET estado = 'en_produccion', hf_request_id = 'reservado' WHERE id = $1 AND estado IN ('pendiente_produccion','en_produccion') AND hf_request_id IS NULL RETURNING id, prompt_video, parametros, modelo;`, `[$json.body.pieza_id]`, [660, 80]);
  f.con('Acción Estudio', 'Pieza a producir', { salida: 1 });
  si(f, '¿Pieza lista?', 'Boolean($json.id)', [880, 80]);
  f.con('Pieza a producir', '¿Pieza lista?');
  http(f, 'Higgsfield: enviar', {
    url: `=https://api.higgsfield.ai/bytedance/seedance-2.5/text-to-video?hf_webhook={{ encodeURIComponent($('Ajustes').first().json.N8N_URL + '/webhook/ares-higgsfield') }}`,
    cuerpo: `{ prompt: $json.prompt_video, duration: Number($json.parametros.duration || 8), resolution: $json.parametros.resolution || '720p', aspect_ratio: $json.parametros.aspect_ratio || '9:16', generate_audio: $json.parametros.generate_audio !== false }`,
    cred: 'higgsfield', timeout: 60000,
  }, [1100, 40]);
  f.con('¿Pieza lista?', 'Higgsfield: enviar', { salida: 0 });
  sql(f, 'Marcar en producción', `UPDATE piezas SET estado = 'en_produccion', hf_request_id = $2, motivo_fallo = NULL WHERE id = $1;
INSERT INTO auditoria (actor, agente, accion, objeto, detalle) VALUES ('agente:estudio-viral', 'estudio-viral', 'producir', 'pieza:' || $1, jsonb_build_object('request_id', $2));`,
    `[$('Pieza a producir').first().json.id, $json.request_id]`, [1320, 40]);
  f.con('Higgsfield: enviar', 'Marcar en producción');
  responder(f, 'Responder: en producción', `{ ok: true, request_id: $('Higgsfield: enviar').first().json.request_id }`, [1540, 40]);
  f.con('Marcar en producción', 'Responder: en producción');
  responder(f, 'Responder: pieza no lista', `{ ok: false, error: 'La pieza no está pendiente de producción.' }`, [1100, 200], 409);
  f.con('¿Pieza lista?', 'Responder: pieza no lista', { salida: 1 });

  // Aviso de Higgsfield + sondeo de recuperación → mismo tratamiento
  f.nodo('Aviso de Higgsfield', 'n8n-nodes-base.webhook', 2, { httpMethod: 'POST', path: 'ares-higgsfield', responseMode: 'onReceived', options: {} }, [0, 420], { webhookId: 'b7c1e0a2-4d5f-4a8b-9c3d-2e1f0a9b8c7d' });
  codigo(f, 'Id de la petición', `const b = $input.first().json.body || {};
const id = String(b.request_id || b.id || '');
return /^[\\w-]{8,80}$/.test(id) ? [{ json: { request_id: id } }] : [];`, [220, 420]);
  f.con('Aviso de Higgsfield', 'Id de la petición');
  programa(f, 'Sondeo cada 10 min', { field: 'minutes', minutesInterval: 10 }, [0, 600]);
  sql(f, 'Piezas en producción', `SELECT hf_request_id AS request_id FROM piezas WHERE estado = 'en_produccion' AND hf_request_id IS NOT NULL LIMIT 20;`, null, [220, 600]);
  f.con('Sondeo cada 10 min', 'Piezas en producción');
  si(f, '¿Hay peticiones?', 'Boolean($json.request_id)', [440, 600]);
  f.con('Piezas en producción', '¿Hay peticiones?');
  http(f, 'Higgsfield: estado', { metodo: 'GET', url: `=https://api.higgsfield.ai/requests/{{ $json.request_id }}/status`, cred: 'higgsfield', timeout: 20000 }, [660, 500], { onError: 'continueRegularOutput' });
  f.con('Id de la petición', 'Higgsfield: estado');
  f.con('¿Hay peticiones?', 'Higgsfield: estado', { salida: 0 });
  codigo(f, 'Interpretar resultado', INTERPRETAR_HF, [880, 500]);
  f.con('Higgsfield: estado', 'Interpretar resultado');
  si(f, '¿Terminó?', '$json.terminal === true', [1100, 500]);
  f.con('Interpretar resultado', '¿Terminó?');
  sql(f, 'Guardar resultado', `UPDATE piezas SET estado = CASE WHEN $2 THEN 'pendiente_aprobacion' ELSE 'fallida' END, media_url = CASE WHEN $2 THEN $3 ELSE media_url END, motivo_fallo = CASE WHEN $2 THEN NULL ELSE $4 END
WHERE hf_request_id = $1 AND estado = 'en_produccion' RETURNING id, titulo, estado;`, `[$json.request_id, $json.ok, $json.url || null, $json.motivo || null]`, [1320, 500]);
  f.con('¿Terminó?', 'Guardar resultado', { salida: 0 });
  si(f, '¿Actualizada?', 'Boolean($json.id)', [1540, 500]);
  f.con('Guardar resultado', '¿Actualizada?');
  ajustes(f, [1760, 420], [], 'Ajustes (aviso)');
  f.con('¿Actualizada?', 'Ajustes (aviso)', { salida: 0 });
  http(f, 'Avisar: vídeo', { url: `={{ $('Ajustes (aviso)').first().json.EVOLUTION_URL }}/message/sendText/{{ $('Ajustes (aviso)').first().json.INSTANCIA }}`,
    cuerpo: `{ number: $('Ajustes (aviso)').first().json.OWNER_WHATSAPP, text: 'Estudio Viral: «' + $('Guardar resultado').item.json.titulo + '» ' + ($('Guardar resultado').item.json.estado === 'pendiente_aprobacion' ? 'listo para aprobar' : 'falló') + '. ' + $('Ajustes (aviso)').first().json.APP_URL + '/consola/estudio-viral' }`, cred: 'evolution' }, [1980, 420], { onError: 'continueRegularOutput' });
  f.con('Ajustes (aviso)', 'Avisar: vídeo');

  // F8 · publicar: queda programada; la publicación real necesita las cuentas conectadas
  sql(f, 'Publicaciones programadas', `UPDATE publicaciones SET estado = 'programada' WHERE pieza_id = $1 AND plataforma = ANY($2::text[]) RETURNING plataforma;`, `[$json.body.pieza_id, '{' + ($json.body.plataformas || []).join(',') + '}']`, [660, 260]);
  f.con('Acción Estudio', 'Publicaciones programadas', { salida: 2 });
  f.nodo('Publicar (conectar cuentas)', 'n8n-nodes-base.noOp', 1, {}, [880, 260], { notes: 'Conecta aquí Instagram Graph API / TikTok Content Posting cuando las cuentas de A.R.E.S. existan. Hasta entonces la publicación es simulada en la consola.', notesInFlow: true });
  f.con('Publicaciones programadas', 'Publicar (conectar cuentas)');
  responder(f, 'Responder: publicación', `{ ok: true, respuesta: 'Programada.' }`, [1100, 260]);
  f.con('Publicar (conectar cuentas)', 'Responder: publicación');

  // Órdenes del owner (Opus 5.5)
  agenteIA(f, 'Estudio · consola (Opus 5.5)', `={{ $json.body.orden }}`, 'Eres el director del Estudio Viral de A.R.E.S. y hablas con el owner. Usa la herramienta estudio para ver segmentos, señales, oportunidades y piezas reales. Propones piezas concretas (gancho ≤16 palabras, formato, segmento, por qué ahora) basadas en datos. No produces vídeo ni publicas: eso lo aprueba el owner en la consola.', [660, 760]);
  f.con('Acción Estudio', 'Estudio · consola (Opus 5.5)', { salida: 3 });
  modelo(f, 'Opus 5.5 consola', 'opus', [600, 980], { maxTokens: 2000, temperatura: 0.6 });
  herramientaSql(f, 'estudio', 'Segmentos, señales del radar, oportunidades puntuadas y piezas del Estudio Viral. Pasa la tabla: segmentos, senales, oportunidades o piezas.',
    `SELECT to_jsonb(t) AS fila FROM (
  SELECT 'segmentos' AS tabla, codigo AS clave, nombre AS titulo, producto_ares AS detalle, prioridad::text AS valor FROM segmentos
  UNION ALL SELECT 'senales', plataforma, termino, metrica::text, multiplicador::text FROM senales
  UNION ALL SELECT 'oportunidades', segmento_codigo, titulo, angulo, puntuacion::text FROM oportunidades
  UNION ALL SELECT 'piezas', segmento_codigo, titulo, gancho, estado FROM piezas
) t WHERE t.tabla = $1 LIMIT 200;`, [740, 980], `[$fromAI('tabla', 'segmentos, senales, oportunidades o piezas', 'string')]`);
  f.ia('Opus 5.5 consola', 'Estudio · consola (Opus 5.5)', 'ai_languageModel');
  f.ia('estudio', 'Estudio · consola (Opus 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [880, 760]);
  f.con('Estudio · consola (Opus 5.5)', 'Responder a la consola');
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [660, 1120], 400);
  f.con('Acción Estudio', 'Responder: no reconocido', { salida: 4 });

  // F1–F3 · radar semanal (lunes 07:00) con Fable 5.2 → oportunidades puntuadas por código
  programa(f, 'Lunes 07:00', { field: 'cronExpression', expression: '0 7 * * 1' }, [0, 1300]);
  sql(f, 'Contexto del radar', `SELECT jsonb_build_object(
  'segmentos', (SELECT jsonb_agg(jsonb_build_object('codigo', codigo, 'nombre', nombre, 'producto', producto_ares, 'dolor', dolor, 'prioridad', prioridad)) FROM segmentos),
  'senales', (SELECT jsonb_agg(jsonb_build_object('termino', termino, 'plataforma', plataforma, 'metrica', metrica, 'segmento', segmento_codigo)) FROM senales WHERE detectada > now() - interval '60 days'),
  'rendimiento', (SELECT jsonb_agg(jsonb_build_object('pieza', p.titulo, 'segmento', p.segmento_codigo, 'vistas', m.vistas, 'retencion_3s', m.retencion_3s, 'leads', m.leads)) FROM metricas m JOIN publicaciones pu ON pu.id = m.publicacion_id JOIN piezas p ON p.id = pu.pieza_id WHERE m.fecha > current_date - 28)
) AS contexto;`, null, [220, 1300]);
  f.con('Lunes 07:00', 'Contexto del radar');
  cadenaIA(f, 'Plan semanal (Fable 5.2)', `=Contexto (segmentos, señales de los últimos 60 días y rendimiento de 28 días): {{ JSON.stringify($json.contexto) }}`,
    `Planificas la semana del Estudio Viral de A.R.E.S. Propón 5 oportunidades de pieza para los segmentos con más prioridad y mejor señal. Para cada una puntúa de 0 a 1 cinco factores, justificando con las señales: demanda (volumen medido), intencion (¿el público compra o solo aprende?), encaje (¿lo resuelve un producto de A.R.E.S. que ya existe?), momentum (crecimiento u outliers recientes), facilidad (¿se produce con un clip de Seedance + rótulos?). Si una señal no tiene dato, dilo en base y no la inventes. Aprende del rendimiento: repite formatos con mejor retención a 3 s.`,
    [440, 1300]);
  f.con('Contexto del radar', 'Plan semanal (Fable 5.2)');
  modelo(f, 'Fable 5.2', 'fable', [380, 1520], { maxTokens: 4000, temperatura: 0.5 });
  esquema(f, 'Esquema plan', {
    type: 'object', required: ['oportunidades'],
    properties: { oportunidades: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', required: ['titulo', 'segmento', 'angulo', 'formato', 'factores', 'base'], properties: {
      titulo: { type: 'string' }, segmento: { type: 'string' }, angulo: { type: 'string' }, formato: { type: 'string' }, base: { type: 'string' },
      factores: { type: 'object', required: ['demanda', 'intencion', 'encaje', 'momentum', 'facilidad'], properties: Object.fromEntries(['demanda', 'intencion', 'encaje', 'momentum', 'facilidad'].map((k) => [k, { type: 'number', minimum: 0, maximum: 1 }])) },
    } } } },
  }, [520, 1520]);
  f.ia('Fable 5.2', 'Plan semanal (Fable 5.2)', 'ai_languageModel');
  f.ia('Esquema plan', 'Plan semanal (Fable 5.2)', 'ai_outputParser');
  codigo(f, 'Puntuar oportunidades', PUNTUAR_OPORTUNIDADES, [660, 1300]);
  f.con('Plan semanal (Fable 5.2)', 'Puntuar oportunidades');
  sql(f, 'Guardar oportunidades', `INSERT INTO oportunidades (clave, titulo, segmento_codigo, angulo, formato, puntuacion, desglose)
SELECT $1, $2, (SELECT codigo FROM segmentos WHERE codigo = $3), $4, $5, $6, $7::jsonb ON CONFLICT (clave) DO NOTHING;`,
    `[$json.clave, $json.titulo, $json.segmento_codigo, $json.angulo, $json.formato, $json.puntuacion, JSON.stringify($json.desglose)]`, [880, 1300]);
  f.con('Puntuar oportunidades', 'Guardar oportunidades');
  ajustes(f, [1100, 1300], [], 'Ajustes (radar)');
  f.con('Guardar oportunidades', 'Ajustes (radar)');
  http(f, 'Avisar: top de la semana', { url: `={{ $('Ajustes (radar)').first().json.EVOLUTION_URL }}/message/sendText/{{ $('Ajustes (radar)').first().json.INSTANCIA }}`,
    cuerpo: `{ number: $('Ajustes (radar)').first().json.OWNER_WHATSAPP, text: 'Estudio Viral · top de la semana:\\n' + $('Puntuar oportunidades').all().slice(0, 3).map((i) => '• ' + i.json.puntuacion + ' · ' + i.json.titulo).join('\\n') + '\\nElige en ' + $('Ajustes (radar)').first().json.APP_URL + '/consola/estudio-viral' }`, cred: 'evolution' }, [1320, 1300], { onError: 'continueRegularOutput', executeOnce: true });
  f.con('Ajustes (radar)', 'Avisar: top de la semana');
  return f.json();
}

// =====================================================================================
// 06 · Hacienda — calendario, IVA e impuestos
// =====================================================================================
const SISTEMA_HACIENDA = 'Eres el agente de Hacienda de A.R.E.S. y hablas con el owner de la sociedad. Usa SIEMPRE las herramientas antes de responder: '
  + 'calendario_fiscal (obligaciones con su vencimiento y estado), iva_por_trimestre (IVA devengado, deducible y resultado por trimestre), '
  + 'facturas_recibidas (con sus avisos) y empresa_y_archivo (datos públicos de la sociedad y documentos subidos). Reglas: '
  + '1) No inventes cifras: los importes salen de las herramientas, calculados por código; si falta un dato, dilo y pide exactamente qué documento o dato hace falta y dónde subirlo (Consola → Hacienda). '
  + '2) No presentas ni firmas nada: preparas, avisas y pides; la presentación la hace el owner o su gestoría en la sede de la AEAT o en el Registro Mercantil. '
  + '3) Las facturas recibidas por revisar no cuentan hasta que el owner las confirma: dilo cuando afecte a un resultado. '
  + '4) Señala los riesgos con fecha: vencimientos próximos o pasados, facturas sin NIF (no dan derecho a deducir), obligaciones condicionales que conviene decidir (347, 202). '
  + '5) No eres asesor fiscal: en dudas de criterio (deducibilidad, prorrata, operaciones intracomunitarias, tipos del Impuesto sobre Sociedades) recomienda confirmarlo con la gestoría. '
  + 'Responde en español, breve y ordenado, con fechas en formato DD/MM/AAAA.';

function hacienda() {
  const f = new Flujo('06 · Hacienda — calendario, IVA e impuestos', 'Agente de Hacienda (Opus 5.5) con datos reales por SQL y aviso diario de vencimientos y facturas por revisar. No presenta nada: prepara, avisa y pide.');
  f.nota('## Hacienda\n/webhook/ares-hacienda → orden (consola y cola de ARES).\nCada día laborable a las 08:20: vencimientos en 10 días o menos y facturas recibidas por revisar desde hace más de un día → aviso al owner por WhatsApp.\nEl calendario lo calcula la app (src/lib/hacienda.ts) desde el 036; las cifras, SQL. El modelo no calcula importes ni presenta modelos.', [-80, -340], 540, 200);
  webhook(f, 'Órdenes para Hacienda', 'ares-hacienda', [0, 0]);
  ajustes(f, [220, 0]);
  f.con('Órdenes para Hacienda', 'Ajustes');
  segun(f, 'Acción Hacienda', '$json.body.accion', ['orden'], [440, 0]);
  f.con('Ajustes', 'Acción Hacienda');
  agenteIA(f, 'Hacienda · consola (Opus 5.5)', `={{ $json.body.orden }}`, SISTEMA_HACIENDA, [660, -20], { iteraciones: 8 });
  f.con('Acción Hacienda', 'Hacienda · consola (Opus 5.5)', { salida: 0 });
  modelo(f, 'Opus 5.5 Hacienda', 'opus', [520, 200], { maxTokens: 2500, temperatura: 0.2 });
  herramientaSql(f, 'calendario_fiscal', 'Obligaciones fiscales y mercantiles de la sociedad: modelo, periodo, nombre, organismo, vencimiento, días que faltan, estado (pendiente, presentada, no_aplica), condición e importe presentado.',
    `SELECT modelo, periodo, nombre, organismo, vence::text, (vence - current_date) AS dias, estado, condicion, importe::text, notas FROM obligaciones ORDER BY vence LIMIT 60;`, [640, 200]);
  herramientaSql(f, 'iva_por_trimestre', 'IVA por trimestre calculado por SQL: devengado (facturas emitidas, no proformas) y deducible (facturas recibidas confirmadas y deducibles), con su resultado.',
    `WITH e AS (SELECT to_char(fecha_expedicion, 'YYYY') || '-T' || extract(quarter FROM fecha_expedicion) AS periodo, sum(base) AS base, sum(iva) AS iva FROM facturas
  WHERE estado IN ('emitida','enviada','cobrada') AND fecha_expedicion IS NOT NULL GROUP BY 1),
r AS (SELECT to_char(fecha, 'YYYY') || '-T' || extract(quarter FROM fecha) AS periodo, sum(base) AS base, sum(iva) AS iva FROM facturas_recibidas
  WHERE estado = 'confirmada' AND deducible AND fecha IS NOT NULL GROUP BY 1)
SELECT coalesce(e.periodo, r.periodo) AS periodo, coalesce(e.base, 0)::text AS base_devengada, coalesce(e.iva, 0)::text AS iva_devengado,
  coalesce(r.base, 0)::text AS base_deducible, coalesce(r.iva, 0)::text AS iva_deducible, (coalesce(e.iva, 0) - coalesce(r.iva, 0))::text AS resultado
FROM e FULL JOIN r ON r.periodo = e.periodo ORDER BY 1 DESC LIMIT 12;`, [760, 200]);
  herramientaSql(f, 'facturas_recibidas', 'Facturas recibidas recientes: fecha, proveedor, NIF, número, importes, estado (leyendo, revisar, confirmada, descartada), origen y avisos del código.',
    `SELECT id, fecha::text, proveedor, proveedor_nif, numero, base::text, iva::text, total::text, deducible, estado, origen, avisos FROM facturas_recibidas ORDER BY creada DESC LIMIT 60;`, [880, 200]);
  herramientaSql(f, 'empresa_y_archivo', 'Datos públicos de la sociedad y lista de documentos del archivo (tipo, nombre y fecha; nunca su contenido).',
    `SELECT 'empresa' AS que, datos::text AS detalle FROM empresa WHERE id = 1
UNION ALL SELECT 'documento', categoria || ' · ' || coalesce(tipo, '') || ' · ' || nombre || ' · ' || subido::date FROM documentos WHERE categoria IN ('empresa','justificante') LIMIT 80;`, [1000, 200]);
  f.ia('Opus 5.5 Hacienda', 'Hacienda · consola (Opus 5.5)', 'ai_languageModel');
  for (const h of ['calendario_fiscal', 'iva_por_trimestre', 'facturas_recibidas', 'empresa_y_archivo']) f.ia(h, 'Hacienda · consola (Opus 5.5)', 'ai_tool');
  responder(f, 'Responder a la consola', `{ ok: true, respuesta: $json.output }`, [1000, -20]);
  f.con('Hacienda · consola (Opus 5.5)', 'Responder a la consola');
  responder(f, 'Responder: no reconocido', `{ ok: false, error: 'Acción no reconocida' }`, [660, 380], 400);
  f.con('Acción Hacienda', 'Responder: no reconocido', { salida: 1 });

  // Aviso diario
  programa(f, 'Cada día laborable 08:20', { field: 'cronExpression', expression: '20 8 * * 1-5' }, [0, 640]);
  sql(f, 'Resumen del día', `SELECT
  (SELECT coalesce(json_agg(json_build_object('nombre', nombre, 'vence', to_char(vence, 'DD/MM/YYYY'), 'dias', vence - current_date) ORDER BY vence), '[]'::json)
     FROM obligaciones WHERE estado = 'pendiente' AND vence <= current_date + 10) AS vencimientos,
  (SELECT count(*)::int FROM facturas_recibidas WHERE estado = 'revisar' AND creada < now() - interval '1 day') AS por_revisar;`, null, [220, 640]);
  f.con('Cada día laborable 08:20', 'Resumen del día');
  si(f, '¿Hay algo que avisar?', '($json.vencimientos || []).length > 0 || $json.por_revisar > 0', [440, 640]);
  f.con('Resumen del día', '¿Hay algo que avisar?');
  ajustes(f, [660, 600], [], 'Ajustes (aviso)');
  f.con('¿Hay algo que avisar?', 'Ajustes (aviso)', { salida: 0 });
  http(f, 'Avisar al owner', {
    url: `={{ $('Ajustes (aviso)').first().json.EVOLUTION_URL }}/message/sendText/{{ $('Ajustes (aviso)').first().json.INSTANCIA }}`,
    cuerpo: `{ number: $('Ajustes (aviso)').first().json.OWNER_WHATSAPP, text: 'Hacienda:\\n' + ($('Resumen del día').first().json.vencimientos || []).map((v) => '• ' + v.nombre + ' — vence el ' + v.vence + (v.dias < 0 ? ' (VENCIDA)' : v.dias === 0 ? ' (hoy)' : ' (en ' + v.dias + ' días)')).join('\\n') + ($('Resumen del día').first().json.por_revisar ? '\\n• ' + $('Resumen del día').first().json.por_revisar + ' factura(s) recibida(s) por revisar' : '') + '\\nRevisa en ' + $('Ajustes (aviso)').first().json.APP_URL + '/consola/hacienda' }`,
    cred: 'evolution', timeout: 15000,
  }, [880, 600], { onError: 'continueRegularOutput' });
  f.con('Ajustes (aviso)', 'Avisar al owner');
  return f.json();
}

const FLUJOS = { '00_ARES_ORQUESTADOR.json': ares, '01_HERMES_GMAIL.json': hermes, '02_CRM.json': crm, '03_PRESUPUESTOS.json': presupuestos, '04_FACTURAS.json': facturas, '05_ESTUDIO_VIRAL.json': estudio, '06_HACIENDA.json': hacienda };
for (const [archivo, fn] of Object.entries(FLUJOS)) {
  const w = fn();
  writeFileSync(new URL(`../${archivo}`, import.meta.url), JSON.stringify(w, null, 2) + '\n');
  console.log(`${archivo}: ${w.nodes.length} nodos`);
}
