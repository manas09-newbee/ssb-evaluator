const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const STRONG_TEST_JWT_SECRET =
  "c9d3f1a7b5e20846c1a9e3d7f5b20486a2c4e6f8d0b1a3c5e7f902468ace1357";

const VALID_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = STRONG_TEST_JWT_SECRET;
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "controlled-ai-test-gemini-key";
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "controlled-ai-test-groq-key";

const geminiClient = require("../../services/geminiClient");
const groqService = require("../../services/groqService");
const { aiSemaphore } = require("../../services/aiLimiter");

let geminiHandler = async () => "{}";
let groqHandler = async () => "{}";
const origGemini = geminiClient.generateWithGemini;
const origGroq = groqService.generateWithGroq;

geminiClient.generateWithGemini = async (contents, opts) => geminiHandler(contents, opts);
groqService.generateWithGroq = async (prompt, img, opts) => groqHandler(prompt, img, opts);

const connectDB = require("../../config/db");
const app = require("../../app");
const User = require("../../models/User");
const PIQ = require("../../models/PIQ");
const Interview = require("../../models/Interview");
const PPDTReport = require("../../models/PPDTReport");
const OIRAttempt = require("../../models/OIRAttempt");
const oirService = require("../../modules/oir/oir.service");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForReady(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/ready`);
      if (res.status === 200) return;
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/ready`);
}

