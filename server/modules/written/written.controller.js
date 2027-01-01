const mongoose = require("mongoose");
const { z } = require("zod");
const WrittenAttempt = require("../../models/WrittenAttempt");
const {
  resolveMockPaper,
  stripAnswerKeys,
  gradeWrittenPaper,
  listAvailableMocksForUser,
} = require("./written.service");
const { clearLeaderboardCache } = require("../leaderboard/leaderboard.service");

const submitWrittenSchema = z.object({
  mockKey: z.string().trim().min(1, "mockKey is required").max(120),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        selectedAnswer: z.string().optional().default(""),
      })
    )
    .max(250),
  timeTaken: z.number().min(0).max(14400).optional().default(0),
  submissionId: z.string().trim().min(6).max(100).optional(),
});

const getWrittenMocks = async (req, res, next) => {
  try {
    const examType = req.query.examType || "ALL";
    const mocks = await listAvailableMocksForUser(req.user, examType);
    const liveAssigned = mocks.filter((m) => m.isAssignedLive);

    return res.json({
      mocks,
      liveAssignedCount: liveAssigned.length,
    });
  } catch (error) {
    return next(error);
  }
};

const getWrittenMockPaper = async (req, res, next) => {
  try {
    const { mockKey } = req.params;
    const paper = await resolveMockPaper(mockKey, req.user);
    if (!paper) {
      return res.status(404).json({ message: "Written mock exam not found." });
    }
    return res.json(stripAnswerKeys(paper));
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
};

const submitWrittenMock = async (req, res, next) => {
  try {
    const parsed = submitWrittenSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid exam submission payload.",
      });
    }

    const { mockKey, answers, timeTaken, submissionId } = parsed.data;

    // Idempotent deduplication check
    if (submissionId) {
      const existing = await WrittenAttempt.findOne({
        user: req.user._id,
        submissionId,
      });
      if (existing) {
        return res.status(200).json({
          attemptId: existing._id,
          deduplicated: true,
          attempt: existing,
        });
      }
    }

    const paper = await resolveMockPaper(mockKey, req.user);
    if (!paper) {
      return res.status(404).json({ message: "Written mock exam not found." });
    }

    const graded = gradeWrittenPaper(paper, answers);

    const attempt = await WrittenAttempt.create({
      user: req.user._id,
      academy: req.user.academyId || null,
      batch: req.user.batchId || null,
      mockKey: paper.mockKey,
      mockSource: paper.mockSource,
      examType: paper.examType,
      mockTitle: paper.title,
      score: graded.score,
      maxScore: graded.maxScore,
      positiveMarks: graded.positiveMarks,
      negativeMarks: graded.negativeMarks,
      correctCount: graded.correctCount,
      incorrectCount: graded.incorrectCount,
      skippedCount: graded.skippedCount,
      totalQuestions: graded.totalQuestions,
      accuracy: graded.accuracy,
      timeTaken,
      sectionBreakdown: graded.sectionBreakdown,
      responses: graded.responses,
      submissionId: submissionId || undefined,
    });

    clearLeaderboardCache();

    return res.status(201).json({
      attemptId: attempt._id,
      attempt,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return next(error);
  }
};

const getWrittenReport = async (req, res, next) => {
  try {
    const { attemptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      return res.status(400).json({ message: "Invalid attempt ID." });
    }

    const attempt = await WrittenAttempt.findById(attemptId);
    if (!attempt) {
      return res.status(404).json({ message: "Written exam report not found." });
    }

    const isOwner = String(attempt.user) === String(req.user._id);
    const isSameAcademyMentor =
      (req.user.role === "mentor" || req.user.role === "admin") &&
      req.user.academyId &&
      attempt.academy &&
      String(req.user.academyId) === String(attempt.academy);

    if (!isOwner && !isSameAcademyMentor) {
      return res.status(403).json({ message: "Not authorized to view this exam report." });
    }

    // Rehydrate full questions & explanations for detailed post-test review
    let questionLookup = new Map();
    try {
      const paper = await resolveMockPaper(attempt.mockKey, {
        academyId: attempt.academy || req.user.academyId,
      });
      if (paper) {
        questionLookup = new Map(paper.questions.map((q) => [q.id, q]));
      }
    } catch {
      // If custom mock was later deleted, still return stored response summary gracefully
    }

    const review = (attempt.responses || []).map((r, idx) => {
      const fullQ = questionLookup.get(r.questionId);
      return {
        index: idx + 1,
        questionId: r.questionId,
        section: r.section || fullQ?.section || "General",
        question: fullQ?.question || "Question text unavailable",
        options: fullQ?.options || [],
        selectedAnswer: r.selectedAnswer || "",
        correctAnswer: r.correctAnswer,
        isCorrect: Boolean(r.isCorrect),
        isSkipped: Boolean(r.isSkipped),
        explanation: fullQ?.explanation || "",
      };
    });

    return res.json({
      attempt: {
        _id: attempt._id,
        mockKey: attempt.mockKey,
        mockSource: attempt.mockSource,
        examType: attempt.examType,
        mockTitle: attempt.mockTitle,
        score: attempt.score,
        maxScore: attempt.maxScore,
        positiveMarks: attempt.positiveMarks,
        negativeMarks: attempt.negativeMarks,
        correctCount: attempt.correctCount,
        incorrectCount: attempt.incorrectCount,
        skippedCount: attempt.skippedCount,
        totalQuestions: attempt.totalQuestions,
        accuracy: attempt.accuracy,
        timeTaken: attempt.timeTaken,
        sectionBreakdown: attempt.sectionBreakdown || [],
        createdAt: attempt.createdAt,
      },
      review,
    });
  } catch (error) {
    return next(error);
  }
};

const getWrittenHistory = async (req, res, next) => {
  try {
    const attempts = await WrittenAttempt.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .select(
        "_id mockKey mockSource examType mockTitle score maxScore accuracy correctCount incorrectCount skippedCount totalQuestions timeTaken createdAt"
      );
    return res.json({ attempts: attempts.slice(0, 50) });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getWrittenMocks,
  getWrittenMockPaper,
  submitWrittenMock,
  getWrittenReport,
  getWrittenHistory,
};
