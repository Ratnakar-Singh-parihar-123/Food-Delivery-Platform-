import axios from "axios";
import mongoose from "mongoose";

import MenuItem from "../models/MenuItem.js";
import Vendor from "../models/vendor.js";
import "../models/VendorCategory.js";
import "../models/FoodCategory.js";
import { getEffectiveAvailability } from "./vendorOperationsService.js";
import { ApiError } from "../utils/ApiError.js";

const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GEMINI_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_TIMEOUT_MS = 15000;
const MIN_TIMEOUT_MS = 3000;
const MAX_TIMEOUT_MS = 30000;
const MAX_CATALOG_CANDIDATES = 40;
const DEFAULT_RECOMMENDATION_LIMIT = 5;
const MAX_RECOMMENDATION_LIMIT = 10;

const PLACEHOLDER_KEY_PATTERNS = [
  /^your_/i,
  /^replace_with/i,
  /^sk-your/i,
  /^example/i,
  /^changeme/i,
];

const HINDI_TO_ENGLISH_HINTS = {
  तीखा: ["spicy", "masala", "mirchi", "hot", "chilli"],
  चटपटा: ["spicy", "chaat", "tangy", "masala"],
  मीठा: ["sweet", "dessert", "mithai", "gulab", "jamun", "halwa", "kheer"],
  शाकाहारी: ["veg", "vegetarian", "paneer", "dal"],
  मांसाहारी: ["non-veg", "chicken", "mutton", "fish", "egg"],
  पनीर: ["paneer"],
  चिकन: ["chicken"],
  मटन: ["mutton"],
  दाल: ["dal"],
  चावल: ["rice", "biryani", "pulao"],
  बिरयानी: ["biryani"],
  रोटी: ["roti", "naan", "chapati", "paratha"],
  पराठा: ["paratha"],
  नाश्ता: ["breakfast", "poha", "idli", "dosa", "paratha", "sandwich"],
  दोपहर: ["lunch", "thali", "meal"],
  रात: ["dinner", "thali", "meal"],
  हल्का: ["light", "soup", "salad", "khichdi", "idli"],
  चाय: ["tea", "chai"],
  कॉफी: ["coffee"],
  सस्ता: ["budget", "affordable"],
  सब्जी: ["sabzi", "curry", "veg"],
  teekha: ["spicy", "masala", "hot", "chilli"],
  chatpata: ["spicy", "chaat", "tangy", "masala"],
  meetha: ["sweet", "dessert", "mithai", "gulab", "halwa", "kheer"],
  shakahari: ["veg", "vegetarian", "paneer", "dal"],
  shaakahari: ["veg", "vegetarian", "paneer", "dal"],
  maansahari: ["non-veg", "chicken", "mutton", "fish", "egg"],
  nashta: ["breakfast", "poha", "idli", "dosa", "paratha", "sandwich"],
  halka: ["light", "soup", "salad", "khichdi", "idli"],
  sasta: ["budget", "affordable"],
  sabzi: ["sabzi", "curry", "veg"],
};

const STOP_WORDS = new Set([
  "i",
  "me",
  "my",
  "want",
  "need",
  "some",
  "something",
  "for",
  "and",
  "or",
  "the",
  "a",
  "an",
  "in",
  "on",
  "under",
  "below",
  "with",
  "to",
  "of",
  "is",
  "are",
  "please",
  "suggest",
  "recommend",
  "food",
  "dish",
  "dishes",
  "meal",
  "eat",
  "have",
  "good",
  "best",
  "मुझे",
  "कुछ",
  "खाना",
  "चाहिए",
  "है",
  "हैं",
  "में",
  "के",
  "का",
  "की",
  "को",
  "से",
  "और",
  "लिए",
  "अच्छा",
  "बताओ",
  "दिखाओ",
  "mujhe",
  "kuch",
  "khana",
  "chahiye",
  "hai",
  "ke",
  "ka",
  "ki",
  "aur",
  "liye",
  "batao",
]);

