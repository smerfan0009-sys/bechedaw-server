import type { ListingDoc } from "../../modules/listing/listing.model.js";

export interface GeminiPart {
  text?: string;
}

export interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

export interface GeminiCandidate {
  content?: GeminiContent;
  finishReason?: string;
  safetyRatings?: Array<{
    category: string;
    probability: string;
  }>;
}

export interface GeminiResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: {
    blockReason?: string;
  };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export interface GeminiError {
  code: string;
  message: string;
  status?: number;
}

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";

export interface ListingFilter {
  keyword?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
}

export interface AiSuggestedListing {
  id: string;
  title: string;
  price: number;
  condition: ListingDoc["condition"];
  imageUrl?: string;
  sellerName?: string;
}

export interface AiAssistantResponse {
  response: string;
  suggestedListings: AiSuggestedListing[];
}

export interface GeminiChatResult {
  response: string;
  suggestions: AiSuggestedListing[];
  error?: GeminiError;
}
