const crypto = require("crypto");

let ephemeralDevSecret = null;

const WEAK_SECRET_PATTERNS = [
  "olqinsight-dev-secret",
  "replace-with",
  "changeme",
  "placeholder",
  "your-secret",
  "your_jwt_secret",
  "dev-secret",
  "test-secret",
  "default-secret",
  "secret123",
  "password",
  "12345678",
];

function validateProductionJwtSecret(secret) {
  if (!secret || typeof secret !== "string" || !secret.trim()) {
    throw new Error("JWT_SECRET environment variable is required in production.");
  }

  const trimmed = secret.trim();
  if (trimmed.length < 32) {
    throw new Error(
      "JWT_SECRET must be at least 32 characters long in production (e.g., generated via `openssl rand -hex 32`)."
    );
  }

  const lower = trimmed.toLowerCase();
  if (WEAK_SECRET_PATTERNS.some((pattern) => lower.includes(pattern))) {
    throw new Error("JWT_SECRET must not use a placeholder or known weak secret in production.");
  }

  if (new Set(trimmed).size < 8) {
    throw new Error("JWT_SECRET lacks sufficient character diversity for production use.");
  }

  return trimmed;
}

function getJwtSecret() {
  const configuredSecret = process.env.JWT_SECRET && process.env.JWT_SECRET.trim();

  if (process.env.NODE_ENV === "production") {
    return validateProductionJwtSecret(configuredSecret);
  }

  if (configuredSecret) {
    return configuredSecret;
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString("hex");
    console.warn(
      "[Auth] JWT_SECRET is not set. Using an ephemeral in-memory development secret for this process."
    );
  }

  return ephemeralDevSecret;
}

function getJwtExpiresIn() {
  const configured = process.env.JWT_EXPIRES_IN && process.env.JWT_EXPIRES_IN.trim();
  return configured || "15d";
}

module.exports = {
  getJwtSecret,
  getJwtExpiresIn,
  validateProductionJwtSecret,
};
