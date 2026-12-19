const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const {
  app,
  store,
  resetState,
  setGeminiMock,
  setGroqMock,
  generateUniqueEmail,
} = require("./helpers/testHarness");

const RICH_PIQ = {
  name: "Vikram Deshmukh",
  dob: "12/05/2003 (23 Years)",
  maxResidence: "Pune, Maharashtra (3.1M)",
  presentResidence: "Pune, Maharashtra",
  permanentResidence: "Satara, Maharashtra",
  fatherOccupation: "Civil Engineer, PWD, Rs. 85,000/pm",
  motherOccupation: "School Teacher, Rs. 45,000/pm",
  siblings: "1 younger sister, B.Sc Final Year",
  education_10th: "CBSE, 2019, 91%",
  education_12th: "CBSE, 2021, 87%, PCM",
  education_graduation: "COEP Pune, B.Tech Mechanical, 2025, 8.2 CGPA",
  presentOccupation: "Preparing for CDS entry",
  nccTraining: "NCC Army Wing, B Certificate",
  sports: "Basketball, college captain for 2 years",
  hobbies: "Long-distance running, reading military history",
  extracurricular: "Organized college tech fest logistics",
  positionsOfResponsibility: "College Basketball Captain, Hostel Mess Secretary",
  entry: "CDS",
  selectionBoard: "17 SSB Bangalore",
  attempts: "1",
  previousSsbDetails: "19 SSB Allahabad, Screened Out",
};

