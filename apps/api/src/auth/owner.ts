import { UnauthorizedException } from '@nestjs/common';
import type { AccessToken } from 'nextidp/nestjs';

export function ownerOf(token: AccessToken): string {
  if (!token.subject) throw new UnauthorizedException();
  return token.subject;
}
