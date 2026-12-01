-- Catálogo y base de conocimiento: salen del portal público de A.R.E.S. (public/portal.html).
-- Si cambia un precio en el portal, cámbialo aquí también: los agentes presupuestan con esta tabla.

INSERT INTO catalogo (codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, unidad, descripcion) VALUES
 ('flydish',     'FLYDISH Maître',        'agente', 101, NULL, NULL, 'mes', 'Agente de restauración: carta, alérgenos de la ficha de cocina, reservas por QR/WhatsApp, sala, cocina, inventario, CRM y facturación con IVA en un panel.'),
 ('hefesto',     'HEFESTO Immobilien',    'agente', 101, NULL, NULL, 'mes', 'Agente inmobiliario para Baleares: responde en 60 s en ES/DE/EN, agenda visitas sin registro, valoración al propietario, tour VR 3D, aprobación humana de contratos.'),
 ('buroinstant', 'BUROINSTANT',           'agente',   0, NULL, NULL, 'mes', 'Itinerario de creación de empresa en España con fuente oficial en cada paso. Gratis durante la beta. No sustituye a notaría ni asesor.'),
 ('essential',   'Plan Essential',        'plan',   297,  290, NULL, 'mes', 'Agente de voz 24/7, agenda y reservas, precualificación, conexión CRM, informe mensual. Hasta 200 conversaciones/mes. Activación 48–72 h.'),
 ('growth',      'Plan Growth',           'plan',   597,  490, NULL, 'mes', 'Todo Essential + omnicanal (voz, chat, WhatsApp), automatizaciones n8n/Make, puntuación de contactos, secuencias, atribución, optimización quincenal. Hasta 800 conversaciones/mes. Activación 7–14 días.'),
 ('enterprise',  'Plan Enterprise',       'plan',   897,  990, NULL, 'mes', 'Todo Growth + varios agentes, web con agente, base de conocimiento, backoffice a medida, SLA <1 h respuesta y <24 h resolución, gestor dedicado. Conversaciones ilimitadas. Activación 21–30 días.'),
 ('hora-ares',   'Hora de implantación',  'hora',  NULL, NULL,  100, 'h',   'Hora de desarrollo, integración o implantación de A.R.E.S. Base de todo servicio a medida.'),
 ('estudio-4k',  'Estudio de contenido 4K', 'servicio', NULL, NULL, NULL, 'pieza', 'Idea por WhatsApp → guion con gancho de 3 s → vídeo 4K generado con IA → aprobación → publicación en IG, TikTok, Shorts, Facebook y LinkedIn → retención medida.'),
 ('voz-24-7',    'Recepcionista de voz 24/7', 'servicio', NULL, NULL, NULL, 'proyecto', 'Coge cada llamada con voz natural, reserva, cualifica y pasa a una persona lo que lo necesita.'),
 ('director-ops','Director de operaciones IA', 'servicio', NULL, NULL, NULL, 'proyecto', 'Parte de las 7:00: razona sobre ventas, reservas, stock y agenda y propone tres decisiones al día.'),
 ('cobros',      'Cobros y tesorería',    'servicio', NULL, NULL, NULL, 'proyecto', 'Recordatorio cortés de facturas vencidas, conciliación de pagos y previsión de caja a 90 días.'),
 ('reputacion',  'Reputación',            'servicio', NULL, NULL, NULL, 'proyecto', 'Responde reseñas de Google en el tono del negocio, detecta quejas repetidas y pide opinión al cliente contento.'),
 ('multilingue', 'Multilingüe con tu voz','servicio', NULL, NULL, NULL, 'proyecto', 'Doblaje DE/EN con la voz del cliente, sincronía de labios y subtítulos. Solo con consentimiento expreso.'),
 ('comercial-60','Comercial que responde en 60 s', 'servicio', NULL, NULL, NULL, 'proyecto', 'Contesta cada contacto de anuncios, cualifica, agenda y hace el seguimiento.'),
 ('backoffice',  'Back-office sin papel', 'servicio', NULL, NULL, NULL, 'proyecto', 'Lee facturas de proveedores (foto/PDF), clasifica el gasto, avisa de subidas y lo deja listo para la gestoría.'),
 ('espacios-3d', 'Espacios en 3D',        'servicio', NULL, NULL, NULL, 'proyecto', 'Recorrido 3D del local, hotel o inmueble para web, WhatsApp o gafas VR (tecnología de HEFESTO).')
ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre, tipo = EXCLUDED.tipo, precio_mensual = EXCLUDED.precio_mensual,
  alta_unica = EXCLUDED.alta_unica, precio_unidad = EXCLUDED.precio_unidad, unidad = EXCLUDED.unidad, descripcion = EXCLUDED.descripcion;

