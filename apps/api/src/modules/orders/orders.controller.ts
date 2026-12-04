import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  createOrderSchema,
  type CreateOrderInput,
  type Order,
} from '@ragapp/contracts';
import { type AccessToken, CurrentToken, Scopes } from 'nextidp/nestjs';
import { SCOPES } from '../../auth/auth.config.js';
import { ownerOf } from '../../auth/owner.js';
import { OrdersService } from './orders.service.js';

/** The same orders as the MCP tools, as a plain REST API, with the same scopes. */
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @Scopes(SCOPES.read)
  findAll(@CurrentToken() token: AccessToken): Order[] {
    return this.ordersService.findAll(ownerOf(token));
  }

  @Post()
  @Scopes(SCOPES.write)
  create(
    @CurrentToken() token: AccessToken,
    @Body({ schema: createOrderSchema }) input: CreateOrderInput,
  ): Order {
    return this.ordersService.create(ownerOf(token), input);
  }
}
