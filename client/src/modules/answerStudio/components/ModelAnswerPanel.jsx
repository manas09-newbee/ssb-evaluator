function ModelAnswerPanel({ question, onCollapse }) {
  const detailsUsed = Array.isArray(question.piqDetailsUsed) ? question.piqDetailsUsed : [];
  const missingDetails = Array.isArray(question.missingDetails) ? question.missingDetails : [];
  const tips = Array.isArray(question.personalizationTips) ? question.personalizationTips : [];
  const reflections = Array.isArray(question.reflectionQuestions)
    ? question.reflectionQuestions
    : [];
  const followUps = Array.isArray(question.suggestedFollowUps)
    ? question.suggestedFollowUps
    : [];

  return (
    <section className="studio-panel studio-model-panel" aria-label="Model answer guide">
      <div className="studio-panel-header">
        <div>
          <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-accent-hover)", fontWeight: 700 }}>
            PREPARATION EXAMPLE & STRUCTURE GUIDE
          </span>
          <h3 style={{ margin: "2px 0 0", fontSize: "var(--font-size-md)" }}>
            Suggested Model Answer
          </h3>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={onCollapse}
        >
          Collapse While Writing
        </button>
      </div>

      <div className="studio-panel-body">
        <div className="studio-disclaimer">
          <strong>Preparation example only — do not memorize verbatim.</strong> Use the structure below to draft an authentic answer grounded in your own life, facts, and decisions.
        </div>

        <div className="studio-model-text">{question.modelAnswer}</div>

        {question.modelAnswerRationale && (
          <div className="studio-why-box" style={{ borderLeftColor: "var(--color-accent)" }}>
            <strong>Why this answer works:</strong> {question.modelAnswerRationale}
          </div>
        )}

        <div className="studio-detail-grid">
          <div className="studio-detail-box">
            <h4>PIQ Details Used</h4>
            {detailsUsed.length > 0 ? (
              <ul>
                {detailsUsed.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
                No specific PIQ entries were supplied for this question — add your real details below.
              </p>
            )}
          </div>

          <div className="studio-detail-box">
            <h4>Missing Details To Add</h4>
            {missingDetails.length > 0 ? (
              <ul>
                {missingDetails.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
                Key baseline details are covered. Personalize with one concrete example.
              </p>
            )}
          </div>

          {tips.length > 0 && (
            <div className="studio-detail-box">
              <h4>Personalization Tips</h4>
              <ul>
                {tips.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {reflections.length > 0 && (
            <div className="studio-detail-box">
              <h4>Reflection Questions</h4>
              <ul>
                {reflections.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {followUps.length > 0 && (
          <div className="studio-detail-box" style={{ marginTop: "var(--space-md)" }}>
            <h4>Likely Follow-Up Questions to Prepare For</h4>
            <ul>
              {followUps.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

export default ModelAnswerPanel;
