const express = require("express");

const {
  startInterview,
  submitAnswer,
  getHistory,
  endInterview,
  transcribeAnswer,
} = require("./interview.controller");

const { protect } = require("../../middleware/authentication");
const { limitInterviewUsage } = require("../../middleware/usageLimiter");

const multer = require("multer");

const upload = multer({
  storage: multer.memoryStorage(),
});

const router = express.Router();

router.use(protect);

router.post("/start", limitInterviewUsage, startInterview);
router.get("/history/:sessionId", getHistory);
router.post("/answer", limitInterviewUsage, submitAnswer);

router.post(
  "/transcribe",
  upload.single("audio"),
  transcribeAnswer
);

router.post("/end", endInterview);

module.exports = router;