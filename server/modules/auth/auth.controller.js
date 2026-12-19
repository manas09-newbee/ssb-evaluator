const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { z } = require("zod");
const User = require("../../models/User");
const { getJwtSecret, getJwtExpiresIn } = require("../../config/jwt");
const { isDatabaseError } = require("../../middleware/authentication");

const googleClient = new OAuth2Client();

const registerSchema = z.object({
  name: z
    .string({ required_error: "Name is required." })
    .trim()
    .min(1, "Name is required.")
    .max(100, "Name cannot exceed 100 characters."),
  email: z
    .string({ required_error: "Email is required." })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  password: z
    .string({ required_error: "Password is required." })
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password cannot exceed 128 characters."),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required." })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  password: z
    .string({ required_error: "Password is required." })
    .min(1, "Password is required."),
});

const googleLoginSchema = z.object({
  token: z
    .string({ required_error: "Google ID token is required." })
    .trim()
    .min(1, "Google ID token is required."),
});

const changePasswordSchema = z.object({
  currentPassword: z
    .string({ required_error: "Current password is required." })
    .min(1, "Current password is required.")
    .max(128, "Current password cannot exceed 128 characters."),
  newPassword: z
    .string({ required_error: "New password is required." })
    .min(8, "New password must be at least 8 characters long.")
    .max(128, "New password cannot exceed 128 characters."),
});

const getConfiguredGoogleClientId = () => {
  const id = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "";
  return id.trim();
};

const generateToken = (user) => {
  return jwt.sign(
    { id: String(user._id), tv: user.tokenVersion ?? 0 },
    getJwtSecret(),
    { expiresIn: getJwtExpiresIn() }
  );
};

const serializeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  avatarUrl: user.avatarUrl || null,
  role: user.role || "candidate",
  authProvider: user.authProvider || "local",
  subscription: user.subscription || "free",
  subscriptionExpiresAt: user.subscriptionExpiresAt || null,
  isActive: user.isActive !== false,
  lastLogin: user.lastLogin || null,
  createdAt: user.createdAt || null,
});

const registerUser = async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const message = parsed.error.issues.map((i) => i.message).join(" ");
      return res.status(400).json({ message });
    }

    const { name, email, password } = parsed.data;

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(409).json({
        code: "ACCOUNT_EXISTS",
        message: "An account with this email already exists. Please log in instead.",
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      authProvider: "local",
      lastLogin: new Date(),
    });

    res.status(201).json({
      ...serializeUser(user),
      token: generateToken(user),
    });
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }

    if (err && err.code === 11000) {
      return res.status(409).json({
        code: "ACCOUNT_EXISTS",
        message: "An account with this email already exists.",
      });
    }

    if (err && err.name === "ValidationError") {
      const messages = Object.values(err.errors).map((val) => val.message);
      return res.status(400).json({ message: messages.join(", ") });
    }

    console.error("[Registration Error]:", err?.message || "Unknown error");
    res.status(500).json({ message: "Server error during registration." });
  }
};

const loginUser = async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const message = parsed.error.issues.map((i) => i.message).join(" ");
      return res.status(400).json({ message });
    }

    const { email, password } = parsed.data;

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        code: "ACCOUNT_INACTIVE",
        message: "Your account has been deactivated. Contact support.",
      });
    }

    if (!user.password) {
      return res.status(401).json({
        code: "GOOGLE_ONLY_ACCOUNT",
        message: "This account uses Google Sign-In. Please sign in with Google.",
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    user.lastLogin = new Date();
    await user.save();

    res.json({
      ...serializeUser(user),
      token: generateToken(user),
    });
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }
    console.error("[Login Error]:", err?.message || "Unknown error");
    res.status(500).json({ message: "Server error during login." });
  }
};

const verifyGoogleIdToken = async (idToken, googleClientId) => {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: googleClientId,
  });
  return ticket.getPayload();
};

