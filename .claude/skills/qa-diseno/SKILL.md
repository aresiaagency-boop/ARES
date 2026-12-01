---
name: qa-diseno
description: QA visual de la consola y el portal de A.R.E.S. con capturas reales (escritorio, tablet, móvil); ver → comparar → detectar → corregir.
---

# QA de diseño

1. Arranca la app (`npm run build && npx next start -p 3100`) con `OWNER_EMAILS` y `OWNER_PASSWORD` en el entorno.
2. `python3 scripts/capturas.py http://localhost:3100` → `capturas/`. El script falla si hay errores de JavaScript o de consola.
3. Mira cada captura (no basta el log). Revisa:
   - Cristal oscuro con filo de plasma en hover/foco; nada de fondos blancos ni bordes por defecto.
   - Jerarquía: rótulo mono en mayúsculas → título Syne → texto Onest.
   - Tablet (834 px) primero: la consola está pensada para tablet táctil; botones ≥ 32 px.
   - Ningún texto cortado ni desbordado; los hashtags en minúsculas.
   - Punto de información «i» visible en cada sección.
   - Banda «MODO DEMO» visible cuando no hay base real.
4. Corrige, vuelve a capturar y compara antes/después.