const isConfiguredSecret = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_KEY_PATTERNS.some((pattern) => pattern.test(trimmed));
};

export const resolveTimeoutMs = (
  rawTimeout = process.env.FOOD_ASSISTANT_TIMEOUT_MS,
) => {
  const parsed = Number.parseInt(String(rawTimeout ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_TIMEOUT_MS;
  }
  return Math.min(Math.max(parsed, MIN_TIMEOUT_MS), MAX_TIMEOUT_MS);
};

export const resolveAiProviderConfig = (env = process.env) => {
  const requestedProvider = String(env.AI_PROVIDER || "")
    .trim()
    .toLowerCase();
  const openAiKey = isConfiguredSecret(env.OPENAI_API_KEY)
    ? env.OPENAI_API_KEY.trim()
    : "";
  const geminiKey = isConfiguredSecret(env.GEMINI_API_KEY)
    ? env.GEMINI_API_KEY.trim()
    : "";

  if (
    requestedProvider &&
    requestedProvider !== "openai" &&
    requestedProvider !== "gemini"
  ) {
    throw new ApiError(
      503,
      `Food Assistant is misconfigured: unsupported AI_PROVIDER "${requestedProvider}". Supported values are "openai" or "gemini".`,
    );
  }

  if (requestedProvider === "openai" || (!requestedProvider && openAiKey)) {
    if (!openAiKey) {
      throw new ApiError(
        503,
        "Food Assistant is not configured on the server. Missing OPENAI_API_KEY.",
      );
    }
    return {
      provider: "openai",
      apiKey: openAiKey,
      model:
        String(env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL).trim() ||
        DEFAULT_OPENAI_MODEL,
      baseUrl: (
        String(env.OPENAI_BASE_URL || DEFAULT_OPENAI_BASE_URL).trim() ||
        DEFAULT_OPENAI_BASE_URL
      ).replace(/\/+$/, ""),
      timeoutMs: resolveTimeoutMs(env.FOOD_ASSISTANT_TIMEOUT_MS),
    };
  }

  if (requestedProvider === "gemini" || (!requestedProvider && geminiKey)) {
    if (!geminiKey) {
      throw new ApiError(
        503,
        "Food Assistant is not configured on the server. Missing GEMINI_API_KEY.",
      );
    }
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model:
        String(env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() ||
        DEFAULT_GEMINI_MODEL,
      baseUrl: (
        String(env.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE_URL).trim() ||
        DEFAULT_GEMINI_BASE_URL
      ).replace(/\/+$/, ""),
      timeoutMs: resolveTimeoutMs(env.FOOD_ASSISTANT_TIMEOUT_MS),
    };
  }

  throw new ApiError(
    503,
    "Food Assistant is not configured on the server. Missing AI provider credentials (OPENAI_API_KEY or GEMINI_API_KEY).",
  );
};

export const extractQueryPreferences = (prompt, options = {}) => {
  const normalized = String(prompt || "")
    .trim()
    .toLowerCase();

  let vegPreference = null;
  if (options.vegOnly === true) {
    vegPreference = "veg";
  } else {
    const mentionsNonVeg =
      /\bnon[\s-]?veg\b/i.test(normalized) ||
      /(मांसाहारी|maansahari|chicken|mutton|fish|prawn|seafood|egg|चिकन|मटन|मछली|अंडा)/i.test(
        normalized,
      );
    const mentionsVeg =
      /(?:^|[\s,.;!?])(pure[\s-]?veg|vegetarian|veg|shakahari|shaakahari)(?:$|[\s,.;!?])/i.test(
        normalized,
      ) || /(शाकाहारी|शुद्ध शाकाहारी|वेज)/i.test(normalized);

    if (mentionsVeg && !mentionsNonVeg) {
      vegPreference = "veg";
    } else if (mentionsNonVeg && !mentionsVeg) {
      vegPreference = "non-veg";
    }
  }

  let maxPrice = null;
  const priceMatch =
    normalized.match(
      /(?:under|below|within|less than|upto|up to|max|₹|rs\.?)\s*(\d{2,5})\b/i,
    ) ||
    normalized.match(
      /\b(\d{2,5})\s*(?:ke andar|se kam|tak|रुपये|रुपए|rupees?|rs\.?)\b/i,
    );
  if (priceMatch) {
    const parsedPrice = Number.parseInt(priceMatch[1], 10);
    if (Number.isFinite(parsedPrice) && parsedPrice > 0) {
      maxPrice = parsedPrice;
    }
  }

  const sortByPriceAsc =
    /\b(cheap|cheapest|budget|affordable|low price|sasta)\b/i.test(
      normalized,
    ) || /(सस्ता|कम दाम)/i.test(normalized);

  const rawTokens = normalized
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  const expandedKeywords = new Set();
  for (const token of rawTokens) {
    expandedKeywords.add(token);
    const hints = HINDI_TO_ENGLISH_HINTS[token];
    if (Array.isArray(hints)) {
      for (const hint of hints) {
        expandedKeywords.add(hint);
      }
    }
  }

  return {
    vegPreference,
    maxPrice,
    sortByPriceAsc,
    keywords: [...expandedKeywords],
  };
};

const formatRecommendationItem = (item) => {
  const vendor = item.vendor || {};
  const categoryName = item.foodCategory?.name || item.categoryId?.name || "";

  return {
    id: String(item._id),
    _id: String(item._id),
    name: item.name,
    description: item.description || "",
    price: Number(item.price),
    image: item.image || "",
    isVeg: item.isVeg ?? null,
    isAvailable: Boolean(item.isAvailable),
    categoryName,
    vendorId: String(vendor._id || item.vendorId),
    vendorName: vendor.businessName || "FoodMitra Kitchen",
    vendorType: "vendor",
    vendor: {
      _id: String(vendor._id || item.vendorId),
      businessName: vendor.businessName || "FoodMitra Kitchen",
      businessType: vendor.businessType || "restaurant",
      foodType: vendor.foodType || "veg_non_veg",
      isVeg: Boolean(vendor.isVeg),
      profileImage: vendor.profileImage || "",
    },
  };
};

export const fetchAvailableCatalogCandidates = async (preferences) => {
  const now = new Date();
  const vendorDocs = await Vendor.find({
    isActive: true,
    approvalStatus: "approved",
    isBlocked: false,
    isOnline: true,
    acceptingOrders: true,
    "availabilityRestriction.restricted": { $ne: true },
  })
    .select(
      "_id businessName businessType foodType isVeg profileImage description address.city address.locality rating isOnline acceptingOrders availabilityRestriction",
    )
    .lean();

  const availableVendors = vendorDocs.filter((vendor) => {
    const availability = getEffectiveAvailability(vendor, now);
    return (
      availability.isOnline &&
      availability.acceptingOrders &&
      !availability.restricted
    );
  });

  if (availableVendors.length === 0) {
    return { candidates: [], budgetMatched: true };
  }

  const vendorById = new Map(
    availableVendors.map((vendor) => [String(vendor._id), vendor]),
  );

  const baseItemFilter = {
    vendorId: { $in: availableVendors.map((vendor) => vendor._id) },
    isAvailable: true,
  };

  if (preferences.vegPreference === "veg") {
    baseItemFilter.isVeg = true;
  } else if (preferences.vegPreference === "non-veg") {
    baseItemFilter.isVeg = false;
  }

  let budgetMatched = true;
  let itemQueryFilter = { ...baseItemFilter };
  if (Number.isFinite(preferences.maxPrice)) {
    itemQueryFilter.price = { $lte: preferences.maxPrice };
  }

  const queryItems = (filter) =>
    MenuItem.find(filter)
      .select(
        "_id vendorId categoryId foodCategory name description price image isAvailable isVeg isPopular preparationTime sortOrder",
      )
      .populate({ path: "categoryId", select: "name isActive" })
      .populate({ path: "foodCategory", select: "name type isActive" })
      .sort(
        preferences.sortByPriceAsc
          ? { price: 1, isPopular: -1, sortOrder: 1 }
          : { isPopular: -1, sortOrder: 1, createdAt: -1 },
      )
      .limit(200)
      .lean();

  let rawItems = await queryItems(itemQueryFilter);

  if (rawItems.length === 0 && Number.isFinite(preferences.maxPrice)) {
    budgetMatched = false;
    rawItems = await queryItems(baseItemFilter);
  }

  const activeItems = rawItems.filter((item) => {
    if (item.categoryId && item.categoryId.isActive === false) return false;
    if (item.foodCategory && item.foodCategory.isActive === false) return false;
    return vendorById.has(String(item.vendorId));
  });

  const scoredItems = activeItems.map((item) => {
    const vendor = vendorById.get(String(item.vendorId));
    const searchableText = [
      item.name,
      item.description,
      item.categoryId?.name,
      item.foodCategory?.name,
      item.foodCategory?.type,
      vendor?.businessName,
      vendor?.businessType,
      vendor?.description,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    let score = item.isPopular ? 2 : 0;
    for (const keyword of preferences.keywords) {
      if (searchableText.includes(keyword)) {
        score += 5;
      }
    }
    if (preferences.sortByPriceAsc && Number.isFinite(Number(item.price))) {
      score += Math.max(0, 5 - Number(item.price) / 100);
    }

    return {
      ...item,
      vendor,
      _relevanceScore: score,
    };
  });

  scoredItems.sort((a, b) => {
    if (b._relevanceScore !== a._relevanceScore) {
      return b._relevanceScore - a._relevanceScore;
    }
    if (preferences.sortByPriceAsc) {
      return Number(a.price) - Number(b.price);
    }
    return 0;
  });

  return {
    candidates: scoredItems.slice(0, MAX_CATALOG_CANDIDATES),
    budgetMatched,
  };
};

const buildAiMessages = ({
  prompt,
  candidates,
  preferences,
  budgetMatched,
  limit,
}) => {
  const catalogForPrompt = candidates.map((item) => ({
    id: String(item._id),
    name: item.name,
    description: (item.description || "").slice(0, 140),
    priceInr: Number(item.price),
    isVeg: item.isVeg,
    category: item.foodCategory?.name || item.categoryId?.name || "General",
    vendorName: item.vendor?.businessName || "",
    vendorFoodType: item.vendor?.foodType || "veg_non_veg",
    city: item.vendor?.address?.city || "",
  }));

  const systemInstruction = [
    "You are FoodMitra Food Guide, an AI food assistant for an Indian food delivery platform.",
    "You understand natural food questions in English, Hindi (Devanagari), and Hinglish.",
    "Reply in the same language as the customer's question (Hindi/Hinglish if asked in Hindi/Hinglish, English if asked in English).",
    "You MUST ONLY recommend dishes from the provided CATALOG_ITEMS JSON array.",
    "NEVER invent dish names, vendors, prices, or IDs. Every ID in recommendedIds must exactly match an 'id' in CATALOG_ITEMS.",
    `Select at most ${limit} best matching dishes.`,
    "Consider vegetarian preferences, budget limits, food categories, and actual prices in INR (₹).",
    "If no dish in CATALOG_ITEMS fits the customer's exact constraint (for example, nothing is within their budget or dietary preference), be honest in 'answer' and set 'recommendedIds' to [].",
    'Respond ONLY with valid JSON matching: {"answer": "string", "recommendedIds": ["id1", "id2"]}.',
  ].join(" ");

  const userPayload = JSON.stringify({
    customerQuestion: prompt,
    detectedPreferences: {
      vegPreference: preferences.vegPreference,
      maxPriceInr: preferences.maxPrice,
      budgetMatched,
    },
    CATALOG_ITEMS: catalogForPrompt,
  });

  return { systemInstruction, userPayload };
};

const parseAiJsonResponse = (rawText) => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new ApiError(502, "Food Assistant returned an empty response.");
  }

  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ApiError(
      502,
      "Food Assistant returned an invalid response format.",
    );
  }

  if (!parsed || typeof parsed.answer !== "string" || !parsed.answer.trim()) {
    throw new ApiError(502, "Food Assistant returned an incomplete response.");
  }

  const recommendedIds = Array.isArray(parsed.recommendedIds)
    ? parsed.recommendedIds.map((id) => String(id).trim()).filter(Boolean)
    : [];

  return {
    answer: parsed.answer.trim(),
    recommendedIds,
  };
};

