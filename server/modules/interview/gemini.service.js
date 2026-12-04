const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");

const generateCrossQuestion = async (history) => {
  const prompt = `
You are an SSB Interviewing Officer.

Based on the interview history, ask ONE realistic follow-up question.

History:
${JSON.stringify(history)}

Return only the next question as plain text.
`;

  const result = await callWithFallback({
    geminiCall: () => generateWithGemini(prompt),
    prompt,
    timeoutMs: 20000,
  });

  return result;
};

module.exports = {
  generateCrossQuestion,
};