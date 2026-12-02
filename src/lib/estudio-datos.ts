// Estudio de mercado de A.R.E.S. (1-dic-2026) convertido en datos.
// Fuente única: de aquí salen db/migrations/003_estudio_mercado.sql (scripts/generar-semilla-estudio.ts),
// la ficha docs/estudio-mercado.md y las evaluaciones. Si cambias algo, regenera la semilla.
import { demandaDesdeVolumen, momentumDesde, puntuar, type Factores } from './estudio';
import { precioDe } from './precios';

// Los precios que aparecen en segmentos y guiones salen de src/lib/precios.ts (nunca escritos a mano).
const mes = (codigo: string) => `${(precioDe(codigo) ?? 0).toLocaleString('es-ES')} €/mes`;

export type Segmento = {
  codigo: string; nombre: string; descripcion: string; sector: string; region: string; idioma: string;
  dolor: string; deseo: string; objeciones: string; producto_ares: string; canales: string[];
  horario_publicacion: string; hashtags: string[]; ganchos: string[]; cta: string; prioridad: number; evidencia: string;
};

export const SEGMENTOS: Segmento[] = [
  {
    codigo: 'rest-palma', nombre: 'Restaurantes independientes de Mallorca',
    descripcion: 'Restaurantes y bares de Palma y la costa, de 1 a 3 locales, con clientela local y turista (Reino Unido, Alemania, nórdicos). El dueño trabaja en sala.',
    sector: 'restauracion', region: 'Mallorca', idioma: 'es',
    dolor: 'Mesas perdidas por WhatsApp sin contestar fuera de horario; preguntas de alérgenos en varios idiomas; poco personal en temporada; IVA y trimestre sin ordenar.',
    deseo: 'Llenar mesas sin vivir pegado al móvil y llegar al trimestre con las cuentas en orden.',
    objeciones: '«La IA se inventa los alérgenos», «mis clientes quieren trato humano», «otra cuota más».',
    producto_ares: `FLYDISH Maître (${mes('flydish')} + IVA)`, canales: ['instagram', 'tiktok', 'whatsapp'],
    horario_publicacion: 'Hipótesis a validar con métricas propias: 16:00–17:30 (pausa entre servicios) y 23:30–00:30 (tras el cierre).',
    hashtags: ['#restaurantesmallorca', '#restaurantespalma', '#hosteleria', '#gestionderestaurantes', '#iaparanegocios', '#reservas'],
    ganchos: ['Son las 23:12 y tu WhatsApp acaba de reservar una mesa para 4', 'Te preguntan por alérgenos en inglés. Contesta la ficha de tu cocina', 'Cada WhatsApp sin contestar es una mesa que se va al de al lado'],
    cta: 'Escribe MESA por WhatsApp y te enseño FLYDISH con la carta de tu restaurante.', prioridad: 90,
    evidencia: 'vidIQ (ES, 1-dic-2026): «ia para restaurantes» ≈15.100 búsquedas/mes con +99,2 %; «pedidos por whatsapp» ≈25.200/mes. Outlier IG @abrigaca (dueño de restaurante, cámara fija) 713 K vistas, 4,7× su mediana. Hostelería en Baleares: más de 45.000 empleos directos (Ibestat, vía Restauración Mallorca).',
  },
  {
    codigo: 'inmo-baleares', nombre: 'Agencias inmobiliarias de Baleares con comprador internacional',
    descripcion: 'Agencias de 2 a 20 agentes en Mallorca, Ibiza y Menorca que venden y alquilan a compradores alemanes, británicos y nórdicos.',
    sector: 'inmobiliaria', region: 'Baleares', idioma: 'es',
    dolor: 'Leads de Alemania y Reino Unido que escriben de madrugada y no reciben respuesta; visitas en persona que no acaban en oferta; fichas en tres idiomas.',
    deseo: 'Contestar en 60 segundos en el idioma del comprador y llevar a la visita solo a quien ya quiere el inmueble.',
    objeciones: '«Mi cliente de alto nivel quiere un agente humano», «los portales ya me dan leads».',
    producto_ares: `HEFESTO Immobilien (${mes('hefesto')} + IVA) con visita VR 3D`, canales: ['instagram', 'facebook', 'youtube-shorts', 'linkedin'],
    horario_publicacion: 'Hipótesis: 08:00–09:30 y 20:00–22:00 (hora peninsular; comprador DE/UK fuera de su jornada).',
    hashtags: ['#inmobiliariamallorca', '#mallorcaimmobilien', '#realestatemallorca', '#agenteinmobiliario', '#tourvirtual', '#palmademallorca'],
    ganchos: ['Un comprador de Múnich pregunta por tu piso a las 2:40. ¿Quién le contesta?', 'Esta visita la hizo desde Alemania, con gafas VR, antes de coger el avión', 'Tu competencia contesta en 60 segundos. En alemán.'],
    cta: 'Escribe VISITA y te enseño HEFESTO con uno de tus inmuebles.', prioridad: 85,
    evidencia: 'Registradores (2T-2026): Baleares lidera la compra de vivienda por extranjeros con el 32,3 %. idealista/data (verano 2026): los alemanes son el 43,5 % de las visitas extranjeras en Baleares. Ministerio de Vivienda (2025): 41,79 % de las compras de más de 500.000 € en Baleares, por extranjeros.',
  },
  {
    codigo: 'clinicas', nombre: 'Clínicas privadas (dental, estética, fisioterapia)',
    descripcion: 'Clínicas de 1 a 3 sillones o cabinas con recepción saturada en horas punta.',
    sector: 'clinica', region: 'España', idioma: 'es',
    dolor: 'Llamadas perdidas y menús de «pulse 1»; citas sin confirmar; recepción que no puede coger dos teléfonos a la vez.',
    deseo: 'Que cada llamada y cada WhatsApp acabe en una cita confirmada.',
    objeciones: '«Son datos de salud», «mis pacientes son mayores y quieren hablar con alguien».',
    producto_ares: 'Plan Essential o Growth: recepcionista de voz 24/7 + WhatsApp (sin consejo médico; contrato de encargado del tratamiento)',
    canales: ['tiktok', 'instagram', 'facebook'],
    horario_publicacion: 'Hipótesis: 13:30–15:00 y 20:30–22:00.',
    hashtags: ['#clinicadental', '#clinicaestetica', '#gestionclinica', '#recepcionista', '#agentedevoz', '#iaparanegocios'],
    ganchos: ['«Pulse 1 para citas»… y tu paciente reserva en otra clínica', 'Esta llamada la cogió una IA a las 21:47 y dejó la cita confirmada', 'Tu recepción no puede coger dos teléfonos a la vez. Esto sí.'],
    cta: 'Escribe CITAS y te dejo probar la recepcionista con la agenda de tu clínica.', prioridad: 78,
    evidencia: 'TikTok @n8nlabs «Pulse 1 para citas…» 90,6 K vistas, 118× su mediana (24-nov-2026). vidIQ ES: «agente de voz ia» ≈35.000 búsquedas/mes (España, 30 % del total); «recepcionista ia» ≈20.600/mes.',
  },
  {
    codigo: 'pyme-servicios', nombre: 'Pymes de servicios de 10 a 49 empleados',
    descripcion: 'Empresas de servicios donde el dueño sigue apagando fuegos: presupuestos, seguimiento comercial y cobros.',
    sector: 'servicios', region: 'España', idioma: 'es',
    dolor: 'Presupuestos que tardan días, seguimiento comercial que nadie hace, facturas que se cobran tarde.',
    deseo: 'Un «director de operaciones» que prepare las decisiones y le deje solo aprobar.',
    objeciones: '«Ya probamos ChatGPT y no sirvió», «no tengo tiempo de implantar nada».',
    producto_ares: 'Plan Growth o Enterprise + Director de operaciones IA + Cobros y tesorería', canales: ['instagram', 'tiktok', 'linkedin'],
    horario_publicacion: 'Hipótesis: 07:30–09:00 y 19:00–21:00.',
    hashtags: ['#pymes', '#empresarios', '#automatizacion', '#agentesia', '#productividad', '#iaparanegocios'],
    ganchos: ['POV: mi director de operaciones es una IA y a las 7:00 me deja 3 decisiones', 'Este presupuesto lo preparó una IA en 4 minutos. Yo solo lo aprobé', 'Conectar una IA a WhatsApp ya es fácil. Que no se invente tus precios, no.'],
    cta: 'Escribe TIEMPO y te digo qué tarea tuya automatizaríamos primero.', prioridad: 82,
    evidencia: 'INE (TIC en empresas, 1T-2026): usa IA el 29,1 % de las empresas de 10 a 49 empleados. Outliers ES: IG @neotektdigital «POV: Mi CEO IA me ahorra 2160€» 162 K (352×); TikTok @arrai.es «POV: Mi CEO de IA me cierra un cliente mientras duermo» 117 K (122×). vidIQ: «como automatizar mi negocio con ia» ≈19.500/mes; «ia para negocios» ≈102.000/mes (España 28 %).',
  },
  {
    codigo: 'micro-autonomos', nombre: 'Microempresas y autónomos (menos de 10 empleados)',
    descripcion: 'Negocio local donde una o dos personas lo hacen todo: WhatsApp, reseñas, facturas de proveedores.',
    sector: 'comercio', region: 'España', idioma: 'es',
    dolor: 'Horas de administración cada semana; reseñas sin contestar; facturas de proveedores tecleadas a mano.',
    deseo: 'Recuperar horas cada semana sin aprender otra herramienta.',
    objeciones: '«Es caro», «esto es para empresas grandes».',
    producto_ares: 'Plan Essential + Back-office sin papel + Reputación', canales: ['instagram', 'tiktok', 'facebook'],
    horario_publicacion: 'Hipótesis: 14:00–15:30 y 21:00–22:30.',
    hashtags: ['#autonomos', '#emprendedores', '#negociolocal', '#reseñasgoogle', '#facturas', '#iaparanegocios'],
    ganchos: ['Le hice una foto a la factura del proveedor y mi IA la dejó lista para la gestoría', 'Contestar reseñas de Google en tu tono, sin escribir ni una', 'Si eres autónomo y aún tecleas facturas a mano, mira esto'],
    cta: 'Escribe HORAS y te digo cuántas te devuelve A.R.E.S. a la semana.', prioridad: 70,
    evidencia: 'INE (1T-2026): solo el 21,4 % de las empresas de menos de 10 empleados usa IA, frente al 33,6 % de las de 10 o más. Outliers ES de reseñas en negocio local: IG @escalator.es 679 K; TikTok @nfcash_ 580 K.',
  },
  {
    codigo: 'emprendedores', nombre: 'Personas que van a crear su empresa en España',
    descripcion: 'Fundadores que van a constituir una SL o darse de alta y no saben qué trámites, en qué orden ni con qué papel.',
    sector: 'constitucion', region: 'España', idioma: 'es',
    dolor: 'Trámites sin orden claro; llegar a la notaría sin todos los papeles.',
    deseo: 'Llegar a la primera factura sin perderse en la burocracia.',
    objeciones: '«Ya me lo hace la gestoría», «¿y si la IA se equivoca?» (cada dato lleva su fuente oficial).',
    producto_ares: 'BUROINSTANT (gratis en beta) → Plan Essential cuando empiecen a facturar', canales: ['tiktok', 'instagram', 'youtube-shorts'],
    horario_publicacion: 'Hipótesis: 21:00–23:00.',
    hashtags: ['#emprendedores', '#crearempresa', '#sociedadlimitada', '#montarunnegocio', '#autonomos'],
    ganchos: ['Los trámites para crear tu SL, en orden, con el enlace oficial de cada uno', 'Llegué a la notaría con todo. Esto me preparó la carpeta', 'Nadie te dice qué papel cierra cada trámite. Esta app sí'],
    cta: 'Entra gratis en BUROINSTANT con tu cuenta de Google.', prioridad: 55,
    evidencia: 'vidIQ ES: «montar un negocio en españa» ≈5.400 búsquedas/mes; el resto de búsquedas de constitución, por debajo de 750/mes. Segmento de embudo, no de volumen.',
  },
];

