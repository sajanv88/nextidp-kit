#!/bin/sh
# Starts the quickstart's auth server: migrations, a demo user, a demo MCP client, then
# `next dev`. Safe to run again: everything is created once and kept in the database and in
# /state (a volume). `docker compose down -v` starts over.
set -eu

STATE=/state
SERVER=/idp/apps/auth-server

# A random value, made on the first start and kept in /state: nothing secret is in the repo.
generated() {
  file="$STATE/$1"
  if [ ! -s "$file" ]; then
    node -e "process.stdout.write(require('node:crypto').randomBytes($2).toString('base64url'))" >"$file"
  fi
  cat "$file"
}

BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$(generated better-auth-secret 32)}"
SEED_ADMIN_PASSWORD="${DEMO_USER_PASSWORD:-$(generated demo-user-password 12)}"
SEED_ADMIN_EMAIL="${DEMO_USER_EMAIL:-admin@localtest.me}"
PROVISION_ADMIN_EMAIL="$SEED_ADMIN_EMAIL"
export BETTER_AUTH_SECRET SEED_ADMIN_PASSWORD SEED_ADMIN_EMAIL PROVISION_ADMIN_EMAIL

echo "idp: migrating the database"
node /idp/packages/db/dist/migrate.mjs

cd "$SERVER"

echo "idp: seeding the demo user"
# Its output names the example apps' clients too, with secrets: kept in /state, not the log.
if ! node dist/seed.mjs >"$STATE/seed.log" 2>&1; then
  cat "$STATE/seed.log" >&2
  exit 1
fi

# The demo MCP client, for MCP clients that don't register themselves (Claude Code with
# --client-id, MCP Inspector's "Client ID" field) and for `pnpm smoke`. Its secret is shown
# once, when it's created, so it's kept in /state.
if [ ! -s "$STATE/demo-client.env" ]; then
  echo "idp: provisioning the demo MCP client"
  cat >"$STATE/clients.json" <<EOF
{
  "clients": [
    {
      "type": "web",
      "name": "Demo MCP client",
      "redirectUris": [${DEMO_CLIENT_REDIRECT_URIS}],
      "scopes": [${DEMO_CLIENT_SCOPES}],
      "resources": ["${MCP_RESOURCE}"]
    }
  ]
}
EOF
  node dist/provision-clients.mjs "$STATE/clients.json" >"$STATE/provision.log" 2>&1 || {
    cat "$STATE/provision.log" >&2
    exit 1
  }
  id=$(sed -n 's/.*(client ID \(.*\))$/\1/p' "$STATE/provision.log" | head -n 1)
  secret=$(sed -n 's/.*shown only now: //p' "$STATE/provision.log" | head -n 1)
  if [ -z "$id" ] || [ -z "$secret" ]; then
    echo "idp: the demo MCP client exists but its secret is lost; run 'docker compose down -v' to start over" >&2
    cat "$STATE/provision.log" >&2
    exit 1
  fi
  printf 'DEMO_CLIENT_ID=%s\nDEMO_CLIENT_SECRET=%s\n' "$id" "$secret" >"$STATE/demo-client.env"
fi
. "$STATE/demo-client.env"

cat <<EOF

  ================================================================================
  Next-Identity Server   ${BETTER_AUTH_URL}
  MCP server (resource)  ${MCP_RESOURCE}

  Demo user              ${SEED_ADMIN_EMAIL}
  Password               ${SEED_ADMIN_PASSWORD}

  Demo MCP client        ${DEMO_CLIENT_ID}
  Client secret          ${DEMO_CLIENT_SECRET}

  Connect Claude Code (it registers itself):
    claude mcp add --transport http orders ${MCP_RESOURCE}
  ================================================================================

EOF

echo "idp: starting the auth server (next dev: the first page takes a while to compile)"
exec node_modules/.bin/next dev --port 3000 --hostname 0.0.0.0
