#!/usr/bin/env bash
#
# Single documented startup command.
#   1. Installs declared dependencies.
#   2. Initializes demo data (only if the database is empty).
#   3. Builds the React frontend.
#   4. Starts the complete app (API + static frontend).
#
# Usage:  ./start.sh            (defaults: DB_PATH=data/app.db, PORT=3000)
#         PORT=4000 ./start.sh
#
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "error: Node.js (>=18) is required but was not found on PATH." >&2
  exit 1
fi

echo "==> Installing dependencies"
npm install --no-audit --no-fund

echo "==> Initializing demo data (${DB_PATH:-data/app.db})"
npm run seed

echo "==> Building frontend"
npm run build

echo "==> Starting server on port ${PORT:-3000}"
exec npm start
