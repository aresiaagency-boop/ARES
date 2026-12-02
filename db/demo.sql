-- Datos de DEMOSTRACIÓN. Solo se cargan en modo demo (sin DATABASE_URL, PGlite en memoria).
-- Nombres y empresas inventados (origen = 'demo'); nunca se presentan como clientes reales.

INSERT INTO contactos (nombre, empresa, email, telefono, idioma, sector, segmento_codigo, origen, etapa, temperatura, puntuacion, interes, notas, consentimiento_comercial, proxima_accion, proxima_fecha, creado) VALUES
 ('Laura (demo)', 'Restaurante Ejemplo Portixol', 'laura@ejemplo-demo.es', '+34600000001', 'es', 'restauracion', 'rest-palma', 'demo', 'diagnostico', 'caliente', 80, 'flydish', 'Pierde reservas por WhatsApp los fines de semana. 2 locales.', true, 'Demo de FLYDISH con su carta', now() + interval '1 day', now() - interval '3 days'),
 ('Jonas (demo)', 'Inmobiliaria Ejemplo Son Vida', 'jonas@ejemplo-demo.de', '+49170000002', 'de', 'inmobiliaria', 'inmo-baleares', 'demo', 'propuesta', 'caliente', 75, 'hefesto', 'Compradores alemanes. Quiere visitas VR.', true, 'Enviar presupuesto HEFESTO', now() + interval '2 days', now() - interval '6 days'),
 ('Marta (demo)', 'Clínica Dental Ejemplo', 'marta@ejemplo-demo.es', '+34600000003', 'es', 'clinica', 'clinicas', 'demo', 'contactado', 'templado', 55, 'essential', 'Recepción saturada de 13:00 a 15:00.', true, 'Llamar para diagnóstico', now() + interval '3 days', now() - interval '2 days'),
 ('Pau (demo)', 'Asesoría Ejemplo', 'pau@ejemplo-demo.es', NULL, 'es', 'servicios', 'pyme-servicios', 'demo', 'nuevo', 'frio', 25, NULL, 'Escribió por el formulario de la web.', false, NULL, NULL, now() - interval '5 hours');

INSERT INTO conversaciones (canal, externo_id, contacto_id, estado, ultima) VALUES
 ('whatsapp', '+34600000001', (SELECT id FROM contactos WHERE email='laura@ejemplo-demo.es'), 'ia', now() - interval '20 minutes'),
 ('web', 'sesion-demo-1', (SELECT id FROM contactos WHERE email='pau@ejemplo-demo.es'), 'ia', now() - interval '5 hours');

INSERT INTO mensajes (conversacion_id, rol, texto, intencion, agente_destino, creado) VALUES
 ((SELECT id FROM conversaciones WHERE externo_id='+34600000001'), 'cliente', '¿Cuánto costaría para mis dos restaurantes? Perdemos reservas los sábados.', 'presupuesto', 'presupuestos', now() - interval '25 minutes'),
 ((SELECT id FROM conversaciones WHERE externo_id='+34600000001'), 'agente', 'Hola, soy ARES, la inteligencia artificial de A.R.E.S. Te preparo un presupuesto cerrado para tus dos locales. ¿Cuántas reservas recibís por WhatsApp un sábado, más o menos?', 'presupuesto', 'presupuestos', now() - interval '24 minutes'),
 ((SELECT id FROM conversaciones WHERE externo_id='sesion-demo-1'), 'cliente', 'Hola, ¿qué hacéis exactamente?', 'consulta', 'ares', now() - interval '5 hours'),
 ((SELECT id FROM conversaciones WHERE externo_id='sesion-demo-1'), 'agente', 'Hola, soy ARES, la inteligencia artificial de A.R.E.S. Creamos agentes que atienden a tus clientes por WhatsApp, voz o web y resuelven: reservan, agendan y preparan documentos. ¿A qué se dedica tu negocio?', 'consulta', 'ares', now() - interval '5 hours');

INSERT INTO presupuestos (numero, contacto_id, titulo, brief, estado, base_unica, base_mensual, iva_pct, total_unico, total_mensual, razonamiento, token_publico, creado_por, creado) VALUES
 ('P-2026-0001', (SELECT id FROM contactos WHERE email='jonas@ejemplo-demo.de'), 'HEFESTO para agencia con compradores alemanes', 'Agencia de 6 agentes, vende a alemanes, quiere visitas VR.', 'pendiente_aprobacion', 800, 197, 21, 968, 238.37,
  'HEFESTO cubre la atención en DE en 60 s y la visita VR. 8 h de implantación (100 €/h) para cargar cartera e integrar su CRM.', 'demo-p-0001', 'agente', now() - interval '1 day');

