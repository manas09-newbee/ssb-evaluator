const crypto = require("crypto");
const Academy = require("../../models/Academy");
const Batch = require("../../models/Batch");
const User = require("../../models/User");
const OIRAttempt = require("../../models/OIRAttempt");
const PPDTReport = require("../../models/PPDTReport");
const WrittenAttempt = require("../../models/WrittenAttempt");
const InterviewPreparation = require("../../models/InterviewPreparation");
const MentorRemark = require("../../models/MentorRemark");
const { computeOirRating } = require("../oir/oir.service");
const { calculateStreak } = require("../profile/profile.controller");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateJoinCode(prefix = "SSB") {
  const cleanPrefix = String(prefix || "SSB")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4) || "SSB";

  const bytes = crypto.randomBytes(4);
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${cleanPrefix}-${suffix}`;
}

async function generateUniqueJoinCode(prefix = "SSB") {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateJoinCode(prefix);
    const exists = await Batch.findOne({ joinCode: code });
    if (!exists) return code;
  }
  return `${String(prefix || "SSB").slice(0, 3).toUpperCase()}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

async function resolveMentorAcademy(user) {
  if (!user) return null;
  if (user.academyId) {
    const acad = await Academy.findById(user.academyId);
    if (acad) {
      const uid = String(user._id);
      const isOwner = String(acad.owner) === uid;
      const isMentorList =
        Array.isArray(acad.mentors) && acad.mentors.some((m) => String(m) === uid);
      if (isOwner || isMentorList || user.role === "admin") {
        return acad;
      }
    }
  }
  const owned = await Academy.findOne({ owner: user._id });
  return owned || null;
}

function computePpdtComposite(report) {
  const story = Number(report?.storyScore);
  const olqVals = Object.values(report?.olqScores || {}).filter(
    (v) => typeof v === "number" && !Number.isNaN(v) && v > 0
  );
  const avgOlq =
    olqVals.length > 0 ? olqVals.reduce((s, v) => s + v, 0) / olqVals.length : null;
  if (Number.isFinite(story) && story > 0 && avgOlq !== null) {
    return Math.round((story * 0.45 + avgOlq * 0.55) * 10) / 10;
  }
  if (Number.isFinite(story) && story > 0) return Math.round(story * 10) / 10;
  if (avgOlq !== null) return Math.round(avgOlq * 10) / 10;
  return 0;
}

function deriveReadinessStatus(metrics, latestRemark) {
  if (latestRemark?.readinessTag) {
    return latestRemark.readinessTag;
  }
  if (metrics.totalActivities === 0 || (metrics.daysSinceActive !== null && metrics.daysSinceActive >= 7)) {
    return "Needs Attention";
  }
  if (
    metrics.overallScore >= 65 ||
    metrics.oirBestAccuracy >= 75 ||
    metrics.writtenBestAccuracy >= 70
  ) {
    return "Recommended Track";
  }
  if (
    (metrics.oirCount > 0 && metrics.oirAvgAccuracy < 45) ||
    (metrics.writtenCount > 0 && metrics.writtenAvgAccuracy < 45)
  ) {
    return "Needs Attention";
  }
  return "Borderline";
}

function buildBatchLeaderboard(students) {
  const rankBy = (list, comparator) =>
    list
      .slice()
      .sort(comparator)
      .map((s, idx) => ({
        rank: idx + 1,
        studentId: s.id,
        name: s.name,
        batchName: s.batchName,
        avatarUrl: s.avatarUrl,
        overallScore: s.overallScore,
        oirBestAccuracy: s.oirBestAccuracy,
        oirAvgAccuracy: s.oirAvgAccuracy,
        oirRating: s.oirRating,
        ppdtAvgScore: s.ppdtAvgScore,
        ppdtCount: s.ppdtCount,
        writtenBestAccuracy: s.writtenBestAccuracy,
        writtenAvgAccuracy: s.writtenAvgAccuracy,
        writtenCount: s.writtenCount,
        streak: s.streak,
        totalActivities: s.totalActivities,
        readinessStatus: s.readinessStatus,
      }));

  return {
    overall: rankBy(
      students.filter((s) => s.totalActivities > 0),
      (a, b) => b.overallScore - a.overallScore || b.totalActivities - a.totalActivities
    ),
    oir: rankBy(
      students.filter((s) => s.oirCount > 0),
      (a, b) => b.oirBestAccuracy - a.oirBestAccuracy || b.oirAvgAccuracy - a.oirAvgAccuracy
    ),
    ppdt: rankBy(
      students.filter((s) => s.ppdtCount > 0),
      (a, b) => b.ppdtAvgScore - a.ppdtAvgScore || b.ppdtCount - a.ppdtCount
    ),
    written: rankBy(
      students.filter((s) => s.writtenCount > 0),
      (a, b) =>
        b.writtenBestAccuracy - a.writtenBestAccuracy ||
        b.writtenAvgAccuracy - a.writtenAvgAccuracy ||
        b.writtenCount - a.writtenCount
    ),
    streak: rankBy(
      students.filter((s) => s.streak > 0 || s.totalActivities > 0),
      (a, b) => b.streak - a.streak || b.totalActivities - a.totalActivities
    ),
  };
}

