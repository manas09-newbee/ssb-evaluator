const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { app, store, resetState, setDbOutage, setWhisperMock } = require("./helpers/testHarness");

test.beforeEach(() => {
  resetState();
});

test("Deployment: /health and /ready endpoints report accurate health and DB readiness", async () => {
  const healthRes = await request(app).get("/health");
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.body.status, "ok");

  const readyRes = await request(app).get("/ready");
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.body.status, "ready");
  assert.equal(readyRes.body.checks.database.connected, true);

  setDbOutage(true);
  const notReadyRes = await request(app).get("/ready");
  assert.equal(notReadyRes.status, 503);
  assert.equal(notReadyRes.body.status, "not_ready");
});

test("CORS: strict allowlist allows configured Vercel origin and rejects unauthorized or unconfigured origins with 403", async () => {
  const prevOrigins = process.env.ALLOWED_ORIGINS;
  const prevEnv = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = "production";
    process.env.ALLOWED_ORIGINS = "https://olqinsight.vercel.app";

    const allowedRes = await request(app)
      .get("/health")
      .set("Origin", "https://olqinsight.vercel.app");
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers["access-control-allow-origin"], "https://olqinsight.vercel.app");

    const blockedRes = await request(app)
      .get("/health")
      .set("Origin", "https://evil-site.example.com");
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.code, "CORS_FORBIDDEN");

    // Empty ALLOWED_ORIGINS in production MUST NOT allow arbitrary origins
    process.env.ALLOWED_ORIGINS = "";
    const emptyBlockedRes = await request(app)
      .get("/health")
      .set("Origin", "https://random-origin.example.com");
    assert.equal(emptyBlockedRes.status, 403);
  } finally {
    process.env.ALLOWED_ORIGINS = prevOrigins;
    process.env.NODE_ENV = prevEnv;
  }
});

test("Security & Limits: audio transcribe validates MIME type, expired subscription reverts to free limits, and profile updates work", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Subscription Tester",
    email: "sub.test@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  // 1. Transcribe accepts valid webm audio and rejects invalid text MIME
  setWhisperMock(async () => "Hello, I am ready for my interview.");
  const audioOkRes = await request(app)
    .post("/api/interview/transcribe")
    .set("Authorization", `Bearer ${token}`)
    .attach("audio", Buffer.from("fake-webm-audio-bytes"), {
      filename: "answer.webm",
      contentType: "audio/webm",
    });
  assert.equal(audioOkRes.status, 200);
  assert.equal(audioOkRes.body.transcript, "Hello, I am ready for my interview.");

  const badMimeRes = await request(app)
    .post("/api/interview/transcribe")
    .set("Authorization", `Bearer ${token}`)
    .attach("audio", Buffer.from("not audio"), {
      filename: "payload.exe",
      contentType: "application/x-msdownload",
    });
  assert.equal(badMimeRes.status, 400);
  assert.equal(badMimeRes.body.code, "UNSUPPORTED_AUDIO_TYPE");

  // 2. Expired premium subscription reverts to free tier and enforces 10/day PPDT limit
  const userDoc = store.users[0];
  userDoc.subscription = "premium";
  userDoc.subscriptionExpiresAt = new Date(Date.now() - 24 * 60 * 60 * 1000); // expired yesterday

  // Seed 10 PPDT reports created today
  const PPDTReport = require("../models/PPDTReport");
  for (let i = 0; i < 10; i++) {
    await PPDTReport.create({
      user: userDoc._id,
      pictureId: "local_1",
      storyScore: 7,
      handwritingScore: 7,
      grammarScore: 7,
      attemptNumber: i + 1,
    });
  }

  const limitRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({ image: "anything", pictureId: "local_1" });
  assert.equal(limitRes.status, 429);
  assert.equal(limitRes.body.code, "PPDT_DAILY_LIMIT");

  // 3. Profile details reflect effective free tier and PUT /api/profile/details updates name
  const profileRes = await request(app)
    .get("/api/profile/details")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.body.user.subscription, "free");
  assert.equal(profileRes.body.subscriptionSummary.isExpiredPaid, true);
  assert.equal(profileRes.body.testHistory[1].score, "Story: 7/10");

  const updateRes = await request(app)
    .put("/api/profile/details")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "MajorVikram Updated" });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.body.user.name, "MajorVikram Updated");
});
