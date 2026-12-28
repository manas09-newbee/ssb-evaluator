const { z } = require("zod");

const boundedScore = (min, max) =>
  z.preprocess((val) => {
    const num = typeof val === "string" ? Number(val) : val;
    if (typeof num !== "number" || Number.isNaN(num)) return val;
    return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
  }, z.number().min(min).max(max));

const stringList = z.preprocess(
  (val) => (Array.isArray(val) ? val.map((s) => String(s).trim()).filter(Boolean) : val),
  z.array(z.string().min(1))
);

const questionBankSchema = z.object({
  introduction: z.array(z.string().trim().min(1)).min(1),
  family: z.array(z.string().trim().min(1)).min(1),
  familyRapidFire: z.array(z.string().trim().min(1)).min(1),
  education: z.array(z.string().trim().min(1)).min(1),
  educationRapidFire: z.array(z.string().trim().min(1)).min(1),
  responsibilities: z.array(z.string().trim().min(1)).min(1),
  achievements: z.array(z.string().trim().min(1)).min(1),
  failures: z.array(z.string().trim().min(1)).min(1),
  leadership: z.array(z.string().trim().min(1)).min(1),
  hobbies: z.array(z.string().trim().min(1)).min(1),
  defenceMotivation: z.array(z.string().trim().min(1)).min(1),
  currentAffairs: z.array(z.string().trim().min(1)).min(1),
  situational: z.array(z.string().trim().min(1)).min(1),
  closing: z.array(z.string().trim().min(1)).min(1),
});

const contradictionAnalysisSchema = z.object({
  contradictionDetected: z.boolean(),
  findings: z.string().trim().default(""),
  deepDiveQuestion: z.string().trim().min(1).nullable(),
});

const interviewReportSchema = z.object({
  overallScore: boundedScore(0, 100),
  communication: boundedScore(0, 10),
  reasoning: boundedScore(0, 10),
  leadership: boundedScore(0, 10),
  socialAdaptability: boundedScore(0, 10),
  effectiveIntelligence: boundedScore(0, 10),
  initiative: boundedScore(0, 10),
  responsibility: boundedScore(0, 10),
  courage: boundedScore(0, 10),
  selfConfidence: boundedScore(0, 10),
  strengths: stringList.default([]),
  weaknesses: stringList.default([]),
  contradictions: stringList.default([]),
  recommendationSummary: z.string().trim().min(1),
});

const ppdtEvaluationSchema = z.object({
  transcription: z.string().trim().min(1),
  handwritingScore: boundedScore(0, 10),
  grammarScore: boundedScore(0, 10),
  storyScore: boundedScore(0, 10),
  narration: z.string().trim().default(""),
  imagination: z.string().trim().default(""),
  positivity: z.string().trim().default(""),
  officerLikeQualities: z.string().trim().default(""),
  positiveIndicators: stringList.default([]),
  negativeIndicators: stringList.default([]),
  strengths: stringList.default([]),
  weaknesses: stringList.default([]),
  recommendations: stringList.default([]),
  olqScores: z.object({
    effectiveIntelligence: boundedScore(0, 10),
    reasoning: boundedScore(0, 10),
    initiative: boundedScore(0, 10),
    leadership: boundedScore(0, 10),
    cooperation: boundedScore(0, 10),
    communication: boundedScore(0, 10),
    responsibility: boundedScore(0, 10),
    courage: boundedScore(0, 10),
    selfConfidence: boundedScore(0, 10),
  }),
});

const ppdtOcrSchema = z.object({
  transcription: z.string().trim().min(1),
  handwritingScore: boundedScore(0, 10),
});

const ppdtStoryGradingSchema = z.object({
  grammarScore: boundedScore(0, 10),
  storyScore: boundedScore(0, 10),
  narration: z.string().trim().default(""),
  imagination: z.string().trim().default(""),
  positivity: z.string().trim().default(""),
  officerLikeQualities: z.string().trim().default(""),
  positiveIndicators: stringList.default([]),
  negativeIndicators: stringList.default([]),
  strengths: stringList.default([]),
  weaknesses: stringList.default([]),
  recommendations: stringList.default([]),
  olqScores: z.object({
    effectiveIntelligence: boundedScore(0, 10),
    reasoning: boundedScore(0, 10),
    initiative: boundedScore(0, 10),
    leadership: boundedScore(0, 10),
    cooperation: boundedScore(0, 10),
    communication: boundedScore(0, 10),
    responsibility: boundedScore(0, 10),
    courage: boundedScore(0, 10),
    selfConfidence: boundedScore(0, 10),
  }),
});

