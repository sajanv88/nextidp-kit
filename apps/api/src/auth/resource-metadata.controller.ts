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

/**
 * Serves this API's protected resource metadata (RFC 9728), the document an MCP client reads,
 * after its first 401, to find the auth server:
 *
 *   GET /.well-known/oauth-protected-resource/mcp
 *
 * nextidp's Express, Fastify, Hono, Node and Next adapters serve it themselves; the NestJS one
 * doesn't, so this controller hands the request to the core's `resourceMetadataResponse`,
 * which answers only the audience's own path (404 for any other) and adds CORS, so an MCP
 * client running in a browser (MCP Inspector) can read it too.
 *
 * main.ts keeps this path out of the global `api` prefix: RFC 9728 places the document at the
 * origin's root.
 */
@Public()
@Controller('.well-known/oauth-protected-resource')
export class ResourceMetadataController {
  constructor(@Inject(IDP) private readonly auth: Idp) {}

  @All('{*path}')
  async metadata(@Req() req: Request, @Res() res: Response): Promise<void> {
    const url = new URL(
      req.originalUrl,
      `${req.protocol}://${req.get('host') ?? 'localhost'}`,
    );
    const answer = this.auth.resourceMetadataResponse(
      new Request(url, { method: req.method }),
    );
    if (!answer) throw new NotFoundException();
    res.status(answer.status);
    answer.headers.forEach((value, name) => res.setHeader(name, value));
    res.send(await answer.text());
  }
}
