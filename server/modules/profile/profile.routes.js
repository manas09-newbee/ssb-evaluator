const express = require("express");
const router = express.Router();
const {
  getProfileDetails,
  updateProfileDetails,
} = require("./profile.controller");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");

router.use(protect, authRouteLimiter);

router.get("/details", getProfileDetails);
router.put("/details", updateProfileDetails);

module.exports = router;