INSERT INTO presupuesto_lineas (presupuesto_id, codigo, concepto, cantidad, unidad, precio, recurrente, orden) VALUES
 ((SELECT id FROM presupuestos WHERE numero='P-2026-0001'), 'hefesto', 'HEFESTO Immobilien — cuota mensual', 1, 'mes', 197, true, 1),
 ((SELECT id FROM presupuestos WHERE numero='P-2026-0001'), 'hora-ares', 'Implantación: carga de cartera, tour VR y CRM', 8, 'h', 100, false, 2);

INSERT INTO facturas (serie, tipo, estado, contacto_id, receptor, concepto, base, iva_pct, iva, total, token_publico, notas, creada) VALUES
 ('A', 'F1', 'proforma', (SELECT id FROM contactos WHERE email='laura@ejemplo-demo.es'), '{"nombre":"Restaurante Ejemplo Portixol (demo)","nif":"","email":"laura@ejemplo-demo.es"}'::jsonb,
  'FLYDISH Maître — primer mes', 147, 21, 30.87, 177.87, 'demo-f-0001', 'Proforma: A.R.E.S. S.L.U. aún sin NIF configurado.', now() - interval '2 hours');

INSERT INTO factura_lineas (factura_id, concepto, cantidad, precio, orden) VALUES
 ((SELECT id FROM facturas WHERE token_publico='demo-f-0001'), 'FLYDISH Maître — cuota mensual', 1, 147, 1);

INSERT INTO correos (mensaje_id, de, asunto, resumen, categoria, prioridad, contacto_id, borrador_respuesta, estado, recibido) VALUES
 ('demo-gmail-1', 'marta@ejemplo-demo.es', 'Información recepcionista de voz', 'Clínica dental pregunta si la recepcionista funciona con su agenda actual y si cumple RGPD.', 'lead', 'alta', (SELECT id FROM contactos WHERE email='marta@ejemplo-demo.es'),
  'Hola, Marta: gracias por escribir. Sí, la recepcionista se conecta a vuestra agenda y deja cada cita confirmada; los datos se tratan con contrato de encargado del tratamiento y no se usan para entrenar modelos. ¿Te va bien una demo de 20 minutos el jueves? Un saludo, A.R.E.S.', 'borrador_listo', now() - interval '3 hours'),
 ('demo-gmail-2', 'facturas@proveedor-demo.es', 'Factura noviembre', 'Factura de proveedor de hosting de noviembre.', 'proveedor', 'media', NULL, NULL, 'nuevo', now() - interval '9 hours');

INSERT INTO tareas_agente (agente, orden, origen, estado, salida, modelo, ms, creada, terminada) VALUES
 ('ares', 'Mensaje de WhatsApp de +34600000001', 'whatsapp', 'hecha', '{"intencion":"presupuesto","derivado":"presupuestos"}'::jsonb, 'claude-haiku-5-5', 820, now() - interval '24 minutes', now() - interval '24 minutes'),
 ('presupuestos', 'Presupuesto para agencia con compradores alemanes', 'agente', 'espera_aprobacion', '{"numero":"P-2026-0001"}'::jsonb, 'claude-opus-5-5', 9400, now() - interval '1 day', now() - interval '1 day'),
 ('hermes', 'Revisión de bandeja (cada 5 min)', 'cron', 'hecha', '{"nuevos":2,"borradores":1}'::jsonb, 'claude-haiku-5-5', 2100, now() - interval '3 hours', now() - interval '3 hours'),
 ('estudio-viral', 'Radar semanal y ranking de oportunidades', 'cron', 'hecha', '{"senales":20,"oportunidades":7}'::jsonb, 'claude-fable-5-2', 31000, now() - interval '30 minutes', now() - interval '29 minutes');

INSERT INTO auditoria (actor, agente, accion, objeto, detalle, creada) VALUES
 ('agente:ares', 'ares', 'derivar', 'conversacion:+34600000001', '{"a":"presupuestos"}'::jsonb, now() - interval '24 minutes'),
 ('agente:presupuestos', 'presupuestos', 'proponer', 'presupuesto:P-2026-0001', '{}'::jsonb, now() - interval '1 day'),
 ('agente:hermes', 'hermes', 'redactar', 'correo:demo-gmail-1', '{}'::jsonb, now() - interval '3 hours'),
 ('agente:estudio-viral', 'estudio-viral', 'puntuar', 'oportunidades', '{"n":7}'::jsonb, now() - interval '29 minutes');

UPDATE conexiones SET estado = 'conectado', detalle = 'Señales del estudio de mercado del 1-dic-2026 cargadas.' WHERE canal = 'vidiq';