const usesCompletionTokensParam = (model) =>
  /^(gpt-5|o1|o3|o4)\b/i.test(String(model || "").trim());

const isIpv6UnreachableError = (error) => {
  const code = error?.code || error?.cause?.code;
  if (code === "EHOSTUNREACH" || code === "ENETUNREACH") return true;
  const msg = String(error?.message || "");
  return msg.includes("EHOSTUNREACH") || msg.includes("ENETUNREACH");
};

const postWithIpv4Fallback = async (url, payload, options) => {
  try {
    return await axios.post(url, payload, options);
  } catch (error) {
    if (isIpv6UnreachableError(error)) {
      return await axios.post(url, payload, { ...options, family: 4 });
    }
    throw error;
  }
};

const callOpenAiProvider = async (config, messages, signal) => {
  const usesNewTokenParam = usesCompletionTokensParam(config.model);
  const requestBody = {
    model: config.model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: messages.systemInstruction },
      { role: "user", content: messages.userPayload },
    ],
    ...(usesNewTokenParam
      ? { max_completion_tokens: 500 }
      : { temperature: 0.3, max_tokens: 500 }),
  };

  const response = await postWithIpv4Fallback(
    `${config.baseUrl}/chat/completions`,
    requestBody,
    {
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      timeout: config.timeoutMs,
      signal,
    },
  );

  return response.data?.choices?.[0]?.message?.content || "";
};

