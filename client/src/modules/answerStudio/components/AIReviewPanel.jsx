const ACTION_LABELS = {
  correct: "Grammar & clarity correction",
  improve: "Structure & expression",
  strengthen: "Depth & specificity",
  evaluate: "Answer evaluation",
};

const CRITERIA_LABELS = {
  relevance: "Relevance",
  clarity: "Clarity",
  authenticity: "Authenticity",
  completeness: "Completeness",
  specificity: "Specificity",
  communication: "Communication",
  followUpRisk: "Follow-up risk",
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

  const hasFeedbackLists =
    (Array.isArray(review.strengths) && review.strengths.length > 0) ||
    (Array.isArray(review.improvements) && review.improvements.length > 0) ||
    (Array.isArray(review.missingInformation) && review.missingInformation.length > 0) ||
    Boolean(review.consistencyNotes);

  return (
    <section className="studio-card" aria-label="AI review feedback">
      <div className="studio-card-head">
        <h3 className="studio-card-title">
          {ACTION_LABELS[review.action] || "AI feedback"}
        </h3>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {cached && (
            <span style={{ fontSize: "12px", color: "var(--st-text-muted)" }}>
              Cached
            </span>
          )}
          <button type="button" className="st-btn-link" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      </div>

      <div className="studio-card-body">
        {isStale && (
          <div
            className="studio-inline-notice is-warning"
            role="status"
            style={{ marginTop: 0, marginBottom: "16px" }}
          >
            <span>
              You edited your answer after this review. Run an AI action again
              for updated feedback.
            </span>
          </div>
        )}

        {hasSuggestion && (
          <>
            <div className="studio-diff-grid">
              <div className="studio-diff-col">
                <h4>Original</h4>
                <p>{review.originalAnswer}</p>
              </div>
              <div className="studio-diff-col is-suggested">
                <h4>Suggested</h4>
                <p>{review.suggestedAnswer}</p>
              </div>
            </div>

            <div className="studio-decision-row">
              <button
                type="button"
                className="st-btn st-btn-primary st-btn-sm"
                onClick={() => onAcceptSuggestion(review.suggestedAnswer)}
              >
                Accept suggestion
              </button>
              <button
                type="button"
                className="st-btn st-btn-secondary st-btn-sm"
                onClick={onEditManually}
              >
                Edit manually
              </button>
              <button
                type="button"
                className="st-btn st-btn-ghost st-btn-sm"
                onClick={onDismiss}
              >
                Keep original
              </button>
            </div>
          </>
        )}

        {review.explanationOfChanges && (
          <p className="studio-model-rationale" style={{ marginTop: 0, paddingTop: 0, borderTop: "none" }}>
            <strong>Explanation:</strong> {review.explanationOfChanges}
          </p>
        )}

        {Array.isArray(review.changesSummary) && review.changesSummary.length > 0 && (
          <div className="studio-open-full studio-open-section">
            <h4>Summary of changes</h4>
            <ul>
              {review.changesSummary.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {hasFeedbackLists && (
          <div className="studio-open-grid">
            {Array.isArray(review.strengths) && review.strengths.length > 0 && (
              <div className="studio-open-section">
                <h4>Strengths</h4>
                <ul>
                  {review.strengths.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(review.improvements) && review.improvements.length > 0 && (
              <div className="studio-open-section">
                <h4>Areas to improve</h4>
                <ul>
                  {review.improvements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(review.missingInformation) &&
              review.missingInformation.length > 0 && (
                <div className="studio-open-section">
                  <h4>Missing information</h4>
                  <ul>
                    {review.missingInformation.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

            {review.consistencyNotes && (
              <div className="studio-open-section">
                <h4>PIQ consistency note</h4>
                <p style={{ color: "var(--st-text-secondary)" }}>
                  {review.consistencyNotes}
                </p>
              </div>
            )}
          </div>
        )}

        {criteriaEntries.length > 0 && (
          <div className="studio-open-full studio-open-section">
            <h4>Descriptive criteria</h4>
            <div className="studio-criteria-list">
              {criteriaEntries.map(([key, text]) => (
                <div className="studio-criteria-row" key={key}>
                  <strong>{CRITERIA_LABELS[key] || key}</strong>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {Array.isArray(review.followUpQuestions) &&
          review.followUpQuestions.length > 0 && (
            <div className="studio-open-full studio-open-section">
              <h4>Follow-up questions to prepare for</h4>
              <ul>
                {review.followUpQuestions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

        <p className="studio-review-disclaimer">
          {review.assessmentNote ||
            "AI feedback is preparation guidance only and not an official or scientifically validated SSB assessment."}
        </p>
      </div>
    </section>
  );
}

export default AIReviewPanel;
