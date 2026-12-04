import type { IdpOptions } from 'nextidp/nestjs';

export const SCOPES = { read: 'orders:read', write: 'orders:write' } as const;

// Issuer and audience come from IDP_ISSUER and IDP_AUDIENCE.
export const idpOptions: IdpOptions = {
  resourceMetadata: {
    scopes: [SCOPES.read, SCOPES.write],
    name: 'Orders',
  },
};