const callGeminiProvider = async (config, messages, signal) => {
  const response = await postWithIpv4Fallback(
    `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`,
    {
      systemInstruction: {
        parts: [{ text: messages.systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: messages.userPayload }],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 500,
        responseMimeType: "application/json",
      },
    },
    {
      headers: {
        "x-goog-api-key": config.apiKey,
        "Content-Type": "application/json",
      },
      timeout: config.timeoutMs,
      signal,
    },
  );

  return response.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
};

const sanitizeProviderMessage = (message) =>
  String(message || "")
    .replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_KEY]")
    .replace(/\bAIza[0-9A-Za-z_-]{15,}\b/g, "[REDACTED_KEY]")
    .slice(0, 300);

// const mapProviderError = (error, config) => {
//   if (error instanceof ApiError) {
//     return error;
//   }

//   const upstreamStatus = error?.response?.status;
//   const upstreamError = error?.response?.data?.error || {};
//   const upstreamCode = upstreamError?.code || null;
//   const upstreamType = upstreamError?.type || null;

//   console.error("[FoodAssistant] AI provider request failed:", {
//     provider: config?.provider,
//     model: config?.model,
//     upstreamStatus: upstreamStatus || null,
//     upstreamCode,
//     upstreamType,
//     axiosCode: error?.code || null,
//     message: sanitizeProviderMessage(upstreamError?.message || error?.message),
//   });

