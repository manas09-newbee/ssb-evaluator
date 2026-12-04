const Groq = require("groq-sdk");
const { getGeminiApiKey } = require("./geminiClient");
const { validateWithSchema } = require("./aiSchemas");

const getGroqApiKey = () => {
  const key = process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim();
  return key || null;
};

const getGroqClient = () => {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    const err = new Error("GROQ_API_KEY is not configured.");
    err.code = "GROQ_UNCONFIGURED";
    throw err;
  }
  return new Groq({ apiKey });
};

const getGroqTextModel = () =>
  (process.env.GROQ_TEXT_MODEL && process.env.GROQ_TEXT_MODEL.trim()) || "llama-3.3-70b-versatile";

const getGroqVisionModel = () =>
  (process.env.GROQ_VISION_MODEL && process.env.GROQ_VISION_MODEL.trim()) ||
  "meta-llama/llama-4-scout-17b-16e-instruct";

const getGroqWhisperModel = () =>
  (process.env.GROQ_WHISPER_MODEL && process.env.GROQ_WHISPER_MODEL.trim()) || "whisper-large-v3-turbo";

function stripThinkingBlocks(text) {
  if (!text) return "";
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

async function generateWithGroq(prompt, imageBase64 = null) {
  const groq = getGroqClient();

  let messages = [];
  let model = getGroqTextModel();

  if (imageBase64) {
    model = getGroqVisionModel();
    messages = [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: { url: imageBase64 },
          },
        ],
      },
    ];
  } else {
    messages = [{ role: "user", content: prompt }];
  }

  const completion = await groq.chat.completions.create({
    messages,
    model,
    temperature: 0.1,
  });

  return stripThinkingBlocks(completion.choices?.[0]?.message?.content || "");
}

async function transcribeWithGroq(audioBuffer, filename = "answer.webm") {
  const groq = getGroqClient();

  if (!audioBuffer || !audioBuffer.length) {
    throw new Error("Audio buffer is empty.");
  }

  const fileForGroq = await Groq.toFile(audioBuffer, filename);
  const transcription = await groq.audio.transcriptions.create({
    file: fileForGroq,
    model: getGroqWhisperModel(),
    language: "en",
    response_format: "text",
  });

  return typeof transcription === "string" ? transcription.trim() : String(transcription || "").trim();
}

function withTimeout(promise, ms, label = "Operation") {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        const err = new Error(`${label} timed out after ${ms}ms`);
        err.code = "AI_TIMEOUT";
        reject(err);
      }
    }, ms);

    promise
      .then((res) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(res);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

function validateOutput(rawText, schema) {
  if (!rawText || !rawText.trim()) {
    throw new Error("AI returned an empty response.");
  }
  if (schema) {
    return validateWithSchema(rawText, schema);
  }
  return rawText.trim();
}

/**
 * Unified Gemini-primary, Groq-fallback executor with Zod schema validation.
 * Supports both options object and legacy positional arguments.
 */
async function callWithFallback(geminiCallOrOpts, promptArg, imageBase64Arg = null, timeoutMsArg = 20000) {
  let geminiCall = geminiCallOrOpts;
  let prompt = promptArg;
  let imageBase64 = imageBase64Arg;
  let timeoutMs = timeoutMsArg;
  let schema = null;
  let returnMetadata = false;

  if (typeof geminiCallOrOpts === "object" && geminiCallOrOpts !== null) {
    geminiCall = geminiCallOrOpts.geminiCall;
    prompt = geminiCallOrOpts.prompt;
    imageBase64 = geminiCallOrOpts.imageBase64 ?? null;
    timeoutMs = geminiCallOrOpts.timeoutMs ?? 20000;
    schema = geminiCallOrOpts.schema ?? null;
    returnMetadata = Boolean(geminiCallOrOpts.returnMetadata);
  }

  const hasGemini = Boolean(getGeminiApiKey());
  const hasGroq = Boolean(getGroqApiKey());

  if (!hasGemini && !hasGroq) {
    const configErr = new Error(
      "AI evaluation service is not configured. Please set GEMINI_API_KEY or GROQ_API_KEY."
    );
    configErr.code = "AI_UNCONFIGURED";
    configErr.statusCode = 503;
    throw configErr;
  }

  let geminiError = null;

  if (hasGemini && typeof geminiCall === "function") {
    try {
      const rawText = await withTimeout(geminiCall(), timeoutMs, "Gemini");
      const validated = validateOutput(rawText, schema);
      return returnMetadata ? { data: validated, provider: "gemini" } : validated;
    } catch (err) {
      geminiError = err;
      console.warn("[AI Fallback] Gemini failed:", err.message);

      // Controlled single retry on schema/JSON parse failure only (never on timeout or missing key)
      if (err.code !== "AI_TIMEOUT" && err.message && err.message.includes("JSON")) {
        try {
          const retryText = await withTimeout(geminiCall(), timeoutMs, "GeminiRetry");
          const validatedRetry = validateOutput(retryText, schema);
          return returnMetadata ? { data: validatedRetry, provider: "gemini" } : validatedRetry;
        } catch (retryErr) {
          geminiError = retryErr;
          console.warn("[AI Fallback] Gemini retry failed:", retryErr.message);
        }
      }
    }
  }

  if (hasGroq) {
    try {
      const groqText = await withTimeout(
        module.exports.generateWithGroq(prompt, imageBase64),
        timeoutMs,
        "Groq"
      );
      const validatedGroq = validateOutput(groqText, schema);
      return returnMetadata ? { data: validatedGroq, provider: "groq" } : validatedGroq;
    } catch (groqErr) {
      console.error("[AI Fallback] Groq failed:", groqErr.message);
      const combinedErr = new Error(
        `AI evaluation failed across providers (${geminiError?.message || "Gemini skipped"}; Groq: ${groqErr.message}).`
      );
      combinedErr.code = "AI_EVALUATION_FAILED";
      combinedErr.statusCode = 502;
      throw combinedErr;
    }
  }

  const finalErr = new Error(
    `Primary AI evaluation failed (${geminiError?.message || "unknown error"}) and fallback provider is not configured.`
  );
  finalErr.code = "AI_EVALUATION_FAILED";
  finalErr.statusCode = 502;
  throw finalErr;
}

module.exports = {
  generateWithGroq,
  transcribeWithGroq,
  callWithFallback,
  getGroqApiKey,
  getGroqTextModel,
  getGroqVisionModel,
  getGroqWhisperModel,
};