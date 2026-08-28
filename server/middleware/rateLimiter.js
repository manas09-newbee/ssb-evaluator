const rateLimit = require("express-rate-limit");

// Exclude standard physical static asset paths
const isStaticAsset = (path) => {
  return (
    path.startsWith("/ppdt_images") ||
    /\.(css|js|png|jpg|jpeg|gif|svg|ico|json|txt|woff|woff2)$/i.test(path)
  );
};

// General Public (Unauthenticated) API rate-limiter: 150 requests per 15 mins per IP
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 150, 
  message: { message: "Too many requests. Please try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => isStaticAsset(req.path),
  keyGenerator: (req) => req.ip,
  handler: (req, res, next, options) => {
    console.warn(`[Public Rate Limit Violation] IP: ${req.ip} triggered threshold at path: ${req.path}`);
    res.status(options.statusCode).json(options.message);
  }
});

// Authenticated Route Rate-Limiter: 400 requests per 15 mins per logged-in User ID
const authRouteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 400, // Accommodates interactive audio uploads, text checks, and evaluation rounds safely
  message: { message: "Too many assessment requests. Rate limit exceeded. Please try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => isStaticAsset(req.path),
  keyGenerator: (req) => (req.user?._id ? String(req.user._id) : req.ip),
  handler: (req, res, next, options) => {
    const identifier = req.user?._id ? `User: ${req.user._id}` : `IP: ${req.ip}`;
    console.warn(`[Authenticated Rate Limit Violation] ${identifier} triggered threshold at path: ${req.path}`);
    res.status(options.statusCode).json(options.message);
  }
});

// Authentication rate-limiter: 15 requests per 15 minutes per IP (Login, Register, Google OAuth)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { message: "Too many authentication attempts. Access suspended for 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    console.warn(`[Auth Rate Limit Violation] IP: ${req.ip} triggered threshold at path: ${req.path}`);
    res.status(options.statusCode).json(options.message);
  }
});

module.exports = {
  publicLimiter,
  authRouteLimiter,
  authLimiter
};