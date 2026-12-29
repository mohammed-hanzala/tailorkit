# Debian rather than Alpine, because Playwright's Chromium needs glibc.
FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@10.10.0
WORKDIR /app
COPY package.json pnpm-lock.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN pnpm install --prod --frozen-lockfile
# Installs the Chromium build that matches the Playwright version, plus the system libraries and fonts it needs.
RUN pnpm exec playwright install --with-deps --only-shell chromium && rm -rf /var/lib/apt/lists/*

# Read while the app runs: templates and their fonts, the example profile, migrations and maintenance scripts.
COPY next.config.ts tsconfig.json ./
COPY public ./public
COPY samples ./samples
COPY drizzle ./drizzle
COPY scripts ./scripts
COPY src ./src
COPY --from=build --chown=node:node /app/.next ./.next

USER node
# Render sets PORT itself. This is only the default elsewhere.
ENV PORT=3000
EXPOSE 3000

# Refuses to start without a database server, since data stored in the container is lost on every deploy.
CMD ["sh", "-c", ": \"${DATABASE_URL:?is not set. Set it to a Postgres connection string.}\" && node scripts/migrate.ts && exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0"]
