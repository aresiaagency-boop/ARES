# CLAUDE.md — A.R.E.S. plataforma

Plataforma viva de A.R.E.S. (Autonomous Reasoning & Execution Systems, Palma): portal público + consola de agentes.
Productos en el portal: FLYDISH, HEFESTO, BUROINSTANT, BUROFAST, ÁGORA HISPANA y la plataforma R4. Cada precio se calcula en `src/lib/precios.ts` (suelo de coste, valor para el cliente, mercado) y se sustenta dentro de cada aplicación del portal.
Cobros: Stripe Checkout con importes del servidor (`src/lib/cobros.ts`), webhook firmado e idempotente; liquidación en la cuenta de CaixaBank configurada en Stripe; la factura fiscal la emite el owner.
Interfaz: cristal líquido sobre plasma vivo (`src/app/globals.css`, `portal/integracion.css`) y emblema en oro puro.
Cada sección de la consola es un agente que trabaja en n8n; ARES (WhatsApp) orquesta a los demás. Lema: «Recuperamos tu tiempo».

## Stack
- **App:** Next.js 16 (App Router) + React 19 + TypeScript 5.9 · CSS propio (`src/app/globals.css`, cristal + filo de plasma) · sin Tailwind.
- **Datos:** PostgreSQL de EasyPanel (proyecto `ares`) con el cliente `postgres` (sin ORM). Sin `DATABASE_URL` → PGlite en memoria con las mismas migraciones + `db/demo.sql` (modo demo).
- **Acceso:** NextAuth v4 · Google OAuth (proyecto GCP `aresiasystems`) o `OWNER_PASSWORD`. Solo `OWNER_EMAILS`.
- **Orquestación:** n8n en `ares-n8n.7dklrk.easypanel.host` · 7 flujos en `/n8n` (generados desde `/n8n/fuente`).
- **IA:** Anthropic (Opus 5.5 · Sonnet 5.5 · Haiku 5.5 · Fable 5.2) con OpenAI de respaldo · Higgsfield Seedance 2.5 para vídeo (`@higgsfield/client`).
- **Canales:** WhatsApp por Evolution API · Gmail por OAuth en n8n · chat web del portal.
- **Pagos:** Stripe (`stripe` v23, Checkout + webhook) → liquidación en CaixaBank.
- **Despliegue:** Vercel `aresiaagency/aresiasystem` (push a `main` despliega). Repo `aresiaagency-boop/ares`.

## Comandos
```bash
npm install
npm run dev               # local (modo demo si no hay DATABASE_URL)
npm run check             # generados al día + typecheck + validar n8n + evals + build + cobros de punta a punta  ← obligatorio antes de cada commit
npm run generados         # regenera n8n, precios, portal y semilla y falla si algo estaba desfasado (lo mismo que el CI)
npm run eval              # 248+ comprobaciones: lib y nodos Code de n8n deben calcular lo mismo
npm run prueba:postgres   # PostgreSQL real con postgres.js (producción): lo que PGlite no detecta. También en el CI
npm run prueba:cobros     # webhook de Stripe con cada tipo de evento, clics simultáneos y lo que ve el owner (demo; :postgres para PostgreSQL)
npm run n8n:generar       # regenera /n8n/*.json desde /n8n/fuente (nunca edites los JSON a mano)
npm run n8n:validar       # estructura, conexiones, subnodos de IA, respuestas de webhook, secretos
npm run semilla           # regenera db/migrations/003_estudio_mercado.sql desde src/lib/estudio-datos.ts
npm run portal            # reconstruye public/portal.html y docs/bloque-ghl.html desde /portal
npm run db:migrar         # aplica migraciones a DATABASE_URL (también en cada build)
npm run capturas          # QA visual (Playwright + Chrome) → capturas/
npm run env:local         # crea .env.local pidiendo las claves sin mostrarlas
npm run seedance          # ejemplo oficial Higgsfield Seedance 2.5 (generación facturable)
npm run marca             # emblema de A.R.E.S. en oro → favicon, iconos y logos (marca/ y public/)
npm run precios           # recalcula los precios → portal/precios.json, db/migrations/005, docs/precios.md (luego npm run portal)
```

