const interviewService = require("./interview.service");
const sessions = require("./sessionStore");
const { transcribeWithGroq } = require("../../services/groqService");
const { generateInterviewReport } = require("./report.service");
const { getNextQuestion } = require("./stage.service");
const Interview = require("../../models/Interview");
const { isDatabaseError } = require("../../middleware/authentication");

const inFlightAnswerLocks = new Set();
const inFlightEndPromises = new Map();

const formatStoredReport = (doc) => {
  if (!doc || !doc.evaluation) return null;
  if (doc.evaluation.evaluationUnavailable) {
    return {
      unavailable: true,
      message: doc.evaluation.unavailableReason || "AI evaluation was unavailable.",
    };
  }
  const olq = doc.evaluation.olqScores || {};
  return {
    overallScore: doc.evaluation.overallScore,
    communication: olq.communication,
    reasoning: olq.reasoning,
    leadership: olq.leadership,
    socialAdaptability: olq.socialAdaptability,
    effectiveIntelligence: olq.effectiveIntelligence,
    initiative: olq.initiative,
    responsibility: olq.responsibility,
    courage: olq.courage,
    selfConfidence: olq.selfConfidence,
    strengths: doc.evaluation.strengths || [],
    weaknesses: doc.evaluation.weaknesses || [],
    contradictions: doc.evaluation.contradictionsSummary || [],
    recommendationSummary: doc.evaluation.overallFeedback || "",
    provider: doc.evaluation.provider || null,
  };
};

const startInterview = async (req, res, next) => {
  try {
    const { piq } = req.body || {};
    const data = await interviewService.startInterviewSession(piq, req.user?._id);
    res.status(201).json(data);
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("[Start Interview Error]:", error.message);
    res.status(500).json({ message: "Failed to start interview." });
  }
};

const getActiveSession = async (req, res, next) => {
  try {
    const activeDoc = await Interview.findOne({
      user: req.user._id,
      status: "ongoing",
      $or: [{ expiresAt: { $gt: new Date() } }, { expiresAt: null }],
    }).sort({ lastActivityAt: -1, updatedAt: -1 });

    if (!activeDoc) {
      return res.json({ hasActiveSession: false, session: null });
    }

    res.json({
      hasActiveSession: true,
      session: {
        sessionId: activeDoc.sessionId,
        status: activeDoc.status,
        currentQuestion: activeDoc.currentQuestion,
        stage: activeDoc.stage,
        historyCount: (activeDoc.transcript || []).length,
        startedAt: activeDoc.startedAt,
        lastActivityAt: activeDoc.lastActivityAt,
        responseMetrics: activeDoc.responseMetrics,
        piqName: activeDoc.piqSnapshot?.name || "",
      },
    });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    console.error("[Get Active Session Error]:", error.message);
    res.status(500).json({ message: "Failed to check active interview session." });
  }
};

const getSessionState = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const doc = await interviewService.loadAuthorizedInterview(sessionId, req.user._id);

    if (doc.status === "ongoing") {
      interviewService.syncCacheFromDoc(doc);
    }

    res.json({
      sessionId: doc.sessionId,
      status: doc.status,
      currentQuestion: doc.currentQuestion,
      stage: doc.stage,
      transcript: doc.transcript || [],
      responseMetrics: doc.responseMetrics || {
        averageAnswerLength: 0,
        totalQuestionsAnswered: (doc.transcript || []).length,
        totalInterviewDuration: doc.durationSeconds || 0,
      },
      contradictionNotes: (doc.contradictions || []).map((c) => ({
        atQuestion: c.atQuestion || 0,
        findings: c.finding || "",
      })),
      report: doc.status === "completed" ? formatStoredReport(doc) : null,
      piq: doc.piqSnapshot || {},
      startedAt: doc.startedAt,
      lastActivityAt: doc.lastActivityAt,
      completedAt: doc.completedAt || null,
    });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("[Get Session State Error]:", error.message);
    res.status(500).json({ message: "Failed to load interview session." });
  }
};

const getInterviewHistoryList = async (req, res, next) => {
  try {
    const interviews = await Interview.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .select("-questionBank -piqSnapshot");

    res.json({
      interviews: interviews.map((inv) => ({
        id: inv._id,
        sessionId: inv.sessionId,
        status: inv.status,
        stage: inv.stage,
        questionsAnswered: (inv.transcript || []).length,
        durationSeconds: inv.durationSeconds || 0,
        startedAt: inv.startedAt,
        completedAt: inv.completedAt || null,
        evaluation: inv.evaluation || null,
      })),
    });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    console.error("[Get Interview History List Error]:", error.message);
    res.status(500).json({ message: "Failed to load interview history." });
  }
};

