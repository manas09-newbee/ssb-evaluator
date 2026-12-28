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

const GROQ_JSON_MODE_MODEL_PATTERNS = [
  /^llama-3\.3-70b-versatile$/i,
  /^llama-3\.1-(?:8b-instant|70b-versatile)$/i,
  /^llama3-(?:8b|70b)-8192$/i,
  /^meta-llama\/llama-4-(?:scout|maverick)/i,
  /^llama-4-(?:scout|maverick)/i,
  /^gemma2-9b-it$/i,
  /^mixtral-8x7b-32768$/i,
  /^qwen/i,
  /^openai\/gpt-oss-/i,
  /^deepseek-r1-distill/i,
];

function supportsGroqJsonMode(modelName) {
  const normalized = String(modelName || "").trim();
  if (!normalized) return false;
  return GROQ_JSON_MODE_MODEL_PATTERNS.some((pattern) => pattern.test(normalized));
}

function stripThinkingBlocks(text) {
  if (!text) return "";
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function sanitizeDiagnosticText(message) {
  return String(message || "unknown error")
    .replace(/\s+/g, " ")
    .slice(0, 220);
}

async function generateWithGroq(prompt, imageBase64 = null, options = {}) {
  const groq = getGroqClient();
  const signal = options && options.signal ? options.signal : undefined;
  const jsonMode = Boolean(options && options.jsonMode);
  const systemPrompt =
    options && typeof options.systemPrompt === "string" && options.systemPrompt.trim()
      ? options.systemPrompt.trim()
      : null;
  const temperature =
    options && typeof options.temperature === "number" && Number.isFinite(options.temperature)
      ? options.temperature
      : 0.1;
  const maxCompletionTokens =
    options && Number.isFinite(options.maxCompletionTokens) && options.maxCompletionTokens > 0
      ? Math.min(32768, Math.floor(options.maxCompletionTokens))
      : null;

  let messages = [];
  let model = getGroqTextModel();

  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }

  if (imageBase64) {
    model = getGroqVisionModel();
    messages.push({
      role: "user",
      content: [
        { type: "text", text: prompt },
        {
          type: "image_url",
          image_url: { url: imageBase64 },
        },
      ],
    });
  } else {
    messages.push({ role: "user", content: prompt });
  }

  const requestParams = {
    messages,
    model,
    temperature,
  };

  if (maxCompletionTokens) {
    requestParams.max_completion_tokens = maxCompletionTokens;
  }

  if (jsonMode) {
    if (supportsGroqJsonMode(model)) {
      requestParams.response_format = { type: "json_object" };
    } else {
      console.warn(
        `[Groq JSON Mode] Selected model "${model}" is not in the JSON-mode allowlist; proceeding with prompt-enforced JSON.`
      );
    }
  }

  const completion = await groq.chat.completions.create(
    requestParams,
    signal ? { signal } : undefined
  );

  const choice = completion.choices?.[0];
  const finishReason = choice?.finish_reason || null;
  const content = stripThinkingBlocks(choice?.message?.content || "");

  if (finishReason === "length") {
    const truncErr = new Error(
      `Groq output truncated (finish_reason=length, model=${model}, max_completion_tokens=${maxCompletionTokens || "default"}).`
    );
    truncErr.code = "AI_TRUNCATED";
    throw truncErr;
  }

  return content;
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
    const err = new Error("AI returned an empty response.");
    err.code = "AI_EMPTY_RESPONSE";
    throw err;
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

function isRecoverableFormatError(err) {
  if (!err || isNonRetryableProviderError(err)) return false;
  return (
    err.code === "AI_INVALID_JSON" ||
    err.code === "AI_TRUNCATED" ||
    err.code === "AI_SCHEMA_INVALID" ||
    err.code === "AI_EMPTY_RESPONSE" ||
    Boolean(
      err.message &&
        (err.message.includes("JSON") ||
          err.message.includes("schema validation") ||
          err.message.includes("truncated"))
    )
  );
}

const DEFAULT_CIRCUIT_COOLDOWN_MS = 90000;

const providerCircuits = {
  gemini: { consecutiveFailures: 0, openUntil: 0, lastReason: null },
  groq: { consecutiveFailures: 0, openUntil: 0, lastReason: null },
};

function getCircuitCooldownMs() {
  const parsed = Number.parseInt(String(process.env.AI_CIRCUIT_COOLDOWN_MS || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CIRCUIT_COOLDOWN_MS;
}

function isCircuitTrippingError(err) {
  if (!err) return false;
  const status = err.statusCode || err.status;
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  if (err.code === "AI_TIMEOUT") return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("429") || msg.includes("rate limit") || msg.includes("quota") || msg.includes("resource_exhausted");
}

function recordProviderSuccess(provider) {
  const circuit = providerCircuits[provider];
  if (!circuit) return;
  circuit.consecutiveFailures = 0;
  circuit.openUntil = 0;
  circuit.lastReason = null;
}

function recordProviderFailure(provider, err) {
  const circuit = providerCircuits[provider];
  if (!circuit || !isCircuitTrippingError(err)) return;
  const status = err?.statusCode || err?.status;
  const msg = String(err?.message || "").toLowerCase();
  const isRateLimit = status === 429 || msg.includes("429") || msg.includes("rate limit") || msg.includes("quota") || msg.includes("resource_exhausted");

  circuit.consecutiveFailures += 1;
  circuit.lastReason = sanitizeDiagnosticText(err?.message);

  // Open immediately on 429/quota exhaustion, or after 2 consecutive timeouts/5xx
  if (isRateLimit || circuit.consecutiveFailures >= 2) {
    circuit.openUntil = Date.now() + getCircuitCooldownMs();
    console.warn(
      `[AI Circuit] Opened ${provider} circuit for ${getCircuitCooldownMs()}ms (${circuit.lastReason})`
    );
  }
}

function isProviderCircuitOpen(provider) {
  const circuit = providerCircuits[provider];
  if (!circuit || !circuit.openUntil) return false;
  if (Date.now() >= circuit.openUntil) {
    circuit.openUntil = 0;
    circuit.consecutiveFailures = 0;
    return false;
  }
  return true;
}

function resetProviderCircuits() {
  for (const key of Object.keys(providerCircuits)) {
    providerCircuits[key] = { consecutiveFailures: 0, openUntil: 0, lastReason: null };
  }
}

function getProviderCircuitState() {
  const now = Date.now();
  return {
    gemini: {
      open: isProviderCircuitOpen("gemini"),
      remainingMs: Math.max(0, providerCircuits.gemini.openUntil - now),
      consecutiveFailures: providerCircuits.gemini.consecutiveFailures,
      lastReason: providerCircuits.gemini.lastReason,
    },
    groq: {
      open: isProviderCircuitOpen("groq"),
      remainingMs: Math.max(0, providerCircuits.groq.openUntil - now),
      consecutiveFailures: providerCircuits.groq.consecutiveFailures,
      lastReason: providerCircuits.groq.lastReason,
    },
  };
}

/**
 * Unified Gemini/Groq resilient executor with Zod schema validation,
 * AbortController timeout cancellation, bounded concurrency, optional single-flight coalescing,
 * per-provider circuit breaker failover, and at most ONE controlled JSON repair/regeneration retry per provider.
 */
async function callWithFallback(geminiCallOrOpts, promptArg, imageBase64Arg = null, timeoutMsArg = 20000) {
  let geminiCall = geminiCallOrOpts;
  let prompt = promptArg;
  let imageBase64 = imageBase64Arg;
  let timeoutMs = timeoutMsArg;
  let groqTimeoutMs = null;
  let schema = null;
  let returnMetadata = false;
  let dedupeKey = null;
  let signal = null;
  let groqOptions = {};
  let repairPromptBuilder = null;
  let label = null;
  let primaryProvider = "gemini";

  if (typeof geminiCallOrOpts === "object" && geminiCallOrOpts !== null) {
    geminiCall = geminiCallOrOpts.geminiCall;
    prompt = geminiCallOrOpts.prompt;
    imageBase64 = geminiCallOrOpts.imageBase64 ?? null;
    timeoutMs = geminiCallOrOpts.timeoutMs ?? 20000;
    groqTimeoutMs = geminiCallOrOpts.groqTimeoutMs ?? timeoutMs;
    schema = geminiCallOrOpts.schema ?? null;
    returnMetadata = Boolean(geminiCallOrOpts.returnMetadata);
    dedupeKey = geminiCallOrOpts.dedupeKey || null;
    signal = geminiCallOrOpts.signal || null;
    groqOptions = geminiCallOrOpts.groqOptions || {};
    repairPromptBuilder =
      typeof geminiCallOrOpts.repairPromptBuilder === "function"
        ? geminiCallOrOpts.repairPromptBuilder
        : null;
    label = geminiCallOrOpts.label || null;
    primaryProvider = geminiCallOrOpts.primaryProvider === "groq" ? "groq" : "gemini";
  } else {
    groqTimeoutMs = timeoutMs;
  }

  return runSingleFlight(dedupeKey, async () => {
    const hasGemini = Boolean(getGeminiApiKey()) && typeof geminiCall === "function";
    const hasGroq = Boolean(getGroqApiKey());

    if (!hasGemini && !hasGroq) {
      const configErr = new Error(
        "AI evaluation service is not configured. Please set GEMINI_API_KEY or GROQ_API_KEY."
      );
      configErr.code = "AI_UNCONFIGURED";
      configErr.statusCode = 503;
      throw configErr;
    }

    const stats = {
      gemini: { error: null, durationMs: 0, retried: false, skippedByCircuit: false },
      groq: { error: null, durationMs: 0, retried: false, skippedByCircuit: false },
    };

    const runGemini = async () => {
      const gStart = Date.now();
      let lastGeminiRaw = "";
      try {
        lastGeminiRaw = await aiSemaphore.run(
          () => executeWithAbortTimeout((abortSig) => geminiCall(abortSig), timeoutMs, "Gemini", signal),
          signal
        );
        const validated = validateOutput(lastGeminiRaw, schema);
        stats.gemini.durationMs = Date.now() - gStart;
        recordProviderSuccess("gemini");
        return returnMetadata
          ? {
              data: validated,
              provider: "gemini",
              durationMs: stats.gemini.durationMs,
              retryUsed: false,
            }
          : validated;
      } catch (err) {
        if (err.code === "AI_OVERLOADED" || err.code === "AI_ABORTED") {
          throw err;
        }
        stats.gemini.error = err;
        stats.gemini.durationMs = Date.now() - gStart;
        recordProviderFailure("gemini", err);
        console.warn(
          `[AI Fallback]${label ? ` [${label}]` : ""} Gemini failed (${stats.gemini.durationMs}ms):`,
          sanitizeDiagnosticText(err.message)
        );

        // Controlled single retry ONLY on JSON/schema/truncation failure (never on timeout, 429, 4xx, or abort)
        if (isRecoverableFormatError(err)) {
          stats.gemini.retried = true;
          const retryStart = Date.now();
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
            stats.gemini.durationMs += Date.now() - retryStart;
            recordProviderSuccess("gemini");
            return returnMetadata
              ? {
                  data: validatedRetry,
                  provider: "gemini",
                  durationMs: stats.gemini.durationMs,
                  retryUsed: true,
                }
              : validatedRetry;
          } catch (retryErr) {
            if (retryErr.code === "AI_OVERLOADED" || retryErr.code === "AI_ABORTED") {
              throw retryErr;
            }
            stats.gemini.error = retryErr;
            stats.gemini.durationMs += Date.now() - retryStart;
            recordProviderFailure("gemini", retryErr);
            console.warn(
              `[AI Fallback]${label ? ` [${label}]` : ""} Gemini retry failed (${Date.now() - retryStart}ms):`,
              sanitizeDiagnosticText(retryErr.message)
            );
          }
        }
        return null;
      }
    };

    const runGroq = async () => {
      const qStart = Date.now();
      let lastGroqRaw = "";
      try {
        lastGroqRaw = await aiSemaphore.run(
          () =>
            executeWithAbortTimeout(
              (abortSig) =>
                module.exports.generateWithGroq(prompt, imageBase64, {
                  ...groqOptions,
                  signal: abortSig,
                }),
              groqTimeoutMs,
              "Groq",
              signal
            ),
          signal
        );
        const validatedGroq = validateOutput(lastGroqRaw, schema);
        stats.groq.durationMs = Date.now() - qStart;
        recordProviderSuccess("groq");
        return returnMetadata
          ? {
              data: validatedGroq,
              provider: "groq",
              durationMs: stats.groq.durationMs,
              retryUsed: false,
            }
          : validatedGroq;
      } catch (err) {
        if (err.code === "AI_OVERLOADED" || err.code === "AI_ABORTED") {
          throw err;
        }
        stats.groq.error = err;
        stats.groq.durationMs = Date.now() - qStart;
        recordProviderFailure("groq", err);
        console.warn(
          `[AI Fallback]${label ? ` [${label}]` : ""} Groq failed (${stats.groq.durationMs}ms):`,
          sanitizeDiagnosticText(err.message)
        );

        // At most ONE controlled repair/regeneration retry on JSON/schema/truncation failure
        if (isRecoverableFormatError(err)) {
          stats.groq.retried = true;
          const retryStart = Date.now();
          const retryPrompt = repairPromptBuilder
            ? repairPromptBuilder(lastGroqRaw, sanitizeDiagnosticText(err.message))
            : `${prompt}\n\nIMPORTANT: Your previous response could not be parsed as valid complete JSON (${sanitizeDiagnosticText(
                err.message
              )}). Return ONLY one complete, strictly valid JSON object with all required keys and concise string values.`;

          try {
            const retryGroqText = await aiSemaphore.run(
              () =>
                executeWithAbortTimeout(
                  (abortSig) =>
                    module.exports.generateWithGroq(retryPrompt, imageBase64, {
                      ...groqOptions,
                      temperature: 0.0,
                      signal: abortSig,
                    }),
                  groqTimeoutMs,
                  "GroqRetry",
                  signal
                ),
              signal
            );
            const validatedGroqRetry = validateOutput(retryGroqText, schema);
            stats.groq.durationMs = Date.now() - qStart;
            recordProviderSuccess("groq");
            return returnMetadata
              ? {
                  data: validatedGroqRetry,
                  provider: "groq",
                  durationMs: stats.groq.durationMs,
                  retryUsed: true,
                }
              : validatedGroqRetry;
          } catch (retryErr) {
            if (retryErr.code === "AI_OVERLOADED" || retryErr.code === "AI_ABORTED") {
              throw retryErr;
            }
            stats.groq.error = retryErr;
            stats.groq.durationMs = Date.now() - qStart;
            recordProviderFailure("groq", retryErr);
            console.error(
              `[AI Fallback]${label ? ` [${label}]` : ""} Groq retry failed (${Date.now() - retryStart}ms):`,
              sanitizeDiagnosticText(retryErr.message)
            );
          }
        }
        return null;
      }
    };

    // Build ordered execution plan respecting primaryProvider and circuit breaker state
    const preferredOrder = primaryProvider === "groq" ? ["groq", "gemini"] : ["gemini", "groq"];
    const availableOrder = preferredOrder.filter((p) => (p === "gemini" ? hasGemini : hasGroq));

    // If the first provider's circuit is open and a healthy backup exists, promote the backup
    const executionOrder = [...availableOrder];
    if (
      executionOrder.length === 2 &&
      isProviderCircuitOpen(executionOrder[0]) &&
      !isProviderCircuitOpen(executionOrder[1])
    ) {
      stats[executionOrder[0]].skippedByCircuit = true;
      executionOrder.reverse();
    }

    for (const provider of executionOrder) {
      const outcome = provider === "gemini" ? await runGemini() : await runGroq();
      if (outcome !== null) {
        return outcome;
      }
    }

    const geminiError = stats.gemini.error;
    const groqError = stats.groq.error;

    if (hasGroq) {
      const geminiDiag = geminiError
        ? sanitizeDiagnosticText(geminiError.message)
        : stats.gemini.skippedByCircuit
        ? "circuit_open"
        : hasGemini
        ? "skipped"
        : "unconfigured";
      const groqDiag = groqError
        ? sanitizeDiagnosticText(groqError.message)
        : stats.groq.skippedByCircuit
        ? "circuit_open"
        : "failed";
      const combinedErr = new Error(
        `AI evaluation failed across providers (Gemini: ${geminiDiag}; Groq: ${groqDiag}).`
      );
      combinedErr.code =
        groqError?.code === "AI_TIMEOUT" && (!hasGemini || geminiError?.code === "AI_TIMEOUT")
          ? "AI_TIMEOUT"
          : groqError?.code === "AI_TRUNCATED" || geminiError?.code === "AI_TRUNCATED"
          ? "AI_TRUNCATED"
          : "AI_EVALUATION_FAILED";
      combinedErr.statusCode = combinedErr.code === "AI_TIMEOUT" ? 504 : 502;
      combinedErr.diagnostics = {
        gemini: {
          configured: hasGemini,
          code: geminiError?.code || (stats.gemini.skippedByCircuit ? "CIRCUIT_OPEN" : hasGemini ? "SKIPPED" : "UNCONFIGURED"),
          reason: geminiDiag,
          durationMs: stats.gemini.durationMs,
          retried: stats.gemini.retried,
        },
        groq: {
          configured: true,
          code: groqError?.code || "AI_EVALUATION_FAILED",
          reason: groqDiag,
          durationMs: stats.groq.durationMs,
          retried: stats.groq.retried,
        },
      };
      throw combinedErr;
    }

    const geminiDiag = sanitizeDiagnosticText(geminiError?.message);
    const finalErr = new Error(
      `Primary AI evaluation failed (Gemini: ${geminiDiag}) and fallback provider is not configured.`
    );
    finalErr.code =
      geminiError?.code === "AI_TIMEOUT"
        ? "AI_TIMEOUT"
        : geminiError?.code === "AI_TRUNCATED"
        ? "AI_TRUNCATED"
        : "AI_EVALUATION_FAILED";
    finalErr.statusCode = finalErr.code === "AI_TIMEOUT" ? 504 : 502;
    finalErr.diagnostics = {
      gemini: {
        configured: hasGemini,
        code: geminiError?.code || "AI_EVALUATION_FAILED",
        reason: geminiDiag,
        durationMs: stats.gemini.durationMs,
        retried: stats.gemini.retried,
      },
      groq: {
        configured: false,
        code: "UNCONFIGURED",
        reason: "GROQ_API_KEY is not configured.",
        durationMs: 0,
        retried: false,
      },
    };
    throw finalErr;
  });
}

module.exports = {
  generateWithGroq,
  transcribeWithGroq,
  callWithFallback,
  executeWithAbortTimeout,
  supportsGroqJsonMode,
  getGroqApiKey,
  getGroqTextModel,
  getGroqVisionModel,
  getGroqWhisperModel,
  resetProviderCircuits,
  getProviderCircuitState,
  isProviderCircuitOpen,
};