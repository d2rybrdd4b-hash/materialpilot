# MaterialPilot – Produktions-Image (Next.js-Server + SQLite).
# Build:  docker build -t materialpilot .
# Start:  docker run -p 3000:3000 -v materialpilot-data:/app/data materialpilot
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# better-sqlite3 bringt vorkompilierte Treiber mit (prebuilds/); Install-Skripte würden unnötig kompilieren.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_PATH=/app/data/materialpilot.sqlite \
    RESEARCH_FETCH_ENABLED=false
COPY --from=build /app/package.json /app/next.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
VOLUME ["/app/data"]
EXPOSE 3000
# Die Datenbank wird beim ersten Zugriff automatisch angelegt und migriert.
CMD ["sh", "-c", "exec node_modules/.bin/next start -p ${PORT} -H ${HOSTNAME}"]
