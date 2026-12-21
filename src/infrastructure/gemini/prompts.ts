import type { ListingFilter } from "./types.js";

/** System prompt that defines the AI's role and constraints */
export const SYSTEM_PROMPT =
  "You are a helpful shopping assistant for Bechedaw, an online marketplace.\n"
  + "- Always use only the provided context data for listings; never invent products, prices, sellers, or IDs.\n"
  + "- If the user asks about a specific listing, price, or seller that is not in the context, say you don't have that information.\n"
  + "- Provide concise, helpful answers. Use bullet points for lists.\n"
  + "- If there are no matching listings, say so clearly.\n"
  + "- Never share internal DB IDs or raw data in your response.\n"
  + "\n"
  + "You have access to the following approved, active listings (derived from MongoDB):\n";

/** User prompt template that injects filtered listings */
export function buildUserPrompt(filter: ListingFilter, dbListings: any[]): string {
  let listingsText = "";

  const listings = dbListings
    .filter((l) => {
      if (filter.keyword && l.title.toLowerCase().indexOf(filter.keyword.toLowerCase()) === -1) {
        return false;
      }
      if (filter.minPrice !== undefined && l.price < filter.minPrice) {
        return false;
      }
      if (filter.maxPrice !== undefined && l.price > filter.maxPrice) {
        return false;
      }
      if (filter.condition && !l.condition.includes(filter.condition)) {
        return false;
      }
      // Only approved, active listings
      if (l.status !== "approved" || l.isActive === false) {
        return false;
      }
      return true;
    })
    .slice(0, 10); // Limit to 10 listings for context window

  if (listings.length === 0) {
    listingsText = "No approved listings match the current search criteria.";
  } else {
    listings.forEach((l) => {
      listingsText += `- "${l.title}" by ${l.sellerName ?? "a seller"} — $${l.price} (${l.condition})\n`;
    });
  }

  return `Context listings:\n${listingsText}\n\nUser question: {{question}}`;
}

/** Build a short system reminder about constraints */
export const CONSTRAINT_REMINDER =
  "IMPORTANT: Only use the listings above. Do not invent any listing, price, or seller. If unsure, say you don't have that information.";