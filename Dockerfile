# Afterparty server + built web app. Build: docker build -t afterparty .
# Optional LibreOffice for PPTX import: docker build --build-arg WITH_LIBREOFFICE=1 -t afterparty .

# ---- build stage: install all workspace deps and build the web app ----
FROM node:22-slim AS build
ENV CI=true
WORKDIR /app
RUN corepack enable
# Manifests first so the dependency layer is cached until a package.json changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
COPY modes ./modes
COPY docs ./docs
COPY .claude/skills ./.claude/skills
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @afterparty/web build

# ---- runtime stage ----
FROM node:22-slim AS runtime
LABEL org.opencontainers.image.source="https://github.com/Lauruin/afterparty" \
      org.opencontainers.image.licenses="Apache-2.0"
ARG WITH_LIBREOFFICE=0
ENV NODE_ENV=production \
    PORT=2567 \
    CONTENT_DIR=/data/content \
    MODELS_DIR=/data/models \
    AFTERPARTY_OCR_DIR=/data/ocr \
    WEB_DIST_DIR=/app/apps/web/dist
RUN if [ "$WITH_LIBREOFFICE" = "1" ]; then \
      apt-get update \
      && apt-get install -y --no-install-recommends libreoffice-impress fonts-dejavu-core \
      && rm -rf /var/lib/apt/lists/*; \
    fi
WORKDIR /app
# The server runs from TypeScript sources (tsx), so the workspace and its node_modules are kept.
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /data/content/packs /data/content/sessions /data/models /data/ocr \
 && chown -R node:node /data
USER node
VOLUME ["/data/content", "/data/models"]
EXPOSE 2567
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||2567)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# tsx directly (not pnpm): no corepack download at start-up, signals reach node
CMD ["node_modules/.bin/tsx", "apps/server/src/index.ts"]