//   if (
//     error?.code === "ECONNABORTED" ||
//     error?.code === "ERR_CANCELED" ||
//     error?.name === "CanceledError" ||
//     error?.name === "AbortError"
//   ) {
//     return new ApiError(504, "Food Assistant timed out. Please try again.");
//   }

//   if (upstreamStatus === 401 || upstreamStatus === 403) {
//     return new ApiError(
//       503,
//       "Food Assistant AI provider authentication failed. Check server AI credentials.",
//     );
//   }
//   if (upstreamStatus === 404 || upstreamCode === "model_not_found") {
//     return new ApiError(
//       503,
//       `Configured AI model "${config?.model || "unknown"}" was not found or is not accessible. Check OPENAI_MODEL / GEMINI_MODEL.`,
//     );
//   }
//   if (upstreamStatus === 400) {
//     return new ApiError(
//       502,
//       "Food Assistant AI request was rejected by the provider. Check AI model configuration.",
//     );
//   }
//   if (upstreamStatus === 429) {
//     if (
//       upstreamCode === "insufficient_quota" ||
//       upstreamCode === "credit_balance_exhausted" ||
//       upstreamType === "insufficient_quota"
//     ) {
//       return new ApiError(
//         503,
//         "Food Assistant AI provider billing credits or quota are exhausted. Please check provider billing.",
//       );
//     }
//     return new ApiError(
//       429,
//       "Food Assistant AI service is currently rate-limited. Please try again shortly.",
//     );
//   }
//   if (upstreamStatus >= 500) {
//     return new ApiError(
//       502,
//       "Food Assistant AI provider is temporarily unavailable.",
//     );
//   }

