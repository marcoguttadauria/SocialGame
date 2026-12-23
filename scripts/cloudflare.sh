#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
cf=./node_modules/.bin/cf
export CF_TELEMETRY_DISABLED=1
unset HOST_PASSWORD
worker=${SOCIALGAME_WORKER_NAME:-socialgame}
secret=.dev.vars
action=${1:-help}

build() {
  npm run build
  mkdir -p dist/cloudflare-assets
  rm -f dist/cloudflare-assets/*.woff2
  cp dist/app.js dist/app.css dist/*.woff2 web/index.html web/game.webmanifest web/mascot.svg web/meme-*.svg dist/cloudflare-assets/
  ./node_modules/.bin/tsc -p cloudflare/tsconfig.json
  "$cf" build
}

ensure_password() {
  if [ ! -f "$secret" ]; then
    (umask 077; set -C; node --input-type=module -e '
      import { randomBytes } from "node:crypto"
      console.log("HOST_PASSWORD=" + randomBytes(24).toString("hex"))
    ' > "$secret")
    printf 'Password host salvata in %s.\n' "$secret"
  fi
  if ! awk '/^HOST_PASSWORD=[a-f0-9]+$/ && length($0) == 62 { found = 1 } END { exit !found }' "$secret"; then
    printf 'Imposta HOST_PASSWORD con 48 caratteri esadecimali minuscoli in %s.\n' "$secret" >&2
    exit 1
  fi
}

case "$action" in
  up)
    build
    ensure_password
    "$cf" deploy --prebuilt --secrets-file "$secret" --no-provision
    ;;
  down)
    printf 'La rimozione di %s elimina le partite attive e la cronologia dei deploy.\n' "$worker"
    "$cf" workers delete "$worker"
    ;;
  check)
    build
    "$cf" deploy --prebuilt --dry-run
    ;;
  dev)
    ensure_password
    build
    shift
    "$cf" dev -- "$@"
    ;;
  login)
    "$cf" auth login
    ;;
  *)
    printf 'Uso: npm run cloudflare -- {up|down|check|dev|login}\n'
    [ "$action" = help ]
    ;;
esac
