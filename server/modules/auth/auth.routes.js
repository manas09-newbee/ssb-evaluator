const express = require("express");
const {
  registerUser,
  loginUser,
  googleLogin,
  getCurrentUser,
  getAuthConfig,
  logoutUser,
} = require("./auth.controller");
const { protect } = require("../../middleware/authentication");
const { authLimiter, publicLimiter, authRouteLimiter } = require("../../middleware/rateLimiter");

const router = express.Router();

router.get("/config", publicLimiter, getAuthConfig);
router.post("/register", authLimiter, registerUser);
router.post("/login", authLimiter, loginUser);
router.post("/google", authLimiter, googleLogin);
router.get("/me", protect, authRouteLimiter, getCurrentUser);
router.post("/logout", protect, authRouteLimiter, logoutUser);

module.exports = router;