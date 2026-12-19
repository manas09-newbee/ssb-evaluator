const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const STRONG_TEST_JWT_SECRET =
  "a1c4e7b0d2f938564c2b9e7a1f3d5c8b0a2e4d6f8b1c3e5a7d9f0b2c4e6a8d1f";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = STRONG_TEST_JWT_SECRET;
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "integration-stub-gemini-key";
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "integration-stub-groq-key";

const geminiClient = require("../../services/geminiClient");
const groqService = require("../../services/groqService");

function stubAiResponse(contents) {
  const prompt = Array.isArray(contents) ? String(contents[0] || "") : String(contents || "");

  // Preserved live interview question bank
  if (prompt.includes('"familyRapidFire"')) {
    return JSON.stringify({
      introduction: ["Tell me about yourself.", "Describe your daily routine."],
      family: ["Tell me about your family."],
      familyRapidFire: ["Parents occupation and siblings?"],
      education: ["Favorite subject?"],
      educationRapidFire: ["10th and 12th marks?"],
      responsibilities: ["Positions held?"],
      achievements: ["Top achievement?"],
      failures: ["Recent setback?"],
      leadership: ["Leadership example?"],
      hobbies: ["Regular hobbies?"],
      defenceMotivation: ["Why armed forces?"],
      currentAffairs: ["Recent news item?"],
      situational: ["Team conflict?"],
      closing: ["Anything else?"],
    });
  }

  if (prompt.includes("deepDiveQuestion")) {
    return JSON.stringify({
      contradictionDetected: false,
      findings: "Consistent.",
      deepDiveQuestion: "Can you elaborate on your leadership experience?",
    });
  }

  // Answer Studio review
  if (prompt.includes("Action: EVALUATE") || prompt.includes("Action: IMPROVE")) {
    return JSON.stringify({
      suggestedAnswer: "Refined realistic SSB response based strictly on your written answer.",
      explanationOfChanges: "Tightened sentence flow while preserving original facts.",
      changesSummary: ["Improved clarity"],
      strengths: ["Honest tone"],
      improvements: ["Add concrete incident"],
      missingInformation: ["Specific outcome"],
      consistencyNotes: "Matches supplied PIQ.",
      criteria: {
        relevance: "On-topic.",
        clarity: "Clear.",
        authenticity: "Natural.",
        completeness: "Good baseline.",
        specificity: "Add one date/example.",
        communication: "Spoken-friendly.",
        followUpRisk: "IO may ask for specifics.",
      },
      followUpQuestions: [
        "What exact challenge did you face?",
        "How did you evaluate the outcome?",
      ],
    });
  }

  // Answer Studio batch 1 / batch 2
  if (prompt.includes('"personal_awareness"')) {
    const makeItems = (category, n) =>
      Array.from({ length: n }, (_, i) => ({
        category,
        question: `${category} real-mongo Q${i + 1}?`,
        whyGenerated: "Generated from PIQ.",
        answerSource: "piq_based",
        modelAnswer: `Illustrative ${category} answer ${i + 1}.`,
        modelAnswerRationale: "Structured and honest.",
        piqDetailsUsed: ["Jaipur, Rajasthan"],
        missingDetails: ["One real incident"],
        personalizationTips: ["Keep natural."],
        reflectionQuestions: ["What real example fits best?"],
        suggestedFollowUps: ["Tell me more about that?"],
      }));
    return JSON.stringify({
      questions: [
        ...makeItems("personal_awareness", 3),
        ...makeItems("family_relationships", 3),
        ...makeItems("education_academics", 3),
        ...makeItems("hobbies_interests", 3),
      ],
    });
  }

  if (prompt.includes('"achievements_responsibilities"')) {
    const makeItems = (category, n) =>
      Array.from({ length: n }, (_, i) => ({
        category,
        question: `${category} real-mongo Q${i + 1}?`,
        whyGenerated: "Generated from PIQ.",
        answerSource: category === "friends_social" ? "illustrative" : "partially_personalized",
        modelAnswer: `Illustrative ${category} answer ${i + 1}.`,
        modelAnswerRationale: "Structured framework.",
        piqDetailsUsed: category === "friends_social" ? [] : ["CDS"],
        missingDetails: ["Specific supporting story"],
        personalizationTips: ["Avoid clichés."],
        reflectionQuestions: ["What happened next?"],
        suggestedFollowUps: ["How did you decide?"],
      }));
    return JSON.stringify({
      questions: [
        ...makeItems("achievements_responsibilities", 3),
        ...makeItems("friends_social", 2),
        ...makeItems("defence_motivation", 3),
      ],
    });
  }

  // Live interview OLQ report fallback
  return JSON.stringify({
    overallScore: 80,
    communication: 8,
    reasoning: 8,
    leadership: 8,
    socialAdaptability: 8,
    effectiveIntelligence: 8,
    initiative: 8,
    responsibility: 8,
    courage: 8,
    selfConfidence: 8,
    strengths: ["Clear"],
    weaknesses: ["Add depth"],
    contradictions: [],
    recommendationSummary: "Good potential.",
  });
}

geminiClient.generateWithGemini = async (contents) => stubAiResponse(contents);
groqService.generateWithGroq = async (prompt) => stubAiResponse(prompt);

const app = require("../../app");
const InterviewPreparation = require("../../models/InterviewPreparation");

