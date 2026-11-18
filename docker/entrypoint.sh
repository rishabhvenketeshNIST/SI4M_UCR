#!/bin/sh
# Container entrypoint: apply migrations, optionally seed, start the server.
set -eu

echo "[ucr] database: ${DATABASE_URL}"
npx prisma migrate deploy

if [ "${SEED_SYNTHETIC:-false}" = "true" ]; then
  COUNT=$(node -e '
    const { PrismaClient } = require("@prisma/client");
    const p = new PrismaClient();
    p.useCase.count().then((n) => { console.log(n); return p.$disconnect(); });
  ')
  if [ "$COUNT" = "0" ]; then
    echo "[ucr] empty database and SEED_SYNTHETIC=true: loading the 200 synthetic use cases (computes embeddings; first run downloads the model)"
    npx tsx prisma/seed.ts
  else
    echo "[ucr] database already has ${COUNT} use cases; skipping seed"
  fi
fi

if [ -z "${ADMIN_EMAIL:-}" ]; then
  echo "[ucr] warning: ADMIN_EMAIL is not set — no account can become the administrator. Set it to the email you will sign up with."
fi
if [ -z "${RCHAT_API_KEY:-}" ] && [ "${LLM_PROVIDER:-}" != "ollama" ]; then
  echo "[ucr] note: RCHAT_API_KEY is not set — contribution-package drafting is disabled (everything else works)."
fi

echo "[ucr] starting on port ${PORT:-3000}"
exec npx next start -p "${PORT:-3000}" -H "${HOSTNAME:-0.0.0.0}"
