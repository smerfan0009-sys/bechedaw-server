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

/**
 * Whitelisted fields for updating a listing.
 * Sellers may edit: title, description, price, condition, categoryId, images, location.
 * Blocked for sellers: status, isFeatured, sellerId, views (guarded by listing.guard.ts).
 *
 * Admin may change status/isFeatured via the dedicated endpoints,
 * not through this schema (defense-in-depth).
 */
export const updateListingSchema = listingFields
  .partial()
  .refine(
    (data) => {
      // Block dangerous fields that sellers should not set via update
      // by rejecting them explicitly. passthrough allows unknown keys,
      // so we explicitly allow only the safe ones.
      const dangerous = ["status", "isFeatured", "sellerId", "views"];
      for (const key of dangerous) {
        if (key in data) {
          return false; // reject any attempt to set dangerous fields
        }
      }
      return true;
    },
    { message: "Cannot update listing status, isFeatured, sellerId, or views" },
  )
  .passthrough(); // allow extra safe fields if needed later
