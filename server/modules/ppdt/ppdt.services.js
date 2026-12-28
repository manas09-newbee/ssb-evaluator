const crypto = require("crypto");
const { z } = require("zod");
const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const {
  ppdtEvaluationSchema,
  ppdtOcrSchema,
  ppdtStoryGradingSchema,
} = require("../../services/aiSchemas");

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB decoded binary limit
const MIN_IMAGE_BYTES = 64;

const ALLOWED_IMAGE_MIME = new Map([
  ["image/jpeg", "image/jpeg"],
  ["image/jpg", "image/jpeg"],
  ["image/png", "image/png"],
  ["image/webp", "image/webp"],
]);

function hasValidMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

function validateAndParseBase64Image(base64Str) {
  if (!base64Str || typeof base64Str !== "string") {
    const err = new Error("Handwritten story image is required.");
    err.statusCode = 400;
    err.code = "INVALID_IMAGE";
    throw err;
  }

  const trimmed = base64Str.trim();
  const matches = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
  if (!matches || matches.length !== 3) {
    const err = new Error("Invalid image format. Please upload a JPEG, PNG, or WEBP photograph.");
    err.statusCode = 400;
    err.code = "INVALID_IMAGE";
    throw err;
  }

  const rawMime = matches[1].toLowerCase().trim();
  const normalizedMime = ALLOWED_IMAGE_MIME.get(rawMime);
  if (!normalizedMime) {
    const err = new Error(
      `Unsupported image format (${rawMime}). Only JPEG, PNG, and WEBP images are allowed.`
    );
    err.statusCode = 400;
    err.code = "INVALID_IMAGE_TYPE";
    throw err;
  }

  const base64Payload = matches[2].replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64Payload) || base64Payload.length % 4 !== 0) {
    const err = new Error("Corrupt image encoding detected. Please retake or re-upload the image.");
    err.statusCode = 400;
    err.code = "CORRUPT_IMAGE";
    throw err;
  }

  const buffer = Buffer.from(base64Payload, "base64");
  if (buffer.length < MIN_IMAGE_BYTES) {
    const err = new Error("Uploaded image file is empty or too small to read.");
    err.statusCode = 400;
    err.code = "CORRUPT_IMAGE";
    throw err;
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error(
      "Image exceeds the 5 MB limit after encoding. Please upload a smaller or compressed photo."
    );
    err.statusCode = 413;
    err.code = "IMAGE_TOO_LARGE";
    throw err;
  }

  if (!hasValidMagicBytes(buffer, normalizedMime)) {
    const err = new Error(
      "Image file contents are invalid or do not match the declared JPEG/PNG/WEBP format."
    );
    err.statusCode = 400;
    err.code = "CORRUPT_IMAGE";
    throw err;
  }

  return {
    mimeType: normalizedMime,
    base64Data: base64Payload,
    dataUrl: `data:${normalizedMime};base64,${base64Payload}`,
    sizeBytes: buffer.length,
  };
}

const ppdtOcrRequestSchema = z.object({
  image: z.string().min(1, "Handwritten story image is required."),
  pictureId: z.string().trim().max(120).optional().nullable(),
});

const ppdtRequestSchema = z
  .object({
    image: z.string().min(1).optional().nullable(),
    transcription: z.string().trim().min(5, "Story transcription is too short to evaluate.").max(8000).optional().nullable(),
    handwritingScore: z.number().min(0).max(10).optional().nullable(),
    pictureId: z.string().trim().max(120).optional().nullable(),
    piqId: z.string().trim().max(64).optional().nullable(),
  })
  .refine((data) => Boolean(data.image || data.transcription), {
    message: "Handwritten story image or transcription is required.",
  });

/**
 * Stage 1 (Fast Vision OCR): Extracts only handwritten transcription and penmanship score.
 * Keeps vision output compact (~150-350 tokens) for 2-4s turnaround.
 */
