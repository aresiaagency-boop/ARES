---
name: importar-n8n
description: Regenera, valida e importa los 7 flujos de A.R.E.S. en n8n y comprueba que cada webhook responde.
---

# Importar los flujos en n8n

1. `npm run n8n:generar && npm run n8n:validar` (debe salir «Flujos válidos»).
2. En n8n (`https://ares-n8n.7dklrk.easypanel.host`, sesión iniciada por el owner), importa 00 → 06 desde `/n8n`. Si ya existen, reemplaza su contenido en vez de duplicarlos.
3. Asigna las 8 credenciales de `n8n/README.md` y rellena los `REEMPLAZAR` del nodo «Ajustes» de cada flujo.
4. Activa los flujos y prueba cada webhook con la cabecera `x-ares-key`:
   - `ares-orquestador` · `{"accion":"orden","orden":"Resume las conversaciones de hoy"}`
   - `ares-crm` · `{"accion":"orden","orden":"¿Qué contactos calientes hay?"}`
   - `ares-presupuestos` · `{"accion":"brief","brief":"Restaurante en Palma con 2 locales que pierde reservas por WhatsApp","canal":"consola"}`
   - `ares-estudio-viral` · `{"accion":"orden","orden":"¿Qué oportunidad produciríamos primero?"}`
   - `ares-hacienda` · `{"accion":"orden","orden":"¿Qué vence en los próximos 30 días?"}`
5. Si un nodo de modelo no reconoce el ID, elígelo en la lista y vuelve a exportar: actualiza `n8n/fuente/comun.mjs` para que el siguiente `n8n:generar` lo traiga bien.
6. Nunca actives envíos a clientes reales sin probar antes con el WhatsApp del owner.
