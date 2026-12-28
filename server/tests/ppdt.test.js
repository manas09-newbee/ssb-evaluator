const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const {
  app,
  store,
  resetState,
  setGeminiMock,
  setGroqMock,
} = require("./helpers/testHarness");

// Minimal valid 1x1 PNG binary (67 bytes)
const VALID_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test.beforeEach(() => {
  resetState();
});

test("PPDT: loads local scenario cards", async () => {
  const res = await request(app).get("/api/ppdt/images");
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.ok(res.body.length > 0);
  assert.ok(res.body[0].url.includes("/ppdt_images/"));
});

test("PPDT: rejects invalid MIME type, corrupt magic bytes, and oversized (>5MB) images", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "PPDT Candidate",
    email: "ppdt.val@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  // Invalid MIME (SVG)
  const svgRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      pictureId: "local_1",
    });
  assert.equal(svgRes.status, 400);
  assert.equal(svgRes.body.code, "INVALID_IMAGE_TYPE");

  // Corrupt magic bytes (text disguised as image/png)
  const fakePng = `data:image/png;base64,${Buffer.from("this is definitely not a png image buffer!").toString("base64")}`;
  const corruptRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: fakePng,
      pictureId: "local_1",
    });
  assert.equal(corruptRes.status, 400);
  assert.equal(corruptRes.body.code, "CORRUPT_IMAGE");

  // Oversized decoded image (> 5MB)
  const hugeBuf = Buffer.alloc(5 * 1024 * 1024 + 512, 0x41);
  hugeBuf[0] = 0x89;
  hugeBuf[1] = 0x50;
  hugeBuf[2] = 0x4e;
  hugeBuf[3] = 0x47;
  const bigRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: `data:image/png;base64,${hugeBuf.toString("base64")}`,
      pictureId: "local_1",
    });
  assert.equal(bigRes.status, 413);
  assert.equal(bigRes.body.code, "IMAGE_TOO_LARGE");
});

test("PPDT: evaluates valid handwritten story photo, validates Zod OLQs, saves report, and refuses fabricated fallback on AI failure", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "PPDT Success",
    email: "ppdt.ok@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  setGeminiMock(async () =>
    JSON.stringify({
      transcription: "Ravi noticed floodwater rising near the school and coordinated evacuation.",
      handwritingScore: 8,
      grammarScore: 7.5,
      storyScore: 8.5,
      narration: "Structured past, present, and future flow.",
      imagination: "Practical community disaster response.",
      positivity: "Constructive problem-solving.",
      officerLikeQualities: "Strong initiative and social responsibility.",
      positiveIndicators: ["Proactive leadership", "Calm under pressure"],
      negativeIndicators: ["Conclusion slightly rushed"],
      strengths: ["Clear hero identification"],
      weaknesses: ["Add exact headcount verification step"],
      recommendations: ["Keep handwriting spacing consistent"],
      olqScores: {
        effectiveIntelligence: 8,
        reasoning: 8,
        initiative: 9,
        leadership: 8.5,
        cooperation: 8,
        communication: 7.5,
        responsibility: 8.5,
        courage: 8,
        selfConfidence: 8,
      },
    })
  );

  const okRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: VALID_PNG_BASE64,
      pictureId: "local_1",
    });

  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.handwritingScore, 8);
  assert.equal(okRes.body.olqScores.courage, 8);
  assert.equal(okRes.body.olqScores.reasoning, 8);
  assert.equal(store.ppdtReports.length, 1);
  assert.equal(store.ppdtReports[0].imageUrl, undefined);

  // When both AI providers fail, do NOT fabricate scores or save fake report
  setGeminiMock(async () => {
    throw new Error("Gemini failure");
  });
  setGroqMock(async () => {
    throw new Error("Groq failure");
  });

  const failRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: VALID_PNG_BASE64,
      pictureId: "local_1",
    });

  assert.equal(failRes.status, 502);
  assert.equal(failRes.body.code, "AI_EVALUATION_FAILED");
  assert.equal(store.ppdtReports.length, 1);
});

