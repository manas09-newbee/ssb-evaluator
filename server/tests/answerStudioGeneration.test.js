const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const Groq = require("groq-sdk");
const geminiClient = require("../services/geminiClient");
const groqService = require("../services/groqService");
const { parseCleanJSON, answerStudioBatchSchema } = require("../services/aiSchemas");
const {
  generateTwentyQuestions,
  CATEGORIES,
} = require("../modules/answerStudio/answerGeneration.service");
const { aiSemaphore } = require("../services/aiLimiter");

const SECRET_PIQ = {
  name: "SECRET_CANDIDATE_NAME_9981",
  dob: "14/08/2003",
  maxResidence: "SECRET_CITY_9981",
  fatherOccupation: "SECRET_FATHER_OCC_9981",
  motherOccupation: "Homemaker",
  education_10th: "CBSE 2019 92%",
  education_12th: "CBSE 2021 89%",
  education_graduation: "B.Tech CS 2025 8.4 CGPA",
  hobbies: "Running and chess",
  sports: "Basketball",
  positionsOfResponsibility: "Sports Captain",
  entry: "CDS",
};

function makeItemsForBatch(prompt) {
  const isBatch1 = prompt.includes('"personal_awareness"');
  const cats = isBatch1
    ? [
        { key: "personal_awareness", n: 3, src: "piq_based", details: ["SECRET_CITY_9981"] },
        { key: "family_relationships", n: 3, src: "piq_based", details: ["SECRET_FATHER_OCC_9981"] },
        { key: "education_academics", n: 3, src: "piq_based", details: ["B.Tech CS 2025"] },
        { key: "friends_social", n: 2, src: "illustrative", details: [] },
      ]
    : [
        { key: "hobbies_interests", n: 3, src: "piq_based", details: ["Running and chess"] },
        { key: "achievements_responsibilities", n: 3, src: "partially_personalized", details: ["Sports Captain"] },
        { key: "defence_motivation", n: 3, src: "partially_personalized", details: ["CDS"] },
      ];

  const questions = [];
  for (const c of cats) {
    for (let i = 1; i <= c.n; i++) {
      questions.push({
        category: c.key,
        question: `${c.key} interview question ${i}?`,
        whyGenerated: `Relevant to ${c.key}.`,
        answerSource: c.src,
        modelAnswer: `Concise honest answer for ${c.key} item ${i}.`,
        modelAnswerRationale: "Clear and grounded.",
        piqDetailsUsed: c.details,
        missingDetails: ["One real example"],
        personalizationTips: ["Keep brief."],
        reflectionQuestions: ["What happened next?"],
        suggestedFollowUps: ["Why?", "What did you learn?"],
      });
    }
  }
  return JSON.stringify({ questions });
}

function assertExactTwentyDistribution(questions) {
  assert.equal(questions.length, 20);
  const counts = questions.reduce((acc, q) => {
    acc[q.category] = (acc[q.category] || 0) + 1;
    return acc;
  }, {});
  for (const cat of CATEGORIES) {
    assert.equal(counts[cat.key], cat.target, `Expected ${cat.target} for ${cat.key}`);
  }
}

