const express = require("express");
const router = express.Router();
const { getProfileDetails } = require("./profile.controller");
const { protect } = require("../../middleware/authentication");

// Enforce JWT authentication on the profile endpoint
router.use(protect); 

router.get("/details", getProfileDetails);

module.exports = router; // Default export of the router function