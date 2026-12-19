const express = require("express");
const {
  generatePreparation,
  listPreparations,
  getLatestPreparation,
  getPreparation,
  saveAnswer,
  reviewAnswer,
  regeneratePreparation,
} = require("./answerStudio.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");
const {
  limitAnswerStudioGeneration,
  limitAnswerStudioReview,
} = require("../../middleware/usageLimiter");

const router = express.Router();

router.use(protect);
router.use(authRouteLimiter);

router.post("/generate", limitAnswerStudioGeneration, generatePreparation);
router.get("/latest", getLatestPreparation);
router.get("/", listPreparations);
router.get("/:id", getPreparation);
router.patch("/:id/answers/:questionId", saveAnswer);
router.post("/:id/review/:questionId", limitAnswerStudioReview, reviewAnswer);
router.post("/:id/regenerate", limitAnswerStudioGeneration, regeneratePreparation);

module.exports = router;
