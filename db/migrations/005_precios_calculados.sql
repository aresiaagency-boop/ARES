-- GENERADO por scripts/calcular-precios.ts desde src/lib/precios.ts (npm run precios). No editar a mano.
-- Precios calculados: suelo de coste, valor para el cliente y escalera de precios. Detalle y fuentes: docs/precios.md.
-- Se reaplica en cada despliegue (scripts/migrar.mjs), como la 003: cambiar un supuesto y redesplegar actualiza el catálogo.

UPDATE catalogo c SET precio_mensual = v.mensual::numeric, alta_unica = v.alta::numeric, precio_unidad = coalesce(v.unidad::numeric, c.precio_unidad)
FROM (VALUES
  ('flydish', 147, 190, NULL),
  ('hefesto', 197, 390, NULL),
  ('buroinstant', NULL, NULL, 97),
  ('agora', 597, 590, NULL),
  ('r4', 297, 990, NULL),
  ('essential', 247, 290, NULL),
  ('growth', 597, 490, NULL),
  ('enterprise', 1197, 990, NULL)
) AS v(codigo, mensual, alta, unidad)
WHERE c.codigo = v.codigo;

UPDATE catalogo SET unidad = 'empresa', tipo = 'servicio' WHERE codigo = 'buroinstant';

DELETE FROM conocimiento WHERE tema = 'precio-calculado';
INSERT INTO conocimiento (tema, pregunta, respuesta)
SELECT 'precio-calculado', v.pregunta, v.respuesta FROM (VALUES
  ('¿Por qué FLYDISH Maître cuesta 147 €?', 'FLYDISH Maître cuesta 147 € al mes + IVA y 190 € de alta. Para restaurante de Palma con unas 500 reservas al mes, ahorra unas 30 h al mes (≈ 736 €): 5 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué HEFESTO Immobilien cuesta 197 €?', 'HEFESTO Immobilien cuesta 197 € al mes + IVA y 390 € de alta. Para inmobiliaria de Palma con 2–3 agentes y unos 120 contactos al mes, ahorra unas 28,7 h al mes (≈ 751 €): 3,8 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué BUROINSTANT cuesta 97 €?', 'BUROINSTANT cuesta 97 € + IVA. Para emprendedor que crea su S.L. o se da de alta como autónomo, ahorra unas 14 h (≈ 367 €): 3,8 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué ÁGORA HISPANA cuesta 597 €?', 'ÁGORA HISPANA cuesta 597 € al mes + IVA y 590 € de alta. Para asociación o comunidad de unos 500 miembros, ahorra unas 100 h al mes (≈ 2618 €): 4,4 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué Plataforma R4 cuesta 297 €?', 'Plataforma R4 cuesta 297 € al mes + IVA y 990 € de alta. Para constructora o empresa de rehabilitación de unas 10 personas, con unos 300 correos de clientes al mes, ahorra unas 45,3 h al mes (≈ 1187 €): 4 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué Plan Essential cuesta 247 €?', 'Plan Essential cuesta 247 € al mes + IVA y 290 € de alta. Para pyme de servicios con hasta 200 conversaciones al mes (40 % por teléfono), ahorra unas 13,3 h al mes (≈ 349 €): 1,4 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué Plan Growth cuesta 597 €?', 'Plan Growth cuesta 597 € al mes + IVA y 490 € de alta. Para pyme con hasta 800 conversaciones al mes (30 % por teléfono) y seguimiento comercial, ahorra unas 63,3 h al mes (≈ 1658 €): 2,8 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).'),
  ('¿Por qué Plan Enterprise cuesta 1197 €?', 'Plan Enterprise cuesta 1197 € al mes + IVA y 990 € de alta. Para empresa con hasta 2.000 conversaciones al mes (30 % por teléfono), varios agentes y back-office, ahorra unas 163,3 h al mes (≈ 4276 €): 3,6 € de retorno por cada euro. A.R.E.S. cobra como mucho la quinta parte de lo que devuelve y nunca por debajo de lo que cuesta servir (IA, mensajes, servidores y soporte).')
) AS v(pregunta, respuesta);
