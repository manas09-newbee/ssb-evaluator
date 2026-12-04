const Groq = require("groq-sdk");
const { getGeminiApiKey } = require("./geminiClient");
const { validateWithSchema } = require("./aiSchemas");
const { aiSemaphore, runSingleFlight } = require("./aiLimiter");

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

async function generateWithGroq(prompt, imageBase64 = null, options = {}) {
  const groq = getGroqClient();
  const signal = options && options.signal ? options.signal : undefined;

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

  const completion = await groq.chat.completions.create(
    {
      messages,
      model,
      temperature: 0.1,
    },
    signal ? { signal } : undefined
  );

  return stripThinkingBlocks(completion.choices?.[0]?.message?.content || "");
}

function executeWithAbortTimeout(taskFn, ms, label = "Operation", parentSignal = null) {
  const controller = new AbortController();
  let settled = false;
  let timedOut = false;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (parentSignal && onParentAbort) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    };

    const onParentAbort = () => {
      if (!controller.signal.aborted) {
        const abortErr = new Error(`${label} aborted by caller`);
        abortErr.code = "AI_ABORTED";
        abortErr.name = "AbortError";
        controller.abort(abortErr);
      }
      if (!settled) {
        settled = true;
        cleanup();
        reject(controller.signal.reason);
      }
    };

    if (parentSignal) {
      if (parentSignal.aborted) {
        const abortErr = new Error(`${label} aborted before starting`);
        abortErr.code = "AI_ABORTED";
        abortErr.name = "AbortError";
        return reject(abortErr);
      }
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      const timeoutErr = new Error(`${label} timed out after ${ms}ms`);
      timeoutErr.code = "AI_TIMEOUT";
      timeoutErr.statusCode = 504;
      controller.abort(timeoutErr);
      if (!settled) {
        settled = true;
        cleanup();
        reject(timeoutErr);
      }
    }, ms);

    Promise.resolve()
      .then(() => taskFn(controller.signal))
      .then((res) => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve(res);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          cleanup();
          if (timedOut) {
            const timeoutErr = new Error(`${label} timed out after ${ms}ms`);
            timeoutErr.code = "AI_TIMEOUT";
            timeoutErr.statusCode = 504;
            reject(timeoutErr);
            return;
          }
          reject(err);
        }
      });
  });
}

