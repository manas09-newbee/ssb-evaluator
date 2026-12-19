function PreparationDashboard({
  preparation,
  versions = [],
  onSelectVersion,
  onRequestRegenerate,
  regenerating = false,
  piqChangedOnClient = false,
}) {
  const total = preparation.totalQuestions || preparation.questions?.length || 20;
  const completed =
    typeof preparation.completedCount === "number"
      ? preparation.completedCount
      : (preparation.questions || []).filter((q) => q.isCompleted).length;
  const awaiting = Math.max(0, total - completed);
  const progressPercent = Math.round((completed / total) * 100);
  const draftCount = (preparation.questions || []).filter(
    (q) => !q.isCompleted && (q.candidateAnswer?.draftText || "").trim().length > 0
  ).length;
  const showStaleBanner =
    preparation.isLatest &&
    (preparation.piqChangedSinceGeneration || piqChangedOnClient);

  return (
    <section className="studio-dashboard" aria-label="Preparation summary">
      <div className="studio-dashboard-top">
        <div className="studio-title-block">
          <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-primary)", fontWeight: 700 }}>
            PIQ ANSWER STUDIO • STAGE II PREPARATION
          </span>
          <h1>{preparation.candidateName || "Candidate"}</h1>
          <p className="studio-subtitle">
            {preparation.status === "archived"
              ? `Archived preparation v${preparation.version} — read/edit preserved answers anytime.`
              : `PIQ analyzed into ${total} personalized SSB interview questions & preparation examples (v${preparation.version || 1}).`}
          </p>
        </div>

        <div className="studio-meta-controls">
          {versions.length > 1 && (
            <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-text-muted)" }}>
                Version
              </span>
              <select
                className="studio-version-select"
                value={preparation._id}
                onChange={(e) => onSelectVersion(e.target.value)}
                aria-label="Switch preparation version"
              >
                {versions.map((v) => (
                  <option key={v._id} value={v._id}>
                    v{v.version} {v.isLatest ? "(Active)" : "(Archived)"} — {v.completedCount || 0}/{v.totalQuestions || 20} done
                  </option>
                ))}
              </select>
            </label>
          )}

          {preparation.isLatest && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onRequestRegenerate}
              disabled={regenerating}
            >
              {regenerating ? "Regenerating..." : "Regenerate 20 Questions"}
            </button>
          )}
        </div>
      </div>

      {showStaleBanner && (
        <div
          className="studio-banner studio-banner-warning"
          style={{ margin: "var(--space-md) var(--space-lg) 0", borderRadius: "var(--radius-xs)" }}
        >
          <div className="studio-banner-body">
            <strong>Your PIQ details changed after this preparation was generated.</strong>{" "}
            Your current drafts and saved answers remain completely safe. Regenerating will archive v{preparation.version || 1} so you can always revisit it.
          </div>
          <div className="studio-banner-actions">
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={onRequestRegenerate}
              disabled={regenerating}
            >
              Regenerate with Updated PIQ
            </button>
          </div>
        </div>
      )}

      <div className="studio-stats-row">
        <div className="studio-stat">
          <span className="studio-stat-label">Total Questions</span>
          <span className="studio-stat-value">{total}</span>
        </div>
        <div className="studio-stat">
          <span className="studio-stat-label">Final Answers Saved</span>
          <span className="studio-stat-value is-success">{completed}</span>
        </div>
        <div className="studio-stat">
          <span className="studio-stat-label">Drafts In Progress</span>
          <span className="studio-stat-value is-accent">{draftCount}</span>
        </div>
        <div className="studio-stat">
          <span className="studio-stat-label">Awaiting Final Answer</span>
          <span className="studio-stat-value">{awaiting}</span>
        </div>
      </div>

      <div className="studio-progress-wrap">
        <div className="studio-progress-header">
          <span>PREPARATION COMPLETION</span>
          <span>
            {completed} / {total} ({progressPercent}%)
          </span>
        </div>
        <div
          className="studio-progress-track"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="studio-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </section>
  );
}

export default PreparationDashboard;
