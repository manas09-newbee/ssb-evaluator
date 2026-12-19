import { useEffect, useState, useRef, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../../../components/common/Header";
import { useToast } from "../../../context/useToast";
import {
  LoadingSkeleton,
  ErrorNotice,
  InlineSpinner,
} from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import {
  getInterviewSession,
  getHistory,
  submitAnswer,
  endInterview,
  transcribeAudio,
} from "../services/interviewService";

const ACTIVE_SESSION_STORAGE_KEY = "olqinsight_active_interview_session";

function getBestVoice() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  const englishVoices = voices.filter((v) => v.lang.startsWith("en"));

  const naturalVoice = englishVoices.find(
    (v) =>
      v.name.toLowerCase().includes("natural") ||
      v.name.toLowerCase().includes("online")
  );
  if (naturalVoice) return naturalVoice;

  const googleVoice = englishVoices.find((v) =>
    v.name.toLowerCase().includes("google")
  );
  if (googleVoice) return googleVoice;

  const enUSVoice = englishVoices.find((v) => v.lang === "en-US");
  if (enUSVoice) return enUSVoice;

  return englishVoices[0] || null;
}

function InterviewPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const resolvedSessionId =
    location.state?.sessionId ||
    searchParams.get("sessionId") ||
    localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) ||
    "";

  const [sessionId] = useState(resolvedSessionId);
  const [question, setQuestion] = useState(location.state?.question || "");
  const [stage, setStage] = useState("introduction");
  const [sessionStatus, setSessionStatus] = useState("ongoing");
  const [answer, setAnswer] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(!location.state?.question && Boolean(resolvedSessionId));
  const [report, setReport] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [contradictions, setContradictions] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const [statusNotice, setStatusNotice] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);

  const recognitionRef = useRef(null);
  const speakTimeoutRef = useRef(null);
  const isListeningRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const answerRef = useRef("");
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);

  useEffect(() => {
    answerRef.current = answer;
  }, [answer]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (sessionStatus === "ongoing" && answer.trim().length > 0 && !isEnding) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [sessionStatus, answer, isEnding]);

  const speakQuestion = useCallback((text) => {
    if (!text || typeof window === "undefined" || !window.speechSynthesis) return;

    if (speakTimeoutRef.current) {
      clearTimeout(speakTimeoutRef.current);
    }

    window.speechSynthesis.cancel();

    speakTimeoutRef.current = setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      const bestVoice = getBestVoice();
      if (bestVoice) {
        utterance.voice = bestVoice;
      }

      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    }, 300);
  }, []);

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Already stopped
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current) {
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      recorder.onstop = async () => {
        try {
          setIsTranscribing(true);
          const audioBlob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });

          if (audioBlob.size > 0) {
            try {
              const data = await transcribeAudio(audioBlob);
              if (data?.transcript && data.transcript.trim()) {
                const clean = data.transcript.trim();
                setAnswer(clean);
                finalTranscriptRef.current = clean;
              }
            } catch (err) {
              console.warn(
                "[Transcription] Audio transcription fallback to Web Speech:",
                err.response?.data?.message || err.message
              );
            }
          }
        } catch (err) {
          console.error("[Transcription] Failed:", err.message);
        } finally {
          setIsTranscribing(false);
        }
      };

      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  // Hydrate full interview state from MongoDB when resuming or refreshing
  useEffect(() => {
    let cancelled = false;

    const hydrateSession = async () => {
      if (!sessionId) {
        setRestoring(false);
        return;
      }

      if (location.state?.question) {
        localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
        speakQuestion(location.state.question);
        setRestoring(false);
        return;
      }

      try {
        setRestoring(true);
        const data = await getInterviewSession(sessionId);
        if (cancelled) return;

        setQuestion(data.currentQuestion || "");
        setStage(data.stage || "introduction");
        setSessionStatus(data.status || "ongoing");
        setHistory(data.transcript || []);
        if (data.responseMetrics) setMetrics(data.responseMetrics);
        if (data.contradictionNotes) setContradictions(data.contradictionNotes);

        if (data.status === "completed") {
          localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
          setReport(data.report || null);
        } else {
          localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
          if (data.currentQuestion) {
            speakQuestion(data.currentQuestion);
          }
        }
      } catch (err) {
        if (!cancelled) {
          localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
          setErrorBanner(
            getApiErrorMessage(
              err,
              "Could not restore your interview session. Please start a new session from your PIQ."
            )
          );
        }
      } finally {
        if (!cancelled) {
          setRestoring(false);
        }
      }
    };

    hydrateSession();

    return () => {
      cancelled = true;
      if (speakTimeoutRef.current) {
        clearTimeout(speakTimeoutRef.current);
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      stopListening();
    };
  }, [sessionId, location.state?.question, speakQuestion, stopListening]);

  const startListening = async () => {
    if (isListening) return;
    setErrorBanner("");

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorBanner(
        "Speech recognition is not supported in this browser. Please type your response below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      finalTranscriptRef.current = answerRef.current;

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-IN";

      recognition.onstart = () => {
        setIsListening(true);
        isListeningRef.current = true;
      };

      recognition.onresult = (event) => {
        let interimTranscript = "";
        let finalSessionTranscript = "";

        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalSessionTranscript += transcript + " ";
          } else {
            interimTranscript += transcript + " ";
          }
        }

        const currentFullText = finalTranscriptRef.current + finalSessionTranscript;
        setAnswer(currentFullText + interimTranscript);
      };

      recognition.onerror = (event) => {
        console.warn("Speech recognition error:", event.error);
      };

      recognition.onend = () => {
        if (isListeningRef.current) {
          finalTranscriptRef.current = answerRef.current;
          try {
            recognition.start();
          } catch (err) {
            console.warn("Failed to auto-restart speech recognition:", err.message);
          }
        } else {
          setIsListening(false);
        }
      };

      recognition.start();
    } catch (error) {
      console.error("Microphone access error:", error);
      setErrorBanner(
        "Could not access your microphone. Please grant microphone permission or type your answer below."
      );
    }
  };

  const finalizeInterview = async () => {
    stopListening();
    setErrorBanner("");
    setConfirmEnd(false);

    try {
      setLoading(true);
      setIsEnding(true);
      const data = await endInterview(sessionId);

      setSessionStatus("completed");
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);

      if (data.evaluationUnavailable) {
        setReport({ unavailable: true, message: data.message });
      } else {
        setReport(data.report);
      }

      if (data.responseMetrics) setMetrics(data.responseMetrics);
      if (data.contradictionNotes) setContradictions(data.contradictionNotes);
      setStatusNotice("Interview session concluded and saved to your assessment history.");
      toast.success("Interview report generated.");
    } catch (error) {
      const msg = getApiErrorMessage(error, "Failed to generate the final interview report.");
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setIsEnding(false);
    }
  };

  const handleSubmit = async () => {
    setErrorBanner("");
    if (!answer.trim()) {
      setErrorBanner("Please speak or type your answer before submitting.");
      return;
    }

    stopListening();

    try {
      setLoading(true);
      const data = await submitAnswer(sessionId, answer.trim());

      if (data.responseMetrics) {
        setMetrics(data.responseMetrics);
      }

      const historyData = await getHistory(sessionId);
      setHistory(Array.isArray(historyData) ? historyData : []);
      setAnswer("");

      if (data.interviewCompleted) {
        setQuestion("All interview stages completed. Compiling final OLQ evaluation...");
        speakQuestion("Thank you. Your interview is complete. Compiling your evaluation.");
        await finalizeInterview();
        return;
      }

      setQuestion(data.nextQuestion);
      if (data.stage) setStage(data.stage);
      speakQuestion(data.nextQuestion);
    } catch (error) {
      const msg = getApiErrorMessage(error, "Failed to submit your answer. Please retry.");
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (restoring) {
    return (
      <div className="layout-container">
        <Header />
        <LoadingSkeleton variant="page" label="Restoring your interview session..." />
      </div>
    );
  }

  if (!sessionId) {
    return (
      <div className="layout-container">
        <Header />
        <div className="card card-dossier">
          <div className="card-dossier-inner card-body" style={{ textAlign: "center", padding: "var(--space-xxl)" }}>
            <h2>No Active Interview Session</h2>
            <p style={{ margin: "var(--space-md) 0" }}>
              {errorBanner || "Please complete or confirm your PIQ dossier to begin an AI Interview."}
            </p>
            <button type="button" className="btn btn-primary" onClick={() => navigate("/piq")}>
              Go to PIQ Dossier
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="layout-container">
      <Header />
      <div className="card card-dossier" style={{ marginBottom: "var(--space-xl)" }}>
        <div className="card-dossier-inner">
          <div className="card-header">
            <div>
              <h1 className="card-title" style={{ margin: 0 }}>
                AI Interviewing Officer
              </h1>
              <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                Stage: {stage}
              </span>
            </div>
            <span
              className={`badge ${
                sessionStatus === "completed" ? "badge-success" : "badge-info"
              }`}
            >
              {sessionStatus === "completed" ? "Completed" : "Active Session"}
            </span>
          </div>

          <div className="card-body">
            {errorBanner && (
              <div style={{ marginBottom: "var(--space-md)" }}>
                <ErrorNotice message={errorBanner} />
              </div>
            )}

            {statusNotice && (
              <div
                className="form-feedback"
                style={{
                  backgroundColor: "var(--color-bg-base)",
                  borderLeft: "4px solid var(--color-primary)",
                  padding: "var(--space-md)",
                  marginBottom: "var(--space-md)",
                }}
              >
                {statusNotice}
              </div>
            )}

            {sessionStatus !== "completed" && (
              <>
                <div
                  className="card card-interactive"
                  style={{
                    backgroundColor: "var(--color-bg-base)",
                    borderColor: "var(--color-primary-light)",
                  }}
                >
                  <div className="card-body">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span
                        className="tech-text"
                        style={{
                          fontWeight: "bold",
                          textTransform: "uppercase",
                          color: "var(--color-primary)",
                        }}
                      >
                        Active Question
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => speakQuestion(question)}
                        disabled={!question || isSpeaking}
                      >
                        {isSpeaking ? "Speaking..." : "Replay Voice"}
                      </button>
                    </div>
                    <p
                      style={{
                        fontSize: "var(--font-size-lg)",
                        fontWeight: "bold",
                        marginTop: "var(--space-xs)",
                        lineHeight: "1.4",
                      }}
                    >
                      {question}
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    margin: "var(--space-lg) 0",
                    display: "flex",
                    gap: "var(--space-md)",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    className={`btn ${isListening ? "btn-danger" : "btn-primary"}`}
                    onClick={isListening ? stopListening : startListening}
                    disabled={isEnding || isTranscribing}
                  >
                    {isListening ? "Stop Speaking" : "Start Speaking"}
                  </button>

                  <span
                    role="status"
                    aria-live="polite"
                    className={`badge ${
                      isListening
                        ? "badge-success"
                        : isTranscribing
                        ? "badge-info"
                        : "badge-muted"
                    }`}
                  >
                    {isListening
                      ? "Recording Active"
                      : isTranscribing
                      ? "Transcribing Audio…"
                      : "Microphone Inactive"}
                  </span>
                </div>

                <div className="form-group" style={{ marginTop: "var(--space-md)" }}>
                  <label className="form-label" htmlFor="interview-answer">
                    Transcription Output / Current Answer Input
                  </label>
                  <textarea
                    id="interview-answer"
                    className="form-control form-control-tech"
                    rows="8"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Spoken answers are transcribed here in real-time. Manual text input functions as a fallback..."
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-md)",
                    flexWrap: "wrap",
                    marginTop: "var(--space-lg)",
                    alignItems: "center",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={handleSubmit}
                    disabled={loading || isSpeaking || isEnding || isTranscribing}
                  >
                    {isSpeaking ? (
                      "IO Speaking…"
                    ) : loading ? (
                      <>
                        <InlineSpinner size={16} /> Processing…
                      </>
                    ) : (
                      "Submit Answer"
                    )}
                  </button>

                  {!confirmEnd ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-lg"
                      onClick={() => setConfirmEnd(true)}
                      disabled={isEnding || loading}
                    >
                      {isEnding ? "Compiling Report..." : "End Interview"}
                    </button>
                  ) : (
                    <div style={{ display: "flex", gap: "var(--space-sm)", alignItems: "center" }}>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={finalizeInterview}
                        disabled={isEnding}
                      >
                        Confirm End & Generate Report
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setConfirmEnd(false)}
                        disabled={isEnding}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {sessionStatus === "completed" && (
              <div style={{ display: "flex", gap: "var(--space-md)", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate("/piq")}
                >
                  Start Another Interview
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => navigate("/profile")}
                >
                  View Profile History
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Structured metrics analysis */}
      {metrics && (
        <div className="card card-dossier" style={{ marginBottom: "var(--space-xl)" }}>
          <div className="card-dossier-inner">
            <div className="card-header card-header-accent">
              <h2 className="card-title">Candidate Response Analytics</h2>
            </div>
            <div className="card-body">
              <div className="form-grid form-grid-3">
                <div className="card" style={{ textAlign: "center", backgroundColor: "var(--color-bg-base)" }}>
                  <div className="card-body">
                    <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                      Total Questions
                    </span>
                    <h3 style={{ margin: "var(--space-xs) 0 0 0" }}>
                      {metrics.totalQuestionsAnswered}
                    </h3>
                  </div>
                </div>
                <div className="card" style={{ textAlign: "center", backgroundColor: "var(--color-bg-base)" }}>
                  <div className="card-body">
                    <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                      Avg Answer Length
                    </span>
                    <h3 style={{ margin: "var(--space-xs) 0 0 0" }}>
                      {metrics.averageAnswerLength}{" "}
                      <span className="tech-text" style={{ fontSize: "var(--font-size-xs)" }}>
                        chars
                      </span>
                    </h3>
                  </div>
                </div>
                <div className="card" style={{ textAlign: "center", backgroundColor: "var(--color-bg-base)" }}>
                  <div className="card-body">
                    <span className="tech-text" style={{ color: "var(--color-text-secondary)" }}>
                      Duration
                    </span>
                    <h3 style={{ margin: "var(--space-xs) 0 0 0" }}>
                      {Math.floor((metrics.totalInterviewDuration || 0) / 60)}m{" "}
                      {(metrics.totalInterviewDuration || 0) % 60}s
                    </h3>
                  </div>
                </div>
              </div>

              {contradictions && contradictions.length > 0 && (
                <div
                  className="card"
                  style={{ marginTop: "var(--space-lg)", borderColor: "var(--color-danger-border)" }}
                >
                  <div className="card-header" style={{ backgroundColor: "var(--color-danger-bg)" }}>
                    <h4
                      className="card-title"
                      style={{ color: "var(--color-danger)", fontSize: "var(--font-size-md)" }}
                    >
                      Discrepancies & Contradictions Flagged
                    </h4>
                  </div>
                  <div className="card-body" style={{ backgroundColor: "var(--color-danger-bg)" }}>
                    <ul style={{ paddingLeft: "var(--space-md)" }}>
                      {contradictions.map((item, idx) => (
                        <li
                          key={idx}
                          className="tech-text"
                          style={{
                            color: "var(--color-danger)",
                            marginBottom: "var(--space-xs)",
                            listStyleType: "square",
                          }}
                        >
                          <strong>Verification check #{item.atQuestion}:</strong> {item.findings}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interview Evaluation Report Panel */}
      {report && (
        <div className="card card-dossier" style={{ marginBottom: "var(--space-xl)" }}>
          <div className="card-dossier-inner">
            <div className="card-header">
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>
                  Interview Evaluation Report
                </h2>
                {report.provider && (
                  <span className="tech-text" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                    Assessor Model: {report.provider}
                  </span>
                )}
              </div>
              {report.unavailable ? (
                <span className="badge badge-danger">Evaluation Unavailable</span>
              ) : (
                <div style={{ display: "flex", gap: "var(--space-sm)", alignItems: "center" }}>
                  {report.overallScore != null && (
                    <span className="badge badge-info">
                      Overall Score: {report.overallScore}/100
                    </span>
                  )}
                  <span className="badge badge-success">Evaluation Concluded</span>
                </div>
              )}
            </div>
            <div className="card-body">
              {report.unavailable ? (
                <div
                  className="form-feedback"
                  style={{
                    backgroundColor: "var(--color-danger-bg)",
                    color: "var(--color-danger)",
                    padding: "var(--space-md)",
                    borderLeft: "4px solid var(--color-danger)",
                  }}
                >
                  <strong>AI Evaluation Unavailable:</strong>{" "}
                  {report.message ||
                    "Your interview transcript has been saved, but AI scoring could not be completed at this time."}
                </div>
              ) : typeof report === "object" ? (
                <div>
                  <h4
                    className="tech-text"
                    style={{
                      fontWeight: "bold",
                      textTransform: "uppercase",
                      marginBottom: "var(--space-md)",
                    }}
                  >
                    Officer Like Qualities (OLQ) Ratings
                  </h4>
                  <div className="form-grid form-grid-2" style={{ marginBottom: "var(--space-lg)" }}>
                    <div className="card">
                      <div className="card-body" style={{ padding: "var(--space-md)" }}>
                        <ul
                          className="tech-text"
                          style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
                        >
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Effective Intelligence:</span>
                            <span className="badge badge-outline badge-info">
                              {report.effectiveIntelligence ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Reasoning Ability:</span>
                            <span className="badge badge-outline badge-info">
                              {report.reasoning ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Self Confidence:</span>
                            <span className="badge badge-outline badge-info">
                              {report.selfConfidence ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Leadership:</span>
                            <span className="badge badge-outline badge-info">
                              {report.leadership ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Initiative:</span>
                            <span className="badge badge-outline badge-info">
                              {report.initiative ?? "—"}/10
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                    <div className="card">
                      <div className="card-body" style={{ padding: "var(--space-md)" }}>
                        <ul
                          className="tech-text"
                          style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}
                        >
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Responsibility:</span>
                            <span className="badge badge-outline badge-info">
                              {report.responsibility ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Social Adaptability:</span>
                            <span className="badge badge-outline badge-info">
                              {report.socialAdaptability ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Communication:</span>
                            <span className="badge badge-outline badge-info">
                              {report.communication ?? "—"}/10
                            </span>
                          </li>
                          <li style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Courage:</span>
                            <span className="badge badge-outline badge-info">
                              {report.courage ?? "—"}/10
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="form-grid form-grid-2" style={{ marginBottom: "var(--space-lg)" }}>
                    <div className="card">
                      <div className="card-header card-header-accent">
                        <h4 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
                          Thematic Strengths
                        </h4>
                      </div>
                      <div className="card-body">
                        <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "circle" }}>
                          {(report.strengths || []).map((str, idx) => (
                            <li
                              key={idx}
                              style={{ marginBottom: "var(--space-xxs)", fontSize: "var(--font-size-sm)" }}
                            >
                              {str}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <div className="card">
                      <div
                        className="card-header"
                        style={{ borderLeft: "4px solid var(--color-danger)" }}
                      >
                        <h4
                          className="card-title"
                          style={{ fontSize: "var(--font-size-md)", color: "var(--color-danger)" }}
                        >
                          Thematic Weaknesses
                        </h4>
                      </div>
                      <div className="card-body">
                        <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "circle" }}>
                          {(report.weaknesses || []).map((wk, idx) => (
                            <li
                              key={idx}
                              style={{ marginBottom: "var(--space-xxs)", fontSize: "var(--font-size-sm)" }}
                            >
                              {wk}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {report.contradictions && report.contradictions.length > 0 && (
                    <div
                      className="card"
                      style={{ marginBottom: "var(--space-lg)", borderColor: "var(--color-danger-border)" }}
                    >
                      <div className="card-header" style={{ backgroundColor: "var(--color-danger-bg)" }}>
                        <h4
                          className="card-title"
                          style={{ color: "var(--color-danger)", fontSize: "var(--font-size-md)" }}
                        >
                          Contradictions Log
                        </h4>
                      </div>
                      <div className="card-body" style={{ backgroundColor: "var(--color-danger-bg)" }}>
                        <ul style={{ paddingLeft: "var(--space-md)" }}>
                          {report.contradictions.map((con, idx) => (
                            <li
                              key={idx}
                              className="tech-text"
                              style={{ color: "var(--color-danger)", marginBottom: "var(--space-xs)" }}
                            >
                              {con}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  <h3
                    className="card-title"
                    style={{ fontSize: "var(--font-size-md)", marginBottom: "var(--space-xs)" }}
                  >
                    Assessor Recommendation Summary
                  </h3>
                  <p
                    style={{
                      lineHeight: "1.6",
                      backgroundColor: "var(--color-bg-base)",
                      padding: "var(--space-md)",
                      borderLeft: "4px solid var(--color-primary)",
                      borderRadius: "var(--radius-sm)",
                    }}
                  >
                    {report.recommendationSummary}
                  </p>
                </div>
              ) : (
                <pre
                  className="form-control-tech"
                  style={{
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    padding: "var(--space-md)",
                    backgroundColor: "var(--color-bg-base)",
                  }}
                >
                  {String(report)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Conversation Log */}
      {history.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
              Interview Conversation Log
            </h3>
          </div>
          <div className="card-body">
            {history.map((item, index) => (
              <div
                key={index}
                style={{
                  marginBottom: "var(--space-md)",
                  paddingBottom: "var(--space-md)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                <div style={{ marginBottom: "var(--space-xxs)" }}>
                  <span className="badge badge-muted" style={{ marginRight: "var(--space-xs)" }}>
                    IO
                  </span>
                  <strong>{item.question}</strong>
                </div>
                <div>
                  <span
                    className="badge badge-outline badge-info"
                    style={{ marginRight: "var(--space-xs)" }}
                  >
                    You
                  </span>
                  <span>{item.answer}</span>
                </div>
                {item.stage && (
                  <div
                    className="tech-text"
                    style={{
                      fontSize: "var(--font-size-xs)",
                      color: "var(--color-text-muted)",
                      marginTop: "var(--space-xxs)",
                    }}
                  >
                    Stage: {item.stage} | Character Count: {item.answerLength}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default InterviewPage;