---
name: revision-pr
description: Revisa un pull request de la plataforma A.R.E.S. contra sus líneas rojas (puerta humana, IA identificada, baja, importes por código, secretos) y su calidad.
---

# Revisión de PR

Comprueba, en este orden, y cita archivo y línea en cada hallazgo:

1. **Secretos**: ningún `.env*`, clave, token ni credencial en el diff (`npm run n8n:validar` detecta formas de clave en los flujos).
2. **Puerta humana**: cualquier ruta nueva que envíe correo, emita factura, gaste créditos de Higgsfield o publique debe pasar por `/api/acciones` (owner autenticado + auditoría).
3. **IA identificada y baja**: los prompts de agentes que hablan con clientes conservan «preséntate como IA»; la baja sigue resolviéndose antes del modelo (`REGLAS_FIJAS`).
4. **Importes**: ningún total calculado por un modelo; todo pasa por `src/lib/importes.ts` o `CALCULAR_IMPORTES`.
5. **Generados**: si cambian `n8n/*.json`, `003_estudio_mercado.sql` o `public/portal.html`, debe cambiar también su fuente y el archivo debe salir igual al regenerar.
6. **SQL**: parametrizado; migraciones nuevas idempotentes; ninguna migración aplicada reescrita.
7. **Interfaz**: si cambia, exige capturas (`npm run capturas`) de escritorio, tablet y móvil.
8. `npm run check` en verde.

Termina con: veredicto (aprobar / cambios), hallazgos por gravedad y qué añadir a `MEMORY.md`.
