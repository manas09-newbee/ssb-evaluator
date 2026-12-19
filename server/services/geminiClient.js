const { GoogleGenAI } = require("@google/genai");

function getGeminiApiKey() {
  const key = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim();
  return key || null;
}

function getGeminiModel() {
  return (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.trim()) || "gemini-3-flash-preview";
}

function getGeminiClient() {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not configured.");
    err.code = "GEMINI_UNCONFIGURED";
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function generateWithGemini(contents, options = {}) {
  const ai = getGeminiClient();
  const model = getGeminiModel();
  const signal = options && options.signal ? options.signal : undefined;

  const config = {};
  if (signal) {
    config.abortSignal = signal;
  }
  if (options && typeof options.responseMimeType === "string" && options.responseMimeType.trim()) {
    config.responseMimeType = options.responseMimeType.trim();
  }
  if (options && Number.isFinite(options.maxOutputTokens) && options.maxOutputTokens > 0) {
    config.maxOutputTokens = Math.floor(options.maxOutputTokens);
  }
  if (options && typeof options.temperature === "number" && Number.isFinite(options.temperature)) {
    config.temperature = options.temperature;
  }
  if (
    options &&
    typeof options.thinkingLevel === "string" &&
    options.thinkingLevel.trim() &&
    /^gemini-3/i.test(model)
  ) {
    config.thinkingConfig = {
      thinkingLevel: options.thinkingLevel.trim(),
    };
  }
  if (options && typeof options.systemInstruction === "string" && options.systemInstruction.trim()) {
    config.systemInstruction = options.systemInstruction.trim();
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    ...(Object.keys(config).length > 0 ? { config } : {}),
  });
  return (response.text || "").trim();
}

module.exports = {
  getGeminiApiKey,
  getGeminiModel,
  getGeminiClient,
  generateWithGemini,
};
