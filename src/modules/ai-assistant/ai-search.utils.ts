export type AiIntent =
  | "greeting"
  | "general_conversation"
  | "platform_faq"
  | "browse_all_listings"
  | "product_search"
  | "selling_help"
  | "unclear";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "we",
  "us",
  "you",
  "your",
  "need",
  "want",
  "looking",
  "look",
  "searching",
  "please",
  "do",
  "does",
  "did",
  "have",
  "has",
  "any",
  "is",
  "are",
  "was",
  "were",
  "there",
  "can",
  "could",
  "would",
  "should",
  "show",
  "find",
  "get",
  "give",
  "tell",
  "details",
  "detail",
  "information",
  "info",
  "product",
  "products",
  "item",
  "items",
  "in",
  "at",
  "on",
  "from",
  "under",
  "below",
  "above",
  "with",
  "and",
  "or",
  "of",
  "to",
  "for",
  "about",
  "me",
  "it",
  "its",
  "e",
  "g",
  "apnader",
  "apnara",
  "apnar",
  "kase",
  "ache",
  "ase",
  "ase?",
  "ache?",
  "ki",
  "kon",
  "kono",
  "chai",
  "lagbe",
  "dekhte",
  "dekhao",
  "dao",
  "parbo",
  "pawa",
  "jabe",
  "hobe",
  "amar",
  "jonno",
  "nai",
  "khujtesi",
  "khujchi",
  "korbo",
  "korte",
  "hoy",
  "hobe",
  "er",
  "ta",
  "ekta",
  "please",
]);

const SPELLING_CORRECTIONS: Record<string, string> = {
  guiter: "guitar",
  gitar: "guitar",
  guitarr: "guitar",
  samsng: "samsung",
  samsun: "samsung",
  iphon: "iphone",
  iphnoe: "iphone",
  headfone: "headphone",
  hedphone: "headphone",
  headphons: "headphone",
};

const WORD_NORMALIZATION: Record<string, string> = {
  phones: "phone",
  mobiles: "mobile",
  smartphones: "smartphone",
  guitars: "guitar",
  headphones: "headphone",
  earphones: "earphone",
  electronics: "electronic",
  listings: "listing",
  jackets: "jacket",
  tables: "table",
};

const PRODUCT_SYNONYMS: Record<string, string[]> = {
  phone: ["mobile", "smartphone", "iphone", "samsung", "galaxy"],
  mobile: ["phone", "smartphone", "iphone", "samsung", "galaxy"],
  smartphone: ["phone", "mobile", "iphone", "samsung", "galaxy"],
};

export const GENERIC_PRODUCT_TERMS = new Set([
  "phone",
  "mobile",
  "smartphone",
  "device",
]);

const FAQ_PATTERNS: RegExp[] = [
  /\bhow\s+(?:do|can)\s+i\s+(?:sell|become|create|buy|pay|track|cancel|refund)\b/i,
  /\bhow\s+to\s+(?:sell|become\s+a\s+seller|create\s+a?\s*listing|buy|pay|track)\b/i,
  /\bhow\s+(?:does|do)\s+(?:the\s+)?(?:payment|checkout|order|refund|delivery|shipping|review)\b/i,
  /\b(?:become|apply\s+to\s+become)\s+(?:a\s+)?seller\b/i,
  /\b(?:seller|selling)\s+(?:application|approval|process)\b/i,
  /\b(?:create|post|publish)\s+(?:a\s+)?listing\b/i,
  /\b(?:payment|order|refund|delivery|shipping|review)\s+(?:status|process|policy|work)\b/i,
  /\bhow\s+can\s+i\s+track\s+(?:my\s+)?order\b/i,

  // Common Banglish platform questions
  /\b(?:kivabe|ki\s+vabe).*(?:sell|bech|bikri|seller|listing|kin|payment|order)\b/i,
  /\b(?:seller|sell|bikri|bech).*(?:hobo|korbo|korte|application|approval)\b/i,
  /\b(?:payment|order|refund).*(?:kivabe|ki\s+vabe|ki\s+kore)\b/i,
];

const BROWSE_PATTERNS: RegExp[] = [
  /\b(?:show|list|browse)\s+(?:me\s+)?(?:all|available)\s+(?:the\s+)?(?:products?|listings?|items?)\b/i,
  /\b(?:all|available)\s+(?:the\s+)?(?:products?|listings?|items?)\b/i,
  /\bwhat\s+products?\s+(?:do\s+you\s+have|are\s+available)\b/i,
  /\bwhat\s+items?\s+(?:do\s+you\s+have|are\s+available)\b/i,
  /\bwhat\s+do\s+you\s+have\b/i,
  /\bshow\s+me\s+everything\b/i,
  /\blist\s+everything\b/i,

  // Banglish broad inventory questions
  /\b(?:ki\s+ki|kon\s+kon)\b.*\b(?:product|listing|item)\b/i,
  /\b(?:apnader|apnar)\b.*\b(?:ki\s+ki|kon\s+kon)\b.*\b(?:product|listing|item)\b/i,
];

