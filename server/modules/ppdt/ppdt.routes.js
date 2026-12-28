const express = require("express");
const router = express.Router();
const {
  ocrStory,
  evaluateStory,
  getPpdtHistory,
  getPpdtImages,
} = require("./ppdt.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");
const { limitPPDTUsage } = require("../../middleware/usageLimiter");

router.get("/images", getPpdtImages);
router.get("/history", protect, authRouteLimiter, getPpdtHistory);
router.post("/ocr", protect, authRouteLimiter, limitPPDTUsage, ocrStory);
router.post("/evaluate", protect, authRouteLimiter, limitPPDTUsage, evaluateStory);

module.exports = router;