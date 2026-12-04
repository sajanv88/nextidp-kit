
import { Body, Controller, Get, Post } from '@nestjs/common';
import { createOrderSchema, type CreateOrderInput, type Order } from '@ragapp/contracts';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) { }

    @Get()
    findAll(): Promise<Order[]> {
        return Promise.resolve(this.ordersService.findAll());
    }

    @Post()
    create(@Body({ schema: createOrderSchema }) input: CreateOrderInput): Promise<Order> {
        return Promise.resolve(this.ordersService.create(input));
    }
}
