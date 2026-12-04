const express = require("express");
const router = express.Router();
const {
  getOirQuestions,
  submitOirTest,
  getOirStats,
  getOirReportDetails,
} = require("./oir.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");

router.use(protect, authRouteLimiter);

router.get("/questions", getOirQuestions);
router.post("/submit", submitOirTest);
router.get("/stats", getOirStats);
router.get("/report/:id", getOirReportDetails);

module.exports = router;