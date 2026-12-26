import type { Request, Response } from "express";

import { aiChatQuerySchema } from "./ai.validation.js";
import { AiRepository } from "./ai.repository.js";
import { detectAiIntent, normalizeProductQuery } from "./ai-search.utils.js";

import { geminiChat } from "../../infrastructure/gemini/client.js";
import { PLATFORM_KNOWLEDGE } from "../../infrastructure/gemini/prompts.js";

import type {
  AiAssistantResponse,
  AiSuggestedListing,
  ListingFilter,
  ListingCondition,
} from "../../infrastructure/gemini/types.js";

import type { ListingDoc } from "../listing/listing.model.js";

const CONDITION_PATTERNS: Array<{
  condition: ListingCondition;
  pattern: RegExp;
}> = [
  { condition: "like-new", pattern: /\blike[\s-]?new\b/i },
  { condition: "refurbished", pattern: /\brefurbished\b/i },
  { condition: "used", pattern: /\bused\b/i },
  { condition: "new", pattern: /\bnew\b/i },
];

function extractProductSearch(
  question: string,
  explicitCondition?: ListingCondition,
): {
  keyword: string;
  condition?: ListingCondition;
  minPrice?: number;
  maxPrice?: number;
} {
  let normalized = question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  let condition = explicitCondition;

  if (!condition) {
    for (const item of CONDITION_PATTERNS) {
      if (item.pattern.test(normalized)) {
        condition = item.condition;
        break;
      }
    }
  }

  // Remove condition words before extracting product keywords.
  for (const item of CONDITION_PATTERNS) {
    normalized = normalized.replace(item.pattern, " ");
  }

  // Extract price information from the query.
  // Look for patterns like "10000 tk", "5000 taka", "under 10000"
  const priceMatch = normalized.match(
    /(?:under|above|below|over|more than|less than)\s*([0-9]+(?:\.[0-9]+)?)\s*(tk|taka|bdT)/i
  );

  let minPrice: number | undefined;
  let maxPrice: number | undefined;

  if (priceMatch) {
    const priceValue = parseFloat(priceMatch[1]);

    // Remove the price phrase from normalized text to avoid it being part of keyword
    normalized = normalized.replace(priceMatch[0], " ").trim();

    if (/under|less|below/i.test(priceMatch[0])) {
      // "under 10000" means maxPrice
      maxPrice = priceValue;
    } else if (/above|more than|over/i.test(priceMatch[0])) {
      // "above 10000" means minPrice
      minPrice = priceValue;
    }
  } else {
    // Also check for standalone price number near the end
    const standalonePriceMatch = normalized.match(
      /([0-9]+(?:\.[0-9]+)?)\s*(tk|taka|bdT)\b/i
    );
    if (standalonePriceMatch) {
      const priceValue = parseFloat(standalonePriceMatch[1]);
      // If no direction specified, treat as maxPrice (budget)
      maxPrice = priceValue;
      normalized = normalized.replace(standalonePriceMatch[0], " ").trim();
    }
  }

  return {
    keyword: normalizeProductQuery(normalized),
    condition,
    minPrice: minPrice !== undefined ? minPrice : undefined,
    maxPrice: maxPrice !== undefined ? maxPrice : undefined,
  };
}

function formatListingForAI(listing: ListingDoc): AiSuggestedListing {
  return {
    id: listing._id.toString(),
    title: listing.title,
    price: listing.price,
    condition: listing.condition,
    ...(listing.images?.[0] ? { imageUrl: listing.images[0] } : {}),
  };
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 2,
  }).format(price);
}

function formatCondition(condition: ListingCondition): string {
  const labels: Record<ListingCondition, string> = {
    new: "New",
    "like-new": "Like-new",
    used: "Used",
    refurbished: "Refurbished",
  };

  return labels[condition];
}

