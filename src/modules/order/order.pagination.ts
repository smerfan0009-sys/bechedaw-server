import { z } from "zod";
import { ORDER_STATUSES } from "./order.model.js";

const schema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
});

export type OrderPage = z.infer<typeof schema>;

export function parseOrderPage(query: Record<string, unknown>) {
  if (
    query.page === undefined &&
    query.limit === undefined &&
    query.status === undefined
  )
    return undefined;
  return schema.parse(query);
}
