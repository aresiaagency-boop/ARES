#!/usr/bin/env bash
# Arranca el Stripe simulado y la app ya construida (npx next build) y pasa scripts/prueba-cobros.mjs.
# Sin DATABASE_URL usa el modo demo (PGlite); con DATABASE_URL, PostgreSQL real (como producción).
# Uso: npm run prueba:cobros            (demo)
#      npm run prueba:cobros:postgres   (PostgreSQL temporal con scripts/postgres-local.sh)
set -uo pipefail
PUERTO=${PUERTO:-3300}
pkill -f 'stripe-simul[a]do.py' 2>/dev/null; pkill -f 'next-serve[r]' 2>/dev/null; sleep 1
rm -f /tmp/stripe-simulado.jsonl
python3 scripts/stripe-simulado.py >/tmp/stripe-simulado.log 2>&1 &
export APP_ORIGEN=http://localhost:$PUERTO NEXTAUTH_URL=http://localhost:$PUERTO NEXTAUTH_SECRET=prueba-local-secreta \
  OWNER_EMAILS=owner@ares.test OWNER_PASSWORD=clave-de-prueba STRIPE_SECRET_KEY=sk_test_prueba \
  STRIPE_WEBHOOK_SECRET=whsec_pruebalocal STRIPE_HOST_PRUEBAS=http://127.0.0.1:12111 ARES_NIF=B57654329
npx next start -p "$PUERTO" >/tmp/prueba-cobros-servidor.log 2>&1 &
for _ in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PUERTO/" && break; sleep 1; done
node scripts/prueba-cobros.mjs "http://localhost:$PUERTO"; r=$?
# Cualquier error del webhook en el log falla la prueba, salvo el que provoca a propósito la sección 3c.
if grep '\[stripe\] error' /tmp/prueba-cobros-servidor.log | grep -v 'evt_fallo_a_medias' | grep -q .; then
  echo 'El servidor registró errores del webhook:'; grep '\[stripe\] error' /tmp/prueba-cobros-servidor.log; r=1
fi
pkill -f 'stripe-simul[a]do.py' 2>/dev/null; pkill -f 'next-serve[r]' 2>/dev/null
exit $r
