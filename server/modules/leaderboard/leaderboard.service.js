const User = require("../../models/User");
const OIRAttempt = require("../../models/OIRAttempt");
const PPDTReport = require("../../models/PPDTReport");
const Interview = require("../../models/Interview");
const InterviewPreparation = require("../../models/InterviewPreparation");
const WrittenAttempt = require("../../models/WrittenAttempt");
const { computeOirRating } = require("../oir/oir.service");
const { calculateStreak } = require("../profile/profile.controller");

const VALID_TABS = new Set(["overall", "oir", "ppdt", "written", "streak"]);
const VALID_PERIODS = new Set(["all", "week"]);
const CACHE_TTL_MS = 30 * 1000; // 30-second shared snapshot cache across concurrent candidates
const TOP_LIMIT = 50;

const snapshotCache = new Map();

function clearLeaderboardCache() {
  snapshotCache.clear();
}

/**
 * Privacy-preserving display name: "Mohit Sharma" -> "Mohit S.", "Ananya" -> "Ananya".
 */
function formatLeaderboardName(fullName = "") {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Cadet";
  if (parts.length === 1) return parts[0].slice(0, 24);
  const first = parts[0].slice(0, 20);
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}

function getInitials(fullName = "") {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function computePpdtCompositeScore(report) {
  const story = Number(report?.storyScore);
  const olqValues = Object.values(report?.olqScores || {}).filter(
    (v) => typeof v === "number" && !Number.isNaN(v) && v > 0
  );
  const avgOlq =
    olqValues.length > 0
      ? olqValues.reduce((s, v) => s + v, 0) / olqValues.length
      : null;

  if (Number.isFinite(story) && story > 0 && avgOlq !== null) {
    return Math.round((story * 0.45 + avgOlq * 0.55) * 10) / 10;
  }
  if (Number.isFinite(story) && story > 0) return Math.round(story * 10) / 10;
  if (avgOlq !== null) return Math.round(avgOlq * 10) / 10;
  return 0;
}

async function buildSnapshot(period = "all") {
  const cached = snapshotCache.get(period);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const sinceDate =
    period === "week" ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : null;
  const timeFilter = sinceDate ? { createdAt: { $gte: sinceDate } } : {};

  const [users, oirAttempts, ppdtReports, interviews, preparations, writtenAttempts] =
    await Promise.all([
      User.find({ isActive: { $ne: false } }).select(
        "_id name avatarUrl showOnLeaderboard isActive lastLogin createdAt"
      ),
      OIRAttempt.find(timeFilter).select(
        "user mockId accuracy score maxScore totalQuestions timeTaken oirRating createdAt"
      ),
      PPDTReport.find(timeFilter).select(
        "user storyScore handwritingScore grammarScore olqScores createdAt"
      ),
      Interview.find(timeFilter).select("user status evaluation.overallScore createdAt"),
      InterviewPreparation.find({ isLatest: true }).select(
        "user completedCount totalQuestions progressPercent updatedAt createdAt"
      ),
      WrittenAttempt.find(timeFilter).select(
        "user examType mockKey score maxScore accuracy createdAt"
      ),
    ]);

  const byUser = new Map();
  for (const u of users) {
    if (u.isActive === false) continue;
    const uid = String(u._id);
    byUser.set(uid, {
      userId: uid,
      displayName: formatLeaderboardName(u.name),
      initials: getInitials(u.name),
      avatarUrl: u.avatarUrl || null,
      showOnLeaderboard: u.showOnLeaderboard !== false,
      lastLogin: u.lastLogin || null,
      oirAttempts: [],
      ppdtReports: [],
      interviews: [],
      writtenAttempts: [],
      latestPrep: null,
      activityDates: [],
    });
  }

  for (const att of oirAttempts) {
    const entry = byUser.get(String(att.user));
    if (!entry) continue;
    entry.oirAttempts.push(att);
    if (att.createdAt) entry.activityDates.push(att.createdAt);
  }

  for (const rep of ppdtReports) {
    const entry = byUser.get(String(rep.user));
    if (!entry) continue;
    entry.ppdtReports.push(rep);
    if (rep.createdAt) entry.activityDates.push(rep.createdAt);
  }

  for (const inv of interviews) {
    const entry = byUser.get(String(inv.user));
    if (!entry) continue;
    entry.interviews.push(inv);
    if (inv.createdAt) entry.activityDates.push(inv.createdAt);
  }

  for (const wa of writtenAttempts) {
    const entry = byUser.get(String(wa.user));
    if (!entry) continue;
    entry.writtenAttempts.push(wa);
    if (wa.createdAt) entry.activityDates.push(wa.createdAt);
  }

  for (const prep of preparations) {
    const entry = byUser.get(String(prep.user));
    if (!entry) continue;
    const prevTime = entry.latestPrep
      ? new Date(entry.latestPrep.updatedAt || entry.latestPrep.createdAt || 0).getTime()
      : -1;
    const nextTime = new Date(prep.updatedAt || prep.createdAt || 0).getTime();
    if (!entry.latestPrep || nextTime >= prevTime) {
      entry.latestPrep = prep;
    }
    if (prep.updatedAt || prep.createdAt) {
      entry.activityDates.push(prep.updatedAt || prep.createdAt);
    }
  }

  const candidateMetrics = [];

  for (const u of byUser.values()) {
    // OIR metrics
    const oirCount = u.oirAttempts.length;
    let oirAvgAccuracy = 0;
    let oirBestAccuracy = 0;
    let oirAvgPaceSec = 0;
    const uniqueMocks = new Set();

    if (oirCount > 0) {
      let accSum = 0;
      let totalTime = 0;
      let totalQs = 0;
      for (const a of u.oirAttempts) {
        const acc = Number(a.accuracy) || 0;
        accSum += acc;
        if (acc > oirBestAccuracy) oirBestAccuracy = acc;
        if (a.mockId) uniqueMocks.add(a.mockId);
        totalTime += Number(a.timeTaken) || 0;
        totalQs += Number(a.totalQuestions) || 0;
      }
      oirAvgAccuracy = Math.round((accSum / oirCount) * 10) / 10;
      oirAvgPaceSec =
        totalQs > 0 ? Math.round((totalTime / totalQs) * 10) / 10 : 0;
    }
    const oirRating =
      oirCount > 0 ? computeOirRating(oirBestAccuracy).grade : null;

    // PPDT metrics
    const ppdtCount = u.ppdtReports.length;
    let ppdtAvgScore = 0;
    let ppdtBestStory = 0;
    if (ppdtCount > 0) {
      let compSum = 0;
      for (const r of u.ppdtReports) {
        compSum += computePpdtCompositeScore(r);
        const s = Number(r.storyScore) || 0;
        if (s > ppdtBestStory) ppdtBestStory = s;
      }
      ppdtAvgScore = Math.round((compSum / ppdtCount) * 10) / 10;
    }

    // Written exam metrics (CDS / AFCAT / ICG / Custom)
    const writtenCount = u.writtenAttempts.length;
    let writtenAvgAccuracy = 0;
    let writtenBestAccuracy = 0;
    const writtenMocksSet = new Set();
    const writtenExamTypes = new Set();
    if (writtenCount > 0) {
      let wSum = 0;
      for (const wa of u.writtenAttempts) {
        const acc = Number(wa.accuracy) || 0;
        wSum += acc;
        if (acc > writtenBestAccuracy) writtenBestAccuracy = acc;
        if (wa.mockKey) writtenMocksSet.add(wa.mockKey);
        if (wa.examType) writtenExamTypes.add(wa.examType);
      }
      writtenAvgAccuracy = Math.round((wSum / writtenCount) * 10) / 10;
    }

    // Answer Studio progress
    const studioFinalized = Number(u.latestPrep?.completedCount) || 0;
    const studioTotal = Number(u.latestPrep?.totalQuestions) || 20;
    const hasStudioActivity =
      Boolean(u.latestPrep) &&
      (!sinceDate ||
        new Date(u.latestPrep.updatedAt || u.latestPrep.createdAt || 0) >= sinceDate);

    // Streak (only count actual module activity dates + lastLogin if they have module activity)
    const streakDates = [...u.activityDates];
    if (streakDates.length > 0 && u.lastLogin) {
      streakDates.push(u.lastLogin);
    }
    const streak = calculateStreak(streakDates);

    const totalActivities =
      oirCount + ppdtCount + writtenCount + u.interviews.length + (hasStudioActivity ? 1 : 0);

    // Overall SSB Readiness Index (0 - 100):
    //   - OIR performance (up to 40 pts: 35 pts from avg accuracy + up to 5 pts mock coverage)
    //   - PPDT story & OLQ score (up to 35 pts)
    //   - PIQ Answer Studio finalized answers (up to 15 pts)
    //   - Active consistency streak (up to 10 pts)
    const oirPts =
      oirCount > 0
        ? (oirAvgAccuracy / 100) * 35 + Math.min(5, uniqueMocks.size * 0.5)
        : 0;
    const ppdtPts = ppdtCount > 0 ? (Math.min(10, ppdtAvgScore) / 10) * 35 : 0;
    const studioPts = hasStudioActivity
      ? Math.min(1, studioFinalized / Math.max(1, studioTotal)) * 15
      : 0;
    const streakPts = Math.min(10, streak);
    const overallScore = Math.round((oirPts + ppdtPts + studioPts + streakPts) * 10) / 10;

    candidateMetrics.push({
      userId: u.userId,
      displayName: u.displayName,
      initials: u.initials,
      avatarUrl: u.avatarUrl,
      showOnLeaderboard: u.showOnLeaderboard,
      overallScore,
      totalActivities,
      streak,
      oirCount,
      oirAvgAccuracy,
      oirBestAccuracy,
      oirRating,
      oirUniqueMocks: uniqueMocks.size,
      oirAvgPaceSec,
      ppdtCount,
      ppdtAvgScore,
      ppdtBestStory,
      writtenCount,
      writtenAvgAccuracy,
      writtenBestAccuracy,
      writtenUniqueMocks: writtenMocksSet.size,
      writtenExams: Array.from(writtenExamTypes),
      studioFinalized,
      studioTotal,
    });
  }

  const data = {
    generatedAt: new Date().toISOString(),
    period,
    candidates: candidateMetrics,
  };

  snapshotCache.set(period, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });

  return data;
}

