import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getQuestions, submitAnswers } from "../services/oirService";
import "../styles/oir.css";

function createSubmissionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `oir_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function OIRTest() {
  const location = useLocation();
  const navigate = useNavigate();

  const difficulty = location.state?.difficulty || "all";
  const questionCount = Number(location.state?.count) || 25;

  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [markedReview, setMarkedReview] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const timerRef = useRef(null);
  const timeTakenRef = useRef(0);
  const userAnswersRef = useRef({});
  const questionsRef = useRef([]);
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
    let cancelled = false;
    const fetchQuestions = async () => {
      try {
        setLoading(true);
        setErrorMessage("");
        const data = await getQuestions(difficulty, questionCount);
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setQuestions(list);
        questionsRef.current = list;
        submissionIdRef.current = createSubmissionId();
        hasAutoSubmittedRef.current = false;
        timeTakenRef.current = 0;
        setTimeLeft(list.length * 30);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load questions:", err);
          setErrorMessage(
            err.response?.data?.message || "Failed to compile OIR questionnaire."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchQuestions();

    return () => {
      cancelled = true;
    };
  }, [difficulty, questionCount]);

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
        difficulty,
        totalQuestions: questionsRef.current.length,
        timeTaken: timeTakenRef.current,
        submissionId: submissionIdRef.current,
      });

      navigate(`/oir/report/${results.attemptId}`, { replace: true });
    } catch (err) {
      console.error("Failed to submit test results:", err);
      setErrorMessage(
        err.response?.data?.message || "Submission failed. Please try submitting again."
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [difficulty, navigate]);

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
      <div
        className="layout-container oir-layout tech-text"
        style={{ textAlign: "center", marginTop: "100px" }}
      >
        <h2>Syncing OIR Question Dataset...</h2>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="layout-container oir-layout" style={{ textAlign: "center", marginTop: "80px" }}>
        <div className="card card-dossier">
          <div className="card-body">
            <h2>Could Not Load OIR Test</h2>
            <p style={{ color: "var(--color-danger)", margin: "var(--space-md) 0" }}>
              {errorMessage || "No questions were returned for this configuration."}
            </p>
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

  return (
    <div className="layout-container oir-layout">
      {errorMessage && (
        <div
          className="form-feedback"
          style={{
            backgroundColor: "var(--color-danger-bg)",
            color: "var(--color-danger)",
            borderLeft: "4px solid var(--color-danger)",
            padding: "var(--space-md)",
            marginBottom: "var(--space-md)",
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* Upper Status Header Card */}
      <div className="card card-dossier" style={{ width: "100%", marginBottom: "var(--space-md)" }}>
        <div
          className="card-body"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
        >
          <span className="tech-text" style={{ fontWeight: "700" }}>
            QUESTION {currentIdx + 1} OF {questions.length}
          </span>
          <span
            className="badge badge-danger"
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
                  onClick={executeSubmission}
                  disabled={submitting}
                >
                  {submitting ? "Submitting..." : "Submit Test"}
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
    </div>
  );
}

export default OIRTest;