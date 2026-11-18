# AI4M Use Case Repository — production image.
#
#   docker compose up --build          (reads .env for the API key etc.)
#   docker build -t ucr . && docker run -p 3000:3000 -e RCHAT_API_KEY=... -v ucr-data:/data ucr
#
# The SQLite database lives in /data and the embedding model cache in
# /app/.cache; both are declared as volumes so they survive container
# replacement. Migrations run on every start; the synthetic demonstration
# data is seeded only when SEED_SYNTHETIC=true and the database is empty.

# ---- build stage -----------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# DATABASE_URL is only needed so Prisma's config loads during the build.
ENV DATABASE_URL="file:/tmp/build.db"
RUN npx next build

# ---- runtime stage ---------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl curl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL="file:/data/ucr.db" \
    EMBEDDING_CACHE_DIR=/app/.cache \
    COOKIE_SECURE=false

# Runtime needs: the compiled app, the dependency tree (Next, Prisma client +
# CLI, the embedding runtime, tsx for the optional seed) and the sources the
# seed script imports.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY --from=build /app/package.json /app/next.config.ts /app/tsconfig.json ./
COPY docker/entrypoint.sh /usr/local/bin/ucr-entrypoint
RUN chmod +x /usr/local/bin/ucr-entrypoint \
    && mkdir -p /data /app/.cache \
    && chown -R node:node /data /app

USER node
VOLUME ["/data", "/app/.cache"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 CMD curl -fsS http://localhost:3000/ > /dev/null || exit 1
ENTRYPOINT ["ucr-entrypoint"]
