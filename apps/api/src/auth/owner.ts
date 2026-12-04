import { UnauthorizedException } from '@nestjs/common';
import type { AccessToken } from 'nextidp/nestjs';

/** Whose data a request may touch: the token's subject (the person, or a service's client). */
export function ownerOf(token: AccessToken | undefined): string {
  if (!token?.subject)
    throw new UnauthorizedException('The access token names no subject.');
  return token.subject;
}
