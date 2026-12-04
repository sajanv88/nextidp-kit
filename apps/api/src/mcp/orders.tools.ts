import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createOrderSchema } from '@nextidpkit/contracts';
import { SCOPES } from '../auth/auth.config.js';
import type { OrdersService } from '../modules/orders/orders.service.js';

export const TOOL_SCOPES = new Map<string, string[]>([
  ['list_orders', [SCOPES.read]],
  ['create_order', [SCOPES.write]],
]);

const json = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value) }],
});

export function ordersMcpServer(orders: OrdersService, owner: string) {
  const server = new McpServer({ name: 'orders', version: '1.0.0' });

  server.registerTool(
    'list_orders',
    { description: 'Lists my orders.', annotations: { readOnlyHint: true } },
    () => json(orders.findAll(owner)),
  );

  server.registerTool(
    'create_order',
    { description: 'Creates an order.', inputSchema: createOrderSchema.shape },
    (input) => json(orders.create(owner, input)),
  );

  return server;
}
