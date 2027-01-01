import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import {
  LoadingSkeleton,
  ErrorNotice,
  EmptyState,
} from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getWrittenMocks } from "../services/writtenService";
import "../styles/written.css";

const EXAM_FILTERS = [
  { id: "ALL", label: "All Exams" },
  { id: "CDS", label: "CDS (+1 / -0.33)" },
  { id: "AFCAT", label: "AFCAT (+3 / -1)" },
  { id: "ICG", label: "Coast Guard (+1 / 0)" },
  { id: "CUSTOM", label: "Academy Custom" },
];

function formatMarking(pos, neg) {
  return neg > 0 ? `+${pos} / -${neg}` : `+${pos} / No Negative`;
}

function WrittenHomePage() {
  const [filter, setFilter] = useState("ALL");
  const [mocks, setMocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const handleSelectFilter = useCallback(
    (next) => {
      if (next === filter) return;
      setLoading(true);
      setError("");
      setFilter(next);
    },
    [filter]
  );

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getWrittenMocks(filter)
      .then((data) => {
        if (!active) return;
        setMocks(data.mocks || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Failed to load Written Defence Mock tests."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filter, reloadKey]);

  const liveMocks = mocks.filter((m) => m.isAssignedLive);

  return (
    <div className="layout-container wr-page">
      <Header />

      <main className="wr-main">
        <section className="wr-hero">
          <div>
            <span className="tech-text wr-eyebrow">WRITTEN ENTRY PREPARATION</span>
            <h1 className="wr-title">Defence Written Mock Tests</h1>
            <p className="wr-subtitle">
              Timed CBT mock papers for UPSC CDS, IAF AFCAT, and Indian Coast Guard (ICG) with authentic marking schemes, section analytics, and instant answer explanations.
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-xs)", flexWrap: "wrap" }}>
            <Link to="/leaderboard" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
              Written Leaderboard
            </Link>
            <Link to="/academy" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
              Academy Portal
            </Link>
          </div>
        </section>

        <section aria-label="Exam category filter">
          <div className="wr-tabs" role="tablist">
            {EXAM_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`wr-tab${filter === f.id ? " active" : ""}`}
                onClick={() => handleSelectFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <LoadingSkeleton variant="page" label="Loading written mock papers..." />
        ) : error ? (
          <ErrorNotice message={error} onRetry={handleRetry} retryLabel="Retry Loading Mocks" />
        ) : (
          <>
            {/* Highlighted Live Exams pushed by Academy Mentor */}
            {liveMocks.length > 0 && (
              <section className="wr-live-section" aria-label="Live exams from your academy">
                <div className="wr-live-header">
                  <div>
                    <span className="wr-live-pill tech-text">LIVE FROM YOUR ACADEMY</span>
                    <h2 style={{ margin: "6px 0 0", fontSize: "var(--font-size-lg)" }}>
                      Assigned Batch Exams ({liveMocks.length})
                    </h2>
                  </div>
                  <Link to="/academy" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
                    View Batch Hub →
                  </Link>
                </div>

                <div className="wr-grid">
                  {liveMocks.map((mock) => (
                    <article key={`live-${mock.mockKey}`} className="wr-card is-live">
                      <div className="wr-card-top">
                        <span className={`wr-exam-tag wr-exam-${mock.examType} tech-text`}>
                          {mock.examType}
                        </span>
                        <span className="badge badge-warning">Live Batch Test</span>
                      </div>
                      <div className="wr-card-body">
                        <h3 className="wr-card-title">{mock.title}</h3>
                        {mock.instructions ? (
                          <p className="wr-card-desc">
                            <strong>Mentor note:</strong> {mock.instructions}
                          </p>
                        ) : (
                          <p className="wr-card-desc">{mock.description}</p>
                        )}
                        <div className="wr-meta-row">
                          <span className="wr-meta-chip">{mock.totalQuestions} Qs</span>
                          <span className="wr-meta-chip">{mock.durationMinutes} min</span>
                          <span className="wr-meta-chip">
                            {formatMarking(mock.positiveMarks, mock.negativeMarks)}
                          </span>
                          {mock.dueDate && (
                            <span className="wr-meta-chip">
                              Due {new Date(mock.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="wr-card-footer">
                        {mock.completed ? (
                          <span className="badge badge-success">
                            Best: {mock.bestAccuracy}% ({mock.bestScore})
                          </span>
                        ) : (
                          <span className="badge badge-outline">Not Attempted</span>
                        )}
                        <Link
                          to={`/written/test/${encodeURIComponent(mock.mockKey)}`}
                          className="btn btn-primary btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          {mock.completed ? "Retake Test" : "Start Live Test"}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Full Mock Catalog */}
            {mocks.length === 0 ? (
              <EmptyState
                title="No mock exams in this category yet"
                description={
                  filter === "CUSTOM"
                    ? "Join an Academy batch to access custom mentor-authored tests, or switch to CDS, AFCAT, or Coast Guard mocks."
                    : "Try switching to another exam category."
                }
                action={
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleSelectFilter("ALL")}
                  >
                    Show All Exams
                  </button>
                }
              />
            ) : (
              <section className="wr-grid" aria-label="Mock exam papers">
                {mocks.map((mock) => (
                  <article
                    key={mock.mockKey}
                    className={`wr-card${mock.isAssignedLive ? " is-live" : ""}`}
                  >
                    <div className="wr-card-top">
                      <span className={`wr-exam-tag wr-exam-${mock.examType} tech-text`}>
                        {mock.examType}
                      </span>
                      <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-text-muted)", fontWeight: 700 }}>
                        {formatMarking(mock.positiveMarks, mock.negativeMarks)}
                      </span>
                    </div>

                    <div className="wr-card-body">
                      <h3 className="wr-card-title">{mock.title}</h3>
                      <p className="wr-card-desc">{mock.description}</p>
                      <div className="wr-meta-row">
                        <span className="wr-meta-chip">{mock.totalQuestions} Questions</span>
                        <span className="wr-meta-chip">{mock.durationMinutes} Minutes</span>
                        {mock.sections?.map((sec) => (
                          <span key={sec} className="wr-meta-chip">
                            {sec}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="wr-card-footer">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        {mock.completed ? (
                          <>
                            <span className="badge badge-success">
                              Best {mock.bestAccuracy}%
                            </span>
                            {mock.latestAttemptId && (
                              <Link
                                to={`/written/report/${mock.latestAttemptId}`}
                                className="btn btn-outline btn-sm"
                                style={{ textDecoration: "none" }}
                              >
                                Report
                              </Link>
                            )}
                          </>
                        ) : (
                          <span className="badge badge-outline">Ready</span>
                        )}
                      </div>
                      <Link
                        to={`/written/test/${encodeURIComponent(mock.mockKey)}`}
                        className="btn btn-primary btn-sm"
                        style={{ textDecoration: "none" }}
                      >
                        {mock.completed ? "Retake" : "Start Mock"}
                      </Link>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default WrittenHomePage;
