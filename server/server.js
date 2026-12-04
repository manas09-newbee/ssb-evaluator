require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { getJwtSecret } = require("./config/jwt");
const sessions = require("./modules/interview/sessionStore");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (process.env.NODE_ENV === "production") {
    // Fail fast in production if critical secrets or DB connection are missing
    getJwtSecret();
  }

  await connectDB();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
};

startServer().catch((err) => {
  console.error("❌ Fatal startup error:", err.message);
  process.exit(1);
});

// Evict stale entries from the optional in-memory cache (MongoDB remains authoritative)
setInterval(() => {
  const now = Date.now();
  sessions.forEach((session, sessionId) => {
    const age = now - (session.lastActivityAt || session.createdAt || now);
    if (age > 1000 * 60 * 60) {
      sessions.delete(sessionId);
    }
  });
}, 1000 * 60 * 10);