# fullstack-template-ts

A TypeScript full-stack template: a **Next.js** front end and a **NestJS** API in one pnpm monorepo.

- **One origin for the browser.** The browser only talks to Next.js. Next.js forwards `/api/*` to NestJS, so the app needs no CORS setup, and cookies stay first-party.
- **Shared request schemas.** `@ragapp/contracts` defines each request and response once, with Zod. NestJS validates request bodies with these schemas, and Next.js uses the same schemas and types.

Based on the NestJS recipe [Next.js](https://docs.nestjs.com/recipes/nextjs), adapted for pnpm workspaces and catalogs.

## Layout

```
apps/
  web/          Next.js 16 (App Router). The entry point for the browser.
  api/          NestJS 12. Every route is under /api.
packages/
  contracts/    @ragapp/contracts: Zod schemas and inferred types, compiled to dist/
pnpm-workspace.yaml   workspace packages, dependency catalog, allowed build scripts
```

## How a request flows

```
browser ──► web (:3000) ──/api/*──► api (:3001)
              │ pages, RSC              │ StandardSchemaValidationPipe
              └── @ragapp/contracts ────┘ validates against the same schema
```

- `apps/web/next.config.ts` has a **fallback rewrite**: a request to `/api/:path*` that no Next.js route matches goes to `${API_URL}/api/:path*`. Cookies, raw bodies, server-sent events and WebSockets pass through unchanged.
- The proxy accepts bodies up to `100mb` and waits up to `120s` for a response (`experimental.proxyClientMaxBodySize` and `experimental.proxyTimeout`). Raise these if, for example, a language model takes longer to start responding.
- `apps/api/src/main.ts` sets the global prefix `api` and registers `StandardSchemaValidationPipe` for every route. A controller names its schema directly:

```ts
import { createOrderSchema, type CreateOrderInput } from '@ragapp/contracts';

@Post()
create(@Body({ schema: createOrderSchema }) input: CreateOrderInput) { … }
```

## Requirements

- Node.js 26
- pnpm 12. The root `package.json` sets `packageManager` to `pnpm@12.18.0`, and pnpm switches to that version automatically.

## Getting started

```sh
pnpm install
echo "API_URL=http://localhost:3001" > apps/web/.env.local
pnpm dev
```

Open http://localhost:3000. A request to `/api/...` reaches NestJS on port 3001.

## Scripts (run from the repo root)

| Command      | What it does                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------ |
| `pnpm dev`   | Builds `contracts` once, then runs `tsc --watch`, `nest start --watch` and `next dev` together.  |
| `pnpm build` | Builds every package in dependency order: `contracts`, then `api` and `web`.                    |

To run a script in one package, use `pnpm --filter <name> <script>`, for example `pnpm --filter api test`.

> `nest start --watch` only watches the API's own source. After you change `contracts`, restart the API.

## Environment variables

| Variable  | Used by | Notes                                                                                     |
| --------- | ------- | ----------------------------------------------------------------------------------------- |
| `API_URL` | web     | Where `/api/*` is forwarded. Set it at `next build` time as well as at runtime.          |
| `PORT`    | api     | The port NestJS listens on. Defaults to `3001`.                                           |

## Docker

Each app has its own image, and `compose.yaml` runs both. Like the dev setup, the browser reaches only `web`, and `web` forwards `/api/*` to `api` over the compose network. `api` publishes no port of its own.

```sh
docker compose up --build
# open http://localhost:3000
```

To build one image on its own, run `docker build` from the repo root:

```sh
docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:3001 -t ragapp-web .
docker build -f apps/api/Dockerfile -t ragapp-api .
```

| Image      | Contents                                                      | Port |
| ---------- | ------------------------------------------------------------- | ---- |
| ragapp-web | The Next.js standalone server (`output: "standalone"`), `.next/static` and `public` | 3000 |
| ragapp-api | `dist/` and production `node_modules`, made by `pnpm deploy`. `@ragapp/contracts` is copied in, not linked. | 3001 |

- **`API_URL` is a build argument of the web image.** Next.js resolves the `/api/*` rewrite at build time, so you must rebuild the web image to point it at a different API.
- **Both images run as uid 1001 and work with a read-only root filesystem.** The web image needs one writable path, `/app/apps/web/.next/cache`. `compose.yaml` mounts a tmpfs there.
- **Each image has a `HEALTHCHECK`.** `web` checks `/` and `api` checks `/api`. Compose starts `web` once `api` is healthy.
- **The Node image is pinned** by version and digest, and pnpm is downloaded from its GitHub release and verified by SHA-256. When you change `packageManager`, update `PNPM_VERSION` and both checksums in each Dockerfile.

## Shared contracts

`packages/contracts/src/index.ts` exports Zod schemas and their `z.infer` types. Each app depends on the package through the workspace, not through npm:

```json
"@ragapp/contracts": "workspace:*"
```

The package is ESM and compiles to `dist/`, so it must be built before the apps. `pnpm dev` and `pnpm build` do this for you.

To add a contract, export the schema and its type from `src/index.ts`. Then use the schema in a Nest controller (`@Body({ schema })`) and the type in the web app.

## Dependencies: the pnpm catalog

Every external version is set once, in `pnpm-workspace.yaml`:

```yaml
catalog:
  next: 16.4.6
  zod: ^4.0.0
```

Packages refer to the catalog instead of repeating a version:

```json
"next": "catalog:"
```

To add or upgrade a dependency:

1. Add or change its line under `catalog:`.
2. Reference it as `"catalog:"` in each `package.json` that uses it.
3. Run `pnpm install`, then commit `pnpm-workspace.yaml`, the changed `package.json` files and `pnpm-lock.yaml` together.

Keep pnpm settings in `pnpm-workspace.yaml`. Don't put them in `.npmrc`, and don't add another `pnpm-workspace.yaml` inside an app: a nested one splits the monorepo.

## Author

[sajanv88](https://github.com/sajanv88)
