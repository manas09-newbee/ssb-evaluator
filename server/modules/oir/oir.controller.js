const mongoose = require("mongoose");
const { z } = require("zod");
const oirService = require("./oir.service");
const OIRAttempt = require("../../models/OIRAttempt");
const { isDatabaseError } = require("../../middleware/authentication");

const submitOirSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1, "Question ID is required."),
        selectedAnswer: z.string().optional().default(""),
      })
    )
    .min(1, "No answers submitted."),
  difficulty: z
    .string()
    .trim()
    .optional()
    .default("all")
    .transform((v) => v.toLowerCase())
    .refine((v) => oirService.VALID_DIFFICULTIES.has(v), {
      message: "Invalid difficulty value.",
    }),
  mockId: z.string().trim().max(40).optional().nullable(),
  mockTitle: z.string().trim().max(80).optional().nullable(),
  totalQuestions: z
    .number()
    .int()
    .min(1, "Total questions must be at least 1.")
    .max(100, "Total questions cannot exceed 100."),
  timeTaken: z.number().min(0).default(0),
  submissionId: z.string().trim().max(128).optional(),
});

const formatAttemptResponse = (attemptDoc) => {
  const rating = oirService.computeOirRating(attemptDoc.accuracy);
  const avgSecondsPerQuestion =
    attemptDoc.totalQuestions > 0
      ? Math.round((Number(attemptDoc.timeTaken || 0) / attemptDoc.totalQuestions) * 10) / 10
      : 0;
  return {
    attemptId: attemptDoc._id,
    mockId: attemptDoc.mockId || null,
    mockTitle: attemptDoc.mockTitle || null,
    oirRating: attemptDoc.oirRating || rating.grade,
    oirRatingLabel: rating.label,
    avgSecondsPerQuestion,
    score: attemptDoc.score,
    maxScore: attemptDoc.maxScore,
    correct: attemptDoc.correct,
    incorrect: attemptDoc.incorrect,
    skipped: attemptDoc.skipped,
    accuracy: attemptDoc.accuracy,
    timeTaken: attemptDoc.timeTaken,
    difficulty: attemptDoc.difficulty,
    totalQuestions: attemptDoc.totalQuestions,
    categoryPerformance: attemptDoc.categoryPerformance,
    answers: attemptDoc.answers,
  };
};

const getOirMocks = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const catalog = oirService.getMocksCatalog();
    const attempts = await OIRAttempt.find({ user: userId })
      .sort({ createdAt: -1 })
      .select("mockId mockTitle score maxScore accuracy oirRating difficulty totalQuestions timeTaken createdAt");

    const byMockId = new Map();
    for (const att of attempts) {
      if (!att.mockId) continue;
      if (!byMockId.has(att.mockId)) {
        byMockId.set(att.mockId, []);
      }
      byMockId.get(att.mockId).push(att);
    }

    let completedMocksCount = 0;
    const mocks = catalog.map((m) => {
      const mockAttempts = byMockId.get(m.id) || [];
      const completed = mockAttempts.length > 0;
      if (completed) completedMocksCount += 1;

      const latest = mockAttempts[0] || null;
      let best = null;
      for (const a of mockAttempts) {
        if (!best || (a.accuracy ?? 0) > (best.accuracy ?? 0)) {
          best = a;
        }
      }
      const bestRating = best ? oirService.computeOirRating(best.accuracy) : null;

      return {
        ...m,
        completed,
        attemptsCount: mockAttempts.length,
        bestAccuracy: best ? best.accuracy : null,
        bestScore: best ? best.score : null,
        bestMaxScore: best ? best.maxScore : null,
        bestOirRating: best ? best.oirRating || bestRating.grade : null,
        bestOirLabel: bestRating ? bestRating.label : null,
        latestAttemptId: latest ? latest._id : null,
        lastAttemptedAt: latest ? latest.createdAt : null,
      };
    });

    const totalAttempts = attempts.length;
    const scorePercentages = attempts.map((a) =>
      a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0
    );
    const highestScore = totalAttempts > 0 ? Math.round(Math.max(...scorePercentages)) : 0;
    const averageScore =
      totalAttempts > 0
        ? Math.round(scorePercentages.reduce((sum, s) => sum + s, 0) / totalAttempts)
        : 0;

    return res.json({
      mocks,
      summary: {
        totalMocks: catalog.length,
        completedMocksCount,
        totalAttempts,
        highestScore,
        averageScore,
        overallOirRating:
          totalAttempts > 0 ? oirService.computeOirRating(averageScore).grade : null,
      },
    });
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Get OIR Mocks controller error:", err.message);
    return res.status(500).json({ message: "Failed to load OIR mock catalog." });
  }
};