function spawnLoadServer({ port, mongoUri }) {
  const serverDir = path.resolve(__dirname, "../..");
  const child = spawn(
    process.execPath,
    ["-r", "./tests/helpers/childAiStub.js", "server.js"],
    {
      cwd: serverDir,
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(port),
        MONGODB_URI: mongoUri,
        JWT_SECRET: STRONG_TEST_JWT_SECRET,
        ALLOWED_ORIGINS: "https://olqinsight.vercel.app",
        GEMINI_API_KEY: "controlled-ai-test-gemini-key",
        GROQ_API_KEY: "controlled-ai-test-groq-key",
        AI_MAX_CONCURRENCY: "12",
        AI_MAX_QUEUE_SIZE: "60",
        AI_QUEUE_TIMEOUT_MS: "15000",
        STUB_AI_DELAY_MS: "15",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  return { child, baseUrl: `http://127.0.0.1:${port}` };
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

let mongod = null;
let mongoUri = "";

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  mongoUri = mongod.getUri();
  process.env.MONGODB_URI = mongoUri;
  const connected = await connectDB();
  assert.equal(connected, true);

  await Promise.all([
    User.syncIndexes(),
    PIQ.syncIndexes(),
    Interview.syncIndexes(),
    PPDTReport.syncIndexes(),
    OIRAttempt.syncIndexes(),
  ]);
});

test.after(async () => {
  geminiClient.generateWithGemini = origGemini;
  groqService.generateWithGroq = origGroq;
  aiSemaphore.configure({ maxConcurrency: 8, maxQueueSize: 40, queueTimeoutMs: 15000 });

  try {
    if (mongoose.connection.readyState !== 0) {
      await Promise.race([
        mongoose.connection.close(true),
        new Promise((resolve) => setTimeout(resolve, 1000)),
      ]);
    }
  } finally {
    if (mongod) {
      await mongod.stop();
      mongod = null;
    }
    setTimeout(() => process.exit(0), 50).unref();
  }
});

test("Controlled AI Integration: AbortController timeout cancellation, no duplicate retries, bounded semaphore, and single-flight coalescing", async () => {
  aiSemaphore.configure({ maxConcurrency: 3, maxQueueSize: 5, queueTimeoutMs: 500 });
  aiSemaphore.resetStats();

  try {
    // 1. Timeout cancellation aborts Gemini via AbortSignal without duplicate retry and falls back once to Groq
    let geminiCalls = 0;
    let geminiAborted = false;
    let groqCalls = 0;

    groqHandler = async (_prompt, _img, opts) => {
      groqCalls += 1;
      assert.ok(opts?.signal instanceof AbortSignal);
      return JSON.stringify({ ok: true, source: "groq" });
    };

    const { z } = require("zod");
    const fallbackSchema = z.object({ ok: z.boolean(), source: z.string() });

    const fallbackRes = await groqService.callWithFallback({
      geminiCall: (signal) =>
        new Promise((_resolve, reject) => {
          geminiCalls += 1;
          assert.ok(signal instanceof AbortSignal);
          signal.addEventListener(
            "abort",
            () => {
              geminiAborted = true;
              const err = new Error("Request aborted");
              err.name = "AbortError";
              reject(err);
            },
            { once: true }
          );
        }),
      prompt: "test prompt",
      schema: fallbackSchema,
      timeoutMs: 80,
      returnMetadata: true,
    });

    assert.equal(geminiCalls, 1);
    assert.equal(geminiAborted, true);
    assert.equal(groqCalls, 1);
    assert.equal(fallbackRes.provider, "groq");
    assert.equal(fallbackRes.data.ok, true);

    // 2. HTTP 429 from Gemini does NOT retry Gemini even if message contains "JSON"
    let rateLimitedCalls = 0;
    let fallbackAfter429Calls = 0;
    groqHandler = async () => {
      fallbackAfter429Calls += 1;
      return "fallback-ok";
    };

    const rateRes = await groqService.callWithFallback({
      geminiCall: async () => {
        rateLimitedCalls += 1;
        const err = new Error("429 JSON quota exhausted");
        err.status = 429;
        throw err;
      },
      prompt: "rate-limit-check",
      timeoutMs: 1000,
    });
    assert.equal(rateLimitedCalls, 1);
    assert.equal(fallbackAfter429Calls, 1);
    assert.equal(rateRes, "fallback-ok");

    // 3. Controlled single retry ONLY on unparseable JSON response
    let jsonAttempts = 0;
    let jsonGroqCalls = 0;
    groqHandler = async () => {
      jsonGroqCalls += 1;
      return "{}";
    };

    const simpleSchema = z.object({ score: z.number() });
    const parsedOk = await groqService.callWithFallback({
      geminiCall: async () => {
        jsonAttempts += 1;
        return jsonAttempts === 1 ? "not valid json output" : '{"score": 9}';
      },
      prompt: "json-retry-check",
      schema: simpleSchema,
      timeoutMs: 1000,
    });
    assert.equal(jsonAttempts, 2);
    assert.equal(jsonGroqCalls, 0);
    assert.equal(parsedOk.score, 9);

    // 4. Bounded concurrency & backpressure (maxConcurrency=3, maxQueueSize=5 => max 8 admitted, excess rejected with 503 AI_OVERLOADED)
    aiSemaphore.resetStats();
    const slowResults = await Promise.allSettled(
      Array.from({ length: 12 }, (_, idx) =>
        groqService.callWithFallback({
          geminiCall: async () => {
            await new Promise((r) => setTimeout(r, 45));
            return `ok-${idx}`;
          },
          prompt: `load-${idx}`,
          timeoutMs: 2000,
        })
      )
    );

    const fulfilled = slowResults.filter((r) => r.status === "fulfilled");
    const rejected = slowResults.filter((r) => r.status === "rejected");
    const stats = aiSemaphore.getStats();

    assert.equal(fulfilled.length, 8);
    assert.equal(rejected.length, 4);
    assert.ok(stats.peakActive <= 3, `Expected peakActive <= 3, got ${stats.peakActive}`);
    for (const r of rejected) {
      assert.equal(r.reason.code, "AI_OVERLOADED");
      assert.equal(r.reason.statusCode, 503);
    }

    // 5. Single-flight deduplication + Interview per-session concurrency protection via Express app
    aiSemaphore.configure({ maxConcurrency: 8, maxQueueSize: 40, queueTimeoutMs: 5000 });

    let questionBankAiCalls = 0;
    let reportAiCalls = 0;
    geminiHandler = async (contents) => {
      const promptText = Array.isArray(contents) ? String(contents[0] || "") : String(contents || "");
      await new Promise((r) => setTimeout(r, 40));

      if (promptText.includes('"familyRapidFire"')) {
        questionBankAiCalls += 1;
        return JSON.stringify({
          introduction: ["Intro 1", "Intro 2"],
          family: ["Family 1"],
          familyRapidFire: ["Family RF"],
          education: ["Edu 1"],
          educationRapidFire: ["Edu RF"],
          responsibilities: ["Resp 1"],
          achievements: ["Ach 1"],
          failures: ["Fail 1"],
          leadership: ["Lead 1"],
          hobbies: ["Hobby 1"],
          defenceMotivation: ["Def 1"],
          currentAffairs: ["CA 1"],
          situational: ["Sit 1"],
          closing: ["Close 1"],
        });
      }
      if (promptText.includes("deepDiveQuestion")) {
        return JSON.stringify({
          contradictionDetected: false,
          findings: "Consistent.",
          deepDiveQuestion: "Tell me more about your initiative.",
        });
      }
      reportAiCalls += 1;
      return JSON.stringify({
        overallScore: 84,
        communication: 8,
        reasoning: 8,
        leadership: 8.5,
        socialAdaptability: 8,
        effectiveIntelligence: 8.5,
        initiative: 8.5,
        responsibility: 8.5,
        courage: 8,
        selfConfidence: 8.5,
        strengths: ["Decisive"],
        weaknesses: ["Keep examples concise"],
        contradictions: [],
        recommendationSummary: "Recommended trajectory.",
      });
    };
    groqHandler = async (prompt) => geminiHandler(prompt);

    const regRes = await request(app).post("/api/auth/register").send({
      name: "Single Flight Cadet",
      email: "singleflight@example.com",
      password: "Password123!",
    });
    const token = regRes.body.token;

    const startRes = await request(app)
      .post("/api/interview/start")
      .set("Authorization", `Bearer ${token}`)
      .send({ piq: { name: "Single Flight Cadet" } });
    assert.equal(startRes.status, 201);
    assert.equal(questionBankAiCalls, 1);
    const sessionId = startRes.body.sessionId;

    // Concurrent duplicate /answer on the same session: 1 succeeds (200), 1 rejected (409 ANSWER_IN_PROGRESS)
    const [ansA, ansB] = await Promise.all([
      request(app)
        .post("/api/interview/answer")
        .set("Authorization", `Bearer ${token}`)
        .send({ sessionId, answer: "First answer submitted concurrently." }),
      request(app)
        .post("/api/interview/answer")
        .set("Authorization", `Bearer ${token}`)
        .send({ sessionId, answer: "Duplicate concurrent answer." }),
    ]);
    const ansStatuses = [ansA.status, ansB.status].sort((a, b) => a - b);
    assert.deepEqual(ansStatuses, [200, 409]);

    // 5 concurrent /end requests for the same session coalesce onto ONE AI report evaluation
    reportAiCalls = 0;
    const endResponses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post("/api/interview/end")
          .set("Authorization", `Bearer ${token}`)
          .send({ sessionId })
      )
    );
    for (const r of endResponses) {
      assert.equal(r.status, 200);
      assert.equal(r.body.report.overallScore, 84);
    }
    assert.equal(reportAiCalls, 1);
  } finally {
    aiSemaphore.configure({ maxConcurrency: 8, maxQueueSize: 40, queueTimeoutMs: 15000 });
  }
});

