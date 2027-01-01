import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import {
  LoadingSkeleton,
  ErrorNotice,
  EmptyState,
  InlineSpinner,
} from "../../../components/common/FeedbackUI";
import { useAuth } from "../../../context/useAuth";
import { useToast } from "../../../context/useToast";
import { getApiErrorMessage } from "../../../utils/apiError";
import {
  getMyAcademyStatus,
  createAcademy,
  joinBatchByCode,
  leaveBatch,
  getAcademyDashboard,
  createBatch,
  updateBatch,
  removeStudentFromBatch,
  listAssignments,
  upsertAssignment,
  toggleAssignment,
  listCustomExams,
  downloadBatchCsv,
} from "../services/academyService";
import CustomExamBuilder from "../components/CustomExamBuilder";
import StudentDossierModal from "../components/StudentDossierModal";
import "../styles/academy.css";

const MENTOR_TABS = [
  { id: "overview", label: "Overview & Roster" },
  { id: "leaderboard", label: "Batch Leaderboard" },
  { id: "live-exams", label: "Live Exams" },
  { id: "builder", label: "Create Exam" },
  { id: "batches", label: "Batches" },
];

const BATCH_LB_CATS = [
  { id: "overall", label: "Overall" },
  { id: "written", label: "Written Mocks" },
  { id: "oir", label: "OIR Mocks" },
  { id: "ppdt", label: "PPDT" },
  { id: "streak", label: "Streak" },
];

function statusClass(status) {
  if (status === "Recommended Track") return "ac-status-recommended";
  if (status === "Needs Attention") return "ac-status-attention";
  return "ac-status-borderline";
}