export type Senal = { fuente: 'vidiq' | 'web' | 'higgsfield'; plataforma: string; termino: string; metrica: Record<string, number | string>; url?: string; segmento?: string; multiplicador: number };

export const SENALES: Senal[] = [
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'ia para restaurantes', metrica: { busquedas_mes: 15133, crecimiento_pct: 99.2 }, segmento: 'rest-palma', multiplicador: 1.99 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'pedidos por whatsapp', metrica: { busquedas_mes: 25214 }, segmento: 'rest-palma', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'agente de ia para whatsapp', metrica: { busquedas_mes: 77366, crecimiento_pct: 54.6, cuota_es_pct: 12 }, segmento: 'pyme-servicios', multiplicador: 1.55 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'como automatizar mi negocio con ia', metrica: { busquedas_mes: 19457 }, segmento: 'pyme-servicios', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'ia para negocios', metrica: { busquedas_mes: 101998, cuota_es_pct: 28 }, segmento: 'micro-autonomos', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'agente de voz ia', metrica: { busquedas_mes: 35035, cuota_es_pct: 30 }, segmento: 'clinicas', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'recepcionista ia', metrica: { busquedas_mes: 20563 }, segmento: 'clinicas', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'montar un negocio en españa', metrica: { busquedas_mes: 5354 }, segmento: 'emprendedores', multiplicador: 1 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'automatizar whatsapp con n8n (audiencia constructora, no compradora)', metrica: { busquedas_mes: 12974, crecimiento_pct: 112.2 }, multiplicador: 2.12 },
  { fuente: 'vidiq', plataforma: 'youtube', termino: 'herramientas de ia (genérico en caída)', metrica: { busquedas_mes: 173979, crecimiento_pct: -33.4, cuota_es_pct: 43 }, multiplicador: 0.67 },
  { fuente: 'vidiq', plataforma: 'instagram', termino: 'POV: Mi CEO IA me ahorra 2160€ (@neotektdigital)', metrica: { vistas: 162300, outlier_x: 352.1 }, url: 'https://www.instagram.com/reel/Df2mFCcEV0J', segmento: 'pyme-servicios', multiplicador: 352.1 },
  { fuente: 'vidiq', plataforma: 'tiktok', termino: 'POV: Mi CEO de IA me cierra un cliente mientras duermo (@arrai.es)', metrica: { vistas: 117100, outlier_x: 121.8 }, url: 'https://www.tiktok.com/@arrai.es/video/7710983316840697120', segmento: 'pyme-servicios', multiplicador: 121.8 },
  { fuente: 'vidiq', plataforma: 'tiktok', termino: '«Pulse 1 para citas»… y tu paciente se va a otra clínica (@n8nlabs)', metrica: { vistas: 90600, outlier_x: 118.4 }, url: 'https://www.tiktok.com/@n8nlabs/video/7711488378222677271', segmento: 'clinicas', multiplicador: 118.4 },
  { fuente: 'vidiq', plataforma: 'instagram', termino: 'Dueño de restaurante, cámara fija: «cierro 2 días y así me va» (@abrigaca)', metrica: { vistas: 713100, outlier_x: 4.7 }, url: 'https://www.instagram.com/reel/DdZfzjuNixC', segmento: 'rest-palma', multiplicador: 4.7 },
  { fuente: 'vidiq', plataforma: 'instagram', termino: 'POV en negocio local: más reseñas en Google (@escalator.es)', metrica: { vistas: 679300, outlier_x: 7.4 }, url: 'https://www.instagram.com/reel/Dc5tZr-MM32', segmento: 'micro-autonomos', multiplicador: 7.4 },
  { fuente: 'vidiq', plataforma: 'tiktok', termino: '«Claude + WhatsApp en 5 minutos» / «Claude mató a las agencias de chatbots» (@antoniooalen)', metrica: { vistas: 335300, outlier_x: 501.8 }, url: 'https://www.tiktok.com/@antoniooalen/video/7707070571133062407', segmento: 'pyme-servicios', multiplicador: 501.8 },
  { fuente: 'web', plataforma: 'registradores', termino: 'Baleares: 32,3 % de las compras de vivienda por extranjeros (2T-2026)', metrica: { cuota_pct: 32.3 }, url: 'https://www.ultimahora.es/noticias/local/2026/08/05/2683859/casi-tercio-todas-compras-vivienda-cargo-extranjeros-cerraron-baleares.html', segmento: 'inmo-baleares', multiplicador: 1 },
  { fuente: 'web', plataforma: 'idealista', termino: 'Alemanes: 43,5 % de las visitas extranjeras en Baleares (verano 2026)', metrica: { cuota_pct: 43.5 }, url: 'https://www.idealista.com/news/node/904759', segmento: 'inmo-baleares', multiplicador: 1 },
  { fuente: 'web', plataforma: 'ine', termino: 'Uso de IA en empresas de menos de 10 empleados: 21,4 % (1T-2026)', metrica: { cuota_pct: 21.4 }, url: 'https://thepower.education/blog/ia/ia-en-pymes-espana', segmento: 'micro-autonomos', multiplicador: 1 },
  { fuente: 'higgsfield', plataforma: 'ads-studio', termino: 'Perfil de marca A.R.E.S. (Ads Studio): público = negocios que automatizan la atención, sobre todo hostelería e inmobiliaria; 6 productos leídos de aresiaagency.com, sin imágenes de producto ≥200 px', metrica: { productos: 6, imagenes: 0 }, url: 'https://higgsfield.ai/ads-studio', multiplicador: 1 },
  { fuente: 'web', plataforma: 'cnmc', termino: 'WhatsApp: 95,3 % de los internautas lo usan para mensajería (2T-2026)', metrica: { cuota_pct: 95.3 }, url: 'https://cnmc.es/prensa/panel-hogares-usos-internet-servicios-ott-20261030', multiplicador: 1 },
];

