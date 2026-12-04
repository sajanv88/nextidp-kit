# syntax=docker/dockerfile:1
#
# NestJS image for apps/api.
# Build from the repo root:
#   docker build -f apps/api/Dockerfile -t nextidpkit-api .

# Node, pinned by exact version and multi-arch index digest. Shared by every stage.
ARG NODE_IMAGE=node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216

# ---- base: Node + pnpm (release binary, checksum-verified; no npm, no Corepack) ----
FROM ${NODE_IMAGE} AS base
# Keep PNPM_VERSION equal to "packageManager" in the root package.json. Checksums are the
# GitHub release assets pnpm-linux-{x64,arm64}-musl.tar.gz:
#   gh release view v<version> --repo pnpm/pnpm --json assets
ARG PNPM_VERSION=12.18.0
ARG PNPM_SHA256_AMD64=faaed5856527e4f1e8d5e16edf797c6e643cbe1521e3d15e2d791e8295489fb1
ARG PNPM_SHA256_ARM64=86c80eb744b1ff41ca7400bb1f8ca5fb522b2101da39ac93bd45f3bc652e5cfb
ARG TARGETARCH
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) arch=x64; sha="${PNPM_SHA256_AMD64}" ;; \
      arm64) arch=arm64; sha="${PNPM_SHA256_ARM64}" ;; \
      *) echo "unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    wget -qO /tmp/pnpm.tar.gz "https://github.com/pnpm/pnpm/releases/download/v${PNPM_VERSION}/pnpm-linux-${arch}-musl.tar.gz"; \
    echo "${sha}  /tmp/pnpm.tar.gz" | sha256sum -c -; \
    mkdir -p /opt/pnpm; \
    tar -xzf /tmp/pnpm.tar.gz -C /opt/pnpm; \
    rm /tmp/pnpm.tar.gz; \
    ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm; \
    pnpm --version
ENV pnpm_config_store_dir=/pnpm/store
WORKDIR /repo

# ---- deps: download every package in the lockfile; reused until the lockfile changes ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch

# ---- builder: build contracts and api, then collect api with production deps only ----
FROM deps AS builder
COPY . .
# `pnpm deploy` writes /prod/api with its own node_modules, where @nextidpkit/contracts is a
# copy (including its dist/) rather than a link into packages/. It isn't --offline: its
# supply-chain policy check reads package metadata from the registry.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --filter "api..." \
 && pnpm --filter "api..." run build \
 && pnpm --filter api deploy --prod /prod/api

# ---- runner: compiled JS and production node_modules only, non-root ----
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    PORT=3001
WORKDIR /app
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs -H -s /sbin/nologin nestjs
# Files stay root-owned; the API writes nothing to disk, so the root filesystem can be read-only.
COPY --from=builder /prod/api/package.json ./package.json
COPY --from=builder /prod/api/node_modules ./node_modules
COPY --from=builder /prod/api/dist ./dist
LABEL org.opencontainers.image.title="nextidpkit-api" \
      org.opencontainers.image.licenses="UNLICENSED"
USER 1001:1001
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/api" || exit 1
CMD ["node", "dist/main.js"]