function AcademyPage() {
  const { restoreSession } = useAuth();
  const { toast } = useToast();

  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Onboarding forms
  const [academyName, setAcademyName] = useState("");
  const [city, setCity] = useState("");
  const [initialBatchName, setInitialBatchName] = useState("CDS & SSB Batch 1");
  const [targetExam, setTargetExam] = useState("ALL");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [submittingForm, setSubmittingForm] = useState(false);

  // Mentor Command Center state
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedBatchId, setSelectedBatchId] = useState("all");
  const [dashboard, setDashboard] = useState(null);
  const [assignmentsData, setAssignmentsData] = useState({ assignments: [], catalog: [] });
  const [customExams, setCustomExams] = useState([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [batchLbTab, setBatchLbTab] = useState("overall");
  const [inspectStudentId, setInspectStudentId] = useState(null);

  // Push-Live exam form
  const [assignBatchId, setAssignBatchId] = useState("");
  const [assignMockKey, setAssignMockKey] = useState("cds-mock-1");
  const [assignDueDate, setAssignDueDate] = useState("");
  const [assignInstructions, setAssignInstructions] = useState("");
  const [assignSaving, setAssignSaving] = useState(false);

  // Create Batch form
  const [newBatchName, setNewBatchName] = useState("");
  const [newBatchTarget, setNewBatchTarget] = useState("ALL");
  const [creatingBatch, setCreatingBatch] = useState(false);

  const reloadAll = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadTick((t) => t + 1);
  }, []);

  const loadMentorWorkspace = useCallback(
    async (batchId) => {
      setDashLoading(true);
      try {
        const [dash, asgn, custom] = await Promise.all([
          getAcademyDashboard(batchId),
          listAssignments(batchId),
          listCustomExams(),
        ]);
        setDashboard(dash);
        setAssignmentsData(asgn);
        setCustomExams(custom.exams || []);
        if (!assignBatchId && dash.batches?.length > 0) {
          setAssignBatchId(dash.batches[0].id);
        }
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Failed to refresh academy data."));
      } finally {
        setDashLoading(false);
      }
    },
    [assignBatchId, toast]
  );

  useEffect(() => {
    let active = true;
    getMyAcademyStatus()
      .then(async (data) => {
        if (!active) return;
        setStatusData(data);
        setError("");
        if (data.mode === "mentor") {
          const initialBatch = data.batches?.[0]?.id || "";
          setAssignBatchId((prev) => prev || initialBatch);
          const [dash, asgn, custom] = await Promise.all([
            getAcademyDashboard("all"),
            listAssignments("all"),
            listCustomExams(),
          ]);
          if (!active) return;
          setDashboard(dash);
          setAssignmentsData(asgn);
          setCustomExams(custom.exams || []);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Failed to load Academy Portal."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleBatchFilterChange = (nextBatchId) => {
    setSelectedBatchId(nextBatchId);
    loadMentorWorkspace(nextBatchId);
  };

  const handleCreateAcademy = async (e) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm(true);
    try {
      const res = await createAcademy({
        academyName: academyName.trim(),
        city: city.trim(),
        initialBatchName: initialBatchName.trim() || "Batch 1",
        targetExam,
      });
      toast.success(`Academy created! Share code ${res.batch.joinCode} with your batch.`);
      await restoreSession();
      reloadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not create academy."));
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleJoinBatch = async (e) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm(true);
    try {
      const res = await joinBatchByCode(joinCodeInput.trim());
      toast.success(res.message);
      setJoinCodeInput("");
      await restoreSession();
      reloadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not join batch with that code."));
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleLeaveBatch = async () => {
    if (!window.confirm("Leave your current academy batch?")) return;
    try {
      await leaveBatch();
      toast.success("You have left the batch.");
      await restoreSession();
      reloadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not leave batch."));
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Copied join code ${code}`);
    } catch {
      toast.info(`Batch Join Code: ${code}`);
    }
  };

  const handlePushLiveExam = async (e) => {
    e.preventDefault();
    if (assignSaving || !assignBatchId || !assignMockKey) return;
    setAssignSaving(true);
    try {
      const res = await upsertAssignment({
        batchId: assignBatchId,
        mockKey: assignMockKey,
        isLive: true,
        dueDate: assignDueDate || null,
        instructions: assignInstructions.trim(),
      });
      toast.success(res.message || "Exam is now LIVE!");
      setAssignDueDate("");
      setAssignInstructions("");
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not push exam live."));
    } finally {
      setAssignSaving(false);
    }
  };

  const handleToggleAssignmentLive = async (assignment) => {
    try {
      await toggleAssignment(assignment.id, { isLive: !assignment.isLive });
      toast.success(
        assignment.isLive ? "Exam closed for batch." : "Exam re-opened LIVE for batch."
      );
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update assignment."));
    }
  };

  const handleCreateNewBatch = async (e) => {
    e.preventDefault();
    if (creatingBatch || newBatchName.trim().length < 2) return;
    setCreatingBatch(true);
    try {
      const res = await createBatch({
        name: newBatchName.trim(),
        targetExam: newBatchTarget,
      });
      toast.success(`Batch "${res.batch.name}" created (Code: ${res.batch.joinCode})`);
      setNewBatchName("");
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not create batch."));
    } finally {
      setCreatingBatch(false);
    }
  };

  const handleToggleBatchActive = async (batch) => {
    try {
      await updateBatch(batch.id, { isActive: !batch.isActive });
      toast.success(batch.isActive ? "Batch enrollment paused." : "Batch enrollment activated.");
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update batch."));
    }
  };

  const handleRegenerateCode = async (batch) => {
    if (!window.confirm(`Generate a brand-new join code for "${batch.name}"? Old code will stop working.`)) return;
    try {
      const res = await updateBatch(batch.id, { regenerateCode: true });
      toast.success(`New join code: ${res.batch.joinCode}`);
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not regenerate join code."));
    }
  };

  const handleRemoveStudent = async (student) => {
    if (!window.confirm(`Remove ${student.name} from ${student.batchName}?`)) return;
    try {
      await removeStudentFromBatch(student.batchId || "all", student.id);
      toast.success(`${student.name} removed from batch.`);
      await loadMentorWorkspace(selectedBatchId);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not remove student."));
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadBatchCsv(selectedBatchId);
      toast.success("Batch performance CSV downloaded.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to export CSV."));
    }
  };

  if (loading) {
    return (
      <div className="layout-container ac-page">
        <Header />
        <LoadingSkeleton variant="page" label="Loading Academy Portal..." />
      </div>
    );
  }

  if (error || !statusData) {
    return (
      <div className="layout-container ac-page">
        <Header />
        <ErrorNotice message={error || "Academy Portal unavailable."} onRetry={reloadAll} />
      </div>
    );
  }

  // =========================================================
  // MODE 1: UNENROLLED — DUAL ONBOARDING (MENTOR OR STUDENT)
  // =========================================================
  if (statusData.mode === "none") {
    return (
      <div className="layout-container ac-page">
        <Header />
        <main className="ac-main">
          <section className="ac-hero">
            <div>
              <span className="tech-text ac-eyebrow">B2B COACHING &amp; BATCH PORTAL</span>
              <h1 className="ac-title">OLQInsight for Defence Academies</h1>
              <p className="ac-subtitle">
                Manage SSB, CDS, AFCAT, and Coast Guard batches in one command center — push live mock tests, track batch leaderboards, review handwritten PPDT stories, and export CSV reports.
              </p>
            </div>
          </section>

          <section className="ac-onboard-grid">
            {/* Director / Mentor Card */}
            <form className="ac-onboard-card" onSubmit={handleCreateAcademy}>
              <div className="ac-onboard-head">
                <span className="tech-text ac-eyebrow">FOR ACADEMIES &amp; MENTORS</span>
                <h2 style={{ margin: 0, fontSize: "var(--font-size-xl)" }}>
                  Create Your Academy Portal
                </h2>
              </div>
              <div className="ac-onboard-body">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label form-label-required" htmlFor="ac-name">
                    Academy Name
                  </label>
                  <input
                    id="ac-name"
                    className="form-control"
                    value={academyName}
                    onChange={(e) => setAcademyName(e.target.value)}
                    placeholder="e.g., Cavalier SSB & Defence Academy"
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="ac-city">
                    City (Optional)
                  </label>
                  <input
                    id="ac-city"
                    className="form-control"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Dehradun / Pune / Chandigarh"
                  />
                </div>
                <div className="form-grid form-grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="ac-batch">
                      First Batch Name
                    </label>
                    <input
                      id="ac-batch"
                      className="form-control"
                      value={initialBatchName}
                      onChange={(e) => setInitialBatchName(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="ac-target">
                      Target Exam
                    </label>
                    <select
                      id="ac-target"
                      className="form-control"
                      value={targetExam}
                      onChange={(e) => setTargetExam(e.target.value)}
                    >
                      <option value="ALL">All (SSB + Written)</option>
                      <option value="SSB">SSB Screening &amp; Interview</option>
                      <option value="CDS">UPSC CDS</option>
                      <option value="AFCAT">IAF AFCAT</option>
                      <option value="ICG">Coast Guard (ICG)</option>
                    </select>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={submittingForm}>
                  {submittingForm ? (
                    <>
                      <InlineSpinner size={14} /> Setting up Academy…
                    </>
                  ) : (
                    "Launch Academy Dashboard"
                  )}
                </button>
              </div>
            </form>

            {/* Student Join by Code Card */}
            <form className="ac-onboard-card" onSubmit={handleJoinBatch}>
              <div className="ac-onboard-head student">
                <span className="tech-text ac-eyebrow">FOR ENROLLED CANDIDATES</span>
                <h2 style={{ margin: 0, fontSize: "var(--font-size-xl)" }}>
                  Join Your Academy Batch
                </h2>
              </div>
              <div className="ac-onboard-body">
                <p style={{ margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.55 }}>
                  Got a batch join code from your coaching mentor? Enter it below to unlock your batch&apos;s live CDS / AFCAT / Coast Guard exams and direct mentor feedback.
                </p>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label form-label-required" htmlFor="ac-code">
                    Batch Join Code
                  </label>
                  <input
                    id="ac-code"
                    className="form-control tech-text"
                    style={{ textTransform: "uppercase", letterSpacing: "1.5px", fontWeight: 700 }}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g., CDS-7K2M"
                    required
                  />
                </div>
                <button type="submit" className="btn btn-accent" disabled={submittingForm}>
                  {submittingForm ? (
                    <>
                      <InlineSpinner size={14} /> Enrolling…
                    </>
                  ) : (
                    "Join Batch"
                  )}
                </button>
              </div>
            </form>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================
  // MODE 2: STUDENT ACADEMY HUB
  // =========================================================
  if (statusData.mode === "student") {
    const { academy, batch, liveExams = [], mentorRemarks = [] } = statusData;
    return (
      <div className="layout-container ac-page">
        <Header />
        <main className="ac-main">
          <section className="ac-hero">
            <div>
              <span className="tech-text ac-eyebrow">ENROLLED ACADEMY BATCH</span>
              <h1 className="ac-title">{academy.name}</h1>
              <p className="ac-subtitle">
                Batch: <strong>{batch.name}</strong> ({batch.targetExam}) • Code{" "}
                <span className="tech-text" style={{ fontWeight: 700 }}>{batch.joinCode}</span>
                {academy.city ? ` • ${academy.city}` : ""}
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <Link to="/written" className="btn btn-primary btn-sm" style={{ textDecoration: "none" }}>
                All Written Mocks
              </Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLeaveBatch}>
                Leave Batch
              </button>
            </div>
          </section>

          {/* Live Assigned Exams */}
          <section className="ac-table-card">
            <div className="ac-table-head">
              <h2 style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
                Live Exams From Your Mentor ({liveExams.length})
              </h2>
            </div>
            <div style={{ padding: "var(--space-md) var(--space-lg)" }}>
              {liveExams.length === 0 ? (
                <EmptyState
                  compact
                  title="No live batch exams right now"
                  description="Your mentor hasn't pushed a live exam to this batch yet. Meanwhile, practice any curated CDS, AFCAT, or Coast Guard mock."
                  action={
                    <Link to="/written" className="btn btn-primary btn-sm">
                      Practice Written Mocks
                    </Link>
                  }
                />
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {liveExams.map((ex) => (
                    <div
                      key={ex.assignmentId}
                      className="ac-remark-item"
                      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span className="badge badge-info">{ex.examType}</span>
                          <strong style={{ color: "var(--color-text-primary)" }}>{ex.title}</strong>
                          {ex.dueDate && (
                            <span className="badge badge-warning">
                              Due {new Date(ex.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                            </span>
                          )}
                        </div>
                        {ex.instructions && (
                          <p style={{ margin: "4px 0 0", fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                            Mentor Note: {ex.instructions}
                          </p>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        {ex.completed && (
                          <span className="badge badge-success">
                            Best {ex.bestAccuracy}% ({ex.bestScore}/{ex.maxScore})
                          </span>
                        )}
                        <Link
                          to={`/written/test/${encodeURIComponent(ex.mockKey)}`}
                          className="btn btn-primary btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          {ex.completed ? "Retake" : "Start Live Test"}
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Mentor Feedback & Remarks */}
          <section className="ac-table-card">
            <div className="ac-table-head">
              <h2 style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
                Mentor Coaching Remarks ({mentorRemarks.length})
              </h2>
            </div>
            <div style={{ padding: "var(--space-md) var(--space-lg)", display: "flex", flexDirection: "column", gap: "10px" }}>
              {mentorRemarks.length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
                  No mentor remarks yet. Complete your PPDT, OIR, and Written Mocks so your mentor can review your progress.
                </p>
              ) : (
                mentorRemarks.map((rm) => (
                  <div key={rm.id} className="ac-remark-item">
                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <span className="badge badge-outline">{rm.module}</span>
                        <span className={`ac-status-pill ${statusClass(rm.readinessTag)}`}>
                          {rm.readinessTag}
                        </span>
                      </div>
                      <span style={{ fontSize: "11px", color: "var(--color-text-muted)" }}>
                        {rm.mentorName} •{" "}
                        {new Date(rm.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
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
                ))
              )}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================
  // MODE 3: MENTOR / ACADEMY DIRECTOR COMMAND CENTER
  // =========================================================
  const batches = dashboard?.batches || statusData.batches || [];
  const kpis = dashboard?.kpis || {};
  const roster = dashboard?.roster || [];
  const alerts = dashboard?.alerts || [];
  const batchLeaderboard = dashboard?.batchLeaderboard || {};
  const activeBatchObj = batches.find((b) => b.id === selectedBatchId) || batches[0] || null;

  const filteredRoster = roster.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.batchName.toLowerCase().includes(q) ||
      s.readinessStatus.toLowerCase().includes(q)
    );
  });

  const batchLbEntries = batchLeaderboard[batchLbTab] || [];

  return (
    <div className="layout-container ac-page">
      <Header />

      <main className="ac-main">
        <section className="ac-hero">
          <div>
            <span className="tech-text ac-eyebrow">ACADEMY COMMAND CENTER • B2B</span>
            <h1 className="ac-title">{dashboard?.academy?.name || statusData.academy?.name}</h1>
            <p className="ac-subtitle">
              Track student readiness across SSB + Written Defence Mocks, push exams live to batches, author custom tests, and review candidate dossiers.
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleExportCsv}
              disabled={dashLoading}
            >
              Export CSV Report
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => loadMentorWorkspace(selectedBatchId)}
              disabled={dashLoading}
            >
              {dashLoading ? "Syncing…" : "Refresh"}
            </button>
          </div>
        </section>

        {/* Batch Filter + Shareable Join Code Strip */}
        <section className="ac-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <label htmlFor="ac-batch-filter" style={{ fontSize: "var(--font-size-xs)", fontWeight: 700, textTransform: "uppercase", color: "var(--color-text-secondary)" }}>
              Viewing Batch:
            </label>
            <select
              id="ac-batch-filter"
              className="form-control"
              style={{ width: "auto", minWidth: "210px" }}
              value={selectedBatchId}
              onChange={(e) => handleBatchFilterChange(e.target.value)}
            >
              <option value="all">All Batches ({batches.length})</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.studentCount ?? 0} students)
                </option>
              ))}
            </select>
          </div>

          {activeBatchObj && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                Share Code ({activeBatchObj.name}):
              </span>
              <span className="ac-code-box">{activeBatchObj.joinCode}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleCopyCode(activeBatchObj.joinCode)}
              >
                Copy Code
              </button>
            </div>
          )}
        </section>

        {/* Command Center Tabs */}
        <nav className="ac-tabs" role="tablist" aria-label="Academy sections">
          {MENTOR_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`ac-tab${activeTab === t.id ? " active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* TAB 1: OVERVIEW & ROSTER */}
        {activeTab === "overview" && (
          <>
            <section className="ac-kpi-grid">
              <div className="ac-kpi">
                <span className="ac-kpi-lbl">Enrolled Students</span>
                <span className="ac-kpi-val">{kpis.totalStudents ?? 0}</span>
                <span className="ac-kpi-sub">{kpis.activeLast7Days ?? 0} active last 7 days</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-lbl">Avg Written Mock</span>
                <span className="ac-kpi-val">{kpis.avgWrittenAccuracy ?? 0}%</span>
                <span className="ac-kpi-sub">CDS / AFCAT / ICG</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-lbl">Avg OIR Accuracy</span>
                <span className="ac-kpi-val">{kpis.avgOirAccuracy ?? 0}%</span>
                <span className="ac-kpi-sub">Stage 1 Intelligence</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-lbl">Avg PPDT Score</span>
                <span className="ac-kpi-val">{kpis.avgPpdtScore ?? 0}/10</span>
                <span className="ac-kpi-sub">Story + OLQ composite</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-lbl">Needs Attention</span>
                <span className="ac-kpi-val" style={{ color: "var(--color-danger)" }}>
                  {kpis.needsAttentionCount ?? 0}
                </span>
                <span className="ac-kpi-sub">
                  {kpis.recommendedTrackCount ?? 0} on Recommended Track
                </span>
              </div>
            </section>

            {alerts.length > 0 && (
              <section className="ac-alerts" aria-label="Coaching alerts">
                <strong style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warning)" }}>
                  Coaching Attention Alerts ({alerts.length}) — click a student to review &amp; post feedback:
                </strong>
                <div className="ac-alert-chips">
                  {alerts.map((al) => (
                    <button
                      key={al.studentId}
                      type="button"
                      className="ac-alert-chip"
                      onClick={() => setInspectStudentId(al.studentId)}
                    >
                      <strong>{al.name}</strong>
                      <span>• {al.reason}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="ac-table-card">
              <div className="ac-table-head">
                <h2 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Student Performance Roster ({filteredRoster.length})
                </h2>
                <input
                  className="form-control"
                  style={{ maxWidth: "280px" }}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, batch, or status..."
                />
              </div>

              {filteredRoster.length === 0 ? (
                <div style={{ padding: "var(--space-lg)" }}>
                  <EmptyState
                    compact
                    title={roster.length === 0 ? "No students enrolled yet" : "No matching students"}
                    description={
                      roster.length === 0
                        ? `Share join code ${activeBatchObj?.joinCode || ""} with your students so they can enroll from Academy Portal or Profile.`
                        : "Try clearing your search filter."
                    }
                  />
                </div>
              ) : (
                <div className="ac-table-scroll">
                  <table className="ac-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Batch</th>
                        <th>Status</th>
                        <th className="num">Readiness</th>
                        <th className="num">Written Avg</th>
                        <th className="num">OIR</th>
                        <th className="num">PPDT</th>
                        <th className="num">Streak</th>
                        <th className="num">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRoster.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <strong style={{ color: "var(--color-text-primary)", display: "block" }}>
                              {s.name}
                            </strong>
                            <span style={{ fontSize: "11px", color: "var(--color-text-muted)" }}>
                              {s.email}
                            </span>
                          </td>
                          <td>{s.batchName}</td>
                          <td>
                            <span className={`ac-status-pill ${statusClass(s.readinessStatus)}`}>
                              {s.readinessStatus}
                            </span>
                          </td>
                          <td className="num" style={{ fontWeight: 800, color: "var(--color-primary)" }}>
                            {s.overallScore}/100
                          </td>
                          <td className="num">
                            {s.writtenCount > 0 ? `${s.writtenAvgAccuracy}% (${s.writtenCount})` : "—"}
                          </td>
                          <td className="num">
                            {s.oirCount > 0 ? `${s.oirRating || `${s.oirAvgAccuracy}%`}` : "—"}
                          </td>
                          <td className="num">
                            {s.ppdtCount > 0 ? `${s.ppdtAvgScore}/10` : "—"}
                          </td>
                          <td className="num">{s.streak}d</td>
                          <td className="num">
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setInspectStudentId(s.id)}
                              >
                                Dossier / Remark
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => handleRemoveStudent(s)}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: PRIVATE BATCH LEADERBOARD (Inside Academy Dashboard Only) */}
        {activeTab === "leaderboard" && (
          <section className="ac-table-card">
            <div className="ac-table-head">
              <div>
                <h2 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Private Academy / Batch Leaderboard
                </h2>
                <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                  Internal competitive standings visible only inside your Academy Dashboard
                </span>
              </div>
              <div className="ac-tabs">
                {BATCH_LB_CATS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`ac-tab${batchLbTab === cat.id ? " active" : ""}`}
                    onClick={() => setBatchLbTab(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {batchLbEntries.length === 0 ? (
              <div style={{ padding: "var(--space-lg)" }}>
                <EmptyState
                  compact
                  title="No batch standings in this category yet"
                  description="Once students complete mocks in this category, their private batch rankings will appear here."
                />
              </div>
            ) : (
              <div className="ac-table-scroll">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Candidate</th>
                      <th>Batch</th>
                      <th>Readiness</th>
                      <th className="num">Overall</th>
                      <th className="num">Written Best</th>
                      <th className="num">OIR Best</th>
                      <th className="num">PPDT Avg</th>
                      <th className="num">Streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchLbEntries.map((row) => (
                      <tr key={row.studentId}>
                        <td className="tech-text" style={{ fontWeight: 800, color: "var(--color-primary)" }}>
                          #{row.rank}
                        </td>
                        <td>
                          <button
                            type="button"
                            style={{ background: "none", border: "none", padding: 0, fontWeight: 700, color: "var(--color-text-primary)", cursor: "pointer", textDecoration: "underline" }}
                            onClick={() => setInspectStudentId(row.studentId)}
                          >
                            {row.name}
                          </button>
                        </td>
                        <td>{row.batchName}</td>
                        <td>
                          <span className={`ac-status-pill ${statusClass(row.readinessStatus)}`}>
                            {row.readinessStatus}
                          </span>
                        </td>
                        <td className="num" style={{ fontWeight: 700 }}>{row.overallScore}/100</td>
                        <td className="num">{row.writtenCount > 0 ? `${row.writtenBestAccuracy}%` : "—"}</td>
                        <td className="num">{row.oirRating ? `${row.oirBestAccuracy}% (${row.oirRating})` : "—"}</td>
                        <td className="num">{row.ppdtCount > 0 ? `${row.ppdtAvgScore}/10` : "—"}</td>
                        <td className="num">{row.streak}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: LIVE EXAMS & ASSIGNMENTS */}
        {activeTab === "live-exams" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
            <form className="card" onSubmit={handlePushLiveExam}>
              <div className="card-header">
                <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Push Exam LIVE to a Batch
                </h2>
              </div>
              <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div className="form-grid form-grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="asgn-batch">
                      Target Batch
                    </label>
                    <select
                      id="asgn-batch"
                      className="form-control"
                      value={assignBatchId}
                      onChange={(e) => setAssignBatchId(e.target.value)}
                      required
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.studentCount ?? 0} students)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="asgn-mock">
                      Select Curated or Custom Exam
                    </label>
                    <select
                      id="asgn-mock"
                      className="form-control"
                      value={assignMockKey}
                      onChange={(e) => setAssignMockKey(e.target.value)}
                      required
                    >
                      {(assignmentsData.catalog || []).map((item) => (
                        <option key={item.mockKey} value={item.mockKey}>
                          [{item.mockSource === "custom" ? "CUSTOM" : item.examType}] {item.title} ({item.totalQuestions} Qs, {item.durationMinutes}m)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-grid form-grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="asgn-due">
                      Due Date (Optional)
                    </label>
                    <input
                      id="asgn-due"
                      type="date"
                      className="form-control"
                      value={assignDueDate}
                      onChange={(e) => setAssignDueDate(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="asgn-note">
                      Mentor Instructions (Optional)
                    </label>
                    <input
                      id="asgn-note"
                      className="form-control"
                      value={assignInstructions}
                      onChange={(e) => setAssignInstructions(e.target.value)}
                      placeholder="e.g., Strict 25-min attempt without calculator"
                    />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={assignSaving}>
                    {assignSaving ? (
                      <>
                        <InlineSpinner size={14} /> Pushing Live…
                      </>
                    ) : (
                      "Make Exam LIVE for Batch"
                    )}
                  </button>
                </div>
              </div>
            </form>

            <section className="ac-table-card">
              <div className="ac-table-head">
                <h3 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Batch Exam Schedule &amp; Completion ({assignmentsData.assignments.length})
                </h3>
              </div>
              {assignmentsData.assignments.length === 0 ? (
                <div style={{ padding: "var(--space-lg)" }}>
                  <EmptyState
                    compact
                    title="No exams pushed live yet"
                    description="Use the form above to make any CDS, AFCAT, Coast Guard, or Custom exam live for your batch."
                  />
                </div>
              ) : (
                <div className="ac-table-scroll">
                  <table className="ac-table">
                    <thead>
                      <tr>
                        <th>Exam</th>
                        <th>Batch</th>
                        <th>Status</th>
                        <th className="num">Completion</th>
                        <th>Due Date</th>
                        <th className="num">Control</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignmentsData.assignments.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <span className="badge badge-outline">{a.examType}</span>{" "}
                            <strong style={{ color: "var(--color-text-primary)" }}>{a.title}</strong>
                          </td>
                          <td>{a.batchName}</td>
                          <td>
                            <span className={`badge ${a.isLive ? "badge-success" : "badge-outline"}`}>
                              {a.isLive ? "LIVE" : "Closed"}
                            </span>
                          </td>
                          <td className="num">
                            <strong>{a.completedCount}</strong> / {a.totalBatchStudents}
                          </td>
                          <td>
                            {a.dueDate
                              ? new Date(a.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
                              : "No deadline"}
                          </td>
                          <td className="num">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleToggleAssignmentLive(a)}
                            >
                              {a.isLive ? "Close Exam" : "Re-Open LIVE"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: CUSTOM EXAM BUILDER */}
        {activeTab === "builder" && (
          <CustomExamBuilder
            batches={batches}
            customExams={customExams}
            onExamCreated={() => loadMentorWorkspace(selectedBatchId)}
          />
        )}

        {/* TAB 5: MANAGE BATCHES */}
        {activeTab === "batches" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
            <form className="card" onSubmit={handleCreateNewBatch}>
              <div className="card-header">
                <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Create New Batch
                </h2>
              </div>
              <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end" }}>
                <div className="form-group" style={{ flex: "1 1 240px", marginBottom: 0 }}>
                  <label className="form-label" htmlFor="nb-name">
                    Batch Name
                  </label>
                  <input
                    id="nb-name"
                    className="form-control"
                    value={newBatchName}
                    onChange={(e) => setNewBatchName(e.target.value)}
                    placeholder="e.g., AFCAT-2 2027 Morning Batch"
                    required
                  />
                </div>
                <div className="form-group" style={{ width: "200px", marginBottom: 0 }}>
                  <label className="form-label" htmlFor="nb-target">
                    Target Exam
                  </label>
                  <select
                    id="nb-target"
                    className="form-control"
                    value={newBatchTarget}
                    onChange={(e) => setNewBatchTarget(e.target.value)}
                  >
                    <option value="ALL">All (SSB + Written)</option>
                    <option value="SSB">SSB Only</option>
                    <option value="CDS">CDS</option>
                    <option value="AFCAT">AFCAT</option>
                    <option value="ICG">Coast Guard (ICG)</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={creatingBatch}>
                  {creatingBatch ? "Creating…" : "+ Create Batch"}
                </button>
              </div>
            </form>

            <section className="ac-table-card">
              <div className="ac-table-head">
                <h3 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
                  Academy Batches ({batches.length})
                </h3>
              </div>
              <div className="ac-table-scroll">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Target</th>
                      <th>Join Code</th>
                      <th className="num">Students</th>
                      <th>Status</th>
                      <th className="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <strong style={{ color: "var(--color-text-primary)" }}>{b.name}</strong>
                        </td>
                        <td>
                          <span className="badge badge-outline">{b.targetExam}</span>
                        </td>
                        <td>
                          <span className="ac-code-box">{b.joinCode}</span>
                        </td>
                        <td className="num">{b.studentCount ?? 0}</td>
                        <td>
                          <span className={`badge ${b.isActive ? "badge-success" : "badge-outline"}`}>
                            {b.isActive ? "Open" : "Paused"}
                          </span>
                        </td>
                        <td className="num">
                          <div style={{ display: "inline-flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleCopyCode(b.joinCode)}
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleRegenerateCode(b)}
                            >
                              New Code
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleToggleBatchActive(b)}
                            >
                              {b.isActive ? "Pause" : "Activate"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>

      {inspectStudentId && (
        <StudentDossierModal
          studentId={inspectStudentId}
          onClose={() => setInspectStudentId(null)}
          onRemarkAdded={() => loadMentorWorkspace(selectedBatchId)}
        />
      )}
    </div>
  );
}

export default AcademyPage;
