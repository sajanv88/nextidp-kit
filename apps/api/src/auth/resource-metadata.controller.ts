import {
  All,
  Controller,
  Inject,
  NotFoundException,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { IDP, type Idp, Public } from 'nextidp/nestjs';

// RFC 9728 metadata. nextidp/nestjs has no route for it, so hand the request to the core.
@Public()
@Controller('.well-known/oauth-protected-resource')
export class ResourceMetadataController {
  constructor(@Inject(IDP) private readonly auth: Idp) {}

  @All('{*path}')
  async metadata(@Req() req: Request, @Res() res: Response): Promise<void> {
    const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    const answer = this.auth.resourceMetadataResponse(
      new Request(url, { method: req.method }),
    );
    if (!answer) throw new NotFoundException();
    answer.headers.forEach((value, name) => res.setHeader(name, value));
    res.status(answer.status).send(await answer.text());
  }
}
