import { useState } from "react";

const SOURCE_LABELS = {
  piq_based: {
    label: "PIQ-based",
    hint: "Grounded directly in details you provided in your PIQ.",
  },
  partially_personalized: {
    label: "Partially personalized",
    hint: "Combines your PIQ details with framing prompts — add your own specifics.",
  },
  illustrative: {
    label: "Illustrative",
    hint: "No specific PIQ detail was supplied — adapt with your real experiences.",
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
  const [showWhy, setShowWhy] = useState(false);

  const source = SOURCE_LABELS[question.answerSource] || SOURCE_LABELS.illustrative;
  const num = question.number || index + 1;

  return (
    <article className="studio-question-block" aria-label={`Question ${num}`}>
      <div className="studio-question-meta">
        <span className="is-index">
          Question {num} of {total || 20}
        </span>
        <span className="studio-sep">·</span>
        <span>{question.categoryLabel}</span>
        <span className="studio-sep">·</span>
        <span title={source.hint}>{source.label}</span>
        {question.isCompleted && (
          <>
            <span className="studio-sep">·</span>
            <span className="is-saved-text">Saved</span>
          </>
        )}
      </div>

      <h2 className="studio-question-heading">{question.question}</h2>

      {question.whyGenerated && (
        <div className="studio-why-toggle">
          <button
            type="button"
            className="st-btn-link"
            onClick={() => setShowWhy((v) => !v)}
            aria-expanded={showWhy}
          >
            <span>Why this question matters</span>
            <span aria-hidden="true">{showWhy ? "▾" : "▸"}</span>
          </button>
          {showWhy && (
            <div className="studio-why-content">{question.whyGenerated}</div>
          )}
        </div>
      )}

      <div className="studio-question-actions">
        <button
          type="button"
          className="st-btn st-btn-secondary"
          onClick={onToggleModelAnswer}
          aria-expanded={showModelAnswer}
        >
          {showModelAnswer ? "Hide model answer" : "Reveal model answer"}
        </button>

        <nav className="studio-prev-next" aria-label="Question navigation">
          <button
            type="button"
            className="st-btn st-btn-ghost"
            onClick={onPrev}
            disabled={index <= 0}
          >
            ← Previous
          </button>
          <button
            type="button"
            className="st-btn st-btn-ghost"
            onClick={onNext}
            disabled={index >= total - 1}
          >
            Next →
          </button>
        </nav>
      </div>
    </article>
  );
}

export default QuestionWorkspace;
