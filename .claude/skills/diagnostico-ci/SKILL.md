---
name: diagnostico-ci
description: Diagnostica un fallo de CI o de `npm run check` en la plataforma A.R.E.S. (typecheck, validación n8n, evals, build) y propone el arreglo mínimo.
---

# Diagnóstico de CI

1. Reproduce en local y en este orden, parando en el primero que falle:
   `npm run typecheck` → `npm run n8n:validar` → `npm run eval` → `npx next build`.
2. Clasifica el fallo:
   - **typecheck**: tipos de `src/` o de `n8n/fuente/logica.d.mts` desalineados.
   - **n8n:validar**: JSON editado a mano o generador roto → corrige `n8n/fuente/*.mjs` y `npm run n8n:generar`. Nunca parchees `n8n/*.json`.
   - **eval**: mira `eval/resultados/ultimo.json`. Si falla un conjunto `·n8n`, la lógica de `n8n/fuente/logica.mjs` y `src/lib` divergen: arregla la que esté mal, no la eval. Si falla `estudio·semilla`, ejecuta `npm run semilla`.
   - **build**: rutas con `params` (son Promise en Next 16), imports de `server-only` en componentes cliente, o lectura de archivos sin `outputFileTracingIncludes`.
3. Arregla lo mínimo, vuelve a pasar `npm run check` completo.
4. Escribe en `MEMORY.md` → «Intentos fallidos» la causa si no era obvia.