export function detectAiIntent(question: string): AiIntent {
  const normalized = question.trim().replace(/\s+/g, " ");

  // 1. Greetings - never trigger a product search.
  const greetingPatterns = [
    /^(hi|hello|hey|hii|hiiya|hello there|hi there)$/i,
    /^assalamu\s+alaikum/i,
    /^salam$/i,
  ];
  if (greetingPatterns.some((pattern) => pattern.test(normalized))) {
    return "greeting";
  }

  // 2. Platform FAQ questions - answered with verified knowledge, no product search.
  if (FAQ_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return "platform_faq";
  }

  // General platform informational questions
  const platformInfoPatterns = [
    /\bwhat\s+is\b.*[Bb]echedaw\b/i,
    /\babout\s+[Bb]echedaw\b/i,
    /\bhow\s+does\s+[Bb]echedaw\b/i,
    /\b(?:features|working|function).*(?:of|on|with)\s+[Bb]echedaw\b/i,
  ];
  if (platformInfoPatterns.some((pattern) => pattern.test(normalized))) {
    return "platform_faq";
  }

  // Banglish platform questions
  const banglishFaqPatterns = [
    /\b(?:kivabe|ki\s+vabe).*(?:sell|bech|bikri|seller|listing|kin|payment|order)\b/i,
    /\b(?:seller|sell|bikri|bech).*(?:hobo|korbo|korte|application|approval)\b/i,
    /\b(?:payment|order|refund).*(?:kivabe|ki\s+vabe|ki\s+kore)\b/i,
  ];
  if (banglishFaqPatterns.some((pattern) => pattern.test(normalized))) {
    return "platform_faq";
  }

  // 3. General conversation - never trigger a product search.
  const generalConversationPatterns = [
    /\bhow\s+are(you)?\??\s*$/i,
    /\bhow\s+are\s+you\??\s*$/i,
    /\bthank(s|you)\b/i,
    /\bwelcome\b/i,
    /\bgood\b.*\b(morning|afternoon|evening)\b/i,
    /\b(you're|you are).*(?:well|good|fine)\b/i,
    /\b(sorry|excuse)\b/i,
  ];
  if (generalConversationPatterns.some((pattern) => pattern.test(normalized))) {
    return "general_conversation";
  }

  // 4. Selling help questions
  const sellingHelpPatterns = [
    /\b(?:how|kivabe).*(?:sell|become|create|post)\s+listing\b/i,
    /\b(?:become|apply\s+to\s+become)\s+(?:a\s+)?seller\b/i,
    /\b(?:seller|selling)\s+(?:application|approval|process)\b/i,
    /\b(?:create|post|publish)\s+(?:a\s+)?listing\b/i,
  ];
  if (sellingHelpPatterns.some((pattern) => pattern.test(normalized))) {
    return "selling_help";
  }

  // 5. Browse all listings patterns
  if (BROWSE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return "browse_all_listings";
  }

  // 6. Product search - genuine product search requests
  // Check if the question contains a product-related keyword that indicates a search
  const productSearchIndicators = [
    /\b(?:find|search|look\s+for|need|want|under|above|below|price|tk|taka|bdT)\b/i,
    /\b(?:furniture|mobile|phone|laptop|electronics|table|chair|bed|sofa)\b/i,
  ];
  const hasProductIndicator =
    productSearchIndicators.some((pattern) => pattern.test(normalized));

  if (hasProductIndicator) {
    return "product_search";
  }

  // 7. Unclear - ask for clarification
  return "unclear";
}

function normalizeWord(word: string): string {
  const corrected = SPELLING_CORRECTIONS[word] ?? word;

  return WORD_NORMALIZATION[corrected] ?? corrected;
}

/**
 * Converts English/Banglish product queries into searchable keywords.
 *
 * Examples:
 * "i need e samsung phones" -> "samsung phone"
 * "i need guiter" -> "guitar"
 * "samsung phone nai?" -> "samsung phone"
 */
export function normalizeProductQuery(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const words = normalized
    .split(/\s+/)
    .map(normalizeWord)
    .filter((word) => word.length > 0 && !STOP_WORDS.has(word));

  return [...new Set(words)].join(" ");
}

/**
 * Returns the primary words from a normalized product query.
 */
export function getSearchTerms(keyword: string): string[] {
  return [
    ...new Set(
      keyword
        .split(/\s+/)
        .map((word) => word.trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * Adds carefully selected product synonyms for broader matching.
 */
export function expandSearchTerms(primaryTerms: string[]): string[] {
  const expanded = new Set(primaryTerms);

  for (const term of primaryTerms) {
    for (const synonym of PRODUCT_SYNONYMS[term] ?? []) {
      expanded.add(synonym);
    }
  }

  return [...expanded];
}
