const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const VALID_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const STRONG_TEST_JWT_SECRET =
  "b8f4e2a9c1d7f0635a8e4c2b9d1f6a30e5c8b2d4f7a1c9e3b5d8f0a2c4e6b1d3";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = STRONG_TEST_JWT_SECRET;
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "integration-stub-gemini-key";
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "integration-stub-groq-key";

// Stub outbound AI providers in-process for direct supertest(app) suites while keeping
// all Express routes, Mongoose models, and real MongoDB queries/indexes unmocked.
const geminiClient = require("../../services/geminiClient");
const groqService = require("../../services/groqService");
const oirService = require("../../modules/oir/oir.service");

geminiClient.generateWithGemini = async (contents) => {
  const text = Array.isArray(contents) ? String(contents[0] || "") : String(contents || "");
  if (text.includes('"familyRapidFire"')) {
    return JSON.stringify({
      introduction: ["Introduce yourself cleanly.", "Walk through your daily routine."],
      family: ["Tell me about your family."],
      familyRapidFire: ["Father's occupation, mother's occupation, siblings, income?"],
      education: ["Favorite academic subject and why?"],
      educationRapidFire: ["10th marks, 12th marks, school name, close friends?"],
      responsibilities: ["Key responsibilities handled?"],
      achievements: ["Proudest achievement?"],
      failures: ["How did you overcome a setback?"],
      leadership: ["Example of leading peers?"],
      hobbies: ["How do you pursue your hobbies?"],
      defenceMotivation: ["Why do you want to join the Armed Forces?"],
      currentAffairs: ["Two major recent national developments?"],
      situational: ["Your teammate misses a deadline; what do you do?"],
      closing: ["Anything else to add?"],
    });
  }
  if (text.includes("deepDiveQuestion")) {
    return JSON.stringify({
      contradictionDetected: true,
      findings: "Clarification needed on sports participation timeline.",
      deepDiveQuestion: "When did you transition from player to tournament organizer?",
    });
  }
  if (text.includes("PPDT")) {
    return JSON.stringify({
      transcription: "Candidate wrote a decisive community rescue story.",
      handwritingScore: 8,
      grammarScore: 8,
      storyScore: 8,
      narration: "Structured P-P-F narration.",
      imagination: "Realistic civic action.",
      positivity: "Constructive mindset.",
      officerLikeQualities: "Initiative and responsibility.",
      positiveIndicators: ["Proactive", "Team-oriented"],
      negativeIndicators: [],
      strengths: ["Clear structure"],
      weaknesses: ["Could detail resource allocation"],
      recommendations: ["Keep lines evenly spaced"],
      olqScores: {
        effectiveIntelligence: 8,
        reasoning: 8,
        initiative: 8,
        leadership: 8,
        cooperation: 8,
        communication: 8,
        responsibility: 8,
        courage: 8,
        selfConfidence: 8,
      },
    });
  }
  return JSON.stringify({
    overallScore: 82,
    communication: 8,
    reasoning: 8,
    leadership: 8,
    socialAdaptability: 8,
    effectiveIntelligence: 8.5,
    initiative: 8,
    responsibility: 8,
    courage: 8,
    selfConfidence: 8,
    strengths: ["Clear thinking", "Consistent narrative"],
    weaknesses: ["Expand strategic awareness"],
    contradictions: ["Clarified sports timeline"],
    recommendationSummary: "Strong potential for SSB recommendation.",
  });
};

groqService.generateWithGroq = async (prompt) => geminiClient.generateWithGemini(prompt);

const connectDB = require("../../config/db");
const app = require("../../app");
const User = require("../../models/User");
const PIQ = require("../../models/PIQ");
const Interview = require("../../models/Interview");
const PPDTReport = require("../../models/PPDTReport");
const OIRAttempt = require("../../models/OIRAttempt");
const sessionStore = require("../../modules/interview/sessionStore");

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
      if (res.status === 200) {
        return;
      }
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/ready`);
}

function spawnBackendInstance({ port, mongoUri }) {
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
        GEMINI_API_KEY: "integration-stub-gemini-key",
        GROQ_API_KEY: "integration-stub-groq-key",
        STUB_AI_DELAY_MS: "5",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let logs = "";
  child.stdout.on("data", (chunk) => {
    logs += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    logs += chunk.toString();
  });

  return {
    child,
    baseUrl: `http://127.0.0.1:${port}`,
    getLogs: () => logs,
  };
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