-- Base de conocimiento de ARES (solo hechos publicados en el portal).
INSERT INTO conocimiento (tema, pregunta, respuesta)
SELECT * FROM (VALUES
 ('plazos',     '¿Cuánto tarda en estar funcionando?', 'Essential se activa en 48–72 horas, Growth en 7–14 días y Enterprise en 21–30 días. FLYDISH y HEFESTO ya existen y se adaptan al negocio.'),
 ('equipo',     '¿Necesito un equipo técnico?', 'No. El cliente cuenta cómo funciona su negocio; A.R.E.S. desarrolla, integra, entrena, prueba y despliega.'),
 ('crm',        '¿Y si ya tengo CRM?', 'El agente no compite con el CRM: lo alimenta con cada contacto, cualificado y con su conversación.'),
 ('equipo',     '¿Sustituye a mi equipo?', 'No. Quita lo repetitivo y trabaja cuando el equipo no está. Lo importante lo decide una persona.'),
 ('ia',         '¿Mis clientes sabrán que hablan con una IA?', 'Sí. El agente lo dice al empezar, como exige el artículo 50 del Reglamento europeo de IA.'),
 ('contenido',  '¿Los vídeos se publican sin que yo los vea?', 'No. Cada pieza se aprueba antes de publicarse y, si muestra personas o lugares reales de forma verosímil, lleva la etiqueta de contenido generado con IA.'),
 ('datos',      '¿Qué pasa con los datos de mis clientes?', 'Se tratan solo para prestar el servicio, con contrato de encargado del tratamiento (art. 28 RGPD) que detalla proveedores. No se usan para entrenar modelos.'),
 ('contratar',  '¿Puedo contratar ya?', 'Se puede reservar ya, sin pago. La activación y la factura llegan desde A.R.E.S. S.L.U. en cuanto tenga su NIF.'),
 ('precios',    'Condiciones de pago', 'Pago mensual sin permanencia. Pago anual con 15 % de descuento. Prueba de 7 días con funciones de Growth (hasta 50 conversaciones). Si no convence en los primeros 30 días, se devuelve el 50 %.'),
 ('contacto',   'Contacto', 'WhatsApp +34 661 030 625 · aresiaagency@gmail.com · Palma de Mallorca · atención en español, inglés y alemán.'),
 ('ares-token', '¿Qué es AR€S?', 'La moneda del ecosistema: descuentos de hasta el 15 %, niveles de fidelidad y prioridad. No ha sido emitida y no hay ninguna venta abierta; no promete revalorización ni rentabilidad.')
) AS v(tema, pregunta, respuesta)
WHERE NOT EXISTS (SELECT 1 FROM conocimiento c WHERE c.pregunta = v.pregunta);

INSERT INTO conexiones (canal, estado, detalle) VALUES
 ('n8n','pendiente','Importa los flujos de /n8n y crea las credenciales.'),
 ('whatsapp','pendiente','Evolution API → webhook de 00_ARES_ORQUESTADOR.'),
 ('gmail','pendiente','Credencial OAuth de Gmail en n8n (proyecto aresiasystems).'),
 ('anthropic','pendiente','Credencial Anthropic en n8n.'),
 ('openai','pendiente','Credencial OpenAI en n8n (respaldo).'),
 ('higgsfield','pendiente','Header Auth "Higgsfield API" en n8n y HF_CREDENTIALS en Vercel.'),
 ('vidiq','pendiente','Radar: señales cargadas desde el estudio de mercado.'),
 ('instagram','apagado','Publicación simulada hasta conectar la cuenta.'),
 ('tiktok','apagado','Publicación simulada hasta conectar la cuenta.')
ON CONFLICT (canal) DO NOTHING;
