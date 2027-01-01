import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import {
  LoadingSkeleton,
  ErrorNotice,
  EmptyState,
} from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getLeaderboard } from "../services/leaderboardService";
import "../styles/leaderboard.css";

const TABS = [
  { id: "overall", label: "Overall SSB" },
  { id: "written", label: "Written Mocks" },
  { id: "oir", label: "OIR Mocks" },
  { id: "ppdt", label: "PPDT" },
  { id: "streak", label: "Daily Streak" },
];

const PERIODS = [
  { id: "all", label: "All-Time" },
  { id: "week", label: "This Week" },
];

function getPrimaryMetric(entry, tab) {
  if (!entry) return { value: "—", label: "" };
  if (tab === "written") {
    const exams = entry.writtenExams?.length ? entry.writtenExams.join(" / ") : "Written";
    return {
      value: `${entry.writtenBestAccuracy}%`,
      label: `Avg ${entry.writtenAvgAccuracy}% • ${exams}`,
    };
  }
  if (tab === "oir") {
    return {
      value: `${entry.oirBestAccuracy}%`,
      label: entry.oirRating ? `${entry.oirRating} • Avg ${entry.oirAvgAccuracy}%` : `Avg ${entry.oirAvgAccuracy}%`,
    };
  }
  if (tab === "ppdt") {
    return {
      value: `${entry.ppdtAvgScore}/10`,
      label: `Best Story ${entry.ppdtBestStory}/10 • ${entry.ppdtCount} ${entry.ppdtCount === 1 ? "run" : "runs"}`,
    };
  }
  if (tab === "streak") {
    return {
      value: `${entry.streak} ${entry.streak === 1 ? "Day" : "Days"}`,
      label: `${entry.totalActivities} total ${entry.totalActivities === 1 ? "session" : "sessions"}`,
    };
  }
  return {
    value: `${entry.overallScore}`,
    label: `Readiness / 100 • ${entry.totalActivities} ${entry.totalActivities === 1 ? "activity" : "activities"}`,
  };
}

function getStandingStat(entry, tab) {
  if (!entry) return { value: "—", label: "Score" };
  if (tab === "written") {
    return { value: `${entry.writtenBestAccuracy}%`, label: "Best Written Mock" };
  }
  if (tab === "oir") {
    return { value: `${entry.oirBestAccuracy}%`, label: entry.oirRating || "Best OIR" };
  }
  if (tab === "ppdt") {
    return { value: `${entry.ppdtAvgScore}/10`, label: "PPDT Composite" };
  }
  if (tab === "streak") {
    return {
      value: `${entry.streak} ${entry.streak === 1 ? "Day" : "Days"}`,
      label: "Active Streak",
    };
  }
  return { value: `${entry.overallScore}/100`, label: "SSB Readiness" };
}

function Avatar({ avatarUrl, initials, displayName, small = false }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={displayName}
        className={small ? "lb-avatar-sm" : "lb-avatar"}
      />
    );
  }
  return (
    <span className={small ? "lb-avatar-sm-placeholder" : "lb-avatar-placeholder"} aria-hidden="true">
      {initials || "C"}
    </span>
  );
}

