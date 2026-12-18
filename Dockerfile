# syntax=docker/dockerfile:1
# RepoIntel — production image for Cloudflare Containers / managed Node hosting.
# NOTE: not built in the dev sandbox (no docker daemon available) —
#       validate `docker build .` before production use.
#
# Image must NOT contain .env / secrets. Runtime configuration is supplied
# at `docker run -e` time by the orchestration layer (containers get real env).

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# DATABASE_URL is only needed so `next build` can collect page data; the real
# runtime URL is injected by the orchestration layer when the container starts.
# NODE_OPTIONS caps the heap so the build fits on small self-hosted machines.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build NODE_OPTIONS=--max-old-space-size=2048 npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

# Python + git + pinned gitingest for the code-tree bridge.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pip git ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN python3 -m pip install --break-system-packages --no-cache-dir gitingest==0.3.1

# Copy ONLY the standalone runtime essentials (the standalone dir itself
# contains repo-root files such as .env — excluded deliberately).
COPY --from=builder /app/.next/standalone/server.js ./server.js
COPY --from=builder /app/.next/standalone/node_modules ./node_modules
COPY --from=builder /app/.next/standalone/.next ./.next
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/scripts ./scripts

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>{process.exit(r.ok?0:1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
