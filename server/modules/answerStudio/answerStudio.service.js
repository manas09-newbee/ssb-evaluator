const crypto = require("crypto");
const mongoose = require("mongoose");
const { z } = require("zod");

const User = require("../../models/User");
const PIQ = require("../../models/PIQ");
const InterviewPreparation = require("../../models/InterviewPreparation");
const { mapFlatPiqToSchema } = require("../interview/interview.service");
const { generateTwentyQuestions } = require("./answerGeneration.service");
const {
  VALID_REVIEW_ACTIONS,
  computeAnswerHash,
  reviewCandidateAnswerWithAI,
} = require("./answerReview.service");

const PIQ_FIELD_KEYS = [
  "selectionBoard",
  "rollNo",
  "entry",
  "batchNo",
  "chestNo",
  "name",
  "dob",
  "maxResidence",
  "presentResidence",
  "permanentResidence",
  "fatherOccupation",
  "fatherIncome",
  "motherOccupation",
  "motherIncome",
  "siblings",
  "education_10th",
  "education_12th",
  "education_graduation",
  "presentOccupation",
  "nccTraining",
  "sports",
  "hobbies",
  "extracurricular",
  "positionsOfResponsibility",
  "attempts",
  "previousSsbDetails",
];

const piqPayloadSchema = z.object({
  piq: z.record(z.any()).refine(
    (obj) => obj && typeof obj.name === "string" && obj.name.trim().length >= 2,
    { message: "Candidate name (at least 2 characters) is required." }
  ),
  forceRegenerate: z.boolean().optional().default(false),
  generationKey: z.string().trim().max(128).optional(),
});

const saveAnswerSchema = z.object({
  text: z.string().max(5000, "Answer cannot exceed 5000 characters."),
  mode: z.enum(["draft", "final"]).default("draft"),
  expectedUpdatedAt: z.string().nullable().optional(),
});

const reviewRequestSchema = z.object({
  action: z.string().trim().transform((v) => v.toLowerCase()).refine(
    (v) => VALID_REVIEW_ACTIONS.has(v),
    { message: "Invalid action. Expected one of: correct, improve, strengthen, evaluate." }
  ),
  answerText: z
    .string()
    .trim()
    .min(5, "Please write at least a short answer before requesting AI assistance.")
    .max(5000, "Answer cannot exceed 5000 characters."),
});

const inFlightGenerations = new Map();

function sanitizeFlatPiq(rawPiq = {}) {
  const clean = {};
  for (const key of PIQ_FIELD_KEYS) {
    const val = rawPiq[key];
    clean[key] = typeof val === "string" ? val.trim().slice(0, 1200) : val != null ? String(val).trim().slice(0, 1200) : "";
  }
  return clean;
}

