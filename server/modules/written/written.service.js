const mongoose = require("mongoose");
const WrittenMock = require("../../models/WrittenMock");
const WrittenAttempt = require("../../models/WrittenAttempt");
const BatchAssignment = require("../../models/BatchAssignment");
const {
  CURATED_WRITTEN_MOCKS,
  getCuratedMockByKey,
} = require("../../data/writtenMocks");

/**
 * Resolve a mock paper by mockKey:
 * - Curated keys: "cds-mock-1", "afcat-mock-2", "icg-mock-3", etc.
 * - Custom academy keys: "custom:<ObjectId>"
 */
async function resolveMockPaper(mockKey, user) {
  const key = String(mockKey || "").trim();
  if (!key) return null;

  const curated = getCuratedMockByKey(key);
  if (curated) {
    return {
      mockKey: curated.mockKey,
      mockSource: "curated",
      examType: curated.examType,
      title: curated.title,
      description: curated.description,
      durationMinutes: curated.durationMinutes,
      positiveMarks: curated.positiveMarks,
      negativeMarks: curated.negativeMarks,
      questions: curated.questions,
    };
  }

  if (key.startsWith("custom:")) {
    const rawId = key.slice("custom:".length);
    if (!mongoose.Types.ObjectId.isValid(rawId)) return null;

    const customMock = await WrittenMock.findById(rawId);
    if (!customMock || customMock.isPublished === false) return null;

    // Access check: user must belong to the same academy (as student or mentor/owner)
    const userAcademyId = user?.academyId ? String(user.academyId) : null;
    if (!userAcademyId || userAcademyId !== String(customMock.academy)) {
      const err = new Error("This custom exam is restricted to its academy batch.");
      err.status = 403;
      throw err;
    }

    return {
      mockKey: `custom:${customMock._id}`,
      mockSource: "custom",
      examType: customMock.examType || "CUSTOM",
      title: customMock.title,
      description: customMock.description || "",
      durationMinutes: customMock.durationMinutes,
      positiveMarks: customMock.positiveMarks,
      negativeMarks: customMock.negativeMarks,
      questions: (customMock.questions || []).map((q) => ({
        id: q.id,
        section: q.section || "General",
        question: q.question,
        options: Array.isArray(q.options) ? [...q.options] : [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || "",
      })),
    };
  }

  return null;
}

function stripAnswerKeys(paper) {
  return {
    mockKey: paper.mockKey,
    mockSource: paper.mockSource,
    examType: paper.examType,
    title: paper.title,
    description: paper.description,
    durationMinutes: paper.durationMinutes,
    positiveMarks: paper.positiveMarks,
    negativeMarks: paper.negativeMarks,
    totalQuestions: paper.questions.length,
    sections: [...new Set(paper.questions.map((q) => q.section))],
    questions: paper.questions.map((q) => ({
      id: q.id,
      section: q.section,
      question: q.question,
      options: q.options,
    })),
  };
}

function gradeWrittenPaper(paper, submittedAnswers = []) {
  const answerMap = new Map();
  for (const item of submittedAnswers) {
    if (!item || typeof item.questionId !== "string") continue;
    answerMap.set(item.questionId, String(item.selectedAnswer || "").trim());
  }

  const pos = Number(paper.positiveMarks) || 1;
  const neg = Number(paper.negativeMarks) || 0;

  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;

  const sectionStats = new Map();
  const responses = [];

  for (const q of paper.questions) {
    const selected = answerMap.get(q.id) || "";
    const isSkipped = !selected;
    const isCorrect = !isSkipped && selected === q.correctAnswer;

    if (isSkipped) {
      skippedCount++;
    } else if (isCorrect) {
      correctCount++;
    } else {
      incorrectCount++;
    }

    const sec = q.section || "General";
    if (!sectionStats.has(sec)) {
      sectionStats.set(sec, { section: sec, correct: 0, incorrect: 0, skipped: 0, total: 0 });
    }
    const bucket = sectionStats.get(sec);
    bucket.total++;
    if (isSkipped) bucket.skipped++;
    else if (isCorrect) bucket.correct++;
    else bucket.incorrect++;

    responses.push({
      questionId: q.id,
      section: sec,
      selectedAnswer: selected,
      correctAnswer: q.correctAnswer,
      isCorrect,
      isSkipped,
    });
  }

  const totalQuestions = paper.questions.length;
  const rawScore = correctCount * pos - incorrectCount * neg;
  const score = Math.round(rawScore * 100) / 100;
  const maxScore = Math.round(totalQuestions * pos * 100) / 100;
  const accuracy =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 1000) / 10 : 0;

  const sectionBreakdown = Array.from(sectionStats.values()).map((s) => ({
    ...s,
    accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 1000) / 10 : 0,
  }));

  return {
    score,
    maxScore,
    positiveMarks: pos,
    negativeMarks: neg,
    correctCount,
    incorrectCount,
    skippedCount,
    totalQuestions,
    accuracy,
    sectionBreakdown,
    responses,
  };
}

