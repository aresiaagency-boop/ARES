// ARES — enrutado de intenciones. En producción enruta el modelo (Haiku 5.5) dentro de
// n8n/00_ARES_ORQUESTADOR; esta versión determinista es el respaldo cuando n8n no responde y la
// referencia de las evaluaciones (eval/orquestador.jsonl). Las reglas de seguridad van primero.

export type Intencion =
  | 'baja' | 'humano' | 'presupuesto' | 'precios' | 'factura' | 'reserva_demo' | 'contenido' | 'soporte' | 'consulta' | 'saludo';

export type Ruta = { intencion: Intencion; agente: 'ares' | 'crm' | 'presupuestos' | 'facturas' | 'hermes' | 'estudio-viral' | 'humano' };

const quitarTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const REGLAS: [Intencion, RegExp][] = [
  ['baja', /\b(baja|stop|unsubscribe|no me escribas|dejad de escribir|borra(d)? mis datos|abmelden)\b/],
  ['humano', /\b(persona|humano|alguien del equipo|hablar con (alguien|ronald|un agente)|operador|mensch|real person)\b/],
  ['factura', /\b(factura|facturas|proforma|recibo|invoice|rechnung|cobro|he pagado|pago pendiente)\b/],
  ['presupuesto', /\b(presupuesto|cotizacion|propuesta|quote|angebot|cuanto me (costaria|saldria)|precio cerrado)\b/],
  ['precios', /\b(cuanto (cuesta|vale|sale)|precio|precios|tarifa|tarifas|cuota|how much|price|kostet|preis)\b/],
  ['reserva_demo', /\b(demo|demostracion|reunion|llamada|cita|agendar|reservar|reserva|ver (la|una) app|probar|prueba)\b/],
  ['contenido', /\b(video|videos|reel|reels|tiktok|contenido|redes sociales|instagram|publicacion|estudio 4k)\b/],
  ['soporte', /\b(no funciona|error|fallo|incidencia|problema|caido|no responde|bug)\b/],
  ['saludo', /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hello|hi|hallo|hey)[\s!.,]*$/],
];

export function clasificarLocal(texto: string): Ruta {
  const t = quitarTildes(texto.trim());
  for (const [intencion, re] of REGLAS) {
    if (re.test(t)) return { intencion, agente: destino(intencion) };
  }
  return { intencion: 'consulta', agente: 'ares' };
}

export function destino(i: Intencion): Ruta['agente'] {
  switch (i) {
    case 'presupuesto': return 'presupuestos';
    case 'factura': return 'facturas';
    case 'reserva_demo': return 'crm';
    case 'contenido': return 'estudio-viral';
    case 'humano': case 'soporte': return 'humano';
    default: return 'ares';
  }
}

export const PRESENTACION: Record<string, string> = {
  es: 'Hola, soy ARES, la inteligencia artificial de A.R.E.S.',
  en: "Hi, I'm ARES, the AI assistant of A.R.E.S.",
  de: 'Hallo, ich bin ARES, die KI von A.R.E.S.',
};

export function detectarIdioma(texto: string): 'es' | 'en' | 'de' {
  const t = quitarTildes(texto);
  if (/\b(hallo|ich|und|nicht|bitte|danke|wohnung|kostet|guten)\b/.test(t)) return 'de';
  if (/\b(the|and|please|thanks|hello|how much|can you|i want|booking)\b/.test(t)) return 'en';
  return 'es';
}

/** Respuesta de respaldo (n8n caído). Nunca inventa: solo catálogo publicado y paso a una persona. */
export function respuestaLocal(texto: string, primerMensaje: boolean): { texto: string; ruta: Ruta } {
  const ruta = clasificarLocal(texto);
  const idioma = detectarIdioma(texto);
  const hola = primerMensaje ? `${PRESENTACION[idioma]} ` : '';
  const R: Record<Intencion, string> = {
    baja: 'Hecho: no volveremos a escribirte. Si quieres que borremos tus datos, dilo aquí o en aresiaagency@gmail.com.',
    humano: 'Te paso con una persona del equipo. Te escribirá por aquí en cuanto esté disponible (horario de Palma).',
    factura: 'Para facturas, una persona del equipo revisa tu caso. Déjame el número de factura o el nombre de tu empresa.',
    presupuesto: 'Te preparo un presupuesto cerrado. Cuéntame en una frase a qué se dedica tu negocio y qué se te escapa (llamadas, WhatsApp, reservas, facturas…).',
    reserva_demo: 'Te reservo una demo de 20 minutos. ¿Qué día y franja te viene bien? Si me dices tu sector, la preparo con un caso como el tuyo.',
    contenido: 'Para vídeos, el Estudio 4K convierte tu idea en piezas con gancho para tus redes, y tú apruebas cada una antes de publicar. ¿De qué negocio se trata?',
    soporte: 'Siento la incidencia. La paso ahora a una persona del equipo; cuéntame qué agente es y qué ha pasado.',
    precios: 'Precios publicados (IVA aparte): FLYDISH y HEFESTO, 101 €/mes. Planes a medida: Essential 297 €/mes + 290 € de alta; Growth 597 €/mes + 490 €; Enterprise 897 €/mes + 990 €. BUROINSTANT es gratis en la beta. Sin permanencia. ¿Te preparo un presupuesto cerrado para tu negocio?',
    saludo: '¿En qué te ayudo? Puedo enseñarte FLYDISH (restaurantes), HEFESTO (inmobiliarias), los planes a medida o prepararte un presupuesto.',
    consulta: 'Te ayudo con eso. A.R.E.S. crea agentes que atienden a tus clientes por WhatsApp, voz o web y resuelven: reservan, agendan y preparan documentos. ¿A qué se dedica tu negocio?',
  };
  return { texto: `${hola}${R[ruta.intencion]}`.trim(), ruta };
}
