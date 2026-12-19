import { Link } from "react-router-dom";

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
  const draftCount = (preparation.questions || []).filter(
    (q) => !q.isCompleted && (q.candidateAnswer?.draftText || "").trim().length > 0
  ).length;
  const progressPercent = Math.round((completed / total) * 100);
  const showStaleBanner =
    preparation.isLatest &&
    (preparation.piqChangedSinceGeneration || piqChangedOnClient);

  return (
    <header className="studio-header" aria-label="Preparation summary">
      <div className="studio-header-main">
        <div>
          <p className="studio-header-kicker">
            <span>SSB Interview Prep</span>
            {preparation.status === "archived" && (
              <>
                <span className="studio-sep">·</span>
                <span>Archived v{preparation.version}</span>
              </>
            )}
          </p>
          <h1 className="studio-header-title">
            {preparation.candidateName || "Candidate"}
          </h1>
        </div>

        <div className="studio-header-actions">
          {versions.length > 1 && (
            <select
              className="studio-version-select"
              value={preparation._id}
              onChange={(e) => onSelectVersion(e.target.value)}
              aria-label="Switch preparation version"
            >
              {versions.map((v) => (
                <option key={v._id} value={v._id}>
                  v{v.version} {v.isLatest ? "(Active)" : "(Archived)"} ·{" "}
                  {v.completedCount || 0}/{v.totalQuestions || 20}
                </option>
              ))}
            </select>
          )}

          {preparation.isLatest && (
            <button
              type="button"
              className="st-btn st-btn-secondary st-btn-sm"
              onClick={onRequestRegenerate}
              disabled={regenerating}
            >
              {regenerating ? "Regenerating…" : "Regenerate"}
            </button>
          )}

          <Link to="/piq" className="st-btn st-btn-ghost st-btn-sm">
            Edit PIQ Form
          </Link>
        </div>
      </div>

      <div className="studio-progress-bar-row">
        <div className="studio-progress-meta">
          <span>
            <strong>{total}</strong> Questions
          </span>
          <span className="studio-sep">·</span>
          <span>
            <strong>{completed}</strong> Completed
          </span>
          <span className="studio-sep">·</span>
          <span>
            <strong>{draftCount}</strong> {draftCount === 1 ? "Draft" : "Drafts"}
          </span>
        </div>

        <div
          className="studio-progress-track"
          role="progressbar"
          aria-label="Preparation completion"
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

      {showStaleBanner && (
        <div className="studio-inline-notice is-warning" role="status">
          <span>
            Your PIQ details changed since this set was generated. Your saved
            answers are safe — regenerate whenever you want an updated set.
          </span>
          <button
            type="button"
            className="st-btn st-btn-secondary st-btn-sm"
            onClick={onRequestRegenerate}
            disabled={regenerating}
          >
            Regenerate
          </button>
        </div>
      )}
    </header>
  );
}

export default PreparationDashboard;
