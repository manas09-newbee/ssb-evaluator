const crypto = require("crypto");
const sessions = require("./sessionStore");
const { generateQuestionBank } = require("./piq.service");
const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const { contradictionAnalysisSchema } = require("../../services/aiSchemas");

const User = require("../../models/User");
const PIQ = require("../../models/PIQ");
const Interview = require("../../models/Interview");

const parseAcademicRecord = (textStr, defaultMedium = "English") => {
  if (!textStr || !textStr.trim()) {
    return {
      institution: "Not Provided",
      boardOrUniversity: "Not Provided",
      percentageOrCgpa: null,
      yearOfPassing: null,
      mediumOfInstruction: defaultMedium,
      achievements: [],
    };
  }

  const parts = textStr.split(",").map((p) => p.trim());
  const institution = parts[0] || "Not Provided";
  const boardOrUniversity = parts[1] || "Not Provided";

  let yearOfPassing = null;
  const yearMatch = textStr.match(/\b(20\d{2}|19\d{2})\b/);
  if (yearMatch) {
    yearOfPassing = parseInt(yearMatch[1], 10);
  }

  let percentageOrCgpa = null;
  const percentMatch = textStr.match(/(\d+(\.\d+)?)\s*%/);
  if (percentMatch) {
    percentageOrCgpa = parseFloat(percentMatch[1]);
  }

  return {
    institution,
    boardOrUniversity,
    percentageOrCgpa,
    yearOfPassing,
    mediumOfInstruction: parts[4] || defaultMedium,
    achievements: [],
  };
};

const mapFlatPiqToSchema = (flatPiq, userId) => {
  let ageValue = null;
  let dobDate = null;

  if (flatPiq.dob) {
    const parsedDate = new Date(flatPiq.dob);
    if (!Number.isNaN(parsedDate.getTime())) {
      dobDate = parsedDate;
      const ageDifMs = Date.now() - parsedDate.getTime();
      const ageDate = new Date(ageDifMs);
      ageValue = Math.abs(ageDate.getUTCFullYear() - 1970);
    }
  }

  return {
    user: userId,
    fullName: flatPiq.name.trim(),
    dateOfBirth: dobDate,
    age: ageValue,
    gender: "Not Provided",
    maritalStatus: "Single",
    nationality: "Indian",
    address: {
      present: (flatPiq.presentResidence || "Not Provided").trim() || "Not Provided",
      permanent: (flatPiq.permanentResidence || "Not Provided").trim() || "Not Provided",
    },
    contact: {
      phone: null,
      email: null,
    },
    family: {
      father: {
        alive: true,
        education: "Not Provided",
        occupation: flatPiq.fatherOccupation || "Not Provided",
        incomePerMonth: parseFloat(flatPiq.fatherIncome) || null,
      },
      mother: {
        alive: true,
        education: "Not Provided",
        occupation: flatPiq.motherOccupation || "Not Provided",
        incomePerMonth: parseFloat(flatPiq.motherIncome) || null,
      },
      siblings: [],
      totalMonthlyIncome:
        (parseFloat(flatPiq.fatherIncome) || 0) + (parseFloat(flatPiq.motherIncome) || 0) || null,
    },
    education: {
      class10: parseAcademicRecord(flatPiq.education_10th),
      class12: parseAcademicRecord(flatPiq.education_12th),
      graduation: parseAcademicRecord(flatPiq.education_graduation),
    },
    employment: {
      currentStatus: flatPiq.presentOccupation || "Preparing",
      company: "",
      experienceMonths: 0,
    },
    sports: flatPiq.sports ? [{ games: flatPiq.sports, level: "College", achievements: "" }] : [],
    ncc: {
      wing: flatPiq.nccTraining || "None",
      certificate: "None",
      campExperience: "",
    },
    responsibilities: {
      school: [],
      college: [],
      home: flatPiq.positionsOfResponsibility ? [flatPiq.positionsOfResponsibility] : [],
    },
    hobbies: {
      hobbiesList: flatPiq.hobbies ? [flatPiq.hobbies] : [],
      interests: [],
      readingPreferences: [],
      creativeActivities: [],
    },
    previousAttempts: {
      ssbAttemptsCount: parseInt(flatPiq.attempts, 10) || 0,
      recommendedCount: 0,
      historyList: [],
    },
    miscellaneous: {
      strengths: [],
      weaknesses: [],
      careerGoals: "",
    },
    status: "active",
  };
};

const syncCacheFromDoc = (interviewDoc) => {
  const sessionObj = {
    sessionId: interviewDoc.sessionId,
    dbInterviewId: interviewDoc._id,
    dbPiqId: interviewDoc.piq,
    userId: interviewDoc.user,
    piq: interviewDoc.piqSnapshot || {},
    history: interviewDoc.transcript || [],
    currentQuestion: interviewDoc.currentQuestion,
    askedQuestions: interviewDoc.askedQuestions || [],
    questionBank: interviewDoc.questionBank || {},
    followUpQuestions: interviewDoc.followUpQuestions || [],
    stage: interviewDoc.stage || "introduction",
    stageIndex: interviewDoc.stageIndex ?? 0,
    questionIndex: interviewDoc.questionIndex ?? 0,
    createdAt: interviewDoc.startedAt ? new Date(interviewDoc.startedAt).getTime() : Date.now(),
    lastActivityAt: interviewDoc.lastActivityAt
      ? new Date(interviewDoc.lastActivityAt).getTime()
      : Date.now(),
    contradictionNotes: (interviewDoc.contradictions || []).map((c) => ({
      atQuestion: c.atQuestion || 0,
      question: c.question || "",
      findings: c.finding || "",
    })),
    responseMetrics: interviewDoc.responseMetrics || {
      averageAnswerLength: 0,
      totalQuestionsAnswered: 0,
      totalInterviewDuration: 0,
    },
  };

  sessions.set(interviewDoc.sessionId, sessionObj);
  return sessionObj;
};

