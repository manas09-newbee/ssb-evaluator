const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const {
  app,
  store,
  resetState,
  makeSampleQuestionBank,
  setGeminiMock,
  setGroqMock,
} = require("./helpers/testHarness");
const sessionStore = require("../modules/interview/sessionStore");

test.beforeEach(() => {
  resetState();
  sessionStore.clear();
});

test("Interview: PIQ start, spoken/typed answer, contradiction deep-dive, DB resume after restart, and final OLQ report", async () => {
  const userRes = await request(app).post("/api/auth/register").send({
    name: "Arjun Verma",
    email: "arjun@example.com",
    password: "Password123!",
  });
  const token = userRes.body.token;

  const user2Res = await request(app).post("/api/auth/register").send({
    name: "Other User",
    email: "other.interview@example.com",
    password: "Password123!",
  });
  const otherToken = user2Res.body.token;

  // Mock Gemini question bank generation
  setGeminiMock(async () => JSON.stringify(makeSampleQuestionBank("Arjun")));

  const startRes = await request(app)
    .post("/api/interview/start")
    .set("Authorization", `Bearer ${token}`)
    .send({
      piq: {
        name: "Arjun Verma",
        entry: "CDS",
        hobbies: "Long distance running",
        positionsOfResponsibility: "College Sports Captain",
      },
    });

  assert.equal(startRes.status, 201);
  assert.ok(startRes.body.sessionId);
  assert.ok(startRes.body.question);
  const sessionId = startRes.body.sessionId;

  // Submit 1st answer
  const ans1Res = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${token}`)
    .send({
      sessionId,
      answer: "I am a final year engineering student and college athletics captain.",
    });
  assert.equal(ans1Res.status, 200);
  assert.equal(ans1Res.body.historyCount, 1);
  assert.ok(ans1Res.body.nextQuestion);

  // Mock contradiction deep-dive on 2nd answer
  setGeminiMock(async () =>
    JSON.stringify({
      contradictionDetected: true,
      findings: "Candidate mentioned quitting sports in 2nd year despite listing captaincy.",
      deepDiveQuestion: "Earlier your PIQ listed Sports Captain; can you clarify when you stopped competing?",
    })
  );

  const ans2Res = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${token}`)
    .send({
      sessionId,
      answer: "Actually I stopped playing sports completely after first year.",
    });
  assert.equal(ans2Res.status, 200);
  assert.equal(ans2Res.body.historyCount, 2);
  assert.equal(ans2Res.body.stage, "dynamic_deep_dive");
  assert.match(ans2Res.body.nextQuestion, /Sports Captain/i);

  // Simulate server restart: clear in-memory sessionStore completely
  sessionStore.clear();

  // Candidate checks active session & resumes from MongoDB
  const activeRes = await request(app)
    .get("/api/interview/active")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(activeRes.status, 200);
  assert.equal(activeRes.body.hasActiveSession, true);
  assert.equal(activeRes.body.session.sessionId, sessionId);
  assert.equal(activeRes.body.session.historyCount, 2);

  const resumeRes = await request(app)
    .get(`/api/interview/session/${sessionId}`)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(resumeRes.status, 200);
  assert.equal(resumeRes.body.status, "ongoing");
  assert.equal(resumeRes.body.transcript.length, 2);
  assert.equal(resumeRes.body.contradictionNotes.length, 1);

  // Cross-user isolation check (403 Forbidden)
  const forbiddenRes = await request(app)
    .get(`/api/interview/session/${sessionId}`)
    .set("Authorization", `Bearer ${otherToken}`);
  assert.equal(forbiddenRes.status, 403);

  // Submit 3rd answer after server restart
  const ans3Res = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${token}`)
    .send({
      sessionId,
      answer: "I stepped back from track events to organize inter-college tournaments.",
    });
  assert.equal(ans3Res.status, 200);
  assert.equal(ans3Res.body.historyCount, 3);

  // End interview & compile OLQ evaluation report
  setGeminiMock(async () =>
    JSON.stringify({
      overallScore: 78,
      communication: 8,
      reasoning: 8,
      leadership: 7.5,
      socialAdaptability: 8,
      effectiveIntelligence: 8,
      initiative: 7.5,
      responsibility: 8,
      courage: 7.5,
      selfConfidence: 8,
      strengths: ["Clear articulation", "Honest clarification on sports transition"],
      weaknesses: ["Could provide deeper tactical examples"],
      contradictions: ["Clarified sports captaincy transition cleanly"],
      recommendationSummary: "Good officer-like potential with strong communication.",
    })
  );

  const endRes = await request(app)
    .post("/api/interview/end")
    .set("Authorization", `Bearer ${token}`)
    .send({ sessionId });
  assert.equal(endRes.status, 200);
  assert.equal(endRes.body.evaluationUnavailable, false);
  assert.equal(endRes.body.report.overallScore, 78);
  assert.equal(endRes.body.report.reasoning, 8);
  assert.equal(endRes.body.report.courage, 7.5);
  assert.equal(store.interviews[0].status, "completed");
  assert.equal(store.interviews[0].expiresAt, undefined);
});

test("Interview: AI evaluation failure on end saves transcript honestly with evaluationUnavailable=true and no fake scores", async () => {
  const userRes = await request(app).post("/api/auth/register").send({
    name: "Fallback Test",
    email: "fallback.int@example.com",
    password: "Password123!",
  });
  const token = userRes.body.token;

  setGeminiMock(async () => JSON.stringify(makeSampleQuestionBank("F")));
  const startRes = await request(app)
    .post("/api/interview/start")
    .set("Authorization", `Bearer ${token}`)
    .send({ piq: { name: "Fallback Test" } });

  const sessionId = startRes.body.sessionId;
  await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${token}`)
    .send({ sessionId, answer: "My motivation comes from service and teamwork." });

  // Both Gemini & Groq fail during report compilation
  setGeminiMock(async () => {
    throw new Error("Gemini outage");
  });
  setGroqMock(async () => {
    throw new Error("Groq outage");
  });

  const endRes = await request(app)
    .post("/api/interview/end")
    .set("Authorization", `Bearer ${token}`)
    .send({ sessionId });

  assert.equal(endRes.status, 200);
  assert.equal(endRes.body.evaluationUnavailable, true);
  assert.equal(endRes.body.report, null);
  assert.equal(store.interviews[0].transcript.length, 1);
  assert.equal(store.interviews[0].evaluation.overallScore, null);
});