const submitAnswer = async (req, res, next) => {
  let lockSessionId = null;
  try {
    const { sessionId, answer } = req.body || {};
    if (!answer || typeof answer !== "string" || !answer.trim()) {
      return res.status(400).json({ message: "Answer is required." });
    }

    if (sessionId && inFlightAnswerLocks.has(sessionId)) {
      return res.status(409).json({
        code: "ANSWER_IN_PROGRESS",
        message: "Your previous answer is still being processed. Please wait a moment.",
      });
    }

    if (sessionId) {
      inFlightAnswerLocks.add(sessionId);
      lockSessionId = sessionId;
    }

    const cleanAnswer = answer.trim();
    const doc = await interviewService.loadAuthorizedInterview(sessionId, req.user._id);

    if (doc.status !== "ongoing") {
      return res.status(400).json({
        code: "SESSION_COMPLETED",
        message: "This interview session is already completed.",
      });
    }

    const currentStage = doc.stage || "introduction";
    const questionNumber = (doc.transcript || []).length + 1;

    doc.transcript.push({
      question: doc.currentQuestion,
      answer: cleanAnswer,
      stage: currentStage,
      timestamp: new Date(),
      answerLength: cleanAnswer.length,
      questionNumber,
    });

    const totalQuestions = doc.transcript.length;
    const totalLength = doc.transcript.reduce((sum, h) => sum + (h.answerLength || 0), 0);
    const startedMs = doc.startedAt ? new Date(doc.startedAt).getTime() : Date.now();
    const elapsedSeconds = Math.max(0, Math.round((Date.now() - startedMs) / 1000));

    doc.responseMetrics = {
      totalQuestionsAnswered: totalQuestions,
      averageAnswerLength: totalQuestions > 0 ? Math.round(totalLength / totalQuestions) : 0,
      totalInterviewDuration: elapsedSeconds,
    };

    let nextQuestion = null;
    let isDeepDive = false;

    // Run background contradiction & deep-dive analysis every 2 answers
    if (totalQuestions > 0 && totalQuestions % 2 === 0) {
      const analysis = await interviewService.analyzeContradictionsAndGenerateQuestion(
        doc.piqSnapshot,
        doc.transcript,
        doc.sessionId
      );
      if (analysis && analysis.deepDiveQuestion) {
        nextQuestion = analysis.deepDiveQuestion;
        isDeepDive = true;
        doc.followUpQuestions.push(nextQuestion);
        if (analysis.findings) {
          doc.contradictions.push({
            atQuestion: totalQuestions,
            question: `Question Verification #${totalQuestions}`,
            finding: analysis.findings,
            severity: analysis.contradictionDetected ? "high" : "medium",
            timestamp: new Date(),
          });
        }
      }
    }

    if (!nextQuestion) {
      const stageState = {
        stage: doc.stage,
        stageIndex: doc.stageIndex ?? 0,
        questionIndex: doc.questionIndex ?? 0,
        questionBank: doc.questionBank || {},
      };
      nextQuestion = getNextQuestion(stageState);
      doc.stage = stageState.stage;
      doc.stageIndex = stageState.stageIndex;
      doc.questionIndex = stageState.questionIndex;
    }

    const now = new Date();
    doc.lastActivityAt = now;
    doc.expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    if (!nextQuestion) {
      doc.currentQuestion = "Interview blueprint completed. Compile final report to conclude.";
      await doc.save();
      interviewService.syncCacheFromDoc(doc);

      return res.json({
        interviewCompleted: true,
        responseMetrics: doc.responseMetrics,
        historyCount: totalQuestions,
      });
    }

    doc.currentQuestion = nextQuestion;
    doc.askedQuestions.push(nextQuestion);
    await doc.save();
    interviewService.syncCacheFromDoc(doc);

    res.json({
      nextQuestion,
      stage: isDeepDive ? "dynamic_deep_dive" : doc.stage,
      historyCount: totalQuestions,
      responseMetrics: doc.responseMetrics,
    });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("[Submit Answer Error]:", error.message);
    res.status(500).json({ message: "Failed to process answer." });
  } finally {
    if (lockSessionId) {
      inFlightAnswerLocks.delete(lockSessionId);
    }
  }
};

const getHistory = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const doc = await interviewService.loadAuthorizedInterview(sessionId, req.user._id);
    res.json(doc.transcript || []);
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("[Get History Error]:", error.message);
    res.status(500).json({ message: "Failed to load interview transcript." });
  }
};

