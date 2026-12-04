# syntax=docker/dockerfile:1
#
# Next.js standalone image for apps/web.
# Build from the repo root:
#   docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:3001 -t ragapp-web .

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
ENV pnpm_config_store_dir=/pnpm/store \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

# ---- deps: download every package in the lockfile; reused until the lockfile changes ----
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm fetch

# ---- builder: link web and its workspace dependencies offline, then build them ----
FROM deps AS builder
COPY . .
# The /api/* rewrite in next.config.ts is resolved at build time, so API_URL is a build
# argument. The default is the api service in compose.yaml.
ARG API_URL=http://api:3001
ENV API_URL=${API_URL}
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline --filter "web..." \
 && pnpm --filter "web..." run build

# ---- runner: the standalone server only, non-root ----
FROM ${NODE_IMAGE} AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs -H -s /sbin/nologin nextjs
# Files stay root-owned, so the app can't change its own code. Only .next/cache is
# writable; mount a tmpfs or emptyDir there to run with a read-only root filesystem.
COPY --from=builder /repo/apps/web/.next/standalone ./
COPY --from=builder /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /repo/apps/web/public ./apps/web/public
RUN mkdir -p apps/web/.next/cache && chown 1001:1001 apps/web/.next/cache
LABEL org.opencontainers.image.title="ragapp-web" \
      org.opencontainers.image.licenses="UNLICENSED"
USER 1001:1001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
    CMD wget -qO /dev/null http://127.0.0.1:3000/ || exit 1
CMD ["node", "apps/web/server.js"]
