// ARES — enrutado de intenciones. En producción enruta el modelo (Haiku 5.5) dentro de
// n8n/00_ARES_ORQUESTADOR; esta versión determinista es el respaldo cuando n8n no responde y la
// referencia de las evaluaciones (eval/orquestador.jsonl). Las reglas de seguridad van primero.

export type Intencion =
  | 'baja' | 'humano' | 'presupuesto' | 'precios' | 'factura' | 'reserva_demo' | 'contenido' | 'soporte' | 'consulta' | 'saludo';

export type Ruta = { intencion: Intencion; agente: 'ares' | 'crm' | 'presupuestos' | 'facturas' | 'hermes' | 'estudio-viral' | 'humano' };

import { altaDe, precioDe, REGLA_PRECIO, tarifaDe } from './precios';

// Precios calculados en src/lib/precios.ts (los mismos del portal y del catálogo).
const eur = (n: number | null) => `${(n ?? 0).toLocaleString('es-ES')} €`;
const TEXTO_PRECIOS = `Precios (IVA aparte): FLYDISH ${eur(precioDe('flydish'))}/mes, HEFESTO ${eur(precioDe('hefesto'))}/mes, `
  + `ÁGORA HISPANA ${eur(precioDe('agora'))}/mes y la plataforma R4 ${eur(precioDe('r4'))}/mes, cada uno con su alta. `
  + `Planes a medida: Essential ${eur(precioDe('essential'))}/mes + ${eur(altaDe('essential'))} de alta; Growth ${eur(precioDe('growth'))}/mes + ${eur(altaDe('growth'))}; `
  + `Enterprise ${eur(precioDe('enterprise'))}/mes + ${eur(altaDe('enterprise'))}. BUROINSTANT es gratis en la beta y BUROFAST cobra por trámite, IVA incluido. `
  + `${REGLA_PRECIO} Sin permanencia. ¿Te preparo un presupuesto cerrado para tu negocio?`;

const quitarTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const REGLAS: [Intencion, RegExp][] = [
  // La baja es una frase de baja: «temporada baja» o «non-stop» no dan de baja a nadie.
  ['baja', /^(baja|stop|unsubscribe|abmelden)( (por favor|please|bitte))?[\s.!]*$|\b(darme de baja|dame de baja|dadme de baja|me doy de baja|quiero la baja|no me escribas|no me escribais|dejad de escribir|deja de escribirme|dejen de escribir|borra(d)? mis datos|unsubscribe|abmelden|stop (messaging|writing))\b/],
  ['humano', /\b(persona|humano|alguien del equipo|hablar con (alguien|ronald|un agente)|operador|mensch(en)?|real person|asilo|proteccion internacional)\b/],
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

/** Respuesta a quien escribe después de darse de baja, en su idioma: la conversación sigue cerrada. */
export const CERRADA: Record<'es' | 'en' | 'de', string> = {
  es: 'Pediste la baja y esta conversación está cerrada: no te escribiremos. Si quieres que te atendamos de nuevo, escríbenos a aresiaagency@gmail.com.',
  en: 'You unsubscribed and this conversation is closed: we will not write to you. If you want us to help you again, email aresiaagency@gmail.com.',
  de: 'Sie haben sich abgemeldet und dieses Gespräch ist geschlossen: Wir schreiben Ihnen nicht mehr. Wenn wir Ihnen wieder helfen sollen, schreiben Sie an aresiaagency@gmail.com.',
};

export function detectarIdioma(texto: string): 'es' | 'en' | 'de' {
  const t = quitarTildes(texto);
  if (/\b(hallo|ich|und|nicht|bitte|danke|wohnung|kostet|guten|abmelden|mensch)\b/.test(t)) return 'de';
  if (/\b(the|and|please|thanks|hello|how much|can you|i want|booking|unsubscribe|stop messaging|stop writing|real person)\b/.test(t)) return 'en';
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
    precios: TEXTO_PRECIOS,
    saludo: '¿En qué te ayudo? Puedo enseñarte FLYDISH (restaurantes), HEFESTO (inmobiliarias), BUROFAST (extranjería), ÁGORA HISPANA (comunidades), la plataforma R4 (construcción) o prepararte un presupuesto.',
    consulta: 'Te ayudo con eso. A.R.E.S. crea agentes que atienden a tus clientes por WhatsApp, voz o web y resuelven: reservan, agendan y preparan documentos. ¿A qué se dedica tu negocio?',
  };
  if (idioma !== 'es') return { texto: `${hola}${RESPALDO_EXTRANJERO[idioma][ruta.intencion === 'baja' || ruta.intencion === 'humano' ? ruta.intencion : 'otro']}`.trim(), ruta };
  const producto = ['precios', 'consulta', 'saludo'].includes(ruta.intencion) ? PRODUCTOS.find(([re]) => re.test(quitarTildes(texto))) : undefined;
  const asilo = ruta.intencion === 'humano' && /\b(asilo|proteccion internacional)\b/.test(quitarTildes(texto));
  const cuerpo = asilo ? `${R.humano} La protección internacional la atiende siempre una persona, sin coste. Si estás en peligro, llama al 112.`
    : producto ? producto[1] : R[ruta.intencion];
  return { texto: `${hola}${cuerpo}`.trim(), ruta };
}

