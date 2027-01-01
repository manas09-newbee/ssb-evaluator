const express = require("express");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");
const {
  getWrittenMocks,
  getWrittenMockPaper,
  submitWrittenMock,
  getWrittenReport,
  getWrittenHistory,
} = require("./written.controller");

const router = express.Router();

router.get("/mocks", protect, authRouteLimiter, getWrittenMocks);
router.get("/mocks/:mockKey", protect, authRouteLimiter, getWrittenMockPaper);
router.post("/submit", protect, authRouteLimiter, submitWrittenMock);
router.get("/report/:attemptId", protect, authRouteLimiter, getWrittenReport);
router.get("/history", protect, authRouteLimiter, getWrittenHistory);

module.exports = router;
