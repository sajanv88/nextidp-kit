import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createOrderSchema } from '@ragapp/contracts';
import { SCOPES } from '../auth/auth.config.js';
import type { OrdersService } from '../modules/orders/orders.service.js';

/** The scopes each tool needs. The controller checks them before a `tools/call` runs. */
export const TOOL_SCOPES: Readonly<Record<string, readonly string[]>> = {
  list_orders: [SCOPES.read],
  create_order: [SCOPES.write],
};

function text(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

/**
 * An MCP server for one request, for one person: its tools read and write that person's
 * orders. Stateless, so a new one is made for each POST /mcp.
 */
export function ordersMcpServer(
  orders: OrdersService,
  owner: string,
): McpServer {
  const server = new McpServer({
    name: 'nextidp-kit-orders',
    version: '1.0.0',
  });

  server.registerTool(
    'list_orders',
    {
      title: 'List my orders',
      description: "Lists the signed-in person's orders. Needs orders:read.",
      annotations: { readOnlyHint: true },
    },
    () => text(orders.findAll(owner)),
  );

  server.registerTool(
    'create_order',
    {
      title: 'Create an order',
      description:
        'Creates an order for the signed-in person. Needs orders:write.',
      // The same schema the REST API validates with (@ragapp/contracts).
      inputSchema: createOrderSchema.shape,
    },
    (input) => text(orders.create(owner, input)),
  );

  return server;
}