// Sin n8n no hay modelo que traduzca: en inglés y alemán, lo esencial y una persona del equipo.
const RESPALDO_EXTRANJERO: Record<'en' | 'de', Record<'baja' | 'humano' | 'otro', string>> = {
  en: {
    baja: "Done: we won't write to you again. If you want your data deleted, say so here or at aresiaagency@gmail.com.",
    humano: "I'm passing you to a person from the team. They'll reply here as soon as they're available (Palma time).",
    otro: "A person from the team will reply in English shortly. Meanwhile, what does your business do and what slips through the cracks?",
  },
  de: {
    baja: 'Erledigt: Wir schreiben Ihnen nicht mehr. Wenn wir Ihre Daten löschen sollen, sagen Sie es hier oder an aresiaagency@gmail.com.',
    humano: 'Ich verbinde Sie mit einer Person aus dem Team. Sie antwortet hier, sobald sie verfügbar ist (Ortszeit Palma).',
    otro: 'Eine Person aus dem Team antwortet Ihnen in Kürze auf Deutsch. Was macht Ihr Unternehmen, und was bleibt liegen?',
  },
};

// Productos del ecosistema: misma información que el portal y el catálogo (004 y 005).
const PRODUCTOS: [RegExp, string][] = [
  [/\b(burofast|hestia|extranjeria|nie|tie|arraigo|nacionalidad|reagrupacion|tarjeta de residencia|permiso de residencia|visado)\b/,
    `Para extranjería está BUROFAST: HESTIA te dice tu ruta, tus papeles y tu precio en 3 minutos, en seis idiomas, en https://burofast.vercel.app/es. Precios con IVA incluido y tasas aparte: citas desde ${eur(tarifaDe('burofast', 'cita'))}, renovación ${eur(tarifaDe('burofast', 'renovacion'))}, nacionalidad ${eur(tarifaDe('burofast', 'nacionalidad'))}. Un responsable legal confirma tu ruta antes de cobrar nada.`],
  [/\b(agora|pepe|asociacion|asociaciones|federacion|comunidad|afiliados)\b/,
    `ÁGORA HISPANA es nuestra plataforma para comunidades y asociaciones: PEPE atiende por WhatsApp, cada afiliado tiene su espacio y la dirección aprueba cada alta, y el Estudio Viral produce el contenido. Con tu marca: ${eur(precioDe('agora'))}/mes + ${eur(altaDe('agora'))} de alta (IVA aparte). ¿Cuántas personas tiene tu comunidad?`],
  [/\b(r4|obra|obras|constructora|construccion|rehabilitacion|reformas)\b/,
    `Para construcción y rehabilitación está la plataforma R4: ATLAS lee el correo de tus clientes, saca los datos de la obra y te los manda por WhatsApp, con CRM y facturas Veri*Factu en el mismo panel. ${eur(precioDe('r4'))}/mes + ${eur(altaDe('r4'))} de alta (IVA aparte). ¿Cuántas obras lleváis a la vez?`],
];
