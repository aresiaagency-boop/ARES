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
3. `DATABASE_URL` del Postgres de EasyPanel, con un rol propio de la app (no el superusuario) y una clave larga y aleatoria. Vercel tiene que llegar a ese puerto: expón el servicio en EasyPanel **con TLS** (en *Avanzado → Comando*, `docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/etc/ssl/certs/ssl-cert-snakeoil.pem -c ssl_key_file=/etc/ssl/private/ssl-cert-snakeoil.key`: sin `docker-entrypoint.sh` Postgres intenta arrancar como root y se niega) y pon `DATABASE_SSL=require` en Vercel. El certificado autofirmado de la imagen cifra el tráfico pero no identifica al servidor (`require` no lo verifica): el siguiente paso es un certificado propio con verificación. Sin TLS, los datos de clientes viajan en claro. Host, puerto y rol no se escriben en el repo: es público.
4. `N8N_BASE_URL` y `N8N_WEBHOOK_KEY` (el mismo valor que la credencial `ARES App → n8n`).
5. `HF_CREDENTIALS` solo si quieres producir vídeo desde la consola con `ESTUDIO_MOTOR=sdk`; con `n8n` (por defecto) basta la credencial de n8n.

## 3. Google Cloud · proyecto `aresiasystems`
Credenciales → ID de cliente OAuth (aplicación web):
- Orígenes: `https://aresiasystem.vercel.app`
- Redirecciones: `https://aresiasystem.vercel.app/api/auth/callback/google` y, para Gmail en n8n, `https://ares-n8n.7dklrk.easypanel.host/rest/oauth2-credential/callback`
- Habilita la Gmail API. Pantalla de consentimiento: añade `aresiaagency@gmail.com` como usuario de prueba mientras esté en modo prueba.

## 4. n8n
Sigue `n8n/README.md`: 8 credenciales, importar 00 → 05, rellenar «Ajustes», activar. Los 6 flujos ya están importados (inactivos) junto al flujo existente `OEMVptRefoUN0cYS`; Evolution solo envía a una URL: decide si sigue en ese flujo o pasa a `/webhook/ares-whatsapp`.

## 5. Evolution API
Webhook de la instancia → `https://ares-n8n.7dklrk.easypanel.host/webhook/ares-whatsapp` con la cabecera `x-ares-key`.

## 6. Stripe → CaixaBank (pasarela de pago)
Cuenta: https://dashboard.stripe.com/acct_1U6yjPHpT9pLYTca/dashboard (compartida con FLYDISH y BUROFAST: el webhook de A.R.E.S. solo procesa sus propios pagos).
1. **Cuenta bancaria**: Stripe → Ajustes → *Liquidaciones* (Payouts) → añade o confirma la cuenta de **CaixaBank** como cuenta de liquidación en EUR y elige la frecuencia (diaria o semanal). El IBAN lo escribes tú; nunca en el chat.
2. **Clave**: Desarrolladores → Claves de API → copia la *clave secreta* (o crea una restringida con escritura en Checkout Sessions, Customers, Products y Prices, y lectura en Subscriptions, Invoices y Payouts). Pégala en Vercel como `STRIPE_SECRET_KEY`.
3. **Webhook**: Desarrolladores → Webhooks → *Añadir destino* → URL `https://aresiasystem.vercel.app/api/pagos/stripe/webhook`, eventos:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`, `charge.refunded`.
   Copia el *secreto de firma* (`whsec_…`) a Vercel como `STRIPE_WEBHOOK_SECRET`.
4. **Datos fiscales**: hecho (dic-2026): `ARES_RAZON_SOCIAL`, `ARES_NIF` y `ARES_DOMICILIO` están en Vercel. La venta en línea se abre sola en cuanto también están `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`: antes de usar claves reales, actualiza el aviso legal (art. 10 LSSI) y la FAQ «¿Puedo contratar ya?».
5. **Métodos de pago**: Ajustes → Métodos de pago → activa tarjeta y, si quieres, adeudo SEPA (los pagos SEPA llegan como «en proceso» hasta que el banco confirma).
6. Redespliega. En la consola, **Cobros** debe mostrar «venta en línea abierta» y, tras la primera liquidación, «Liquida en CAIXABANK ···· 1234».
7. Las claves de prueba (`sk_test_…`, tarjeta 4242 4242 4242 4242) van **solo en Preview o en local**: en Production también abren la venta («Contratar») con un checkout de prueba a la vista de cualquiera. En Production, `STRIPE_*` vacías hasta aprobar el aviso legal; entonces, las reales. Lo más sencillo para probar es en local: `.env.local` con `sk_test_` y `stripe listen --forward-to localhost:3000/api/pagos/stripe/webhook` (en Preview harían falta su propio webhook de prueba, saltar la protección de despliegues y `ARES_NIF`).

Stripe cobra; la **factura** la emites tú desde *Facturas* (Veri*Factu): cada pago crea una proforma y una tarea «Emitir la factura…»; al emitirla queda como cobrada.

## 7. GoHighLevel (opcional)
Si el portal sigue viviendo en GHL, sustituye el bloque por `docs/bloque-ghl.html`: el chat y el formulario llaman a la plataforma (`ARES_ORIGENES_PERMITIDOS` ya incluye aresiaagency.com).

## 8. Antes de lanzar campañas
- Retira de aresiaagency.com los testimonios y contadores de ejemplo (no son clientes reales).
- Crea las cuentas de Instagram y TikTok de A.R.E.S.
- Sube imágenes de producto (≥ 200 px) a Higgsfield Ads Studio, marca «A.R.E.S. IA Agency».
- `ARES_NIF` ya está en Vercel (ARES IA SYSTEMS S.L.). La venta la abre el servidor (Stripe + webhook + NIF), no `ventaAbierta` de `base.html`; el IVA lo calcula el código. Antes de claves reales de Stripe: aviso legal con los datos de la sociedad y FAQ actualizada (con aprobación del owner).
