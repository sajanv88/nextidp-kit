import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  createOrderSchema,
  type CreateOrderInput,
  type Order,
} from '@nextidpkit/contracts';
import { type AccessToken, CurrentToken, Scopes } from 'nextidp/nestjs';
import { SCOPES } from '../../auth/auth.config.js';
import { ownerOf } from '../../auth/owner.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @Scopes(SCOPES.read)
  findAll(@CurrentToken() token: AccessToken): Order[] {
    return this.orders.findAll(ownerOf(token));
  }

  @Post()
  @Scopes(SCOPES.write)
  create(
    @CurrentToken() token: AccessToken,
    @Body({ schema: createOrderSchema }) input: CreateOrderInput,
  ): Order {
    return this.orders.create(ownerOf(token), input);
  }
}