function buildProductFallback(
  listings: ListingDoc[],
  keyword: string,
  intent: "browse_all_listings" | "product_search",
): string {
  if (intent === "product_search" && !keyword) {
    return "Which product are you looking for? Please provide a product name or category so I can search for matching listings.";
  }

  if (listings.length === 0) {
    if (intent === "browse_all_listings") {
      return "There are currently no approved listings available to display.";
    }

    return "I couldn't find an approved listing matching your search. Try a different product name or a broader search term.";
  }

  const productDetails = listings
    .slice(0, 3)
    .map((listing, index) => {
      const location = listing.location?.trim();
      const description = listing.description?.trim();

      const details = [
        `**${index + 1}. ${listing.title}**`,
        `- Price: ৳${formatPrice(listing.price)}`,
        `- Condition: ${formatCondition(listing.condition)}`,
        ...(location ? [`- Location: ${location}`] : []),
        ...(description ? [`- Description: ${description.slice(0, 180)}`] : []),
      ];

      return details.join("\n");
    })
    .join("\n\n");

  const heading =
    intent === "browse_all_listings"
      ? `Here are ${listings.length} approved listings currently available on Bechedaw:`
      : `I found ${listings.length} matching approved listing(s) on Bechedaw:`;

  return `${heading}\n\n${productDetails}${
    listings.length > 3
      ? `\n\nYou can also explore the ${listings.length} matching listings shown below.`
      : ""
  }`;
}

function buildFaqPrompt(question: string): string {
  return `
CUSTOMER QUESTION:
${question}

VERIFIED BECHEDAW PLATFORM KNOWLEDGE:
${PLATFORM_KNOWLEDGE}

INSTRUCTIONS:
- Answer the customer's actual question.
- Always respond in clear, natural English.
- Use only the verified platform knowledge above.
- Do not invent features, fees, payment policies, delivery times,
  refund periods or other marketplace rules.
- Use numbered steps for processes.
- Keep the answer concise and helpful.
- Never invent an action or claim that an action has been completed.
- If the information is not covered by the verified knowledge,
  explain that the customer should contact Bechedaw support.
`;
}

function buildFaqFallback(): string {
  return "I couldn't retrieve the platform information right now. Please try again, or contact Bechedaw support for assistance.";
}

function containsBanglaScript(value: string): boolean {
  return /[\u0980-\u09FF]/u.test(value);
}

export class AiService {
  private readonly repository: AiRepository;

  constructor() {
    this.repository = new AiRepository();
  }