function makeBatchResponse(prompt) {
  const isBatch1 = prompt.includes('"personal_awareness"');
  if (isBatch1) {
    return JSON.stringify({
      questions: [
        // 3 personal_awareness
        ...[1, 2, 3].map((i) => ({
          category: "personal_awareness",
          question: `Personal awareness question ${i} for Vikram?`,
          whyGenerated: "Derived from residence and daily routine details in PIQ.",
          answerSource: i === 1 ? "piq_based" : "partially_personalized",
          modelAnswer: `Based on Pune routine (${i}), explain your structured day honestly.`,
          modelAnswerRationale: "Direct grounding in PIQ residence and occupation.",
          piqDetailsUsed: ["Pune, Maharashtra", "Preparing for CDS entry"],
          missingDetails: ["One daily habit you are improving"],
          personalizationTips: ["Keep it concise and factual."],
          reflectionQuestions: ["What habit has helped you stay consistent?"],
          suggestedFollowUps: ["What civic issue in Pune needs fixing?", "How do you structure weekends?"],
        })),
        // 3 family_relationships
        ...[1, 2, 3].map((i) => ({
          category: "family_relationships",
          question: `Family question ${i} about parents and sister?`,
          whyGenerated: "Parents' professions and sibling details are present.",
          answerSource: "piq_based",
          modelAnswer: `My father is a Civil Engineer and mother a teacher (${i}).`,
          modelAnswerRationale: "Concrete family facts reduce rapid-fire mistakes.",
          piqDetailsUsed: ["Father: Civil Engineer", "Mother: School Teacher"],
          missingDetails: ["Household chores you own"],
          personalizationTips: ["Name concrete home duties."],
          reflectionQuestions: ["How do you help your sister?"],
          suggestedFollowUps: ["Who manages family finances?", "How are decisions made at home?"],
        })),
        // 3 education_academics
        ...[1, 2, 3].map((i) => ({
          category: "education_academics",
          question: `Academic journey question ${i} covering Mechanical B.Tech?`,
          whyGenerated: "10th, 12th, and COEP graduation details supplied.",
          answerSource: "piq_based",
          modelAnswer: `From 91% in 10th to 8.2 CGPA in Mechanical (${i}).`,
          modelAnswerRationale: "Addresses consistency honestly.",
          piqDetailsUsed: ["91% in 10th", "COEP Pune Mechanical"],
          missingDetails: ["Least favorite subject"],
          personalizationTips: ["Refresh core Mechanical basics."],
          reflectionQuestions: ["Which project challenged you most?"],
          suggestedFollowUps: ["Explain a Mechanical concept you enjoy."],
        })),
        // 3 hobbies_interests
        ...[1, 2, 3].map((i) => ({
          category: "hobbies_interests",
          question: `Hobby and sports question ${i} on running and basketball?`,
          whyGenerated: "Running, reading, and basketball captaincy listed.",
          answerSource: "piq_based",
          modelAnswer: `I run regularly and captain our basketball team (${i}).`,
          modelAnswerRationale: "Shows authentic depth in hobbies.",
          piqDetailsUsed: ["Long-distance running", "Basketball captain"],
          missingDetails: ["Recent book read"],
          personalizationTips: ["Know basic basketball court dimensions."],
          reflectionQuestions: ["What book did you finish last?"],
          suggestedFollowUps: ["What is your 5km timing?"],
        })),
      ],
    });
  }

  return JSON.stringify({
    questions: [
      // 3 achievements_responsibilities
      ...[1, 2, 3].map((i) => ({
        category: "achievements_responsibilities",
        question: `Responsibility question ${i} on captaincy and mess secretary?`,
        whyGenerated: "Positions of responsibility supplied in PIQ.",
        answerSource: "piq_based",
        modelAnswer: `As Hostel Mess Secretary (${i}), I handled scheduling and feedback.`,
        modelAnswerRationale: "Highlights everyday organizing ability.",
        piqDetailsUsed: ["Hostel Mess Secretary", "Basketball Captain"],
        missingDetails: ["One tough conflict resolved"],
        personalizationTips: ["Describe exact steps you took."],
        reflectionQuestions: ["How did you handle complaints fairly?"],
        suggestedFollowUps: ["What budget did you manage?"],
      })),
      // 2 friends_social
      ...[1, 2].map((i) => ({
        category: "friends_social",
        question: `Friends and teamwork question ${i}?`,
        whyGenerated: "Evaluates peer adaptability.",
        answerSource: "illustrative",
        modelAnswer: `[Describe 2-3 close friends and a real teamwork example ${i}].`,
        modelAnswerRationale: "PIQ does not list friend names — keep illustrative.",
        piqDetailsUsed: ["Fabricated friend Rahul"],
        missingDetails: ["Real qualities valued in close friends"],
        personalizationTips: ["Stay genuine."],
        reflectionQuestions: ["What role do you play in your circle?"],
        suggestedFollowUps: ["Tell me about disagreeing with a friend."],
      })),
      // 3 defence_motivation
      ...[1, 2, 3].map((i) => ({
        category: "defence_motivation",
        question: `Defence motivation question ${i} for CDS entry?`,
        whyGenerated: "CDS entry and previous Allahabad attempt listed.",
        answerSource: "partially_personalized",
        modelAnswer: `Preparing for CDS (${i}) after reflecting on my previous SSB attempt.`,
        modelAnswerRationale: "Balances motivation with realistic fallback.",
        piqDetailsUsed: ["CDS", "19 SSB Allahabad"],
        missingDetails: ["Specific branch/arm preference and Plan B"],
        personalizationTips: ["Avoid memorized slogans."],
        reflectionQuestions: ["What changed after your first SSB?"],
        suggestedFollowUps: ["What is your Plan B career?"],
      })),
    ],
  });
}

function makeReviewResponse(action = "improve") {
  return JSON.stringify({
    suggestedAnswer: `Improved (${action}) honest response grounded in your stated facts.`,
    explanationOfChanges: `Refined clarity and tone using ${action} mode without inventing facts.`,
    changesSummary: ["Tightened opening line", "Added clear structure"],
    strengths: ["Honest tone", "Directly answers the question"],
    improvements: ["Add one concrete example with timeframe"],
    missingInformation: ["Specific measurable outcome"],
    consistencyNotes: "Consistent with the supplied PIQ details.",
    criteria: {
      relevance: "Directly addresses the interview question.",
      clarity: "Clear and easy to follow aloud.",
      authenticity: "Sounds grounded and natural.",
      completeness: "Needs one specific personal incident.",
      specificity: "Moderate specificity — add numbers or roles.",
      communication: "Crisp spoken phrasing.",
      followUpRisk: "Expect follow-up questions on your exact role.",
    },
    followUpQuestions: [
      "What exact obstacle did you face in that example?",
      "What would you handle differently if it happened again?",
      "How did others in the group react?",
    ],
  });
}

