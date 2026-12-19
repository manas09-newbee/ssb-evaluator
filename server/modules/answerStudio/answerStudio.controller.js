const answerStudioService = require("./answerStudio.service");
const { isDatabaseError } = require("../../middleware/authentication");

function handleServiceError(error, res, next, fallbackMessage) {
  if (isDatabaseError(error)) return next(error);

  if (error.statusCode) {
    return res.status(error.statusCode).json({
      code: error.code || "ANSWER_STUDIO_ERROR",
      message: error.message,
    });
  }

  if (error.code === "AI_UNCONFIGURED") {
    return res.status(503).json({
      code: "AI_UNCONFIGURED",
      message: "AI preparation service is not configured on the server.",
    });
  }

  if (error.code === "AI_OVERLOADED") {
    return res.status(503).json({
      code: "AI_OVERLOADED",
      message: "AI service is currently busy. Your saved PIQ and drafts are safe — please retry shortly.",
    });
  }

  if (error.code === "AI_TIMEOUT") {
    return res.status(504).json({
      code: "AI_TIMEOUT",
      message: "AI request timed out. Your saved PIQ and drafts are safe — please retry.",
      ...(error.diagnostics ? { diagnostics: error.diagnostics } : {}),
    });
  }

  if (error.code === "AI_TRUNCATED") {
    return res.status(502).json({
      code: "AI_TRUNCATED",
      message: "AI response was truncated before completing. Your saved PIQ and drafts are safe — please retry.",
      ...(error.diagnostics ? { diagnostics: error.diagnostics } : {}),
    });
  }

  if (error.code === "AI_EVALUATION_FAILED") {
    return res.status(502).json({
      code: "AI_EVALUATION_FAILED",
      message: "AI providers could not complete the request. Your data has been preserved.",
      ...(error.diagnostics ? { diagnostics: error.diagnostics } : {}),
    });
  }

  console.error("[Answer Studio Error]:", error.message);
  return res.status(500).json({
    code: "INTERNAL_ERROR",
    message: fallbackMessage,
  });
}

const generatePreparation = async (req, res, next) => {
  try {
    const parsed = answerStudioService.piqPayloadSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        code: "INVALID_PIQ",
        message: parsed.error.issues[0]?.message || "Invalid PIQ submission payload.",
      });
    }

    const result = await answerStudioService.generateOrReusePreparation(
      req.user._id,
      parsed.data.piq,
      {
        forceRegenerate: parsed.data.forceRegenerate,
        generationKey: parsed.data.generationKey,
      }
    );

    return res.status(result.status || 201).json({
      preparation: result.preparation,
      reused: result.reused,
    });
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to generate PIQ Answer Studio preparation.");
  }
};

const listPreparations = async (req, res, next) => {
  try {
    const preparations = await answerStudioService.listPreparations(req.user._id);
    return res.json({ preparations });
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to load preparations.");
  }
};

const getLatestPreparation = async (req, res, next) => {
  try {
    const result = await answerStudioService.getLatestPreparation(req.user._id);
    return res.json(result);
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to load latest preparation.");
  }
};

const getPreparation = async (req, res, next) => {
  try {
    const result = await answerStudioService.getPreparationById(req.params.id, req.user._id);
    return res.json(result);
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to load preparation workspace.");
  }
};

const saveAnswer = async (req, res, next) => {
  try {
    const parsed = answerStudioService.saveAnswerSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        code: "INVALID_ANSWER",
        message: parsed.error.issues[0]?.message || "Invalid answer payload.",
      });
    }

    const result = await answerStudioService.saveCandidateAnswer(
      req.params.id,
      req.params.questionId,
      req.user._id,
      parsed.data
    );

    return res.json(result);
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to save candidate answer.");
  }
};

const reviewAnswer = async (req, res, next) => {
  try {
    const parsed = answerStudioService.reviewRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        code: "INVALID_REVIEW_REQUEST",
        message: parsed.error.issues[0]?.message || "Invalid review request payload.",
      });
    }

    const result = await answerStudioService.reviewAnswer(
      req.params.id,
      req.params.questionId,
      req.user._id,
      parsed.data
    );

    return res.json(result);
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to review candidate answer.");
  }
};

const regeneratePreparation = async (req, res, next) => {
  try {
    const piqOverride = req.body?.piq || null;
    const result = await answerStudioService.regeneratePreparation(
      req.params.id,
      req.user._id,
      piqOverride
    );

    return res.status(result.status || 201).json({
      preparation: result.preparation,
      reused: result.reused,
    });
  } catch (error) {
    return handleServiceError(error, res, next, "Failed to regenerate preparation.");
  }
};

module.exports = {
  generatePreparation,
  listPreparations,
  getLatestPreparation,
  getPreparation,
  saveAnswer,
  reviewAnswer,
  regeneratePreparation,
};
