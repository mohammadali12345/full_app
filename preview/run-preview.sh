#!/usr/bin/env bash
# FaceShine ADMIN PREVIEW launcher (local only).
# Usage: run-preview.sh db-start|db-stop|seed|build|backend|admin
# Preview state lives outside the repo in $PREVIEW_DIR (database cluster, env file, logins).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
PREVIEW_DIR="${PREVIEW_DIR:-/c/Users/Moham/Desktop/faceshine-admin-preview}"
PG="/c/Program Files/PostgreSQL/15/bin"
export PREVIEW_DIR

load_env() {
  set -a; . "$PREVIEW_DIR/preview.env"; set +a
  [[ "$DATABASE_URL" =~ ^postgresql://preview@127\.0\.0\.1:5434/faceshine_admin_preview ]] \
    || { echo "PREVIEW GUARD: DATABASE_URL is not the preview database" >&2; exit 1; }
}

case "${1:-}" in
  db-start) "$PG/pg_ctl.exe" -D "$(cygpath -w "$PREVIEW_DIR/pgdata")" -l "$(cygpath -w "$PREVIEW_DIR/pg.log")" -w start ;;
  db-stop)  "$PG/pg_ctl.exe" -D "$(cygpath -w "$PREVIEW_DIR/pgdata")" -w stop ;;
  seed)     load_env; node "$HERE/seed.cjs" ;;
  # Compiled into faceshine-backend/build-preview (git-ignored) so node_modules resolve.
  build)    (cd "$REPO/faceshine-backend" && npx tsc --outDir build-preview) ;;
  backend)
    load_env
    # Run from the preview dir so dotenv can never pick up a production .env.
    cd "$PREVIEW_DIR"
    [[ ! -e "$PREVIEW_DIR/.env" ]] || { echo "PREVIEW GUARD: remove $PREVIEW_DIR/.env" >&2; exit 1; }
    exec node -r "$HERE/backend-guard.cjs" "$REPO/faceshine-backend/build-preview/server.js" ;;
  admin)
    cd "$REPO/faceshine-admin"
    exec npx vite --mode preview --host 127.0.0.1 --port 5180 --strictPort ;;
  *) echo "usage: $0 db-start|db-stop|seed|build|backend|admin" >&2; exit 1 ;;
esac
