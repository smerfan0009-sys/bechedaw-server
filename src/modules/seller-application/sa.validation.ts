import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid application ID");

export const createSellerApplicationSchema = z.object({
  body: z.object({
    businessName: z
      .string()
      .trim()
      .min(2, "Business or shop name must be at least 2 characters")
      .max(100, "Business name must be under 100 characters"),
    businessDescription: z
      .string()
      .trim()
      .min(15, "Business description must be at least 15 characters")
      .max(1000, "Business description must be under 1000 characters"),
    nidOrDocument: z
      .string()
      .trim()
      .min(5, "NID number or verification document reference is required")
      .max(500, "Document reference is too long"),
  }),
});

export const listSellerApplicationsQuerySchema = z.object({
  query: z.object({
    status: z.enum(["pending", "approved", "rejected"]).optional(),
  }),
});

export const applicationIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const rejectSellerApplicationSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      reason: z
        .string()
        .trim()
        .min(5, "Rejection reason must be at least 5 characters")
        .max(500, "Rejection reason must be under 500 characters")
        .optional(),
    })
    .optional()
    .default({}),
});

export type CreateSellerApplicationBody = z.infer<
  typeof createSellerApplicationSchema
>["body"];
export type RejectSellerApplicationInput = z.infer<
  typeof rejectSellerApplicationSchema
>;
