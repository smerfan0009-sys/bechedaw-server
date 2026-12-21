import type { ListingDoc } from "../../modules/listing/listing.model.js";

export interface GeminiResponse {
  candidates: GeminiCandidate[];
  model: string;
  usage: GeminiUsage;
}

export interface GeminiCandidate {
  content: GeminiContent;
  role: string;
  finishReason?: string;
  safetyRatings?: GeminiSafetyRating[];
}

export interface GeminiContent {
  role: string;
  parts: GeminiPart[];
}

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiUsage {
  promptTokenCount: number;
  candidatesTokenCount: number;
  totalTokenCount: number;
}

export interface GeminiSafetyRating {
  category: string;
  probability: string;
}

export interface GeminiError {
  code: string;
  message: string;
  status?: number;
}

/** Filter options for listing search within Gemini context */
export interface ListingFilter {
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: "new" | "used" | "refurbished";
  keyword?: string;
}

/** Result returned to the AI chat caller */
export interface AiAssistantResponse {
  response: string;
  suggestedListings: AiSuggestedListing[];
  error?: string;
}

export interface AiSuggestedListing {
  id: string;
  title: string;
  price: number;
  sellerName?: string;
  condition?: string;
  imageUrl?: string;
}