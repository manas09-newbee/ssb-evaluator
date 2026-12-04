// Preload stub (-r) for spawned real backend server processes during integration/load tests.
// Stubs external Gemini/Groq HTTP calls locally while keeping all Express, Mongoose,
// MongoDB, JWT, rate-limiting, concurrency semaphore, and AbortController paths live.

process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "integration-stub-gemini-key";
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "integration-stub-groq-key";

const geminiClient = require("../../services/geminiClient");
const groqService = require("../../services/groqService");

function sleepWithSignal(ms, signal) {
  if (!ms || ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      return reject(err);
    }
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

function buildStubJsonResponse(promptInput) {
  const promptText = Array.isArray(promptInput) ? String(promptInput[0] || "") : String(promptInput || "");

  if (promptText.includes("questionBank") || promptText.includes('"familyRapidFire"')) {
    return JSON.stringify({
      introduction: [
        "Tell me about your hometown and upbringing.",
        "Walk me through a typical weekday in your life.",
      ],
      family: ["Describe your parents' values and how they shaped your outlook."],
      familyRapidFire: ["Tell me your father's occupation, mother's occupation, siblings, and family income."],
      education: ["Why did you select your graduation subjects and how did you perform?"],
      educationRapidFire: ["Tell me your 10th percentage, 12th percentage, favorite subject, and best friends."],
      responsibilities: ["What key responsibilities did you hold in college?"],
      achievements: ["What achievement are you most proud of?"],
      failures: ["Describe a setback and what you learned from it."],
      leadership: ["Share a time you led peers through a tough deadline."],
      hobbies: ["How do you stay consistent with your hobbies?"],
      defenceMotivation: ["Why do you wish to join the Armed Forces?"],
      currentAffairs: ["Discuss two recent strategic developments affecting India."],
      situational: ["Your team member freezes during a group task; how do you respond?"],
      closing: ["Is there anything else you want the board to know?"],
    });
  }

  if (promptText.includes("deepDiveQuestion")) {
    return JSON.stringify({
      contradictionDetected: true,
      findings: "Candidate response probed for consistency with PIQ responsibilities.",
      deepDiveQuestion: "Can you walk me through a concrete incident demonstrating that leadership role?",
    });
  }

  if (promptText.includes("PPDT")) {
    return JSON.stringify({
      transcription: "Arjun noticed smoke rising from the warehouse and organized safe evacuation.",
      handwritingScore: 8,
      grammarScore: 8,
      storyScore: 8.5,
      narration: "Clear past, present, and future flow.",
      imagination: "Practical civic emergency response.",
      positivity: "Constructive action-oriented theme.",
      officerLikeQualities: "Effective intelligence, initiative, and cooperation.",
      positiveIndicators: ["Quick decision making", "Team coordination"],
      negativeIndicators: ["Conclusion slightly brief"],
      strengths: ["Clear hero action"],
      weaknesses: ["Add follow-up safety audit"],
      recommendations: ["Keep handwriting margin uniform"],
      olqScores: {
        effectiveIntelligence: 8,
        reasoning: 8,
        initiative: 8.5,
        leadership: 8,
        cooperation: 8,
        communication: 8,
        responsibility: 8.5,
        courage: 8,
        selfConfidence: 8,
      },
    });
  }

  return JSON.stringify({
    overallScore: 81,
    communication: 8,
    reasoning: 8,
    leadership: 8,
    socialAdaptability: 8,
    effectiveIntelligence: 8,
    initiative: 8.5,
    responsibility: 8,
    courage: 8,
    selfConfidence: 8,
    strengths: ["Articulate answers", "Consistent motivation"],
    weaknesses: ["Could expand current affairs depth"],
    contradictions: [],
    recommendationSummary: "Well-balanced candidate performance with clear officer-like potential.",
  });
}

const configuredDelayMs = Number.parseInt(process.env.STUB_AI_DELAY_MS || "5", 10) || 5;

geminiClient.generateWithGemini = async (contents, options = {}) => {
  await sleepWithSignal(configuredDelayMs, options?.signal);
  return buildStubJsonResponse(contents);
};

groqService.generateWithGroq = async (prompt, _imageBase64 = null, options = {}) => {
  await sleepWithSignal(configuredDelayMs, options?.signal);
  return buildStubJsonResponse(prompt);
};

groqService.transcribeWithGroq = async (_buffer, _filename = "answer.webm", options = {}) => {
  await sleepWithSignal(configuredDelayMs, options?.signal);
  return "Transcribed spoken answer for integration test.";
};
