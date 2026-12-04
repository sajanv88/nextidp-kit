import { Module } from '@nestjs/common';
import { OrdersModule } from '../modules/orders/orders.module.js';
import { McpController } from './mcp.controller.js';

@Module({
  imports: [OrdersModule],
  controllers: [McpController],
})
export class McpModule {}
