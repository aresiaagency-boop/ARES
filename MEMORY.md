# MEMORY.md — estado de A.R.E.S. plataforma

## Hechos verificados (1-dic-2026)
- El repo `aresiaagency-boop/ares` estaba vacío: esta es la primera versión.
- `npm run check` pasa: generados al día, typecheck, 6 flujos n8n válidos, 294 comprobaciones de eval, 31 de cobros de punta a punta (33 con PostgreSQL), build de Next.js 16.4.6.
- Huella Veri*Factu: `src/lib/facturas.ts` reproduce exactamente el ejemplo oficial de la AEAT (`3C464DAF…12F60`).
- La consola funciona en modo demo (PGlite) y se capturó en escritorio y tablet; el portal y su chat, también en móvil.
- Higgsfield: el modelo de la API es `bytedance/seedance-2.5/text-to-video` (480p/720p, 4–30 s). El SDK `@higgsfield/client/v2` solo deja de sondear con `completed`, `failed` o `nsfw`: una cancelación acaba en `TimeoutError` (lo tratamos como no éxito).
- Higgsfield Ads Studio ya investigó aresiaagency.com: marca `546acf7c-7a8c-43b2-9f28-51e8035135bf`, 6 productos, ninguno con imagen ≥200 px.
- Veri*Factu: legal vigente RDL 15/2025 (1-ene-2027 sociedades / 1-jul-2027 resto); Hacienda anunció el 5-oct-2026 el aplazamiento a oct-2028, pendiente de BOE. El portal ya lo dice.
- E2E sobre la build de producción (modo demo): presupuesto aprobado → aceptado por el cliente con NIF → proforma → emitida `A-2026-0001` con huella encadenada; repetir cualquier acción de la puerta humana devuelve 409; sin sesión, 401; CORS cerrado a orígenes ajenos.
- Productos en el portal y en el catálogo (004): BUROFAST (tarifas de su catálogo piloto, IVA incluido, se contrata en su app con revisión legal; nunca en un presupuesto de A.R.E.S.), ÁGORA HISPANA y plataforma R4.
- Precios calculados (2-dic-2026, `src/lib/precios.ts`): FLYDISH 147 €/mes + 190 €, HEFESTO 197 + 390, ÁGORA 597 + 590, R4 297 + 990, BUROINSTANT 97 € por empresa tras la beta, Essential 247 + 290, Growth 597 + 490, Enterprise 1197 + 990 (hasta 2.000 conversaciones). Método: objetivo = max(suelo con margen, 20 % del valor) llevado a la escalera. Lo publicado es `REGLA_PRECIO` (cubre el coste real y devuelve más de lo que cuesta), no «como mucho la quinta parte»: R4 y los planes cuestan más del 20 % del valor. Pendiente de confirmación del owner.
- Datos del cálculo: INE ETCL 2T 2026 26,18 €/h; hostelería 23.690 €/año (EACL 2025); Claude Haiku 5.5 0,10/0,50 $, Sonnet 5.5 2/10 $, Opus 5.5 4/20 $ por MTok; WhatsApp España utilidad 0,0166 €, marketing 0,0509 €; Stripe 1,5 % + 0,25 € (+0,7 % Billing); Fable 5.2 8/40 $ por MTok (5.1 era 10/50); Seedance 2.5 8 s 720p = 56 créditos (blog oficial de Higgsfield; plan Plus 49 $ por 1.000); calculamos 500 créditos = 29,41 €; voz ≈ 0,30 €/min.
- Stripe: SDK `stripe` 23.2.0 (API 2026-11-18.endive): en las facturas la suscripción está en `invoice.parent.subscription_details`. La cuenta acct_1U6yjPHpT9pLYTca es compartida (FLYDISH, BUROFAST): todo lo de A.R.E.S. lleva `metadata.app = ares`.
- E2E de cobros con Stripe simulado (`scripts/stripe-simulado.py` + `STRIPE_HOST_PRUEBAS`): 28/28; doble cobro /p + /f cerrado (16/16, misma sesión y un solo cargo). El simulador crea sesiones «open» y `POST /__simular/completar/<id>` las paga.
- BUROFAST: sus tarifas viven en `src/lib/precios.ts` (`{{TARIFA:burofast:clave}}` en el portal, 005 para catálogo y conocimiento). La factura de un presupuesto se paga por el cobro de su presupuesto (un solo camino).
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
- PGlite serializa las consultas, pero una carrera que atraviesa un `await` externo (Stripe) sí se reproduce: las pruebas de concurrencia se lanzan con barrera (2–4 hilos), nunca en secuencia. El E2E secuencial del Maker (16/16) no vio la carrera de checkouts que el Verifier reprodujo 6 de 6.
- Las herramientas remotas no pueden escribir `.claude/` ni `.github/` en el ordenador del owner: esas carpetas llegan con `git clone`.
- El 1-dic se agotó el límite de uso a mitad de la revisión del Verifier: lanzar el Verifier con margen y no dejar el push esperando a una revisión interrumpida.
- api.stripe.com no es accesible desde el contenedor ni desde la VM: se prueba con el simulador; la prueba real la hace el owner con claves sk_test_.
- La extensión de Chrome no estaba conectada (2-dic): no se pudo revisar el panel de Stripe ni la cuenta de liquidación.
- `toLocaleString('es-ES')` no separa miles en números de 4 cifras (1197 €): es la norma de la RAE; las evals lo esperan así.
- Verifier 2-dic: NO APTO por (1) cambiar `n8n/fuente/logica.mjs` sin `npm run n8n:generar` (el CI lo detecta y `npm run check` no lo hacía: ahora sí, con `npm run generados`); (2) JSON-LD con un precio escrito a mano; (3) una regla de precios publicada que el propio cálculo contradecía; (4) /p y /f cobrables a la vez por el mismo trabajo y un botón que anunciaba menos de lo que cobraba Stripe. Lección: todo texto con cifras sale del cálculo y una eval comprueba que lo publicado es cierto.
- Verifier 2 (2-dic): NO APTO. (1) Dos clics a la vez abrían dos sesiones de Stripe y el segundo marcaba «fallido» el pago del primero, que luego se cobraba sin registro. Arreglo: índice único parcial (007) + `INSERT … ON CONFLICT DO NOTHING`, 409 con `reintentar` mientras otra petición abre el pago, y `marcarPagado` acepta pagos fallidos/caducados (si Stripe dice pagado, es dinero real; el cerrojo de `presupuestos.pagado` decide si es duplicado). (2) Las tareas de cobros no las veía nadie y la cola de n8n las mandaba a `/webhook/undefined`. Arreglo: nacen `espera_aprobacion` con `entrada.cobro = true`, se ven en Cobros («Para ti») y en Mission Control, se cierran con `tarea.hecha`, y la cola de n8n solo despacha a los 6 agentes.
- Verifier 3 (2-dic): NO APTO. Con postgres.js 4.2 (producción), `$n::jsonb` con `JSON.stringify` guarda una cadena JSON; PGlite guarda un objeto. Las tareas de cobro (`entrada @> '{"cobro": true}'`) no se veían, el webhook de un presupuesto con cuota daba 500 (`lineas.filter`) y la factura no encontraba el NIF del receptor. Arreglo: `$n::text::jsonb` en toda la app, eval que lo exige, 008 que repara filas, `npm run prueba:postgres` y trabajo de CI con PostgreSQL 16. Además postgres.js da int8 como texto: `types: { bigint: postgres.BigInt }` y `normalizar()` lo deja en número, igual que PGlite.
- Verifier 4 (5-dic): NO APTO. (1) `UPDATE suscripciones … RETURNING id` (su clave es `stripe_suscripcion`): todo `customer.subscription.deleted` daba 500; ni evals ni `prueba:postgres` pasaban eventos por el webhook. Ahora `npm run prueba:cobros` (dentro de `npm run check` y en el CI, también contra PostgreSQL) envía cada tipo de evento y exige 200. (2) El contacto del pago se buscaba solo por email: un cliente conocido por teléfono que pagaba con otro email chocaba con `contactos_tel_uq`, y como el pago ya estaba «pagado» el reintento de Stripe respondía «ya estaba pagado» sin proforma ni tarea. Ahora se busca por email o teléfono y el webhook procesa cada evento en `transaccion()` (db.ts, AsyncLocalStorage): un fallo a medias se deshace entero y el reintento lo rehace (probado con un trigger que falla).
- Verifier 5 (5-dic): APTO sobre 95d6c56 → push a main (5-dic): CI verde (check + postgres) y Vercel desplegado en `aresiasystem` y `ares` (luego se vio que servían solo `public/`: preset «Other», arreglado con `vercel.json`). El repo se movió a `aresiaagency-boop/ARES` (remoto actualizado). Desde el contenedor no se llega a *.vercel.app.
- Los contactos de WhatsApp guardan el teléfono sin «+» (n8n compara `IN ($4, '+' || $4)`). Cobros, formulario y alta de n8n comparan `IN ($n, ltrim($n,'+'), '+'||ltrim($n,'+'))`.
- Pagar un presupuesto no prueba la búsqueda de contacto (hereda `contacto_id`): para probarla hay que pagar un producto. Una prueba vale si falla al deshacer el arreglo: `prueba:cobros` se comprobó con mutantes (sin la búsqueda por teléfono → falla; sin `transaccion()` → falla en PostgreSQL).
- Nada de llamadas HTTP dentro de `transaccion()`: en PGlite bloquea toda la app y en PostgreSQL retiene conexión y filas. `prepararEvento()` pide a Stripe lo necesario antes; el registro en `stripe_eventos` va dentro de la transacción.
- Para probar la transacción en demo sin recompilar: copia del repo con `.next` y una migración 999 con un trigger que use `nextval` (las secuencias no se deshacen, así que el fallo se cura solo al reintentar).
- Verifier 6 (5-dic): APTO sobre 6d0b739 → push a main. Mutantes: la prueba del repo detecta deshacer la búsqueda sin «+», quitar `transaccion()` y sacar `stripe_eventos` de la transacción (estos dos, solo con PostgreSQL); NO detecta volver a llamar a Stripe dentro de la transacción ni la cuota tardía que reactiva una suscripción cancelada.
- Antes de `prueba-cobros.sh`, nada más escuchando en 12111: si el puerto está ocupado el simulador del repo no arranca y la prueba corre contra otro, con falsos fallos por idempotencia (`ares-pago-N`).
- En demo, PGlite tarda ~2,5 s en la primera consulta (migraciones + demo.sql): calentar antes de medir latencias.
- Verifier 7 (5-dic): APTO sobre 9fc955d → push. En PostgreSQL `ORDER BY expr DESC` pone los NULL primero: para preferir la coincidencia por email, `coalesce(lower(email) = lower($3), false) DESC` o `NULLS LAST`. La prueba de latencia solo atrapa «Stripe dentro de la transacción» en demo; en PostgreSQL harían falta más webhooks lentos a la vez que conexiones del pool (5). Para mutantes en una copia, `cp -al` de node_modules (Turbopack no sigue un symlink fuera de la raíz). En el contenedor no hay `ss`: puertos con `socket.connect_ex` de Python.
- Los errores del webhook que Stripe aún no ha conseguido registrar se ven en Cobros y en Mission Control («Error de Stripe»).
- `/api/salud` exige sesión: para esperar a que arranque el servidor se sondea `/`.
- Lo que va a producción se prueba contra PostgreSQL real: `bash scripts/postgres-local.sh arrancar` (PostgreSQL 16 en `/usr/lib/postgresql/16/bin`, usuario postgres, puerto 54329, migraciones + `db/demo.sql`) y `parar`.
- Una migración que crea un índice único parcial tiene que contemplar todas las combinaciones de estados abiertos (un «procesando» antiguo con un «pendiente» nuevo), o tumba el build (`migrar` corre en cada build).
- Un cobro duplicado se marca (`pagos.duplicado`, 009): no suma en lo cobrado y su reembolso, su suscripción y sus cuotas no piden rectificativa ni desactivar al cliente.
- `pkill -f /ruta/sim.py` dentro de `sh -c` mata también ese shell: mejor `pkill -f 'si[m].py'`. `scripts/capturas.py` escribe en `./capturas` relativo al directorio actual.
- Una tarea solo sirve si alguien la ve: toda tarea para el owner necesita su sitio en la consola.
- En modo `subscription` Checkout no trae `payment_intent`: el del primer cobro está en la factura inicial (`invoicePayments.list`, también en `invoice.paid` con `subscription_create`).
- `display: grid` en un `<td>` convierte cada hijo (texto, chip, div) en celda de la rejilla: para tablas apiladas en móvil, rótulo absoluto con `::before` y el contenido en flujo normal.
- El proveedor de clave del owner es `owner` (`/api/auth/callback/owner` con csrfToken). El checkout admite 8 peticiones/min por IP (`x-forwarded-for`): un E2E necesita IPs distintas.
- `$!` tras `nohup` da el PID del envoltorio, no el del simulador: pararlo con `pkill -f stripe-simulado.py`.
- El SDK de Stripe escribe `<claude-code-hint>` en stderr solo si existe la variable CLAUDECODE (no en Vercel).
- El contenedor no llega a los dominios de las fuentes de precios (403); WebFetch sí llega a algunos (blog de Higgsfield), y la página oficial de precios de Claude pidió aprobación.
- El contenedor no abre TCP directo a la IP del VPS (ni al 3000 de EasyPanel): la conexión de Vercel con Postgres solo se prueba con el build de Vercel.
- n8n: una página de flujo abierta puede venir de caché con la sesión caducada (la REST da 401). Importar sin abrir el selector: `input[data-test-id="workflow-import-input"]` en `/workflow/new` + subida de archivo; se guarda solo (nombre y etiqueta del JSON).
- Vercel acepta un bloque .env pegado en el campo Key (evento `paste`) y lo separa en filas; tipo Config para lo no secreto.
- Google Auth Platform enseña el secreto del cliente OAuth una sola vez: el owner lo copia antes de cerrar el cuadro.
- EasyPanel avisa si el puerto expuesto ya lo usa otro servicio (uno lo tiene el Postgres de ÁGORA).
- EasyPanel: «Avanzado → Comando» sustituye el entrypoint de la imagen; para Postgres hay que empezar por `docker-entrypoint.sh postgres …` o se niega a arrancar como root. Con el comando snakeoil, postgres:18 arranca con `ssl = on`. Comprobar una sesión: `SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()`.
- El repo `aresiaagency-boop/ares` es público: ni IPs, ni puertos, ni roles de la infraestructura van al repo (tampoco a MEMORY.md).
- La venta en línea la abre el servidor (Stripe + webhook + ARES_NIF), no `ventaAbierta` de `base.html`: con ARES_NIF en Vercel, unas claves reales de Stripe abren el cobro al instante.
- La FAQ `contratar` de la migración 002 alimenta al agente ARES: se cambia con una migración nueva cuando el owner apruebe el texto.
- El esquema de vercel.json no se descarga desde el contenedor (403): los slugs válidos se comprueban con `npm pack @vercel/frameworks`.
- «Ready» en Vercel no prueba nada: `aresiasystem` tenía el preset «Other» y servía solo `public/` (404 en `/`, `/login` y `/api/*`). `vercel.json` fija `framework: nextjs`; tras cada despliegue se comprueba `/`, `/login` y una API.

