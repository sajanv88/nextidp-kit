# syntax=docker/dockerfile:1
#
# Next-Identity Server for the quickstart: built from a pinned release tag and run the way its
# own end-to-end suite runs it (`next dev`, plain http, emails printed to the log).
#
# Why not the published image (ghcr.io/sajanv88/auth-server)? It is production-only: its
# server.js sets NODE_ENV=production, which makes the auth server require https for its own URL
# and every resource, and SMTP for email; and it ships the migrator but not the seed or the
# client provisioning scripts. Use the published image and its Helm chart for anything real.
#
#   docker compose build idp

# Node, pinned by exact version and multi-arch index digest (as apps/api/Dockerfile).
ARG NODE_IMAGE=node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216

FROM ${NODE_IMAGE}

# pnpm: the release binary, checksum-verified (no npm, no Corepack). The same version and
# checksums as apps/api/Dockerfile.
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
    apk add --no-cache git
# Use this pnpm, not the one the repo's packageManager names: no download at run time.
ENV pnpm_config_store_dir=/pnpm/store \
    pnpm_config_manage_package_manager_versions=false \
    NEXT_TELEMETRY_DISABLED=1

# The auth server's source, at a release tag, checked against the commit it must point to.
ARG IDP_REPO=https://github.com/sajanv88/next-identity-server.git
ARG IDP_REF=v1.3.2
ARG IDP_COMMIT=60681fc5ffe2cdeb3c3b604801fe5e70a58f5811
WORKDIR /idp
RUN set -eux; \
    git clone --quiet --depth 1 --branch "${IDP_REF}" "${IDP_REPO}" .; \
    test "$(git rev-parse HEAD)" = "${IDP_COMMIT}"; \
    rm -rf .git

# The auth server and its workspace packages only, then the three scripts the entrypoint runs:
# the migrator, the seed (an admin and the example clients) and client provisioning.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "auth-server..." \
 && pnpm --filter @repo/db build \
 && pnpm --filter auth-server seed:build \
 && pnpm --filter auth-server clients:build

# `next dev` writes .next; the quickstart's generated secrets live in /state (a volume).
RUN mkdir -p /state && chown -R node:node /state /idp/apps/auth-server
COPY --chmod=755 entrypoint.sh /usr/local/bin/idp-entrypoint

USER node
EXPOSE 3000
ENTRYPOINT ["idp-entrypoint"]
