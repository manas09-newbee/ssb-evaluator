const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getJwtSecret } = require("../config/jwt");

const isDatabaseError = (err) =>
  Boolean(
    err &&
      (err.name === "MongooseError" ||
        err.name === "MongoNetworkError" ||
        err.name === "MongoServerSelectionError" ||
        (err.message && err.message.includes("buffering timed out")))
  );

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      code: "NO_TOKEN",
      message: "Not authorized, no session token provided."
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      code: "NO_TOKEN",
      message: "Not authorized, no session token provided."
    });
  }

  let secret;
  try {
    secret = getJwtSecret();
  } catch (configErr) {
    console.error("[Auth Config Error]:", configErr.message);
    return res.status(500).json({
      code: "AUTH_CONFIG_ERROR",
      message: "Server authentication configuration error."
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch (jwtErr) {
    const isExpired = jwtErr.name === "TokenExpiredError";
    return res.status(401).json({
      code: isExpired ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
      message: isExpired ? "Session expired. Please log in again." : "Not authorized, invalid session token."
    });
  }

  try {
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({
        code: "USER_NOT_FOUND",
        message: "Not authorized. Account not found."
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        code: "ACCOUNT_INACTIVE",
        message: "Your account has been deactivated. Contact support."
      });
    }

    const currentTokenVersion = user.tokenVersion ?? 0;
    const tokenVersion = decoded.tv ?? 0;
    if (tokenVersion !== currentTokenVersion) {
      return res.status(401).json({
        code: "TOKEN_REVOKED",
        message: "Session has been logged out. Please log in again."
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }
    console.error("[Auth Middleware Error]:", err.message);
    return res.status(500).json({
      code: "AUTH_LOOKUP_FAILED",
      message: "Authentication check failed."
    });
  }
};

module.exports = { protect, isDatabaseError };