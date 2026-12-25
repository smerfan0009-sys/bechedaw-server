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

  return {
    keyword: normalizeProductQuery(normalized),
    condition,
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

      const filter: ListingFilter = {
        ...(category ? { categoryId: category } : {}),
        ...(minPrice !== undefined ? { minPrice } : {}),
        ...(maxPrice !== undefined ? { maxPrice } : {}),
        ...(extracted.condition ? { condition: extracted.condition } : {}),
        ...(intent === "product_search" && extracted.keyword
          ? { keyword: extracted.keyword }
          : {}),
      };

      console.log("[AI Service] Request:", {
        originalQuestion: question,
        intent,
        extractedKeyword: extracted.keyword,
        detectedCondition: extracted.condition,
        filters: filter,
      });

      let listings: ListingDoc[] = [];

      // FAQ questions must not trigger an unnecessary product search.
      if (intent !== "platform_faq") {
        // An empty product keyword must not accidentally return all listings.
        if (intent === "browse_all_listings" || extracted.keyword.length > 0) {
          listings = await this.repository.findApproved(filter);
        }
      }

      const selectedListings = listings.slice(0, limit);

      const suggestedListings = selectedListings.map(formatListingForAI);

      let responseText: string;

      if (intent === "platform_faq") {
        // Platform information is answered with Gemini using verified
        // platform knowledge. Product availability is not involved.
        responseText = buildFaqFallback();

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
        }
      } else {
        // Product availability and descriptions come directly from MongoDB.
        // Gemini cannot incorrectly claim that a real listing is unavailable.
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
