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

  const response = await ai.models.generateContent({
    model,
    contents,
    ...(signal ? { config: { abortSignal: signal } } : {}),
  });
  return (response.text || "").trim();
}

module.exports = {
  getGeminiApiKey,
  getGeminiModel,
  getGeminiClient,
  generateWithGemini,
};