const extractHandwritingOcr = async (base64Image, options = {}) => {
  const validated = validateAndParseBase64Image(base64Image);

  const prompt = `Transcribe the candidate's handwritten SSB PPDT story from this photograph accurately and rate handwriting legibility.
Rules:
1. Transcribe word-for-word preserving original wording. Use "[illegible]" only for unreadable words.
2. Score handwritingScore from 0 to 10 (readability, spacing, neatness).
3. Return ONLY valid JSON with no markdown or extra commentary:
{"transcription":"string","handwritingScore":0}`;

  const imageHash = crypto
    .createHash("sha256")
    .update(validated.base64Data)
    .digest("hex")
    .slice(0, 16);
  const dedupeKey = options.userId
    ? `ppdt-ocr:${options.userId}:${options.pictureId || "unknown"}:${imageHash}`
    : null;

  const { data, provider, durationMs } = await callWithFallback({
    label: "PPDT-OCR",
    geminiCall: (signal) =>
      generateWithGemini(
        [
          prompt,
          {
            inlineData: {
              data: validated.base64Data,
              mimeType: validated.mimeType,
            },
          },
        ],
        {
          signal,
          responseMimeType: "application/json",
          thinkingLevel: "minimal",
          maxOutputTokens: 1024,
          temperature: 0.1,
        }
      ),
    prompt,
    imageBase64: validated.dataUrl,
    timeoutMs: 20000,
    groqTimeoutMs: 20000,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: 1024,
      temperature: 0.1,
    },
    schema: ppdtOcrSchema,
    returnMetadata: true,
    dedupeKey,
  });

  return {
    transcription: data.transcription,
    handwritingScore: data.handwritingScore,
    provider,
    durationMs,
  };
};

/**
 * Stage 2 (Fast Text Grading): Evaluates transcribed PPDT story using Groq Llama-3.3-70B primary
 * (~1.5-2.5s) with Gemini minimal-thinking fallback.
 */
const gradeTranscribedStory = async (transcription, handwritingScore = 7, options = {}) => {
  const cleanStory = String(transcription || "").trim();
  const safeHandwritingScore = Number.isFinite(Number(handwritingScore))
    ? Math.min(10, Math.max(0, Math.round(Number(handwritingScore) * 10) / 10))
    : 7;

  const prompt = `You are an expert SSB Assessor evaluating a candidate's PPDT (Picture Perception & Description Test) story.

Candidate Story:
"""
${cleanStory}
"""

Evaluate honestly and concisely:
1. grammarScore (0-10): grammar, syntax, punctuation
2. storyScore (0-10): thematic coherence, realistic hero action, past/present/future structure, practical outcome
3. Qualitative breakdown (1-2 crisp sentences each): narration, imagination, positivity, officerLikeQualities
4. Concise bullet arrays (2-4 items each): positiveIndicators, negativeIndicators, strengths, weaknesses, recommendations
5. Score all 9 OLQs (0-10): effectiveIntelligence, reasoning, initiative, leadership, cooperation, communication, responsibility, courage, selfConfidence

Return ONLY valid JSON matching this schema:
{
  "grammarScore": 0,
  "storyScore": 0,
  "narration": "string",
  "imagination": "string",
  "positivity": "string",
  "officerLikeQualities": "string",
  "positiveIndicators": ["string"],
  "negativeIndicators": ["string"],
  "strengths": ["string"],
  "weaknesses": ["string"],
  "recommendations": ["string"],
  "olqScores": {
    "effectiveIntelligence": 0,
    "reasoning": 0,
    "initiative": 0,
    "leadership": 0,
    "cooperation": 0,
    "communication": 0,
    "responsibility": 0,
    "courage": 0,
    "selfConfidence": 0
  }
}`;

  const storyHash = crypto
    .createHash("sha256")
    .update(cleanStory)
    .digest("hex")
    .slice(0, 16);
  const dedupeKey = options.userId
    ? `ppdt-grade:${options.userId}:${options.pictureId || "unknown"}:${storyHash}`
    : null;

  const { data, provider } = await callWithFallback({
    label: "PPDT-Grade",
    primaryProvider: "groq",
    geminiCall: (signal) =>
      generateWithGemini(prompt, {
        signal,
        responseMimeType: "application/json",
        thinkingLevel: "minimal",
        maxOutputTokens: 2048,
        temperature: 0.15,
      }),
    prompt,
    timeoutMs: 18000,
    groqTimeoutMs: 15000,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: 2048,
      temperature: 0.15,
    },
    schema: ppdtStoryGradingSchema,
    returnMetadata: true,
    dedupeKey,
  });

  return {
    transcription: cleanStory,
    handwritingScore: safeHandwritingScore,
    ...data,
    provider,
  };
};