async function transcribeWithGroq(audioBuffer, filename = "answer.webm", options = {}) {
  const groq = getGroqClient();

  if (!audioBuffer || !audioBuffer.length) {
    throw new Error("Audio buffer is empty.");
  }

  const timeoutMs = options?.timeoutMs ?? 20000;
  const externalSignal = options?.signal || null;

  return aiSemaphore.run(
    () =>
      executeWithAbortTimeout(
        async (signal) => {
          const fileForGroq = await Groq.toFile(audioBuffer, filename);
          const transcription = await groq.audio.transcriptions.create(
            {
              file: fileForGroq,
              model: getGroqWhisperModel(),
              language: "en",
              response_format: "text",
            },
            { signal }
          );

          return typeof transcription === "string"
            ? transcription.trim()
            : String(transcription || "").trim();
        },
        timeoutMs,
        "GroqWhisper",
        externalSignal
      ),
    externalSignal
  );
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

function isNonRetryableProviderError(err) {
  if (!err) return false;
  if (
    err.code === "AI_TIMEOUT" ||
    err.code === "AI_OVERLOADED" ||
    err.code === "AI_ABORTED" ||
    err.name === "AbortError"
  ) {
    return true;
  }
  const status = err.statusCode || err.status;
  if (status === 400 || status === 401 || status === 403 || status === 429) {
    return true;
  }
  return false;
}

/**
 * Unified Gemini-primary, Groq-fallback executor with Zod schema validation,
 * AbortController timeout cancellation, bounded concurrency, and optional single-flight coalescing.
 */
async function callWithFallback(geminiCallOrOpts, promptArg, imageBase64Arg = null, timeoutMsArg = 20000) {
  let geminiCall = geminiCallOrOpts;
  let prompt = promptArg;
  let imageBase64 = imageBase64Arg;
  let timeoutMs = timeoutMsArg;
  let schema = null;
  let returnMetadata = false;
  let dedupeKey = null;
  let signal = null;

  if (typeof geminiCallOrOpts === "object" && geminiCallOrOpts !== null) {
    geminiCall = geminiCallOrOpts.geminiCall;
    prompt = geminiCallOrOpts.prompt;
    imageBase64 = geminiCallOrOpts.imageBase64 ?? null;
    timeoutMs = geminiCallOrOpts.timeoutMs ?? 20000;
    schema = geminiCallOrOpts.schema ?? null;
    returnMetadata = Boolean(geminiCallOrOpts.returnMetadata);
    dedupeKey = geminiCallOrOpts.dedupeKey || null;
    signal = geminiCallOrOpts.signal || null;
  }

  return runSingleFlight(dedupeKey, async () => {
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
        const rawText = await aiSemaphore.run(
          () => executeWithAbortTimeout((abortSig) => geminiCall(abortSig), timeoutMs, "Gemini", signal),
          signal
        );
        const validated = validateOutput(rawText, schema);
        return returnMetadata ? { data: validated, provider: "gemini" } : validated;
      } catch (err) {
        if (err.code === "AI_OVERLOADED" || err.code === "AI_ABORTED") {
          throw err;
        }
        geminiError = err;
        console.warn("[AI Fallback] Gemini failed:", err.message);

        // Controlled single retry ONLY on schema/JSON parse failure (never on timeout, 429, 4xx, or abort)
        if (!isNonRetryableProviderError(err) && err.message && err.message.includes("JSON")) {
          try {
            const retryText = await aiSemaphore.run(
              () =>
                executeWithAbortTimeout(
                  (abortSig) => geminiCall(abortSig),
                  timeoutMs,
                  "GeminiRetry",
                  signal
                ),
              signal
            );
            const validatedRetry = validateOutput(retryText, schema);
            return returnMetadata ? { data: validatedRetry, provider: "gemini" } : validatedRetry;
          } catch (retryErr) {
            if (retryErr.code === "AI_OVERLOADED" || retryErr.code === "AI_ABORTED") {
              throw retryErr;
            }
            geminiError = retryErr;
            console.warn("[AI Fallback] Gemini retry failed:", retryErr.message);
          }
        }
      }
    }

    if (hasGroq) {
      try {
        const groqText = await aiSemaphore.run(
          () =>
            executeWithAbortTimeout(
              (abortSig) => module.exports.generateWithGroq(prompt, imageBase64, { signal: abortSig }),
              timeoutMs,
              "Groq",
              signal
            ),
          signal
        );
        const validatedGroq = validateOutput(groqText, schema);
        return returnMetadata ? { data: validatedGroq, provider: "groq" } : validatedGroq;
      } catch (groqErr) {
        if (groqErr.code === "AI_OVERLOADED" || groqErr.code === "AI_ABORTED") {
          throw groqErr;
        }
        console.error("[AI Fallback] Groq failed:", groqErr.message);
        const combinedErr = new Error(
          `AI evaluation failed across providers (${geminiError?.message || "Gemini skipped"}; Groq: ${groqErr.message}).`
        );
        combinedErr.code = groqErr.code === "AI_TIMEOUT" && geminiError?.code === "AI_TIMEOUT"
          ? "AI_TIMEOUT"
          : "AI_EVALUATION_FAILED";
        combinedErr.statusCode = combinedErr.code === "AI_TIMEOUT" ? 504 : 502;
        throw combinedErr;
      }
    }

    const finalErr = new Error(
      `Primary AI evaluation failed (${geminiError?.message || "unknown error"}) and fallback provider is not configured.`
    );
    finalErr.code = geminiError?.code === "AI_TIMEOUT" ? "AI_TIMEOUT" : "AI_EVALUATION_FAILED";
    finalErr.statusCode = finalErr.code === "AI_TIMEOUT" ? 504 : 502;
    throw finalErr;
  });
}

module.exports = {
  generateWithGroq,
  transcribeWithGroq,
  callWithFallback,
  executeWithAbortTimeout,
  getGroqApiKey,
  getGroqTextModel,
  getGroqVisionModel,
  getGroqWhisperModel,
};