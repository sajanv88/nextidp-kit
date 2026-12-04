// A stand-in for the auth server, for the e2e tests: an RS256 key pair, and a local HTTP server
// with the two documents nextidp reads to check a JWT access token, OpenID discovery and the
// JWKS. `mint` signs access tokens the way Next-Identity Server does (RFC 9068: typ at+jwt,
// iss, aud, sub, client_id, scope, exp), so the tests can also forge the wrong ones.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';

export type MintOptions = {
  audience?: string;
  scope?: string;
  subject?: string;
  typ?: string;
  expiresIn?: string;
  /** Sign with a key the JWKS doesn't publish. */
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
