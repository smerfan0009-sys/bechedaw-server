import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");

export const orderIdSchema = z.object({
  id: objectIdSchema,
});
