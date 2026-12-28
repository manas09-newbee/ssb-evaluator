const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const ppdtServices = require("./ppdt.services");
const PPDTReport = require("../../models/PPDTReport");
const PIQ = require("../../models/PIQ");
const User = require("../../models/User");
const { isDatabaseError } = require("../../middleware/authentication");

async function claimNextAttemptNumber(userId) {
  const latestReport = await PPDTReport.findOne({ user: userId })
    .sort({ attemptNumber: -1 })
    .select("attemptNumber");
  const maxExistingAttempt = Number(latestReport?.attemptNumber) || 0;

  if (maxExistingAttempt > 0) {
    await User.findOneAndUpdate(
      {
        _id: userId,
        $or: [
          { ppdtAttemptSeq: { $exists: false } },
          { ppdtAttemptSeq: null },
          { ppdtAttemptSeq: { $lt: maxExistingAttempt } },
        ],
      },
      { $set: { ppdtAttemptSeq: maxExistingAttempt } }
    );
  }

  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $inc: { ppdtAttemptSeq: 1 } },
    { returnDocument: "after" }
  );

  if (updatedUser && Number.isInteger(updatedUser.ppdtAttemptSeq)) {
    return updatedUser.ppdtAttemptSeq;
  }

  return maxExistingAttempt + 1;
}

const ocrStory = async (req, res, next) => {
  try {
    const parsed = ppdtServices.ppdtOcrRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        code: "INVALID_IMAGE",
        message: parsed.error.issues[0]?.message || "Handwritten story image is required.",
      });
    }

    const { image, pictureId } = parsed.data;
    const result = await ppdtServices.extractHandwritingOcr(image, {
      userId: req.user?._id,
      pictureId: pictureId || "unknown_picture",
    });

    return res.status(200).json(result);
  } catch (error) {
    if (isDatabaseError(error)) return next(error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        code: error.code || "PPDT_OCR_ERROR",
        message: error.message,
      });
    }

    if (error.code === "AI_UNCONFIGURED") {
      return res.status(503).json({
        code: "AI_UNCONFIGURED",
        message: "AI OCR service is not configured on the server.",
      });
    }

    console.error("[PPDT OCR Error]:", error.message);
    return res.status(502).json({
      code: "AI_EVALUATION_FAILED",
      message: "Failed to transcribe the handwritten story. Please ensure clear lighting and try again.",
    });
  }
};

