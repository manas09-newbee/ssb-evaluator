const SOURCE_META = {
  piq_based: {
    label: "PIQ-Based",
    hint: "Grounded directly in the details you supplied in your PIQ.",
  },
  partially_personalized: {
    label: "Partially Personalized",
    hint: "Combines your PIQ facts with illustrative framing — add your own specifics.",
  },
  illustrative: {
    label: "Illustrative Example",
    hint: "No specific PIQ detail was supplied for this area — adapt with your real experiences.",
  },
};

function QuestionWorkspace({
  question,
  index,
  total,
  showModelAnswer,
  onToggleModelAnswer,
  onPrev,
  onNext,
}) {
  const source = SOURCE_META[question.answerSource] || SOURCE_META.illustrative;
  const formattedNum = String(question.number || index + 1).padStart(2, "0");
  const formattedTotal = String(total || 20).padStart(2, "0");

  return (
    <article className="studio-panel">
      <div className="studio-panel-header">
        <div className="studio-question-meta">
          <span className="studio-question-num">
            Question {formattedNum} of {formattedTotal}
          </span>
          <span className="badge badge-secondary" style={{ fontSize: "11px" }}>
            {question.categoryLabel}
          </span>
          <span
            className={`studio-source-badge studio-source-${question.answerSource}`}
            title={source.hint}
          >
            {source.label}
          </span>
          {question.isCompleted && (
            <span className="badge badge-success" style={{ fontSize: "11px" }}>
              Final Saved
            </span>
          )}
        </div>
      </div>

      <div className="studio-panel-body">
        <h2 className="studio-question-text">{question.question}</h2>

        {question.whyGenerated && (
          <div className="studio-why-box">
            <strong>Why this question was generated:</strong> {question.whyGenerated}
          </div>
        )}

        <div className="studio-nav-row">
          <button
            type="button"
            className={`btn btn-sm ${showModelAnswer ? "btn-outline" : "btn-accent"}`}
            onClick={onToggleModelAnswer}
          >
            {showModelAnswer ? "Hide Model Answer" : "Reveal Model Answer"}
          </button>

          <div style={{ display: "flex", gap: "var(--space-xs)" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onPrev}
              disabled={index <= 0}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onNext}
              disabled={index >= total - 1}
            >
              Next Question
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default QuestionWorkspace;