## Última sesión (5-dic-2026)
Construida la plataforma: portal integrado (chat con ARES y formulario → CRM), consola con Mission Control y 6 agentes, esquema PostgreSQL, 6 flujos n8n, estudio de mercado (6 segmentos, 21 señales, 7 oportunidades, 3 piezas listas), evals y skills.
Segunda tanda: BUROFAST, ÁGORA HISPANA y R4 como productos; cristal líquido sobre plasma vivo; emblema en oro; arreglos de la primera revisión del Verifier (NO APTO → corregido).
Tercera tanda (2-dic): precios calculados y sustentados en cada aplicación; pasarela Stripe → CaixaBank con sección Cobros. Verifier NO APTO (4 bloqueantes) → arreglados en da7295b y revisión nueva.
Cuarta (5-dic, noche): depuradas en Chrome las 8 consolas (ver «Estado de las consolas»); emisor ARES IA SYSTEMS S.L. en la plantilla y en los textos internos.

## Estado de las consolas (5-dic-2026, noche)
- GitHub: CI en verde (3/3). Vercel `aresiasystem`: desplegado ab23505 pero con preset «Other» (solo estáticos; arreglado con `vercel.json`); 12 variables de configuración en Production (APP_ORIGEN, ARES_ORIGENES_PERMITIDOS, NEXTAUTH_URL, OWNER_EMAILS, DATABASE_SSL, N8N_BASE_URL, ESTUDIO_MOTOR, ARES_RAZON_SOCIAL=ARES IA SYSTEMS S.L., ARES_NIF, ARES_DOMICILIO, ARES_SERIE_FACTURAS, ARES_TARIFA_HORA). Faltan los secretos (los pega el owner) y un redeploy.
- EasyPanel `ares`: Postgres 18 expuesto en un puerto público (ver EasyPanel → Exponer) con TLS activo (`SHOW ssl` = on, certificado autofirmado de la imagen); `DATABASE_SSL=require` en Vercel. Base y rol propios los crea el owner.
- n8n: importados 00–05 inactivos junto a «ares» (`OEMVptRefoUN0cYS`, agente WhatsApp genérico: Evolution → Redis → OpenAI con memoria Postgres). Credenciales existentes: Postgres, OpenAI, Redis. Faltan las 8 de `n8n/README.md`, los «Ajustes» y activar.
- Google Cloud `aresiasystems`: Gmail API habilitada, usuario de prueba aresiaagency@gmail.com, cliente web «ARES plataforma y n8n» con origen de Vercel y redirecciones de Vercel y n8n. App en modo Prueba.
- Gmail: sin cambios (HERMES entra por OAuth desde n8n). Higgsfield: plan starter, 99,5 créditos.
- Stripe (modo real): liquidaciones a CaixaBank EUR; webhooks de burofast y flydish; falta el de A.R.E.S.
- Emisor real: ARES IA SYSTEMS S.L. (NIF en Vercel). El aviso legal del portal aún dice «A.R.E.S. S.L.U. en constitución»: cambiarlo requiere aprobación del owner (contenido público).

