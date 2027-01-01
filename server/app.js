const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

const app = express();
app.set("trust proxy", 1);

const { getDatabaseStatus } = require("./config/db");
const { getJwtSecret } = require("./config/jwt");
const { isDatabaseError } = require("./middleware/authentication");
const { publicLimiter, authRouteLimiter } = require("./middleware/rateLimiter");
const { protect } = require("./middleware/authentication");
const { logoutUser } = require("./modules/auth/auth.controller");

const ppdtRoutes = require("./modules/ppdt/ppdt.routes");
const interviewRoutes = require("./modules/interview/interview.routes");
const answerStudioRoutes = require("./modules/answerStudio/answerStudio.routes");
const authRoutes = require("./modules/auth/auth.routes");
const oirRoutes = require("./modules/oir/oir.routes");
const profileRoutes = require("./modules/profile/profile.routes");
const leaderboardRoutes = require("./modules/leaderboard/leaderboard.routes");
const writtenRoutes = require("./modules/written/written.routes");
const academyRoutes = require("./modules/academy/academy.routes");

// Strict CORS allowlist
const getAllowedOrigins = () =>
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

app.use(
  cors((req, callback) => {
    const origin = req.header("Origin");

    // Non-browser / same-origin requests without an Origin header
    if (!origin) {
      return callback(null, { origin: false });
    }

    const allowedOrigins = getAllowedOrigins();
    if (allowedOrigins.includes(origin)) {
      return callback(null, { origin: true, credentials: true });
    }

    // In unified AI Studio preview mode, allow exact same-origin Host match only
    if (process.env.AI_STUDIO_SERVE_CLIENT === "true") {
      try {
        const parsed = new URL(origin);
        const requestHost = req.header("X-Forwarded-Host") || req.header("Host");
        if (requestHost && parsed.host === requestHost) {
          return callback(null, { origin: true, credentials: true });
        }
      } catch {
        // Fall through to rejection
      }
    }

    // In local non-production development, allow Vite dev origin http://localhost:3000
    if (process.env.NODE_ENV !== "production") {
      if (origin === "http://localhost:3000" || origin === "http://127.0.0.1:3000") {
        return callback(null, { origin: true, credentials: true });
      }
    }

    const corsErr = new Error("Not allowed by CORS");
    corsErr.statusCode = 403;
    return callback(corsErr);
  })
);

// Request payload limits
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// Lightweight Request Performance Logging (no secrets or request bodies)
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const userIdentifier = req.user?._id ? `User: ${req.user._id}` : `IP: ${req.ip}`;
    console.log(
      `[HTTP Monitor] ${req.method} ${req.originalUrl} | Status: ${res.statusCode} | Duration: ${duration}ms | By: ${userIdentifier}`
    );
  });
  next();
});

// Health and readiness endpoints (Render / uptime monitors)
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

app.get("/ready", (req, res) => {
  const dbStatus = getDatabaseStatus();

  let authConfigured = false;
  let authMessage = "ok";
  try {
    getJwtSecret();
    authConfigured = true;
  } catch (err) {
    authMessage = err.message;
  }

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim());
  const aiConfigured = geminiConfigured || groqConfigured;

  const { getProviderCircuitState } = require("./services/groqService");
  const isReady = dbStatus.connected && authConfigured;

  res.status(isReady ? 200 : 503).json({
    status: isReady ? "ready" : "not_ready",
    checks: {
      database: dbStatus,
      auth: { ready: authConfigured, detail: authMessage },
      ai: {
        ready: aiConfigured,
        geminiConfigured,
        groqConfigured,
        circuit: getProviderCircuitState(),
      },
    },
  });
});

// Static PPDT scenario images & OIR visual reasoning SVGs
app.use("/ppdt_images", express.static(path.join(__dirname, "public/ppdt_images")));
app.use("/oir_images", express.static(path.join(__dirname, "public/oir_images")));

// API routes
app.use("/api/auth", publicLimiter, authRoutes);
app.use("/api/ppdt", ppdtRoutes);
app.use("/api/interview", interviewRoutes);
app.use("/api/answer-studio", answerStudioRoutes);
app.use("/api/oir", oirRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/written", writtenRoutes);
app.use("/api/academy", academyRoutes);

// Non-destructive legacy logout endpoint alias (preserves all candidate records)
app.post("/api/logout", protect, authRouteLimiter, logoutUser);

// Only serve client build when explicitly running unified AI Studio preview
if (process.env.AI_STUDIO_SERVE_CLIENT === "true") {
  const clientDistPath = path.join(__dirname, "../client/dist");
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.use((req, res, next) => {
      if (
        req.method === "GET" &&
        !req.path.startsWith("/api") &&
        !req.path.startsWith("/ppdt_images") &&
        !req.path.startsWith("/oir_images") &&
        req.path !== "/health" &&
        req.path !== "/ready"
      ) {
        return res.sendFile(path.join(clientDistPath, "index.html"), (err) => {
          if (err) next();
        });
      }
      next();
    });
  }
}

// 404 handler for unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    code: "NOT_FOUND",
    message: `API endpoint ${req.method} ${req.originalUrl} not found.`,
  });
});

// Centralized error handler — separates database errors, upload errors, CORS errors, and never exposes stacks
app.use((err, req, res, next) => {
  if (!err) return next();

  if (isDatabaseError(err)) {
    console.warn("[Database Unavailable]:", err.message);
    return res.status(503).json({
      code: "DB_UNAVAILABLE",
      message: "Database service is temporarily unavailable. Please try again later.",
    });
  }

  if (err.type === "entity.too.large" || err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      code: "PAYLOAD_TOO_LARGE",
      message: "Uploaded payload or file exceeds the maximum allowed size.",
    });
  }

  if (err.message === "Not allowed by CORS" || err.statusCode === 403) {
    return res.status(403).json({
      code: "CORS_FORBIDDEN",
      message: "Origin is not permitted by CORS policy.",
    });
  }

  if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      code: err.code || "REQUEST_ERROR",
      message: err.message,
    });
  }

  console.error("[Unhandled Server Error]:", err.message);
  return res.status(err.statusCode || 500).json({
    code: "INTERNAL_ERROR",
    message: "An unexpected server error occurred.",
  });
});

module.exports = app;