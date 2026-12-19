import { useState } from "react";

function countWords(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const AI_ACTIONS = [
  { key: "correct", label: "Correct", hint: "Fix grammar, spelling & clarity only" },
  { key: "improve", label: "Improve", hint: "Make flow sharper & more structured" },
  { key: "strengthen", label: "Strengthen", hint: "Deepen reflection & honest specifics" },
  { key: "evaluate", label: "Evaluate", hint: "Review strengths, gaps & follow-ups" },
];

function CandidateAnswerEditor({
  question,
  draftText,
  onChangeText,
  saveStatus,
  saveError,
  onSaveDraft,
  onSaveFinal,
  onRestoreFinal,
  onRequestReview,
  reviewLoadingAction,
  reviewError,
  textareaRef,
}) {
  const [showCompare, setShowCompare] = useState(false);
  const [showSavedFinal, setShowSavedFinal] = useState(false);

  const savedFinalText = (question.candidateAnswer?.finalText || "").trim();
  const hasSavedFinal = savedFinalText.length > 0;
  const draftDiffersFromFinal =
    hasSavedFinal && draftText.trim() !== savedFinalText;
  const wordCount = countWords(draftText);
  const canRequestAI = draftText.trim().length >= 5 && !reviewLoadingAction;

  const statusClass =
    saveStatus === "error" || saveStatus === "conflict"
      ? "is-error"
      : saveStatus === "unsaved" || saveStatus === "saving"
      ? "is-unsaved"
      : "is-saved";

  const statusLabel = {
    idle: hasSavedFinal ? "Final answer saved" : "Ready to write",
    unsaved: "Unsaved draft changes",
    saving: "Saving draft...",
    saved_draft: "Draft saved",
    saved_final: "Final answer saved",
    conflict: "Conflict — reload latest version",
    error: saveError || "Could not save draft",
  }[saveStatus] || "Ready";

  return (
    <section className="studio-panel studio-editor-panel" aria-label="Your answer editor">
      <div className="studio-panel-header">
        <div>
          <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-primary)", fontWeight: 700 }}>
            CANDIDATE WORKSPACE
          </span>
          <h3 style={{ margin: "2px 0 0", fontSize: "var(--font-size-md)" }}>
            Write Your Own Answer
          </h3>
        </div>
        <div className={`studio-editor-status ${statusClass}`} role="status" aria-live="polite">
          <span>{statusLabel}</span>
        </div>
      </div>

      <div className="studio-panel-body">
        <textarea
          ref={textareaRef}
          className="studio-textarea"
          value={draftText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Draft your honest answer here in your own words. Drafts auto-save without overwriting your saved final answer."
          maxLength={5000}
          aria-label="Your answer"
        />

        <div className="studio-editor-footer">
          <div className="studio-word-count">
            {wordCount} {wordCount === 1 ? "word" : "words"} • {draftText.length} / 5000 chars
          </div>

          <div className="studio-save-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowCompare((v) => !v)}
            >
              {showCompare ? "Hide Comparison" : "Compare with Model"}
            </button>
            {draftDiffersFromFinal && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowSavedFinal((v) => !v)}
              >
                {showSavedFinal ? "Hide Saved Final" : "View Saved Final"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onSaveDraft}
              disabled={saveStatus === "saving"}
            >
              Save Draft
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSaveFinal}
              disabled={saveStatus === "saving" || draftText.trim().length === 0}
            >
              Save Final Answer
            </button>
          </div>
        </div>

        {showSavedFinal && draftDiffersFromFinal && (
          <div className="studio-saved-final-box">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-sm)", flexWrap: "wrap", marginBottom: "var(--space-xs)" }}>
              <h4 style={{ margin: 0 }}>Previously Saved Final Answer</h4>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  onRestoreFinal();
                  setShowSavedFinal(false);
                }}
              >
                Restore to Editor
              </button>
            </div>
            <p className="studio-compare-text">{savedFinalText}</p>
          </div>
        )}

        {showCompare && (
          <div className="studio-compare-grid">
            <div className="studio-compare-card">
              <h4>Your Current Draft</h4>
              <p className="studio-compare-text">
                {draftText.trim() || "Nothing written yet."}
              </p>
            </div>
            <div className="studio-compare-card">
              <h4>Illustrative Model Answer</h4>
              <p className="studio-compare-text">{question.modelAnswer}</p>
            </div>
          </div>
        )}

        <div className="studio-ai-toolbar">
          <span className="studio-ai-toolbar-label">
            AI Answer Improvement Assistant (never auto-replaces your text)
          </span>
          <div className="studio-ai-btn-group">
            {AI_ACTIONS.map((item) => {
              const isLoading = reviewLoadingAction === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className="studio-ai-btn"
                  title={item.hint}
                  disabled={!canRequestAI}
                  onClick={() => onRequestReview(item.key)}
                >
                  {isLoading ? `Running ${item.label}...` : item.label}
                </button>
              );
            })}
          </div>
          {draftText.trim().length < 5 && (
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: "6px" }}>
              Write at least a short response before requesting AI assistance.
            </div>
          )}
          {reviewError && (
            <div
              className="studio-banner studio-banner-danger"
              style={{ marginTop: "var(--space-sm)", marginBottom: 0, padding: "var(--space-sm) var(--space-md)" }}
            >
              <div className="studio-banner-body">{reviewError}</div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default CandidateAnswerEditor;
