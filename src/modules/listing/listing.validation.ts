import { z } from "zod";

const listingFields = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(10000),
  categoryId: z.string().trim().min(1),
  condition: z.enum(["new", "used", "refurbished"]),
  price: z.number().finite().positive(),
  location: z.string().trim().min(1).max(300),
  images: z.array(z.string().url()).min(1).max(5),
});

export const createListingSchema = listingFields;
export const updateListingSchema = listingFields.partial().passthrough();
