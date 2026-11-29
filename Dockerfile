# Sotai: collaborative wiki with Postgres content and local or S3 assets.
FROM node:24-alpine AS packages
RUN apk add --no-cache ca-certificates libstdc++ libgcc

# @openuidev/lang-core (ADR 0048) sends install telemetry from its postinstall unless told not to; every stage that
# installs or runs it inherits this from here.
ENV OPENUI_TELEMETRY_DISABLED=1

FROM packages AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.node.json ./
COPY shared ./shared
COPY themes ./themes
COPY web ./web
COPY server ./server
COPY db ./db
# Release name (the release identifier) and Sentry coordinates. Not secrets, so plain build args. When the token below is
# absent (the default) no source maps are made or uploaded and the build is unchanged. See docs/INSTALL.md.
ARG FOLIO_RELEASE=
ARG SENTRY_ORG=
ARG SENTRY_PROJECT=
ARG SENTRY_URL=
# The auth token is a BuildKit secret (`--secret id=sentry_auth_token,src=<file>`): it exists only while this one
# command runs and is never written to an image layer. Source maps are deleted from web/dist after the upload.
RUN --mount=type=secret,id=sentry_auth_token \
    if [ -s /run/secrets/sentry_auth_token ]; then export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token)"; fi; \
    npm run build

FROM packages AS production-packages
WORKDIR /app
COPY package.json package-lock.json ./
# --legacy-peer-deps: Better Auth declares optional peers (vitest, react, react-dom) for its test
# and React client entry points, which the server never loads. Because the root lists them as
# devDependencies, npm marks them devOptional and --omit=dev alone keeps them, pulling vitest,
# vite and rolldown into the runtime. Today the flag removes only packages that Better Auth's
# optional peers bring in; a new required peer of a server package must be a direct dependency.
RUN npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund

FROM node:24-alpine
# ADR 0048: no OpenUI telemetry at runtime either (it is opt-in there; this makes the choice explicit).
ENV OPENUI_TELEMETRY_DISABLED=1
# Chromium and fonts serve PDF export. gcompat and libgcc load Cursor SDK addons.
RUN apk add --no-cache ca-certificates tini chromium font-noto gcompat libgcc tesseract-ocr tesseract-ocr-data-eng poppler-utils
WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=production-packages /app/node_modules ./node_modules
COPY tsconfig.json tsconfig.node.json ./
COPY shared ./shared
COPY themes ./themes
COPY server ./server
# Guard: the SDK's native parts must load in THIS image. Without it an image
# that cannot start the assistant builds, boots and passes /api/health — the
# failure surfaces on a user's first Sotai AI run. Keyless and offline (see the
# header of the script); fails the build with the library error, on any arch.
RUN node server/assistant/nativeCheck.mjs --sdk
COPY db ./db
COPY --from=build /app/web/dist ./web/dist

# The build's release name, reported to Sentry when SENTRY_DSN is set (server/sentry.ts); harmless otherwise.
ARG FOLIO_RELEASE=
ENV FOLIO_RELEASE=$FOLIO_RELEASE
ENV NODE_ENV=production
ENV PORT=4870
# An explicit path instead of pdf.ts's fallback search: alpine's chromium
# package puts the binary exactly here; if it ever moves, export must fail
# with a clear "no chromium executable" rather than silently pick another.
ENV CHROMIUM_PATH=/usr/bin/chromium
VOLUME /app/data
EXPOSE 4870

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "--import", "tsx", "server/index.ts"]