const SAMPLE_PIQ = {
  name: "Rohan Shekhawat",
  maxResidence: "Jaipur, Rajasthan",
  fatherOccupation: "Subedar (Retd)",
  motherOccupation: "Homemaker",
  education_10th: "KV Jaipur, 2019, 90%",
  education_12th: "KV Jaipur, 2021, 88%",
  education_graduation: "MNIT Jaipur, B.Tech Civil, 2025, 8.1 CGPA",
  hobbies: "Cycling and sketching",
  sports: "Football",
  positionsOfResponsibility: "Sports Captain",
  entry: "CDS",
};

test("PIQ Answer Studio real MongoDB integration + live interview regression", async (t) => {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();

  t.after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  await mongoose.connect(uri);
  await InterviewPreparation.syncIndexes();

  // Verify real unique sparse index on { user, generationKey } exists
  const indexes = await InterviewPreparation.collection.indexes();
  const genKeyIdx = indexes.find(
    (idx) => idx.key?.user === 1 && idx.key?.generationKey === 1
  );
  assert.ok(genKeyIdx, "Expected { user, generationKey } index on InterviewPreparation");
  assert.equal(genKeyIdx.unique, true);
  assert.equal(genKeyIdx.sparse, true);

  // Register two users
  const userA = await request(app).post("/api/auth/register").send({
    name: "Rohan A",
    email: "rohan.studio.a@example.com",
    password: "StrongPassword123!",
  });
  assert.equal(userA.status, 201);
  const tokenA = userA.body.token;

  const userB = await request(app).post("/api/auth/register").send({
    name: "Other B",
    email: "other.studio.b@example.com",
    password: "StrongPassword123!",
  });
  assert.equal(userB.status, 201);
  const tokenB = userB.body.token;

  // 1. Generate 20 questions and persist in real MongoDB
  const genRes = await request(app)
    .post("/api/answer-studio/generate")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ piq: SAMPLE_PIQ, generationKey: "mongo-int-key-1" });
  assert.equal(genRes.status, 201);
  const prepId = genRes.body.preparation._id;
  assert.equal(genRes.body.preparation.questions.length, 20);

  // 2. Save draft + final + AI review
  const finalSave = await request(app)
    .patch(`/api/answer-studio/${prepId}/answers/q01`)
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ text: "Committed Jaipur intro answer.", mode: "final" });
  assert.equal(finalSave.status, 200);
  assert.equal(finalSave.body.completedCount, 1);

  const draftSave = await request(app)
    .patch(`/api/answer-studio/${prepId}/answers/q01`)
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ text: "Edited draft answer.", mode: "draft" });
  assert.equal(draftSave.status, 200);
  assert.equal(draftSave.body.candidateAnswer.finalText, "Committed Jaipur intro answer.");

  const reviewRes = await request(app)
    .post(`/api/answer-studio/${prepId}/review/q01`)
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ action: "evaluate", answerText: "Edited draft answer." });
  assert.equal(reviewRes.status, 200);
  assert.equal(reviewRes.body.cached, false);

  // 3. Reconnect to MongoDB to verify real persistence across backend restart
  await mongoose.disconnect();
  await mongoose.connect(uri);

  const reloaded = await request(app)
    .get(`/api/answer-studio/${prepId}`)
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(reloaded.status, 200);
  assert.equal(
    reloaded.body.preparation.questions[0].candidateAnswer.finalText,
    "Committed Jaipur intro answer."
  );
  assert.equal(
    reloaded.body.preparation.questions[0].candidateAnswer.draftText,
    "Edited draft answer."
  );
  assert.ok(reloaded.body.preparation.questions[0].latestReview);

  // Cached hit persists across reconnect too
  const cachedAfterReconnect = await request(app)
    .post(`/api/answer-studio/${prepId}/review/q01`)
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ action: "evaluate", answerText: "Edited draft answer." });
  assert.equal(cachedAfterReconnect.status, 200);
  assert.equal(cachedAfterReconnect.body.cached, true);

  // 4. Cross-user ownership enforcement on real DB
  const denied = await request(app)
    .get(`/api/answer-studio/${prepId}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(denied.status, 403);

  // 5. Regenerate creates v2 and archives v1
  const regen = await request(app)
    .post(`/api/answer-studio/${prepId}/regenerate`)
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ piq: { ...SAMPLE_PIQ, hobbies: "Photography" } });
  assert.equal(regen.status, 201);
  assert.equal(regen.body.preparation.version, 2);

  const v1Doc = await InterviewPreparation.findById(prepId);
  assert.equal(v1Doc.status, "archived");
  assert.equal(v1Doc.isLatest, false);

  // 6. Regression check: preserved live 1-v-1 interview still works cleanly alongside Answer Studio
  const liveStart = await request(app)
    .post("/api/interview/start")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ piq: SAMPLE_PIQ });
  assert.equal(liveStart.status, 201);
  assert.ok(liveStart.body.sessionId);

  const liveAnswer = await request(app)
    .post("/api/interview/answer")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      sessionId: liveStart.body.sessionId,
      answer: "I am Rohan from Jaipur and led my college football team.",
    });
  assert.equal(liveAnswer.status, 200);

  const liveResume = await request(app)
    .get("/api/interview/active")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(liveResume.status, 200);
  assert.equal(liveResume.body.hasActiveSession, true);

  const liveEnd = await request(app)
    .post("/api/interview/end")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({ sessionId: liveStart.body.sessionId });
  assert.equal(liveEnd.status, 200);
  assert.ok(liveEnd.body.report);
});
