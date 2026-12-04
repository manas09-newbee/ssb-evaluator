const crypto = require("crypto");

let ephemeralDevSecret = null;

function getJwtSecret() {
  const configuredSecret = process.env.JWT_SECRET && process.env.JWT_SECRET.trim();

  if (configuredSecret) {
    if (configuredSecret === "olqinsight-dev-secret" && process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must not use a placeholder value in production.");
    }
    return configuredSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable is required in production.");
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString("hex");
    console.warn("[Auth] JWT_SECRET is not set. Using an ephemeral in-memory development secret for this process.");
  }

  return ephemeralDevSecret;
}

function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN || "15d";
}

module.exports = {
  getJwtSecret,
  getJwtExpiresIn,
};
