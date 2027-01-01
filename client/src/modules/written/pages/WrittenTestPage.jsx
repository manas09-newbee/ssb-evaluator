import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import Header from "../../../components/common/Header";
import {
  LoadingSkeleton,
  ErrorNotice,
  InlineSpinner,
} from "../../../components/common/FeedbackUI";
import { useToast } from "../../../context/useToast";
import { getApiErrorMessage } from "../../../utils/apiError";
import { getWrittenMockPaper, submitWrittenMock } from "../services/writtenService";
import "../styles/written.css";

const LETTERS = ["A", "B", "C", "D"];

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function WrittenTestPage() {
  const { mockKey } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [paper, setPaper] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [marked, setMarked] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const startedAtRef = useRef(null);
  const submissionIdRef = useRef("");
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const decodedKey = decodeURIComponent(mockKey || "");

    getWrittenMockPaper(decodedKey)
      .then((data) => {
        if (!active) return;
        setPaper(data);
        setSecondsLeft((data.durationMinutes || 25) * 60);
        startedAtRef.current = Date.now();
        submissionIdRef.current = `wr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Unable to load this mock test paper."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mockKey]);

  const handleSubmit = useCallback(
    async (isAuto = false) => {
      if (!paper || submitting) return;
      if (!isAuto) {
        const answeredCount = Object.values(answers).filter(Boolean).length;
        const unanswered = paper.questions.length - answeredCount;
        const ok = window.confirm(
          unanswered > 0
            ? `You have answered ${answeredCount} of ${paper.questions.length} questions (${unanswered} unanswered). Submit test now?`
            : `Submit your completed test (${paper.questions.length} questions)?`
        );
        if (!ok) return;
      }

      setSubmitting(true);
      try {
        const elapsed = startedAtRef.current
          ? Math.round((Date.now() - startedAtRef.current) / 1000)
          : 0;
        const payload = {
          mockKey: paper.mockKey,
          answers: paper.questions.map((q) => ({
            questionId: q.id,
            selectedAnswer: answers[q.id] || "",
          })),
          timeTaken: elapsed,
          submissionId: submissionIdRef.current,
        };
        const res = await submitWrittenMock(payload);
        toast.success(isAuto ? "Time up! Test submitted automatically." : "Test submitted!");
        navigate(`/written/report/${res.attemptId}`, { replace: true });
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Submission failed. Please retry."));
        setSubmitting(false);
      }
    },
    [paper, submitting, answers, navigate, toast]
  );

  // Countdown timer
  useEffect(() => {
    if (!paper || loading || error || submitting) return undefined;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [paper, loading, error, submitting, handleSubmit]);

  if (loading) {
    return (
      <div className="layout-container wr-page">
        <Header />
        <LoadingSkeleton variant="page" label="Preparing exam paper..." />
      </div>
    );
  }

  if (error || !paper) {
    return (
      <div className="layout-container wr-page">
        <Header />
        <ErrorNotice
          message={error || "Exam paper unavailable."}
          onRetry={() => navigate("/written")}
          retryLabel="Back to Written Mocks"
        />
      </div>
    );
  }

  const questions = paper.questions || [];
  const currentQ = questions[currentIdx];
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const markedCount = Object.values(marked).filter(Boolean).length;

  return (
    <div className="layout-container wr-page">
      <Header />

      <main className="wr-main">
        {/* Sticky CBT Exam Header */}
        <section className="wr-cbt-bar">
          <div>
            <span className={`wr-exam-tag wr-exam-${paper.examType} tech-text`}>
              {paper.examType}
            </span>
            <strong style={{ marginLeft: "10px", color: "var(--color-text-primary)" }}>
              {paper.title}
            </strong>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginTop: "2px" }}>
              Marking: +{paper.positiveMarks} correct
              {paper.negativeMarks > 0 ? ` / -${paper.negativeMarks} wrong` : " / No negative marking"}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            <div className={`wr-timer${secondsLeft <= 120 ? " urgent" : ""}`}>
              {formatClock(secondsLeft)}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleSubmit(false)}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <InlineSpinner size={14} /> Submitting…
                </>
              ) : (
                "Submit Test"
              )}
            </button>
          </div>
        </section>

        <div className="wr-cbt-layout">
          {/* Active Question Card */}
          <section className="wr-question-card">
            <div className="wr-q-head">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="badge badge-info">
                  Question {currentIdx + 1} of {questions.length}
                </span>
                <span className="badge badge-outline">{currentQ.section}</span>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  setMarked((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
                }
              >
                {marked[currentQ.id] ? "Unmark Review" : "Mark for Review"}
              </button>
            </div>

            <p className="wr-q-text">{currentQ.question}</p>

            <div className="wr-options" role="radiogroup" aria-label="Answer choices">
              {currentQ.options.map((opt, idx) => {
                const isSelected = answers[currentQ.id] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`wr-option-btn${isSelected ? " selected" : ""}`}
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [currentQ.id]: opt }))
                    }
                  >
                    <span className="wr-option-letter">{LETTERS[idx] || idx + 1}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="wr-q-actions">
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={!answers[currentQ.id]}
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = { ...prev };
                      delete next[currentQ.id];
                      return next;
                    })
                  }
                >
                  Clear Response
                </button>
              </div>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                >
                  Save &amp; Next →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleSubmit(false)}
                  disabled={submitting}
                >
                  Finish &amp; Submit
                </button>
              )}
            </div>
          </section>

          {/* Question Palette Sidebar */}
          <aside className="wr-palette-card" aria-label="Question palette">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: "var(--font-size-sm)" }}>Question Palette</strong>
              <Link to="/written" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                Exit
              </Link>
            </div>

            <div className="wr-palette-grid">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIdx;
                const isAns = Boolean(answers[q.id]);
                const isMark = Boolean(marked[q.id]);
                const cls = [
                  "wr-pal-btn",
                  isMark ? "marked" : isAns ? "answered" : "",
                  isCurrent ? "current" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={cls}
                    onClick={() => setCurrentIdx(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="wr-pal-legend">
              <div>
                <strong>Answered:</strong> {answeredCount} / {questions.length}
              </div>
              <div>
                <strong>Marked for Review:</strong> {markedCount}
              </div>
              <div>
                <strong>Unanswered:</strong> {questions.length - answeredCount}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default WrittenTestPage;