function LeaderboardPage() {
  const [tab, setTab] = useState("overall");
  const [period, setPeriod] = useState("all");
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  const handleSelectTab = useCallback(
    (nextTab) => {
      if (nextTab === tab) return;
      setLoading(true);
      setError("");
      setTab(nextTab);
    },
    [tab]
  );

  const handleSelectPeriod = useCallback(
    (nextPeriod) => {
      if (nextPeriod === period) return;
      setLoading(true);
      setError("");
      setPeriod(nextPeriod);
    },
    [period]
  );

  useEffect(() => {
    let active = true;
    const effectivePeriod = tab === "streak" ? "all" : period;

    getLeaderboard(tab, effectivePeriod)
      .then((data) => {
        if (!active) return;
        setBoard(data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            "Unable to load the Candidate Leaderboard right now. Please try again."
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, period, reloadKey]);

  const entries = board?.entries || [];
  const totalRanked = board?.totalRanked || 0;
  const me = board?.currentUserEntry || null;

  // Arrange top 3 podium visually as [2nd, 1st, 3rd] when 3+ candidates exist
  const topThree = entries.slice(0, 3);
  const podiumOrder =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <div className="layout-container lb-page">
      <Header />

      <main className="lb-main">
        {/* Page Hero */}
        <section className="lb-hero">
          <div>
            <span className="tech-text lb-hero-eyebrow">MERIT &amp; CONSISTENCY BOARD</span>
            <h1 className="lb-hero-title">Candidate Leaderboard</h1>
            <p className="lb-hero-subtitle">
              Track your SSB readiness across OIR mocks, PPDT story evaluations, PIQ Answer Studio progress, and daily preparation streaks.
            </p>
          </div>
          <div className="lb-hero-meta">
            {!loading && !error && (
              <span className="lb-ranked-pill tech-text">
                {totalRanked} Ranked {totalRanked === 1 ? "Candidate" : "Candidates"}
              </span>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleRefresh}
              disabled={loading}
            >
              Refresh
            </button>
          </div>
        </section>

        {/* Controls: Ranking Tabs + Timeframe Filter */}
        <section className="lb-controls" aria-label="Leaderboard filters">
          <div className="lb-tabs" role="tablist" aria-label="Ranking category">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`lb-tab${tab === t.id ? " active" : ""}`}
                onClick={() => handleSelectTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "streak" ? (
            <span className="lb-period-note tech-text">
              Ranked by current active consecutive days
            </span>
          ) : (
            <div className="lb-period-group" role="group" aria-label="Timeframe">
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`lb-period-btn${period === p.id ? " active" : ""}`}
                  onClick={() => handleSelectPeriod(p.id)}
                  aria-pressed={period === p.id}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Loading / Error / Content */}
        {loading ? (
          <LoadingSkeleton variant="page" label="Calculating candidate rankings..." />
        ) : error ? (
          <ErrorNotice
            message={error}
            onRetry={handleRefresh}
            retryLabel="Retry Leaderboard"
          />
        ) : (
          <>
            {/* Pinned Current User Standing */}
            {me && (
              <section
                className={`lb-standing${!me.showOnLeaderboard || !me.rank ? " lb-standing-muted" : ""}`}
                aria-label="Your standing"
              >
                <div className="lb-standing-left">
                  <div className={`lb-standing-rank-box${!me.rank ? " muted" : ""}`}>
                    <span className="tech-text lb-standing-rank-label">Your Rank</span>
                    <span className="lb-standing-rank-num">
                      {me.rank ? `#${me.rank}` : "—"}
                    </span>
                  </div>
                  <div className="lb-standing-info">
                    <div className="lb-standing-title">
                      <span>{me.displayName}</span>
                      <span className="lb-you-pill">You</span>
                      {me.topPercent && (
                        <span className="badge badge-outline badge-info">
                          Top {me.topPercent}%
                        </span>
                      )}
                    </div>
                    {!me.showOnLeaderboard ? (
                      <p className="lb-standing-desc">
                        You are currently hidden from public rankings.{" "}
                        <Link to="/profile" className="lb-footnote-link">
                          Enable visibility in Profile
                        </Link>{" "}
                        to appear on the board.
                      </p>
                    ) : me.rank ? (
                      <p className="lb-standing-desc">
                        Ranked #{me.rank} out of {totalRanked} active{" "}
                        {totalRanked === 1 ? "candidate" : "candidates"} on this board.
                      </p>
                    ) : (
                      <p className="lb-standing-desc">
                        Complete an activity in this category{period === "week" && tab !== "streak" ? " this week" : ""} to claim your rank.
                      </p>
                    )}
                  </div>
                </div>

                <div className="lb-standing-stats">
                  <div className="lb-standing-stat">
                    <span className="lb-standing-stat-val">
                      {getStandingStat(me, tab).value}
                    </span>
                    <span className="lb-standing-stat-lbl">
                      {getStandingStat(me, tab).label}
                    </span>
                  </div>
                  <div className="lb-standing-stat">
                    <span className="lb-standing-stat-val">{me.streak}d</span>
                    <span className="lb-standing-stat-lbl">Streak</span>
                  </div>
                </div>
              </section>
            )}

            {entries.length === 0 ? (
              <EmptyState
                title={
                  period === "week" && tab !== "streak"
                    ? "No ranked activity yet this week"
                    : "No ranked candidates yet"
                }
                description={
                  period === "week" && tab !== "streak"
                    ? "Be the first candidate on this week's merit board by finishing an OIR mock or PPDT evaluation."
                    : "Complete an OIR reasoning mock, PPDT story evaluation, or PIQ Answer Studio session to start the merit list."
                }
                action={
                  <>
                    <Link to="/oir" className="btn btn-primary btn-sm">
                      Start OIR Mock
                    </Link>
                    <Link to="/ppdt" className="btn btn-outline btn-sm">
                      Try PPDT
                    </Link>
                    {period === "week" && tab !== "streak" && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleSelectPeriod("all")}
                      >
                        View All-Time Board
                      </button>
                    )}
                  </>
                }
              />
            ) : (
              <>
                {/* Top 3 Podium */}
                <section className="lb-podium" aria-label="Top ranked candidates">
                  {podiumOrder.map((entry) => {
                    const metric = getPrimaryMetric(entry, tab);
                    const rankLabel =
                      entry.rank === 1
                        ? "1st Place"
                        : entry.rank === 2
                        ? "2nd Place"
                        : "3rd Place";

                    return (
                      <article
                        key={`${entry.rank}-${entry.displayName}`}
                        className={`lb-podium-card rank-${entry.rank}${entry.isCurrentUser ? " is-me" : ""}`}
                      >
                        <span className={`lb-medal-badge lb-medal-${entry.rank} tech-text`}>
                          #{entry.rank} • {rankLabel}
                        </span>
                        <Avatar
                          avatarUrl={entry.avatarUrl}
                          initials={entry.initials}
                          displayName={entry.displayName}
                        />
                        <h2 className="lb-podium-name">
                          <span>{entry.displayName}</span>
                          {entry.isCurrentUser && <span className="lb-you-pill">You</span>}
                        </h2>
                        <div className="lb-podium-primary">{metric.value}</div>
                        <div className="lb-podium-sub">{metric.label}</div>
                      </article>
                    );
                  })}
                </section>

                {/* Full Top-50 Rankings Table */}
                <section className="lb-table-card" aria-label="Full candidate rankings">
                  <div className="lb-table-header">
                    <h2 className="lb-table-title">
                      {TABS.find((t) => t.id === tab)?.label} Standings
                    </h2>
                    <p className="lb-table-caption">
                      Showing top {entries.length} of {totalRanked}{" "}
                      {totalRanked === 1 ? "candidate" : "candidates"}
                    </p>
                  </div>

                  <div className="lb-table-scroll">
                    <table className="lb-table">
                      <thead>
                        {tab === "written" ? (
                          <tr>
                            <th>Rank</th>
                            <th>Candidate</th>
                            <th className="num">Best Accuracy</th>
                            <th className="num">Avg Accuracy</th>
                            <th className="num">Mocks Done</th>
                            <th className="num">Exams Taken</th>
                          </tr>
                        ) : tab === "oir" ? (
                          <tr>
                            <th>Rank</th>
                            <th>Candidate</th>
                            <th className="num">Best Accuracy</th>
                            <th className="num">OIR Rating</th>
                            <th className="num">Avg Accuracy</th>
                            <th className="num">Mocks Done</th>
                            <th className="num">Avg Pace</th>
                          </tr>
                        ) : tab === "ppdt" ? (
                          <tr>
                            <th>Rank</th>
                            <th>Candidate</th>
                            <th className="num">Composite</th>
                            <th className="num">Best Story</th>
                            <th className="num">Evaluations</th>
                            <th className="num">Streak</th>
                          </tr>
                        ) : tab === "streak" ? (
                          <tr>
                            <th>Rank</th>
                            <th>Candidate</th>
                            <th className="num">Active Streak</th>
                            <th className="num">Total Sessions</th>
                            <th className="num">Overall SSB</th>
                          </tr>
                        ) : (
                          <tr>
                            <th>Rank</th>
                            <th>Candidate</th>
                            <th className="num">SSB Readiness</th>
                            <th className="num">OIR Avg</th>
                            <th className="num">PPDT Avg</th>
                            <th className="num">PIQ Studio</th>
                            <th className="num">Streak</th>
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {entries.map((entry) => (
                          <tr
                            key={`${entry.rank}-${entry.displayName}-${entry.isCurrentUser ? "me" : "c"}`}
                            className={entry.isCurrentUser ? "is-me" : undefined}
                          >
                            <td className="lb-rank-cell">
                              <span
                                className={`lb-rank-chip${entry.rank <= 3 ? ` top-${entry.rank}` : ""}`}
                              >
                                #{entry.rank}
                              </span>
                            </td>
                            <td>
                              <div className="lb-candidate-cell">
                                <Avatar
                                  avatarUrl={entry.avatarUrl}
                                  initials={entry.initials}
                                  displayName={entry.displayName}
                                  small
                                />
                                <span className="lb-candidate-name">{entry.displayName}</span>
                                {entry.isCurrentUser && <span className="lb-you-pill">You</span>}
                              </div>
                            </td>

                            {tab === "written" ? (
                              <>
                                <td className="num lb-primary-val">{entry.writtenBestAccuracy}%</td>
                                <td className="num">{entry.writtenAvgAccuracy}%</td>
                                <td className="num">{entry.writtenUniqueMocks || entry.writtenCount}</td>
                                <td className="num">
                                  {entry.writtenExams?.length ? entry.writtenExams.join(", ") : "—"}
                                </td>
                              </>
                            ) : tab === "oir" ? (
                              <>
                                <td className="num lb-primary-val">{entry.oirBestAccuracy}%</td>
                                <td className="num">
                                  <span className="badge badge-outline badge-info">
                                    {entry.oirRating || "—"}
                                  </span>
                                </td>
                                <td className="num">{entry.oirAvgAccuracy}%</td>
                                <td className="num">{entry.oirUniqueMocks || entry.oirCount}</td>
                                <td className="num">
                                  {entry.oirAvgPaceSec > 0 ? `${entry.oirAvgPaceSec}s/Q` : "—"}
                                </td>
                              </>
                            ) : tab === "ppdt" ? (
                              <>
                                <td className="num lb-primary-val">{entry.ppdtAvgScore}/10</td>
                                <td className="num">{entry.ppdtBestStory}/10</td>
                                <td className="num">{entry.ppdtCount}</td>
                                <td className="num">{entry.streak}d</td>
                              </>
                            ) : tab === "streak" ? (
                              <>
                                <td className="num lb-primary-val">
                                  {entry.streak} {entry.streak === 1 ? "Day" : "Days"}
                                </td>
                                <td className="num">{entry.totalActivities}</td>
                                <td className="num">{entry.overallScore}/100</td>
                              </>
                            ) : (
                              <>
                                <td className="num lb-primary-val">{entry.overallScore}/100</td>
                                <td className="num">
                                  {entry.oirCount > 0
                                    ? `${entry.oirAvgAccuracy}%${entry.oirRating ? ` (${entry.oirRating})` : ""}`
                                    : "—"}
                                </td>
                                <td className="num">
                                  {entry.ppdtCount > 0 ? `${entry.ppdtAvgScore}/10` : "—"}
                                </td>
                                <td className="num">
                                  {entry.studioFinalized > 0
                                    ? `${entry.studioFinalized}/${entry.studioTotal}`
                                    : "—"}
                                </td>
                                <td className="num">{entry.streak}d</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {/* Scoring & Privacy Notice */}
            <footer className="lb-footnote">
              <div>
                <strong>Scoring &amp; Privacy:</strong> Overall SSB Readiness (0–100) combines OIR accuracy &amp; mock coverage (40), PPDT story &amp; OLQ rating (35), PIQ Answer Studio progress (15), and active streak (10). Only first name and last initial are shown — emails and PIQ details remain strictly private.
              </div>
              <Link to="/profile" className="lb-footnote-link">
                Manage Visibility in Profile →
              </Link>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}

export default LeaderboardPage;
