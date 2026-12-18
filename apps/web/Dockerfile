# Wazifati AI web dashboard — Next.js standalone output, non-root, ~150 MB image.
# Build:  docker build -t wazifati-web apps/web
# Run:    docker run -p 3000:3000 -e API_ORIGIN=http://api:8000 wazifati-web
# Behind Caddy (infrastructure/caddy/Caddyfile) /api/* goes straight to FastAPI and API_ORIGIN is only a fallback.
# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && mkdir -p public

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S -g 10001 web && adduser -S -u 10001 -G web web
COPY --from=build --chown=web:web /app/.next/standalone ./
COPY --from=build --chown=web:web /app/.next/static ./.next/static
COPY --from=build --chown=web:web /app/public ./public
USER web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO- http://127.0.0.1:3000/onboarding >/dev/null || exit 1
CMD ["node", "server.js"]
