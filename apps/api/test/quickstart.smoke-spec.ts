// The quickstart, end to end, against the real auth server: `docker compose up` first, then
// `pnpm --filter api test:smoke`. It does what an MCP client does, with the demo MCP client:
// a call without a token, the metadata, signing in as the demo user, consent, the code for a
// token (PKCE, RFC 8707 resource), then the tools.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const MCP = process.env.SMOKE_MCP_URL ?? 'http://mcp.localtest.me:3001/mcp';
const REDIRECT_URI = 'http://localhost:33418/callback';

type Demo = {
  clientId: string;
  clientSecret: string;
  email: string;
  password: string;
};

/** The demo user and client the auth server's container generated on its first start. */
function demo(): Demo {
  const read = (file: string) =>
    execFileSync(
      'docker',
      ['compose', 'exec', '-T', 'idp', 'cat', `/state/${file}`],
      {
        encoding: 'utf8',
      },
    );
  const client = Object.fromEntries(
    read('demo-client.env')
      .trim()
      .split('\n')
      .map((line) => line.split('=', 2) as [string, string]),
  );
  return {
    clientId: process.env.DEMO_CLIENT_ID ?? client.DEMO_CLIENT_ID ?? '',
    clientSecret:
      process.env.DEMO_CLIENT_SECRET ?? client.DEMO_CLIENT_SECRET ?? '',
    email: process.env.DEMO_USER_EMAIL ?? 'admin@localtest.me',
    password:
      process.env.DEMO_USER_PASSWORD ?? read('demo-user-password').trim(),
  };
}

const base64url = (bytes: Buffer) => bytes.toString('base64url');

function mcpCall(
  method: string,
  params: Record<string, unknown>,
  token?: string,
) {
  return fetch(MCP, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

let issuer = '';
let tokenEndpoint = '';
let authorizationEndpoint = '';
let creds: Demo;
let session: string | undefined;

/**
 * Signs in as the demo user, once: the session cookie a browser would hold. Once only, because
 * the auth server allows 5 password sign-ins a minute from one address (429 after that).
 */
async function sessionCookie(): Promise<string> {
  if (session) return session;
  const signIn = await fetch(`${issuer}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: issuer },
    body: JSON.stringify({ email: creds.email, password: creds.password }),
  });
  expect(signIn.status).toBe(200);
  session = signIn.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return session;
}

/** A person's access token for the MCP server, through the whole authorization code flow. */
async function accessToken(scope: string): Promise<string> {
  const cookie = await sessionCookie();

  const verifier = base64url(randomBytes(32));
  const state = base64url(randomBytes(16));
  const authorize = new URL(authorizationEndpoint);
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id: creds.clientId,
    redirect_uri: REDIRECT_URI,
    scope,
    state,
    code_challenge: base64url(createHash('sha256').update(verifier).digest()),
    code_challenge_method: 'S256',
    resource: MCP,
  }).toString();
  const authorized = await fetch(authorize, {
    headers: { cookie },
    redirect: 'manual',
  });
  expect(authorized.status).toBe(302);
  let callback = new URL(authorized.headers.get('location') ?? '', issuer);

  // The consent page the first time; once the person has allowed these scopes, the auth
  // server remembers it and goes straight back to the client.
  if (callback.origin === issuer) {
    expect(callback.pathname).toBe('/consent');
    const consent = await fetch(`${issuer}/api/auth/oauth2/consent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: issuer, cookie },
      body: JSON.stringify({
        accept: true,
        oauth_query: callback.search.slice(1),
      }),
    });
    expect(consent.status).toBe(200);
    callback = new URL(((await consent.json()) as { url: string }).url);
  }
  expect(callback.origin + callback.pathname).toBe(REDIRECT_URI);
  expect(callback.searchParams.get('state')).toBe(state);

  const token = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: callback.searchParams.get('code') ?? '',
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
      resource: MCP,
    }),
  });
  expect(token.status).toBe(200);
  const body = (await token.json()) as { access_token: string; scope: string };
  return body.access_token;
}

beforeAll(async () => {
  creds = demo();
  expect(creds.clientId).not.toBe('');
});

describe('the quickstart (docker compose up)', () => {
  it('refuses a call without a token, naming the metadata', async () => {
    const res = await mcpCall('tools/list', {});
    expect(res.status).toBe(401);
    const challenge = res.headers.get('www-authenticate') ?? '';
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(challenge)?.[1];
    expect(metadataUrl).toBe(
      MCP.replace(/\/mcp$/, '/.well-known/oauth-protected-resource/mcp'),
    );

    // The metadata names the auth server; its discovery names the endpoints.
    const metadata = (await (await fetch(metadataUrl ?? '')).json()) as {
      resource: string;
      authorization_servers: string[];
    };
    expect(metadata.resource).toBe(MCP);
    issuer = metadata.authorization_servers[0] ?? '';
    const discovery = (await (
      await fetch(`${issuer}/.well-known/oauth-authorization-server`)
    ).json()) as { token_endpoint: string; authorization_endpoint: string };
    tokenEndpoint = discovery.token_endpoint;
    authorizationEndpoint = discovery.authorization_endpoint;
  });

  it('answers 200 with a token from the auth server, and step-up 403 for create_order', async () => {
    const token = await accessToken('orders:read');
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString(),
    ) as { aud: unknown; iss: string };
    expect(payload).toMatchObject({ aud: MCP, iss: issuer });

    const list = await mcpCall(
      'tools/call',
      { name: 'list_orders', arguments: {} },
      token,
    );
    expect(list.status).toBe(200);

    const create = await mcpCall(
      'tools/call',
      { name: 'create_order', arguments: { productId: 'lamp', quantity: 1 } },
      token,
    );
    expect(create.status).toBe(403);
    expect(create.headers.get('www-authenticate')).toContain(
      'scope="orders:write"',
    );
  });

  it('creates an order with orders:write', async () => {
    const token = await accessToken('orders:read orders:write');
    const create = await mcpCall(
      'tools/call',
      { name: 'create_order', arguments: { productId: 'lamp', quantity: 1 } },
      token,
    );
    expect(create.status).toBe(200);
  });
});
