import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Header from "../../../components/common/Header";
import { useToast } from "../../../context/useToast";
import { InlineSpinner, ErrorNotice } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import {
  startInterview,
  getActiveInterviewSession,
} from "../services/interviewService";
import {
  generatePreparation,
  getLatestPreparation,
} from "../../answerStudio/services/answerStudioService";
import { LIVE_INTERVIEW_ENABLED } from "../../../config/features";

function PIQPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const showLiveInterview = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return LIVE_INTERVIEW_ENABLED || params.get("mode") === "live";
  }, [location.search]);

  const [loading, setLoading] = useState(false);
  const [loadingMode, setLoadingMode] = useState("studio");
  const [errorMessage, setErrorMessage] = useState("");
  const [nameError, setNameError] = useState("");
  const [activeSession, setActiveSession] = useState(null);
  const [latestPrep, setLatestPrep] = useState(null);

  // Initialize form state from localStorage to persist candidate inputs
  const [piq, setPiq] = useState(() => {
    const saved = localStorage.getItem("ssb_piq_data");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Ignore corrupted draft and start fresh
      }
    }
    return {
      selectionBoard: "",
      rollNo: "",
      entry: "",
      batchNo: "",
      chestNo: "",
      name: "",
      dob: "",
      maxResidence: "",
      presentResidence: "",
      permanentResidence: "",
      fatherOccupation: "",
      fatherIncome: "",
      motherOccupation: "",
      motherIncome: "",
      siblings: "",
      education_10th: "",
      education_12th: "",
      education_graduation: "",
      presentOccupation: "",
      nccTraining: "",
      sports: "",
      hobbies: "",
      extracurricular: "",
      positionsOfResponsibility: "",
      attempts: "",
      previousSsbDetails: "",
    };
  });

  useEffect(() => {
    localStorage.setItem("ssb_piq_data", JSON.stringify(piq));
  }, [piq]);

  // Check backend for latest PIQ Answer Studio preparation (and active live session when enabled)
  useEffect(() => {
    let cancelled = false;

    const checkStudioPrep = async () => {
      try {
        const data = await getLatestPreparation();
        if (!cancelled && data?.hasPreparation && data.preparation) {
          setLatestPrep(data.preparation);
        }
      } catch {
        // Non-blocking background check
      }
    };

    const checkActive = async () => {
      if (!showLiveInterview) return;
      try {
        const data = await getActiveInterviewSession();
        if (!cancelled && data?.hasActiveSession && data.session) {
          setActiveSession(data.session);
          localStorage.setItem(
            "olqinsight_active_interview_session",
            data.session.sessionId
          );
        } else if (!cancelled) {
          localStorage.removeItem("olqinsight_active_interview_session");
        }
      } catch {
        // Non-blocking background check
      }
    };

    checkStudioPrep();
    checkActive();
    return () => {
      cancelled = true;
    };
  }, [showLiveInterview]);

  const piqModifiedSincePrep = useMemo(() => {
    if (!latestPrep?.piqSnapshot) return false;
    const keys = Object.keys(latestPrep.piqSnapshot);
    return keys.some((k) => {
      const a = String(piq[k] || "").trim().toLowerCase();
      const b = String(latestPrep.piqSnapshot[k] || "").trim().toLowerCase();
      return a !== b;
    });
  }, [latestPrep, piq]);

  const handleGenerateAnswerStudio = async () => {
    if (loading) return;
    setErrorMessage("");
    setNameError("");
    const trimmedName = (piq.name || "").trim();
    if (trimmedName.length < 2) {
      const msg = "Please enter your candidate name (at least 2 characters) before generating your 20 questions.";
      setNameError(msg);
      setErrorMessage(msg);
      document.getElementById("piq-name")?.focus();
      return;
    }

    try {
      setLoadingMode("studio");
      setLoading(true);
      const generationKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `prep_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const data = await generatePreparation(piq, { generationKey });

      if (data?.preparation?._id) {
        toast.success("Your 20 personalized questions are ready.");
        navigate(`/answer-studio/${encodeURIComponent(data.preparation._id)}`);
      } else {
        throw new Error("Invalid response from server while preparing SSB Interview Prep.");
      }
    } catch (error) {
      const msg = getApiErrorMessage(
        error,
        "Could not generate your 20 questions right now. Your PIQ inputs remain saved locally."
      );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResumeInterview = () => {
    if (!activeSession?.sessionId) return;
    localStorage.setItem("olqinsight_active_interview_session", activeSession.sessionId);
    navigate(`/interview?sessionId=${encodeURIComponent(activeSession.sessionId)}`, {
      state: {
        sessionId: activeSession.sessionId,
        question: activeSession.currentQuestion,
        piq,
      },
    });
  };

  const handleStartInterview = async () => {
    if (loading) return;
    setErrorMessage("");
    setNameError("");
    const trimmedName = (piq.name || "").trim();
    if (trimmedName.length < 2) {
      const msg = "Please enter your candidate name (at least 2 characters) before starting the interview.";
      setNameError(msg);
      setErrorMessage(msg);
      document.getElementById("piq-name")?.focus();
      return;
    }

    try {
      setLoadingMode("live");
      setLoading(true);
      const data = await startInterview(piq);

      if (data && data.sessionId) {
        localStorage.setItem("olqinsight_active_interview_session", data.sessionId);
        navigate(`/interview?sessionId=${encodeURIComponent(data.sessionId)}`, {
          state: {
            sessionId: data.sessionId,
            question: data.question,
            piq,
          },
        });
      } else {
        throw new Error("Invalid response from server during session initialization.");
      }
    } catch (error) {
      const msg = getApiErrorMessage(
        error,
        "Could not start interview session. Please check your connection and try again."
      );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="layout-container">
      <Header />
      <div className="card card-dossier">
        <div className="card-dossier-inner">
          <div
            className="card-header"
            style={{ borderBottom: "3px double var(--color-border-dark)" }}
          >
            <div>
              <span
                className="tech-text"
                style={{ fontSize: "var(--font-size-xs)", fontWeight: "bold" }}
              >
                DIPR FORM NO. 107-A (REVISED)
              </span>
              <h1 className="card-title" style={{ marginTop: "var(--space-xs)" }}>
                Personal Information Questionnaire
              </h1>
              <h2 className="card-subtitle">Service Selection Board (SSB) Dossier Sheet</h2>
            </div>
            <span className="badge badge-danger">Strictly Confidential</span>
          </div>

          {loading ? (
            <div
              className="card-body"
              role="status"
              aria-live="polite"
              style={{ textAlign: "center", padding: "var(--space-xxl) var(--space-md)" }}
            >
              <div style={{ marginBottom: "var(--space-md)", color: "var(--color-primary)" }}>
                <InlineSpinner size={28} />
              </div>
              <h2>
                {loadingMode === "live"
                  ? "Preparing Interview Session…"
                  : "Building Your SSB Interview Prep…"}
              </h2>
              <p
                className="form-feedback"
                style={{
                  maxWidth: "600px",
                  margin: "var(--space-md) auto",
                  fontSize: "var(--font-size-md)",
                }}
              >
                {loadingMode === "live"
                  ? "Analyzing your PIQ details using AI and compiling your personalized dynamic stage-based question bank."
                  : "Analyzing your PIQ and generating 20 personalized SSB questions with illustrative model answers across 7 interview categories."}
              </p>
              <div className="tech-text" style={{ color: "var(--color-text-muted)" }}>
                This may take 20–45 seconds. Please keep this tab open.
              </div>
            </div>
          ) : (
            <div className="card-body">
              {latestPrep && (
                <div
                  className="card card-interactive"
                  style={{
                    marginBottom: "var(--space-lg)",
                    borderColor: piqModifiedSincePrep
                      ? "var(--color-accent)"
                      : "var(--color-primary)",
                    backgroundColor: "var(--color-bg-base)",
                  }}
                >
                  <div className="card-header card-header-accent">
                    <h3 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
                      Existing SSB Interview Prep Workspace (v{latestPrep.version || 1})
                    </h3>
                    <span
                      className={`badge ${
                        piqModifiedSincePrep ? "badge-warning" : "badge-success"
                      }`}
                    >
                      {piqModifiedSincePrep ? "PIQ Edited" : "Saved"}
                    </span>
                  </div>
                  <div className="card-body">
                    <p style={{ marginBottom: "var(--space-sm)" }}>
                      Candidate: <strong>{latestPrep.candidateName || "Candidate"}</strong> | Progress:{" "}
                      <strong>
                        {latestPrep.completedCount || 0}/{latestPrep.totalQuestions || 20}
                      </strong>{" "}
                      final answers saved.
                      {piqModifiedSincePrep
                        ? " You edited your PIQ below — submit to generate an updated version while archiving v" +
                          (latestPrep.version || 1) +
                          "."
                        : ""}
                    </p>
                    <Link
                      to={`/answer-studio/${encodeURIComponent(latestPrep._id)}`}
                      className="btn btn-primary"
                    >
                      Open SSB Interview Prep Workspace
                    </Link>
                  </div>
                </div>
              )}

              {showLiveInterview && activeSession && (
                <div
                  className="card card-interactive"
                  style={{
                    marginBottom: "var(--space-xl)",
                    borderColor: "var(--color-secondary)",
                    backgroundColor: "var(--color-bg-base)",
                  }}
                >
                  <div className="card-header card-header-accent">
                    <h3 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
                      Ongoing Live Interview Session Available
                    </h3>
                    <span className="badge badge-info">Resumable</span>
                  </div>
                  <div className="card-body">
                    <p style={{ marginBottom: "var(--space-sm)" }}>
                      Candidate: <strong>{activeSession.piqName || "Candidate"}</strong> | Stage:{" "}
                      <span className="tech-text">{activeSession.stage}</span> | Answers Recorded:{" "}
                      <strong>{activeSession.historyCount || 0}</strong>
                      {activeSession.lastActivityAt
                        ? ` | Last active: ${new Date(
                            activeSession.lastActivityAt
                          ).toLocaleString()}`
                        : ""}
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleResumeInterview}
                    >
                      Resume Ongoing Live Interview
                    </button>
                  </div>
                </div>
              )}

              {errorMessage && (
                <div style={{ marginBottom: "var(--space-lg)" }}>
                  <ErrorNotice message={errorMessage} />
                </div>
              )}

              <div
                className="form-feedback"
                style={{
                  backgroundColor: "var(--color-bg-base)",
                  borderLeft: "4px solid var(--color-primary)",
                  padding: "var(--space-md)",
                  marginBottom: "var(--space-xl)",
                  lineHeight: "1.6",
                }}
              >
                <strong>Candidate Instruction:</strong> Only Candidate Name is required; every
                additional field sharpens personalization. Drafts auto-save in this browser.
                Submitting generates 20 personalized SSB interview questions inside your{" "}
                <strong>SSB Interview Prep</strong> workspace.
              </div>

              {/* SSB metadata segment */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  SSB Office & Entry Metadata
                </h3>
                <div className="card-body">
                  <div className="form-grid form-grid-3">
                    <div className="form-group">
                      <label className="form-label">Selection Board No & Place</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. 17 SSB Bangalore"
                        value={piq.selectionBoard || ""}
                        onChange={(e) => setPiq({ ...piq, selectionBoard: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">UPSC Roll Number</label>
                      <input
                        className="form-control form-control-tech"
                        type="text"
                        placeholder="e.g. 0822153"
                        value={piq.rollNo || ""}
                        onChange={(e) => setPiq({ ...piq, rollNo: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Type of Entry</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. NDA, CDS, AFCAT"
                        value={piq.entry || ""}
                        onChange={(e) => setPiq({ ...piq, entry: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-grid form-grid-2" style={{ marginTop: "var(--space-md)" }}>
                    <div className="form-group">
                      <label className="form-label">Batch Number</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. B-MUM-5421"
                        value={piq.batchNo || ""}
                        onChange={(e) => setPiq({ ...piq, batchNo: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Chest Number</label>
                      <input
                        className="form-control form-control-tech"
                        type="text"
                        placeholder="e.g. 24"
                        value={piq.chestNo || ""}
                        onChange={(e) => setPiq({ ...piq, chestNo: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 1: Personal profile */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  Section 1: Personal & Residence Details
                </h3>
                <div className="card-body">
                  <div className="form-grid form-grid-2">
                    <div className={`form-group${nameError ? " form-group-error" : ""}`}>
                      <label className="form-label form-label-required" htmlFor="piq-name">
                        Candidate Name (BLOCK LETTERS)
                      </label>
                      <input
                        id="piq-name"
                        className="form-control"
                        type="text"
                        required
                        maxLength={100}
                        placeholder="e.g. MOHIT SHARMA"
                        value={piq.name || ""}
                        aria-invalid={Boolean(nameError) || undefined}
                        onChange={(e) => {
                          setPiq({ ...piq, name: e.target.value });
                          if (nameError) setNameError("");
                          if (errorMessage) setErrorMessage("");
                        }}
                      />
                      {nameError && (
                        <span className="form-feedback form-feedback-error" role="alert">
                          {nameError}
                        </span>
                      )}
                    </div>
                    <div className="form-group">
                      <label className="form-label">Date of Birth / Age</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. 14/11/2003 (23 Years)"
                        value={piq.dob || ""}
                        onChange={(e) => setPiq({ ...piq, dob: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Place of Maximum Residence (District, State & Population)
                    </label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="Town, Dist, State & Approx Population"
                      value={piq.maxResidence || ""}
                      onChange={(e) => setPiq({ ...piq, maxResidence: e.target.value })}
                    />
                  </div>
                  <div className="form-grid form-grid-2" style={{ marginTop: "var(--space-md)" }}>
                    <div className="form-group">
                      <label className="form-label">Place of Present Residence</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="Current Town, Dist, State & Population"
                        value={piq.presentResidence || ""}
                        onChange={(e) => setPiq({ ...piq, presentResidence: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Place of Permanent Residence</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="Native Town, Dist, State & Population"
                        value={piq.permanentResidence || ""}
                        onChange={(e) => setPiq({ ...piq, permanentResidence: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Family dynamics */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  Section 2: Family Background & Chores
                </h3>
                <div className="card-body">
                  <div className="form-grid form-grid-2">
                    <div className="form-group">
                      <label className="form-label">
                        Father's Profile (Education, Occupation & Income)
                      </label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. B.Com, Govt Service, Rs. 55,000/pm"
                        value={piq.fatherOccupation || ""}
                        onChange={(e) => setPiq({ ...piq, fatherOccupation: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">
                        Mother's Profile (Education, Occupation & Income)
                      </label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. Matric, Homemaker, Nil"
                        value={piq.motherOccupation || ""}
                        onChange={(e) => setPiq({ ...piq, motherOccupation: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Siblings Detail (Brothers/Sisters, Age, Status)
                    </label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="e.g. 1 sister (M.Sc, Married), 1 younger brother (10th standard)"
                      value={piq.siblings || ""}
                      onChange={(e) => setPiq({ ...piq, siblings: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Educational Records */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  Section 3: Academic History (Class 10th Onwards)
                </h3>
                <div className="card-body">
                  <div className="form-group">
                    <label className="form-label">
                      Class 10th Details (School, Board, Year, Marks %, Medium)
                    </label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="e.g. Army Public School, CBSE, 2019, 92%, English Medium"
                      value={piq.education_10th || ""}
                      onChange={(e) => setPiq({ ...piq, education_10th: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Class 12th / +2 Details (School, Board, Year, Marks %, Medium)
                    </label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="e.g. KV No 2 Delhi, CBSE, 2021, 88%, English Medium, PCM stream"
                      value={piq.education_12th || ""}
                      onChange={(e) => setPiq({ ...piq, education_12th: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Graduation/Post-Graduation Details (College, University, Year, % Marks)
                    </label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="e.g. Bhaskaracharya College (DU), BSc Comp Science, 2024, 83%"
                      value={piq.education_graduation || ""}
                      onChange={(e) => setPiq({ ...piq, education_graduation: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Activities & GTO elements */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  Section 4: Activities, Sports, Hobbies & Leadership
                </h3>
                <div className="card-body">
                  <div className="form-grid form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Present Occupation & Monthly Income</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. Preparing for CDS exam, No personal income"
                        value={piq.presentOccupation || ""}
                        onChange={(e) => setPiq({ ...piq, presentOccupation: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">NCC / Scouting Training details</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. NCC Air Wing, 2 Years, C-Certificate obtained"
                        value={piq.nccTraining || ""}
                        onChange={(e) => setPiq({ ...piq, nccTraining: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Games & Sports Played (Representation levels & achievements)
                    </label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="e.g. Volleyball, played for 3 years in college team, represented DU in inter-varsity"
                      value={piq.sports || ""}
                      onChange={(e) => setPiq({ ...piq, sports: e.target.value })}
                    />
                  </div>
                  <div className="form-grid form-grid-2" style={{ marginTop: "var(--space-md)" }}>
                    <div className="form-group">
                      <label className="form-label">Hobbies / Interests</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. Playing acoustic guitar, jogging, cooking"
                        value={piq.hobbies || ""}
                        onChange={(e) => setPiq({ ...piq, hobbies: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Extra-curricular Activities</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. Organized cultural college fest, stage drama coordinator"
                        value={piq.extracurricular || ""}
                        onChange={(e) => setPiq({ ...piq, extracurricular: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">Positions of Responsibility Held</label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="e.g. Sports President of College Council, Camp Senior at NCC AIVSC 2025"
                      value={piq.positionsOfResponsibility || ""}
                      onChange={(e) =>
                        setPiq({ ...piq, positionsOfResponsibility: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Section 5: Prior SSB attempts */}
              <div className="card card-interactive" style={{ marginBottom: "var(--space-lg)" }}>
                <h3
                  className="card-header card-header-accent card-title"
                  style={{ fontSize: "var(--font-size-md)" }}
                >
                  Section 5: Previous SSB Attendance Details
                </h3>
                <div className="card-body">
                  <div className="form-group">
                    <label className="form-label">Number of Previous SSB Attempts</label>
                    <input
                      className="form-control form-control-tech"
                      type="text"
                      placeholder="e.g. 2 attempts"
                      value={piq.attempts || ""}
                      onChange={(e) => setPiq({ ...piq, attempts: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                    <label className="form-label">
                      Details of Prior Selection Boards (SSB Board, Batch, date & result)
                    </label>
                    <textarea
                      className="form-control"
                      rows="3"
                      placeholder="e.g. 1. 1 AFSB Gandhinagar, Oct 2024, Chest 43, Screened Out. 2. 4 SSB Varanasi, Feb 2025, Chest 12, Not Recommended."
                      value={piq.previousSsbDetails || ""}
                      onChange={(e) => setPiq({ ...piq, previousSsbDetails: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: "100%", marginTop: "var(--space-xl)" }}
                onClick={handleGenerateAnswerStudio}
                disabled={loading}
              >
                Save PIQ &amp; Generate 20 Questions
              </button>

              {showLiveInterview && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ width: "100%", marginTop: "var(--space-sm)" }}
                  onClick={handleStartInterview}
                >
                  Start Live AI Mock Interview (Experimental)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default PIQPage;