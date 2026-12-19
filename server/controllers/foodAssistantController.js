import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { askFoodAssistant } from "../services/foodAssistantService.js";

const MIN_PROMPT_LENGTH = 2;
const MAX_PROMPT_LENGTH = 500;

export const queryFoodAssistant = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new ApiError(400, "Request body must be a JSON object.");
  }

  const { prompt, vegOnly, limit } = req.body;

  if (typeof prompt !== "string") {
    throw new ApiError(400, "A food question prompt string is required.");
  }

  const trimmedPrompt = prompt.trim();
  if (trimmedPrompt.length < MIN_PROMPT_LENGTH) {
    throw new ApiError(
      400,
      `Prompt must be at least ${MIN_PROMPT_LENGTH} characters long.`,
    );
  }
  if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
    throw new ApiError(
      400,
      `Prompt cannot exceed ${MAX_PROMPT_LENGTH} characters.`,
    );
  }

  if (vegOnly !== undefined && typeof vegOnly !== "boolean") {
    throw new ApiError(400, "vegOnly must be a boolean when provided.");
  }

  if (limit !== undefined) {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 10) {
      throw new ApiError(400, "limit must be an integer between 1 and 10.");
    }
  }

  const result = await askFoodAssistant({
    prompt: trimmedPrompt,
    vegOnly: Boolean(vegOnly),
    limit,
  });

  return res.status(200).json({
    success: true,
    data: {
      answer: result.answer,
      recommendations: result.recommendations,
    },
  });
});
