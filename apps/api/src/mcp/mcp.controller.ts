import {
  All,
  Body,
  Controller,
  Inject,
  Logger,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import {
  type AccessToken,
  CurrentToken,
  IDP,
  type Idp,
  isTokenError,
  Scopes,
} from 'nextidp/nestjs';
import { SCOPES } from '../auth/auth.config.js';
import { ownerOf } from '../auth/owner.js';
import { OrdersService } from '../modules/orders/orders.service.js';
import { ordersMcpServer, TOOL_SCOPES } from './orders.tools.js';

/** The tools a JSON-RPC body calls: one message, or a batch of them. */
function calledTools(body: unknown): string[] {
  const messages: unknown[] = Array.isArray(body) ? body : [body];
  return messages.flatMap((message) => {
    if (typeof message !== 'object' || message === null) return [];
    const { method, params } = message as {
      method?: unknown;
      params?: unknown;
    };
    if (
      method !== 'tools/call' ||
      typeof params !== 'object' ||
      params === null
    )
      return [];
    const { name } = params as { name?: unknown };
    return typeof name === 'string' ? [name] : [];
  });
}

/**
 * The MCP endpoint: Streamable HTTP, stateless, answered as JSON.
 *
 *   POST /mcp
 *
 * IdpGuard (global, from IdpModule) has already checked the bearer token by the time a handler
 * runs: signature, issuer, audience, expiry, and the scopes of @Scopes(). No token, or a bad
 * one, is 401; a missing scope is 403; each names the resource metadata in WWW-Authenticate.
 *
 * Every tool needs at least orders:read (the controller's @Scopes). A tool that needs more
 * (create_order: orders:write) is checked here before it runs, with the same 403
 * insufficient_scope challenge, so an MCP client can ask the person for the wider scope
 * (step-up authorization) instead of getting a tool error.
 */
@Controller('mcp')
@Scopes(SCOPES.read)
export class McpController {
  private readonly logger = new Logger(McpController.name);

  constructor(
    @Inject(IDP) private readonly auth: Idp,
    private readonly orders: OrdersService,
  ) {}

  @Post()
  async handle(
    @CurrentToken() token: AccessToken,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const needed = [
      ...new Set(calledTools(body).flatMap((name) => TOOL_SCOPES[name] ?? [])),
    ];
    if (!needed.every((scope) => token.scopes.includes(scope))) {
      try {
        // Checks the token again with the tool's scopes, for nextidp's own refusal: the
        // 403, its WWW-Authenticate (scope=, resource_metadata=) and its RFC 6750 body.
        await this.auth.verifyAccessToken(token.raw, { scopes: needed });
      } catch (error) {
        if (!isTokenError(error)) throw error;
        const refusal = this.auth.tokenErrorResponse(error);
        res.status(refusal.status);
        refusal.headers.forEach((value, name) => res.setHeader(name, value));
        res.send(await refusal.text());
        return;
      }
    }

    const server = ordersMcpServer(this.orders, ownerOf(token));
    // No sessionIdGenerator: stateless, nothing kept between requests.
    const transport = new StreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (error) {
      this.logger.error(
        `The MCP request failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      if (!res.headersSent) res.status(500).json({ error: 'server_error' });
    }
  }

  /** No server-sent event stream and no sessions in a stateless server. */
  @All()
  notAllowed(@Res() res: Response): void {
    res
      .status(405)
      .setHeader('allow', 'POST')
      .json({ error: 'method_not_allowed' });
  }
}