const evaluateHandwrittenStory = async (base64Image, options = {}) => {
  const validated = validateAndParseBase64Image(base64Image);

  const prompt = `
You are an expert SSB Assessor specializing in PPDT (Picture Perception & Description Test).

Analyze this photograph of a candidate's handwritten story and perform these tasks honestly and strictly:

1. OCR Transcription: Carefully transcribe the handwritten text word-for-word. Preserve original wording as written. If parts are illegible, note "[illegible]" only for those words while keeping what can be read.
2. Penmanship & Language Scores (0-10):
   - handwritingScore: readability and neatness of handwriting
   - grammarScore: grammatical accuracy, sentence structure, punctuation
   - storyScore: thematic coherence, realistic hero action, and logical positive outcome
3. Qualitative Narrative Evaluation:
   - narration: clarity, flow, and structure (past/present/future progression)
   - imagination: originality and practical realism of the plot
   - positivity: constructiveness and optimism of the central theme
   - officerLikeQualities: concise summary of observed OLQs in the story
4. Extract positiveIndicators, negativeIndicators, strengths, weaknesses, and concrete recommendations.
5. Score all 9 OLQs out of 10 (0-10):
   - effectiveIntelligence
   - reasoning
   - initiative
   - leadership
   - cooperation
   - communication
   - responsibility
   - courage
   - selfConfidence

Return ONLY a valid JSON object. No markdown, no code fences, no commentary.

Expected JSON Structure:
{
  "transcription": "string",
  "handwritingScore": 0,
  "grammarScore": 0,
  "storyScore": 0,
  "narration": "string",
  "imagination": "string",
  "positivity": "string",
  "officerLikeQualities": "string",
  "positiveIndicators": ["string"],
  "negativeIndicators": ["string"],
  "strengths": ["string"],
  "weaknesses": ["string"],
  "recommendations": ["string"],
  "olqScores": {
    "effectiveIntelligence": 0,
    "reasoning": 0,
    "initiative": 0,
    "leadership": 0,
    "cooperation": 0,
    "communication": 0,
    "responsibility": 0,
    "courage": 0,
    "selfConfidence": 0
  }
}
`;

  const imageHash = crypto
    .createHash("sha256")
    .update(validated.base64Data)
    .digest("hex")
    .slice(0, 16);
  const dedupeKey = options.userId
    ? `ppdt:${options.userId}:${options.pictureId || "unknown"}:${imageHash}`
    : null;

  const { data, provider } = await callWithFallback({
    label: "PPDT-SingleShot",
    geminiCall: (signal) =>
      generateWithGemini(
        [
          prompt,
          {
            inlineData: {
              data: validated.base64Data,
              mimeType: validated.mimeType,
            },
          },
        ],
        {
          signal,
          responseMimeType: "application/json",
          thinkingLevel: "minimal",
          maxOutputTokens: 2048,
          temperature: 0.15,
        }
      ),
    prompt,
    imageBase64: validated.dataUrl,
    timeoutMs: 25000,
    groqTimeoutMs: 25000,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: 2048,
      temperature: 0.15,
    },
    schema: ppdtEvaluationSchema,
    returnMetadata: true,
    dedupeKey,
  });

  return {
    ...data,
    provider,
  };
};

module.exports = {
  MAX_IMAGE_BYTES,
  validateAndParseBase64Image,
  ppdtOcrRequestSchema,
  ppdtRequestSchema,
  extractHandwritingOcr,
  gradeTranscribedStory,
  evaluateHandwrittenStory,
};