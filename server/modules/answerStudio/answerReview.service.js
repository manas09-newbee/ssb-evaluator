const crypto = require("crypto");
const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const { answerStudioReviewSchema } = require("../../services/aiSchemas");
const { sanitizePiqSummaryForPrompt } = require("./answerGeneration.service");

const VALID_REVIEW_ACTIONS = new Set(["correct", "improve", "strengthen", "evaluate"]);

const ACTION_INSTRUCTIONS = {
  correct: `
Action: CORRECT
- Fix spelling, grammar, punctuation, and sentence construction errors ONLY.
- Preserve the candidate's exact meaning, facts, and natural voice.
- Do NOT add new achievements, new examples, or change their personal story.
- Provide a clean corrected version in "suggestedAnswer" and briefly list the fixes in "changesSummary" and "explanationOfChanges".
`,
  improve: `
Action: IMPROVE
- Improve clarity, conciseness, natural spoken flow, and sentence rhythm.
- Remove unnecessary repetition and filler phrases.
- Keep vocabulary simple, natural, and authentic for an Indian SSB personal interview (avoid overly complex or robotic phrasing).
- Do NOT invent new facts or experiences.
- Explain key flow improvements clearly.
`,
  strengthen: `
Action: STRENGTHEN
- Identify vague, generic, or unsupported claims in the candidate's answer.
- Suggest concrete places where the candidate should insert a real example from their own life (using bracketed prompts like [Add your specific example here] if the detail is missing — NEVER fabricate achievements or exaggerate).
- Strengthen structure (clear opening, specific supporting action, honest takeaway).
- Explain clearly how to communicate actual experience more convincingly.
`,
  evaluate: `
Action: EVALUATE
- Evaluate the candidate's answer descriptively (DO NOT output arbitrary numeric OLQ scores or claim scientific SSB validation).
- Assess: relevance, clarity, authenticity (consistency with supplied PIQ), completeness, specificity, communication, and followUpRisk (areas an IO may probe further).
- Highlight what the candidate did well ("strengths"), what needs improvement ("improvements"), missing details ("missingInformation"), consistency notes ("consistencyNotes"), and provide an improved illustrative version ("suggestedAnswer").
- Generate EXACTLY 2–3 sharp, realistic follow-up questions anchored strictly to what the candidate actually wrote ("followUpQuestions").
`,
};

function computeAnswerHash(text, action = "") {
  const normalizedText = String(text || "").trim().replace(/\s+/g, " ");
  return crypto
    .createHash("sha256")
    .update(`${action}::${normalizedText}`)
    .digest("hex")
    .slice(0, 24);
}

function buildReviewPrompt({ action, questionItem, candidateAnswerText, flatPiq }) {
  const piqSummary = sanitizePiqSummaryForPrompt(flatPiq);

  return `
You are an experienced SSB Interviewing Officer and writing coach inside **OLQInsight PIQ Answer Studio**.
Your job is to help the candidate communicate their genuine experiences more clearly — NEVER manufacture achievements, exaggerate personal qualities, or claim to provide an official SSB rating.

${ACTION_INSTRUCTIONS[action]}

Question Category: ${questionItem.categoryLabel}
Interview Question: ${questionItem.question}

Candidate's PIQ Context (for consistency check only — do NOT fabricate missing details):
${JSON.stringify(piqSummary)}

Candidate's Own Draft Answer:
${candidateAnswerText.trim()}

Rules:
1. Keep every suggestion grounded strictly in what the candidate wrote and their supplied PIQ.
2. Never claim that a numeric OLQ score is scientifically validated. Keep feedback purely descriptive.
3. Generate 2–3 specific follow-up questions based directly on details in the candidate's draft answer.
4. Keep "suggestedAnswer" natural, first-person, and ready for the candidate to review before deciding whether to accept or edit manually.

Return ONLY valid JSON (no markdown fences, no commentary) matching this exact structure:
{
  "suggestedAnswer": "string",
  "explanationOfChanges": "clear explanation of what was changed and why",
  "changesSummary": ["concise bullet of each key edit"],
  "strengths": ["what the candidate did well"],
  "improvements": ["specific improvements needed"],
  "missingInformation": ["missing facts or real examples the candidate should add"],
  "consistencyNotes": "note on authenticity and consistency with the PIQ (or flag any potential contradiction neutrally)",
  "criteria": {
    "relevance": "descriptive assessment",
    "clarity": "descriptive assessment",
    "authenticity": "descriptive assessment",
    "completeness": "descriptive assessment",
    "specificity": "descriptive assessment",
    "communication": "descriptive assessment",
    "followUpRisk": "areas the Interviewing Officer is likely to probe deeper"
  },
  "followUpQuestions": ["2-3 specific follow-up questions based on the candidate's answer"]
}
`;
}

async function reviewCandidateAnswerWithAI({
  action,
  questionItem,
  candidateAnswerText,
  flatPiq,
  userId,
  preparationId,
  answerHash,
}) {
  const prompt = buildReviewPrompt({
    action,
    questionItem,
    candidateAnswerText,
    flatPiq,
  });

  const { data, provider } = await callWithFallback({
    label: "AnswerStudio-Review",
    primaryProvider: process.env.AI_FAST_TEXT_PROVIDER === "groq" ? "groq" : "gemini",
    geminiCall: (signal) =>
      generateWithGemini(prompt, {
        signal,
        responseMimeType: "application/json",
        thinkingLevel: "minimal",
        maxOutputTokens: 2048,
        temperature: 0.2,
      }),
    prompt,
    timeoutMs: 18000,
    groqTimeoutMs: 15000,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: 2048,
      temperature: 0.15,
    },
    schema: answerStudioReviewSchema,
    returnMetadata: true,
    dedupeKey: `as-rev:${userId}:${preparationId}:${questionItem.questionId}:${answerHash}`,
  });

  return {
    action,
    answerHash,
    originalAnswer: candidateAnswerText.trim(),
    suggestedAnswer: data.suggestedAnswer,
    explanationOfChanges: data.explanationOfChanges,
    changesSummary: data.changesSummary || [],
    strengths: data.strengths || [],
    improvements: data.improvements || [],
    missingInformation: data.missingInformation || [],
    consistencyNotes: data.consistencyNotes || "",
    criteria: {
      relevance: data.criteria?.relevance || "",
      clarity: data.criteria?.clarity || "",
      authenticity: data.criteria?.authenticity || "",
      completeness: data.criteria?.completeness || "",
      specificity: data.criteria?.specificity || "",
      communication: data.criteria?.communication || "",
      followUpRisk: data.criteria?.followUpRisk || "",
    },
    followUpQuestions: (data.followUpQuestions || []).slice(0, 3),
    assessmentNote:
      "AI feedback is preparation guidance only and not an official or scientifically validated SSB assessment.",
    provider: provider || null,
    createdAt: new Date(),
  };
}

module.exports = {
  VALID_REVIEW_ACTIONS,
  computeAnswerHash,
  reviewCandidateAnswerWithAI,
};
