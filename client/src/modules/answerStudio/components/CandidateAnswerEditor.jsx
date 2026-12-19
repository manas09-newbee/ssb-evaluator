import { useState } from "react";

function countWords(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const AI_ACTIONS = [
  { key: "correct", label: "Correct", hint: "Fix grammar, spelling, and clarity" },
  { key: "improve", label: "Improve", hint: "Sharpen flow and structure" },
  { key: "strengthen", label: "Strengthen", hint: "Deepen reflection and specifics" },
  { key: "evaluate", label: "Evaluate", hint: "Review strengths, gaps, and follow-ups" },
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

  const statusLabel =
    {
      idle: hasSavedFinal ? "Final saved" : "Auto-saves draft",
      unsaved: "Unsaved changes",
      saving: "Saving…",
      saved_draft: "Draft saved",
      saved_final: "Final answer saved",
      conflict: "Reload latest version to save",
      error: saveError || "Could not save draft",
    }[saveStatus] || "Ready";

  return (
    <section className="studio-card" aria-label="Your answer editor">
      <div className="studio-card-head">
        <h3 className="studio-card-title">Your answer</h3>
        <span
          className={`studio-save-status ${statusClass}`}
          role="status"
          aria-live="polite"
        >
          {statusLabel}
        </span>
      </div>

      <div className="studio-editor-wrap">
        <textarea
          ref={textareaRef}
          className="studio-textarea"
          value={draftText}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder="Write your honest answer in your own words. Drafts auto-save without overwriting your saved final answer."
          maxLength={5000}
          aria-label="Your answer"
        />

        <div className="studio-editor-bar">
          <div className="studio-editor-counts">
            <span>
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
            <span className="studio-sep">·</span>
            <span>{draftText.length} / 5000</span>
            <span className="studio-sep">·</span>
            <button
              type="button"
              className="st-btn-link"
              onClick={() => setShowCompare((v) => !v)}
              aria-expanded={showCompare}
            >
              {showCompare ? "Hide comparison" : "Compare with model"}
            </button>
            {draftDiffersFromFinal && (
              <>
                <span className="studio-sep">·</span>
                <button
                  type="button"
                  className="st-btn-link"
                  onClick={() => setShowSavedFinal((v) => !v)}
                  aria-expanded={showSavedFinal}
                >
                  {showSavedFinal ? "Hide saved final" : "Saved final"}
                </button>
              </>
            )}
          </div>

          <div className="studio-editor-actions">
            <button
              type="button"
              className="st-btn st-btn-secondary"
              onClick={onSaveDraft}
              disabled={saveStatus === "saving"}
            >
              Save draft
            </button>
            <button
              type="button"
              className="st-btn st-btn-primary"
              onClick={onSaveFinal}
              disabled={saveStatus === "saving" || draftText.trim().length === 0}
            >
              Save final answer
            </button>
          </div>
        </div>

        {showSavedFinal && draftDiffersFromFinal && (
          <div className="studio-drawer">
            <div className="studio-drawer-head">
              <h4>Previously saved final answer</h4>
              <button
                type="button"
                className="st-btn st-btn-secondary st-btn-sm"
                onClick={() => {
                  onRestoreFinal();
                  setShowSavedFinal(false);
                }}
              >
                Restore to editor
              </button>
            </div>
            <p className="studio-compare-col" style={{ margin: 0, fontSize: "13.5px", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
              {savedFinalText}
            </p>
          </div>
        )}

        {showCompare && (
          <div className="studio-drawer">
            <div className="studio-compare-cols">
              <div className="studio-compare-col">
                <h5>Your current draft</h5>
                <p>{draftText.trim() || "Nothing written yet."}</p>
              </div>
              <div className="studio-compare-col">
                <h5>Model answer</h5>
                <p>{question.modelAnswer}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="studio-ai-strip">
        <div className="studio-ai-controls">
          <span className="studio-ai-label">AI assistant</span>
          <div className="studio-segmented" role="group" aria-label="AI review actions">
            {AI_ACTIONS.map((item) => {
              const isLoading = reviewLoadingAction === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`studio-seg-btn${isLoading ? " is-loading" : ""}`}
                  title={item.hint}
                  disabled={!canRequestAI}
                  onClick={() => onRequestReview(item.key)}
                >
                  {isLoading ? `${item.label}…` : item.label}
                </button>
              );
            })}
          </div>
        </div>

        <span className="studio-ai-hint">
          {draftText.trim().length < 5
            ? "Write a short answer first to enable AI feedback."
            : "AI suggests edits below and never replaces your text automatically."}
        </span>

        {reviewError && (
          <div
            className="studio-inline-notice is-danger"
            role="alert"
            style={{ width: "100%", marginTop: "4px" }}
          >
            <span>{reviewError}</span>
          </div>
        )}
      </div>
    </section>
  );
}

export default CandidateAnswerEditor;
