# syntax=docker/dockerfile:1

# ---- Build stage ------------------------------------------------------------
# node:22-slim is current LTS and inside better-sqlite3@12's supported range
# ("20.x || 22.x || 23.x || 24.x || 25.x || 26.x"), so the dependency stays on
# ^12 and the image no longer needs an unvetted bleeding-edge Node.
FROM node:22-slim AS builder
WORKDIR /app

# better-sqlite3 ships prebuilt binaries, but keep a toolchain available so the
# build still succeeds if it has to compile from source for this platform
RUN apt-get update && apt-get install -y --no-install-recommends \
        python3 \
        make \
        g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Runtime stage ----------------------------------------------------------
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# `output: 'standalone'` emits a minimal server plus only the node_modules Next
# traced (including the better-sqlite3 native addon), so no npm install here
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/scripts ./scripts

# The data volume mounts here; the app writes the SQLite file as the node user
RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 3000

# No `|| true`: init-db.mjs exits non-zero on failure, so a broken schema stops
# the container with the error visible in logs instead of silently serving 500s
CMD ["sh", "-c", "node ./scripts/init-db.mjs && node server.js"]