//   return new ApiError(
//     502,
//     "Unable to reach the Food Assistant AI service. Please try again.",
//   );
// };

const mapProviderError = (error, config) => {
  if (error instanceof ApiError) {
    return error;
  }

  const responseData = error?.response?.data || {};
  const upstreamError = responseData.error || responseData;

  const upstreamStatus = error?.response?.status || null;
  const upstreamCode = upstreamError?.code || null;
  const upstreamType = upstreamError?.type || null;
  const providerStatus = String(
    upstreamError?.status || responseData?.status || "",
  ).toUpperCase();

  const providerMessage = String(
    upstreamError?.message || error?.message || "",
  );

  const normalizedMessage = providerMessage.toLowerCase();

  console.error("[FoodAssistant] AI provider request failed:", {
    provider: config?.provider,
    model: config?.model,
    upstreamStatus,
    upstreamCode,
    upstreamType,
    providerStatus,
    axiosCode: error?.code || null,
    message: sanitizeProviderMessage(providerMessage),
  });

  // Timeout and cancellation
  if (
    error?.code === "ECONNABORTED" ||
    error?.code === "ERR_CANCELED" ||
    error?.name === "CanceledError" ||
    error?.name === "AbortError"
  ) {
    return new ApiError(504, "Food Assistant timed out. Please try again.");
  }

  // Network errors
  if (
    error?.code === "ENOTFOUND" ||
    error?.code === "ECONNREFUSED" ||
    error?.code === "EHOSTUNREACH" ||
    error?.code === "ENETUNREACH"
  ) {
    return new ApiError(
      503,
      "Food Assistant is temporarily unable to connect to its AI service.",
    );
  }

  // Detect quota and billing errors from both OpenAI and Gemini
  const isQuotaError =
    upstreamCode === "insufficient_quota" ||
    upstreamCode === "credit_balance_exhausted" ||
    upstreamType === "insufficient_quota" ||
    providerStatus === "RESOURCE_EXHAUSTED" ||
    providerStatus === "QUOTA_EXCEEDED" ||
    normalizedMessage.includes("resource_exhausted") ||
    normalizedMessage.includes("quota exceeded") ||
    normalizedMessage.includes("quota limit") ||
    normalizedMessage.includes("billing hard limit") ||
    normalizedMessage.includes("credit balance");

  if (isQuotaError) {
    return new ApiError(
      503,
      "Food Assistant AI provider quota or billing limit has been exhausted. Please check your AI provider usage and billing.",
    );
  }

  // Rate limiting (not necessarily billing exhaustion)
  if (upstreamStatus === 429) {
    return new ApiError(
      429,
      "Food Assistant is receiving too many requests. Please try again shortly.",
    );
  }

  // Authentication and permission errors
  if (upstreamStatus === 401 || upstreamStatus === 403) {
    return new ApiError(
      503,
      "Food Assistant AI provider authentication or permission failed. Check your API key and provider access.",
    );
  }

  // Model not found
  if (
    upstreamStatus === 404 ||
    upstreamCode === "model_not_found" ||
    providerStatus === "NOT_FOUND"
  ) {
    return new ApiError(
      503,
      `Configured AI model "${config?.model || "unknown"}" was not found or is not accessible. Check your AI model configuration.`,
    );
  }

  // Invalid request
  if (upstreamStatus === 400) {
    return new ApiError(
      502,
      "Food Assistant AI request was rejected. Check the model and request configuration.",
    );
  }

  // Provider unavailable
  if (upstreamStatus >= 500) {
    return new ApiError(
      502,
      "Food Assistant AI provider is temporarily unavailable. Please try again later.",
    );
  }

  return new ApiError(
    502,
    "Unable to reach the Food Assistant AI service. Please try again.",
  );
};