export type Oportunidad = { clave: string; titulo: string; segmento: string; angulo: string; formato: string; factores: Factores; base: string };

const op = (o: Omit<Oportunidad, 'factores'> & { factores: Omit<Factores, 'demanda' | 'momentum'>; busquedas?: number; crecimientoPct?: number; outlierX?: number; demandaManual?: number }): Oportunidad => ({
  clave: o.clave, titulo: o.titulo, segmento: o.segmento, angulo: o.angulo, formato: o.formato, base: o.base,
  factores: {
    ...o.factores,
    demanda: o.demandaManual ?? demandaDesdeVolumen(o.busquedas ?? 0),
    momentum: momentumDesde({ crecimientoPct: o.crecimientoPct, outlierX: o.outlierX }),
  },
});

export const OPORTUNIDADES: Oportunidad[] = [
  op({ clave: 'o-2312', titulo: 'Son las 23:12: el WhatsApp del restaurante reserva solo', segmento: 'rest-palma',
    angulo: 'Resultado visible fuera de horario, desde los ojos del dueño. Mata la objeción «se inventa los alérgenos».',
    formato: 'POV + pantalla del chat · 9:16 · clip Seedance de 8 s + rótulos en edición',
    busquedas: 15133, crecimientoPct: 99.2, factores: { intencion: 0.9, encaje: 1, facilidad: 0.8 },
    base: '«ia para restaurantes» +99,2 % · FLYDISH ya en producción' }),
  op({ clave: 'o-confianza', titulo: 'Conectar una IA a WhatsApp ya es fácil. Que no se invente tus precios, no.', segmento: 'pyme-servicios',
    angulo: 'Contra-narrativa a «Claude mató a las agencias de chatbots»: el valor no es conectar, es que no invente, diga que es una IA y deje aprobar a una persona.',
    formato: 'Pantalla partida (bocadillo incorrecto vs. correcto) · 9:16 · 8 s Seedance + voz',
    busquedas: 77366, crecimientoPct: 54.6, outlierX: 501.8, factores: { intencion: 0.55, encaje: 0.9, facilidad: 0.85 },
    base: '«agente de ia para whatsapp» ≈77 K/mes (+54,6 %) · outlier 501,8×' }),
  op({ clave: 'o-parte-7', titulo: 'POV: mi director de operaciones IA me deja 3 decisiones a las 7:00', segmento: 'pyme-servicios',
    angulo: 'Formato POV «mi CEO de IA», probado en España este mes, aplicado a un servicio real de A.R.E.S.',
    formato: 'POV con café al amanecer · 9:16 · 8 s Seedance + tarjetas en edición',
    busquedas: 19457, outlierX: 352.1, factores: { intencion: 0.8, encaje: 0.85, facilidad: 0.75 },
    base: 'Outliers POV «CEO IA» 352× y 122× · «como automatizar mi negocio con ia» ≈19,5 K/mes' }),
  op({ clave: 'o-pulse-1', titulo: '«Pulse 1 para citas»… y tu paciente se va a otra clínica', segmento: 'clinicas',
    angulo: 'El coste invisible de la llamada perdida; la recepcionista de voz coge todas.',
    formato: 'Animación de llamada + resultado · 9:16 · 8 s Seedance',
    busquedas: 35035, outlierX: 118.4, factores: { intencion: 0.85, encaje: 0.75, facilidad: 0.8 },
    base: '«agente de voz ia» ≈35 K/mes (ES 30 %) · outlier 118×' }),
  op({ clave: 'o-munich', titulo: 'Un comprador de Múnich a las 2:40: HEFESTO contesta en alemán', segmento: 'inmo-baleares',
    angulo: 'Velocidad de respuesta en el idioma del comprador + visita VR antes del avión.',
    formato: 'Villa al amanecer + móvil · 9:16 · 8 s Seedance · versión DE',
    demandaManual: 0.45, crecimientoPct: 15.98, factores: { intencion: 0.85, encaje: 1, facilidad: 0.7 },
    base: 'Sin volumen de búsqueda medido: proxy de demanda = 32,3 % de compras por extranjeros; demanda extranjera +15,98 % (2T-2026)' }),
  op({ clave: 'o-factura-foto', titulo: 'Foto a la factura del proveedor → lista para la gestoría', segmento: 'micro-autonomos',
    angulo: 'Tarea odiada, resultado inmediato; puerta de entrada barata.',
    formato: 'Antes/después en mostrador · 9:16 · 6 s Seedance',
    busquedas: 101998, factores: { intencion: 0.7, encaje: 0.8, facilidad: 0.85 },
    base: '«ia para negocios» ≈102 K/mes · solo el 21,4 % de las micro usa IA' }),
  op({ clave: 'o-tramites-sl', titulo: 'Los trámites de tu SL, en orden y con el enlace oficial', segmento: 'emprendedores',
    angulo: 'Utilidad pura y gratuita (BUROINSTANT beta) como embudo hacia Essential.',
    formato: 'Lista animada · 9:16 · 6 s Seedance',
    busquedas: 5354, factores: { intencion: 0.5, encaje: 1, facilidad: 0.9 },
    base: '«montar un negocio en españa» ≈5,4 K/mes' }),
].map((o) => o);