test("Real MongoDB: interview persistence, OLQ report storage, and cross-user ownership checks", async () => {
  sessionStore.clear();

  const userARes = await request(app).post("/api/auth/register").send({
    name: "Mongo Cadet A",
    email: "mongo.a@example.com",
    password: "Password123!",
  });
  assert.equal(userARes.status, 201);
  const tokenA = userARes.body.token;

  const userBRes = await request(app).post("/api/auth/register").send({
    name: "Mongo Cadet B",
    email: "mongo.b@example.com",
    password: "Password123!",
  });
  assert.equal(userBRes.status, 201);
  const tokenB = userBRes.body.token;

  const startRes = await request(app)
    .post("/api/interview/start")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      piq: {
        name: "Mongo Cadet A",
        hobbies: "Distance running",
        positionsOfResponsibility: "Sports Captain",
      },
    });
  assert.equal(startRes.status, 201);
  const sessionId = startRes.body.sessionId;

  const ans1 = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ sessionId, answer: "I hail from Dehradun and completed B.Tech in ECE." });
  assert.equal(ans1.status, 200);
  assert.equal(ans1.body.historyCount, 1);

  const ans2 = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ sessionId, answer: "I organized annual college athletics meets." });
  assert.equal(ans2.status, 200);
  assert.equal(ans2.body.historyCount, 2);
  assert.equal(ans2.body.stage, "dynamic_deep_dive");

  // Clear in-memory session cache; verify real MongoDB recovery
  sessionStore.clear();

  const dbDoc = await Interview.findOne({ sessionId });
  assert.ok(dbDoc);
  assert.equal(dbDoc.status, "ongoing");
  assert.equal(dbDoc.transcript.length, 2);
  assert.equal(dbDoc.contradictions.length, 1);

  // User B must be forbidden from viewing, answering, or ending User A's session
  const bGetSession = await request(app)
    .get(`/api/interview/session/${sessionId}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(bGetSession.status, 403);

  const bAnswer = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${tokenB}`)
    .send({ sessionId, answer: "Unauthorized answer injection" });
  assert.equal(bAnswer.status, 403);

  const bEnd = await request(app)
    .post("/api/interview/end")
    .set("Authorization", `Bearer ${tokenB}`)
    .send({ sessionId });
  assert.equal(bEnd.status, 403);

  // User A completes interview
  const endRes = await request(app)
    .post("/api/interview/end")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ sessionId });
  assert.equal(endRes.status, 200);
  assert.equal(endRes.body.report.overallScore, 82);

  const completedDoc = await Interview.findOne({ sessionId });
  assert.equal(completedDoc.status, "completed");
  assert.equal(completedDoc.expiresAt, undefined);
  assert.equal(completedDoc.evaluation.overallScore, 82);

  const rawCompletedDoc = await Interview.collection.findOne({ _id: completedDoc._id });
  assert.equal(rawCompletedDoc.expiresAt, undefined);

  // User A can also submit OIR & User B is forbidden from viewing that report
  const qRes = await request(app)
    .get("/api/oir/questions?difficulty=hard&limit=100")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(qRes.status, 200);
  assert.equal(qRes.body.length, 100);
  const lookup = oirService.getQuestionLookupMap();
  const submitOir = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      answers: qRes.body.map((q) => ({
        questionId: q.id,
        selectedAnswer: lookup.get(q.id).correctAnswer,
      })),
      difficulty: "hard",
      totalQuestions: 100,
      timeTaken: 900,
      submissionId: "mongo-oir-100-check",
    });
  assert.equal(submitOir.status, 201);
  assert.equal(submitOir.body.correct, 100);

  const bOirReport = await request(app)
    .get(`/api/oir/report/${submitOir.body.attemptId}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(bOirReport.status, 403);
});

test("Real MongoDB: simultaneous PPDT submissions by the same user assign unique atomic attemptNumbers", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Concurrent PPDT User",
    email: "ppdt.concurrent@example.com",
    password: "Password123!",
  });
  assert.equal(regRes.status, 201);
  const token = regRes.body.token;
  const userId = regRes.body._id;

  const responses = await Promise.all(
    [1, 2, 3, 4, 5].map((idx) =>
      request(app)
        .post("/api/ppdt/evaluate")
        .set("Authorization", `Bearer ${token}`)
        .send({
          image: VALID_PNG_BASE64,
          pictureId: `local_${idx}`,
        })
    )
  );

  for (const res of responses) {
    assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
  }

  const attemptNumbers = responses.map((r) => r.body.attemptNumber).sort((a, b) => a - b);
  assert.deepEqual(attemptNumbers, [1, 2, 3, 4, 5]);

  const savedReports = await PPDTReport.find({ user: userId }).sort({ attemptNumber: 1 });
  assert.equal(savedReports.length, 5);
  assert.deepEqual(
    savedReports.map((r) => r.attemptNumber),
    [1, 2, 3, 4, 5]
  );

  const updatedUser = await User.findById(userId);
  assert.equal(updatedUser.ppdtAttemptSeq, 5);
});

test("Real Backend Process Restart & Multi-Instance Recovery: session persists across SIGTERM and multiple processes", async () => {
  const port1 = await getFreePort();
  const port2 = await getFreePort();
  const port3 = await getFreePort();

  const inst1 = spawnBackendInstance({ port: port1, mongoUri });
  let inst2 = null;
  let inst3 = null;

  try {
    await waitForReady(inst1.baseUrl);

    const regRes = await fetch(`${inst1.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Restart Recovery Cadet",
        email: "restart.recovery@example.com",
        password: "Password123!",
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    const token = regData.token;

    const startRes = await fetch(`${inst1.baseUrl}/api/interview/start`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        piq: { name: "Restart Recovery Cadet", entry: "NDA" },
      }),
    });
    assert.equal(startRes.status, 201);
    const { sessionId } = await startRes.json();

    const ans1 = await fetch(`${inst1.baseUrl}/api/interview/answer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionId, answer: "Answer one before backend process restart." }),
    });
    assert.equal(ans1.status, 200);

    const ans2 = await fetch(`${inst1.baseUrl}/api/interview/answer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionId, answer: "Answer two before backend process restart." }),
    });
    assert.equal(ans2.status, 200);

    // Hard restart: terminate Instance 1 completely
    await stopChild(inst1.child);

    // Boot two fresh backend instances connected to the same MongoDB
    inst2 = spawnBackendInstance({ port: port2, mongoUri });
    inst3 = spawnBackendInstance({ port: port3, mongoUri });
    await Promise.all([waitForReady(inst2.baseUrl), waitForReady(inst3.baseUrl)]);

    // Resume on Instance 2
    const activeRes = await fetch(`${inst2.baseUrl}/api/interview/active`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(activeRes.status, 200);
    const activeData = await activeRes.json();
    assert.equal(activeData.hasActiveSession, true);
    assert.equal(activeData.session.sessionId, sessionId);
    assert.equal(activeData.session.historyCount, 2);

    const stateRes = await fetch(`${inst2.baseUrl}/api/interview/session/${sessionId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(stateRes.status, 200);
    const stateData = await stateRes.json();
    assert.equal(stateData.transcript.length, 2);

    // Submit 3rd answer on Instance 2, then finalize on Instance 3 (cross-instance handoff)
    const ans3 = await fetch(`${inst2.baseUrl}/api/interview/answer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionId, answer: "Answer three after restart on instance 2." }),
    });
    assert.equal(ans3.status, 200);
    const ans3Data = await ans3.json();
    assert.equal(ans3Data.historyCount, 3);

    const endRes = await fetch(`${inst3.baseUrl}/api/interview/end`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sessionId }),
    });
    assert.equal(endRes.status, 200);
    const endData = await endRes.json();
    assert.equal(endData.evaluationUnavailable, false);
    assert.equal(endData.report.overallScore, 81);
    assert.equal(endData.responseMetrics.totalQuestionsAnswered, 3);
  } finally {
    await Promise.all([stopChild(inst1.child), stopChild(inst2?.child), stopChild(inst3?.child)]);
  }
});

test("Real MongoDB Outage: stopping mongod surfaces 503 DB_UNAVAILABLE and /ready not_ready rather than 401", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Outage Check User",
    email: "real.outage@example.com",
    password: "Password123!",
  });
  assert.equal(regRes.status, 201);
  const token = regRes.body.token;

  // Stop the real MongoDB server cleanly
  await mongod.stop();
  mongod = null;

  // Give Mongoose topology heartbeat/socket close a short moment to reflect disconnection
  const deadline = Date.now() + 5000;
  while (mongoose.connection.readyState === 1 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 50));
  }

  const readyRes = await request(app).get("/ready");
  assert.equal(readyRes.status, 503);
  assert.equal(readyRes.body.status, "not_ready");

  const meRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(meRes.status, 503);
  assert.equal(meRes.body.code, "DB_UNAVAILABLE");

  const profileRes = await request(app)
    .get("/api/profile/details")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(profileRes.status, 503);
  assert.equal(profileRes.body.code, "DB_UNAVAILABLE");

  const oirStatsRes = await request(app)
    .get("/api/oir/stats")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(oirStatsRes.status, 503);
  assert.equal(oirStatsRes.body.code, "DB_UNAVAILABLE");
});
