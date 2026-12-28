import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import { LoadingSkeleton, ErrorNotice, EmptyState } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getOirMocks, getDashboardStats } from "../services/oirService";
import "../styles/oir.css";

const LEVEL_BADGE_CLASS = {
  Foundation: "badge-success",
  "SSB Standard": "badge-info",
  "Board Challenge": "badge-danger",
};

function OIRHome() {
  const navigate = useNavigate();
  const [mocks, setMocks] = useState([]);
  const [summary, setSummary] = useState(null);
  const [stats, setStats] = useState(null);
  const [levelFilter, setLevelFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const reloadData = useCallback(() => {
    setLoading(true);
    setLoadError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getOirMocks(), getDashboardStats().catch(() => null)])
      .then(([mocksData, statsData]) => {
        if (cancelled) return;
        setMocks(Array.isArray(mocksData?.mocks) ? mocksData.mocks : []);
        setSummary(mocksData?.summary || null);
        setStats(statsData);
        setLoadError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            getApiErrorMessage(err, "Could not load OIR mock tests right now.")
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredMocks = useMemo(() => {
    if (levelFilter === "All") return mocks;
    return mocks.filter((m) => m.level === levelFilter);
  }, [mocks, levelFilter]);

  const handleStartMock = (mock) => {
    navigate(`/oir/test?mockId=${encodeURIComponent(mock.id)}`, {
      state: {
        mockId: mock.id,
        mockTitle: mock.title,
      },
    });
  };

  return (
    <div className="layout-container oir-layout">
      <Header />

      {/* Header & 10-Mock Series Card */}
      <div className="card card-dossier" style={{ width: "100%", marginBottom: "var(--space-lg)" }}>
        <div className="card-dossier-inner">
          <div className="card-header">
            <div>
              <h1 className="card-title" style={{ marginBottom: "2px" }}>
                Officer Intelligence Rating (OIR) — 10-Mock Series
              </h1>
              <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                500 UNIQUE VERIFIED QUESTIONS • ZERO REPEATS ACROSS MOCKS • 30 VERBAL/APTITUDE + 20 VISUAL SVGs EACH
              </span>
            </div>
            <span className="badge badge-info">10 Mocks × 50 Qs</span>
          </div>

          <div className="card-body">
            <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-md)" }}>
              Practice with 10 structured SSB-pattern mock booklets (50 questions, 25 minutes each)
              covering Arihant Quantitative Aptitude, Verbal Logic, and Non-Verbal Visual Reasoning.
              Every mock contains a completely distinct question set with zero overlap.
            </p>

            {/* Quick Summary Strip */}
            {summary && (
              <div className="form-grid form-grid-3" style={{ marginBottom: "var(--space-lg)" }}>
                <div className="card" style={{ backgroundColor: "var(--color-bg-base)", textAlign: "center", margin: 0 }}>
                  <div className="card-body" style={{ padding: "var(--space-sm)" }}>
                    <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                      MOCKS COMPLETED
                    </span>
                    <h3 style={{ margin: "4px 0 0 0" }}>
                      {summary.completedMocksCount} / {summary.totalMocks}
                    </h3>
                  </div>
                </div>
                <div className="card" style={{ backgroundColor: "var(--color-bg-base)", textAlign: "center", margin: 0 }}>
                  <div className="card-body" style={{ padding: "var(--space-sm)" }}>
                    <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                      BEST SCORE
                    </span>
                    <h3 style={{ margin: "4px 0 0 0" }}>
                      {summary.totalAttempts > 0 ? `${summary.highestScore}%` : "—"}
                    </h3>
                  </div>
                </div>
                <div className="card" style={{ backgroundColor: "var(--color-bg-base)", textAlign: "center", margin: 0 }}>
                  <div className="card-body" style={{ padding: "var(--space-sm)" }}>
                    <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                      AVG SSB OIR RATING
                    </span>
                    <h3 style={{ margin: "4px 0 0 0", color: "var(--color-primary)" }}>
                      {summary.overallOirRating || "Unrated"}
                    </h3>
                  </div>
                </div>
              </div>
            )}

            {/* Difficulty Tier Filter */}
            <div className="oir-mock-filters" role="group" aria-label="Filter mocks by level">
              {["All", "Foundation", "SSB Standard", "Board Challenge"].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`btn btn-sm ${levelFilter === lvl ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setLevelFilter(lvl)}
                >
                  {lvl === "All" ? `All Mocks (${mocks.length || 10})` : lvl}
                </button>
              ))}
            </div>

            {loading ? (
              <LoadingSkeleton variant="cards" label="Loading 10 OIR mock booklets..." />
            ) : loadError ? (
              <ErrorNotice
                message={loadError}
                onRetry={reloadData}
                retryLabel="Retry Loading Mocks"
              />
            ) : (
              <div className="oir-mock-grid">
                {filteredMocks.map((mock) => (
                  <article
                    key={mock.id}
                    className={`oir-mock-card${mock.completed ? " is-completed" : ""}`}
                  >
                    <div>
                      <div className="oir-mock-card-top">
                        <div>
                          <h2 className="oir-mock-title">{mock.title}</h2>
                          <p className="oir-mock-subtitle">{mock.subtitle}</p>
                        </div>
                        <span
                          className={`badge ${LEVEL_BADGE_CLASS[mock.level] || "badge-info"}`}
                        >
                          {mock.level}
                        </span>
                      </div>

                      <div className="oir-mock-meta tech-text">
                        <span>{mock.questionCount} Qs</span>
                        <span>&bull;</span>
                        <span>{mock.durationMinutes} min</span>
                        <span>&bull;</span>
                        <span>
                          {mock.verbalCount} Verbal + {mock.visualCount} Visual
                        </span>
                      </div>

                      <div className="oir-mock-score-strip tech-text">
                        {mock.completed ? (
                          <>
                            <span style={{ color: "var(--color-success)", fontWeight: 700 }}>
                              Best: {mock.bestAccuracy}% ({mock.bestOirRating})
                            </span>
                            <span style={{ color: "var(--color-text-muted)" }}>
                              {mock.attemptsCount} {mock.attemptsCount === 1 ? "run" : "runs"}
                            </span>
                          </>
                        ) : (
                          <>
                            <span style={{ color: "var(--color-text-muted)" }}>Not Attempted</span>
                            <span style={{ color: "var(--color-text-muted)" }}>
                              E:{mock.difficultyMix?.Easy} M:{mock.difficultyMix?.Medium} H:{mock.difficultyMix?.Hard}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="oir-mock-actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${mock.completed ? "btn-secondary" : "btn-primary"}`}
                        onClick={() => handleStartMock(mock)}
                      >
                        {mock.completed ? "Retake Mock" : "Start Mock"}
                      </button>
                      {mock.latestAttemptId && (
                        <Link
                          to={`/oir/report/${mock.latestAttemptId}`}
                          className="btn btn-outline btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          View Report
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Analytics & Recent Attempts Dashboard */}
      {!loading && !loadError && (
        <div className="card card-dossier">
          <div className="card-dossier-inner">
            <div className="card-header card-header-accent">
              <h2 className="card-title">Recent OIR History &amp; Trend</h2>
            </div>
            <div className="card-body">
              {stats && stats.hasStats ? (
                <div className="form-grid form-grid-2">
                  <div className="card">
                    <div className="card-header">
                      <h3 style={{ fontSize: "var(--font-size-md)", margin: 0 }}>
                        Recent Testing Log
                      </h3>
                    </div>
                    <div className="card-body">
                      <ul style={{ padding: 0, margin: 0, listStyle: "none" }}>
                        {stats.recentAttempts.map((attempt, index) => (
                          <li
                            key={attempt._id || index}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "var(--space-xs)",
                              marginBottom: "var(--space-xs)",
                              borderBottom: "1px solid var(--color-border)",
                              paddingBottom: "var(--space-xxs)",
                            }}
                          >
                            <Link
                              to={`/oir/report/${attempt._id}`}
                              className="tech-text"
                              style={{ textTransform: "capitalize" }}
                            >
                              {attempt.mockTitle ||
                                `${attempt.difficulty} Run (${attempt.totalQuestions || 50} Q)`}
                            </Link>
                            <span className="badge badge-outline badge-info">
                              {attempt.accuracy}% • {attempt.oirRating || "OIR"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <h3 style={{ fontSize: "var(--font-size-md)", margin: 0 }}>
                        Performance Trend
                      </h3>
                    </div>
                    <div
                      className="card-body"
                      style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
                    >
                      {stats.performanceTrend.slice(-5).map((point, idx) => (
                        <div
                          key={idx}
                          style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}
                        >
                          <span
                            className="tech-text"
                            style={{ width: "92px", fontSize: "var(--font-size-xs)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                          >
                            {point.label || `Test #${idx + 1}`}
                          </span>
                          <div
                            style={{
                              flexGrow: 1,
                              backgroundColor: "var(--color-border)",
                              height: "8px",
                              borderRadius: "var(--radius-sm)",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${point.scorePercent}%`,
                                backgroundColor: "var(--color-primary)",
                                height: "100%",
                              }}
                            />
                          </div>
                          <span className="tech-text" style={{ width: "40px", textAlign: "right" }}>
                            {point.scorePercent}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  compact
                  title="No OIR mocks completed yet"
                  description="Start with OIR Mock 1 above to unlock your SSB OIR Rating (OIR 1–5), speed pace, and category breakdown."
                  action={
                    mocks[0] ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleStartMock(mocks[0])}
                      >
                        Start OIR Mock 1
                      </button>
                    ) : null
                  }
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default OIRHome;