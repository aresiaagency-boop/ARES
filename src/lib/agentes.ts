// Registro de los agentes de la plataforma. Cada sección de la consola es uno de ellos.
// Asignación de modelos según el trabajo (ver CLAUDE.md): Haiku 5.5 enruta y clasifica,
// Sonnet 5.5 conversa y redacta, Opus 5.5 resuelve lo complejo, Fable 5.2 planifica a varios días.

export type AgenteId = 'ares' | 'hermes' | 'crm' | 'presupuestos' | 'facturas' | 'hacienda' | 'estudio-viral';

export type Agente = {
  id: AgenteId;
  nombre: string;
  rol: string;
  flujo: string;           // archivo en /n8n
  webhook: string;         // ruta del webhook de n8n
  modelo: string;
  info: string;            // el punto de información de la sección
  hace: string[];
  aprueba: string[];       // lo que siempre pasa por una persona
  ejemplos: string[];      // órdenes de ejemplo para la caja de mando
};

export const AGENTES: Agente[] = [
  {
    id: 'ares', nombre: 'ARES', rol: 'Orquestador · WhatsApp', flujo: '00_ARES_ORQUESTADOR.json', webhook: 'ares-orquestador',
    modelo: 'Haiku 5.5 enruta · Sonnet 5.5 responde · OpenAI de respaldo',
    info: 'ARES recibe cada mensaje de WhatsApp (Evolution API) y del chat del portal, se presenta como IA, entiende qué necesita la persona y lo deriva al agente que toca. Lo que no sabe, no lo inventa: lo pasa a una persona.',
    hace: ['Atiende WhatsApp y el chat web 24/7 en ES · EN · DE', 'Enruta a CRM, Presupuestos, Facturas, Estudio Viral o HERMES', 'Registra la conversación y el contacto', 'Respeta la baja (LSSI art. 21) al instante'],
    aprueba: ['Pasar una conversación a modo humano', 'Cualquier envío masivo'],
    ejemplos: ['Resume las conversaciones de hoy y dime cuáles necesitan a una persona', 'Escribe a los contactos calientes que no han respondido en 48 h (borrador)'],
  },
  {
    id: 'hermes', nombre: 'HERMES', rol: 'Correo · Gmail', flujo: '01_HERMES_GMAIL.json', webhook: 'ares-hermes',
    modelo: 'Haiku 5.5 clasifica · Sonnet 5.5 redacta',
    info: 'HERMES lee el Gmail de A.R.E.S. cada pocos minutos, clasifica cada correo (lead, cliente, proveedor, factura, administración, spam), crea o actualiza el contacto y redacta la respuesta. Ningún correo sale sin tu aprobación.',
    hace: ['Clasifica y resume la bandeja de entrada', 'Crea leads en el CRM desde el correo', 'Redacta respuestas en tu tono', 'Envía presupuestos y facturas aprobados'],
    aprueba: ['Todo envío de correo', 'Archivar o descartar un correo de cliente'],
    ejemplos: ['¿Qué correos importantes han llegado hoy?', 'Redacta una respuesta a la gestoría pidiendo el modelo 303'],
  },
  {
    id: 'crm', nombre: 'CRM', rol: 'Contactos y embudo', flujo: '02_CRM.json', webhook: 'ares-crm',
    modelo: 'Sonnet 5.5 extrae · puntuación determinista',
    info: 'El agente CRM mantiene ordenados los contactos: los crea desde WhatsApp, web o Gmail, los puntúa (frío, templado, caliente), los mueve por el embudo y te propone la siguiente acción con fecha.',
    hace: ['Alta y deduplicado de contactos', 'Puntuación frío / templado / caliente', 'Siguiente acción con fecha', 'Agenda demos'],
    aprueba: ['Marcar como ganado o perdido', 'Escribir a un contacto que no lo ha pedido'],
    ejemplos: ['¿Qué contactos calientes no tienen siguiente acción?', 'Mueve a Diagnóstico a los que pidieron demo esta semana'],
  },
  {
    id: 'presupuestos', nombre: 'Presupuestos', rol: 'Propuestas cerradas', flujo: '03_PRESUPUESTOS.json', webhook: 'ares-presupuestos',
    modelo: 'Opus 5.5 propone líneas · importes calculados por código',
    info: 'A partir de una frase del cliente («tengo un restaurante y pierdo reservas por WhatsApp»), el agente elige del catálogo el agente o plan que encaja, estima las horas de implantación a 100 €/h y explica por qué. Tú apruebas antes de que salga.',
    hace: ['Propone líneas del catálogo con razonamiento', 'Calcula IVA y totales (código, no el modelo)', 'Genera enlace público para aceptar', 'Al aceptarse, avisa a Facturas y al CRM'],
    aprueba: ['Todo presupuesto antes de enviarse', 'Descuentos fuera de catálogo'],
    ejemplos: ['Presupuesto para una inmobiliaria de Palma con 6 agentes que vende a alemanes', 'Presupuesto Growth + Estudio 4K para una clínica dental'],
  },
  {
    id: 'facturas', nombre: 'Facturas', rol: 'Facturación y cobros', flujo: '04_FACTURAS.json', webhook: 'ares-facturas',
    modelo: 'Sonnet 5.5 · lee facturas recibidas · numeración y huella por código',
    info: 'Convierte un presupuesto aceptado en factura, con numeración correlativa por serie, IVA y huella encadenada preparada para Veri*Factu. Mientras no haya NIF del emisor configurado, solo genera proformas. Recuerda con cortesía las vencidas.',
    hace: ['Proforma desde presupuesto aceptado', 'Numeración correlativa y huella SHA-256', 'Lee las facturas recibidas (PDF, foto o XML) y las deja para revisar', 'Recordatorios de cobro corteses'],
    aprueba: ['Emitir cada factura', 'Anular o rectificar', 'Confirmar cada factura recibida'],
    ejemplos: ['¿Qué facturas vencen esta semana?', 'Prepara la proforma del presupuesto aceptado más reciente'],
  },
  {
    id: 'hacienda', nombre: 'Hacienda', rol: 'Impuestos y archivo', flujo: '06_HACIENDA.json', webhook: 'ares-hacienda',
    modelo: 'Opus 5.5 analiza · cifras y plazos por código',
    info: 'El agente de Hacienda reúne lo fiscal de la sociedad: facturas emitidas y recibidas, el calendario de modelos (303, 390, 347, 200, 202, libros y cuentas) según el alta censal, el archivo de la empresa y lo que falta. Prepara borradores, te avisa 15 días antes y te pide lo que necesita. No presenta nada en la AEAT: eso lo haces tú o tu gestoría.',
    hace: ['Calendario fiscal con avisos 15 días antes', 'Borrador del IVA trimestral calculado por código', 'Estimación del Impuesto sobre Sociedades', 'Pide las facturas, datos y justificantes que faltan'],
    aprueba: ['Confirmar cada factura recibida', 'Presentar cualquier modelo (en la sede de la AEAT)', 'Marcar una obligación como presentada o no aplicable'],
    ejemplos: ['¿Qué tengo que presentar en los próximos 30 días y qué me falta?', 'Resume el IVA de este trimestre y dime qué facturas no cuentan y por qué'],
  },
  {
    id: 'estudio-viral', nombre: 'Estudio Viral', rol: 'Marketing · Higgsfield', flujo: '05_ESTUDIO_VIRAL.json', webhook: 'ares-estudio-viral',
    modelo: 'Opus 5.5 guion y prompt · Fable 5.2 plan semanal · Seedance 2.5 (Higgsfield) vídeo',
    info: 'Circuito cerrado: radar de señales (vidIQ, Higgsfield, métricas propias) → segmento → oportunidad puntuada → guion con gancho de 3 s → prompt de vídeo → prueba previa → vídeo con Seedance 2.5 → tu aprobación → publicación → métricas que alimentan el siguiente radar.',
    hace: ['Radar semanal de tendencias por segmento', 'Ranking de oportunidades con puntuación explicada', 'Guion, descripción, hashtags y CTA por pieza', 'Vídeo 9:16 con Seedance 2.5 y etiqueta de IA'],
    aprueba: ['Gastar créditos de Higgsfield', 'Publicar cualquier pieza'],
    ejemplos: ['Propón 3 piezas para restaurantes de Mallorca esta semana', 'Reescribe el gancho de la pieza «Son las 23:12» para alemán'],
  },
];

export const agente = (id: string) => AGENTES.find((a) => a.id === id) ?? null;
