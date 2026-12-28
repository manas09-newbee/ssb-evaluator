const express = require("express");
const router = express.Router();
const {
  getOirMocks,
  getOirMockQuestions,
  getOirQuestions,
  submitOirTest,
  getOirStats,
  getOirReportDetails,
} = require("./oir.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");

router.use(protect, authRouteLimiter);

router.get("/mocks", getOirMocks);
router.get("/mocks/:mockId", getOirMockQuestions);
router.get("/questions", getOirQuestions);
router.post("/submit", submitOirTest);
router.get("/stats", getOirStats);
router.get("/report/:id", getOirReportDetails);

module.exports = router;