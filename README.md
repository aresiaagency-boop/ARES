# A.R.E.S. · plataforma viva

Portal público de A.R.E.S. + **consola de agentes**: cada sección es un agente de IA que trabaja en n8n y te deja en la consola lo que necesita tu aprobación.

| Sección | Agente | Qué hace |
| --- | --- | --- |
| Mission Control | — | Indicadores, cola de aprobación, actividad y conexiones en tiempo real |
| ARES | Orquestador · WhatsApp | Atiende WhatsApp y el chat del portal, se presenta como IA y usa a los demás agentes como herramientas |
| HERMES | Gmail | Clasifica la bandeja, crea leads y redacta respuestas que tú apruebas |
| CRM | Contactos y embudo | Alta, puntuación frío/templado/caliente, siguiente acción, resumen diario |
| Presupuestos | Propuestas cerradas | Opus 5.5 elige del catálogo; el código calcula; el cliente acepta en un enlace |
| Facturas | Facturación y cobros | Proforma al aceptar, numeración y huella Veri*Factu al emitir, recordatorios corteses |
| Estudio Viral | Marketing · Higgsfield | Radar → segmentos → ranking → guion → Seedance 2.5 → tu aprobación → publicación → métricas |

## Arranque local
```bash
npm install
npm run env:local -- NEXTAUTH_SECRET OWNER_PASSWORD   # o copia env.ejemplo a .env.local
npm run dev                                            # http://localhost:3000 · consola en /consola
```
Sin `DATABASE_URL` arranca en **modo demo** (PGlite en memoria con datos de ejemplo).

## Higgsfield · Seedance 2.5
```bash
npm run env:local      # pide HF_CREDENTIALS (key-id:key-secret) sin mostrarla y la guarda en .env.local (ignorado por Git)
npm run seedance       # genera «A cinematic scene at sunset», 5 s, 720p, 16:9 y escribe la URL del vídeo
```
Cada ejecución es una generación facturable. Fallos, cancelaciones y moderación nunca se dan por buenos.

## Documentación
- `CLAUDE.md` — stack, comandos, estilo, archivos prohibidos, reglas de revisión
- `MEMORY.md` — hechos verificados, intentos fallidos, última sesión, próximos pasos
- `docs/acciones-owner.md` — lo que solo puedes hacer tú (credenciales, importar flujos)
- `docs/estudio-mercado.md` — estudio de mercado del Estudio Viral
- `n8n/README.md` — importar los 7 flujos y crear sus credenciales
- `docs/bloque-ghl.html` — el portal como bloque para GoHighLevel, conectado a la plataforma
