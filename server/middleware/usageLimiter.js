const Interview = require("../models/Interview");
const PPDTReport = require("../models/PPDTReport");
const { isDatabaseError } = require("./authentication");

const FREE_DAILY_INTERVIEW_LIMIT = 20;
const FREE_DAILY_PPDT_LIMIT = 10;

function isActivePaidSubscription(user) {
  if (!user) return false;
  const isPaidTier = user.subscription === "premium" || user.subscription === "pro";
  if (!isPaidTier) return false;
  if (!user.subscriptionExpiresAt) return true;
  const expiry = new Date(user.subscriptionExpiresAt);
  if (Number.isNaN(expiry.getTime())) return false;
  return expiry.getTime() > Date.now();
}

function getEffectiveTier(user) {
  return isActivePaidSubscription(user) ? user.subscription : "free";
}

function getStartOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

async function countTodayInterviewAnswers(userId) {
  const startOfDay = getStartOfUtcDay();
  const interviews = await Interview.find({
    user: userId,
    updatedAt: { $gte: startOfDay },
  }).select("transcript.timestamp");

  let count = 0;
  for (const inv of interviews) {
    for (const item of inv.transcript || []) {
      if (item.timestamp && new Date(item.timestamp) >= startOfDay) {
        count += 1;
      }
    }
  }
  return count;
}

async function countTodayPpdtEvaluations(userId) {
  const startOfDay = getStartOfUtcDay();
  return PPDTReport.countDocuments({
    user: userId,
    createdAt: { $gte: startOfDay },
  });
}

async function getDailyUsageSummary(user) {
  const effectiveTier = getEffectiveTier(user);
  const isPaidActive = effectiveTier !== "free";
  const isExpiredPaid =
    (user?.subscription === "premium" || user?.subscription === "pro") && !isPaidActive;

  const [interviewUsed, ppdtUsed] = await Promise.all([
    countTodayInterviewAnswers(user._id),
    countTodayPpdtEvaluations(user._id),
  ]);

  return {
    tier: effectiveTier,
    configuredTier: user?.subscription || "free",
    isPaidActive,
    isExpiredPaid,
    subscriptionExpiresAt: user?.subscriptionExpiresAt || null,
    dailyUsage: {
      interviewQuestionsUsed: interviewUsed,
      interviewQuestionsLimit: isPaidActive ? null : FREE_DAILY_INTERVIEW_LIMIT,
      ppdtEvaluationsUsed: ppdtUsed,
      ppdtEvaluationsLimit: isPaidActive ? null : FREE_DAILY_PPDT_LIMIT,
    },
  };
}

const limitInterviewUsage = async (req, res, next) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({ message: "Authentication required." });
    }

    if (isActivePaidSubscription(req.user)) {
      return next();
    }

    const dailyAICalls = await countTodayInterviewAnswers(req.user._id);
    if (dailyAICalls >= FREE_DAILY_INTERVIEW_LIMIT) {
      return res.status(429).json({
        code: "INTERVIEW_DAILY_LIMIT",
        message: `You have reached your daily limit of ${FREE_DAILY_INTERVIEW_LIMIT} Interview questions. Upgrade to Premium for unlimited access.`,
      });
    }

    return next();
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Interview usage validation failed:", err.message);
    return res.status(500).json({ message: "Could not verify interview usage allowance." });
  }
};

const limitPPDTUsage = async (req, res, next) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({ message: "Authentication required." });
    }

    if (isActivePaidSubscription(req.user)) {
      return next();
    }

    const ppdtCount = await countTodayPpdtEvaluations(req.user._id);
    if (ppdtCount >= FREE_DAILY_PPDT_LIMIT) {
      return res.status(429).json({
        code: "PPDT_DAILY_LIMIT",
        message: `You have reached your daily limit of ${FREE_DAILY_PPDT_LIMIT} PPDT evaluations. Upgrade to Premium for unlimited access.`,
      });
    }

    return next();
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("PPDT usage validation failed:", err.message);
    return res.status(500).json({ message: "Could not verify PPDT usage allowance." });
  }
};

module.exports = {
  FREE_DAILY_INTERVIEW_LIMIT,
  FREE_DAILY_PPDT_LIMIT,
  isActivePaidSubscription,
  getEffectiveTier,
  getDailyUsageSummary,
  limitInterviewUsage,
  limitPPDTUsage,
};