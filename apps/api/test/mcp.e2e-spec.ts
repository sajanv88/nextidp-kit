import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { startTestIssuer, type TestIssuer } from './support/test-issuer.js';

const AUDIENCE = 'http://mcp.localtest.me:3001/mcp';
const METADATA_URL =
  'http://mcp.localtest.me:3001/.well-known/oauth-protected-resource/mcp';

let issuer: TestIssuer;
let app: INestApplication<App>;

beforeAll(async () => {
  issuer = await startTestIssuer(AUDIENCE);
  process.env.IDP_ISSUER = issuer.url;
  process.env.IDP_AUDIENCE = AUDIENCE;
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = configureApp(moduleRef.createNestApplication());
  await app.init();
});

afterAll(async () => {
  await app.close();
  await issuer.close();
});

let nextId = 1;
function rpc(
  method: string,
  params: Record<string, unknown> = {},
  token?: string,
) {
  const call = request(app.getHttpServer())
    .post('/mcp')
    .set('accept', 'application/json, text/event-stream')
    .set('content-type', 'application/json')
    .send({ jsonrpc: '2.0', id: nextId++, method, params });
  return token ? call.set('authorization', `Bearer ${token}`) : call;
}

const listTools = (token?: string) => rpc('tools/list', {}, token);
const callTool = (name: string, args: Record<string, unknown>, token: string) =>
  rpc('tools/call', { name, arguments: args }, token);

function toolResult(body: {
  result?: { content?: Array<{ text?: string }> };
}): unknown {
  return JSON.parse(body.result?.content?.[0]?.text ?? 'null');
}

describe('POST /mcp', () => {
  it('without a token: 401 with a challenge naming the resource metadata', async () => {
    const res = await listTools().expect(401);
    const challenge = res.headers['www-authenticate'];
    expect(challenge).toMatch(/^Bearer /);
    expect(challenge).toContain(`resource_metadata="${METADATA_URL}"`);
    expect(challenge).toContain('scope="orders:read"');
  });

  it('with a valid token: 200, and the tools', async () => {
    const res = await listTools(await issuer.mint()).expect(200);
    const names = (res.body.result.tools as Array<{ name: string }>).map(
      (tool) => tool.name,
    );
    expect(names.sort()).toEqual(['create_order', 'list_orders']);
  });

  it('initializes as a Streamable HTTP server', async () => {
    const res = await rpc(
      'initialize',
      {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'e2e', version: '1.0.0' },
      },
      await issuer.mint(),
    ).expect(200);
    expect(res.body.result.serverInfo.name).toBe('orders');
  });

  it('with a token for another API (wrong audience): 401 invalid_token', async () => {
    const token = await issuer.mint({
      audience: 'http://other.localtest.me/api',
    });
    const res = await listTools(token).expect(401);
    expect(res.headers['www-authenticate']).toContain('error="invalid_token"');
    expect(res.headers['www-authenticate']).toContain(
      `resource_metadata="${METADATA_URL}"`,
    );
  });

  it.each([
    ['signed with a key the issuer never published', { foreignKey: true }],
    ['expired', { expiresIn: '-5m' }],
    ['not an access token (typ JWT, like an ID token)', { typ: 'JWT' }],
  ])('with a token %s: 401', async (_label, options) => {
    const res = await listTools(await issuer.mint(options)).expect(401);
    expect(res.headers['www-authenticate']).toContain('error="invalid_token"');
  });

  it('without orders:read: 403 insufficient_scope', async () => {
    const res = await listTools(await issuer.mint({ scope: 'profile' })).expect(
      403,
    );
    expect(res.headers['www-authenticate']).toContain(
      'error="insufficient_scope"',
    );
    expect(res.headers['www-authenticate']).toContain('scope="orders:read"');
    expect(res.headers['www-authenticate']).toContain(
      `resource_metadata="${METADATA_URL}"`,
    );
  });

  it('create_order without orders:write: 403 asking for it (step-up)', async () => {
    const token = await issuer.mint({ scope: 'orders:read' });
    const res = await callTool(
      'create_order',
      { productId: 'p-1', quantity: 1 },
      token,
    ).expect(403);
    expect(res.headers['www-authenticate']).toContain(
      'error="insufficient_scope"',
    );
    expect(res.headers['www-authenticate']).toContain('scope="orders:write"');
    expect(res.body).toMatchObject({ error: 'insufficient_scope' });
  });

  it('calls the tools, each person seeing only their own orders', async () => {
    const alice = await issuer.mint({
      subject: 'alice',
      scope: 'orders:read orders:write',
    });
    const bob = await issuer.mint({ subject: 'bob', scope: 'orders:read' });

    const created = await callTool(
      'create_order',
      { productId: 'lamp', quantity: 2 },
      alice,
    ).expect(200);
    expect(toolResult(created.body)).toMatchObject({
      productId: 'lamp',
      quantity: 2,
      status: 'pending',
    });

    const mine = await callTool('list_orders', {}, alice).expect(200);
    expect(toolResult(mine.body)).toHaveLength(1);
    const theirs = await callTool('list_orders', {}, bob).expect(200);
    expect(toolResult(theirs.body)).toEqual([]);
  });

  it('refuses a batch, so a tool call cannot slip past its scope check', async () => {
    const token = await issuer.mint({ scope: 'orders:read' });
    const call = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'create_order',
        arguments: { productId: 'p-1', quantity: 1 },
      },
    };
    await request(app.getHttpServer())
      .post('/mcp')
      .set('accept', 'application/json, text/event-stream')
      .set('authorization', `Bearer ${token}`)
      .send([call])
      .expect(400);
  });

  it('a GET (no stream in a stateless server): 405', async () => {
    await request(app.getHttpServer())
      .get('/mcp')
      .set('authorization', `Bearer ${await issuer.mint()}`)
      .expect(405);
  });
});

describe('GET /.well-known/oauth-protected-resource/mcp', () => {
  it('is public, and names the auth server and the scopes', async () => {
    const res = await request(app.getHttpServer())
      .get('/.well-known/oauth-protected-resource/mcp')
      .expect(200);
    expect(res.body).toEqual({
      resource: AUDIENCE,
      authorization_servers: [issuer.url],
      bearer_methods_supported: ['header'],
      scopes_supported: ['orders:read', 'orders:write'],
      resource_name: 'Orders',
    });
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('answers a CORS preflight, for MCP clients in a browser', async () => {
    await request(app.getHttpServer())
      .options('/.well-known/oauth-protected-resource/mcp')
      .expect(204)
      .expect('access-control-allow-origin', '*');
  });

  it('answers only for this resource', async () => {
    await request(app.getHttpServer())
      .get('/.well-known/oauth-protected-resource/other')
      .expect(404);
  });
});

describe('the REST API', () => {
  it('GET /api stays public (the health check)', async () => {
    await request(app.getHttpServer()).get('/api').expect(200);
  });

  it('GET /api/orders needs a token', async () => {
    await request(app.getHttpServer()).get('/api/orders').expect(401);
    await request(app.getHttpServer())
      .get('/api/orders')
      .set('authorization', `Bearer ${await issuer.mint()}`)
      .expect(200);
  });
});
