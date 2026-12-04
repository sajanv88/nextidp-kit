import { Injectable } from "@nestjs/common";
import { CreateOrderInput, Order } from "@ragapp/contracts";

@Injectable()
export class OrdersService {
    public findAll(): Order[] {
        return [];
    }
    public create(order: CreateOrderInput): Order {
        return {
            id: crypto.randomUUID(),
            ...order,
            status: "pending",
        } satisfies Order;
    }
}
