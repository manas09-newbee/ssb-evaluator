import { useState } from "react";

function countWords(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const SOURCE_GUIDANCE = {
  piq_based: {
    label: "PIQ-based",
    note: "Grounded in your PIQ details. Adapt the phrasing so it sounds naturally like you in conversation.",
    tone: "is-neutral",
  },
  partially_personalized: {
    label: "Partially personalized",
    note: "Uses your PIQ facts with bracketed prompts where a real incident or personal detail is still needed.",
    tone: "is-warning",
  },
  illustrative: {
    label: "Illustrative example",
    note: "No specific details were supplied in your PIQ for this topic. Replace every bracketed prompt with your real experience — do not present this as your actual history.",
    tone: "is-warning",
  },
};

function CollapsibleSection({ title, count, open, onToggle, children }) {
  return (
    <div className="studio-collapsible-item">
      <button
        type="button"
        className="studio-collapsible-trigger"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="studio-collapsible-title">
          <span>{title}</span>
          {typeof count === "number" && (
            <span className="studio-collapsible-count">{count}</span>
          )}
        </span>
        <span className="studio-collapsible-chevron" aria-hidden="true">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open && <div className="studio-collapsible-body">{children}</div>}
    </div>
  );
}

function ModelAnswerPanel({ question, onCollapse }) {
  const detailsUsed = Array.isArray(question.piqDetailsUsed)
    ? question.piqDetailsUsed
    : [];
  const missingDetails = Array.isArray(question.missingDetails)
    ? question.missingDetails
    : [];
  const tips = Array.isArray(question.personalizationTips)
    ? question.personalizationTips
    : [];
  const reflections = Array.isArray(question.reflectionQuestions)
    ? question.reflectionQuestions
    : [];
  const followUps = Array.isArray(question.suggestedFollowUps)
    ? question.suggestedFollowUps
    : [];

  const source = SOURCE_GUIDANCE[question.answerSource] || SOURCE_GUIDANCE.illustrative;
  const needsPersonalization =
    question.answerSource === "illustrative" ||
    question.answerSource === "partially_personalized";
  const wordCount = countWords(question.modelAnswer);

  const [openSections, setOpenSections] = useState(() => ({
    why: true,
    piq: false,
    missing: needsPersonalization && missingDetails.length > 0,
    tips: false,
    prep: false,
  }));

  const toggle = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const hasPrepPrompts = reflections.length > 0 || followUps.length > 0;

  return (
    <section className="studio-card" aria-label="Model answer guide">
      <div className="studio-card-head">
        <div className="studio-model-head-meta">
          <h3 className="studio-card-title">Model answer</h3>
          <span className="studio-model-wordcount">~{wordCount} words</span>
        </div>
        <button type="button" className="st-btn-link" onClick={onCollapse}>
          Hide
        </button>
      </div>

      <div className="studio-card-body">
        <p className={`studio-source-note ${source.tone}`}>
          <strong>{source.label}:</strong> {source.note}
        </p>

        <p className="studio-model-prose">{question.modelAnswer}</p>

        <div className="studio-collapsible-list">
          {question.modelAnswerRationale && (
            <CollapsibleSection
              title="Why this answer works"
              open={openSections.why}
              onToggle={() => toggle("why")}
            >
              <p className="studio-collapsible-text">
                {question.modelAnswerRationale}
              </p>
            </CollapsibleSection>
          )}

          <CollapsibleSection
            title="PIQ details used"
            count={detailsUsed.length}
            open={openSections.piq}
            onToggle={() => toggle("piq")}
          >
            {detailsUsed.length > 0 ? (
              <ul>
                {detailsUsed.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="studio-collapsible-muted">
                No specific PIQ details were available for this question — add
                your own real context when drafting below.
              </p>
            )}
          </CollapsibleSection>

          <CollapsibleSection
            title="Missing details to add"
            count={missingDetails.length}
            open={openSections.missing}
            onToggle={() => toggle("missing")}
          >
            {missingDetails.length > 0 ? (
              <ul>
                {missingDetails.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="studio-collapsible-muted">
                Core baseline details are covered. Personalize with one concrete
                example from memory.
              </p>
            )}
          </CollapsibleSection>

          {tips.length > 0 && (
            <CollapsibleSection
              title="Personalization suggestions"
              count={tips.length}
              open={openSections.tips}
              onToggle={() => toggle("tips")}
            >
              <ul>
                {tips.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </CollapsibleSection>
          )}

          {hasPrepPrompts && (
            <CollapsibleSection
              title="Reflection & follow-up prompts"
              count={reflections.length + followUps.length}
              open={openSections.prep}
              onToggle={() => toggle("prep")}
            >
              {reflections.length > 0 && (
                <div className="studio-prep-group">
                  <h5>Reflection prompts</h5>
                  <ul>
                    {reflections.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {followUps.length > 0 && (
                <div className="studio-prep-group">
                  <h5>Likely follow-up questions</h5>
                  <ul>
                    {followUps.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CollapsibleSection>
          )}
        </div>
      </div>
    </section>
  );
}

export default ModelAnswerPanel;
