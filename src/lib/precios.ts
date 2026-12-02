// Modelo de precios de A.R.E.S.: cada precio sale de aquí y de ningún otro sitio.
// `npm run precios` genera con él portal/precios.json, db/migrations/005_precios_calculados.sql y docs/precios.md.
//
// La regla, en tres comprobaciones:
//   1. Suelo: lo que cuesta servir al cliente. El coste variable propio (IA, servidores, vídeo) se multiplica por 3
//      (margen bruto ≥ 66 %); lo que factura un tercero por uso (mensajes de WhatsApp, minutos de voz) se repercute
//      al coste; cada hora de soporte cuenta a la tarifa de A.R.E.S. (100 €/h); y se suma la comisión de Stripe.
//   2. Valor: las horas que el cliente deja de dedicar, a su coste laboral real (INE), más lo que deja de perder.
//   3. Escalera: el precio es el escalón más cercano a max(suelo, valor/5) que no queda más de un 2 % por debajo
//      del suelo. Cuando el suelo manda, el precio pasa de la quinta parte del valor: por eso lo publicado
//      (REGLA_PRECIO) solo promete lo que las evals comprueban: cubre el coste real y devuelve más de lo que cuesta.
// Cada supuesto lleva su fuente o la marca «supuesto». Cambia un supuesto y `npm run precios` recalcula todo.

export type IdFuente = keyof typeof FUENTES;
export const FUENTES = {
  ineHora: { texto: 'INE, Encuesta Trimestral de Coste Laboral, 2.º trimestre 2026: coste por hora efectiva 26,18 €', url: 'https://www.ine.es/dyngs/Prensa/ETCL2T26.htm' },
  ineHosteleria: { texto: 'INE, Encuesta Anual de Coste Laboral 2025: hostelería, 23.690,02 € por trabajador y año', url: 'https://ine.es/dyngs/Prensa/EACL2025.htm' },
  claude: { texto: 'Precios de la API de Claude (USD por millón de tokens): Haiku 5.5 0,10/0,50; Sonnet 5.5 2/10; Opus 5.5 4/20', url: 'https://platform.claude.com/docs/en/about-claude/pricing' },
  fable: { texto: 'Fable 5.2 a 8/40 USD por millón de tokens (CloudZero, con la página de precios de Claude, nov-2026)', url: 'https://www.cloudzero.com/blog/claude-mythos-pricing/' },
  whatsapp: { texto: 'Meta, mensajes en España (ago-2026): utilidad 0,0166 €, marketing 0,0509 €', url: 'https://meetergo.com/es/blog/whatsapp-business-precio' },
  stripe: { texto: 'Stripe España: 1,5 % + 0,25 € por tarjeta del EEE; Billing 0,7 % del volumen recurrente', url: 'https://stripe.com/es/pricing' },
  higgsfield: { texto: 'Higgsfield: Seedance 2.5, 8 s a 720p = 56 créditos; plan Plus 49 $/mes por 1.000 créditos. Calculamos el crédito a 0,059 € (paquete de 500 por 29,41 €), más caro que en el plan', url: 'https://higgsfield.ai/blog/seedance-2-5-pricing-2026' },
  voz: { texto: 'Agente de voz todo incluido: 0,30–0,33 € por minuto (telefonía, transcripción, modelo y voz)', url: 'https://www.cloudtalk.io/es/blog/precios-de-vapi-ai/' },
  vps: { texto: 'Hostinger KVM 2 (2 vCPU, 8 GB): 7,79 €/mes en promoción', url: 'https://www.hostinger.com/at/Preise/vps-hosting' },
  noShows: { texto: 'TheFork 2025: 3,3 % de reservas fantasma; 78,30 € perdidos por mesa (2,9 comensales × 27 €)', url: 'https://www.esdiario.com/economia/260708/192740/coste-reservas-fantasma-restaurantes.html' },
  reservasRest: { texto: 'Software de reservas: resOS desde 45 €/mes; Zenchef 129 €/mes (tarifa de Francia); CoverManager bajo presupuesto', url: 'https://hackceleration.com/es/labs/mejor/software-reservas-restaurante' },
  crmInmo: { texto: 'CRM inmobiliarios en España: entrada de 29 a 50 €/mes (7 de 8 publican precio)', url: 'https://clientify.com/en/blog/crm/best-real-estate-crm-spain' },
  apimo: { texto: 'Apimo: 89 €/mes CRM AI, 139 €/mes CRM AI+', url: 'https://www.hackceleration.com/es/labs/mejor/programa-gestion-inmobiliarias' },
  mobilia: { texto: 'Mobilia: 160,60 €/mes para siete usuarios', url: 'https://hackceleration.com/es/labs/mejor/crm-inmobiliario' },
  gestoriaSL: { texto: 'Constituir una S.L.: honorarios de gestoría de 150 a 300 €; gestorías online desde 200 €', url: 'https://www.billeo.es/blog/cuanto-cuesta-crear-una-empresa-en-espana' },
  extranjeria: { texto: 'Despachos de extranjería 2026: arraigo 500–900 €, nacionalidad 400–800 € de honorarios', url: 'https://cohenyaguirre.es/honorarios-abogado-extranjeria-precios' },
  circle: { texto: 'Circle (plataforma de comunidad, sin IA ni WhatsApp): 89 $/mes Professional, 199 $/mes Business', url: 'https://www.lilachbullock.com/circle-pricing/' },
  construccion: { texto: 'Software de obra: Contractor Foreman desde 49 $/mes; la mayoría de ERP de construcción en España no publica precio', url: 'https://www.getapp.es/software/109491/contractor-foreman' },
  agentesWhatsApp: { texto: 'Agentes de WhatsApp para pymes: Respond.io 79–249 €/mes; agente a medida 5.000–12.000 € de implantación + 50–300 €/mes', url: 'https://www.javadex.es/blog/agentes-ia-atencion-cliente-pymes-espana-precios-2026' },
  owner: { texto: 'Tarifa de A.R.E.S.: 100 € por hora de implantación o soporte (decisión del owner)', url: '' },
} as const;

