# Flujos de n8n de A.R.E.S.

Siete agentes, un webhook cada uno (todos con cabecera `x-ares-key`). Se generan desde `n8n/fuente` con `npm run n8n:generar` y se validan con `npm run n8n:validar`. **No edites los JSON a mano.**

| Archivo | Agente | Entradas | Modelos |
| --- | --- | --- | --- |
| `00_ARES_ORQUESTADOR.json` | ARES | `/webhook/ares-whatsapp` (Evolution) · `/webhook/ares-orquestador` (web y consola) · cola cada 5 min | Haiku 5.5 enruta · Sonnet 5.5 responde · OpenAI respaldo |
| `01_HERMES_GMAIL.json` | HERMES | Gmail (no leídos, cada 5 min) · `/webhook/ares-hermes` | Haiku 5.5 · Sonnet 5.5 |
| `02_CRM.json` | CRM | `/webhook/ares-crm` · resumen diario 08:30 | Sonnet 5.5 |
| `03_PRESUPUESTOS.json` | Presupuestos | `/webhook/ares-presupuestos` | Opus 5.5 |
| `04_FACTURAS.json` | Facturas | `/webhook/ares-facturas` (también `leer_recibida`: lee el PDF o la foto de una factura recibida) · vencidas L–V 09:00 | Sonnet 5.5 (texto y lectura de documentos) |
| `05_ESTUDIO_VIRAL.json` | Estudio Viral | `/webhook/ares-estudio-viral` · `/webhook/ares-higgsfield` · sondeo 10 min · radar lunes 07:00 | Opus 5.5 · Fable 5.2 · Seedance 2.5 |
| `06_HACIENDA.json` | Hacienda | `/webhook/ares-hacienda` · aviso L–V 08:20 (vencimientos ≤ 10 días y facturas por revisar) | Opus 5.5 · cifras por SQL |

ARES usa a Presupuestos y CRM como **herramientas** (llamadas HTTP a sus webhooks): el orquestador decide, los especialistas ejecutan.

## 1. Credenciales que hay que crear en n8n
Nombres exactos (al importar, n8n te pide asignarlas):

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `ARES Postgres` | Postgres | Host, base, usuario y clave del Postgres de EasyPanel (proyecto `ares`) |
| `Anthropic ARES` | Anthropic | Tu clave de la API de Anthropic |
| `OpenAI ARES` | OpenAI | Tu clave de OpenAI (respaldo) |
| `ARES App → n8n` | Header Auth | Nombre `x-ares-key` · valor = el mismo que `N8N_WEBHOOK_KEY` en Vercel |
| `Evolution → n8n` | Header Auth | Nombre `x-ares-key` · valor propio (lo pones también en el webhook de Evolution) |
| `Evolution API ARES` | Header Auth | Nombre `apikey` · valor = API key de tu instancia de Evolution |
| `Gmail ARES` | Gmail OAuth2 | Cliente OAuth del proyecto `aresiasystems` (redirección: `https://ares-n8n.7dklrk.easypanel.host/rest/oauth2-credential/callback`) |
| `Higgsfield API` | Header Auth | Nombre `Authorization` · valor `Key TU_KEY_ID:TU_KEY_SECRET` |

La lectura de facturas recibidas llama directamente a `https://api.anthropic.com/v1/messages` con la credencial **Anthropic ARES** (nodo HTTP «Leer con Claude»): los nodos de chat no aceptan PDF ni imágenes. Si la primera lectura falla, la factura queda «por revisar» con el motivo y se rellena a mano.

## 2. Importar
1. n8n → *Workflows* → *Import from file*, en orden 00 → 06.
2. En cada flujo, abre el nodo **Ajustes** y sustituye los `REEMPLAZAR`: URL de Evolution API e instancia, y el WhatsApp del owner (con prefijo 34) para los avisos.
3. Revisa que cada nodo de modelo muestre su modelo (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`, `claude-fable-5-2`, `gpt-5-mini`). Si tu versión de n8n no acepta el modo «ID», elígelo en la lista.
4. Activa los flujos.

## 3. Evolution API → ARES
En el webhook de tu instancia: URL `https://ares-n8n.7dklrk.easypanel.host/webhook/ares-whatsapp`, evento `MESSAGES_UPSERT`, cabecera `x-ares-key` con el valor de `Evolution → n8n`. Si tu versión de Evolution no permite cabeceras en el webhook, pon la autenticación del nodo «WhatsApp (Evolution)» en *None*: el nodo «Normalizar Evolution» ya descarta lo que no es un mensaje entrante de un chat individual.

## 4. La base de datos
Los flujos esperan el esquema de `db/migrations` (lo aplica la app en cada build de Vercel o `npm run db:migrar`). La memoria de conversación de ARES usa la tabla `n8n_chat_ares` (la crea n8n).

## 5. Probar
- Consola → ARES → «Resume las conversaciones de hoy».
- Chat del portal → «¿Cuánto cuesta FLYDISH?» (debe presentarse como IA y dar el precio de `portal/precios.json` + IVA).
- WhatsApp → «Quiero un presupuesto para mis dos restaurantes» → aparece en Presupuestos pendiente de aprobación.
- WhatsApp → «BAJA» → contacto con baja y conversación cerrada, sin pasar por el modelo.
