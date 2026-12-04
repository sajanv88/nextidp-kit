// A stand-in auth server: discovery, JWKS, and RFC 9068 access tokens signed like Next-Identity Server's.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';

export type MintOptions = {
  audience?: string;
  scope?: string;
  subject?: string;
  typ?: string;
  expiresIn?: string;
  foreignKey?: boolean;
  claims?: JWTPayload;
};

export type TestIssuer = {
  url: string;
  mint(options?: MintOptions): Promise<string>;
  close(): Promise<void>;
};

export async function startTestIssuer(
  defaultAudience: string,
): Promise<TestIssuer> {
  const keys = await generateKeyPair('RS256');
  const foreign = await generateKeyPair('RS256');
  const jwk = {
    ...(await exportJWK(keys.publicKey)),
    kid: 'test-key',
    alg: 'RS256',
    use: 'sig',
  };

  let url = '';
  const server: Server = createServer((req, res) => {
    const documents: Record<string, unknown> = {
      '/.well-known/openid-configuration': {
        issuer: url,
        authorization_endpoint: `${url}/api/auth/oauth2/authorize`,
        token_endpoint: `${url}/api/auth/oauth2/token`,
        jwks_uri: `${url}/jwks`,
      },
      '/jwks': { keys: [jwk] },
    };
    const document = documents[req.url ?? ''];
    res.writeHead(document ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(document ?? { error: 'not_found' }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url,
    mint: (options = {}) =>
      new SignJWT({
        client_id: 'test-mcp-client',
        scope: options.scope ?? 'orders:read',
        ...options.claims,
      })
        .setProtectedHeader({
          alg: 'RS256',
          kid: 'test-key',
          typ: options.typ ?? 'at+jwt',
        })
        .setIssuer(url)
        .setAudience(options.audience ?? defaultAudience)
        .setSubject(options.subject ?? 'user-1')
        .setIssuedAt()
        .setExpirationTime(options.expiresIn ?? '5m')
        .setJti(crypto.randomUUID())
        .sign(options.foreignKey ? foreign.privateKey : keys.privateKey),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
