const { z } = require("zod");
const User = require("../../models/User");
const Interview = require("../../models/Interview");
const PPDTReport = require("../../models/PPDTReport");
const OIRAttempt = require("../../models/OIRAttempt");
const { isDatabaseError } = require("../../middleware/authentication");
const { getDailyUsageSummary } = require("../../middleware/usageLimiter");

const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name cannot exceed 80 characters.")
      .optional(),
    showOnLeaderboard: z.boolean().optional(),
  })
  .refine((data) => data.name !== undefined || data.showOnLeaderboard !== undefined, {
    message: "Provide at least one profile field to update.",
  });

function getUtcDateString(date) {
  const d = new Date(date);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function calculateStreak(activityDates) {
  if (!activityDates || activityDates.length === 0) return 0;

  const uniqueDates = Array.from(
    new Set(activityDates.filter(Boolean).map((d) => getUtcDateString(d)))
  ).sort((a, b) => new Date(b) - new Date(a));

  if (uniqueDates.length === 0) return 0;

  const todayStr = getUtcDateString(new Date());
  const yesterdayStr = getUtcDateString(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const mostRecentDate = uniqueDates[0];

  if (mostRecentDate !== todayStr && mostRecentDate !== yesterdayStr) {
    return 0;
  }

  let streak = 1;
  let currentDate = new Date(`${mostRecentDate}T00:00:00Z`);

  for (let i = 1; i < uniqueDates.length; i++) {
    const prevDate = new Date(`${uniqueDates[i]}T00:00:00Z`);
    const diffDays = Math.round((currentDate - prevDate) / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      streak++;
      currentDate = prevDate;
    } else if (diffDays > 1) {
      break;
    }
  }

  return streak;
}

function formatPpdtLatestScore(ppdtDoc) {
  if (!ppdtDoc) return "No attempts logged";
  if (typeof ppdtDoc.storyScore === "number" && ppdtDoc.storyScore > 0) {
    return `Story: ${ppdtDoc.storyScore}/10`;
  }
  const olqValues = Object.values(ppdtDoc.olqScores || {}).filter(
    (v) => typeof v === "number" && v > 0
  );
  if (olqValues.length > 0) {
    const avg = Math.round((olqValues.reduce((a, b) => a + b, 0) / olqValues.length) * 10) / 10;
    return `Avg OLQ: ${avg}/10`;
  }
  return "Evaluation Unavailable";
}

function formatInterviewLatestScore(interviewDoc) {
  if (!interviewDoc) return "No attempts logged";
  if (interviewDoc.status === "ongoing") {
    return "Ongoing session";
  }
  const evalObj = interviewDoc.evaluation;
  if (!evalObj || evalObj.evaluationUnavailable || evalObj.overallScore == null) {
    return "Evaluation Unavailable";
  }
  return `Score: ${evalObj.overallScore}/100`;
}

const InterviewPreparation = require("../../models/InterviewPreparation");
const WrittenAttempt = require("../../models/WrittenAttempt");
const Academy = require("../../models/Academy");
const Batch = require("../../models/Batch");
const MentorRemark = require("../../models/MentorRemark");

const getProfileDetails = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const [
      interviewAttempts,
      ppdtAttempts,
      oirAttempts,
      studioPreps,
      writtenAttempts,
      subscriptionSummary,
      academyDoc,
      batchDoc,
      mentorRemarks,
    ] = await Promise.all([
      Interview.find({ user: userId }).sort({ createdAt: -1 }).select("-questionBank -piqSnapshot"),
      PPDTReport.find({ user: userId }).sort({ createdAt: -1 }),
      OIRAttempt.find({ user: userId }).sort({ createdAt: -1 }).select("-answers"),
      InterviewPreparation.find({ user: userId })
        .sort({ updatedAt: -1 })
        .select("version completedCount totalQuestions progressPercent createdAt updatedAt"),
      WrittenAttempt.find({ user: userId }).sort({ createdAt: -1 }).select("-responses"),
      getDailyUsageSummary(user),
      user.academyId ? Academy.findById(user.academyId) : null,
      user.batchId ? Batch.findById(user.batchId) : null,
      user.academyId
        ? MentorRemark.find({ student: userId, academy: user.academyId }).sort({ createdAt: -1 })
        : [],
    ]);

    const activityDates = [];
    interviewAttempts.forEach((item) => activityDates.push(item.createdAt));
    ppdtAttempts.forEach((item) => activityDates.push(item.createdAt));
    oirAttempts.forEach((item) => activityDates.push(item.createdAt));
    studioPreps.forEach((item) => activityDates.push(item.updatedAt || item.createdAt));
    writtenAttempts.forEach((item) => activityDates.push(item.createdAt));
    if (user.lastLogin) {
      activityDates.push(user.lastLogin);
    }

    const streak = calculateStreak(activityDates);
    const totalTests =
      interviewAttempts.length +
      ppdtAttempts.length +
      oirAttempts.length +
      studioPreps.length +
      writtenAttempts.length;

    const latestPrep = studioPreps[0] || null;
    const latestOir = oirAttempts[0] || null;
    const latestWritten = writtenAttempts[0] || null;

    const testHistory = [
      {
        test: "Officer Intelligence Rating (OIR)",
        attempts: oirAttempts.length,
        lastAttempt: latestOir ? latestOir.createdAt : null,
        score: latestOir
          ? latestOir.oirRating
            ? `${latestOir.oirRating} (${latestOir.accuracy}%)`
            : `Accuracy: ${latestOir.accuracy}%`
          : "No attempts logged",
      },
      {
        test: "PPDT Screening Evaluator",
        attempts: ppdtAttempts.length,
        lastAttempt: ppdtAttempts[0] ? ppdtAttempts[0].createdAt : null,
        score: formatPpdtLatestScore(ppdtAttempts[0]),
      },
      {
        test: "AI Interviewing Officer",
        attempts: interviewAttempts.length,
        lastAttempt: interviewAttempts[0] ? interviewAttempts[0].createdAt : null,
        score: formatInterviewLatestScore(interviewAttempts[0]),
      },
      {
        test: "SSB Interview Prep (PIQ Studio)",
        attempts: studioPreps.length,
        lastAttempt: latestPrep ? latestPrep.updatedAt || latestPrep.createdAt : null,
        score: latestPrep
          ? `${latestPrep.completedCount || 0}/${latestPrep.totalQuestions || 20} Finalized`
          : "No workspaces yet",
      },
      {
        test: "Written Defence Mocks (CDS / AFCAT / ICG)",
        attempts: writtenAttempts.length,
        lastAttempt: latestWritten ? latestWritten.createdAt : null,
        score: latestWritten
          ? `${latestWritten.examType}: ${latestWritten.score}/${latestWritten.maxScore} (${latestWritten.accuracy}%)`
          : "No attempts logged",
      },
    ];

    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl || "",
        authProvider: user.authProvider || "local",
        role: user.role,
        showOnLeaderboard: user.showOnLeaderboard !== false,
        academyId: user.academyId || null,
        batchId: user.batchId || null,
        subscription: subscriptionSummary.tier,
        subscriptionExpiresAt: subscriptionSummary.subscriptionExpiresAt,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
      },
      academyMembership: academyDoc
        ? {
            academy: {
              id: String(academyDoc._id),
              name: academyDoc.name,
              city: academyDoc.city || "",
            },
            batch: batchDoc
              ? {
                  id: String(batchDoc._id),
                  name: batchDoc.name,
                  targetExam: batchDoc.targetExam,
                  joinCode: batchDoc.joinCode,
                }
              : null,
            isMentor:
              String(academyDoc.owner) === String(user._id) ||
              (academyDoc.mentors || []).some((m) => String(m) === String(user._id)),
          }
        : null,
      mentorRemarks: (mentorRemarks || []).slice(0, 10).map((r) => ({
        id: String(r._id),
        module: r.module,
        readinessTag: r.readinessTag,
        remark: r.remark,
        actionItem: r.actionItem,
        mentorName: r.mentorName,
        createdAt: r.createdAt,
      })),
      subscriptionSummary,
      totalTests,
      streak,
      testHistory,
    });
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Profile compilation error:", err.message);
    return res.status(500).json({ message: "Failed to compile candidate profile." });
  }
};

