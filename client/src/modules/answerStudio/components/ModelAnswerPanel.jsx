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

  return (
    <section className="studio-card" aria-label="Model answer guide">
      <div className="studio-card-head">
        <h3 className="studio-card-title">Model answer</h3>
        <button type="button" className="st-btn-link" onClick={onCollapse}>
          Hide
        </button>
      </div>

      <div className="studio-card-body">
        <p className="studio-model-note">
          Structure guide only — adapt with your own facts and phrasing rather
          than memorizing verbatim.
        </p>

        <p className="studio-model-prose">{question.modelAnswer}</p>

        {question.modelAnswerRationale && (
          <p className="studio-model-rationale">
            <strong>Why this works:</strong> {question.modelAnswerRationale}
          </p>
        )}

        <div className="studio-open-grid">
          <div className="studio-open-section">
            <h4>PIQ details used</h4>
            {detailsUsed.length > 0 ? (
              <ul>
                {detailsUsed.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>
                No specific PIQ details were supplied here — add your own real
                context below.
              </p>
            )}
          </div>

          <div className="studio-open-section">
            <h4>Details to add</h4>
            {missingDetails.length > 0 ? (
              <ul>
                {missingDetails.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p>
                Baseline details are covered. Personalize with one concrete
                example.
              </p>
            )}
          </div>

          {tips.length > 0 && (
            <div className="studio-open-section">
              <h4>Personalization tips</h4>
              <ul>
                {tips.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {reflections.length > 0 && (
            <div className="studio-open-section">
              <h4>Reflection questions</h4>
              <ul>
                {reflections.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {followUps.length > 0 && (
          <div className="studio-open-full studio-open-section">
            <h4>Likely follow-up questions</h4>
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