## Modelos según el trabajo
| Trabajo | Modelo |
| --- | --- |
| Enrutar, clasificar, calificar (router de ARES, triaje de HERMES, grading de evals) | Haiku 5.5 |
| Conversar y redactar en volumen (respuestas de WhatsApp, correos, CRM); leer facturas recibidas (PDF y fotos) | Sonnet 5.5 |
| Casos complejos (presupuestos, guiones y prompts del Estudio Viral, órdenes del owner al Estudio, agente de Hacienda) | Opus 5.5 |
| Planificar a varios días (radar semanal del Estudio Viral) | Fable 5.2 |
| Disponibilidad si Anthropic falla | OpenAI (respaldo sin herramientas) |

## Estilo de código
- Español en nombres, textos y comentarios. Comentarios solo donde el porqué no es obvio.
- **Los importes los calcula el código** (céntimos enteros, `src/lib/importes.ts`), nunca un modelo ni el navegador: el checkout recibe solo QUÉ se paga.
- **Los precios salen de `src/lib/precios.ts`** (también las tarifas por trámite de BUROFAST): cada supuesto con su fuente o marcado como supuesto. No se escribe un precio a mano en el portal (`{{PRECIO:x}}`, `{{TARIFA:x:clave}}`), el catálogo ni los agentes. Lo que se publica sobre la regla es `REGLA_PRECIO` y las evals comprueban que es cierto.
- La lógica de los nodos Code de n8n vive en `n8n/fuente/logica.mjs` y debe coincidir con `src/lib/*` (lo comprueban las evals).
- SQL siempre parametrizado (`q(sql, [params])`). Un objeto va como `$n::text::jsonb` con `JSON.stringify` (con `$n::jsonb`, postgres.js lo guarda como cadena; PGlite no). Migraciones idempotentes y numeradas.
- Server Components por defecto; `'use client'` solo para interacción.

## Archivos prohibidos
- `.env`, `.env.local` y cualquier valor de clave: nunca al repo, al chat ni a los logs. Plantilla: `env.ejemplo`.
- `n8n/*.json`: no se editan a mano → `npm run n8n:generar`.
- `db/migrations/003_estudio_mercado.sql`: generado → `npm run semilla`.
- `db/migrations/005_precios_calculados.sql`, `portal/precios.json`, `docs/precios.md`: generados → `npm run precios`.
- `public/portal.html`, `docs/bloque-ghl.html`: generados → `npm run portal`. El HTML base `portal/base.html` no se toca: los cambios van en `portal/integracion.*` y en `scripts/construir-portal.mjs`.
- Migraciones ya aplicadas en producción: no se reescriben; se añade una nueva.
- `public/favicon.*`, `public/icon-*.png`, `public/apple-touch-icon.png`, `public/ares-oro.webp`, `marca/*.webp`: generados desde `marca/ares-emblema-1024.png` → `npm run marca`. El emblema no se redibuja: solo se dora.

## Líneas rojas (producto)
- Todo agente se presenta como IA (art. 50 RIA). La baja se respeta al instante (LSSI art. 21). «Quiero una persona» siempre se atiende.
- Puerta humana: ningún envío de correo, presupuesto, emisión de factura, gasto de créditos de Higgsfield ni publicación sin aprobación del owner en la consola. Un pago en Stripe crea proforma y tarea; la factura la emite el owner. Reembolsos y cancelaciones, en Stripe por el owner.
- Stripe: claves solo en el servidor; la cuenta es compartida, así que todo lleva `metadata.app = ares` y el webhook ignora lo demás.
- Facturas: sin `ARES_NIF` solo proformas. La remisión a la AEAT está desactivada.
- Contenido: etiqueta de IA, sin marcas ni personas reales en los prompts, sin testimonios inventados, sin promocionar AR€S.

## Reglas de revisión
1. `npm run check` en verde. 2. Capturas de escritorio, tablet y móvil si cambia la interfaz (el trabajo visual se verifica con evidencia visual). 3. Revisión por el agente **Verifier** (`.claude/agents/verifier.md`), distinto del Maker que hizo el cambio. 4. Lo aprendido se escribe en `MEMORY.md` antes de cerrar la sesión.

## Trabajo en paralelo
Cada agente en su propio worktree (`git worktree add ../ares-<tarea> -b <tarea>`): sin checkout compartido, sin colisiones.
