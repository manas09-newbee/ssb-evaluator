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

const InterviewPreparation = require("../models/InterviewPreparation");

const FREE_DAILY_ANSWER_STUDIO_GEN_LIMIT = 5;
const FREE_DAILY_ANSWER_STUDIO_REVIEW_LIMIT = 30;

async function countTodayAnswerStudioGenerations(userId) {
  const startOfDay = getStartOfUtcDay();
  return InterviewPreparation.countDocuments({
    user: userId,
    createdAt: { $gte: startOfDay },
  });
}

async function countTodayAnswerStudioReviews(userId) {
  const startOfDay = getStartOfUtcDay();
  const preps = await InterviewPreparation.find({
    user: userId,
    updatedAt: { $gte: startOfDay },
  }).select("questions.latestReview.createdAt");

  let count = 0;
  for (const prep of preps) {
    for (const q of prep.questions || []) {
      const reviewedAt = q.latestReview?.createdAt;
      if (reviewedAt && new Date(reviewedAt) >= startOfDay) {
        count += 1;
      }
    }
  }
  return count;
}

const limitAnswerStudioGeneration = async (req, res, next) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({ message: "Authentication required." });
    }
    if (isActivePaidSubscription(req.user)) {
      return next();
    }
    const used = await countTodayAnswerStudioGenerations(req.user._id);
    if (used >= FREE_DAILY_ANSWER_STUDIO_GEN_LIMIT) {
      return res.status(429).json({
        code: "ANSWER_STUDIO_GEN_LIMIT",
        message: `You have reached your daily limit of ${FREE_DAILY_ANSWER_STUDIO_GEN_LIMIT} PIQ Answer Studio generations. Your existing preparations remain accessible.`,
      });
    }
    return next();
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Answer Studio generation usage validation failed:", err.message);
    return res.status(500).json({ message: "Could not verify Answer Studio generation allowance." });
  }
};

const limitAnswerStudioReview = async (req, res, next) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({ message: "Authentication required." });
    }
    if (isActivePaidSubscription(req.user)) {
      return next();
    }
    const used = await countTodayAnswerStudioReviews(req.user._id);
    if (used >= FREE_DAILY_ANSWER_STUDIO_REVIEW_LIMIT) {
      return res.status(429).json({
        code: "ANSWER_STUDIO_REVIEW_LIMIT",
        message: `You have reached your daily limit of ${FREE_DAILY_ANSWER_STUDIO_REVIEW_LIMIT} AI answer reviews. You can continue drafting and saving answers freely.`,
      });
    }
    return next();
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Answer Studio review usage validation failed:", err.message);
    return res.status(500).json({ message: "Could not verify Answer Studio review allowance." });
  }
};

module.exports = {
  FREE_DAILY_INTERVIEW_LIMIT,
  FREE_DAILY_PPDT_LIMIT,
  FREE_DAILY_ANSWER_STUDIO_GEN_LIMIT,
  FREE_DAILY_ANSWER_STUDIO_REVIEW_LIMIT,
  isActivePaidSubscription,
  getEffectiveTier,
  getDailyUsageSummary,
  limitInterviewUsage,
  limitPPDTUsage,
  limitAnswerStudioGeneration,
  limitAnswerStudioReview,
};