  async handleChat(req: Request, res: Response): Promise<Response> {
    try {
      const parsed = aiChatQuerySchema.safeParse(req.query);

      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          data: null,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid AI chat query parameters.",
            details: parsed.error.flatten(),
          },
        });
      }

      const { question, category, minPrice, maxPrice, condition, limit } =
        parsed.data;

      // The backend is the single source of truth for intent detection.
      // Do not trust an intent supplied by the frontend.
      const intent = detectAiIntent(question);

      const extracted = extractProductSearch(question, condition);

      // Build the base filter from query parameters (category, price, condition).
      // Intent-specific keyword filtering is applied below.
      const filter: ListingFilter = {
        ...(category ? { categoryId: category } : {}),
        ...(minPrice !== undefined ? { minPrice } : {}),
        ...(maxPrice !== undefined ? { maxPrice } : {}),
        ...(extracted.condition ? { condition: extracted.condition } : {}),
      };

      console.log("[AI Service] Request:", {
        originalQuestion: question,
        intent,
        extractedKeyword: extracted.keyword,
        detectedCondition: extracted.condition,
        filters: filter,
      });

      let listings: ListingDoc[] = [];
      let responseText: string = "";
      let selectedListings: ListingDoc[] = [];
      let suggestedListings: AiSuggestedListing[] = [];

      // Intent handling:
      // - greeting: no product search, return friendly greeting response
      // - general_conversation: no product search, return conversational response
      // - platform_faq: answered with Gemini using verified platform knowledge
      // - selling_help: answered with platform knowledge about selling
      // - browse_all_listings: return all approved listings
      // - product_search: search with keyword filters
      // - unclear: ask for clarification

      switch (intent) {
        case "greeting": {
          // Friendly greeting - no product search
          responseText = "Hello! I'm the Bechedaw Assistant. I can help you find furniture, electronics, or other products on our marketplace. What are you looking for today?";
          selectedListings = [];
          break;
        }

        case "general_conversation": {
          // Natural conversation - no product search
          responseText = "I'm doing well, thank you for asking! How can I help you today? I can assist you with finding products on Bechedaw or answer questions about our marketplace.";
          selectedListings = [];
          break;
        }

        case "platform_faq": {
          // Platform information is answered with Gemini using verified
          // platform knowledge. Product availability is not involved.
          const apiKey = process.env.GEMINI_API_KEY;
          const model = process.env.GEMINI_MODEL || "";
          const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 30_000;

          if (apiKey && model.trim()) {
            try {
              const geminiResult = await geminiChat(
                apiKey,
                model,
                buildFaqPrompt(question),
                timeoutMs,
              );

              if (geminiResult.error) {
                console.error("[AI Service] Gemini FAQ error:", {
                  code: geminiResult.error.code,
                  status: geminiResult.error.status,
                  message: geminiResult.error.message,
                });
              } else if (
                geminiResult.response.trim() &&
                !containsBanglaScript(geminiResult.response)
              ) {
                responseText = geminiResult.response.trim();
              } else {
                console.warn(
                  "[AI Service] Gemini returned an empty or non-English response.",
                );
              }
            } catch (error) {
              console.error("[AI Service] Gemini FAQ request failed:", error);
            }
          } else {
            console.warn("[AI Service] Gemini is not configured.");
            responseText = buildFaqFallback();
          }
          selectedListings = [];
          break;
        }

        case "selling_help": {
          // Selling help - answer with platform knowledge, no product search
          responseText = "To sell on Bechedaw, you'll need to: 1) Register an account, 2) Select 'I want to Sell' to create a seller account, 3) Wait for admin approval, 4) Once approved, you can create listings through the Seller Dashboard. Would you like more details about any step?";
          selectedListings = [];
          break;
        }

        case "browse_all_listings": {
          // An empty product keyword must not accidentally return all listings.
          // The repository always filters by status: "approved" internally.
          if (extracted.keyword.length > 0) {
            listings = await this.repository.findApproved(filter);
          } else {
            listings = await this.repository.findApproved();
          }
          // Fall through to generate product fallback
          responseText = buildProductFallback(
            listings.slice(0, limit),
            extracted.keyword,
            "browse_all_listings" as const,
          );
          break;
        }

        case "product_search": {
          // Genuine product search - apply filters strictly.
          // An empty product keyword must not accidentally return all listings.
          if (extracted.keyword.length > 0) {
            listings = await this.repository.findApproved(filter);
          } else {
            // No keyword specified - ask for clarification
            responseText = "I'd be happy to help you find a product! Could you please specify what type of product you're looking for?";
            selectedListings = [];
            break;
          }
          // Fall through to generate product fallback
          responseText = buildProductFallback(
            listings.slice(0, limit),
            extracted.keyword,
            "product_search" as const,
          );
          break;
        }

        case "unclear": {
          // Ask for clarification instead of searching products
          responseText = "I'm not sure what you're looking for. Could you please clarify? Are you asking about product recommendations, help with selling on Bechedaw, or something else?";
          selectedListings = [];
          break;
        }
      }

      // If intent was browse_all_listings or product_search with results,
      // generate the product fallback with the filtered listings.
      if (
        intent === "browse_all_listings" ||
        (intent === "product_search" && extracted.keyword.length > 0)
      ) {
        selectedListings = listings.slice(0, limit);
        responseText = buildProductFallback(
          selectedListings,
          extracted.keyword,
          intent,
        );
      }

      const responseBody: AiAssistantResponse = {
        response: responseText,
        suggestedListings,
      };

      return res.status(200).json({
        success: true,
        data: responseBody,
      });
    } catch (error) {
      console.error("[AI Service] Unexpected error:", error);

      return res.status(500).json({
        success: false,
        data: null,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message:
            process.env.NODE_ENV === "development" && error instanceof Error
              ? error.message
              : "Something went wrong while processing your AI request.",
        },
      });
    }
  }
}

export const aiService = new AiService();
