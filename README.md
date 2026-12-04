# nextidp-kit

An MCP server protected by [Next-Identity Server](https://github.com/sajanv88/next-identity-server), in one `docker compose up`. MCP clients (Claude Code, MCP Inspector) find the auth server on their own, sign you in, and call the tools with an access token that only this server accepts.

- **`apps/api`**: a NestJS MCP server (Streamable HTTP) guarded by [`nextidp/nestjs`](https://www.npmjs.com/package/nextidp). Two tools, `list_orders` (`orders:read`) and `create_order` (`orders:write`), plus the same orders as a REST API.
- **`compose.yaml`**: Postgres, the auth server, and the MCP server, with a demo user and a demo MCP client created on first start.

## Quickstart

Requirements: Docker with Compose. Node.js 26 and pnpm 12 only for the tests.

```sh
docker compose up --build -d
docker compose logs idp        # the demo user, its password and the demo MCP client
```

| What | Where |
| --- | --- |
| Auth server (issuer) | http://auth.localtest.me:3000 |
| MCP server | http://mcp.localtest.me:3001/mcp |
| Its protected resource metadata (RFC 9728) | http://mcp.localtest.me:3001/.well-known/oauth-protected-resource/mcp |

`*.localtest.me` resolves to 127.0.0.1, so no hosts file is needed. Then add the server to an MCP client:

```sh
claude mcp add --transport http orders http://mcp.localtest.me:3001/mcp
```

The first call gets a 401 that names the metadata; the client registers itself with the auth server, opens the browser to sign in, and asks you to allow `orders:read`.

`docker compose down -v` removes everything, the demo user and client included; the next start makes new ones.

> The quickstart is for your machine only: plain http, generated secrets, and the auth server in development mode. It builds the auth server from its `v1.3.2` tag, because the published image (`ghcr.io/sajanv88/auth-server`) runs in production mode only (https and SMTP required) and has no seed script. Use that image and its Helm chart for a real deployment.

## How the MCP server is protected

| File | What it does |
| --- | --- |
| [`apps/api/src/app.module.ts`](apps/api/src/app.module.ts) | `IdpModule.forRoot()`: every route needs a valid bearer token unless it's `@Public()`. |
| [`apps/api/src/auth/auth.config.ts`](apps/api/src/auth/auth.config.ts) | The scopes, and `resourceMetadata`, which makes every 401 and 403 name the metadata. |
| [`apps/api/src/auth/resource-metadata.controller.ts`](apps/api/src/auth/resource-metadata.controller.ts) | Serves `/.well-known/oauth-protected-resource/mcp` (`nextidp/nestjs` has no route for it). |
| [`apps/api/src/mcp/mcp.controller.ts`](apps/api/src/mcp/mcp.controller.ts) | `POST /mcp`, `@Scopes("orders:read")`; a tool that needs more scopes gets a 403 asking for them. |
| [`apps/api/src/mcp/orders.tools.ts`](apps/api/src/mcp/orders.tools.ts) | The tools and the scopes each one needs. |
| [`apps/api/src/app.setup.ts`](apps/api/src/app.setup.ts) | Keeps `/mcp` and the metadata out of the `api` prefix. |

The MCP server needs two settings, and the auth server must list the same URI:

| MCP server (`apps/api`) | Auth server | Quickstart value |
| --- | --- | --- |
| `IDP_ISSUER` | `BETTER_AUTH_URL` | `http://auth.localtest.me:3000` |
| `IDP_AUDIENCE` | `OAUTH_RESOURCES` (with `mcp` after the URI) | `http://mcp.localtest.me:3001/mcp` |
| the scopes in `auth.config.ts` | `OAUTH_API_SCOPES` | `orders:read,orders:write` |

The two URIs are compared as strings: a trailing slash or another port means a different API, and every token is refused with 401.

`nextidp` refuses an `http` issuer when `NODE_ENV=production`, so the quickstart runs the MCP server with `NODE_ENV=development`.

## Tests

```sh
pnpm install
pnpm --filter @nextidpkit/contracts build
pnpm --filter api test:e2e     # against a local test issuer, no Docker needed
pnpm --filter api test:smoke   # against the running quickstart, with a real token
```

The e2e suite checks every refusal an MCP client can get: no token (401 naming the metadata), a token for another API, an expired or foreign one (401), a missing scope (403). The smoke suite signs in as the demo user, consents, exchanges the code for a token (PKCE, RFC 8707 `resource`) and calls the tools.

## Layout

```
apps/api/            the MCP server (NestJS 12)
packages/contracts/  Zod schemas shared by the tools and the REST API
docker/idp/          the quickstart's auth server image and entrypoint
compose.yaml         the quickstart
```

Dependency versions live once, in the `catalog` of `pnpm-workspace.yaml`; packages refer to them as `"catalog:"`.

## Author

[sajanv88](https://github.com/sajanv88)
