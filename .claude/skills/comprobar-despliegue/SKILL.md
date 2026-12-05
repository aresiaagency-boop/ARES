---
name: comprobar-despliegue
description: Comprueba que un despliegue de A.R.E.S. en Vercel funciona de punta a punta (portal, chat, acceso, base, n8n, agentes).
---

# Comprobar el despliegue

Con la URL de producción (`https://aresiasystem.vercel.app` salvo que se diga otra):

1. `GET /` → 200 y contiene `id="ares-portal"` y `data-api`.
2. `GET /api/salud?publico=1` → `{ ok: true }`.
3. `POST /api/ares/chat` con `{"sesion":"comprobacion-0001","mensaje":"¿Cuánto cuesta FLYDISH?"}` → la respuesta se presenta como IA y da el precio de FLYDISH de `portal/precios.json` (`flydish.precio`). Si dice «Respaldo», n8n no está conectado.
4. `GET /consola` → redirige a `/login` sin sesión.
5. Con sesión del owner: Mission Control muestra «PostgreSQL» en verde (no modo demo) y «n8n en línea».
6. Consola → ARES → orden de prueba → responde n8n (no la cola).
7. Revisa en Vercel los logs de la función de build: «migrar: base al día».
8. Anota el resultado y cualquier fallo en `MEMORY.md`.
