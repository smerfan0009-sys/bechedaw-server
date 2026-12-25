import { ObjectId, type Filter, type Db } from "mongodb";

import { clientPromise } from "../../config/db.js";
import type { ListingDoc } from "../listing/listing.model.js";
import type { ListingFilter } from "../../infrastructure/gemini/types.js";

import {
  expandSearchTerms,
  GENERIC_PRODUCT_TERMS,
  getSearchTerms,
  normalizeProductQuery,
} from "./ai-search.utils.js";

let cachedDb: Db | null = null;

async function getDb(): Promise<Db> {
  if (cachedDb) {
    return cachedDb;
  }

  const client = await clientPromise;
  cachedDb = client.db("bechedaw");

  return cachedDb;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenizeText(value: string | undefined): Set<string> {
  if (!value) {
    return new Set();
  }

  return new Set(getSearchTerms(normalizeProductQuery(value)));
}

function calculateRelevance(
  listing: ListingDoc,
  primaryTerms: string[],
  expandedTerms: string[],
  normalizedPhrase: string,
): number {
  const title = listing.title ?? "";
  const description = listing.description ?? "";

  const titleTokens = tokenizeText(title);
  const descriptionTokens = tokenizeText(description);

  const normalizedTitle = normalizeProductQuery(title);
  const normalizedDescription = normalizeProductQuery(description);

  const isGenericQuery =
    primaryTerms.length > 0 &&
    primaryTerms.every((term) => GENERIC_PRODUCT_TERMS.has(term));

  let score = 0;
  let primaryTitleMatches = 0;
  let primaryDescriptionMatches = 0;

  // Exact phrase matches are highly relevant.
  if (normalizedPhrase && normalizedTitle.includes(normalizedPhrase)) {
    score += 25;
  }

  if (normalizedPhrase && normalizedDescription.includes(normalizedPhrase)) {
    score += 8;
  }

  // Primary keyword matches.
  for (const term of primaryTerms) {
    if (titleTokens.has(term)) {
      score += 12;
      primaryTitleMatches += 1;
    } else if (normalizedTitle.includes(term)) {
      score += 8;
      primaryTitleMatches += 1;
    }

    if (descriptionTokens.has(term)) {
      score += 3;
      primaryDescriptionMatches += 1;
    }
  }

  // Synonyms help generic searches such as "phone".
  // They receive lower scores when a specific brand is present.
  const synonymWeight = isGenericQuery ? 8 : 3;

  for (const term of expandedTerms) {
    if (primaryTerms.includes(term)) {
      continue;
    }

    if (titleTokens.has(term)) {
      score += synonymWeight;
    } else if (descriptionTokens.has(term)) {
      score += Math.max(1, Math.floor(synonymWeight / 2));
    }
  }

  // Avoid returning unrelated synonym-only results when the
  // customer provided a specific product or brand.
  if (
    !isGenericQuery &&
    primaryTitleMatches + primaryDescriptionMatches === 0
  ) {
    return 0;
  }

  return score;
}

export class AiRepository {
  async findApproved(filter: ListingFilter = {}): Promise<ListingDoc[]> {
    const db = await getDb();

    const where: Filter<ListingDoc> = {
      status: "approved",
    };

    if (filter.categoryId) {
      if (!ObjectId.isValid(filter.categoryId)) {
        return [];
      }

      where.categoryId = new ObjectId(filter.categoryId);
    }

    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      const priceFilter: { $gte?: number; $lte?: number } = {};

      if (filter.minPrice !== undefined) {
        priceFilter.$gte = filter.minPrice;
      }

      if (filter.maxPrice !== undefined) {
        priceFilter.$lte = filter.maxPrice;
      }

      where.price = priceFilter;
    }

    if (filter.condition) {
      where.condition = filter.condition;
    }

    const normalizedKeyword = filter.keyword
      ? normalizeProductQuery(filter.keyword)
      : "";

    const primaryTerms = getSearchTerms(normalizedKeyword);

    const expandedTerms = expandSearchTerms(primaryTerms);

    if (expandedTerms.length > 0) {
      where.$or = expandedTerms.flatMap((term) => {
        const escaped = escapeRegex(term);
        const wordRegex = `\\b${escaped}\\b`;

        return [
          {
            title: {
              $regex: wordRegex,
              $options: "i",
            },
          },
          {
            description: {
              $regex: wordRegex,
              $options: "i",
            },
          },
        ];
      });
    }

    // Keep MongoDB candidate retrieval bounded.
    // The results are ranked in application code afterward.
    const candidates = await db
      .collection<ListingDoc>("listings")
      .find(where)
      .sort({ createdAt: -1 })
      .limit(primaryTerms.length > 0 ? 100 : 20)
      .toArray();

    if (primaryTerms.length === 0) {
      console.log("[AI Repository] Browse approved listings:", {
        matchedCount: candidates.length,
        matchedTitles: candidates.map((listing) => listing.title),
      });

      return candidates;
    }

    const ranked = candidates
      .map((listing, originalIndex) => ({
        listing,
        originalIndex,
        score: calculateRelevance(
          listing,
          primaryTerms,
          expandedTerms,
          normalizedKeyword,
        ),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }

        // MongoDB initially sorted by newest first.
        return a.originalIndex - b.originalIndex;
      });

    const results = ranked.slice(0, 20).map((item) => item.listing);

    console.log("[AI Repository] Ranked listing search:", {
      keyword: normalizedKeyword,
      primaryTerms,
      expandedTerms,
      candidateCount: candidates.length,
      matchedCount: results.length,
      matchedTitles: results.map((listing) => listing.title),
    });

    return results;
  }
}
