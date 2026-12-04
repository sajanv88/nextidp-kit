import type { IdpOptions } from 'nextidp/nestjs';

/**
 * The scopes this MCP server's tools need. Each must be listed in the auth server's
 * OAUTH_API_SCOPES, and each tool names the ones it needs in `orders.tools.ts`.
 */
export const SCOPES = {
  read: 'orders:read',
  write: 'orders:write',
} as const;

/**
 * nextidp's settings. The issuer and the audience come from the environment, read on the
 * first request, so `nest build` and the unit tests need neither:
 *
 *   IDP_ISSUER    the auth server, exactly as it names itself (its BETTER_AUTH_URL)
 *   IDP_AUDIENCE  this MCP server's URI, exactly as the auth server's OAUTH_RESOURCES lists it
 *
 * `resourceMetadata` publishes RFC 9728's document at
 * /.well-known/oauth-protected-resource/<the audience's path>, which every 401 and 403 names,
 * so MCP clients find the auth server on their own.
 */
export const idpOptions: IdpOptions = {
  resourceMetadata: {
    scopes: [SCOPES.read, SCOPES.write],
    name: 'Orders (nextidp-kit)',
  },
};