function rankBoard(candidates, tab, currentUserId) {
  const currentUid = String(currentUserId || "");

  let eligible = [];
  let comparator = null;

  if (tab === "oir") {
    eligible = candidates.filter((c) => c.oirCount > 0);
    comparator = (a, b) =>
      b.oirBestAccuracy - a.oirBestAccuracy ||
      b.oirAvgAccuracy - a.oirAvgAccuracy ||
      b.oirUniqueMocks - a.oirUniqueMocks ||
      (a.oirAvgPaceSec || 999) - (b.oirAvgPaceSec || 999);
  } else if (tab === "ppdt") {
    eligible = candidates.filter((c) => c.ppdtCount > 0);
    comparator = (a, b) =>
      b.ppdtAvgScore - a.ppdtAvgScore ||
      b.ppdtBestStory - a.ppdtBestStory ||
      b.ppdtCount - a.ppdtCount;
  } else if (tab === "written") {
    eligible = candidates.filter((c) => c.writtenCount > 0);
    comparator = (a, b) =>
      b.writtenBestAccuracy - a.writtenBestAccuracy ||
      b.writtenAvgAccuracy - a.writtenAvgAccuracy ||
      b.writtenUniqueMocks - a.writtenUniqueMocks ||
      b.writtenCount - a.writtenCount;
  } else if (tab === "streak") {
    eligible = candidates.filter((c) => c.streak > 0 || c.totalActivities > 0);
    comparator = (a, b) =>
      b.streak - a.streak ||
      b.totalActivities - a.totalActivities ||
      b.overallScore - a.overallScore;
  } else {
    // overall
    eligible = candidates.filter((c) => c.totalActivities > 0);
    comparator = (a, b) =>
      b.overallScore - a.overallScore ||
      b.totalActivities - a.totalActivities ||
      b.streak - a.streak;
  }

  const publicList = eligible
    .filter((c) => c.showOnLeaderboard)
    .sort(comparator);

  const totalRanked = publicList.length;

  const formatRow = (c, rank) => ({
    rank,
    displayName: c.displayName,
    initials: c.initials,
    avatarUrl: c.avatarUrl,
    isCurrentUser: c.userId === currentUid,
    overallScore: c.overallScore,
    totalActivities: c.totalActivities,
    streak: c.streak,
    oirCount: c.oirCount,
    oirAvgAccuracy: c.oirAvgAccuracy,
    oirBestAccuracy: c.oirBestAccuracy,
    oirRating: c.oirRating,
    oirUniqueMocks: c.oirUniqueMocks,
    oirAvgPaceSec: c.oirAvgPaceSec,
    ppdtCount: c.ppdtCount,
    ppdtAvgScore: c.ppdtAvgScore,
    ppdtBestStory: c.ppdtBestStory,
    writtenCount: c.writtenCount,
    writtenAvgAccuracy: c.writtenAvgAccuracy,
    writtenBestAccuracy: c.writtenBestAccuracy,
    writtenUniqueMocks: c.writtenUniqueMocks,
    writtenExams: c.writtenExams,
    studioFinalized: c.studioFinalized,
    studioTotal: c.studioTotal,
  });

  const entries = publicList.slice(0, TOP_LIMIT).map((c, idx) => formatRow(c, idx + 1));

  // Locate current user's standing (even if outside Top 50 or opted out)
  const currentUserRaw = candidates.find((c) => c.userId === currentUid) || null;
  const publicIdx = publicList.findIndex((c) => c.userId === currentUid);

  let currentUserEntry = null;
  if (currentUserRaw) {
    const rank = publicIdx >= 0 ? publicIdx + 1 : null;
    const topPercent =
      rank && totalRanked > 0 ? Math.max(1, Math.ceil((rank / totalRanked) * 100)) : null;

    currentUserEntry = {
      ...formatRow(currentUserRaw, rank),
      showOnLeaderboard: currentUserRaw.showOnLeaderboard,
      topPercent,
    };
  }

  return {
    entries,
    totalRanked,
    currentUserEntry,
  };
}

async function getLeaderboard({ tab = "overall", period = "all", currentUserId }) {
  const normalizedTab = VALID_TABS.has(String(tab || "").toLowerCase())
    ? String(tab).toLowerCase()
    : "overall";
  const normalizedPeriod = VALID_PERIODS.has(String(period || "").toLowerCase())
    ? String(period).toLowerCase()
    : "all";

  // Streak is always evaluated against current consecutive days (all-time dates)
  const effectivePeriod = normalizedTab === "streak" ? "all" : normalizedPeriod;
  const snapshot = await buildSnapshot(effectivePeriod);
  const ranked = rankBoard(snapshot.candidates, normalizedTab, currentUserId);

  return {
    tab: normalizedTab,
    period: effectivePeriod,
    generatedAt: snapshot.generatedAt,
    ...ranked,
  };
}

module.exports = {
  VALID_TABS,
  VALID_PERIODS,
  formatLeaderboardName,
  clearLeaderboardCache,
  getLeaderboard,
};
