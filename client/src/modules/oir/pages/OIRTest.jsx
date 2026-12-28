import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../../../components/common/Header";
import { useToast } from "../../../context/useToast";
import {
  LoadingSkeleton,
  ErrorNotice,
  ConfirmDialog,
  InlineSpinner,
} from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getOirMockTest, getQuestions, submitAnswers } from "../services/oirService";
import "../styles/oir.css";

const BASE_URL = import.meta.env.VITE_API_URL || "";

function createSubmissionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `oir_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function OIRTest() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const mockId = searchParams.get("mockId") || location.state?.mockId || null;
  const difficulty = location.state?.difficulty || "all";
  const questionCount = Number(location.state?.count) || 50;

  const [mockMeta, setMockMeta] = useState(
    location.state?.mockTitle ? { id: mockId, title: location.state.mockTitle } : null
  );
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [markedReview, setMarkedReview] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const timerRef = useRef(null);
  const timeTakenRef = useRef(0);
  const userAnswersRef = useRef({});
  const questionsRef = useRef([]);
  const mockMetaRef = useRef(mockMeta);
  const submissionIdRef = useRef(createSubmissionId());
  const hasAutoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    userAnswersRef.current = userAnswers;
  }, [userAnswers]);

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  useEffect(() => {
    mockMetaRef.current = mockMeta;
  }, [mockMeta]);

  const [reloadKey, setReloadKey] = useState(0);

  const fetchQuestions = useCallback(() => {
    setLoading(true);
    setErrorMessage("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loader = mockId
      ? getOirMockTest(mockId).then((res) => ({
          list: Array.isArray(res?.questions) ? res.questions : [],
          meta: res?.mock || null,
        }))
      : getQuestions(difficulty, questionCount).then((data) => ({
          list: Array.isArray(data) ? data : [],
          meta: null,
        }));

    loader
      .then(({ list, meta }) => {
        if (cancelled) return;
        setMockMeta(meta);
        mockMetaRef.current = meta;
        setQuestions(list);
        questionsRef.current = list;
        submissionIdRef.current = createSubmissionId();
        hasAutoSubmittedRef.current = false;
        timeTakenRef.current = 0;
        setTimeLeft(meta?.durationSeconds || list.length * 30);
        setErrorMessage("");
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            getApiErrorMessage(err, "Failed to compile OIR questionnaire.")
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mockId, difficulty, questionCount, reloadKey]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (!loading && questions.length > 0 && !submitting) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [loading, questions.length, submitting]);

  const executeSubmission = useCallback(async () => {
    if (submittingRef.current || questionsRef.current.length === 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    setErrorMessage("");

    try {
      const answersPayload = questionsRef.current.map((q, idx) => ({
        questionId: q.id,
        selectedAnswer: userAnswersRef.current[idx] || "",
      }));

      const results = await submitAnswers({
        answers: answersPayload,
        difficulty: mockId ? "all" : difficulty,
        mockId: mockMetaRef.current?.id || mockId || null,
        mockTitle: mockMetaRef.current?.title || null,
        totalQuestions: questionsRef.current.length,
        timeTaken: timeTakenRef.current,
        submissionId: submissionIdRef.current,
      });

      navigate(`/oir/report/${results.attemptId}`, { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        "Submission failed. Please try submitting again."
      );
      setErrorMessage(msg);
      toast.error(msg);
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [mockId, difficulty, navigate, toast]);

  useEffect(() => {
    if (loading || questions.length === 0 || timeLeft <= 0) {
      return undefined;
    }

    timerRef.current = setInterval(() => {
      timeTakenRef.current += 1;
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            executeSubmission();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [loading, questions.length, timeLeft, executeSubmission]);

  const handleSelectOption = (option) => {
    setUserAnswers((prev) => ({ ...prev, [currentIdx]: option }));
  };

  const handleNext = () => {
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      setCurrentIdx((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    setUserAnswers((prev) => ({ ...prev, [currentIdx]: "" }));
    handleNext();
  };

  const toggleMarkReview = () => {
    setMarkedReview((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }));
  };

  if (loading) {
    return (
      <div className="layout-container oir-layout">
        <Header />
        <LoadingSkeleton variant="page" label="Loading OIR question dataset..." />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="layout-container oir-layout">
        <Header />
        <div style={{ marginTop: "var(--space-lg)" }}>
          <ErrorNotice
            message={errorMessage || "No questions were returned for this configuration."}
            onRetry={fetchQuestions}
            retryLabel="Retry Loading Questions"
          />
          <div style={{ marginTop: "var(--space-md)" }}>
            <button type="button" className="btn btn-primary" onClick={() => navigate("/oir")}>
              Return to OIR Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const progressPercent =
    questions.length > 0 ? Math.round(((currentIdx + 1) / questions.length) * 100) : 0;

  const answeredCount = questions.reduce(
    (sum, _, idx) => sum + (userAnswers[idx] ? 1 : 0),
    0
  );
  const unansweredCount = questions.length - answeredCount;
  const markedCount = Object.values(markedReview).filter(Boolean).length;

  return (
    <div className="layout-container oir-layout">
      <Header />
      {errorMessage && (
        <div style={{ marginBottom: "var(--space-md)" }}>
          <ErrorNotice message={errorMessage} />
        </div>
      )}

      {/* Upper Status Header Card */}
      <div className="card card-dossier" style={{ width: "100%", marginBottom: "var(--space-md)" }}>
        <div
          className="card-body"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
        >
          <span className="tech-text" style={{ fontWeight: "700" }}>
            {mockMeta?.title ? `${mockMeta.title.toUpperCase()} • ` : ""}
            QUESTION {currentIdx + 1} OF {questions.length}
          </span>
          <span
            className="badge badge-danger"
            role="status"
            aria-label={`Time remaining ${formatTime(timeLeft)}`}
            style={{ fontSize: "var(--font-size-md)", padding: "4px 12px" }}
          >
            {formatTime(timeLeft)}
          </span>
        </div>
        <div style={{ width: "100%", height: "4px", backgroundColor: "var(--color-border)" }}>
          <div
            style={{
              width: `${progressPercent}%`,
              height: "100%",
              backgroundColor: "var(--color-primary)",
              transition: "width var(--transition-fast)",
            }}
          />
        </div>
      </div>

      <div
        className="oir-grid"
        style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: "var(--space-md)" }}
      >
        {/* Core Question Layout */}
        <div className="card card-dossier">
          <div
            className="card-body"
            style={{
              minHeight: "400px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <span className="badge badge-muted" style={{ marginBottom: "var(--space-xs)" }}>
                {questions[currentIdx]?.category} &bull; {questions[currentIdx]?.difficulty}
              </span>
              <p
                style={{
                  fontSize: "var(--font-size-lg)",
                  fontWeight: "bold",
                  margin: "var(--space-sm) 0",
                }}
              >
                {questions[currentIdx]?.question}
              </p>

              {questions[currentIdx]?.diagram && (
                <div className="oir-diagram-wrap">
                  <img
                    src={`${BASE_URL}${questions[currentIdx].diagram}`}
                    alt={
                      questions[currentIdx].diagramAlt ||
                      `${questions[currentIdx].category} visual reasoning diagram`
                    }
                    className="oir-diagram-img"
                  />
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-sm)",
                  marginTop: "var(--space-md)",
                }}
              >
                {questions[currentIdx]?.options.map((opt, i) => {
                  const isSelected = userAnswers[currentIdx] === opt;
                  return (
                    <button
                      type="button"
                      key={i}
                      className="form-control"
                      onClick={() => handleSelectOption(opt)}
                      style={{
                        textAlign: "left",
                        backgroundColor: isSelected
                          ? "var(--color-primary-light)"
                          : "var(--color-bg-surface)",
                        borderColor: isSelected ? "var(--color-primary)" : "var(--color-border)",
                        fontWeight: isSelected ? "700" : "400",
                        cursor: "pointer",
                      }}
                    >
                      {String.fromCharCode(65 + i)}. {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: "var(--space-lg)",
                flexWrap: "wrap",
                gap: "var(--space-sm)",
              }}
            >
              <div style={{ display: "flex", gap: "var(--space-xs)" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handlePrev}
                  disabled={currentIdx === 0}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleNext}
                  disabled={currentIdx === questions.length - 1}
                >
                  Next
                </button>
              </div>

              <div style={{ display: "flex", gap: "var(--space-xs)" }}>
                <button type="button" className="btn btn-accent" onClick={toggleMarkReview}>
                  {markedReview[currentIdx] ? "Review Marked" : "Mark Review"}
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleSkip}>
                  Skip
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setConfirmSubmitOpen(true)}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <InlineSpinner size={15} /> Submitting…
                    </>
                  ) : (
                    "Submit Test"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Navigator Palette */}
        <div className="card card-dossier">
          <div className="card-body">
            <h3
              className="card-title"
              style={{
                fontSize: "var(--font-size-md)",
                borderBottom: "1px solid var(--color-border)",
                paddingBottom: "var(--space-xs)",
              }}
            >
              Question Map
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 1fr)",
                gap: "8px",
                margin: "var(--space-md) 0",
              }}
            >
              {questions.map((_, idx) => {
                const isSelected = currentIdx === idx;
                const isAnswered = userAnswers[idx] !== undefined && userAnswers[idx] !== "";
                const isMarked = markedReview[idx];

                let bgClass = "palette-unanswered";
                if (isMarked) bgClass = "palette-marked";
                else if (isAnswered) bgClass = "palette-answered";

                return (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => setCurrentIdx(idx)}
                    aria-label={`Question ${idx + 1}, ${
                      isMarked ? "marked for review" : isAnswered ? "answered" : "unanswered"
                    }`}
                    aria-current={isSelected ? "true" : undefined}
                    style={{
                      padding: "8px 0",
                      borderRadius: "var(--radius-sm)",
                      border: isSelected
                        ? "2px solid var(--color-primary)"
                        : "1px solid var(--color-border)",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                    className={`tech-text ${bgClass}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                borderTop: "1px solid var(--color-border)",
                paddingTop: "var(--space-md)",
                fontSize: "var(--font-size-xs)",
              }}
              className="tech-text"
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    backgroundColor: "#2d6a4f",
                    borderRadius: "2px",
                  }}
                />
                <span>Answered</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    backgroundColor: "#ccd3cb",
                    borderRadius: "2px",
                  }}
                />
                <span>Unanswered</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    backgroundColor: "#b38f49",
                    borderRadius: "2px",
                  }}
                />
                <span>Marked for Review</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit OIR test?"
        message={`You have answered ${answeredCount} of ${questions.length} questions (${unansweredCount} unanswered${
          markedCount > 0 ? `, ${markedCount} marked for review` : ""
        }). Once submitted, your answers will be scored immediately.`}
        confirmLabel="Submit Test"
        cancelLabel="Keep Working"
        busy={submitting}
        onConfirm={() => {
          setConfirmSubmitOpen(false);
          executeSubmission();
        }}
        onCancel={() => setConfirmSubmitOpen(false)}
      />
    </div>
  );
}

export default OIRTest;