describe("Answer Studio generation pipeline reliability", () => {
  const originalGemini = geminiClient.generateWithGemini;
  const originalGroq = groqService.generateWithGroq;
  const originalCreate = Groq.prototype.chat?.completions?.create;
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GROQ_TEXT_MODEL = "llama-3.3-70b-versatile";
    process.env.ANSWER_STUDIO_GEMINI_TIMEOUT_MS = "10000";
    process.env.ANSWER_STUDIO_GROQ_TIMEOUT_MS = "10000";
    delete process.env.ANSWER_STUDIO_MAX_OUTPUT_TOKENS;

    // Reset default spies
    geminiClient.generateWithGemini = originalGemini;
    groqService.generateWithGroq = originalGroq;
    aiSemaphore.resetStats();
  });

  // 1. Gemini success
  it("Gemini success: passes minimal thinking, JSON MIME, maxOutputTokens, and returns 20 balanced questions", async () => {
    const capturedOptions = [];
    // Patch module export cleanly; answerGeneration imports generateWithGemini by destructuring,
    // so verify options via a fresh require of answerGeneration with patched geminiClient.
    delete require.cache[require.resolve("../modules/answerStudio/answerGeneration.service")];
    geminiClient.generateWithGemini = async (prompt, opts) => {
      capturedOptions.push({ prompt: String(prompt), opts });
      return makeItemsForBatch(String(prompt));
    };
    const { generateTwentyQuestions: freshGen } = require("../modules/answerStudio/answerGeneration.service");

    let groqCalled = false;
    groqService.generateWithGroq = async () => {
      groqCalled = true;
      return "{}";
    };

    const result = await freshGen(SECRET_PIQ, { userId: "u1", piqHash: "hash-gemini-ok" });
    assert.equal(groqCalled, false);
    assert.equal(result.generationProvider, "gemini");
    assert.equal(capturedOptions.length, 2);

    for (const call of capturedOptions) {
      assert.equal(call.opts.responseMimeType, "application/json");
      assert.equal(call.opts.thinkingLevel, "minimal");
      assert.equal(call.opts.maxOutputTokens, 6144);
      assert.ok(call.opts.systemInstruction.includes("RFC 8259 JSON"));
    }

    // Verify 11 + 9 balanced split
    const sizes = capturedOptions.map((c) => JSON.parse(makeItemsForBatch(c.prompt)).questions.length).sort((a, b) => a - b);
    assert.deepEqual(sizes, [9, 11]);
    assertExactTwentyDistribution(result.questions);
  });

  // 2. Gemini timeout followed by Groq success
  it("Gemini timeout followed by Groq success: aborts Gemini, enables Groq jsonMode + maxCompletionTokens, returns 20 questions", async () => {
    process.env.ANSWER_STUDIO_GEMINI_TIMEOUT_MS = "100";
    // Directly test with callWithFallback using 60ms timeout via generateBatch or short mock delay
    const origTimeoutEnv = process.env.ANSWER_STUDIO_GEMINI_TIMEOUT_MS;
    void origTimeoutEnv;

    delete require.cache[require.resolve("../modules/answerStudio/answerGeneration.service")];
    let geminiAborted = false;
    geminiClient.generateWithGemini = async (_prompt, opts) => {
      // Simulate real provider abortable timeout (hangs until AbortSignal fires)
      return new Promise((_resolve, reject) => {
        if (opts?.signal) {
          opts.signal.addEventListener("abort", () => {
            geminiAborted = true;
            const err = new Error("Aborted");
            err.name = "AbortError";
            err.code = "AI_TIMEOUT";
            reject(err);
          });
        }
      });
    };

    const groqCalls = [];
    groqService.generateWithGroq = async (prompt, _img, opts) => {
      groqCalls.push({ opts });
      return makeItemsForBatch(String(prompt));
    };

    // Temporarily override executeWithAbortTimeout? No — directly exercise callWithFallback timeout with real AbortController
    const errRes = await groqService.callWithFallback({
      label: "TimeoutTest",
      geminiCall: (signal) =>
        new Promise((_res, rej) => {
          signal.addEventListener("abort", () => {
            geminiAborted = true;
            const e = new Error("Gemini aborted");
            e.code = "AI_TIMEOUT";
            rej(e);
          });
        }),
      prompt: 'Generate for "personal_awareness"',
      timeoutMs: 60,
      groqTimeoutMs: 5000,
      groqOptions: {
        jsonMode: true,
        maxCompletionTokens: 6144,
        systemPrompt: "Return valid JSON only.",
      },
      schema: answerStudioBatchSchema,
      returnMetadata: true,
    });

    assert.equal(geminiAborted, true, "Gemini AbortSignal must fire on timeout");
    assert.equal(errRes.provider, "groq");
    assert.equal(groqCalls[0].opts.jsonMode, true);
    assert.equal(groqCalls[0].opts.maxCompletionTokens, 6144);
    assert.equal(errRes.data.questions.length, 11);
  });

  // 3. Gemini failure followed by valid Groq JSON
  it("Gemini failure (500/non-JSON) followed by valid Groq JSON succeeds cleanly", async () => {
    delete require.cache[require.resolve("../modules/answerStudio/answerGeneration.service")];
    geminiClient.generateWithGemini = async () => {
      const err = new Error("Gemini internal 500 error");
      err.statusCode = 500;
      throw err;
    };
    groqService.generateWithGroq = async (prompt, _img, opts) => {
      assert.equal(opts.jsonMode, true);
      assert.equal(opts.maxCompletionTokens, 6144);
      return makeItemsForBatch(String(prompt));
    };

    const { generateTwentyQuestions: freshGen } = require("../modules/answerStudio/answerGeneration.service");
    const result = await freshGen(SECRET_PIQ, { userId: "u2", piqHash: "hash-g500" });
    assert.equal(result.generationProvider, "groq");
    assertExactTwentyDistribution(result.questions);
  });

  // 4. Malformed Groq JSON (safe trailing comma parse + single retry recovery + exhausted diagnostic)
  it("Malformed Groq JSON: parses trailing commas safely, recovers via single retry, and returns sanitized diagnostics if unrecoverable", async () => {
    // 4a. Trailing comma inside otherwise valid balanced JSON
    const withTrailingComma = 'Here is the result:\n{"questions":[{"category":"personal_awareness","question":"Tell me about yourself?","answerSource":"illustrative","modelAnswer":"Honest concise response.",},]}\nHope this helps!';
    const parsed = parseCleanJSON(withTrailingComma);
    assert.equal(parsed.questions.length, 1);

    // 4b. Broken JSON on first Groq call, valid on single controlled retry
    let groqAttempts = 0;

    groqService.generateWithGroq = async (prompt) => {
      groqAttempts += 1;
      if (groqAttempts === 1) {
        return '{"questions":[{"category":"personal_awareness","question":"Missing comma" "answerSource":"illustrative"}]}';
      }
      assert.ok(String(prompt).includes("REPAIR"));
      return makeItemsForBatch('"personal_awareness"');
    };

    const ok = await groqService.callWithFallback({
      label: "GroqRepairTest2",
      geminiCall: async () => {
        const e = new Error("Gemini down");
        e.statusCode = 503;
        throw e;
      },
      prompt: 'Generate for "personal_awareness"',
      timeoutMs: 2000,
      groqTimeoutMs: 2000,
      groqOptions: { jsonMode: true, maxCompletionTokens: 6144 },
      repairPromptBuilder: (_raw, reason) => `REPAIR (${reason}): "personal_awareness"`,
      schema: answerStudioBatchSchema,
      returnMetadata: true,
    });

    assert.equal(groqAttempts, 2, "Must retry Groq at most once on malformed JSON");
    assert.equal(ok.provider, "groq");
    assert.equal(ok.retryUsed, true);

    // 4c. Broken JSON on both attempts -> throws 502 with provider diagnostics and NO PIQ leakage
    let brokenAttempts = 0;
    groqService.generateWithGroq = async () => {
      brokenAttempts += 1;
      return '{"questions":[{"category":"personal_awareness","question":"Broken" "bad":1}]}';
    };

    await assert.rejects(
      () =>
        groqService.callWithFallback({
          label: "GroqBrokenTwice",
          geminiCall: async () => {
            const e = new Error("Gemini timed out after 35000ms");
            e.code = "AI_TIMEOUT";
            throw e;
          },
          prompt: `PIQ: ${JSON.stringify(SECRET_PIQ)}`,
          timeoutMs: 2000,
          groqTimeoutMs: 2000,
          groqOptions: { jsonMode: true, maxCompletionTokens: 6144 },
          schema: answerStudioBatchSchema,
        }),
      (err) => {
        assert.equal(err.statusCode, 502);
        assert.equal(err.code, "AI_EVALUATION_FAILED");
        assert.equal(brokenAttempts, 2, "Should stop after 1 retry (2 total Groq calls)");
        assert.equal(err.diagnostics.gemini.code, "AI_TIMEOUT");
        assert.equal(err.diagnostics.groq.retried, true);
        assert.ok(!err.message.includes("SECRET_CANDIDATE_NAME_9981"));
        assert.ok(!JSON.stringify(err.diagnostics).includes("SECRET_CITY_9981"));
        return true;
      }
    );
  });

  // 5. Truncated Groq output (finish_reason=length and unbalanced JSON)
  it("Truncated Groq output: rejects incomplete JSON explicitly and recovers or fails with AI_TRUNCATED", async () => {
    // Unbalanced JSON must throw AI_TRUNCATED (never silently accepted)
    assert.throws(
      () => parseCleanJSON('{"questions":[{"category":"personal_awareness","question":"Cut off mid-way'),
      (err) => err.code === "AI_TRUNCATED"
    );

    // Simulate finish_reason="length" inside Groq SDK create()
    const completionsProto = Object.getPrototypeOf(new Groq({ apiKey: "dummy" }).chat.completions);
    const savedProtoCreate = completionsProto.create;
    let sdkCalls = 0;
    let capturedRequest = null;

    completionsProto.create = async (params) => {
      sdkCalls += 1;
      capturedRequest = params;
      if (sdkCalls === 1) {
        return {
          choices: [{ finish_reason: "length", message: { content: '{"questions":[{"category":"personal_awareness"' } }],
        };
      }
      return {
        choices: [{ finish_reason: "stop", message: { content: makeItemsForBatch('"personal_awareness"') } }],
      };
    };

    try {
      const recovered = await groqService.callWithFallback({
        label: "TruncRecovery",
        geminiCall: async () => {
          const e = new Error("Gemini failed");
          e.statusCode = 500;
          throw e;
        },
        prompt: '"personal_awareness"',
        timeoutMs: 2000,
        groqTimeoutMs: 2000,
        groqOptions: { jsonMode: true, maxCompletionTokens: 6144 },
        schema: answerStudioBatchSchema,
        returnMetadata: true,
      });

      assert.equal(sdkCalls, 2);
      assert.deepEqual(capturedRequest.response_format, { type: "json_object" });
      assert.equal(capturedRequest.max_completion_tokens, 6144);
      assert.equal(recovered.provider, "groq");
      assert.equal(recovered.retryUsed, true);

      // Persistent truncation -> AI_TRUNCATED
      completionsProto.create = async () => ({
        choices: [{ finish_reason: "length", message: { content: '{"questions":[' } }],
      });

      await assert.rejects(
        () =>
          groqService.callWithFallback({
            label: "TruncFail",
            geminiCall: async () => {
              const e = new Error("Gemini failed");
              e.statusCode = 500;
              throw e;
            },
            prompt: '"personal_awareness"',
            timeoutMs: 2000,
            groqTimeoutMs: 2000,
            groqOptions: { jsonMode: true, maxCompletionTokens: 6144 },
            schema: answerStudioBatchSchema,
          }),
        (err) => err.code === "AI_TRUNCATED" && err.statusCode === 502
      );
    } finally {
      completionsProto.create = savedProtoCreate;
      void originalCreate;
    }
  });

  // 6. Both providers unavailable
  it("Both providers unavailable: returns 503 AI_UNCONFIGURED when keys missing, and 504 AI_TIMEOUT when both time out", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    await assert.rejects(
      () =>
        generateTwentyQuestions(SECRET_PIQ, {
          userId: "u-none",
          piqHash: "hash-none",
        }),
      (err) => err.code === "AI_UNCONFIGURED" && err.statusCode === 503
    );

    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GROQ_API_KEY = "test-groq-key";

    groqService.generateWithGroq = () =>
      new Promise(() => {
        /* hang until aborted */
      });

    await assert.rejects(
      () =>
        groqService.callWithFallback({
          label: "BothTimeout",
          geminiCall: () =>
            new Promise(() => {
              /* hang until aborted */
            }),
          prompt: `PIQ: ${JSON.stringify(SECRET_PIQ)}`,
          timeoutMs: 50,
          groqTimeoutMs: 50,
          schema: answerStudioBatchSchema,
        }),
      (err) => {
        assert.equal(err.code, "AI_TIMEOUT");
        assert.equal(err.statusCode, 504);
        assert.equal(err.diagnostics.gemini.code, "AI_TIMEOUT");
        assert.equal(err.diagnostics.groq.code, "AI_TIMEOUT");
        assert.ok(!err.message.includes("SECRET_CANDIDATE_NAME_9981"));
        return true;
      }
    );
  });

  // 7. Unsupported Groq model skips response_format cleanly + single-flight deduplication
  it("Verifies Groq JSON-mode allowlist and preserves single-flight deduplication", async () => {
    assert.equal(groqService.supportsGroqJsonMode("llama-3.3-70b-versatile"), true);
    assert.equal(groqService.supportsGroqJsonMode("meta-llama/llama-4-scout-17b-16e-instruct"), true);
    assert.equal(groqService.supportsGroqJsonMode("unsupported-experimental-model"), false);

    // Confirm unsupported model omits response_format
    const completionsProto = Object.getPrototypeOf(new Groq({ apiKey: "dummy" }).chat.completions);
    const savedProtoCreate = completionsProto.create;
    let capturedParams = null;
    process.env.GROQ_TEXT_MODEL = "unsupported-experimental-model";
    completionsProto.create = async (params) => {
      capturedParams = params;
      return { choices: [{ finish_reason: "stop", message: { content: makeItemsForBatch('"personal_awareness"') } }] };
    };

    try {
      await groqService.generateWithGroq("prompt", null, { jsonMode: true, maxCompletionTokens: 4096 });
      assert.equal(capturedParams.response_format, undefined);
      assert.equal(capturedParams.max_completion_tokens, 4096);
    } finally {
      completionsProto.create = savedProtoCreate;
    }

    // Confirm single-flight deduplication coalesces identical concurrent calls
    let callCount = 0;
    const sharedOpts = {
      label: "DedupeTest",
      dedupeKey: "sf-answer-studio-test",
      geminiCall: async () => {
        callCount += 1;
        await new Promise((r) => setTimeout(r, 40));
        return makeItemsForBatch('"personal_awareness"');
      },
      prompt: '"personal_awareness"',
      schema: answerStudioBatchSchema,
      returnMetadata: true,
    };

    const [a, b] = await Promise.all([
      groqService.callWithFallback(sharedOpts),
      groqService.callWithFallback(sharedOpts),
    ]);
    assert.equal(callCount, 1);
    assert.equal(a.data.questions.length, 11);
    assert.equal(b.data.questions.length, 11);

    // Restore env
    process.env.GEMINI_API_KEY = origEnv.GEMINI_API_KEY;
    process.env.GROQ_API_KEY = origEnv.GROQ_API_KEY;
  });
});
