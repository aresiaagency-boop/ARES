# Lo que solo puedes hacer tú

Las claves las pegas tú en Vercel, en n8n o en tu terminal. Nunca en el chat.

## 1. Higgsfield · Seedance 2.5 (en tu PC)
En PowerShell:
```powershell
cd $HOME\ares_ai\ares
npm install
npm run env:local        # pega HF_CREDENTIALS = key-id:key-secret (no se muestra; queda en .env.local, ignorado por Git)
npm run seedance         # genera el vídeo de prueba (facturable) y escribe su URL
```
Clave: https://open.higgsfield.ai/dashboard → API keys.

## 2. Vercel · `aresiaagency/aresiasystem`
1. Conecta el proyecto al repo `aresiaagency-boop/ares` (rama `main`) si no lo está.
2. Settings → Environment Variables (Production): las de `env.ejemplo`. Mínimo para entrar: `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `OWNER_EMAILS`, y `OWNER_PASSWORD` o `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`.
3. `DATABASE_URL` del Postgres de EasyPanel (con un rol propio de la app, no el superusuario). Vercel tiene que poder llegar a ese puerto: expón el servicio en EasyPanel con TLS o usa un túnel.
4. `N8N_BASE_URL` y `N8N_WEBHOOK_KEY` (el mismo valor que la credencial `ARES App → n8n`).
5. `HF_CREDENTIALS` solo si quieres producir vídeo desde la consola con `ESTUDIO_MOTOR=sdk`; con `n8n` (por defecto) basta la credencial de n8n.

## 3. Google Cloud · proyecto `aresiasystems`
Credenciales → ID de cliente OAuth (aplicación web):
- Orígenes: `https://aresiasystem.vercel.app`
- Redirecciones: `https://aresiasystem.vercel.app/api/auth/callback/google` y, para Gmail en n8n, `https://ares-n8n.7dklrk.easypanel.host/rest/oauth2-credential/callback`
- Habilita la Gmail API. Pantalla de consentimiento: añade `aresiaagency@gmail.com` como usuario de prueba mientras esté en modo prueba.

## 4. n8n
Sigue `n8n/README.md`: 8 credenciales, importar 00 → 05, rellenar «Ajustes», activar. Inicia sesión en n8n en el navegador de la app de Claude y te ayudo a importarlos y a revisar el flujo existente `OEMVptRefoUN0cYS`.

## 5. Evolution API
Webhook de la instancia → `https://ares-n8n.7dklrk.easypanel.host/webhook/ares-whatsapp` con la cabecera `x-ares-key`.

## 6. GoHighLevel (opcional)
Si el portal sigue viviendo en GHL, sustituye el bloque por `docs/bloque-ghl.html`: el chat y el formulario llaman a la plataforma (`ARES_ORIGENES_PERMITIDOS` ya incluye aresiaagency.com).

## 7. Antes de lanzar campañas
- Retira de aresiaagency.com los testimonios y contadores de ejemplo (no son clientes reales).
- Crea las cuentas de Instagram y TikTok de A.R.E.S.
- Sube imágenes de producto (≥ 200 px) a Higgsfield Ads Studio, marca «A.R.E.S. IA Agency».
- Cuando A.R.E.S. S.L.U. tenga NIF: `ARES_NIF` en Vercel y Stripe Tax activo (ver `ventaAbierta` en el portal).