const getOirMockQuestions = async (req, res, next) => {
  try {
    const { mockId } = req.params;
    const data = oirService.getMockTestById(mockId);
    return res.json(data);
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    if (err.statusCode) {
      return res.status(err.statusCode).json({ code: err.code, message: err.message });
    }
    console.error("Get OIR Mock Questions error:", err.message);
    return res.status(500).json({ message: "Failed to load OIR mock questions." });
  }
};

const getOirQuestions = async (req, res, next) => {
  try {
    const difficulty = req.query.difficulty ?? "all";
    const limit = req.query.limit ?? 25;
    const questions = oirService.getTestQuestions(difficulty, limit);
    return res.json(questions);
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    if (err.statusCode) {
      return res.status(err.statusCode).json({ code: err.code, message: err.message });
    }
    console.error("Get OIR Questions controller error:", err.message);
    return res.status(500).json({ message: "Failed to compile OIR questionnaire." });
  }
};

const submitOirTest = async (req, res, next) => {
  try {
    const parsed = submitOirSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        code: "INVALID_SUBMISSION",
        message: parsed.error.issues[0]?.message || "Invalid OIR test submission.",
      });
    }

    const { answers, difficulty, mockId, mockTitle, totalQuestions, timeTaken, submissionId } =
      parsed.data;
    const userId = req.user._id;

    if (submissionId) {
      const existing = await OIRAttempt.findOne({ user: userId, submissionId });
      if (existing) {
        return res.status(200).json(formatAttemptResponse(existing));
      }
    }

    if (answers.length !== totalQuestions) {
      return res.status(400).json({
        code: "QUESTION_COUNT_MISMATCH",
        message: `Expected ${totalQuestions} answer entries, received ${answers.length}.`,
      });
    }

    const questionLookupMap = oirService.getQuestionLookupMap();
    const seenQuestionIds = new Set();

    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    let score = 0;
    let maxScore = 0;

    const categoryPerformance = {};
    const detailedAnswers = [];

    for (const ans of answers) {
      if (seenQuestionIds.has(ans.questionId)) {
        return res.status(400).json({
          code: "DUPLICATE_QUESTION_ID",
          message: "Submission contains duplicate question entries.",
        });
      }
      seenQuestionIds.add(ans.questionId);

      const realQ = questionLookupMap.get(ans.questionId);
      if (!realQ) {
        return res.status(400).json({
          code: "INVALID_QUESTION_ID",
          message: "Submission references an unrecognized OIR question.",
        });
      }

      const rawSelected = typeof ans.selectedAnswer === "string" ? ans.selectedAnswer : "";
      const isSkipped = !rawSelected.trim();
      const isCorrect = !isSkipped && rawSelected === realQ.correctAnswer;
      const marks = Number(realQ.marks) > 0 ? Number(realQ.marks) : 1;
      maxScore += marks;

      const categoryKey = realQ.category || "General";
      if (!categoryPerformance[categoryKey]) {
        categoryPerformance[categoryKey] = { correct: 0, total: 0 };
      }
      categoryPerformance[categoryKey].total += 1;

      if (isSkipped) {
        skipped += 1;
      } else if (isCorrect) {
        correct += 1;
        score += marks;
        categoryPerformance[categoryKey].correct += 1;
      } else {
        incorrect += 1;
      }

      detailedAnswers.push({
        question: realQ.question,
        options: realQ.options,
        correctAnswer: realQ.correctAnswer,
        selectedAnswer: isSkipped ? "Skipped" : rawSelected,
        isCorrect,
        explanation: realQ.explanation,
        category: categoryKey,
        ...(realQ.diagram ? { diagram: realQ.diagram } : {}),
        ...(realQ.diagramAlt ? { diagramAlt: realQ.diagramAlt } : {}),
      });
    }

    const accuracy =
      totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100) : 0;
    const ratingObj = oirService.computeOirRating(accuracy);

    const resolvedMockMeta = mockId
      ? oirService.getMocksCatalog().find((m) => m.id === mockId)
      : null;

    const newAttempt = new OIRAttempt({
      user: userId,
      ...(submissionId ? { submissionId } : {}),
      mockId: resolvedMockMeta ? resolvedMockMeta.id : mockId || null,
      mockTitle: resolvedMockMeta ? resolvedMockMeta.title : mockTitle || null,
      oirRating: ratingObj.grade,
      score,
      maxScore,
      correct,
      incorrect,
      skipped,
      timeTaken: Math.round(timeTaken),
      accuracy,
      difficulty,
      totalQuestions,
      categoryPerformance,
      answers: detailedAnswers,
    });

    try {
      await newAttempt.save();
    } catch (saveErr) {
      if (saveErr.code === 11000 && submissionId) {
        const duplicateAttempt = await OIRAttempt.findOne({ user: userId, submissionId });
        if (duplicateAttempt) {
          return res.status(200).json(formatAttemptResponse(duplicateAttempt));
        }
      }
      throw saveErr;
    }

    return res.status(201).json(formatAttemptResponse(newAttempt));
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Submit OIR controller error:", err.message);
    return res.status(500).json({ message: "Failed to process test results." });
  }
};

