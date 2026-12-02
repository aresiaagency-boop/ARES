# MEMORY.md — estado de A.R.E.S. plataforma

## Hechos verificados (1-dic-2026)
- El repo `aresiaagency-boop/ares` estaba vacío: esta es la primera versión.
- `npm run check` pasa: typecheck, 6 flujos n8n válidos, 173 comprobaciones de eval, build de Next.js 16.4.6.
- Huella Veri*Factu: `src/lib/facturas.ts` reproduce exactamente el ejemplo oficial de la AEAT (`3C464DAF…12F60`).
- La consola funciona en modo demo (PGlite) y se capturó en escritorio y tablet; el portal y su chat, también en móvil.
- Higgsfield: el modelo de la API es `bytedance/seedance-2.5/text-to-video` (480p/720p, 4–30 s). El SDK `@higgsfield/client/v2` solo deja de sondear con `completed`, `failed` o `nsfw`: una cancelación acaba en `TimeoutError` (lo tratamos como no éxito).
- Higgsfield Ads Studio ya investigó aresiaagency.com: marca `546acf7c-7a8c-43b2-9f28-51e8035135bf`, 6 productos, ninguno con imagen ≥200 px.
- Veri*Factu: legal vigente RDL 15/2025 (1-ene-2027 sociedades / 1-jul-2027 resto); Hacienda anunció el 5-oct-2026 el aplazamiento a oct-2028, pendiente de BOE. El portal ya lo dice.
- E2E sobre la build de producción (modo demo): presupuesto aprobado → aceptado por el cliente con NIF → proforma → emitida `A-2026-0001` con huella encadenada; repetir cualquier acción de la puerta humana devuelve 409; sin sesión, 401; CORS cerrado a orígenes ajenos.
- Productos en el portal y en el catálogo (004): BUROFAST (precios del catálogo piloto, IVA incluido, se contrata en su app con revisión legal; nunca en un presupuesto de A.R.E.S.), ÁGORA HISPANA = plan Growth (597 €/mes + 490 €), plataforma R4 = plan Enterprise (897 €/mes + 990 €). Los precios de ÁGORA y R4 los fijó el Maker sobre los planes publicados: confirmar con el owner.
- Las webs de BUROFAST, ÁGORA (/consola) y R4 no publican precios; ÁGORA y R4 muestran solo su acceso. ECO (R4) no tiene función documentada: no se describe.
- Emblema original en gris: `marca/ares-emblema-1024.png` (copia de `C:\Users\lenovo\ares_ai\PORTAL_ARESIAAGENCY\v2\logo`). El oro sale de un mapa de degradado (`npm run marca`), no de un dibujo nuevo.
- n8n, Vercel, EasyPanel, Google Cloud y Higgsfield no tenían sesión en el navegador de la app; Chrome no estaba conectado. No se ha inspeccionado el flujo existente `OEMVptRefoUN0cYS`.

## Intentos fallidos
- El entorno en la nube y la VM del ordenador del owner **no llegan a api.higgsfield.ai** (lista de dominios permitidos): el ejemplo de Seedance se ejecuta desde PowerShell en Windows.
- Escribir `.env*` desde las herramientas de edición está bloqueado por un plugin: la plantilla es `env.ejemplo` y `.env.local` lo crea `npm run env:local` en la máquina del owner.
- El HTML base llega con saltos de línea CRLF: `construir-portal.mjs` normaliza a LF antes de aplicar cambios.
- Un `next start` anterior seguía en el puerto: el nuevo falló con `EADDRINUSE` y las pruebas corrieron contra la build vieja. Antes de un E2E: `pkill -f next-server` y comprobar el puerto.
- Las acciones hacían `UPDATE … WHERE estado = …` y respondían ok aunque no cambiara nada: ahora usan `RETURNING id` y 409 si no hay fila.
- Comprobar estado con un SELECT y luego hacer el UPDATE deja carreras (doble envío, doble gasto en Higgsfield): la transición condicional con `RETURNING` es la cerradura y va ANTES del efecto.
- La regex de baja con `\bbaja\b` daba de baja a «temporada baja»: la baja tiene que ser una frase de baja.
- El respaldo local del chat contestaba «no volveremos a escribirte» sin marcar la baja: toda respuesta de baja tiene que ir con su SQL.
- La clase `.ar-lead` del formulario chocaba con `.ar-lead` del portal base y partía el párrafo de la portada: prefijo propio (`.ar-form`) para todo lo integrado.
- `pkill -f "next start"` no para el servidor (el proceso se llama `next-server`): `pkill -f next-server`.
- Turbopack no compila en un worktree con `node_modules` enlazado por symlink: usar `cp -al` (enlaces duros).
- PGlite serializa las consultas: el modo demo no reproduce carreras.
- Las herramientas remotas no pueden escribir `.claude/` ni `.github/` en el ordenador del owner: esas carpetas llegan con `git clone`.

## Última sesión (1-dic-2026)
Construida la plataforma: portal integrado (chat con ARES y formulario → CRM), consola con Mission Control y 6 agentes, esquema PostgreSQL, 6 flujos n8n, estudio de mercado (6 segmentos, 21 señales, 7 oportunidades, 3 piezas listas), evals y skills.
Segunda tanda: BUROFAST, ÁGORA HISPANA y R4 como productos; cristal líquido sobre plasma vivo; emblema en oro; arreglos de la primera revisión del Verifier (NO APTO → corregido).

## Próximos pasos
1. Owner: variables en Vercel y credenciales en n8n (`docs/acciones-owner.md`).
2. Owner: `npm run env:local` + `npm run seedance` en `C:\Users\lenovo\ares_ai\ares` y pegar solo la URL resultante (o el error). La clave de Higgsfield va en `.env.local`, Vercel (`HF_CREDENTIALS`) y n8n (credencial `Higgsfield API`), nunca en el chat.
3. Owner: confirmar los precios de ÁGORA y R4 y quién es el responsable legal que firma las rutas de BUROFAST.
4. Iniciar sesión en n8n en el navegador de la app → importar los 6 flujos, revisar el flujo existente `OEMVptRefoUN0cYS` y fusionar lo que tenga de valor en 00_ARES.
5. Producir las 3 piezas del Estudio Viral tras aprobar el gasto.
6. Conectar Instagram y TikTok; subir imágenes de producto a Higgsfield.
7. Convertir en Routines: triaje de CI fallida, revisión de PR y resumen de las 07:00.
