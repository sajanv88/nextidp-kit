# syntax=docker/dockerfile:1
# Next-Identity Server for the local quickstart, built from a release tag and run with
# `next dev`. The published image is production-only (https + SMTP) and has no seed script.

ARG NODE_IMAGE=node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

FROM ${NODE_IMAGE}

ARG PNPM_VERSION=12.30.1
ARG PNPM_SHA256_AMD64=c59267a416546864ad3a7b9497c3d5b012114a7e944570524b15f71a407bd6ff
ARG PNPM_SHA256_ARM64=b9fb727a2d2c80d114a078b6d9af53b64c789eced10dd948e632128b173cc95b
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
ENV pnpm_config_store_dir=/pnpm/store \
    pnpm_config_manage_package_manager_versions=false \
    NEXT_TELEMETRY_DISABLED=1

ARG IDP_REPO=https://github.com/sajanv88/next-identity-server.git
ARG IDP_REF=v1.9.0
ARG IDP_COMMIT=c7a3167f3ab6da4c1f55476786ef65e52732b136
WORKDIR /idp
RUN set -eux; \
    git clone --quiet --depth 1 --branch "${IDP_REF}" "${IDP_REPO}" .; \
    test "$(git rev-parse HEAD)" = "${IDP_COMMIT}"; \
    rm -rf .git

RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "auth-server..." \
 && pnpm --filter @repo/db build \
 && pnpm --filter auth-server seed:build \
 && pnpm --filter auth-server clients:build

RUN mkdir -p /state && chown -R node:node /state /idp/apps/auth-server
COPY --chmod=755 entrypoint.sh /usr/local/bin/idp-entrypoint

USER node
EXPOSE 3000
ENTRYPOINT ["idp-entrypoint"]
