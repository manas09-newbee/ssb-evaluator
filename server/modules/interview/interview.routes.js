const express = require("express");
const multer = require("multer");

const {
  startInterview,
  getActiveSession,
  getSessionState,
  getInterviewHistoryList,
  submitAnswer,
  getHistory,
  endInterview,
  transcribeAnswer,
} = require("./interview.controller");

const { protect } = require("../../middleware/authentication");
const { limitInterviewUsage } = require("../../middleware/usageLimiter");
const { authRouteLimiter } = require("../../middleware/rateLimiter");

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/flac",
  "video/webm",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max audio upload
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const mime = (file.mimetype || "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(mime)) {
      const err = new Error("Unsupported audio format. Please upload WebM, WAV, MP3, M4A, OGG, or FLAC audio.");
      err.statusCode = 400;
      err.code = "UNSUPPORTED_AUDIO_TYPE";
      return cb(err);
    }
    return cb(null, true);
  },
});

const router = express.Router();

router.use(protect);
router.use(authRouteLimiter);

router.post("/start", limitInterviewUsage, startInterview);
router.get("/active", getActiveSession);
router.get("/history", getInterviewHistoryList);
router.get("/session/:sessionId", getSessionState);
router.get("/history/:sessionId", getHistory);
router.post("/answer", limitInterviewUsage, submitAnswer);

router.post(
  "/transcribe",
  limitInterviewUsage,
  upload.single("audio"),
  transcribeAnswer
);

router.post("/end", endInterview);

module.exports = router;