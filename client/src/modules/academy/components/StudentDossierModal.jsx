import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { InlineSpinner, LoadingSkeleton, ErrorNotice } from "../../../components/common/FeedbackUI";
import { useToast } from "../../../context/useToast";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getStudentDossier, addMentorRemark } from "../services/academyService";

function StudentDossierModal({ studentId, onClose, onRemarkAdded }) {
  const { toast } = useToast();
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [moduleName, setModuleName] = useState("GENERAL");
  const [readinessTag, setReadinessTag] = useState("Borderline");
  const [remark, setRemark] = useState("");
  const [actionItem, setActionItem] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getStudentDossier(studentId)
      .then((data) => {
        if (!active) return;
        setDossier(data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Could not load student dossier."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [studentId]);

  const handleAddRemark = async (e) => {
    e.preventDefault();
    if (saving || remark.trim().length < 3) {
      toast.error("Write a remark of at least 3 characters.");
      return;
    }

    setSaving(true);
    try {
      const res = await addMentorRemark({
        studentId,
        module: moduleName,
        readinessTag,
        remark: remark.trim(),
        actionItem: actionItem.trim(),
      });
      setDossier((prev) =>
        prev ? { ...prev, remarks: [res.remark, ...(prev.remarks || [])] } : prev
      );
      setRemark("");
      setActionItem("");
      toast.success("Mentor remark saved to student profile.");
      onRemarkAdded();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save remark."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ac-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="ac-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ac-modal-header">
          <div>
            <span className="tech-text ac-eyebrow">CANDIDATE DOSSIER &amp; MENTOR REVIEW</span>
            <h2 style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
              {dossier?.student?.name || "Loading Candidate..."}
            </h2>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Close ✕
          </button>
        </div>

        <div className="ac-modal-body">
          {loading ? (
            <LoadingSkeleton variant="card" label="Loading student reports..." />
          ) : error ? (
            <ErrorNotice message={error} />
          ) : (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                <span><strong>Email:</strong> {dossier.student.email}</span>
                <span><strong>Batch:</strong> {dossier.student.batchName}</span>
                {dossier.studioProgress && (
                  <span>
                    <strong>PIQ Studio:</strong> {dossier.studioProgress.completedCount}/
                    {dossier.studioProgress.totalQuestions} finalized
                  </span>
                )}
              </div>

              {/* Add Mentor Remark Form */}
              <form className="card" onSubmit={handleAddRemark}>
                <div className="card-header">
                  <strong style={{ fontSize: "var(--font-size-sm)" }}>
                    Add Mentor Coaching Remark
                  </strong>
                </div>
                <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div className="form-grid form-grid-2">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="rm-mod">
                        Module
                      </label>
                      <select
                        id="rm-mod"
                        className="form-control"
                        value={moduleName}
                        onChange={(e) => setModuleName(e.target.value)}
                      >
                        <option value="GENERAL">General SSB</option>
                        <option value="PPDT">PPDT Story &amp; OLQ</option>
                        <option value="OIR">OIR Reasoning</option>
                        <option value="WRITTEN">Written Mocks (CDS/AFCAT/ICG)</option>
                        <option value="INTERVIEW">PIQ / Interview Prep</option>
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" htmlFor="rm-tag">
                        Readiness Tag
                      </label>
                      <select
                        id="rm-tag"
                        className="form-control"
                        value={readinessTag}
                        onChange={(e) => setReadinessTag(e.target.value)}
                      >
                        <option value="Recommended Track">Recommended Track</option>
                        <option value="Borderline">Borderline</option>
                        <option value="Needs Attention">Needs Attention</option>
                      </select>
                    </div>
                  </div>

                  <textarea
                    className="form-control"
                    rows={2}
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="Specific assessor observation (e.g., Strong initiative in PPDT; improve speed on CDS Maths)."
                    required
                  />
                  <input
                    className="form-control"
                    value={actionItem}
                    onChange={(e) => setActionItem(e.target.value)}
                    placeholder="Next action item for student (optional)"
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                      {saving ? (
                        <>
                          <InlineSpinner size={14} /> Saving…
                        </>
                      ) : (
                        "Post Mentor Remark"
                      )}
                    </button>
                  </div>
                </div>
              </form>

              {/* Recent Written Exam Attempts */}
              <section>
                <h3 style={{ margin: "0 0 8px", fontSize: "var(--font-size-md)" }}>
                  Written Defence Mocks ({dossier.writtenAttempts.length})
                </h3>
                {dossier.writtenAttempts.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                    No CDS / AFCAT / Coast Guard mocks submitted yet.
                  </p>
                ) : (
                  <div className="ac-table-scroll">
                    <table className="ac-table">
                      <thead>
                        <tr>
                          <th>Exam</th>
                          <th className="num">Score</th>
                          <th className="num">Accuracy</th>
                          <th className="num">Report</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dossier.writtenAttempts.map((w) => (
                          <tr key={w._id}>
                            <td>
                              <span className="badge badge-outline">{w.examType}</span>{" "}
                              <strong style={{ color: "var(--color-text-primary)" }}>{w.mockTitle}</strong>
                            </td>
                            <td className="num">
                              {w.score} / {w.maxScore}
                            </td>
                            <td className="num">{w.accuracy}%</td>
                            <td className="num">
                              <Link
                                to={`/written/report/${w._id}`}
                                className="btn btn-outline btn-sm"
                                style={{ textDecoration: "none" }}
                              >
                                View
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Recent PPDT & OIR Summary */}
              <div className="form-grid form-grid-2">
                <section>
                  <h3 style={{ margin: "0 0 8px", fontSize: "var(--font-size-md)" }}>
                    Recent OIR Mocks ({dossier.oirAttempts.length})
                  </h3>
                  {dossier.oirAttempts.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                      No OIR attempts logged yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {dossier.oirAttempts.slice(0, 5).map((o) => (
                        <div key={o._id} className="ac-remark-item">
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--font-size-xs)" }}>
                            <strong>{o.mockTitle || `OIR Test (${o.totalQuestions} Qs)`}</strong>
                            <span className="badge badge-info">{o.oirRating || `${o.accuracy}%`}</span>
                          </div>
                          <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                            Accuracy: {o.accuracy}% • Score: {o.score}/{o.maxScore}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <h3 style={{ margin: "0 0 8px", fontSize: "var(--font-size-md)" }}>
                    Recent PPDT Runs ({dossier.ppdtReports.length})
                  </h3>
                  {dossier.ppdtReports.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                      No PPDT stories submitted yet.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {dossier.ppdtReports.slice(0, 5).map((p) => (
                        <div key={p.id} className="ac-remark-item">
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--font-size-xs)" }}>
                            <strong>Story: {p.storyScore ?? "—"}/10</strong>
                            <span>
                              {new Date(p.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                            </span>
                          </div>
                          {p.feedback && (
                            <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                              {p.feedback.slice(0, 140)}
                              {p.feedback.length > 140 ? "…" : ""}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Mentor Remarks History */}
              <section>
                <h3 style={{ margin: "0 0 8px", fontSize: "var(--font-size-md)" }}>
                  Mentor Remarks History ({dossier.remarks.length})
                </h3>
                {dossier.remarks.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                    No mentor remarks logged yet. Use the form above to record your first observation.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {dossier.remarks.map((rm) => (
                      <div key={rm.id} className="ac-remark-item">
                        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                            <span className="badge badge-outline">{rm.module}</span>
                            <span
                              className={`ac-status-pill ${
                                rm.readinessTag === "Recommended Track"
                                  ? "ac-status-recommended"
                                  : rm.readinessTag === "Needs Attention"
                                  ? "ac-status-attention"
                                  : "ac-status-borderline"
                              }`}
                            >
                              {rm.readinessTag}
                            </span>
                          </div>
                          <span style={{ fontSize: "11px", color: "var(--color-text-muted)" }}>
                            {rm.mentorName} •{" "}
                            {new Date(rm.createdAt).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                            })}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-primary)" }}>
                          {rm.remark}
                        </p>
                        {rm.actionItem && (
                          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-primary)", fontWeight: 600 }}>
                            Action Item: {rm.actionItem}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default StudentDossierModal;