const getOirStats = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const attempts = await OIRAttempt.find({ user: userId }).sort({ createdAt: 1 });

    if (attempts.length === 0) {
      return res.json({
        hasStats: false,
        totalAttempts: 0,
        highestScore: 0,
        averageScore: 0,
        recentAttempts: [],
        performanceTrend: [],
      });
    }

    const totalAttempts = attempts.length;
    const scorePercentages = attempts.map((a) =>
      a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0
    );
    const highestScore = Math.max(...scorePercentages);
    const averageScore =
      scorePercentages.reduce((sum, s) => sum + s, 0) / totalAttempts;

    const recentAttempts = attempts
      .slice(-5)
      .reverse()
      .map((a) => ({
        _id: a._id,
        mockId: a.mockId || null,
        mockTitle: a.mockTitle || null,
        oirRating: a.oirRating || oirService.computeOirRating(a.accuracy).grade,
        difficulty: a.difficulty,
        score: a.score,
        maxScore: a.maxScore,
        accuracy: a.accuracy,
        totalQuestions: a.totalQuestions,
        createdAt: a.createdAt,
      }));

    const performanceTrend = attempts.map((a) => ({
      date: a.createdAt,
      label: a.mockTitle || `${a.difficulty} (${a.totalQuestions}Q)`,
      scorePercent: a.maxScore > 0 ? Math.round((a.score / a.maxScore) * 100) : 0,
    }));

    return res.json({
      hasStats: true,
      totalAttempts,
      highestScore: Math.round(highestScore),
      averageScore: Math.round(averageScore),
      recentAttempts,
      performanceTrend,
    });
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("OIR aggregate stats fetch error:", err.message);
    return res.status(500).json({ message: "Failed to load OIR statistics." });
  }
};

const getOirReportDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid OIR report ID." });
    }

    const report = await OIRAttempt.findById(id);
    if (!report) {
      return res.status(404).json({ message: "Report profile not found." });
    }

    if (String(report.user) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not authorized to view this report." });
    }

    const obj = typeof report.toObject === "function" ? report.toObject() : report;
    const rating = oirService.computeOirRating(obj.accuracy);
    const avgSecondsPerQuestion =
      obj.totalQuestions > 0
        ? Math.round((Number(obj.timeTaken || 0) / obj.totalQuestions) * 10) / 10
        : 0;

    return res.json({
      ...obj,
      oirRating: obj.oirRating || rating.grade,
      oirRatingLabel: rating.label,
      avgSecondsPerQuestion,
    });
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Get individual OIR report error:", err.message);
    return res.status(500).json({ message: "Failed to fetch evaluation details." });
  }
};

module.exports = {
  getOirMocks,
  getOirMockQuestions,
  getOirQuestions,
  submitOirTest,
  getOirStats,
  getOirReportDetails,
};