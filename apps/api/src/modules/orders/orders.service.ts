import { Injectable } from '@nestjs/common';
import type { CreateOrderInput, Order } from '@nextidpkit/contracts';

@Injectable()
export class OrdersService {
  private readonly byOwner = new Map<string, Order[]>();

  findAll(owner: string): Order[] {
    return this.byOwner.get(owner) ?? [];
  }

  create(owner: string, input: CreateOrderInput): Order {
    const order: Order = {
      id: crypto.randomUUID(),
      ...input,
      status: 'pending',
    };
    this.byOwner.set(owner, [...this.findAll(owner), order]);
    return order;
  }
}
