-- Productos del ecosistema añadidos al portal el 1-dic-2026: BUROFAST, ÁGORA HISPANA y la plataforma R4.
-- Los agentes responden y presupuestan con esta tabla.
-- Los precios de ÁGORA y R4 y las tarifas de BUROFAST los pone la 005 (desde src/lib/precios.ts). BUROFAST no se presupuesta desde A.R.E.S.: se contrata en su app,
-- donde un responsable legal confirma la ruta antes de cobrar (sin precio en catálogo para que ningún agente lo sume).

INSERT INTO catalogo (codigo, nombre, tipo, precio_mensual, alta_unica, precio_unidad, unidad, descripcion) VALUES
 ('burofast', 'BUROFAST · extranjería', 'servicio', NULL, NULL, NULL, 'trámite', 'Oficina de extranjería con IA, de Palma a toda España y en 6 idiomas: HESTIA orquesta a ARIADNA (ruta), CRONOS (citas), MNEMÓSINE (documentos), ARGOS (plazos) y TEMIS (garantías). Tarifas por trámite (IVA incluido, tasas oficiales aparte): las pone la migración 005. Se contrata en https://burofast.vercel.app/es: un responsable legal confirma la ruta antes de cobrar; 50 % al encargar y 50 % al presentar. La cita oficial es gratis y nunca se usan bots de cita.'),
 ('agora', 'ÁGORA · plataforma de comunidad', 'agente', NULL, NULL, NULL, 'mes', 'Plataforma viva para comunidades, asociaciones y federaciones (caso: ÁGORA HISPANA, comunidad hispanoamericana de Baleares). PEPE atiende por WhatsApp y web; espacio de cada afiliado con su progreso; la dirección aprueba cada alta; correo HERMES solo a quien consintió; Estudio Viral (investigación, guion, vídeo con IA, publicación tras aprobación); Mission Control y sección de cumplimiento. Con la marca del cliente. Activación 7–14 días.'),
 ('r4', 'Plataforma R4 · construcción', 'agente', NULL, NULL, NULL, 'mes', 'Plataforma para constructoras, empresas de rehabilitación y oficinas técnicas (caso: R4 Rehabilitación de Estructuras, Mallorca). ATLAS lee el Gmail de la empresa, extrae cliente, obra, urgencia y adjuntos y lo entrega al WhatsApp asignado; CRM ordenado, visitas técnicas y facturas Veri*Factu en el mismo panel táctil; agentes ATLAS y ECO. Acceso con Google. Activación 21–30 días.')
ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre, tipo = EXCLUDED.tipo, precio_mensual = EXCLUDED.precio_mensual,
  alta_unica = EXCLUDED.alta_unica, precio_unidad = EXCLUDED.precio_unidad, unidad = EXCLUDED.unidad, descripcion = EXCLUDED.descripcion;

INSERT INTO conocimiento (tema, pregunta, respuesta)
SELECT * FROM (VALUES
 ('burofast', '¿Qué es BUROFAST?', 'La oficina de extranjería de A.R.E.S., de Palma a toda España: del primer NIE a la nacionalidad, en español, inglés, francés, portugués, árabe y ucraniano. HESTIA dice la ruta, los papeles y el precio en 3 minutos y sin registro en https://burofast.vercel.app/es. Un responsable legal confirma la ruta antes de cobrar. No es la Administración: no garantiza resultado ni plazos.'),
 ('burofast', '¿Cuánto cuesta un trámite con BUROFAST?', 'Las tarifas por trámite las pone la migración 005.'),
 ('burofast', '¿Y el asilo o la protección internacional?', 'Lo atiende siempre una persona del equipo y la orientación es gratuita. Si hay peligro, 112.'),
 ('agora', '¿Qué es ÁGORA HISPANA?', 'La plataforma viva de la comunidad hispanoamericana de Baleares y el modelo que A.R.E.S. monta para asociaciones y comunidades: PEPE por WhatsApp, espacio de afiliado con aprobación de la dirección, correo propio, Estudio Viral y Mission Control. Con tu marca y tu dominio. Demo: https://agorahispanapp.vercel.app'),
 ('r4', '¿Qué es la plataforma R4?', 'La plataforma para construcción y rehabilitación: ATLAS convierte cada correo de cliente en una ficha de obra que llega al WhatsApp del responsable, con CRM, visitas técnicas y facturas Veri*Factu. Demo con datos de ejemplo: https://r4-eight-rosy.vercel.app')
) AS v(tema, pregunta, respuesta)
WHERE NOT EXISTS (SELECT 1 FROM conocimiento c WHERE c.pregunta = v.pregunta);
