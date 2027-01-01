import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import { LoadingSkeleton, ErrorNotice } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getWrittenReport } from "../services/writtenService";
import "../styles/written.css";

function WrittenReportPage() {
  const { attemptId } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviewFilter, setReviewFilter] = useState("all");

  useEffect(() => {
    let active = true;
    getWrittenReport(attemptId)
      .then((data) => {
        if (!active) return;
        setReport(data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Unable to load this exam report."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attemptId]);

  if (loading) {
    return (
      <div className="layout-container wr-page">
        <Header />
        <LoadingSkeleton variant="page" label="Compiling exam scorecard..." />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="layout-container wr-page">
        <Header />
        <ErrorNotice message={error || "Report unavailable."} />
      </div>
    );
  }

  const { attempt, review = [] } = report;
  const filteredReview = review.filter((item) => {
    if (reviewFilter === "correct") return item.isCorrect;
    if (reviewFilter === "incorrect") return !item.isCorrect && !item.isSkipped;
    if (reviewFilter === "skipped") return item.isSkipped;
    return true;
  });

  const mins = Math.floor((attempt.timeTaken || 0) / 60);
  const secs = (attempt.timeTaken || 0) % 60;

  return (
    <div className="layout-container wr-page">
      <Header />

      <main className="wr-main">
        <section className="wr-hero">
          <div>
            <span className={`wr-exam-tag wr-exam-${attempt.examType} tech-text`}>
              {attempt.examType} SCORECARD
            </span>
            <h1 className="wr-title" style={{ marginTop: "6px" }}>
              {attempt.mockTitle}
            </h1>
            <p className="wr-subtitle">
              Marking rule: +{attempt.positiveMarks} correct
              {attempt.negativeMarks > 0
                ? ` / -${attempt.negativeMarks} wrong`
                : " / No negative marking"}{" "}
              • Completed in {mins}m {secs}s
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Link
              to={`/written/test/${encodeURIComponent(attempt.mockKey)}`}
              className="btn btn-primary btn-sm"
              style={{ textDecoration: "none" }}
            >
              Retake Mock
            </Link>
            <Link to="/written" className="btn btn-outline btn-sm" style={{ textDecoration: "none" }}>
              All Written Mocks
            </Link>
          </div>
        </section>

        {/* Top Scorecard Metrics */}
        <section className="wr-score-grid">
          <div className="wr-stat-box">
            <span className="wr-stat-lbl">Net Score</span>
            <span className="wr-stat-val">
              {attempt.score} / {attempt.maxScore}
            </span>
          </div>
          <div className="wr-stat-box">
            <span className="wr-stat-lbl">Accuracy</span>
            <span className="wr-stat-val">{attempt.accuracy}%</span>
          </div>
          <div className="wr-stat-box">
            <span className="wr-stat-lbl">Correct</span>
            <span className="wr-stat-val" style={{ color: "var(--color-success)" }}>
              {attempt.correctCount}
            </span>
          </div>
          <div className="wr-stat-box">
            <span className="wr-stat-lbl">Incorrect</span>
            <span className="wr-stat-val" style={{ color: "var(--color-danger)" }}>
              {attempt.incorrectCount}
            </span>
          </div>
          <div className="wr-stat-box">
            <span className="wr-stat-lbl">Skipped</span>
            <span className="wr-stat-val" style={{ color: "var(--color-text-muted)" }}>
              {attempt.skippedCount}
            </span>
          </div>
        </section>

        {/* Section-wise Breakdown */}
        {attempt.sectionBreakdown?.length > 0 && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
                Section-wise Performance
              </h2>
            </div>
            <div className="card-body wr-section-bars">
              {attempt.sectionBreakdown.map((sec) => (
                <div key={sec.section}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--font-size-sm)" }}>
                    <strong>{sec.section}</strong>
                    <span>
                      {sec.correct}/{sec.total} correct ({sec.accuracy}%) • {sec.incorrect} wrong • {sec.skipped} skipped
                    </span>
                  </div>
                  <div className="wr-bar-track">
                    <div className="wr-bar-fill" style={{ width: `${sec.accuracy}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Question-by-Question Review */}
        <section className="card">
          <div
            className="card-header"
            style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}
          >
            <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
              Answer Key &amp; Explanations ({filteredReview.length})
            </h2>
            <div className="wr-tabs">
              {[
                { id: "all", label: `All (${review.length})` },
                { id: "incorrect", label: `Wrong (${attempt.incorrectCount})` },
                { id: "correct", label: `Correct (${attempt.correctCount})` },
                { id: "skipped", label: `Skipped (${attempt.skippedCount})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`wr-tab${reviewFilter === f.id ? " active" : ""}`}
                  onClick={() => setReviewFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {filteredReview.map((item) => {
              const cls = item.isCorrect
                ? "correct"
                : item.isSkipped
                ? "skipped"
                : "incorrect";
              return (
                <article key={item.questionId} className={`wr-review-item ${cls}`}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                    <span className="badge badge-outline">
                      Q{item.index} • {item.section}
                    </span>
                    <span
                      className={`badge ${
                        item.isCorrect
                          ? "badge-success"
                          : item.isSkipped
                          ? "badge-outline"
                          : "badge-danger"
                      }`}
                    >
                      {item.isCorrect ? "Correct" : item.isSkipped ? "Skipped" : "Incorrect"}
                    </span>
                  </div>
                  <strong style={{ color: "var(--color-text-primary)", fontSize: "var(--font-size-sm)" }}>
                    {item.question}
                  </strong>
                  <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                    <strong>Your Answer:</strong> {item.selectedAnswer || "Unattempted"} &nbsp;|&nbsp;{" "}
                    <strong>Correct Answer:</strong>{" "}
                    <span style={{ color: "var(--color-success)", fontWeight: 700 }}>
                      {item.correctAnswer}
                    </span>
                  </div>
                  {item.explanation && (
                    <div className="wr-explanation">
                      <strong>Explanation:</strong> {item.explanation}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

export default WrittenReportPage;