const executeFinalizeInterview = async (sessionId, userId) => {
  const doc = await interviewService.loadAuthorizedInterview(sessionId, userId);

  // Idempotent return if already completed with stored report
  if (doc.status === "completed" && doc.evaluation) {
    const storedReport = formatStoredReport(doc);
    return {
      report: storedReport?.unavailable ? null : storedReport,
      evaluationUnavailable: Boolean(storedReport?.unavailable),
      message: storedReport?.unavailable ? storedReport.message : undefined,
      responseMetrics: doc.responseMetrics,
      contradictionNotes: (doc.contradictions || []).map((c) => ({
        atQuestion: c.atQuestion || 0,
        findings: c.finding || "",
      })),
    };
  }

  const startedMs = doc.startedAt ? new Date(doc.startedAt).getTime() : Date.now();
  const durationSeconds = Math.max(0, Math.round((Date.now() - startedMs) / 1000));
  doc.durationSeconds = durationSeconds;
  doc.completedAt = new Date();
  doc.lastActivityAt = doc.completedAt;

  if (doc.responseMetrics) {
    doc.responseMetrics.totalInterviewDuration = durationSeconds;
  }

  let report = null;
  let evaluationUnavailable = false;
  let unavailableMessage = "";

  try {
    report = await generateInterviewReport(doc.transcript || [], sessionId);
    doc.evaluation = {
      overallFeedback: report.recommendationSummary,
      overallScore: report.overallScore,
      evaluationUnavailable: false,
      unavailableReason: "",
      provider: report.provider || null,
      strengths: report.strengths || [],
      weaknesses: report.weaknesses || [],
      contradictionsSummary: report.contradictions || [],
      olqScores: {
        communication: report.communication,
        reasoning: report.reasoning,
        leadership: report.leadership,
        socialAdaptability: report.socialAdaptability,
        effectiveIntelligence: report.effectiveIntelligence,
        initiative: report.initiative,
        responsibility: report.responsibility,
        courage: report.courage,
        selfConfidence: report.selfConfidence,
      },
    };
  } catch (aiErr) {
    evaluationUnavailable = true;
    unavailableMessage =
      aiErr.code === "EMPTY_TRANSCRIPT"
        ? aiErr.message
        : aiErr.code === "AI_OVERLOADED"
        ? "AI evaluation service is currently busy. Your interview transcript has been saved."
        : "AI evaluation is currently unavailable. Your interview transcript has been saved.";
    doc.evaluation = {
      overallFeedback: "",
      overallScore: null,
      evaluationUnavailable: true,
      unavailableReason: unavailableMessage,
      provider: null,
      strengths: [],
      weaknesses: [],
      contradictionsSummary: [],
      olqScores: {
        communication: null,
        reasoning: null,
        leadership: null,
        socialAdaptability: null,
        effectiveIntelligence: null,
        initiative: null,
        responsibility: null,
        courage: null,
        selfConfidence: null,
      },
    };
  }

  // Save final report/evaluation state BEFORE marking session complete and removing TTL
  doc.status = "completed";
  doc.expiresAt = undefined;
  await Interview.findByIdAndUpdate(doc._id, {
    $set: {
      status: "completed",
      completedAt: doc.completedAt,
      lastActivityAt: doc.lastActivityAt,
      durationSeconds: doc.durationSeconds,
      responseMetrics: doc.responseMetrics,
      evaluation: doc.evaluation,
    },
    $unset: { expiresAt: 1 },
  });

  sessions.delete(sessionId);

  const contradictionNotes = (doc.contradictions || []).map((c) => ({
    atQuestion: c.atQuestion || 0,
    findings: c.finding || "",
  }));

  return {
    report,
    evaluationUnavailable,
    message: evaluationUnavailable ? unavailableMessage : undefined,
    responseMetrics: doc.responseMetrics,
    contradictionNotes,
  };
};

const endInterview = async (req, res, next) => {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId || typeof sessionId !== "string") {
      return res.status(400).json({ message: "Valid sessionId is required." });
    }

    const endKey = `${req.user._id}:${sessionId}`;
    let pending = inFlightEndPromises.get(endKey);
    if (!pending) {
      pending = executeFinalizeInterview(sessionId, req.user._id).finally(() => {
        if (inFlightEndPromises.get(endKey) === pending) {
          inFlightEndPromises.delete(endKey);
        }
      });
      inFlightEndPromises.set(endKey, pending);
    }

    const payload = await pending;
    return res.json(payload);
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("[End Interview Error]:", error.message);
    res.status(500).json({ message: "Failed to end interview and save report." });
  }
};

const transcribeAnswer = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No audio file received." });
    }

    const transcript = await transcribeWithGroq(
      req.file.buffer,
      req.file.originalname || "answer.webm",
      { timeoutMs: 20000 }
    );

    if (!transcript || !transcript.trim()) {
      return res.status(422).json({
        message: "No speech could be detected in the audio.",
      });
    }

    res.json({ transcript: transcript.trim() });
  } catch (error) {
    if (error.code === "GROQ_UNCONFIGURED") {
      return res.status(503).json({
        code: "TRANSCRIPTION_UNCONFIGURED",
        message: "Audio transcription service is not configured.",
      });
    }
    if (error.code === "AI_OVERLOADED") {
      return res.status(503).json({
        code: "AI_OVERLOADED",
        message: "Audio transcription service is busy. Please retry shortly.",
      });
    }
    if (error.code === "AI_TIMEOUT") {
      return res.status(504).json({
        code: "AI_TIMEOUT",
        message: "Audio transcription timed out. Please try a shorter recording.",
      });
    }
    console.error("[Transcription Controller Error]:", error.message);
    res.status(502).json({ message: "Audio transcription failed." });
  }
};

module.exports = {
  startInterview,
  getActiveSession,
  getSessionState,
  getInterviewHistoryList,
  submitAnswer,
  getHistory,
  endInterview,
  transcribeAnswer,
};