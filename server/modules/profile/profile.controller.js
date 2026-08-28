const User = require("../../models/User");
const Interview = require("../../models/Interview");
const PPDTReport = require("../../models/PPDTReport");
const OIRAttempt = require("../../models/OIRAttempt");

function getLocalDateString(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function calculateStreak(activityDates) {
  if (!activityDates || activityDates.length === 0) return 0;

  // Format activity timestamps to local calendar dates YYYY-MM-DD
  const uniqueDates = Array.from(
    new Set(
      activityDates.map((d) => {
        const date = new Date(d);
        return getLocalDateString(date);
      })
    )
  ).sort((a, b) => new Date(b) - new Date(a)); // Sort descending (most recent first)

  if (uniqueDates.length === 0) return 0;

  const todayStr = getLocalDateString(new Date());
  const yesterdayStr = getLocalDateString(new Date(Date.now() - 24 * 60 * 60 * 1000));

  const mostRecentDate = uniqueDates[0];

  // If the most recent active date is neither today nor yesterday, streak is broken
  if (mostRecentDate !== todayStr && mostRecentDate !== yesterdayStr) {
    return 0;
  }

  let streak = 1;
  let currentDate = new Date(mostRecentDate);

  for (let i = 1; i < uniqueDates.length; i++) {
    const prevDate = new Date(uniqueDates[i]);
    const diffTime = Math.abs(currentDate - prevDate);
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      streak++;
      currentDate = prevDate;
    } else if (diffDays > 1) {
      break;
    }
  }

  return streak;
}

const getProfileDetails = async (req, res) => {
  try {
    const userId = req.user._id;

    // 1. Fetch user data (excluding password)
    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    // 2. Fetch user's assessment history across modules
    const interviewAttempts = await Interview.find({ user: userId }).sort({ createdAt: -1 });
    const ppdtAttempts = await PPDTReport.find({ user: userId }).sort({ createdAt: -1 });
    const oirAttempts = await OIRAttempt.find({ user: userId }).sort({ createdAt: -1 });

    // 3. Compile list of activity timestamps
    const activityDates = [];
    interviewAttempts.forEach(item => activityDates.push(item.createdAt));
    ppdtAttempts.forEach(item => activityDates.push(item.createdAt));
    oirAttempts.forEach(item => activityDates.push(item.createdAt));
    if (user.lastLogin) {
      activityDates.push(user.lastLogin);
    }

    // 4. Calculate usage streak
    const streak = calculateStreak(activityDates);

    // 5. Aggregate overall metrics
    const totalTests = interviewAttempts.length + ppdtAttempts.length + oirAttempts.length;

    // 6. Compile individual module history with type-safe checks
    const testHistory = [
      {
        test: "Officer Intelligence Rating (OIR)",
        attempts: oirAttempts.length,
        lastAttempt: oirAttempts[0] ? oirAttempts[0].createdAt : null,
        score: oirAttempts[0] ? `Accuracy: ${oirAttempts[0].accuracy}%` : "No attempts logged"
      },
      {
        test: "PPDT Screening Evaluator",
        attempts: ppdtAttempts.length,
        lastAttempt: ppdtAttempts[0] ? ppdtAttempts[0].createdAt : null,
        score: ppdtAttempts[0] ? `Story score: ${ppdtAttempts[0].olqScores ? (ppdtAttempts[0].olqScores.effectiveIntelligence || 5) : 5}/10` : "No attempts logged"
      },
      {
        test: "AI Interviewing Officer",
        attempts: interviewAttempts.length,
        lastAttempt: interviewAttempts[0] ? interviewAttempts[0].createdAt : null,
        score: interviewAttempts[0] && interviewAttempts[0].evaluation?.overallScore 
          ? `Score: ${interviewAttempts[0].evaluation.overallScore}/10` 
          : "No overall score evaluated"
      }
    ];

    res.json({
      user,
      totalTests,
      streak,
      testHistory
    });
  } catch (err) {
    console.error("Profile compilation error:", err);
    res.status(500).json({ message: "Failed to compile candidate profile." });
  }
};

module.exports = {
  getProfileDetails // Exported as a destructurable object
};