async function listAvailableMocksForUser(user, examTypeFilter = "ALL") {
  const attempts = await WrittenAttempt.find({ user: user._id }).sort({ createdAt: -1 });
  const statsByKey = new Map();
  for (const a of attempts) {
    const existing = statsByKey.get(a.mockKey);
    if (!existing) {
      statsByKey.set(a.mockKey, {
        attemptsCount: 1,
        bestAccuracy: Number(a.accuracy) || 0,
        bestScore: Number(a.score) || 0,
        latestAttemptId: String(a._id),
        lastAttemptAt: a.createdAt,
      });
    } else {
      existing.attemptsCount++;
      if ((Number(a.accuracy) || 0) > existing.bestAccuracy) {
        existing.bestAccuracy = Number(a.accuracy) || 0;
      }
      if ((Number(a.score) || 0) > existing.bestScore) {
        existing.bestScore = Number(a.score) || 0;
      }
    }
  }

  // Fetch live batch assignments if the student belongs to a batch
  const liveAssignmentByKey = new Map();
  const customAssignedMocks = [];
  if (user.batchId) {
    const liveAssignments = await BatchAssignment.find({
      batch: user.batchId,
      isLive: true,
    }).sort({ createdAt: -1 });

    for (const asgn of liveAssignments) {
      liveAssignmentByKey.set(asgn.mockKey, asgn);
      if (asgn.mockSource === "custom" && asgn.mockKey.startsWith("custom:")) {
        const rawId = asgn.mockKey.slice("custom:".length);
        if (mongoose.Types.ObjectId.isValid(rawId)) {
          const customDoc = await WrittenMock.findById(rawId);
          if (customDoc && customDoc.isPublished !== false) {
            customAssignedMocks.push({ doc: customDoc, assignment: asgn });
          }
        }
      }
    }
  }

  const filterUpper = String(examTypeFilter || "ALL").toUpperCase();

  const curatedList = CURATED_WRITTEN_MOCKS.filter(
    (m) => filterUpper === "ALL" || m.examType === filterUpper
  ).map((m) => {
    const st = statsByKey.get(m.mockKey) || null;
    const liveAsgn = liveAssignmentByKey.get(m.mockKey) || null;
    return {
      mockKey: m.mockKey,
      mockSource: "curated",
      examType: m.examType,
      title: m.title,
      description: m.description,
      durationMinutes: m.durationMinutes,
      positiveMarks: m.positiveMarks,
      negativeMarks: m.negativeMarks,
      totalQuestions: m.questions.length,
      sections: [...new Set(m.questions.map((q) => q.section))],
      isAssignedLive: Boolean(liveAsgn),
      dueDate: liveAsgn?.dueDate || null,
      instructions: liveAsgn?.instructions || "",
      completed: Boolean(st),
      attemptsCount: st?.attemptsCount || 0,
      bestAccuracy: st?.bestAccuracy ?? null,
      bestScore: st?.bestScore ?? null,
      latestAttemptId: st?.latestAttemptId || null,
      lastAttemptAt: st?.lastAttemptAt || null,
    };
  });

  const customList = customAssignedMocks
    .filter(
      ({ doc }) =>
        filterUpper === "ALL" ||
        String(doc.examType || "CUSTOM").toUpperCase() === filterUpper
    )
    .map(({ doc, assignment }) => {
      const mockKey = `custom:${doc._id}`;
      const st = statsByKey.get(mockKey) || null;
      return {
        mockKey,
        mockSource: "custom",
        examType: doc.examType || "CUSTOM",
        title: doc.title,
        description: doc.description || "Academy-authored custom mock exam",
        durationMinutes: doc.durationMinutes,
        positiveMarks: doc.positiveMarks,
        negativeMarks: doc.negativeMarks,
        totalQuestions: (doc.questions || []).length,
        sections: [...new Set((doc.questions || []).map((q) => q.section || "General"))],
        isAssignedLive: true,
        dueDate: assignment.dueDate || null,
        instructions: assignment.instructions || "",
        completed: Boolean(st),
        attemptsCount: st?.attemptsCount || 0,
        bestAccuracy: st?.bestAccuracy ?? null,
        bestScore: st?.bestScore ?? null,
        latestAttemptId: st?.latestAttemptId || null,
        lastAttemptAt: st?.lastAttemptAt || null,
      };
    });

  // Also include academy's own custom mocks if the user is a mentor (so mentors can preview/test them)
  if (user.academyId && (user.role === "mentor" || user.role === "admin")) {
    const existingKeys = new Set(customList.map((c) => c.mockKey));
    const academyMocks = await WrittenMock.find({ academy: user.academyId }).sort({
      createdAt: -1,
    });
    for (const doc of academyMocks) {
      const mockKey = `custom:${doc._id}`;
      if (existingKeys.has(mockKey)) continue;
      if (
        filterUpper !== "ALL" &&
        String(doc.examType || "CUSTOM").toUpperCase() !== filterUpper
      ) {
        continue;
      }
      const st = statsByKey.get(mockKey) || null;
      customList.push({
        mockKey,
        mockSource: "custom",
        examType: doc.examType || "CUSTOM",
        title: doc.title,
        description: doc.description || "Academy-authored custom mock exam",
        durationMinutes: doc.durationMinutes,
        positiveMarks: doc.positiveMarks,
        negativeMarks: doc.negativeMarks,
        totalQuestions: (doc.questions || []).length,
        sections: [...new Set((doc.questions || []).map((q) => q.section || "General"))],
        isAssignedLive: false,
        dueDate: null,
        instructions: "",
        completed: Boolean(st),
        attemptsCount: st?.attemptsCount || 0,
        bestAccuracy: st?.bestAccuracy ?? null,
        bestScore: st?.bestScore ?? null,
        latestAttemptId: st?.latestAttemptId || null,
        lastAttemptAt: st?.lastAttemptAt || null,
      });
    }
  }

  return [...customList, ...curatedList];
}

module.exports = {
  resolveMockPaper,
  stripAnswerKeys,
  gradeWrittenPaper,
  listAvailableMocksForUser,
};