export const askFoodAssistant = async ({
  prompt,
  vegOnly = false,
  limit = DEFAULT_RECOMMENDATION_LIMIT,
  aiClient = null,
}) => {
  const config = resolveAiProviderConfig();
  const safeLimit = Math.min(
    Math.max(
      Number.parseInt(String(limit), 10) || DEFAULT_RECOMMENDATION_LIMIT,
      1,
    ),
    MAX_RECOMMENDATION_LIMIT,
  );

  const preferences = extractQueryPreferences(prompt, { vegOnly });
  const { candidates, budgetMatched } =
    await fetchAvailableCatalogCandidates(preferences);

  if (candidates.length === 0) {
    const isHindi = /[\u0900-\u097F]/.test(prompt);
    return {
      answer: isHindi
        ? "क्षमा करें, अभी कोई उपलब्ध व्यंजन नहीं मिला। कृपया थोड़ी देर बाद फिर प्रयास करें।"
        : "Sorry, there are no available dishes matching your preferences right now. Please check back shortly.",
      recommendations: [],
    };
  }

  const messages = buildAiMessages({
    prompt,
    candidates,
    preferences,
    budgetMatched,
    limit: safeLimit,
  });

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), config.timeoutMs);

  let rawAiContent;
  try {
    if (typeof aiClient === "function") {
      rawAiContent = await aiClient({
        config,
        messages,
        signal: controller.signal,
      });
    } else if (config.provider === "gemini") {
      rawAiContent = await callGeminiProvider(
        config,
        messages,
        controller.signal,
      );
    } else {
      rawAiContent = await callOpenAiProvider(
        config,
        messages,
        controller.signal,
      );
    }
  } catch (error) {
    throw mapProviderError(error, config);
  } finally {
    clearTimeout(timeoutHandle);
  }

  const parsed = parseAiJsonResponse(rawAiContent);
  const candidateById = new Map(
    candidates.map((item) => [String(item._id), item]),
  );

  const seenIds = new Set();
  const verifiedRecommendations = [];
  for (const id of parsed.recommendedIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) continue;
    if (seenIds.has(id)) continue;
    const matchedItem = candidateById.get(id);
    if (!matchedItem) continue;
    seenIds.add(id);
    verifiedRecommendations.push(formatRecommendationItem(matchedItem));
    if (verifiedRecommendations.length >= safeLimit) break;
  }

  return {
    answer: parsed.answer,
    recommendations: verifiedRecommendations,
  };
};
