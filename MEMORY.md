# MEMORY.md — estado de A.R.E.S. plataforma

## Hechos verificados (1-dic-2026)
- El repo `aresiaagency-boop/ares` estaba vacío: esta es la primera versión.
- `npm run check` pasa: typecheck, 6 flujos n8n válidos, 248 comprobaciones de eval, build de Next.js 16.4.6.
- Huella Veri*Factu: `src/lib/facturas.ts` reproduce exactamente el ejemplo oficial de la AEAT (`3C464DAF…12F60`).
- La consola funciona en modo demo (PGlite) y se capturó en escritorio y tablet; el portal y su chat, también en móvil.
- Higgsfield: el modelo de la API es `bytedance/seedance-2.5/text-to-video` (480p/720p, 4–30 s). El SDK `@higgsfield/client/v2` solo deja de sondear con `completed`, `failed` o `nsfw`: una cancelación acaba en `TimeoutError` (lo tratamos como no éxito).
- Higgsfield Ads Studio ya investigó aresiaagency.com: marca `546acf7c-7a8c-43b2-9f28-51e8035135bf`, 6 productos, ninguno con imagen ≥200 px.
- Veri*Factu: legal vigente RDL 15/2025 (1-ene-2027 sociedades / 1-jul-2027 resto); Hacienda anunció el 5-oct-2026 el aplazamiento a oct-2028, pendiente de BOE. El portal ya lo dice.
- E2E sobre la build de producción (modo demo): presupuesto aprobado → aceptado por el cliente con NIF → proforma → emitida `A-2026-0001` con huella encadenada; repetir cualquier acción de la puerta humana devuelve 409; sin sesión, 401; CORS cerrado a orígenes ajenos.
- Productos en el portal y en el catálogo (004): BUROFAST (tarifas de su catálogo piloto, IVA incluido, se contrata en su app con revisión legal; nunca en un presupuesto de A.R.E.S.), ÁGORA HISPANA y plataforma R4.
- Precios calculados (2-dic-2026, `src/lib/precios.ts`): FLYDISH 147 €/mes + 190 €, HEFESTO 197 + 390, ÁGORA 597 + 590, R4 297 + 990, BUROINSTANT 97 € por empresa tras la beta, Essential 247 + 290, Growth 597 + 490, Enterprise 1197 + 990 (hasta 2.000 conversaciones). Regla: suelo de coste y como mucho el 20 % del valor para el cliente. Pendiente de confirmación del owner.
- Datos del cálculo: INE ETCL 2T 2026 26,18 €/h; hostelería 23.690 €/año (EACL 2025); Claude Haiku 5.5 0,10/0,50 $, Sonnet 5.5 2/10 $, Opus 5.5 4/20 $ por MTok; WhatsApp España utilidad 0,0166 €, marketing 0,0509 €; Stripe 1,5 % + 0,25 € (+0,7 % Billing); Seedance 2.5 8 s 720p = 56 créditos; 500 créditos = 29,41 €; voz ≈ 0,30 €/min.
- Stripe: SDK `stripe` 23.2.0 (API 2026-11-18.endive): en las facturas la suscripción está en `invoice.parent.subscription_details`. La cuenta acct_1U6yjPHpT9pLYTca es compartida (FLYDISH, BUROFAST): todo lo de A.R.E.S. lleva `metadata.app = ares`.
- E2E de cobros con Stripe simulado (`scripts/stripe-simulado.py` + `STRIPE_HOST_PRUEBAS`): 28/28.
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
- El 1-dic se agotó el límite de uso a mitad de la revisión del Verifier: lanzar el Verifier con margen y no dejar el push esperando a una revisión interrumpida.
- api.stripe.com no es accesible desde el contenedor ni desde la VM: se prueba con el simulador; la prueba real la hace el owner con claves sk_test_.
- La extensión de Chrome no estaba conectada (2-dic): no se pudo revisar el panel de Stripe ni la cuenta de liquidación.
- `toLocaleString('es-ES')` no separa miles en números de 4 cifras (1197 €): es la norma de la RAE; las evals lo esperan así.

## Última sesión (1-dic-2026)
Construida la plataforma: portal integrado (chat con ARES y formulario → CRM), consola con Mission Control y 6 agentes, esquema PostgreSQL, 6 flujos n8n, estudio de mercado (6 segmentos, 21 señales, 7 oportunidades, 3 piezas listas), evals y skills.
Segunda tanda: BUROFAST, ÁGORA HISPANA y R4 como productos; cristal líquido sobre plasma vivo; emblema en oro; arreglos de la primera revisión del Verifier (NO APTO → corregido).
Tercera tanda (2-dic): precios calculados y sustentados en cada aplicación; pasarela Stripe → CaixaBank con sección Cobros.

## Próximos pasos
1. Owner: variables en Vercel y credenciales en n8n (`docs/acciones-owner.md`).
2. Owner: `npm run env:local` + `npm run seedance` en `C:\Users\lenovo\ares_ai\ares` y pegar solo la URL resultante (o el error). La clave de Higgsfield va en `.env.local`, Vercel (`HF_CREDENTIALS`) y n8n (credencial `Higgsfield API`), nunca en el chat.
3. Owner: confirmar los precios calculados y quién es el responsable legal que firma las rutas de BUROFAST.
3b. Owner: Stripe → liquidaciones a CaixaBank, `STRIPE_SECRET_KEY`, webhook y `STRIPE_WEBHOOK_SECRET`, `ARES_NIF` en Vercel (`docs/acciones-owner.md` § 6); prueba con sk_test_ y la tarjeta 4242.
4. Iniciar sesión en n8n en el navegador de la app → importar los 6 flujos, revisar el flujo existente `OEMVptRefoUN0cYS` y fusionar lo que tenga de valor en 00_ARES.
5. Producir las 3 piezas del Estudio Viral tras aprobar el gasto.
6. Conectar Instagram y TikTok; subir imágenes de producto a Higgsfield.
7. Convertir en Routines: triaje de CI fallida, revisión de PR y resumen de las 07:00.
