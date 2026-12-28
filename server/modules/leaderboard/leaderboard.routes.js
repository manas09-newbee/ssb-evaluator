const express = require("express");
const router = express.Router();
const { fetchLeaderboard } = require("./leaderboard.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");

router.use(protect, authRouteLimiter);

router.get("/", fetchLeaderboard);

module.exports = router;
