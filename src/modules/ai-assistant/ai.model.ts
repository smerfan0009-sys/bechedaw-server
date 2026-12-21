import type {
  AiAssistantResponse,
  AiSuggestedListing,
  ListingFilter,
} from "../../infrastructure/gemini/types.js";

/** Default limit for suggested listings returned by the AI */
export const DEFAULT_SUGGESTION_LIMIT = 5;

/** Constraint reminder text - kept here to avoid circular deps */
export const CONSTRAINT_REMINDER =
  "IMPORTANT: Only use the listings above. Do not invent any listing, price, or seller. If unsure, say you don't have that information.";

/**
 * Format a DB listing into an AiSuggestedListing
 */
export function formatListingForAI(
  listing: any,
): AiSuggestedListing {
  return {
    id: listing._id?.toString() || "",
    title: listing.title,
    price: listing.price,
    sellerName: listing.sellerName || undefined,
    condition: listing.condition,
    imageUrl: listing.images?.[0] || undefined,
  };
}