const { getLeaderboard, VALID_TABS, VALID_PERIODS } = require("./leaderboard.service");
const { isDatabaseError } = require("../../middleware/authentication");

const fetchLeaderboard = async (req, res, next) => {
  try {
    const rawTab = String(req.query.tab || "overall").trim().toLowerCase();
    const rawPeriod = String(req.query.period || "all").trim().toLowerCase();

    if (!VALID_TABS.has(rawTab)) {
      return res.status(400).json({
        code: "INVALID_TAB",
        message: "Invalid leaderboard tab. Expected one of: overall, oir, ppdt, written, streak.",
      });
    }

    if (!VALID_PERIODS.has(rawPeriod)) {
      return res.status(400).json({
        code: "INVALID_PERIOD",
        message: "Invalid period. Expected one of: all, week.",
      });
    }

    const data = await getLeaderboard({
      tab: rawTab,
      period: rawPeriod,
      currentUserId: req.user._id,
    });

    return res.json(data);
  } catch (err) {
    if (isDatabaseError(err)) return next(err);
    console.error("[Leaderboard Controller Error]:", err.message);
    return res.status(500).json({ message: "Failed to compile candidate leaderboard." });
  }
};

module.exports = { fetchLeaderboard };