/** Parámetros comunes. Los marcados «supuesto» no tienen fuente pública: son decisiones prudentes de A.R.E.S. */
export const P = {
  eurPorUsd: 0.9, // supuesto prudente: redondea al alza el coste en euros de la IA
  usdPorMTok: { haiku: [0.1, 0.5], sonnet: [2, 10], opus: [4, 20], fable: [8, 40] } as Record<Modelo, [number, number]>,
  whatsapp: { utilidad: 0.0166, marketing: 0.0509 },
  vozEurMinuto: 0.3,
  stripe: { porcentaje: 0.015 + 0.007, fijo: 0.25 },
  higgsfield: { creditosVideo8s: 56, eurPorCredito: 29.41 / 500, repeticion: 1.5 }, // repetición: supuesto (1 de cada 2 vídeos se rehace)
  infraBase: 5, // supuesto: un VPS de ~15 €/mes compartido por 5 clientes + Vercel y dominio
  tarifaHora: 100,
  multiplicadorPropio: 3, // margen bruto ≥ 66 % sobre el coste variable propio
  toleranciaSuelo: 0.02,
  captura: 0.2, // A.R.E.S. cobra como mucho el 20 % del valor: el cliente recupera ≥ 5 € por euro
  horasAnualesHosteleria: 1720, // supuesto: horas efectivas por trabajador y año
  costeHora: { general: 26.18, hosteleria: Math.round((23690.02 / 1720) * 100) / 100 },
  escalera: [47, 97, 147, 197, 247, 297, 347, 397, 497, 597, 697, 797, 897, 997, 1197, 1497, 1997],
};

export type Modelo = 'haiku' | 'sonnet' | 'opus' | 'fable';
type Uso = { modelo: Modelo; veces: number; entrada: number; salida: number; para: string };
type Tarea = { tarea: string; veces: number; minutos: number };

export type Tarifa = { clave: string; concepto: string; euros: number; nota?: string; año?: boolean; desde?: boolean; empresas?: boolean; mercado?: [number, number] };

