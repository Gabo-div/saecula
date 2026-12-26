FROM oven/bun:1.3.14 AS bun

FROM node:24-slim AS build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /src
COPY package.json bun.lock ./
COPY patches patches
COPY packages packages
COPY apps/back/package.json apps/back/
COPY apps/cli/package.json apps/cli/
COPY apps/mobile/package.json apps/mobile/
COPY apps/thesis/package.json apps/thesis/
COPY apps/web/package.json apps/web/
# The only script of its own sets up the git hooks.
RUN bun install --frozen-lockfile --ignore-scripts --filter saecula-web
COPY apps/mobile/assets apps/mobile/assets
COPY apps/web apps/web
ARG NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_GOOGLE_CLIENT_ID
RUN cd apps/web && node_modules/.bin/next build

FROM node:24-slim
ENV NODE_ENV=production HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /src/apps/web/.next/standalone ./
COPY --from=build /src/apps/web/.next/static apps/web/.next/static
COPY --from=build /src/apps/web/public apps/web/public
USER node
CMD ["node", "apps/web/server.js"]