const updateProfileDetails = async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid profile update payload.",
      });
    }

    const updateFields = {};
    if (parsed.data.name !== undefined) {
      updateFields.name = parsed.data.name;
    }
    if (parsed.data.showOnLeaderboard !== undefined) {
      updateFields.showOnLeaderboard = parsed.data.showOnLeaderboard;
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateFields },
      { new: true }
    ).select("-password");

    if (!updated) {
      return res.status(404).json({ message: "User not found." });
    }

    try {
      const { clearLeaderboardCache } = require("../leaderboard/leaderboard.service");
      clearLeaderboardCache();
    } catch {
      // Optional cache invalidation
    }

    return res.json({
      message: "Profile updated successfully.",
      user: {
        id: updated._id,
        name: updated.name,
        email: updated.email,
        avatarUrl: updated.avatarUrl || "",
        authProvider: updated.authProvider || "local",
        role: updated.role,
        showOnLeaderboard: updated.showOnLeaderboard !== false,
        subscription: updated.subscription,
        subscriptionExpiresAt: updated.subscriptionExpiresAt,
      },
    });
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("Update profile error:", err.message);
    return res.status(500).json({ message: "Failed to update profile details." });
  }
};

module.exports = {
  getProfileDetails,
  updateProfileDetails,
  calculateStreak,
};