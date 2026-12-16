# syntax=docker/dockerfile:1
FROM node:24.23.0-bookworm-slim AS dependencies

ENV COREPACK_HOME=/opt/corepack
WORKDIR /opt/night

RUN apt-get update \
    && apt-get install --no-install-recommends -y g++ make python3 \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable \
    && corepack install --global pnpm@10.17.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/server/package.json apps/server/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY packages/shared/package.json packages/shared/package.json

ENV npm_config_nodedir=/usr/local
RUN --mount=type=cache,target=/opt/pnpm-store \
    pnpm --filter '@night/server...' install --prod --frozen-lockfile --store-dir /opt/pnpm-store

FROM node:24.23.0-bookworm-slim AS runtime

ENV COREPACK_HOME=/opt/corepack \
    COREPACK_ENABLE_NETWORK=0 \
    NODE_ENV=production
WORKDIR /opt/night

RUN corepack enable && install -d -o node -g node /data
COPY --from=dependencies /opt/corepack /opt/corepack
COPY --from=dependencies /opt/night /opt/night
COPY apps/server/migrations apps/server/migrations
COPY apps/server/src apps/server/src
COPY apps/server/monitor apps/server/monitor
COPY apps/server/tsconfig.json apps/server/tsconfig.json
COPY packages/shared/src packages/shared/src
USER node
EXPOSE 3000
CMD ["pnpm", "--filter", "@night/server", "start"]
