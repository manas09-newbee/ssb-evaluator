const mongoose = require("mongoose");

// Register schemas on startup without destructive index dropping/rebuilding
require("../models/User");
require("../models/PIQ");
require("../models/Interview");
require("../models/InterviewPreparation");
require("../models/PPDTReport");
require("../models/OIRAttempt");

mongoose.set("bufferCommands", false);

let lastConnectionError = null;

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    state: READY_STATE_LABELS[readyState] || "unknown",
    configured: Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim()),
    lastError: lastConnectionError,
  };
};

const connectDB = async () => {
  const uri = process.env.MONGODB_URI && process.env.MONGODB_URI.trim();
  const isProduction = process.env.NODE_ENV === "production";

  if (!uri) {
    const msg = "MONGODB_URI environment variable is not set.";
    lastConnectionError = msg;
    if (isProduction) {
      throw new Error(`[Database] ${msg} MongoDB is required in production.`);
    }
    console.warn(`[Database] ${msg} Running in degraded mode for non-production.`);
    return false;
  }

  try {
    console.log("[Database] Connecting to MongoDB...");
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: isProduction ? 10000 : 4000,
    });
    lastConnectionError = null;
    console.log("✅ MongoDB Connected");
    return true;
  } catch (err) {
    lastConnectionError = err.message;
    console.error("❌ MongoDB Connection Failed:", err.message);
    if (isProduction) {
      throw err;
    }
    console.warn("[Database] Continuing in non-production without active MongoDB connection.");
    return false;
  }
};

module.exports = connectDB;
module.exports.getDatabaseStatus = getDatabaseStatus;