export type Producto = {
  codigo: string;
  nombre: string;
  modo: 'mensual' | 'unico' | 'tramite';
  cliente: string;
  usos: Uso[];
  whatsapp?: { utilidad?: number; marketing?: number };
  vozMinutos?: number;
  videos?: number;
  infra?: number;
  soporteHoras: number;
  altaHoras?: number;
  ahorro: Tarea[];
  costeHora: 'general' | 'hosteleria';
  protegido?: { euros: number; como: string; fuente?: IdFuente };
  mercado: IdFuente[];
  fuentes: IdFuente[];
  /** Solo para modo 'tramite' (BUROFAST): precios fijados en su propia app, con IVA. */
  /** Tarifas por trámite (BUROFAST): `clave` para el portal ({{TARIFA:codigo:clave}}), `nota` corta, `año` si es anual,
   *  `desde` si es un mínimo, `empresas` si es la oferta para empresas (no entra en el «desde» del particular). */
  tarifas?: Tarifa[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const conv = (n: number, entrada: number, salida: number, para: string, modelo: Modelo = 'sonnet'): Uso => ({ modelo, veces: n, entrada, salida, para });

export const PRODUCTOS: Producto[] = [
  {
    codigo: 'flydish', nombre: 'FLYDISH Maître', modo: 'mensual',
    cliente: 'Restaurante de Palma con unas 500 reservas al mes',
    usos: [conv(600, 12000, 1000, 'conversaciones de reserva y dudas (4 turnos)'), conv(600, 4000, 200, 'enrutado de cada conversación', 'haiku')],
    whatsapp: { utilidad: 500 }, infra: 5, soporteHoras: 0.5, altaHoras: 2,
    ahorro: [{ tarea: 'Atender reservas, cambios y preguntas por WhatsApp y teléfono', veces: 600, minutos: 3 }],
    costeHora: 'hosteleria',
    protegido: { euros: r2(500 * 0.033 * 78.3 * 0.25), como: 'Recordatorio y reconfirmación de cada reserva: suponemos que evita 1 de cada 4 ausencias', fuente: 'noShows' },
    mercado: ['reservasRest', 'agentesWhatsApp'], fuentes: ['ineHosteleria', 'claude', 'whatsapp', 'noShows', 'stripe', 'owner'],
  },
  {
    codigo: 'hefesto', nombre: 'HEFESTO Immobilien', modo: 'mensual',
    cliente: 'Inmobiliaria de Palma con 2–3 agentes y unos 120 contactos al mes',
    usos: [conv(300, 18000, 1800, 'conversaciones con compradores y propietarios (6 turnos)'), conv(300, 6000, 300, 'enrutado', 'haiku'), conv(4, 20000, 4000, 'borradores de contrato', 'opus')],
    whatsapp: { utilidad: 200 }, infra: 6, soporteHoras: 1, altaHoras: 4,
    ahorro: [
      { tarea: 'Responder y cualificar cada contacto', veces: 120, minutos: 8 },
      { tarea: 'Agendar y confirmar visitas', veces: 40, minutos: 10 },
      { tarea: 'Redactar borradores de contrato', veces: 4, minutos: 90 },
    ],
    costeHora: 'general',
    mercado: ['crmInmo', 'apimo', 'mobilia'], fuentes: ['ineHora', 'claude', 'whatsapp', 'stripe', 'owner'],
  },
  {
    codigo: 'buroinstant', nombre: 'BUROINSTANT', modo: 'unico',
    cliente: 'Emprendedor que crea su S.L. o se da de alta como autónomo',
    usos: [conv(40, 12000, 1000, 'conversaciones del itinerario'), conv(40, 4000, 200, 'enrutado', 'haiku'), conv(3, 15000, 3000, 'documentos y calendario fiscal', 'opus')],
    infra: 2, soporteHoras: 0.5,
    ahorro: [
      { tarea: 'Averiguar forma jurídica, IAE/CNAE, trámites y obligaciones', veces: 1, minutos: 600 },
      { tarea: 'Preparar documentos y calendario fiscal del primer año', veces: 1, minutos: 240 },
    ],
    costeHora: 'general',
    mercado: ['gestoriaSL'], fuentes: ['ineHora', 'claude', 'gestoriaSL', 'stripe', 'owner'],
  },
  {
    codigo: 'burofast', nombre: 'BUROFAST', modo: 'tramite',
    cliente: 'Persona que tramita su residencia, su trabajo o su nacionalidad',
    usos: [], soporteHoras: 0, ahorro: [], costeHora: 'general',
    // Tarifas de lanzamiento de la propia app BUROFAST (IVA incluido; tasas, traducciones y legalizaciones aparte).
    tarifas: [
      { clave: 'cita', concepto: 'Gestión de cita previa', nota: 'Puedo esperar', euros: 39 },
      { clave: 'cita-urgente', concepto: 'Gestión de cita previa', nota: 'Urgente, garantía de 30 días', euros: 99 },
      { clave: 'llegada', concepto: 'Llegada a España', euros: 149 },
      { clave: 'renovacion', concepto: 'Renovación de residencia', euros: 190 },
      { clave: 'via-ordinaria', concepto: 'Paso a vía ordinaria o estudiante', euros: 290 },
      { clave: 'nacionalidad', concepto: 'Nacionalidad española', euros: 350, mercado: [400, 800] },
      { clave: 'primera', concepto: 'Primera residencia o reagrupación familiar', euros: 450, mercado: [500, 900] },
      { clave: 'autonomo', concepto: 'Autónomo extranjero', euros: 590 },
      { clave: 'guardian', concepto: 'Guardián de plazos y renovaciones', euros: 49, año: true },
      { clave: 'integral', concepto: 'Servicio integral para empresas', euros: 990, desde: true, empresas: true },
    ],
    mercado: ['extranjeria'], fuentes: ['extranjeria'],
  },
  {
    codigo: 'agora', nombre: 'ÁGORA HISPANA', modo: 'mensual',
    cliente: 'Asociación o comunidad de unos 500 miembros',
    usos: [
      conv(800, 12000, 1000, 'conversaciones con PEPE'), conv(800, 4000, 200, 'enrutado', 'haiku'),
      conv(8, 15000, 3000, 'guiones y prompts del Estudio Viral', 'opus'), conv(4, 50000, 5000, 'radar semanal de tendencias', 'fable'),
    ],
    whatsapp: { marketing: 1000 }, videos: 8, infra: 10, soporteHoras: 3, altaHoras: 6,
    ahorro: [
      { tarea: 'Atender a los miembros por WhatsApp y web', veces: 800, minutos: 4 },
      { tarea: 'Revisar y dar de alta afiliados', veces: 40, minutos: 10 },
      { tarea: 'Preparar y enviar boletines', veces: 4, minutos: 120 },
      { tarea: 'Idear, guionizar y montar vídeos cortos', veces: 8, minutos: 240 },
    ],
    costeHora: 'general',
    mercado: ['circle', 'agentesWhatsApp'], fuentes: ['ineHora', 'claude', 'fable', 'whatsapp', 'higgsfield', 'stripe', 'owner'],
  },
  {
    codigo: 'r4', nombre: 'Plataforma R4', modo: 'mensual',
    cliente: 'Constructora o empresa de rehabilitación de unas 10 personas, con unos 300 correos de clientes al mes',
    usos: [
      conv(300, 6000, 600, 'lectura y extracción de cada correo'), conv(300, 2000, 100, 'clasificación', 'haiku'),
      conv(200, 9000, 750, 'conversaciones con ATLAS por WhatsApp'),
    ],
    whatsapp: { utilidad: 300 }, infra: 10, soporteHoras: 2, altaHoras: 10,
    ahorro: [
      { tarea: 'Leer correos de clientes, sacar los datos y pasarlos al responsable', veces: 300, minutos: 6 },
      { tarea: 'Agendar visitas técnicas', veces: 30, minutos: 10 },
      { tarea: 'Preparar y registrar facturas', veces: 40, minutos: 8 },
      { tarea: 'Seguir los presupuestos enviados', veces: 20, minutos: 15 },
    ],
    costeHora: 'general',
    mercado: ['construccion', 'agentesWhatsApp'], fuentes: ['ineHora', 'claude', 'whatsapp', 'stripe', 'owner'],
  },
  {
    codigo: 'essential', nombre: 'Plan Essential', modo: 'mensual',
    cliente: 'Pyme de servicios con hasta 200 conversaciones al mes (40 % por teléfono)',
    usos: [conv(120, 12000, 1000, 'conversaciones por chat y WhatsApp'), conv(200, 4000, 200, 'enrutado', 'haiku')],
    vozMinutos: 80 * 3, whatsapp: { utilidad: 100 }, infra: 5, soporteHoras: 1, altaHoras: 3,
    ahorro: [{ tarea: 'Atender llamadas y mensajes, agendar y precualificar', veces: 200, minutos: 4 }],
    costeHora: 'general',
    mercado: ['agentesWhatsApp'], fuentes: ['ineHora', 'claude', 'voz', 'whatsapp', 'stripe', 'owner'],
  },
  {
    codigo: 'growth', nombre: 'Plan Growth', modo: 'mensual',
    cliente: 'Pyme con hasta 800 conversaciones al mes (30 % por teléfono) y seguimiento comercial',
    usos: [conv(560, 12000, 1000, 'conversaciones por chat y WhatsApp'), conv(800, 4000, 200, 'enrutado y puntuación', 'haiku')],
    vozMinutos: 240 * 3, whatsapp: { utilidad: 800 }, infra: 10, soporteHoras: 2, altaHoras: 5,
    ahorro: [
      { tarea: 'Atender llamadas y mensajes, agendar y precualificar', veces: 800, minutos: 4 },
      { tarea: 'Hacer el seguimiento de cada contacto', veces: 200, minutos: 3 },
    ],
    costeHora: 'general',
    mercado: ['agentesWhatsApp'], fuentes: ['ineHora', 'claude', 'voz', 'whatsapp', 'stripe', 'owner'],
  },
  {
    codigo: 'enterprise', nombre: 'Plan Enterprise', modo: 'mensual',
    cliente: 'Empresa con hasta 2.000 conversaciones al mes (30 % por teléfono), varios agentes y back-office',
    usos: [conv(1400, 12000, 1000, 'conversaciones por chat y WhatsApp'), conv(2000, 4000, 200, 'enrutado', 'haiku'), conv(60, 20000, 4000, 'tareas de back-office', 'opus')],
    vozMinutos: 600 * 3, whatsapp: { utilidad: 2000 }, infra: 20, soporteHoras: 4, altaHoras: 10,
    ahorro: [
      { tarea: 'Atender llamadas y mensajes, agendar y precualificar', veces: 2000, minutos: 4 },
      { tarea: 'Tareas de back-office automatizadas', veces: 60, minutos: 30 },
    ],
    costeHora: 'general',
    mercado: ['agentesWhatsApp'], fuentes: ['ineHora', 'claude', 'voz', 'whatsapp', 'stripe', 'owner'],
  },
];

export type Calculo = {
  codigo: string; nombre: string; modo: Producto['modo']; cliente: string;
  costeIA: number; costeVideo: number; costeInfra: number; costeCanal: number; soporte: number; comisionStripe: number;
  suelo: number; horasAhorradas: number; costeHora: number; valorTiempo: number; valorProtegido: number; valor: number;
  objetivo: number; precio: number; alta: number | null; retorno: number; porDia: number;
  /** % del precio que queda tras pagar IA, vídeo, servidores, mensajes, voz y Stripe (antes del trabajo de soporte). */
  margen: number;
  /** Lo que cuesta de verdad servir al cliente: proveedores al coste + horas de soporte (sin el margen del suelo). */
  coste: number;
  tarifas?: (Tarifa & { ahorroFrente?: number })[];
};

export function costeIA(usos: Uso[]): number {
  const usd = usos.reduce((s, u) => s + u.veces * (u.entrada * P.usdPorMTok[u.modelo][0] + u.salida * P.usdPorMTok[u.modelo][1]) / 1e6, 0);
  return r2(usd * P.eurPorUsd);
}

/** Escalón más cercano al objetivo que no quede por debajo del suelo (con un 2 % de tolerancia: el suelo es una estimación). */
export function escalon(objetivo: number, suelo: number): number {
  const validos = P.escalera.filter((e) => e >= suelo * (1 - P.toleranciaSuelo));
  if (!validos.length) return Math.ceil(suelo / 100) * 100 - 3;
  return validos.reduce((mejor, e) => (Math.abs(e - objetivo) < Math.abs(mejor - objetivo) ? e : mejor), validos[0]);
}

export function calcular(p: Producto): Calculo {
  const base = { codigo: p.codigo, nombre: p.nombre, modo: p.modo, cliente: p.cliente };
  if (p.modo === 'tramite') {
    const tarifas = (p.tarifas ?? []).map((t) => ({
      ...t,
      ...(t.mercado ? { ahorroFrente: Math.round((1 - t.euros / ((t.mercado[0] + t.mercado[1]) / 2)) * 100) } : {}),
    }));
    const desde = Math.min(...tarifas.filter((t) => !t.empresas && !t.año).map((t) => t.euros));
    return { ...base, costeIA: 0, costeVideo: 0, costeInfra: 0, costeCanal: 0, soporte: 0, comisionStripe: 0, suelo: 0, horasAhorradas: 0,
      costeHora: 0, valorTiempo: 0, valorProtegido: 0, valor: 0, objetivo: desde, precio: desde, alta: null, retorno: 0, porDia: 0, margen: 0, coste: 0, tarifas };
  }
  const ia = costeIA(p.usos);
  const video = r2((p.videos ?? 0) * P.higgsfield.creditosVideo8s * P.higgsfield.eurPorCredito * P.higgsfield.repeticion);
  const infra = p.infra ?? P.infraBase;
  const canal = r2((p.whatsapp?.utilidad ?? 0) * P.whatsapp.utilidad + (p.whatsapp?.marketing ?? 0) * P.whatsapp.marketing + (p.vozMinutos ?? 0) * P.vozEurMinuto);
  const soporte = p.soporteHoras * P.tarifaHora;
  const antesDeStripe = (ia + video + infra) * P.multiplicadorPropio + canal + soporte;
  const suelo = r2((antesDeStripe + P.stripe.fijo) / (1 - P.stripe.porcentaje));
  const horas = r2(p.ahorro.reduce((s, t) => s + (t.veces * t.minutos) / 60, 0));
  const costeHora = P.costeHora[p.costeHora];
  const valorTiempo = r2(horas * costeHora);
  const valorProtegido = p.protegido?.euros ?? 0;
  const valor = r2(valorTiempo + valorProtegido);
  const objetivo = r2(Math.max(suelo, valor * P.captura));
  const precio = escalon(objetivo, suelo);
  const comision = r2(precio * P.stripe.porcentaje + P.stripe.fijo);
  const proveedores = ia + video + infra + canal + comision; // lo que se paga a terceros; el soporte es trabajo propio
  return {
    ...base, costeIA: ia, costeVideo: video, costeInfra: infra, costeCanal: canal, soporte, comisionStripe: comision, suelo,
    horasAhorradas: horas, costeHora, valorTiempo, valorProtegido, valor, objetivo, precio,
    alta: p.altaHoras ? p.altaHoras * P.tarifaHora - 10 : null,
    retorno: Math.round((valor / precio) * 10) / 10,
    porDia: p.modo === 'mensual' ? r2(precio / 30) : 0,
    margen: Math.round(((precio - proveedores) / precio) * 100),
    coste: r2(proveedores + soporte),
  };
}

/** Lo que se publica sobre la regla (fichas, catálogo y ARES). Debe ser cierto con las cifras de CALCULOS: lo comprueban las evals. */
export const REGLA_PRECIO = 'Cada precio cubre lo que cuesta servirte (proveedores y horas de soporte), queda por debajo de lo que te devuelve y se lleva al escalón de tarifa más cercano.';

export const CALCULOS: Record<string, Calculo> = Object.fromEntries(PRODUCTOS.map((p) => [p.codigo, calcular(p)]));
export const precioDe = (codigo: string) => CALCULOS[codigo]?.precio ?? null;
export const altaDe = (codigo: string) => CALCULOS[codigo]?.alta ?? null;
export const productoDe = (codigo: string) => PRODUCTOS.find((p) => p.codigo === codigo);
export const tarifaDe = (codigo: string, clave: string) => CALCULOS[codigo]?.tarifas?.find((t) => t.clave === clave)?.euros ?? null;

/** Una tarifa en texto: «Nacionalidad española 350 €», «Guardián de plazos y renovaciones 49 €/año», «… desde 990 €». */
export const textoTarifa = (t: Tarifa) => `${t.concepto}${t.nota ? ` (${t.nota})` : ''} ${t.desde ? 'desde ' : ''}${t.euros.toLocaleString('es-ES')} €${t.año ? '/año' : ''}`;
/** Todas las tarifas de un producto por trámite, para el catálogo de los agentes y ARES. */
export const textoTarifas = (codigo: string) => (CALCULOS[codigo]?.tarifas ?? []).map(textoTarifa).join('; ');