const answerStudioQuestionItemSchema = z.object({
  category: z.enum([
    "personal_awareness",
    "family_relationships",
    "education_academics",
    "hobbies_interests",
    "achievements_responsibilities",
    "friends_social",
    "defence_motivation",
  ]),
  question: z.string().trim().min(5),
  whyGenerated: z.string().trim().default(""),
  answerSource: z.enum(["piq_based", "partially_personalized", "illustrative"]),
  modelAnswer: z.string().trim().min(10),
  modelAnswerRationale: z.string().trim().default(""),
  piqDetailsUsed: stringList.default([]),
  missingDetails: stringList.default([]),
  personalizationTips: stringList.default([]),
  reflectionQuestions: stringList.default([]),
  suggestedFollowUps: stringList.default([]),
});

const answerStudioBatchSchema = z.object({
  questions: z.array(answerStudioQuestionItemSchema).min(1),
});

const answerStudioReviewSchema = z.object({
  suggestedAnswer: z.string().trim().min(1),
  explanationOfChanges: z.string().trim().default(""),
  changesSummary: stringList.default([]),
  strengths: stringList.default([]),
  improvements: stringList.default([]),
  missingInformation: stringList.default([]),
  consistencyNotes: z.string().trim().default(""),
  criteria: z
    .object({
      relevance: z.string().trim().default(""),
      clarity: z.string().trim().default(""),
      authenticity: z.string().trim().default(""),
      completeness: z.string().trim().default(""),
      specificity: z.string().trim().default(""),
      communication: z.string().trim().default(""),
      followUpRisk: z.string().trim().default(""),
    })
    .default({}),
  followUpQuestions: stringList.default([]),
});

function extractBalancedJsonObject(text) {
  const start = text.indexOf("{");
  if (start === -1) return { candidate: null, balanced: false, truncated: false };

  let depth = 0;
  let squareDepth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return {
          candidate: text.slice(start, i + 1),
          balanced: squareDepth === 0,
          truncated: false,
        };
      }
    } else if (ch === "[") {
      squareDepth += 1;
    } else if (ch === "]") {
      squareDepth -= 1;
    }
  }

  return {
    candidate: text.slice(start),
    balanced: false,
    truncated: depth > 0 || squareDepth > 0 || inString,
  };
}

function stripTrailingCommasOutsideStrings(jsonText) {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ",") {
      let j = i + 1;
      while (j < jsonText.length && /\s/.test(jsonText[j])) j++;
      if (jsonText[j] === "}" || jsonText[j] === "]") {
        continue;
      }
    }
    out += ch;
  }

  return out;
}

function makeJsonError(message, code = "AI_INVALID_JSON") {
  const err = new Error(message);
  err.code = code;
  return err;
}

function parseCleanJSON(text) {
  if (!text || typeof text !== "string") {
    throw makeJsonError("AI response was empty.", "AI_EMPTY_RESPONSE");
  }
  const stripped = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const cleaned = stripped
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  if (!cleaned) {
    throw makeJsonError("AI response was empty.", "AI_EMPTY_RESPONSE");
  }

  try {
    return JSON.parse(cleaned);
  } catch (directErr) {
    const { candidate, balanced, truncated } = extractBalancedJsonObject(cleaned);
    if (!candidate) {
      throw makeJsonError("AI output did not contain valid JSON.", "AI_INVALID_JSON");
    }

    if (truncated || !balanced) {
      throw makeJsonError(
        "AI output JSON appears truncated or incomplete.",
        "AI_TRUNCATED"
      );
    }

    try {
      return JSON.parse(candidate);
    } catch {
      const noTrailingCommas = stripTrailingCommasOutsideStrings(candidate);
      try {
        return JSON.parse(noTrailingCommas);
      } catch (repairErr) {
        throw makeJsonError(
          `AI output contained malformed JSON (${repairErr.message || directErr.message}).`,
          "AI_INVALID_JSON"
        );
      }
    }
  }
}

function validateWithSchema(text, schema) {
  const parsed = parseCleanJSON(text);
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    throw makeJsonError(
      `AI response schema validation failed (${details})`,
      "AI_SCHEMA_INVALID"
    );
  }
  return result.data;
}

module.exports = {
  questionBankSchema,
  contradictionAnalysisSchema,
  interviewReportSchema,
  ppdtEvaluationSchema,
  ppdtOcrSchema,
  ppdtStoryGradingSchema,
  answerStudioQuestionItemSchema,
  answerStudioBatchSchema,
  answerStudioReviewSchema,
  parseCleanJSON,
  validateWithSchema,
};