test("PPDT: supports fast 2-stage OCR -> Groq-primary text grading and Gemini 429 circuit-breaker fast failover", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "PPDT FastPath",
    email: "ppdt.fast@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  let geminiCalls = 0;
  let groqCalls = 0;

  // Stage 1: Fast Vision OCR
  setGeminiMock(async () => {
    geminiCalls += 1;
    return JSON.stringify({
      transcription: "Arjun organized villagers to repair the damaged culvert before monsoon rains arrived.",
      handwritingScore: 8.5,
    });
  });

  const ocrRes = await request(app)
    .post("/api/ppdt/ocr")
    .set("Authorization", `Bearer ${token}`)
    .send({
      image: VALID_PNG_BASE64,
      pictureId: "local_2",
    });

  assert.equal(ocrRes.status, 200);
  assert.equal(ocrRes.body.handwritingScore, 8.5);
  assert.ok(ocrRes.body.transcription.includes("Arjun organized"));
  assert.equal(geminiCalls, 1);

  // Stage 2: Text-only grading runs Groq-primary (~1.5-2.5s) without calling Gemini
  setGroqMock(async () => {
    groqCalls += 1;
    return JSON.stringify({
      grammarScore: 8,
      storyScore: 8.5,
      narration: "Crisp chronological flow.",
      imagination: "Practical rural infrastructure initiative.",
      positivity: "Community-driven constructive action.",
      officerLikeQualities: "High initiative and organizing ability.",
      positiveIndicators: ["Mobilized local team"],
      negativeIndicators: ["Could mention safety checks"],
      strengths: ["Practical hero"],
      weaknesses: ["Brief ending"],
      recommendations: ["Add timeline details"],
      olqScores: {
        effectiveIntelligence: 8,
        reasoning: 8,
        initiative: 9,
        leadership: 8.5,
        cooperation: 8.5,
        communication: 8,
        responsibility: 8.5,
        courage: 7.5,
        selfConfidence: 8,
      },
    });
  });

  const gradeRes = await request(app)
    .post("/api/ppdt/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({
      transcription: ocrRes.body.transcription,
      handwritingScore: ocrRes.body.handwritingScore,
      pictureId: "local_2",
    });

  assert.equal(gradeRes.status, 201);
  assert.equal(gradeRes.body.provider, "groq");
  assert.equal(gradeRes.body.handwritingScore, 8.5);
  assert.equal(gradeRes.body.storyScore, 8.5);
  assert.equal(groqCalls, 1);
  assert.equal(geminiCalls, 1);

  // Circuit breaker check: Gemini 429 opens circuit so subsequent OCR skips Gemini immediately
  let rateLimitedGeminiCalls = 0;
  setGeminiMock(async () => {
    rateLimitedGeminiCalls += 1;
    const err = new Error("429 RESOURCE_EXHAUSTED: quota exceeded");
    err.status = 429;
    throw err;
  });
  setGroqMock(async () =>
    JSON.stringify({
      transcription: "Fallback Groq Vision OCR story.",
      handwritingScore: 7.5,
    })
  );

  const first429Fallback = await request(app)
    .post("/api/ppdt/ocr")
    .set("Authorization", `Bearer ${token}`)
    .send({ image: VALID_PNG_BASE64, pictureId: "local_3" });
  assert.equal(first429Fallback.status, 200);
  assert.equal(first429Fallback.body.provider, "groq");
  assert.equal(rateLimitedGeminiCalls, 1);

  // Next call should bypass Gemini immediately while circuit is open!
  const secondCircuitBypass = await request(app)
    .post("/api/ppdt/ocr")
    .set("Authorization", `Bearer ${token}`)
    .send({ image: VALID_PNG_BASE64, pictureId: "local_4" });
  assert.equal(secondCircuitBypass.status, 200);
  assert.equal(secondCircuitBypass.body.provider, "groq");
  assert.equal(rateLimitedGeminiCalls, 1, "Expected Gemini to be bypassed while circuit is open");
});