## Próximos pasos
1. Owner: secretos en Vercel (NEXTAUTH_SECRET, GOOGLE_CLIENT_ID/SECRET, DATABASE_URL con rol propio, N8N_WEBHOOK_KEY; `STRIPE_*` de Production vacías hasta aprobar el aviso legal, luego las reales) y credenciales en n8n; luego redeploy y `comprobar-despliegue` (`/`, `/login` y una API).
2. Owner: `npm run env:local` + `npm run seedance` en `C:\Users\lenovo\ares_ai\ares` y pegar solo la URL resultante (o el error). La clave de Higgsfield va en `.env.local`, Vercel (`HF_CREDENTIALS`) y n8n (credencial `Higgsfield API`), nunca en el chat.
3. Owner: confirmar los precios calculados y quién es el responsable legal que firma las rutas de BUROFAST.
3b. Owner: webhook de A.R.E.S. en Stripe y claves (§ 6). Liquidación a CaixaBank y ARES_NIF ya están. sk_test_ solo en Preview o local (en Production abren la venta con checkout de prueba: `ventaAbierta` no mira el modo de la clave); claves reales solo tras aprobar el aviso legal y la FAQ «contratar» (migración 010).
4. n8n: flujos importados (5-dic). Falta decidir si Evolution apunta a `/webhook/ares-whatsapp` (00) o sigue en «ares» (`OEMVptRefoUN0cYS`); su búfer Redis de mensajes es lo que merece la pena llevar a 00.
5. Producir las 3 piezas del Estudio Viral tras aprobar el gasto.
6. Conectar Instagram y TikTok; subir imágenes de producto a Higgsfield.
7. Convertir en Routines: triaje de CI fallida, revisión de PR y resumen de las 07:00.
8. Hecho (5-dic, tarde): menores del Verifier 6 cerrados con prueba en `prueba:cobros` (impago y cuota tardíos no tocan una suscripción cancelada, Stripe lento no para la app, formulario «+34…» = WhatsApp «34…»); comprobados con mutantes.
9. Menores del Verifier 7 (sin bloquear): alta de n8n (`n8n/fuente/generar.mjs:340-345`) sin quitar espacios del teléfono que extrae Haiku y con `LIMIT 1` que puede elegir el contacto del teléfono en vez del del email (arreglo probado: `ORDER BY coalesce(lower(email) = lower(nullif($3,'')), false) DESC, id` y `regexp_replace($4,'\s','','g')`); carrera de dos envíos simultáneos en `/api/leads` (500 por `contactos_tel_uq` y teléfono en el log: `ON CONFLICT DO NOTHING` y volver a buscar); `prueba:cobros` no detecta Mission Control sin `ORDER BY` ni la proforma con código; la tarea «avisa al cliente» sale también en un impago tardío de una suscripción cancelada; «hace 0 min» en Mission Control.