const startInterviewSession = async (piq, loggedInUserId) => {
  if (!loggedInUserId) {
    const authError = new Error("Not authorized. No authenticated user found.");
    authError.statusCode = 401;
    throw authError;
  }

  if (!piq || typeof piq !== "object" || !piq.name || !String(piq.name).trim()) {
    const validationErr = new Error("Candidate name in PIQ is required to start an interview.");
    validationErr.statusCode = 400;
    throw validationErr;
  }

  const user = await User.findById(loggedInUserId);
  if (!user) {
    const authError = new Error("Authenticated candidate account not found.");
    authError.statusCode = 401;
    throw authError;
  }

  const sessionId = crypto.randomUUID();
  const { questionBank, aiGenerated } = await generateQuestionBank(piq, {
    userId: String(user._id),
  });
  const firstQuestion = questionBank.introduction[0];

  const mappedPiqData = mapFlatPiqToSchema(piq, user._id);
  const savedPiq = await new PIQ(mappedPiqData).save();

  user.activePiq = savedPiq._id;
  await user.save();

  const now = new Date();
  const interviewDoc = await new Interview({
    user: user._id,
    piq: savedPiq._id,
    sessionId,
    status: "ongoing",
    piqSnapshot: piq,
    currentQuestion: firstQuestion,
    questionBank,
    stage: "introduction",
    stageIndex: 0,
    questionIndex: 0,
    askedQuestions: [firstQuestion],
    followUpQuestions: [],
    responseMetrics: {
      averageAnswerLength: 0,
      totalQuestionsAnswered: 0,
      totalInterviewDuration: 0,
    },
    startedAt: now,
    lastActivityAt: now,
    transcript: [],
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
  }).save();

  syncCacheFromDoc(interviewDoc);

  return {
    sessionId,
    question: firstQuestion,
    stage: "introduction",
    aiQuestionBankGenerated: aiGenerated,
  };
};

const loadAuthorizedInterview = async (sessionId, userId) => {
  if (!sessionId || typeof sessionId !== "string") {
    const err = new Error("Valid sessionId is required.");
    err.statusCode = 400;
    throw err;
  }

  const interviewDoc = await Interview.findOne({ sessionId });
  if (!interviewDoc) {
    const err = new Error("Interview session not found.");
    err.statusCode = 404;
    throw err;
  }

  if (String(interviewDoc.user) !== String(userId)) {
    const err = new Error("Not authorized to access this session.");
    err.statusCode = 403;
    throw err;
  }

  return interviewDoc;
};

const analyzeContradictionsAndGenerateQuestion = async (
  piqSnapshot,
  transcriptHistory,
  sessionId = null
) => {
  const prompt = `
You are an expert SSB Interviewing Officer.

Compare the candidate's PIQ details against their current interview history. Perform these tasks:
1. Identify any contradictions between their responses and the PIQ.
2. Identify unexplored areas inside the PIQ.
3. Identify weak or brief answers.
4. Generate EXACTLY ONE deep-dive follow-up question that addresses these observations directly.

PIQ:
${JSON.stringify(piqSnapshot || {})}

Interview History:
${JSON.stringify(transcriptHistory || [])}

Return ONLY a valid JSON object. No conversational filler, no code blocks, no markdown.

Expected Structure:
{
  "contradictionDetected": false,
  "findings": "Detail contradictions, weak responses, or unexplored details here.",
  "deepDiveQuestion": "The single follow-up question to inject next."
}
`;

  const turnCount = Array.isArray(transcriptHistory) ? transcriptHistory.length : 0;
  const dedupeKey = sessionId ? `contradiction:${sessionId}:${turnCount}` : null;

  try {
    const analysis = await callWithFallback({
      label: "Interview-Contradiction",
      geminiCall: (signal) =>
        generateWithGemini(prompt, {
          signal,
          responseMimeType: "application/json",
          thinkingLevel: "minimal",
          maxOutputTokens: 1024,
          temperature: 0.2,
        }),
      prompt,
      timeoutMs: 15000,
      groqTimeoutMs: 12000,
      groqOptions: {
        jsonMode: true,
        maxCompletionTokens: 1024,
        temperature: 0.15,
      },
      schema: contradictionAnalysisSchema,
      dedupeKey,
    });
    return analysis;
  } catch (error) {
    console.warn("[Contradiction Analyzer] Skipped due to AI availability:", error.message);
    return {
      contradictionDetected: false,
      findings: "",
      deepDiveQuestion: null,
    };
  }
};

module.exports = {
  getFirstQuestion: startInterviewSession,
  startInterviewSession,
  loadAuthorizedInterview,
  syncCacheFromDoc,
  analyzeContradictionsAndGenerateQuestion,
  mapFlatPiqToSchema,
};