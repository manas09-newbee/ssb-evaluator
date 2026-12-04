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
      if (difficulty === "hard" && limit === 100) {
        assert.ok(res.body.length >= 96 && res.body.length <= 100);
      } else {
        assert.equal(res.body.length, limit);
      }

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