const googleLogin = async (req, res, next) => {
  try {
    const googleClientId = getConfiguredGoogleClientId();
    if (!googleClientId) {
      return res.status(503).json({
        code: "GOOGLE_AUTH_UNCONFIGURED",
        message: "Google authentication is not configured on the server.",
      });
    }

    const parsed = googleLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Google ID token is required." });
    }

    let payload;
    try {
      payload = await verifyGoogleIdToken(parsed.data.token, googleClientId);
    } catch (verifyErr) {
      console.warn("[Google OAuth Verification Failed]:", verifyErr.message);
      return res.status(401).json({
        code: "INVALID_GOOGLE_TOKEN",
        message: "Google authentication failed. Invalid or expired Google token.",
      });
    }

    const validIssuers = new Set(["accounts.google.com", "https://accounts.google.com"]);
    if (!payload || !validIssuers.has(payload.iss) || payload.aud !== googleClientId) {
      return res.status(401).json({
        code: "INVALID_GOOGLE_TOKEN",
        message: "Google token audience or issuer verification failed.",
      });
    }

    if (!payload.email_verified || !payload.email || !payload.sub) {
      return res.status(401).json({
        code: "GOOGLE_EMAIL_UNVERIFIED",
        message: "Google account email is not verified.",
      });
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const googleId = String(payload.sub);

    let user = await User.findOne({ $or: [{ googleId }, { email: normalizedEmail }] }).select("+password");

    if (user) {
      if (!user.isActive) {
        return res.status(403).json({
          code: "ACCOUNT_INACTIVE",
          message: "Your account has been deactivated. Contact support.",
        });
      }

      if (user.googleId && user.googleId !== googleId) {
        return res.status(409).json({
          code: "GOOGLE_ACCOUNT_CONFLICT",
          message: "A different Google identity is already linked to this email.",
        });
      }

      // Safe account-linking: preserve existing local password if present
      if (!user.googleId) {
        user.googleId = googleId;
      }
      if (user.password) {
        user.authProvider = "both";
      } else if (user.authProvider !== "google") {
        user.authProvider = "google";
      }

      if (payload.picture && !user.avatarUrl) {
        user.avatarUrl = payload.picture;
      }
      user.lastLogin = new Date();
      await user.save();
    } else {
      user = await User.create({
        name: (payload.name || normalizedEmail.split("@")[0]).trim().slice(0, 100),
        email: normalizedEmail,
        authProvider: "google",
        googleId,
        avatarUrl: payload.picture || null,
        lastLogin: new Date(),
      });
    }

    res.json({
      ...serializeUser(user),
      token: generateToken(user),
    });
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }
    console.error("[Google OAuth Error]:", err?.message || "Unknown error");
    res.status(500).json({ message: "Google authentication failed." });
  }
};

const getCurrentUser = async (req, res) => {
  res.json({
    user: serializeUser(req.user),
  });
};

const getAuthConfig = (req, res) => {
  const googleClientId = getConfiguredGoogleClientId();
  res.json({
    googleEnabled: Boolean(googleClientId),
    googleClientId: googleClientId || null,
  });
};

const logoutUser = async (req, res, next) => {
  try {
    // Non-destructive logout: revoke active JWTs by incrementing tokenVersion,
    // while preserving all candidate PIQ, Interview, PPDT, and OIR records.
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
    res.json({
      success: true,
      message: "Logged out safely. Your assessment history has been preserved.",
    });
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }
    console.error("[Logout Error]:", err?.message || "Unknown error");
    res.status(500).json({ message: "Failed to log out safely." });
  }
};

const changePassword = async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      const message = parsed.error.issues.map((i) => i.message).join(" ");
      return res.status(400).json({ message });
    }

    const { currentPassword, newPassword } = parsed.data;

    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      return res.status(401).json({
        code: "USER_NOT_FOUND",
        message: "Account not found. Please sign in again.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        code: "ACCOUNT_INACTIVE",
        message: "Your account has been deactivated. Contact support.",
      });
    }

    if (!user.password) {
      return res.status(400).json({
        code: "GOOGLE_ONLY_ACCOUNT",
        message: "This account uses Google Sign-In and does not have a local password to change.",
      });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        code: "INVALID_CURRENT_PASSWORD",
        message: "Your current password is incorrect.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        code: "PASSWORD_UNCHANGED",
        message: "New password must be different from your current password.",
      });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    res.json({
      ...serializeUser(user),
      token: generateToken(user),
      message: "Password updated. Other active sessions have been signed out.",
    });
  } catch (err) {
    if (isDatabaseError(err)) {
      return next(err);
    }
    console.error("[Change Password Error]:", err?.message || "Unknown error");
    res.status(500).json({ message: "Failed to update password. Please try again." });
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleLogin,
  getCurrentUser,
  getAuthConfig,
  logoutUser,
  changePassword,
  verifyGoogleIdToken,
  serializeUser,
};