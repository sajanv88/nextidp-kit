import { Injectable } from '@nestjs/common';
import type { CreateOrderInput, Order } from '@ragapp/contracts';

/** Orders in memory, kept apart per person (the token's subject). Gone on restart. */
@Injectable()
export class OrdersService {
  private readonly byOwner = new Map<string, Order[]>();

  public findAll(owner: string): Order[] {
    return [...(this.byOwner.get(owner) ?? [])];
  }

  public create(owner: string, input: CreateOrderInput): Order {
    const order = {
      id: crypto.randomUUID(),
      ...input,
      status: 'pending',
    } satisfies Order;
    this.byOwner.set(owner, [...this.findAll(owner), order]);
    return order;
  }
}