async function buildAcademyDashboard(academy, batchIdFilter = null) {
  const batches = await Batch.find({ academy: academy._id }).sort({ createdAt: -1 });
  const batchById = new Map(batches.map((b) => [String(b._id), b]));

  const ownerId = String(academy.owner);
  const mentorIds = new Set([ownerId, ...(academy.mentors || []).map((m) => String(m))]);

  const userFilter = { academyId: academy._id };
  if (batchIdFilter && batchById.has(String(batchIdFilter))) {
    userFilter.batchId = batchIdFilter;
  }

  const allAcademyUsers = await User.find(userFilter).select(
    "_id name email avatarUrl role batchId lastLogin createdAt isActive"
  );

  // Exclude academy owner/mentors from the student roster (unless they explicitly enrolled in a batch)
  const studentDocs = allAcademyUsers.filter(
    (u) => u.isActive !== false && (!mentorIds.has(String(u._id)) || Boolean(u.batchId))
  );

  const studentIdSet = new Set(studentDocs.map((s) => String(s._id)));

  // Fetch all activity records across the academy's students
  const [oirAll, ppdtAll, writtenAll, prepAll, remarksAll] = await Promise.all([
    OIRAttempt.find({}).select("user mockId accuracy score totalQuestions oirRating createdAt"),
    PPDTReport.find({}).select("user storyScore olqScores createdAt"),
    WrittenAttempt.find({}).select(
      "user mockKey examType mockTitle score maxScore accuracy createdAt"
    ),
    InterviewPreparation.find({ isLatest: true }).select(
      "user completedCount totalQuestions progressPercent updatedAt createdAt"
    ),
    MentorRemark.find({ academy: academy._id }).sort({ createdAt: -1 }),
  ]);

  const oirByUser = new Map();
  for (const a of oirAll) {
    const uid = String(a.user);
    if (!studentIdSet.has(uid)) continue;
    if (!oirByUser.has(uid)) oirByUser.set(uid, []);
    oirByUser.get(uid).push(a);
  }

  const ppdtByUser = new Map();
  for (const r of ppdtAll) {
    const uid = String(r.user);
    if (!studentIdSet.has(uid)) continue;
    if (!ppdtByUser.has(uid)) ppdtByUser.set(uid, []);
    ppdtByUser.get(uid).push(r);
  }

  const writtenByUser = new Map();
  for (const w of writtenAll) {
    const uid = String(w.user);
    if (!studentIdSet.has(uid)) continue;
    if (!writtenByUser.has(uid)) writtenByUser.set(uid, []);
    writtenByUser.get(uid).push(w);
  }

  const prepByUser = new Map();
  for (const p of prepAll) {
    const uid = String(p.user);
    if (!studentIdSet.has(uid)) continue;
    prepByUser.set(uid, p);
  }

  const remarksByUser = new Map();
  for (const rm of remarksAll) {
    const uid = String(rm.student);
    if (!studentIdSet.has(uid)) continue;
    if (!remarksByUser.has(uid)) remarksByUser.set(uid, []);
    remarksByUser.get(uid).push(rm);
  }

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const roster = studentDocs.map((s) => {
    const uid = String(s._id);
    const oirList = oirByUser.get(uid) || [];
    const ppdtList = ppdtByUser.get(uid) || [];
    const writtenList = writtenByUser.get(uid) || [];
    const latestPrep = prepByUser.get(uid) || null;
    const remarks = remarksByUser.get(uid) || [];

    const oirCount = oirList.length;
    const oirAvgAccuracy =
      oirCount > 0
        ? Math.round(
            (oirList.reduce((sum, x) => sum + (Number(x.accuracy) || 0), 0) / oirCount) * 10
          ) / 10
        : 0;
    const oirBestAccuracy =
      oirCount > 0 ? Math.max(...oirList.map((x) => Number(x.accuracy) || 0)) : 0;
    const oirRating = oirCount > 0 ? computeOirRating(oirBestAccuracy).grade : null;

    const ppdtCount = ppdtList.length;
    const ppdtAvgScore =
      ppdtCount > 0
        ? Math.round(
            (ppdtList.reduce((sum, x) => sum + computePpdtComposite(x), 0) / ppdtCount) * 10
          ) / 10
        : 0;
    const ppdtBestStory =
      ppdtCount > 0 ? Math.max(...ppdtList.map((x) => Number(x.storyScore) || 0)) : 0;

    const writtenCount = writtenList.length;
    const writtenAvgAccuracy =
      writtenCount > 0
        ? Math.round(
            (writtenList.reduce((sum, x) => sum + (Number(x.accuracy) || 0), 0) /
              writtenCount) *
              10
          ) / 10
        : 0;
    const writtenBestAccuracy =
      writtenCount > 0 ? Math.max(...writtenList.map((x) => Number(x.accuracy) || 0)) : 0;

    const studioFinalized = Number(latestPrep?.completedCount) || 0;
    const studioTotal = Number(latestPrep?.totalQuestions) || 20;

    const activityDates = [
      ...oirList.map((x) => x.createdAt),
      ...ppdtList.map((x) => x.createdAt),
      ...writtenList.map((x) => x.createdAt),
      ...(latestPrep ? [latestPrep.updatedAt || latestPrep.createdAt] : []),
    ].filter(Boolean);

    const streakDates = [...activityDates];
    if (streakDates.length > 0 && s.lastLogin) streakDates.push(s.lastLogin);
    const streak = calculateStreak(streakDates);

    const lastActiveMs =
      activityDates.length > 0
        ? Math.max(...activityDates.map((d) => new Date(d).getTime()))
        : s.lastLogin
        ? new Date(s.lastLogin).getTime()
        : null;
    const lastActiveAt = lastActiveMs ? new Date(lastActiveMs).toISOString() : null;
    const daysSinceActive =
      lastActiveMs !== null ? Math.floor((nowMs - lastActiveMs) / (24 * 60 * 60 * 1000)) : null;

    const totalActivities =
      oirCount + ppdtCount + writtenCount + (latestPrep ? 1 : 0);

    // Unified academy readiness index (0-100): OIR 30 + PPDT 25 + Written 25 + PIQ Studio 10 + Streak 10
    const oirPts = oirCount > 0 ? (oirAvgAccuracy / 100) * 30 : 0;
    const ppdtPts = ppdtCount > 0 ? (Math.min(10, ppdtAvgScore) / 10) * 25 : 0;
    const writtenPts = writtenCount > 0 ? (writtenAvgAccuracy / 100) * 25 : 0;
    const studioPts = latestPrep
      ? Math.min(1, studioFinalized / Math.max(1, studioTotal)) * 10
      : 0;
    const streakPts = Math.min(10, streak);
    const overallScore =
      Math.round((oirPts + ppdtPts + writtenPts + studioPts + streakPts) * 10) / 10;

    const latestRemark = remarks[0] || null;
    const batchDoc = s.batchId ? batchById.get(String(s.batchId)) : null;

    const metrics = {
      id: uid,
      name: s.name,
      email: s.email,
      avatarUrl: s.avatarUrl || null,
      batchId: s.batchId ? String(s.batchId) : null,
      batchName: batchDoc ? batchDoc.name : "Unassigned",
      overallScore,
      totalActivities,
      streak,
      oirCount,
      oirAvgAccuracy,
      oirBestAccuracy,
      oirRating,
      ppdtCount,
      ppdtAvgScore,
      ppdtBestStory,
      writtenCount,
      writtenAvgAccuracy,
      writtenBestAccuracy,
      studioFinalized,
      studioTotal,
      lastActiveAt,
      daysSinceActive,
      remarksCount: remarks.length,
      latestRemark: latestRemark
        ? {
            id: String(latestRemark._id),
            module: latestRemark.module,
            readinessTag: latestRemark.readinessTag,
            remark: latestRemark.remark,
            actionItem: latestRemark.actionItem,
            mentorName: latestRemark.mentorName,
            createdAt: latestRemark.createdAt,
          }
        : null,
    };

    metrics.readinessStatus = deriveReadinessStatus(metrics, latestRemark);
    return metrics;
  });

  // Sort roster by overallScore desc then name asc
  roster.sort((a, b) => b.overallScore - a.overallScore || a.name.localeCompare(b.name));

  // Compute batch KPI summary
  const totalStudents = roster.length;
  const activeLast7Days = roster.filter(
    (s) => s.lastActiveAt && nowMs - new Date(s.lastActiveAt).getTime() <= sevenDaysMs
  ).length;
  const needsAttentionCount = roster.filter(
    (s) => s.readinessStatus === "Needs Attention"
  ).length;
  const recommendedTrackCount = roster.filter(
    (s) => s.readinessStatus === "Recommended Track"
  ).length;

  const withOir = roster.filter((s) => s.oirCount > 0);
  const withPpdt = roster.filter((s) => s.ppdtCount > 0);
  const withWritten = roster.filter((s) => s.writtenCount > 0);

  const avgOirAccuracy =
    withOir.length > 0
      ? Math.round(
          (withOir.reduce((sum, s) => sum + s.oirAvgAccuracy, 0) / withOir.length) * 10
        ) / 10
      : 0;
  const avgPpdtScore =
    withPpdt.length > 0
      ? Math.round(
          (withPpdt.reduce((sum, s) => sum + s.ppdtAvgScore, 0) / withPpdt.length) * 10
        ) / 10
      : 0;
  const avgWrittenAccuracy =
    withWritten.length > 0
      ? Math.round(
          (withWritten.reduce((sum, s) => sum + s.writtenAvgAccuracy, 0) /
            withWritten.length) *
            10
        ) / 10
      : 0;

  const totalSubmissions = roster.reduce((sum, s) => sum + s.totalActivities, 0);

  // Batch counts per batch
  const batchCounts = new Map();
  const allStudentsForCounts = batchIdFilter
    ? await User.find({ academyId: academy._id }).select("_id batchId isActive")
    : studentDocs;
  for (const u of allStudentsForCounts) {
    if (u.isActive === false || !u.batchId) continue;
    const bid = String(u.batchId);
    batchCounts.set(bid, (batchCounts.get(bid) || 0) + 1);
  }

  const batchList = batches.map((b) => ({
    id: String(b._id),
    name: b.name,
    targetExam: b.targetExam,
    joinCode: b.joinCode,
    isActive: b.isActive !== false,
    studentCount: batchCounts.get(String(b._id)) || 0,
    createdAt: b.createdAt,
  }));

  const alerts = roster
    .filter((s) => s.readinessStatus === "Needs Attention")
    .slice(0, 8)
    .map((s) => ({
      studentId: s.id,
      name: s.name,
      batchName: s.batchName,
      reason:
        s.totalActivities === 0
          ? "No mock tests attempted yet"
          : s.daysSinceActive >= 7
          ? `Inactive for ${s.daysSinceActive} days`
          : s.writtenCount > 0 && s.writtenAvgAccuracy < 45
          ? `Low Written Exam avg (${s.writtenAvgAccuracy}%)`
          : s.oirCount > 0 && s.oirAvgAccuracy < 45
          ? `Low OIR avg (${s.oirAvgAccuracy}%)`
          : "Flagged by mentor for coaching",
    }));

  return {
    academy: {
      id: String(academy._id),
      name: academy.name,
      city: academy.city || "",
      tagline: academy.tagline || "",
    },
    selectedBatchId: batchIdFilter ? String(batchIdFilter) : "all",
    batches: batchList,
    kpis: {
      totalStudents,
      activeLast7Days,
      needsAttentionCount,
      recommendedTrackCount,
      avgOirAccuracy,
      avgPpdtScore,
      avgWrittenAccuracy,
      totalSubmissions,
    },
    alerts,
    roster,
    batchLeaderboard: buildBatchLeaderboard(roster),
  };
}

