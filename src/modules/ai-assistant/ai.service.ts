import type { Request, Response } from "express";
import { aiChatQuerySchema, AI_ERRORS } from "./ai.validation.js";
import { AiRepository } from "./ai.repository.js";
import { geminiChat } from "../../infrastructure/gemini/client.js";
import type { AiAssistantResponse, AiSuggestedListing } from "../../infrastructure/gemini/types";

export class AiService {
  private repository: AiRepository;

  constructor() {
    this.repository = new AiRepository();
  }

  async handleChat(
    req: Request,
    res: Response,
  ): Promise<Response> {
    try {
      const query = req.query as unknown as {
        question?: string;
        category?: string;
        minPrice?: number;
        maxPrice?: number;
        condition?: string;
        limit?: number;
      };

      const parsed = aiChatQuerySchema.safeParse(query);

      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          data: null,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid query parameters",
            details: parsed.error.flatten(),
          },
        });
      }

      const { question, category, minPrice, maxPrice, condition, limit } =
        parsed.data;

      // Build filter for DB query
      const filter: {
        keyword?: string;
        categoryId?: string;
        minPrice?: number;
        maxPrice?: number;
        condition?: string;
      } = {
        keyword: question,
      };

      if (category) {
        filter.categoryId = category;
      }

      if (minPrice !== undefined) {
        filter.minPrice = minPrice;
      }

      if (maxPrice !== undefined) {
        filter.maxPrice = maxPrice;
      }

      if (condition) {
        filter.condition = condition;
      }

      // Query DB for approved, active listings
      const listings = await this.repository.findApproved(filter as any);

      // Build the prompt with listing context
      const userPrompt = require("../../infrastructure/gemini/prompts").buildUserPrompt(filter, listings);
      const constraint = require("../../infrastructure/gemini/prompts").CONSTRAINT_REMINDER;
      const fullPrompt = `${constraint}\n\n${userPrompt.replace("{{question}}", question || "")}`;

      // Get Gemini config from env
      const apiKey = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
      const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || 30000;

      // Call Gemini API
      const { response, suggestions, error } = await geminiChat(
        apiKey,
        model,
        fullPrompt,
        timeoutMs,
      );

      // Format suggestions from DB data (preferred) and any from AI text
      const formattedSuggestions: AiSuggestedListing[] = suggestions
        .slice(0, (limit as number) || 5)
        .map((s: any) => ({
          id: s.id || "",
          title: s.title,
          price: s.price,
          sellerName: s.sellerName,
          condition: s.condition,
          imageUrl: s.imageUrl,
        }));

      // If AI gave no suggestions but we have DB listings, use those
      if (formattedSuggestions.length === 0 && listings.length > 0) {
        const limitNum = Math.min((limit as number) || 5, listings.length);
        for (let i = 0; i < limitNum; i++) {
          formattedSuggestions.push(formatListingForAI(listings[i]));
        }
      }

      const responseBody: AiAssistantResponse = {
        response,
        suggestedListings: formattedSuggestions,
      };

      // If there's an error from Gemini but we have a response, still return it
      if (error && !response) {
        responseBody.error = error;
      }

      return res.json({
        success: true,
        data: responseBody,
        error: undefined,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return res.status(500).json({
        success: false,
        data: null,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message,
        },
      });
    }
  }
}

/** Format a DB listing into an AiSuggestedListing */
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

export const aiService = new AiService();