const evaluateStory = async (req, res, next) => {
  try {
    const parsed = ppdtServices.ppdtRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid PPDT submission payload.",
      });
    }

    const { image, transcription, handwritingScore, piqId, pictureId } = parsed.data;
    const effectiveUserId = req.user?._id;
    let effectivePiqId = piqId || null;

    if (effectivePiqId) {
      if (!mongoose.isValidObjectId(effectivePiqId)) {
        return res.status(400).json({ message: "Invalid PIQ reference ID." });
      }
      const piqDoc = await PIQ.findById(effectivePiqId);
      if (!piqDoc) {
        return res.status(404).json({ message: "Referenced PIQ document not found." });
      }
      if (String(piqDoc.user) !== String(effectiveUserId)) {
        return res.status(403).json({ message: "Not authorized to access this PIQ." });
      }
    } else if (effectiveUserId) {
      const activePiq = await PIQ.findOne({
        user: effectiveUserId,
        status: "active",
      }).sort({ createdAt: -1 });
      if (activePiq) {
        effectivePiqId = activePiq._id;
      }
    }

    // Fast Stage-2 text grading when transcription is supplied, or single-shot image OCR+grading
    const result =
      transcription && !image
        ? await ppdtServices.gradeTranscribedStory(transcription, handwritingScore, {
            userId: effectiveUserId,
            pictureId: pictureId || "unknown_picture",
          })
        : await ppdtServices.evaluateHandwrittenStory(image, {
            userId: effectiveUserId,
            pictureId: pictureId || "unknown_picture",
          });

    let reportDoc = null;
    for (let retry = 0; retry < 5; retry++) {
      const attemptNumber = await claimNextAttemptNumber(effectiveUserId);
      try {
        reportDoc = await PPDTReport.create({
          user: effectiveUserId,
          piq: effectivePiqId,
          extractedText: result.transcription,
          handwrittenStory: result.transcription,
          handwritingScore: result.handwritingScore,
          grammarScore: result.grammarScore,
          storyScore: result.storyScore,
          positiveIndicators: result.positiveIndicators || [],
          negativeIndicators: result.negativeIndicators || [],
          strengths: result.strengths || [],
          weaknesses: result.weaknesses || [],
          recommendations: result.recommendations || [],
          evaluation: {
            aiEvaluation: result.officerLikeQualities || "Evaluation complete",
            narration: result.narration || "",
            imagination: result.imagination || "",
            positivity: result.positivity || "",
            officerLikeQualities: result.officerLikeQualities || "",
            recommendations: (result.recommendations || []).join(" "),
          },
          olqScores: result.olqScores,
          provider: result.provider || null,
          pictureId: pictureId || "unknown_picture",
          attemptNumber,
        });
        break;
      } catch (createErr) {
        if (createErr.code === 11000 && retry < 4) {
          continue;
        }
        throw createErr;
      }
    }

    return res.status(201).json({
      reportId: reportDoc._id,
      attemptNumber: reportDoc.attemptNumber,
      pictureId: reportDoc.pictureId,
      provider: result.provider,
      transcription: result.transcription,
      handwritingScore: result.handwritingScore,
      grammarScore: result.grammarScore,
      storyScore: result.storyScore,
      narration: result.narration,
      imagination: result.imagination,
      positivity: result.positivity,
      officerLikeQualities: result.officerLikeQualities,
      positiveIndicators: result.positiveIndicators,
      negativeIndicators: result.negativeIndicators,
      strengths: result.strengths,
      weaknesses: result.weaknesses,
      recommendations: result.recommendations,
      olqScores: result.olqScores,
    });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        code: error.code || "PPDT_VALIDATION_ERROR",
        message: error.message,
      });
    }

    if (error.code === "AI_UNCONFIGURED") {
      return res.status(503).json({
        code: "AI_UNCONFIGURED",
        message: "AI evaluation service is not configured on the server.",
      });
    }

    if (error.code === "AI_EVALUATION_FAILED") {
      return res.status(502).json({
        code: "AI_EVALUATION_FAILED",
        message: "AI evaluation failed to process the handwritten story. Please try again.",
      });
    }

    console.error("[PPDT Controller Error]:", error.message);
    return res.status(500).json({
      message: "Failed to process PPDT evaluation.",
    });
  }
};

const getPpdtHistory = async (req, res, next) => {
  try {
    const reports = await PPDTReport.find({ user: req.user._id }).sort({ createdAt: -1 });
    return res.json({ reports });
  } catch (error) {
    if (isDatabaseError(error)) return next(error);
    console.error("[PPDT History Error]:", error.message);
    return res.status(500).json({ message: "Failed to load PPDT history." });
  }
};

const getPpdtImages = (req, res) => {
  const dirPath = path.join(__dirname, "../../public/ppdt_images");
  const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");

  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }

    const files = fs.readdirSync(dirPath).sort();
    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

    const images = files
      .filter((file) => imageExtensions.has(path.extname(file).toLowerCase()))
      .map((file, index) => {
        const baseName = path.basename(file, path.extname(file));
        const formattedTitle = baseName
          .replace(/[_-]/g, " ")
          .replace(/\b\w/g, (char) => char.toUpperCase());

        return {
          id: `local_${index + 1}`,
          title: `Scenario: ${formattedTitle}`,
          url: `${baseUrl}/ppdt_images/${file}`,
          description: `SSB Practice Scenario (${file})`,
        };
      });

    return res.json(images);
  } catch (error) {
    console.error("Failed to read PPDT directory:", error.message);
    return res.status(500).json({ message: "Failed to load PPDT scenario cards." });
  }
};

module.exports = {
  ocrStory,
  evaluateStory,
  getPpdtHistory,
  getPpdtImages,
};