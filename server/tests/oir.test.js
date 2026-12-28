const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { app, store, resetState } = require("./helpers/testHarness");
const oirService = require("../modules/oir/oir.service");

test.beforeEach(() => {
  resetState();
});

test("OIR: validates counts (25/50/75/100) and difficulties, rejects invalid params, never duplicates questions, and strips answer keys", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "OIR Cadet",
    email: "oir.cadet@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  for (const difficulty of ["easy", "medium", "hard", "all"]) {
    for (const limit of [25, 50, 75, 100]) {
      const res = await request(app)
        .get(`/api/oir/questions?difficulty=${difficulty}&limit=${limit}`)
        .set("Authorization", `Bearer ${token}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.length, limit);

      // Zero duplicate questions inside test & no leaked correctAnswer/explanation
      const uniqueIds = new Set(res.body.map((q) => q.id));
      assert.equal(uniqueIds.size, res.body.length);
      assert.equal(res.body[0].correctAnswer, undefined);
      assert.equal(res.body[0].explanation, undefined);
    }
  }

  // Reject invalid count
  const badLimitRes = await request(app)
    .get("/api/oir/questions?difficulty=easy&limit=33")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badLimitRes.status, 400);

  // Reject invalid difficulty
  const badDiffRes = await request(app)
    .get("/api/oir/questions?difficulty=impossible&limit=25")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badDiffRes.status, 400);
});

test("OIR: accurate scoring math, idempotent submissionId deduplication, and ownership check on report", async () => {
  const user1 = await request(app).post("/api/auth/register").send({
    name: "OIR User 1",
    email: "oir1@example.com",
    password: "Password123!",
  });
  const user2 = await request(app).post("/api/auth/register").send({
    name: "OIR User 2",
    email: "oir2@example.com",
    password: "Password123!",
  });

  const qRes = await request(app)
    .get("/api/oir/questions?difficulty=easy&limit=25")
    .set("Authorization", `Bearer ${user1.body.token}`);
  const questions = qRes.body;
  const lookup = oirService.getQuestionLookupMap();

  // Construct deterministic answers: 10 correct, 5 incorrect, 10 skipped
  const answersPayload = questions.map((q, idx) => {
    const realQ = lookup.get(q.id);
    if (idx < 10) {
      return { questionId: q.id, selectedAnswer: realQ.correctAnswer };
    }
    if (idx < 15) {
      const wrongOption = realQ.options.find((opt) => opt !== realQ.correctAnswer) || "WRONG";
      return { questionId: q.id, selectedAnswer: wrongOption };
    }
    return { questionId: q.id, selectedAnswer: "" };
  });

  const submissionId = "oir-dedup-test-uuid-1234";
  const submitRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${user1.body.token}`)
    .send({
      answers: answersPayload,
      difficulty: "easy",
      totalQuestions: 25,
      timeTaken: 420,
      submissionId,
    });

  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.body.correct, 10);
  assert.equal(submitRes.body.incorrect, 5);
  assert.equal(submitRes.body.skipped, 10);
  assert.equal(submitRes.body.score, 10);
  assert.equal(submitRes.body.maxScore, 25);
  assert.equal(submitRes.body.accuracy, 40);

  // Duplicate submission with same submissionId returns same record without creating a 2nd attempt
  const dupSubmitRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${user1.body.token}`)
    .send({
      answers: answersPayload,
      difficulty: "easy",
      totalQuestions: 25,
      timeTaken: 420,
      submissionId,
    });

  assert.equal(dupSubmitRes.status, 200);
  assert.equal(String(dupSubmitRes.body.attemptId), String(submitRes.body.attemptId));
  assert.equal(store.oirAttempts.length, 1);

  // Report ownership check: user2 gets 403
  const otherReportRes = await request(app)
    .get(`/api/oir/report/${submitRes.body.attemptId}`)
    .set("Authorization", `Bearer ${user2.body.token}`);
  assert.equal(otherReportRes.status, 403);

  // Invalid ObjectId gets 400
  const invalidIdRes = await request(app)
    .get("/api/oir/report/not-a-valid-object-id")
    .set("Authorization", `Bearer ${user1.body.token}`);
  assert.equal(invalidIdRes.status, 400);
});

test("OIR: question bank passes full automated validation across all 18 categories, 10 disjoint mocks, and serves visual SVGs", async () => {
  const { validateBank, ALLOWED_CATEGORIES, VISUAL_CATEGORIES } = require("../scripts/validateOirBank");
  const report = validateBank();
  assert.equal(report.valid, true, `Validation errors: ${report.errors.join("; ")}`);
  assert.equal(report.total, 579);
  assert.equal(report.countsByDifficulty.Easy, 193);
  assert.equal(report.countsByDifficulty.Medium, 193);
  assert.equal(report.countsByDifficulty.Hard, 193);
  assert.equal(report.visualCount, 207);
  assert.equal(report.mockCount, 10);
  assert.equal(report.uniqueMockQuestionCount, 500);

  for (const cat of ALLOWED_CATEGORIES) {
    const row = report.countsMatrix[cat];
    assert.ok(row && row.Easy >= 7 && row.Medium >= 7 && row.Hard >= 7, `Expected >=7 per difficulty for ${cat}`);
  }

  // Register user and fetch a full 100-question set covering visual categories
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Visual Cadet",
    email: "visual.cadet@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  const qRes = await request(app)
    .get("/api/oir/questions?difficulty=all&limit=100")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(qRes.status, 200);

  const visualQ = qRes.body.find((q) => VISUAL_CATEGORIES.has(q.category));
  assert.ok(visualQ, "Expected at least one visual question in a 100-question mixed run");
  assert.ok(visualQ.id.startsWith("OIR-"), `Expected explicit ID, got ${visualQ.id}`);
  assert.ok(visualQ.diagram && visualQ.diagram.startsWith("/oir_images/"));
  assert.equal(visualQ.correctAnswer, undefined);
  assert.equal(visualQ.explanation, undefined);

  // Confirm Express serves the SVG file directly with 200 and SVG content type
  const svgRes = await request(app).get(visualQ.diagram);
  assert.equal(svgRes.status, 200);
  assert.match(svgRes.headers["content-type"] || "", /svg/i);
  assert.ok(svgRes.body.toString("utf8").includes("<svg") || (svgRes.text || "").includes("<svg"));

  // Submit run and confirm report exposes correctAnswer, explanation, and diagram
  const lookup = oirService.getQuestionLookupMap();
  const submitRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${token}`)
    .send({
      answers: qRes.body.map((q) => ({
        questionId: q.id,
        selectedAnswer: lookup.get(q.id).correctAnswer,
      })),
      difficulty: "all",
      totalQuestions: 100,
      timeTaken: 900,
      submissionId: "oir-visual-report-check-001",
    });

  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.body.correct, 100);
  const reportVisualAns = submitRes.body.answers.find((a) => a.diagram === visualQ.diagram);
  assert.ok(reportVisualAns, "Expected visual diagram preserved in submitted report");
  assert.equal(reportVisualAns.correctAnswer, lookup.get(visualQ.id).correctAnswer);
  assert.ok(reportVisualAns.explanation && reportVisualAns.explanation.length >= 25);

  // Reject duplicate questionId in a submission
  const dupIdSubmit = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${token}`)
    .send({
      answers: qRes.body.slice(0, 25).map(() => ({
        questionId: qRes.body[0].id,
        selectedAnswer: qRes.body[0].options[0],
      })),
      difficulty: "all",
      totalQuestions: 25,
      timeTaken: 60,
    });
  assert.equal(dupIdSubmit.status, 400);
  assert.equal(dupIdSubmit.body.code, "DUPLICATE_QUESTION_ID");
});

test("OIR: rejects invalid questionId and exposes weighted scoring (Easy=1, Medium=2, Hard=3)", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Scoring Cadet",
    email: "scoring.cadet@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  const hardRes = await request(app)
    .get("/api/oir/questions?difficulty=hard&limit=25")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(hardRes.status, 200);
  const lookup = oirService.getQuestionLookupMap();

  const submitRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${token}`)
    .send({
      answers: hardRes.body.map((q, i) => ({
        questionId: q.id,
        selectedAnswer: i < 5 ? lookup.get(q.id).correctAnswer : "",
      })),
      difficulty: "hard",
      totalQuestions: 25,
      timeTaken: 300,
    });
  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.body.score, 15);
  assert.equal(submitRes.body.maxScore, 75);
  assert.equal(submitRes.body.accuracy, 20);

  const badIdRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${token}`)
    .send({
      answers: hardRes.body.map((q, i) => ({
        questionId: i === 0 ? "OIR-DOES-NOT-EXIST-999" : q.id,
        selectedAnswer: "",
      })),
      difficulty: "hard",
      totalQuestions: 25,
      timeTaken: 30,
    });
  assert.equal(badIdRes.status, 400);
  assert.equal(badIdRes.body.code, "INVALID_QUESTION_ID");
});

test("OIR: serves 10 strictly disjoint 50-question mocks (500 unique questions), tracks completion, and computes SSB OIR 1-5 ratings", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Mock Cadet",
    email: "mock.cadet@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  const catalogRes = await request(app)
    .get("/api/oir/mocks")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(catalogRes.status, 200);
  assert.equal(catalogRes.body.mocks.length, 10);
  assert.equal(catalogRes.body.summary.totalMocks, 10);
  assert.equal(catalogRes.body.summary.completedMocksCount, 0);

  // Fetch all 10 mocks and prove ZERO overlapping question IDs across all 500 questions
  const globalSeen = new Set();
  let mock1Questions = null;
  for (let i = 1; i <= 10; i++) {
    const mRes = await request(app)
      .get(`/api/oir/mocks/mock-${i}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(mRes.status, 200);
    assert.equal(mRes.body.mock.id, `mock-${i}`);
    assert.equal(mRes.body.questions.length, 50);
    assert.equal(mRes.body.mock.durationSeconds, 1500);
    for (const q of mRes.body.questions) {
      assert.equal(q.correctAnswer, undefined);
      assert.equal(q.explanation, undefined);
      assert.equal(globalSeen.has(q.id), false, `Question ${q.id} repeated across mocks!`);
      globalSeen.add(q.id);
    }
    if (i === 1) mock1Questions = mRes.body.questions;
  }
  assert.equal(globalSeen.size, 500);

  // Unknown mock returns 404
  const badMockRes = await request(app)
    .get("/api/oir/mocks/mock-99")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badMockRes.status, 404);

  // Submit Mock 1 with 46/50 correct (92% => OIR 1)
  const lookup = oirService.getQuestionLookupMap();
  const submitRes = await request(app)
    .post("/api/oir/submit")
    .set("Authorization", `Bearer ${token}`)
    .send({
      answers: mock1Questions.map((q, idx) => ({
        questionId: q.id,
        selectedAnswer: idx < 46 ? lookup.get(q.id).correctAnswer : "",
      })),
      difficulty: "all",
      mockId: "mock-1",
      mockTitle: "OIR Mock 1",
      totalQuestions: 50,
      timeTaken: 1000,
      submissionId: "oir-mock-1-submit-001",
    });

  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.body.mockId, "mock-1");
  assert.equal(submitRes.body.accuracy, 92);
  assert.equal(submitRes.body.oirRating, "OIR 1");
  assert.equal(submitRes.body.avgSecondsPerQuestion, 20);

  // Catalog now reflects Mock 1 completed with OIR 1
  const updatedCatalog = await request(app)
    .get("/api/oir/mocks")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(updatedCatalog.status, 200);
  assert.equal(updatedCatalog.body.summary.completedMocksCount, 1);
  assert.equal(updatedCatalog.body.mocks[0].completed, true);
  assert.equal(updatedCatalog.body.mocks[0].bestOirRating, "OIR 1");
});