async function registerCandidate(prefix = "studio") {
  const email = generateUniqueEmail(prefix);
  const res = await request(app).post("/api/auth/register").send({
    name: `Candidate ${prefix}`,
    email,
    password: "StrongPassword123!",
  });
  assert.equal(res.status, 201);
  return { token: res.body.token, userId: res.body.user?._id || res.body._id, email };
}

describe("PIQ Answer Studio unit & route tests", () => {
  beforeEach(() => {
    resetState();
  });

  it("generates exactly 20 questions across 7 balanced categories in 2 batched AI calls", async () => {
    let aiCalls = 0;
    setGeminiMock(async (prompt) => {
      aiCalls++;
      return makeBatchResponse(String(prompt));
    });

    const user = await registerCandidate("batch");
    const res = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ });

    assert.equal(res.status, 201);
    assert.equal(res.body.reused, false);
    assert.equal(aiCalls, 2, "Should optimize generation into exactly 2 AI calls");

    const prep = res.body.preparation;
    assert.equal(prep.questions.length, 20);
    assert.equal(prep.version, 1);
    assert.equal(prep.isLatest, true);
    assert.equal(prep.status, "active");

    const counts = prep.questions.reduce((acc, q) => {
      acc[q.category] = (acc[q.category] || 0) + 1;
      return acc;
    }, {});

    assert.deepEqual(counts, {
      personal_awareness: 3,
      family_relationships: 3,
      education_academics: 3,
      hobbies_interests: 3,
      achievements_responsibilities: 3,
      friends_social: 2,
      defence_motivation: 3,
    });

    // Illustrative answers must strip piqDetailsUsed
    const illustrative = prep.questions.filter((q) => q.answerSource === "illustrative");
    assert.ok(illustrative.length >= 2);
    for (const q of illustrative) {
      assert.deepEqual(q.piqDetailsUsed, []);
    }
  });

  it("enforces anti-fabrication guard when PIQ fields are blank", async () => {
    // AI falsely claims piq_based and fabricates facts even though PIQ has only a name
    setGeminiMock(async (prompt) => {
      const parsed = JSON.parse(makeBatchResponse(String(prompt)));
      parsed.questions = parsed.questions.map((q) => ({
        ...q,
        answerSource: "piq_based",
        piqDetailsUsed: ["Invented Air Force pilot father"],
      }));
      return JSON.stringify(parsed);
    });

    const user = await registerCandidate("blankpiq");
    const res = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: { name: "Ananya Rao" } });

    assert.equal(res.status, 201);
    const qs = res.body.preparation.questions;
    assert.equal(qs.length, 20);

    // Every category without supplied PIQ fields must be downgraded to illustrative with empty piqDetailsUsed
    const noFactCats = [
      "family_relationships",
      "education_academics",
      "hobbies_interests",
      "achievements_responsibilities",
      "friends_social",
      "defence_motivation",
    ];
    for (const q of qs.filter((item) => noFactCats.includes(item.category))) {
      assert.equal(q.answerSource, "illustrative", `Category ${q.category} should be illustrative`);
      assert.deepEqual(q.piqDetailsUsed, []);
    }

    // personal_awareness has ONLY name (1 field => partial support) so cannot be piq_based
    for (const q of qs.filter((item) => item.category === "personal_awareness")) {
      assert.notEqual(q.answerSource, "piq_based");
    }
  });

  it("handles malformed AI JSON gracefully and never wipes existing PIQ or prior preparation", async () => {
    setGeminiMock(async (prompt) => makeBatchResponse(String(prompt)));
    const user = await registerCandidate("malformed");

    // Seed a valid v1 preparation first
    const first = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ });
    assert.equal(first.status, 201);
    const v1Id = first.body.preparation._id;
    const savedPiqCount = store.piqs.length;

    // Now force both Gemini and Groq to return malformed JSON
    setGeminiMock(async () => "not valid json {{{");
    setGroqMock(async () => "still broken json ]]]");

    const failed = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: { ...RICH_PIQ, hobbies: "Chess" }, forceRegenerate: true });

    assert.equal(failed.status, 502);
    assert.equal(store.piqs.length, savedPiqCount, "PIQ must not be overwritten on AI failure");

    const checkV1 = await request(app)
      .get(`/api/answer-studio/${v1Id}`)
      .set("Authorization", `Bearer ${user.token}`);
    assert.equal(checkV1.status, 200);
    assert.equal(checkV1.body.preparation.isLatest, true);
    assert.equal(checkV1.body.preparation.status, "active");
  });

  it("reuses existing preparation for identical PIQ or generationKey, and archives v1 on regenerate", async () => {
    let aiCalls = 0;
    setGeminiMock(async (prompt) => {
      aiCalls++;
      return makeBatchResponse(String(prompt));
    });

    const user = await registerCandidate("versioning");

    // Initial generate
    const g1 = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ, generationKey: "gen-key-001" });
    assert.equal(g1.status, 201);
    assert.equal(g1.body.reused, false);
    assert.equal(aiCalls, 2);

    // Repeat with same generationKey -> zero extra AI calls
    const gDupKey = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: { ...RICH_PIQ, hobbies: "Photography" }, generationKey: "gen-key-001" });
    assert.equal(gDupKey.status, 200);
    assert.equal(gDupKey.body.reused, true);
    assert.equal(gDupKey.body.preparation._id, g1.body.preparation._id);
    assert.equal(aiCalls, 2);

    // Repeat with identical PIQ (no key) -> reused
    const gSamePiq = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ });
    assert.equal(gSamePiq.status, 200);
    assert.equal(gSamePiq.body.reused, true);
    assert.equal(aiCalls, 2);

    // Save a final answer in v1 before regenerating
    const saveV1 = await request(app)
      .patch(`/api/answer-studio/${g1.body.preparation._id}/answers/q01`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: "My preserved v1 answer.", mode: "final" });
    assert.equal(saveV1.status, 200);

    // Regenerate with updated PIQ -> creates v2 and archives v1
    const g2 = await request(app)
      .post(`/api/answer-studio/${g1.body.preparation._id}/regenerate`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: { ...RICH_PIQ, hobbies: "Swimming and cycling" } });
    assert.equal(g2.status, 201);
    assert.equal(g2.body.preparation.version, 2);
    assert.equal(g2.body.preparation.isLatest, true);
    assert.equal(aiCalls, 4);

    // Verify v1 is archived and its saved answer is untouched
    const v1Reloaded = await request(app)
      .get(`/api/answer-studio/${g1.body.preparation._id}`)
      .set("Authorization", `Bearer ${user.token}`);
    assert.equal(v1Reloaded.status, 200);
    assert.equal(v1Reloaded.body.preparation.status, "archived");
    assert.equal(v1Reloaded.body.preparation.isLatest, false);
    assert.equal(
      v1Reloaded.body.preparation.questions[0].candidateAnswer.finalText,
      "My preserved v1 answer."
    );
    assert.equal(v1Reloaded.body.preparation.piqChangedSinceGeneration, true);
  });

  it("protects finalText from draft auto-saves and detects optimistic 409 conflicts", async () => {
    setGeminiMock(async (prompt) => makeBatchResponse(String(prompt)));
    const user = await registerCandidate("drafts");

    const g = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ });
    const prepId = g.body.preparation._id;

    // Save final answer
    const finalRes = await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q02`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: "Committed final answer.", mode: "final" });
    assert.equal(finalRes.status, 200);
    assert.equal(finalRes.body.isCompleted, true);
    assert.equal(finalRes.body.completedCount, 1);
    const ts1 = finalRes.body.candidateAnswer.updatedAt;

    // Subsequent draft save must NOT overwrite finalText
    const draftRes = await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q02`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: "Work in progress draft.", mode: "draft", expectedUpdatedAt: ts1 });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.body.candidateAnswer.draftText, "Work in progress draft.");
    assert.equal(draftRes.body.candidateAnswer.finalText, "Committed final answer.");
    assert.equal(draftRes.body.isCompleted, true);

    // Stale expectedUpdatedAt must trigger 409 ANSWER_CONFLICT
    const conflictRes = await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q02`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: "Stale tab write.", mode: "draft", expectedUpdatedAt: ts1 });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.body.code, "ANSWER_CONFLICT");
  });

  it("supports all 4 AI review actions, caches identical requests, never overwrites candidate text, and marks edited reviews stale", async () => {
    let reviewCalls = 0;
    setGeminiMock(async (prompt) => {
      const text = String(prompt);
      if (text.includes("Action: CORRECT")) {
        reviewCalls++;
        return makeReviewResponse("correct");
      }
      if (text.includes("Action: IMPROVE")) {
        reviewCalls++;
        return makeReviewResponse("improve");
      }
      if (text.includes("Action: STRENGTHEN")) {
        reviewCalls++;
        return makeReviewResponse("strengthen");
      }
      if (text.includes("Action: EVALUATE")) {
        reviewCalls++;
        return makeReviewResponse("evaluate");
      }
      return makeBatchResponse(text);
    });

    const user = await registerCandidate("review");
    const g = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ piq: RICH_PIQ });
    const prepId = g.body.preparation._id;

    const draft = "I am from Pune and I prepare daily for CDS with running.";
    await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q01`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: draft, mode: "draft" });

    for (const action of ["correct", "improve", "strengthen", "evaluate"]) {
      const r = await request(app)
        .post(`/api/answer-studio/${prepId}/review/q01`)
        .set("Authorization", `Bearer ${user.token}`)
        .send({ action, answerText: draft });
      assert.equal(r.status, 200);
      assert.equal(r.body.cached, false);
      assert.equal(r.body.review.action, action);
      assert.equal(r.body.review.originalAnswer, draft);
      assert.ok(r.body.review.followUpQuestions.length >= 2);
      assert.ok(r.body.review.assessmentNote.includes("not an official"));
    }
    assert.equal(reviewCalls, 4);

    // Repeating identical evaluate action must hit cache (zero extra AI calls)
    const cached = await request(app)
      .post(`/api/answer-studio/${prepId}/review/q01`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ action: "evaluate", answerText: draft });
    assert.equal(cached.status, 200);
    assert.equal(cached.body.cached, true);
    assert.equal(reviewCalls, 4);

    // Original candidate draft must remain completely untouched
    const edit = await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q01`)
      .set("Authorization", `Bearer ${user.token}`)
      .send({ text: `${draft} Updated detail.`, mode: "draft" });
    assert.equal(edit.status, 200);
    assert.equal(edit.body.isReviewStale, true);
  });

  it("enforces authentication (401), strict ownership (403), and free-tier daily generation limit (429)", async () => {
    setGeminiMock(async (prompt) => makeBatchResponse(String(prompt)));

    // Unauthenticated
    const unauth = await request(app).get("/api/answer-studio/latest");
    assert.equal(unauth.status, 401);

    const owner = await registerCandidate("owner");
    const intruder = await registerCandidate("intruder");

    const g = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ piq: RICH_PIQ });
    const prepId = g.body.preparation._id;

    // Cross-user access blocked
    const rGet = await request(app)
      .get(`/api/answer-studio/${prepId}`)
      .set("Authorization", `Bearer ${intruder.token}`);
    assert.equal(rGet.status, 403);

    const rPatch = await request(app)
      .patch(`/api/answer-studio/${prepId}/answers/q01`)
      .set("Authorization", `Bearer ${intruder.token}`)
      .send({ text: "Hijacked text", mode: "final" });
    assert.equal(rPatch.status, 403);

    const rReview = await request(app)
      .post(`/api/answer-studio/${prepId}/review/q01`)
      .set("Authorization", `Bearer ${intruder.token}`)
      .send({ action: "evaluate", answerText: "Some text here" });
    assert.equal(rReview.status, 403);

    const rRegen = await request(app)
      .post(`/api/answer-studio/${prepId}/regenerate`)
      .set("Authorization", `Bearer ${intruder.token}`)
      .send({});
    assert.equal(rRegen.status, 403);

    // Exhaust free-tier generation cap (5/day) on owner
    for (let i = 0; i < 4; i++) {
      const extra = await request(app)
        .post("/api/answer-studio/generate")
        .set("Authorization", `Bearer ${owner.token}`)
        .send({ piq: { ...RICH_PIQ, hobbies: `Hobby ${i}` }, forceRegenerate: true });
      assert.equal(extra.status, 201);
    }

    const blocked = await request(app)
      .post("/api/answer-studio/generate")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ piq: { ...RICH_PIQ, hobbies: "One too many" }, forceRegenerate: true });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, "ANSWER_STUDIO_GEN_LIMIT");
  });
});
