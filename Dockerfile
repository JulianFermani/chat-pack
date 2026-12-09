# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS dependency-manifests
WORKDIR /manifests
COPY package.json package-lock.json ./
# Release version bumps do not change the dependency tree.
RUN node <<'NODE'
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const lockfile = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));

manifest.version = lockfile.version = lockfile.packages[''].version = '0.0.0';

fs.writeFileSync('package.json', JSON.stringify(manifest));
fs.writeFileSync('package-lock.json', JSON.stringify(lockfile));
NODE

FROM node:24-bookworm-slim AS dependencies
WORKDIR /usr/src/app
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY --from=dependency-manifests /manifests/package.json /manifests/package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY nest-cli.json tsconfig*.json ./
COPY config/configuration.ts config/
COPY src src/
RUN npm run build

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev

FROM node:24-bookworm-slim AS production
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates chromium ffmpeg fonts-liberation fonts-noto-color-emoji python3-venv \
    && python3 -m venv /opt/yt-dlp \
    && /opt/yt-dlp/bin/pip install --no-cache-dir "yt-dlp[default,curl-cffi]" \
    && ln -s /opt/yt-dlp/bin/yt-dlp /usr/local/bin/yt-dlp \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /usr/src/app
COPY --link --from=production-dependencies /usr/src/app/node_modules node_modules/
COPY --link --from=build /usr/src/app/dist dist/
EXPOSE 3000
CMD ["node", "dist/src/main"]
