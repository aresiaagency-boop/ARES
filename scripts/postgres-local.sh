#!/usr/bin/env bash
# PostgreSQL real para pruebas locales (el modo de producción usa postgres.js, que no se comporta igual que PGlite).
# Uso: bash scripts/postgres-local.sh arrancar   → imprime la DATABASE_URL (con datos de db/demo.sql)
#      bash scripts/postgres-local.sh parar
# Necesita los binarios de PostgreSQL 16 (en este contenedor: /usr/lib/postgresql/16/bin) y el usuario postgres.
set -euo pipefail
BIN=${PG_BIN:-/usr/lib/postgresql/16/bin}
DIR=${PG_DIR:-/tmp/ares-pg}
PUERTO=${PG_PUERTO:-54329}
URL="postgres://postgres@127.0.0.1:${PUERTO}/ares"
como_postgres() { if [ "$(id -un)" = postgres ]; then "$@"; else runuser -u postgres -- "$@"; fi; }

case "${1:-}" in
  arrancar)
    if [ ! -f "$DIR/datos/PG_VERSION" ]; then
      # También si un arranque anterior falló a medias: se empieza de cero.
      rm -rf "$DIR" && mkdir -p "$DIR" && chown postgres "$DIR"
      como_postgres "$BIN/initdb" -D "$DIR/datos" -A trust -U postgres >/dev/null
    fi
    como_postgres "$BIN/pg_ctl" -D "$DIR/datos" -o "-p $PUERTO -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null
    como_postgres "$BIN/psql" -h 127.0.0.1 -p "$PUERTO" -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'ares'" | grep -q 1 \
      || como_postgres "$BIN/createdb" -h 127.0.0.1 -p "$PUERTO" -U postgres ares
    DATABASE_URL="$URL" DATABASE_SSL=off node scripts/migrar.mjs >/dev/null
    if [ "$(como_postgres "$BIN/psql" -h 127.0.0.1 -p "$PUERTO" -U postgres -d ares -tAc 'SELECT count(*) FROM presupuestos')" = 0 ]; then
      como_postgres "$BIN/psql" -h 127.0.0.1 -p "$PUERTO" -U postgres -d ares -q -v ON_ERROR_STOP=1 -f db/demo.sql >/dev/null
    fi
    echo "$URL"
    ;;
  parar)
    como_postgres "$BIN/pg_ctl" -D "$DIR/datos" -m fast stop >/dev/null 2>&1 || true
    rm -rf "$DIR"
    ;;
  *) echo "uso: $0 arrancar|parar" >&2; exit 2 ;;
esac