function computePiqHash(flatPiq = {}) {
  const clean = sanitizeFlatPiq(flatPiq);
  const canonical = PIQ_FIELD_KEYS.map((k) => `${k}:${(clean[k] || "").toLowerCase().replace(/\s+/g, " ")}`).join("|");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function buildEnrichedPiqDocumentData(flatPiq, userId) {
  const baseData = mapFlatPiqToSchema(flatPiq, userId);

  // Preserve extra flat fields inside the structured PIQ schema without modifying interview.service.js
  if (flatPiq.siblings && !baseData.family.siblings.length) {
    baseData.family.siblings = [
      {
        relation: flatPiq.siblings.slice(0, 300),
        alive: true,
        education: "",
        occupation: "",
        incomePerMonth: 0,
      },
    ];
  }

  if (flatPiq.extracurricular) {
    baseData.hobbies.creativeActivities = [flatPiq.extracurricular.slice(0, 300)];
  }

  if (flatPiq.previousSsbDetails) {
    baseData.previousAttempts.historyList = [
      {
        entry: flatPiq.entry || "Not Specified",
        boardAndPlace: flatPiq.previousSsbDetails.slice(0, 300),
        batchNumber: flatPiq.batchNo || "",
        chestNumber: flatPiq.chestNo || "",
        result: "",
      },
    ];
  }

  const metaParts = [];
  if (flatPiq.selectionBoard) metaParts.push(`Board: ${flatPiq.selectionBoard}`);
  if (flatPiq.rollNo) metaParts.push(`Roll: ${flatPiq.rollNo}`);
  if (flatPiq.entry) metaParts.push(`Entry: ${flatPiq.entry}`);
  if (flatPiq.maxResidence) metaParts.push(`Max Residence: ${flatPiq.maxResidence}`);
  if (metaParts.length > 0) {
    baseData.miscellaneous.careerGoals = metaParts.join(" | ").slice(0, 500);
  }

  return baseData;
}

function computeProgress(questions = []) {
  const completedCount = questions.filter((q) => q.isCompleted).length;
  const total = questions.length || 20;
  return {
    completedCount,
    totalQuestions: total,
    progressPercent: Math.round((completedCount / total) * 100),
  };
}

function formatPreparationResponse(doc, { includeSummaryOnly = false, latestPiqHash = null } = {}) {
  if (!doc) return null;
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const progress = computeProgress(obj.questions || []);

  if (includeSummaryOnly) {
    return {
      _id: obj._id,
      piq: obj.piq,
      piqHash: obj.piqHash,
      candidateName: obj.candidateName,
      version: obj.version,
      isLatest: obj.isLatest,
      status: obj.status,
      totalQuestions: progress.totalQuestions,
      completedCount: progress.completedCount,
      progressPercent: progress.progressPercent,
      generationProvider: obj.generationProvider,
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt,
    };
  }

  const sanitizedQuestions = (obj.questions || []).map((q) => {
    const activeText = (q.candidateAnswer?.draftText || q.candidateAnswer?.finalText || "").trim();
    const latestReview = q.latestReview || null;
    const isReviewStale =
      Boolean(latestReview) &&
      activeText.length > 0 &&
      computeAnswerHash(activeText, latestReview.action) !== latestReview.answerHash;

    // Strip internal reviewCache map to keep API payload clean and light
    const { reviewCache: _cache, ...publicQ } = q;
    return {
      ...publicQ,
      isReviewStale,
    };
  });

  return {
    _id: obj._id,
    piq: obj.piq,
    piqSnapshot: obj.piqSnapshot || {},
    piqHash: obj.piqHash,
    candidateName: obj.candidateName,
    version: obj.version,
    isLatest: obj.isLatest,
    status: obj.status,
    totalQuestions: progress.totalQuestions,
    completedCount: progress.completedCount,
    progressPercent: progress.progressPercent,
    generationProvider: obj.generationProvider,
    piqChangedSinceGeneration: Boolean(latestPiqHash && latestPiqHash !== obj.piqHash),
    questions: sanitizedQuestions,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

async function loadAuthorizedPreparation(prepId, userId) {
  if (!prepId || !mongoose.isValidObjectId(prepId)) {
    const err = new Error("Invalid preparation ID.");
    err.statusCode = 400;
    err.code = "INVALID_PREPARATION_ID";
    throw err;
  }

  const doc = await InterviewPreparation.findById(prepId);
  if (!doc) {
    const err = new Error("PIQ Answer Studio preparation not found.");
    err.statusCode = 404;
    err.code = "PREPARATION_NOT_FOUND";
    throw err;
  }

  if (String(doc.user) !== String(userId)) {
    const err = new Error("Not authorized to access this preparation.");
    err.statusCode = 403;
    err.code = "FORBIDDEN";
    throw err;
  }

  return doc;
}

async function generateOrReusePreparation(userId, rawPiq, options = {}) {
  const flatPiq = sanitizeFlatPiq(rawPiq);
  if (!flatPiq.name || flatPiq.name.length < 2) {
    const err = new Error("Candidate name (at least 2 characters) is required.");
    err.statusCode = 400;
    err.code = "INVALID_PIQ";
    throw err;
  }

  const forceRegenerate = Boolean(options.forceRegenerate);
  const generationKey = options.generationKey || undefined;
  const piqHash = computePiqHash(flatPiq);

  // Idempotency check via explicit generationKey
  if (generationKey) {
    const existingByKey = await InterviewPreparation.findOne({ user: userId, generationKey });
    if (existingByKey) {
      return {
        preparation: formatPreparationResponse(existingByKey),
        reused: true,
        status: 200,
      };
    }
  }

  // Reuse existing active preparation if PIQ has NOT changed (saves AI cost & handles double clicks)
  if (!forceRegenerate) {
    const matchingLatest = await InterviewPreparation.findOne({
      user: userId,
      piqHash,
      isLatest: true,
    }).sort({ updatedAt: -1 });

    if (matchingLatest) {
      return {
        preparation: formatPreparationResponse(matchingLatest),
        reused: true,
        status: 200,
      };
    }
  }

  const flightKey = `${userId}:${piqHash}:${forceRegenerate ? "regen" : "gen"}`;
  if (inFlightGenerations.has(flightKey)) {
    const shared = await inFlightGenerations.get(flightKey);
    return { ...shared, reused: true, status: 200 };
  }

  const runPromise = (async () => {
    const user = await User.findById(userId);
    if (!user) {
      const err = new Error("Authenticated candidate account not found.");
      err.statusCode = 401;
      throw err;
    }

    // Generate 20 questions via AI BEFORE mutating existing preparation docs or archiving previous versions
    const { questions, generationProvider } = await generateTwentyQuestions(flatPiq, {
      userId: String(userId),
      piqHash,
    });

    // Save/create structured PIQ doc only after validation succeeds (never wipes prior PIQ on AI failure)
    const piqData = buildEnrichedPiqDocumentData(flatPiq, user._id);
    const savedPiq = await new PIQ(piqData).save();

    user.activePiq = savedPiq._id;
    await user.save();

    // Preserve previous preparations as archived versions (never silently overwrite/delete)
    const latestPrev = await InterviewPreparation.findOne({ user: user._id }).sort({
      version: -1,
    });
    const nextVersion = latestPrev ? (Number(latestPrev.version) || 1) + 1 : 1;

    await InterviewPreparation.updateMany(
      { user: user._id, isLatest: true },
      { $set: { isLatest: false, status: "archived" } }
    );

    try {
      const newPrep = await InterviewPreparation.create({
        user: user._id,
        piq: savedPiq._id,
        piqSnapshot: flatPiq,
        piqHash,
        candidateName: flatPiq.name,
        version: nextVersion,
        isLatest: true,
        status: "active",
        ...(generationKey ? { generationKey } : {}),
        totalQuestions: 20,
        completedCount: 0,
        progressPercent: 0,
        generationProvider,
        questions,
      });

      return {
        preparation: formatPreparationResponse(newPrep),
        reused: false,
        status: 201,
      };
    } catch (saveErr) {
      if (saveErr.code === 11000 && generationKey) {
        const dup = await InterviewPreparation.findOne({ user: user._id, generationKey });
        if (dup) {
          return {
            preparation: formatPreparationResponse(dup),
            reused: true,
            status: 200,
          };
        }
      }
      throw saveErr;
    }
  })().finally(() => {
    if (inFlightGenerations.get(flightKey) === runPromise) {
      inFlightGenerations.delete(flightKey);
    }
  });

  inFlightGenerations.set(flightKey, runPromise);
  return runPromise;
}

async function listPreparations(userId) {
  const docs = await InterviewPreparation.find({ user: userId })
    .sort({ isLatest: -1, updatedAt: -1 })
    .select("-questions.reviewCache -piqSnapshot");

  return docs.map((d) => formatPreparationResponse(d, { includeSummaryOnly: true }));
}

async function getLatestPreparation(userId) {
  const latest = await InterviewPreparation.findOne({
    user: userId,
    isLatest: true,
  }).sort({ updatedAt: -1 });

  if (!latest) {
    const anyPrep = await InterviewPreparation.findOne({ user: userId }).sort({ updatedAt: -1 });
    return {
      hasPreparation: Boolean(anyPrep),
      preparation: anyPrep ? formatPreparationResponse(anyPrep) : null,
      versions: [],
    };
  }

  const allVersions = await InterviewPreparation.find({ user: userId })
    .sort({ version: -1 })
    .select("version isLatest status candidateName completedCount totalQuestions progressPercent piqHash createdAt updatedAt");

  return {
    hasPreparation: true,
    preparation: formatPreparationResponse(latest),
    versions: allVersions.map((v) => ({
      _id: v._id,
      version: v.version,
      isLatest: v.isLatest,
      status: v.status,
      candidateName: v.candidateName,
      completedCount: v.completedCount,
      totalQuestions: v.totalQuestions,
      progressPercent: v.progressPercent,
      piqHash: v.piqHash,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    })),
  };
}

async function getPreparationById(prepId, userId) {
  const doc = await loadAuthorizedPreparation(prepId, userId);
  const allVersions = await InterviewPreparation.find({ user: userId })
    .sort({ version: -1 })
    .select("version isLatest status candidateName completedCount totalQuestions progressPercent piqHash createdAt updatedAt");

  const latestDoc = allVersions.find((v) => v.isLatest) || null;
  return {
    preparation: formatPreparationResponse(doc, {
      latestPiqHash: latestDoc ? latestDoc.piqHash : doc.piqHash,
    }),
    versions: allVersions.map((v) => ({
      _id: v._id,
      version: v.version,
      isLatest: v.isLatest,
      status: v.status,
      candidateName: v.candidateName,
      completedCount: v.completedCount,
      totalQuestions: v.totalQuestions,
      progressPercent: v.progressPercent,
      piqHash: v.piqHash,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    })),
  };
}

async function saveCandidateAnswer(prepId, questionId, userId, { text, mode, expectedUpdatedAt }) {
  const doc = await loadAuthorizedPreparation(prepId, userId);
  const qIndex = (doc.questions || []).findIndex((q) => q.questionId === questionId);
  if (qIndex < 0) {
    const err = new Error(`Question '${questionId}' not found in this preparation.`);
    err.statusCode = 404;
    err.code = "QUESTION_NOT_FOUND";
    throw err;
  }

  const question = doc.questions[qIndex];
  const currentUpdatedAt = question.candidateAnswer?.updatedAt
    ? new Date(question.candidateAnswer.updatedAt).toISOString()
    : null;

  if (expectedUpdatedAt && currentUpdatedAt && expectedUpdatedAt !== currentUpdatedAt) {
    const err = new Error(
      "This answer was updated in another tab or session. Please reload before saving to avoid overwriting."
    );
    err.statusCode = 409;
    err.code = "ANSWER_CONFLICT";
    throw err;
  }

  const now = new Date();
  const cleanText = String(text ?? "");

  if (mode === "final") {
    question.candidateAnswer.finalText = cleanText.trim();
    question.candidateAnswer.finalSavedAt = cleanText.trim() ? now : null;
    question.candidateAnswer.draftText = cleanText;
    question.candidateAnswer.draftUpdatedAt = now;
    question.isCompleted = cleanText.trim().length > 0;
  } else {
    // Draft save NEVER overwrites an already-saved finalText
    question.candidateAnswer.draftText = cleanText;
    question.candidateAnswer.draftUpdatedAt = now;
  }
  question.candidateAnswer.updatedAt = now;

  const progress = computeProgress(doc.questions);
  doc.completedCount = progress.completedCount;
  doc.progressPercent = progress.progressPercent;

  doc.markModified("questions");
  await doc.save();

  const activeText = (question.candidateAnswer.draftText || question.candidateAnswer.finalText || "").trim();
  const isReviewStale =
    Boolean(question.latestReview) &&
    activeText.length > 0 &&
    computeAnswerHash(activeText, question.latestReview.action) !== question.latestReview.answerHash;

  return {
    questionId: question.questionId,
    candidateAnswer: question.candidateAnswer,
    isCompleted: question.isCompleted,
    isReviewStale,
    completedCount: doc.completedCount,
    totalQuestions: doc.totalQuestions,
    progressPercent: doc.progressPercent,
  };
}

async function reviewAnswer(prepId, questionId, userId, { action, answerText }) {
  const doc = await loadAuthorizedPreparation(prepId, userId);
  const qIndex = (doc.questions || []).findIndex((q) => q.questionId === questionId);
  if (qIndex < 0) {
    const err = new Error(`Question '${questionId}' not found in this preparation.`);
    err.statusCode = 404;
    err.code = "QUESTION_NOT_FOUND";
    throw err;
  }

  const question = doc.questions[qIndex];
  const answerHash = computeAnswerHash(answerText, action);
  const cacheObj =
    question.reviewCache && typeof question.reviewCache === "object" ? question.reviewCache : {};

  // Cache hit: zero AI call for the exact same candidate answer + action!
  if (Object.prototype.hasOwnProperty.call(cacheObj, answerHash)) {
    const cachedReview = cacheObj[answerHash];
    question.latestReview = cachedReview;
    if (Array.isArray(cachedReview.followUpQuestions) && cachedReview.followUpQuestions.length > 0) {
      question.answerSpecificFollowUps = cachedReview.followUpQuestions;
    }
    doc.markModified("questions");
    await doc.save();

    return {
      questionId: question.questionId,
      cached: true,
      review: cachedReview,
      answerSpecificFollowUps: question.answerSpecificFollowUps || [],
    };
  }

  // Call AI writing engine ONLY on cache miss; never overwrite candidate draft/final text
  const reviewResult = await reviewCandidateAnswerWithAI({
    action,
    questionItem: question,
    candidateAnswerText: answerText,
    flatPiq: doc.piqSnapshot || {},
    userId: String(userId),
    preparationId: String(doc._id),
    answerHash,
  });

  // Cap per-question cache to 8 most recent entries to keep MongoDB document compact
  const updatedCache = { ...cacheObj, [answerHash]: reviewResult };
  const keys = Object.keys(updatedCache);
  if (keys.length > 8) {
    const oldestKey = keys[0];
    delete updatedCache[oldestKey];
  }

  question.reviewCache = updatedCache;
  question.latestReview = reviewResult;
  if (Array.isArray(reviewResult.followUpQuestions) && reviewResult.followUpQuestions.length > 0) {
    question.answerSpecificFollowUps = reviewResult.followUpQuestions;
  }

  doc.markModified("questions");
  await doc.save();

  return {
    questionId: question.questionId,
    cached: false,
    review: reviewResult,
    answerSpecificFollowUps: question.answerSpecificFollowUps || [],
  };
}

async function regeneratePreparation(prepId, userId, rawPiqOverride = null) {
  const existingDoc = await loadAuthorizedPreparation(prepId, userId);
  const piqToUse =
    rawPiqOverride && typeof rawPiqOverride === "object" && rawPiqOverride.name
      ? rawPiqOverride
      : existingDoc.piqSnapshot;

  return generateOrReusePreparation(userId, piqToUse, {
    forceRegenerate: true,
  });
}

module.exports = {
  piqPayloadSchema,
  saveAnswerSchema,
  reviewRequestSchema,
  sanitizeFlatPiq,
  computePiqHash,
  loadAuthorizedPreparation,
  generateOrReusePreparation,
  listPreparations,
  getLatestPreparation,
  getPreparationById,
  saveCandidateAnswer,
  reviewAnswer,
  regeneratePreparation,
};