function csvEscape(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildBatchCsvReport(dashboard) {
  const headers = [
    "Candidate Name",
    "Email",
    "Batch",
    "Readiness Status",
    "Overall Readiness (/100)",
    "OIR Rating",
    "OIR Avg %",
    "OIR Mocks",
    "PPDT Avg (/10)",
    "PPDT Runs",
    "Written Exam Avg %",
    "Written Mocks",
    "PIQ Studio Finalized",
    "Active Streak (Days)",
    "Last Active",
    "Latest Mentor Remark",
  ];

  const rows = dashboard.roster.map((s) =>
    [
      s.name,
      s.email,
      s.batchName,
      s.readinessStatus,
      s.overallScore,
      s.oirRating || "N/A",
      s.oirCount > 0 ? s.oirAvgAccuracy : "N/A",
      s.oirCount,
      s.ppdtCount > 0 ? s.ppdtAvgScore : "N/A",
      s.ppdtCount,
      s.writtenCount > 0 ? s.writtenAvgAccuracy : "N/A",
      s.writtenCount,
      `${s.studioFinalized}/${s.studioTotal}`,
      s.streak,
      s.lastActiveAt ? new Date(s.lastActiveAt).toISOString().slice(0, 10) : "Never",
      s.latestRemark?.remark || "",
    ]
      .map(csvEscape)
      .join(",")
  );

  return [headers.map(csvEscape).join(","), ...rows].join("\n");
}

module.exports = {
  generateJoinCode,
  generateUniqueJoinCode,
  resolveMentorAcademy,
  buildAcademyDashboard,
  buildBatchCsvReport,
};