test("Load Test: 10, 25, and 50 concurrent authenticated users against real Express + real MongoDB + AI concurrency semaphore", async () => {
  const port = await getFreePort();
  const srv = spawnLoadServer({ port, mongoUri });

  try {
    await waitForReady(srv.baseUrl);

    // Pre-create 50 candidate users in MongoDB with signed JWTs to exercise
    // realistic authenticated beta concurrency without triggering the per-IP /auth/login 15/15m brute-force cap.
    const users = [];
    for (let i = 0; i < 50; i++) {
      const userDoc = await User.create({
        name: `Beta Candidate ${i + 1}`,
        email: `beta.user.${i + 1}@example.com`,
        password: "Password123!",
        subscription: "pro",
      });
      const token = jwt.sign(
        { id: String(userDoc._id), tv: userDoc.tokenVersion || 0 },
        STRONG_TEST_JWT_SECRET,
        { expiresIn: "1d" }
      );
      users.push({ userDoc, token, index: i });
    }

    // Verify concurrent /api/auth/login within authLimiter threshold (10 simultaneous logins)
    const loginLatencies = [];
    const loginResults = await Promise.all(
      users.slice(0, 10).map(async (u) => {
        const t0 = performance.now();
        const res = await fetch(`${srv.baseUrl}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: u.userDoc.email, password: "Password123!" }),
        });
        loginLatencies.push(performance.now() - t0);
        return res.status;
      })
    );
    assert.ok(loginResults.every((s) => s === 200));

    const lookup = oirService.getQuestionLookupMap();

    async function runCandidateJourney(userObj, tierLabel) {
      const reqLatencies = [];
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userObj.token}`,
      };

      const timedFetch = async (urlPath, init = {}) => {
        const t0 = performance.now();
        const res = await fetch(`${srv.baseUrl}${urlPath}`, {
          ...init,
          headers: { ...headers, ...(init.headers || {}) },
        });
        const elapsed = performance.now() - t0;
        reqLatencies.push(elapsed);
        const body = await res.json().catch(() => ({}));
        return { status: res.status, body, elapsed };
      };

      // 1. Auth session check
      const me = await timedFetch("/api/auth/me");
      assert.equal(me.status, 200);

      // 2. OIR fetch 25 questions
      const oirQ = await timedFetch("/api/oir/questions?difficulty=medium&limit=25");
      assert.equal(oirQ.status, 200);
      assert.equal(oirQ.body.length, 25);

      // 3. OIR submit
      const oirSub = await timedFetch("/api/oir/submit", {
        method: "POST",
        body: JSON.stringify({
          answers: oirQ.body.map((q) => ({
            questionId: q.id,
            selectedAnswer: lookup.get(q.id).correctAnswer,
          })),
          difficulty: "medium",
          totalQuestions: 25,
          timeTaken: 300,
          submissionId: `load-${tierLabel}-u${userObj.index}`,
        }),
      });
      assert.equal(oirSub.status, 201);

      // 4. Start AI interview
      const intStart = await timedFetch("/api/interview/start", {
        method: "POST",
        body: JSON.stringify({
          piq: {
            name: userObj.userDoc.name,
            entry: "CDS",
            hobbies: "Running",
          },
        }),
      });
      assert.equal(intStart.status, 201);
      const sessionId = intStart.body.sessionId;

      // 5. Submit 2 answers (2nd answer triggers AI contradiction deep-dive)
      const ans1 = await timedFetch("/api/interview/answer", {
        method: "POST",
        body: JSON.stringify({ sessionId, answer: "Completed engineering degree in 2024." }),
      });
      assert.equal(ans1.status, 200);

      const ans2 = await timedFetch("/api/interview/answer", {
        method: "POST",
        body: JSON.stringify({ sessionId, answer: "Captained college football squad." }),
      });
      assert.equal(ans2.status, 200);

      // 6. End interview & compile OLQ report
      const intEnd = await timedFetch("/api/interview/end", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
      });
      assert.equal(intEnd.status, 200);
      assert.equal(intEnd.body.evaluationUnavailable, false);

      // 7. PPDT story submission
      const ppdt = await timedFetch("/api/ppdt/evaluate", {
        method: "POST",
        body: JSON.stringify({
          image: VALID_PNG_BASE64,
          pictureId: `local_${(userObj.index % 5) + 1}`,
        }),
      });
      assert.equal(ppdt.status, 201);

      // 8. Profile & history aggregation
      const profile = await timedFetch("/api/profile/details");
      assert.equal(profile.status, 200);

      return reqLatencies;
    }

    const tierReports = [];
    for (const concurrency of [10, 25, 50]) {
      const cohort = users.slice(0, concurrency);
      const tStart = performance.now();
      const allLatenciesNested = await Promise.all(
        cohort.map((u) => runCandidateJourney(u, `c${concurrency}`))
      );
      const totalDurationMs = Math.round(performance.now() - tStart);
      const flatLatencies = allLatenciesNested.flat().sort((a, b) => a - b);
      const avgMs = Math.round(
        flatLatencies.reduce((sum, x) => sum + x, 0) / flatLatencies.length
      );

      const report = {
        concurrentUsers: concurrency,
        totalRequests: flatLatencies.length,
        failures: 0,
        totalDurationMs,
        reqPerSec: Number(((flatLatencies.length / totalDurationMs) * 1000).toFixed(1)),
        avgLatencyMs: avgMs,
        p95LatencyMs: Math.round(percentile(flatLatencies, 95)),
        maxLatencyMs: Math.round(flatLatencies[flatLatencies.length - 1]),
      };
      tierReports.push(report);
    }

    console.log("[Load Test Summary]", JSON.stringify(tierReports));
    assert.equal(tierReports.length, 3);
  } finally {
    await stopChild(srv.child);
  }
});
