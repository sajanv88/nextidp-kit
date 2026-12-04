import { All, Body, Controller, Inject, Post, Req, Res } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import {
  type AccessToken,
  CurrentToken,
  IDP,
  type Idp,
  IdpError,
  Scopes,
} from 'nextidp/nestjs';
import { SCOPES } from '../auth/auth.config.js';
import { ownerOf } from '../auth/owner.js';
import { OrdersService } from '../modules/orders/orders.service.js';
import { ordersMcpServer, TOOL_SCOPES } from './orders.tools.js';

type JsonRpc = { method?: string; params?: { name?: string } };

@Controller('mcp')
@Scopes(SCOPES.read)
export class McpController {
  constructor(
    @Inject(IDP) private readonly auth: Idp,
    private readonly orders: OrdersService,
  ) {}

  @Post()
  async handle(
    @CurrentToken() token: AccessToken,
    @Body() body: JsonRpc | JsonRpc[],
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // MCP has no batches since 2025-06-18; refusing them keeps the scope check below whole.
    if (Array.isArray(body)) {
      res.status(400).json({ error: 'batch_not_supported' });
      return;
    }
    // A tool that needs more than orders:read gets a 403 asking for it (step-up).
    const tool = body.method === 'tools/call' ? body.params?.name : undefined;
    const scopes = TOOL_SCOPES.get(tool ?? '') ?? [];
    if (!scopes.every((scope) => token.scopes.includes(scope))) {
      const refusal = this.auth.tokenErrorResponse(
        new IdpError(
          'insufficient_scope',
          `This tool needs ${scopes.join(' ')}.`,
          {
            scopes,
            resourceMetadata: this.auth.apiConfig().resourceMetadata?.url,
          },
        ),
      );
      refusal.headers.forEach((value, name) => res.setHeader(name, value));
      res.status(refusal.status).send(await refusal.text());
      return;
    }

    const server = ordersMcpServer(this.orders, ownerOf(token));
    const transport = new StreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }

  @All()
  notAllowed(@Res() res: Response): void {
    res.status(405).setHeader('allow', 'POST').end();
  }
}
