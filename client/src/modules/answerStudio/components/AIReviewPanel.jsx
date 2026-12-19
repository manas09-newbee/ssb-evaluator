const ACTION_LABELS = {
  correct: "Grammar & Clarity Correction",
  improve: "Structure & Expression Improvement",
  strengthen: "Depth & Specificity Strengthening",
  evaluate: "Descriptive Answer Evaluation",
};

const CRITERIA_LABELS = {
  relevance: "Relevance",
  clarity: "Clarity",
  authenticity: "Authenticity",
  completeness: "Completeness",
  specificity: "Specificity",
  communication: "Communication",
  followUpRisk: "Follow-Up Risk",
};

function AIReviewPanel({
  review,
  cached = false,
  isStale = false,
  onAcceptSuggestion,
  onEditManually,
  onDismiss,
}) {
  if (!review) return null;

  const hasSuggestion =
    Boolean(review.suggestedAnswer) &&
    review.suggestedAnswer.trim().length > 0 &&
    review.suggestedAnswer.trim() !== (review.originalAnswer || "").trim();

  const criteriaEntries = Object.entries(review.criteria || {}).filter(
    ([, val]) => typeof val === "string" && val.trim().length > 0
  );

  return (
    <section className="studio-panel studio-review-panel" aria-label="AI review feedback">
      <div className="studio-panel-header">
        <div>
          <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-info)", fontWeight: 700 }}>
            AI ASSISTANCE REVIEW
          </span>
          <h3 style={{ margin: "2px 0 0", fontSize: "var(--font-size-md)" }}>
            {ACTION_LABELS[review.action] || "Answer Review"}
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-xs)" }}>
          {cached && (
            <span className="badge badge-info" style={{ fontSize: "11px" }}>
              Cached Result
            </span>
          )}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onDismiss}
          >
            Dismiss
          </button>
        </div>
      </div>

      <div className="studio-panel-body">
        {isStale && (
          <div
            className="studio-banner studio-banner-warning"
            style={{ padding: "var(--space-xs) var(--space-md)", marginBottom: "var(--space-md)" }}
          >
            <div className="studio-banner-body">
              You edited your answer after this review was generated. Run an AI action again whenever you want updated feedback.
            </div>
          </div>
        )}

        {hasSuggestion && (
          <>
            <div className="studio-diff-grid">
              <div className="studio-diff-card is-original">
                <h4>Your Original Answer</h4>
                <p className="studio-compare-text">{review.originalAnswer}</p>
              </div>
              <div className="studio-diff-card is-suggested">
                <h4>Suggested Revision</h4>
                <p className="studio-compare-text">{review.suggestedAnswer}</p>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)", marginBottom: "var(--space-md)" }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAcceptSuggestion(review.suggestedAnswer)}
              >
                Accept Suggestion
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onEditManually}
              >
                Edit Manually
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onDismiss}
              >
                Keep My Original
              </button>
            </div>
          </>
        )}

        {review.explanationOfChanges && (
          <div className="studio-why-box" style={{ borderLeftColor: "var(--color-info)" }}>
            <strong>Explanation:</strong> {review.explanationOfChanges}
          </div>
        )}

        {Array.isArray(review.changesSummary) && review.changesSummary.length > 0 && (
          <div className="studio-detail-box" style={{ marginBottom: "var(--space-md)" }}>
            <h4>Summary of Changes</h4>
            <ul>
              {review.changesSummary.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="studio-detail-grid">
          {Array.isArray(review.strengths) && review.strengths.length > 0 && (
            <div className="studio-detail-box">
              <h4>Strengths</h4>
              <ul>
                {review.strengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(review.improvements) && review.improvements.length > 0 && (
            <div className="studio-detail-box">
              <h4>Areas to Improve</h4>
              <ul>
                {review.improvements.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(review.missingInformation) && review.missingInformation.length > 0 && (
            <div className="studio-detail-box">
              <h4>Missing Information</h4>
              <ul>
                {review.missingInformation.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {review.consistencyNotes && (
            <div className="studio-detail-box">
              <h4>PIQ Consistency Note</h4>
              <p style={{ margin: 0, fontSize: "var(--font-size-sm)", lineHeight: 1.5 }}>
                {review.consistencyNotes}
              </p>
            </div>
          )}
        </div>

        {criteriaEntries.length > 0 && (
          <div style={{ marginTop: "var(--space-md)" }}>
            <span className="studio-ai-toolbar-label">Descriptive Evaluation Criteria</span>
            <div className="studio-criteria-grid">
              {criteriaEntries.map(([key, text]) => (
                <div className="studio-criteria-item" key={key}>
                  <strong>{CRITERIA_LABELS[key] || key}</strong>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {Array.isArray(review.followUpQuestions) && review.followUpQuestions.length > 0 && (
          <div className="studio-detail-box" style={{ marginTop: "var(--space-md)", borderLeft: "3px solid var(--color-secondary)" }}>
            <h4>Follow-Up Questions Based on Your Answer</h4>
            <ul>
              {review.followUpQuestions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="studio-disclaimer" style={{ marginTop: "var(--space-md)", marginBottom: 0 }}>
          {review.assessmentNote ||
            "AI feedback is preparation guidance only and not an official or scientifically validated SSB assessment."}
        </div>
      </div>
    </section>
  );
}

export default AIReviewPanel;
