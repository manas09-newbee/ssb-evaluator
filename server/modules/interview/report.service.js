const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const { interviewReportSchema } = require("../../services/aiSchemas");

const generateInterviewReport = async (history, sessionId = null) => {
  if (!Array.isArray(history) || history.length === 0) {
    const err = new Error("Cannot generate an evaluation report for an interview with no answers.");
    err.code = "EMPTY_TRANSCRIPT";
    err.statusCode = 400;
    throw err;
  }

  const prompt = `
You are an expert SSB Assessor (Interviewing Officer).

Analyze the candidate's interview transcript and evaluate their Officer Like Qualities (OLQs) honestly and strictly based on their actual responses.

Evaluate:
- overallScore: overall interview rating out of 100 (integer 0-100)
- Individual OLQ scores out of 10 (0-10):
  1. communication
  2. reasoning
  3. leadership
  4. socialAdaptability
  5. effectiveIntelligence
  6. initiative
  7. responsibility
  8. courage
  9. selfConfidence
- strengths: list of specific demonstrated strengths
- weaknesses: list of specific weaknesses or gaps observed
- contradictions: list of any contradictions or inconsistencies found (empty array if none)
- recommendationSummary: concise, honest assessor summary and actionable advice

Interview History:
${JSON.stringify(history)}

Return ONLY a valid JSON object. No conversational filler, no code blocks, no markdown.

Expected JSON Structure:
{
  "overallScore": 0,
  "communication": 0,
  "reasoning": 0,
  "leadership": 0,
  "socialAdaptability": 0,
  "effectiveIntelligence": 0,
  "initiative": 0,
  "responsibility": 0,
  "courage": 0,
  "selfConfidence": 0,
  "strengths": ["string"],
  "weaknesses": ["string"],
  "contradictions": ["string"],
  "recommendationSummary": "string"
}
`;

  const { data, provider } = await callWithFallback({
    label: "Interview-Report",
    geminiCall: (signal) =>
      generateWithGemini(prompt, {
        signal,
        responseMimeType: "application/json",
        thinkingLevel: "minimal",
        maxOutputTokens: 2048,
        temperature: 0.15,
      }),
    prompt,
    timeoutMs: 22000,
    groqTimeoutMs: 18000,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: 2048,
      temperature: 0.15,
    },
    schema: interviewReportSchema,
    returnMetadata: true,
    dedupeKey: sessionId ? `report:${sessionId}` : null,
  });

  return {
    ...data,
    provider,
  };
};

module.exports = {
  generateInterviewReport,
};