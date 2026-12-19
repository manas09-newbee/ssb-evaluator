import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import { LoadingSkeleton, ErrorNotice, EmptyState } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getDashboardStats } from "../services/oirService";
import "../styles/oir.css";

function OIRHome() {
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState("all");
  const [count, setCount] = useState("25");
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const fetchStats = useCallback(() => {
    setLoading(true);
    setStatsError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getDashboardStats()
      .then((data) => {
        if (!cancelled) {
          setStats(data);
          setStatsError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatsError(
            getApiErrorMessage(err, "Could not load your OIR analytics right now.")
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

  const handleStartTest = () => {
    navigate("/oir/test", { state: { difficulty, count } });
  };

  return (
    <div className="layout-container oir-layout">
      <Header />
      <div className="card card-dossier" style={{ width: "100%", marginBottom: "var(--space-lg)" }}>
        <div className="card-dossier-inner">
          <div className="card-header">
            <h1 className="card-title">Officer Intelligence Rating (OIR)</h1>
            <span className="badge badge-info">Verbal &amp; Non-Verbal</span>
          </div>

          <div className="card-body">
            <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-lg)" }}>
              The OIR is the first phase of your Stage-1 screening testing. It measures verbal
              reasoning logic, mental mathematics, and visual shape manipulation.
            </p>

            <div className="form-grid form-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="oir-difficulty">Select Difficulty</label>
                <select
                  id="oir-difficulty"
                  className="form-control"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  <option value="all">Mixed (All Difficulties)</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="oir-count">Question Limit</label>
                <select
                  id="oir-count"
                  className="form-control"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                >
                  <option value="25">25 Questions</option>
                  <option value="50">50 Questions</option>
                  <option value="75">75 Questions</option>
                  <option value="100">100 Questions</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ width: "100%", marginTop: "var(--space-lg)" }}
              onClick={handleStartTest}
            >
              Start Evaluation Run
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Integration Block */}
      <div className="card card-dossier">
        <div className="card-dossier-inner">
          <div className="card-header card-header-accent">
            <h2 className="card-title">Your OIR Dashboard</h2>
          </div>
          <div className="card-body">
            {loading ? (
              <LoadingSkeleton variant="cards" label="Loading your OIR analytics..." />
            ) : statsError ? (
              <ErrorNotice
                message={statsError}
                onRetry={fetchStats}
                retryLabel="Retry Loading Stats"
              />
            ) : stats && stats.hasStats ? (
              <div>
                <div className="form-grid form-grid-3" style={{ marginBottom: "var(--space-lg)" }}>
                  <div
                    className="card"
                    style={{ backgroundColor: "var(--color-bg-base)", textAlign: "center" }}
                  >
                    <div className="card-body">
                      <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                        TOTAL ATTEMPTS
                      </span>
                      <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>{stats.totalAttempts}</h3>
                    </div>
                  </div>
                  <div
                    className="card"
                    style={{ textAlign: "center", backgroundColor: "var(--color-bg-base)" }}
                  >
                    <div className="card-body">
                      <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                        HIGHEST SCORE
                      </span>
                      <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>{stats.highestScore}%</h3>
                    </div>
                  </div>
                  <div
                    className="card"
                    style={{ textAlign: "center", backgroundColor: "var(--color-bg-base)" }}
                  >
                    <div className="card-body">
                      <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                        AVERAGE SCORE
                      </span>
                      <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>{stats.averageScore}%</h3>
                    </div>
                  </div>
                </div>

                <div className="form-grid form-grid-2">
                  <div className="card">
                    <div className="card-header">
                      <h3 style={{ fontSize: "var(--font-size-md)", margin: 0 }}>
                        Recent Testing Log
                      </h3>
                    </div>
                    <div className="card-body">
                      <ul style={{ padding: 0 }}>
                        {stats.recentAttempts.map((attempt, index) => {
                          const pct =
                            attempt.maxScore > 0
                              ? Math.round((attempt.score / attempt.maxScore) * 100)
                              : 0;
                          return (
                            <li
                              key={attempt._id || index}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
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
                                {attempt.difficulty} Run ({attempt.totalQuestions || 25} Q)
                              </Link>
                              <span className="badge badge-outline badge-info">{pct}%</span>
                            </li>
                          );
                        })}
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
                            style={{ width: "80px", fontSize: "var(--font-size-xs)" }}
                          >
                            Test #{idx + 1}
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
              </div>
            ) : (
              <EmptyState
                compact
                title="No OIR attempts yet"
                description="Complete your first evaluation run above to unlock score trends, accuracy tracking, and category breakdowns."
                action={
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleStartTest}>
                    Start First OIR Run
                  </button>
                }
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default OIRHome;