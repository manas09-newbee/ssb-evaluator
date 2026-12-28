const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const { questionBankSchema } = require("../../services/aiSchemas");

const dbPath = path.join(__dirname, "../../../collectedQuestions.json");

const defaultQuestionBank = {
  introduction: [
    "Welcome, please introduce yourself, starting from your birthplace and leading up to your current status.",
    "Tell me about the city you come from and two things you would like to change about it if given the authority.",
    "Walk me through your daily routine from the moment you wake up until you go to bed."
  ],
  family: [
    "Describe your relationship with your parents and who among them is your go-to person in crisis.",
    "How do you contribute to your family or assist in managing household responsibilities?"
  ],
  familyRapidFire: [
    "Tell me your father's occupation, mother's occupation, number of siblings, family income and responsibilities at home."
  ],
  education: [
    "Why did you choose your specific stream of study, and how does it align with your future goals?",
    "Compare your academic performance in 10th standard with 12th standard and explain any fluctuations."
  ],
  educationRapidFire: [
    "Tell me the name of your school, your favorite and least favorite subjects, your percentage in 10th and 12th, and your closest friends."
  ],
  responsibilities: [
    "As a student, what are the most significant responsibilities you have undertaken either in school or at home?"
  ],
  achievements: [
    "What do you consider your greatest achievement in your school or college life so far?"
  ],
  failures: [
    "Tell me about a time you worked hard but failed to achieve your goal and how you dealt with the disappointment."
  ],
  leadership: [
    "Describe a situation where you had to lead a team or group project and handle differences in opinion."
  ],
  hobbies: [
    "What do you enjoy most about your hobbies and how have they helped shape your thought process?"
  ],
  defenceMotivation: [
    "Why exactly did you choose the Armed Forces as a career path over conventional options?",
    "Which arm of the Defence forces are you most interested in joining and why?"
  ],
  currentAffairs: [
    "Mention three major national or geopolitical news stories from the last month that you found most impactful."
  ],
  situational: [
    "Suppose you are traveling to the SSB and your train gets delayed by 10 hours, making you miss the reporting time; what is your course of action?"
  ],
  closing: [
    "Is there anything mentioned in your PIQ that you feel we haven't discussed but is important to highlight?"
  ]
};

const saveUniqueQuestions = (questionBank) => {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let existingQuestions = [];
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, "utf-8");
      try {
        existingQuestions = JSON.parse(raw || "[]");
      } catch {
        existingQuestions = [];
      }
    }

    const normalizedExisting = new Set(
      existingQuestions.map((q) => String(q).toLowerCase().trim())
    );
    const newlyCollected = [];

    for (const section in questionBank) {
      if (Array.isArray(questionBank[section])) {
        questionBank[section].forEach((q) => {
          if (q && typeof q === "string") {
            const trimmed = q.trim();
            const normalized = trimmed.toLowerCase();
            if (!normalizedExisting.has(normalized) && trimmed.length > 0) {
              newlyCollected.push(trimmed);
              normalizedExisting.add(normalized);
            }
          }
        });
      }
    }

    if (newlyCollected.length > 0) {
      const updated = [...existingQuestions, ...newlyCollected];
      fs.writeFileSync(dbPath, JSON.stringify(updated, null, 2), "utf-8");
    }
  } catch (err) {
    console.warn("[PIQ Question Bank] Failed to append unique questions:", err.message);
  }
};

const generateQuestionBank = async (piq, options = {}) => {
  const prompt = `
You are an experienced SSB Interviewing Officer.

Based on the candidate PIQ below, generate interview questions.

PIQ:
${JSON.stringify(piq)}

Return ONLY a valid JSON object. No markdown, no explanations, no code blocks.

Structure:
{
  "introduction": [],
  "family": [],
  "familyRapidFire": [],
  "education": [],
  "educationRapidFire": [],
  "responsibilities": [],
  "achievements": [],
  "failures": [],
  "leadership": [],
  "hobbies": [],
  "defenceMotivation": [],
  "currentAffairs": [],
  "situational": [],
  "closing": []
}

Rules:
1. Generate 3 realistic SSB Interview questions per normal section.
2. Generate 1 rapid-fire question for familyRapidFire and 1 for educationRapidFire containing 5-8 related questions in one sentence.
3. Questions must be personalized to the PIQ.
4. Avoid generic corporate HR interview questions.
5. Return valid JSON only.
`;

  const dedupeKey = options.userId
    ? `piq-bank:${options.userId}:${crypto
        .createHash("sha256")
        .update(JSON.stringify(piq || {}))
        .digest("hex")
        .slice(0, 16)}`
    : null;

  try {
    const { data: validatedBank, provider } = await callWithFallback({
      label: "Interview-PIQBank",
      geminiCall: (signal) =>
        generateWithGemini(prompt, {
          signal,
          responseMimeType: "application/json",
          thinkingLevel: "minimal",
          maxOutputTokens: 4096,
          temperature: 0.25,
        }),
      prompt,
      timeoutMs: 15000,
      groqTimeoutMs: 15000,
      groqOptions: {
        jsonMode: true,
        maxCompletionTokens: 4096,
        temperature: 0.2,
      },
      schema: questionBankSchema,
      returnMetadata: true,
      dedupeKey,
    });

    saveUniqueQuestions(validatedBank);
    return { questionBank: validatedBank, aiGenerated: true, provider };
  } catch (error) {
    console.warn(
      "[PIQ Service] AI Question Bank generation unavailable, using curated SSB question bank:",
      error.message
    );
    return { questionBank: defaultQuestionBank, aiGenerated: false, provider: "curated-blueprint" };
  }
};

module.exports = {
  generateQuestionBank,
  defaultQuestionBank,
};