export const puntuacionDe = (o: Oportunidad) => puntuar(o.factores);

export type PiezaSemilla = {
  oportunidad: string; segmento: string; titulo: string; gancho: string;
  guion: { t: string; plano: string; voz: string; texto: string }[];
  prompt_video: string; parametros: { duration: number; resolution: '720p'; aspect_ratio: '9:16'; generate_audio: boolean };
  descripcion: string; hashtags: string[]; cta: string; plataformas: string[]; local: boolean;
};

export const PIEZAS: PiezaSemilla[] = [
  {
    oportunidad: 'o-2312', segmento: 'rest-palma', titulo: 'Son las 23:12', local: true,
    gancho: 'Son las 23:12 y tu WhatsApp acaba de reservar una mesa para 4',
    guion: [
      { t: '0–3 s', plano: 'Sala cerrando, sillas sobre las mesas; el móvil se ilumina en la barra.', voz: 'Son las 23:12 y tu WhatsApp acaba de reservar una mesa para 4.', texto: '23:12 · Cocina cerrada' },
      { t: '3–8 s', plano: 'Primer plano del chat: preguntan por opciones sin gluten.', voz: 'Ha mirado la ficha de alérgenos de tu cocina. No se ha inventado nada.', texto: 'Sin gluten · 4 personas · 21:30' },
      { t: '8–12 s', plano: 'El dueño apaga las luces y sonríe al ver «Reserva creada».', voz: 'Ha avisado a cocina y te lo deja apuntado.', texto: 'Reserva creada ✓' },
      { t: '12–15 s', plano: 'Cierre con rótulo y llamada a la acción.', voz: 'Escribe MESA y te lo enseño con tu carta.', texto: `FLYDISH · ${mes('flydish')} · Contenido generado con IA` },
    ],
    prompt_video: 'Vertical 9:16 cinematic shot, a small Mediterranean restaurant in Palma de Mallorca at closing time, warm tungsten light, chairs stacked on wooden tables, a smartphone lying on a marble bar counter lights up with incoming chat bubbles, slow push-in to the phone screen showing a friendly messaging conversation, a chef in the background wiping the pass and smiling, shallow depth of field, soft film grain, ambient restaurant sounds and a gentle notification chime. No logos, no readable brand names.',
    parametros: { duration: 8, resolution: '720p', aspect_ratio: '9:16', generate_audio: true },
    descripcion: 'Tu restaurante no deja de reservar cuando cierra la cocina. FLYDISH atiende el WhatsApp a las 23:12 igual que a las 13:00: mira la ficha de alérgenos de tu cocina, reserva la mesa y avisa al equipo. Siempre dice que es una IA. ¿Lo quieres ver con tu carta? Escribe MESA.',
    hashtags: ['#restaurantesmallorca', '#restaurantespalma', '#hosteleria', '#gestionderestaurantes', '#iaparanegocios'],
    cta: 'Escribe MESA por WhatsApp', plataformas: ['instagram', 'tiktok'],
  },
  {
    oportunidad: 'o-confianza', segmento: 'pyme-servicios', titulo: 'Conectarlo es fácil', local: false,
    gancho: 'Conectar una IA a WhatsApp ya es fácil. Que no se invente tus precios, no.',
    guion: [
      { t: '0–3 s', plano: 'Dos bocadillos de chat: uno con un precio inventado se tacha en rojo; el correcto se fija en verde.', voz: 'Conectar una IA a WhatsApp ya es fácil. Que no se invente tus precios, no.', texto: '¿Precio inventado? ✗' },
      { t: '3–8 s', plano: 'Una empresaria lee el móvil y se relaja.', voz: 'Un agente de A.R.E.S. responde con los datos de tu negocio. Si no lo sabe, te lo pasa.', texto: 'Precios, horarios y alérgenos: solo de tus datos' },
      { t: '8–12 s', plano: 'Tarjeta «Aprobar» bajo su pulgar.', voz: 'Dice que es una IA, como exige el Reglamento europeo, y lo que tiene consecuencias lo apruebas tú.', texto: 'Dice que es una IA · Tú apruebas' },
      { t: '12–15 s', plano: 'Cierre con rótulo.', voz: 'Escribe TIEMPO y te digo qué automatizamos primero.', texto: 'A.R.E.S. · Contenido generado con IA' },
    ],
    prompt_video: 'Vertical 9:16, clean modern office at golden hour in Palma, a small business owner in her forties reads a smartphone and relaxes into a confident smile, translucent chat bubbles float beside her, one bubble flickers red and dissolves while a green bubble locks into place, soft green holographic glow, minimal interface shapes, cinematic shallow depth of field, calm ambient synth score. No logos, no readable text.',
    parametros: { duration: 8, resolution: '720p', aspect_ratio: '9:16', generate_audio: true },
    descripcion: 'Conectar Claude o ChatGPT a WhatsApp ya lo hace cualquiera en una tarde. Lo difícil es que no prometa un precio que no tienes, no se invente un alérgeno, avise de que es una IA y te deje aprobar lo importante. Eso es lo que construye A.R.E.S. para tu negocio. Escribe TIEMPO.',
    hashtags: ['#agentesia', '#iaparanegocios', '#automatizacion', '#pymes', '#whatsappbusiness'],
    cta: 'Escribe TIEMPO por WhatsApp', plataformas: ['instagram', 'tiktok', 'linkedin'],
  },
  {
    oportunidad: 'o-parte-7', segmento: 'pyme-servicios', titulo: 'El parte de las 7:00', local: false,
    gancho: 'POV: mi director de operaciones es una IA y a las 7:00 me deja 3 decisiones',
    guion: [
      { t: '0–3 s', plano: 'POV: una mano levanta la taza de café al amanecer; el móvil muestra «Parte de las 7:00».', voz: 'Mi director de operaciones es una IA y a las 7:00 me deja tres decisiones.', texto: 'POV: 7:00 · Parte del día' },
      { t: '3–9 s', plano: 'Tres tarjetas verdes suben desde la pantalla.', voz: 'Ha cruzado ventas, reservas, stock y agenda mientras dormía.', texto: '1 Reponer stock · 2 Llamar a 2 clientes calientes · 3 Mover una cita' },
      { t: '9–13 s', plano: 'El pulgar toca «Aprobar».', voz: 'Yo solo apruebo. Cinco minutos.', texto: 'Aprobado ✓' },
      { t: '13–15 s', plano: 'Cierre con rótulo.', voz: 'Escribe TIEMPO y te digo qué tarea tuya automatizamos primero.', texto: 'A.R.E.S. · Contenido generado con IA' },
    ],
    prompt_video: 'Vertical 9:16 POV shot at dawn, a hand lifts a ceramic coffee mug on a wooden desk by a window overlooking the bay of Palma, a smartphone on the desk glows as three soft green holographic cards rise from its screen, warm sunrise light, steam from the coffee, slow handheld movement, quiet morning ambience. No logos, no readable text.',
    parametros: { duration: 8, resolution: '720p', aspect_ratio: '9:16', generate_audio: true },
    descripcion: 'Cada mañana a las 7:00, el Director de operaciones IA de A.R.E.S. razona sobre tus ventas, reservas, stock y agenda y te propone tres decisiones. Tú apruebas en cinco minutos. Escribe TIEMPO y te digo qué tarea tuya automatizaríamos primero.',
    hashtags: ['#pymes', '#empresarios', '#agentesia', '#productividad', '#iaparanegocios'],
    cta: 'Escribe TIEMPO por WhatsApp', plataformas: ['instagram', 'tiktok', 'linkedin'],
  },
];
