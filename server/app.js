const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

const ppdtRoutes = require("./modules/ppdt/ppdt.routes");
const interviewRoutes = require("./modules/interview/interview.routes");
const authRoutes = require("./modules/auth/auth.routes");
const oirRoutes = require("./modules/oir/oir.routes"); // Map route engine
const profileRoutes = require("./modules/profile/profile.routes"); // Mount profile routing module

const { publicLimiter, authRouteLimiter } = require("./middleware/rateLimiter");
const { protect } = require("./middleware/authentication");

// === STARTUP DIAGNOSTICS ===
console.log("=== APP ROUTING INITIALIZATION DIAGNOSTICS ===");
console.log("[Route] ppdtRoutes:", typeof ppdtRoutes);
console.log("[Route] interviewRoutes:", typeof interviewRoutes);
console.log("[Route] authRoutes:", typeof authRoutes);
console.log("[Route] oirRoutes:", typeof oirRoutes);
console.log("[Route] profileRoutes:", typeof profileRoutes);
console.log("[Middleware] protect:", typeof protect);
console.log("[RateLimiter] publicLimiter:", typeof publicLimiter);
console.log("[RateLimiter] authRouteLimiter:", typeof authRouteLimiter);
console.log("==============================================");

// Configure restricted CORS policy
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").filter(Boolean);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error("Not allowed by CORS"));
  },
  credentials: true
}));

// Configure standard IP payload sizes
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// Custom Lightweight Request Performance Logging & Monitoring Middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const userIdentifier = req.user?._id ? `User: ${req.user._id}` : `IP: ${req.ip}`;
    console.log(`[HTTP Monitor] ${req.method} ${req.originalUrl} | Status: ${res.statusCode} | Duration: ${duration}ms | By: ${userIdentifier}`);
  });
  next();
});

app.use("/ppdt_images", express.static(path.join(__dirname, "public/ppdt_images")));

// Mount pre-auth public routes with general public limitation
app.use("/api/auth", publicLimiter, authRoutes);

// Mount core modules (auth check and authentic User ID limits managed internally within endpoints)
app.use("/api/ppdt", ppdtRoutes);
app.use("/api/interview", interviewRoutes);
app.use("/api/oir", oirRoutes);
app.use("/api/profile", profileRoutes); // Map profile route logic

// POST Endpoint to wipe transactional database sessions on logout
const Interview = require("./models/Interview");
const PPDTReport = require("./models/PPDTReport");
const OIRAttempt = require("./models/OIRAttempt");

app.post("/api/logout", protect, authRouteLimiter, async (req, res) => {
  try {
    const userId = req.user._id;

    await Interview.cleanupUserInterviews(userId);
    await PPDTReport.cleanupUserPPDT(userId, true);
    await OIRAttempt.deleteMany({ user: userId }); // Clean OIR session history on logout

    console.log(`[Database Cleanup] Successfully purged records for user: ${userId}`);
    res.json({ success: true, message: "Storage optimized. Active sessions deleted." });
  } catch (err) {
    console.error("Logout DB cleanup failed:", err);
    res.status(500).json({ message: "Failed to execute database session purge." });
  }
});

module.exports = app;