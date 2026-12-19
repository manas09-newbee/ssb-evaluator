import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "../../../components/common/Header";
import PreparationDashboard from "../components/PreparationDashboard";
import QuestionWorkspace from "../components/QuestionWorkspace";
import ModelAnswerPanel from "../components/ModelAnswerPanel";
import CandidateAnswerEditor from "../components/CandidateAnswerEditor";
import AIReviewPanel from "../components/AIReviewPanel";
import {
  getLatestPreparation,
  getPreparation,
  saveCandidateAnswer,
  reviewCandidateAnswer,
  regeneratePreparation,
} from "../services/answerStudioService";
import "../styles/answerStudio.css";

const CATEGORY_ORDER = [
  "personal_awareness",
  "family_relationships",
  "education_academics",
  "hobbies_interests",
  "achievements_responsibilities",
  "friends_social",
  "defence_motivation",
];

function AnswerStudioPage() {
  const { id: routePrepId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [preparation, setPreparation] = useState(null);
  const [versions, setVersions] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showModelAnswer, setShowModelAnswer] = useState(false);

  // Per-question controlled editor state
  const [draftsByQ, setDraftsByQ] = useState({});
  const [updatedAtByQ, setUpdatedAtByQ] = useState({});
  const [saveStatus, setSaveStatus] = useState("idle");
  const [saveError, setSaveError] = useState("");

  // AI review state
  const [reviewLoadingAction, setReviewLoadingAction] = useState(null);
  const [reviewError, setReviewError] = useState("");
  const [reviewCachedByQ, setReviewCachedByQ] = useState({});
  const [dismissedReviewByQ, setDismissedReviewByQ] = useState({});

  // Regeneration confirmation modal state (replaces window.confirm)
  const [showRegenModal, setShowRegenModal] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState("");

  const textareaRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const latestDraftRef = useRef("");
  const latestExpectedUpdatedAtRef = useRef(null);
  const activeQuestionRef = useRef(null);
  const activePrepIdRef = useRef(null);

  const hydratePreparation = useCallback((prepData, versionList = []) => {
    setPreparation(prepData);
    setVersions(versionList);
    activePrepIdRef.current = prepData?._id || null;

    const initialDrafts = {};
    const initialUpdated = {};
    (prepData?.questions || []).forEach((q) => {
      const text = q.candidateAnswer?.draftText ?? q.candidateAnswer?.finalText ?? "";
      initialDrafts[q.questionId] = text;
      initialUpdated[q.questionId] = q.candidateAnswer?.updatedAt || null;
    });
    setDraftsByQ(initialDrafts);
    setUpdatedAtByQ(initialUpdated);
    setActiveIndex(0);
    setShowModelAnswer(false);
    setSaveStatus("idle");
    setSaveError("");
    setReviewError("");
    setReviewCachedByQ({});
    setDismissedReviewByQ({});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError("");
      try {
        if (routePrepId) {
          const data = await getPreparation(routePrepId);
          if (!cancelled && data?.preparation) {
            hydratePreparation(data.preparation, data.versions || []);
          }
        } else {
          const data = await getLatestPreparation();
          if (!cancelled) {
            if (data?.hasPreparation && data.preparation) {
              hydratePreparation(data.preparation, data.versions || []);
            } else {
              navigate("/piq", { replace: true });
              return;
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err.response?.data?.message ||
              "Could not load your PIQ Answer Studio preparation. Please try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [routePrepId, navigate, hydratePreparation]);

  const questions = useMemo(() => preparation?.questions || [], [preparation]);
  const activeQuestion = questions[activeIndex] || null;
  const activeQuestionId = activeQuestion?.questionId || null;
  const activeDraftText = activeQuestionId ? draftsByQ[activeQuestionId] ?? "" : "";

  useEffect(() => {
    activeQuestionRef.current = activeQuestion;
    latestDraftRef.current = activeDraftText;
    latestExpectedUpdatedAtRef.current = activeQuestionId
      ? updatedAtByQ[activeQuestionId] || null
      : null;
  }, [activeQuestion, activeDraftText, activeQuestionId, updatedAtByQ]);

  // Detect if localStorage PIQ edited since this preparation snapshot
  const piqChangedOnClient = useMemo(() => {
    if (!preparation?.piqSnapshot) return false;
    try {
      const saved = JSON.parse(localStorage.getItem("ssb_piq_data") || "null");
      if (!saved) return false;
      const keys = Object.keys(preparation.piqSnapshot);
      return keys.some((k) => {
        const a = String(saved[k] || "").trim().toLowerCase();
        const b = String(preparation.piqSnapshot[k] || "").trim().toLowerCase();
        return a !== b;
      });
    } catch {
      return false;
    }
  }, [preparation]);

  const persistAnswer = useCallback(
    async (questionId, text, mode) => {
      const prepId = activePrepIdRef.current;
      if (!prepId || !questionId) return false;

      setSaveStatus("saving");
      setSaveError("");
      try {
        const expectedUpdatedAt =
          questionId === activeQuestionRef.current?.questionId
            ? latestExpectedUpdatedAtRef.current
            : updatedAtByQ[questionId] || null;

        const data = await saveCandidateAnswer(prepId, questionId, {
          text,
          mode,
          expectedUpdatedAt,
        });

        setUpdatedAtByQ((prev) => ({
          ...prev,
          [questionId]: data.candidateAnswer?.updatedAt || null,
        }));
        if (questionId === activeQuestionRef.current?.questionId) {
          latestExpectedUpdatedAtRef.current = data.candidateAnswer?.updatedAt || null;
        }

        setPreparation((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            completedCount: data.completedCount,
            totalQuestions: data.totalQuestions,
            progressPercent: data.progressPercent,
            questions: (prev.questions || []).map((q) =>
              q.questionId === questionId
                ? {
                    ...q,
                    candidateAnswer: data.candidateAnswer,
                    isCompleted: data.isCompleted,
                    isReviewStale: data.isReviewStale,
                  }
                : q
            ),
          };
        });

        setSaveStatus(mode === "final" ? "saved_final" : "saved_draft");
        return true;
      } catch (err) {
        if (err.response?.status === 409) {
          setSaveStatus("conflict");
          setSaveError(
            err.response?.data?.message ||
              "Answer changed in another session. Reload before saving."
          );
        } else {
          setSaveStatus("error");
          setSaveError(
            err.response?.data?.message || "Failed to save answer. Your text stays here."
          );
        }
        return false;
      }
    },
    [updatedAtByQ]
  );

  const handleChangeText = (nextText) => {
    if (!activeQuestionId) return;
    setDraftsByQ((prev) => ({ ...prev, [activeQuestionId]: nextText }));
    latestDraftRef.current = nextText;
    setSaveStatus("unsaved");
    setSaveError("");

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    const targetQId = activeQuestionId;
    autoSaveTimerRef.current = setTimeout(() => {
      persistAnswer(targetQId, nextText, "draft");
    }, 1500);
  };

  const handleSaveDraft = () => {
    if (!activeQuestionId) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    persistAnswer(activeQuestionId, activeDraftText, "draft");
  };

  const handleSaveFinal = () => {
    if (!activeQuestionId || !activeDraftText.trim()) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    persistAnswer(activeQuestionId, activeDraftText, "final");
  };

  const handleRestoreFinal = () => {
    if (!activeQuestion) return;
    const savedFinal = activeQuestion.candidateAnswer?.finalText || "";
    handleChangeText(savedFinal);
  };

  const handleSelectQuestion = (nextIndex) => {
    if (nextIndex === activeIndex || nextIndex < 0 || nextIndex >= questions.length) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
      if (saveStatus === "unsaved" && activeQuestionId) {
        persistAnswer(activeQuestionId, latestDraftRef.current, "draft");
      }
    }
    setActiveIndex(nextIndex);
    setShowModelAnswer(false);
    setReviewError("");
    setSaveError("");
    setSaveStatus("idle");
  };

  const handleRequestReview = async (action) => {
    if (!preparation?._id || !activeQuestionId) return;
    const trimmed = activeDraftText.trim();
    if (trimmed.length < 5) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    setReviewLoadingAction(action);
    setReviewError("");
    try {
      const data = await reviewCandidateAnswer(preparation._id, activeQuestionId, {
        action,
        answerText: trimmed,
      });

      setDismissedReviewByQ((prev) => ({ ...prev, [activeQuestionId]: false }));
      setReviewCachedByQ((prev) => ({
        ...prev,
        [activeQuestionId]: Boolean(data.cached),
      }));

      setPreparation((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          questions: (prev.questions || []).map((q) =>
            q.questionId === activeQuestionId
              ? {
                  ...q,
                  latestReview: data.review,
                  answerSpecificFollowUps: data.answerSpecificFollowUps || [],
                  isReviewStale: false,
                }
              : q
          ),
        };
      });
    } catch (err) {
      setReviewError(
        err.response?.data?.message ||
          "AI review could not complete right now. Your draft is completely safe."
      );
    } finally {
      setReviewLoadingAction(null);
    }
  };

  const handleAcceptSuggestion = (suggestedText) => {
    if (!activeQuestionId || !suggestedText) return;
    // Moves suggestion into editor as draft (user explicitly clicked Accept Suggestion)
    setDraftsByQ((prev) => ({ ...prev, [activeQuestionId]: suggestedText }));
    latestDraftRef.current = suggestedText;
    setDismissedReviewByQ((prev) => ({ ...prev, [activeQuestionId]: true }));
    persistAnswer(activeQuestionId, suggestedText, "draft");
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleEditManually = () => {
    if (textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleDismissReview = () => {
    if (!activeQuestionId) return;
    setDismissedReviewByQ((prev) => ({ ...prev, [activeQuestionId]: true }));
  };

  const handleSelectVersion = (versionId) => {
    if (!versionId || versionId === preparation?._id) return;
    navigate(`/answer-studio/${versionId}`);
  };

  const handleConfirmRegenerate = async () => {
    if (!preparation?._id) return;
    setRegenerating(true);
    setRegenError("");
    try {
      let latestLocalPiq = null;
      try {
        const parsed = JSON.parse(localStorage.getItem("ssb_piq_data") || "null");
        if (parsed && typeof parsed.name === "string" && parsed.name.trim().length >= 2) {
          latestLocalPiq = parsed;
        }
      } catch {
        latestLocalPiq = null;
      }

      const data = await regeneratePreparation(preparation._id, latestLocalPiq);
      setShowRegenModal(false);
      if (data?.preparation?._id) {
        navigate(`/answer-studio/${data.preparation._id}`);
      }
    } catch (err) {
      setRegenError(
        err.response?.data?.message ||
          "Could not regenerate questions right now. Your existing preparation and answers remain untouched."
      );
    } finally {
      setRegenerating(false);
    }
  };

  // Group questions by category for the sidebar palette
  const groupedCategories = useMemo(() => {
    const map = new Map();
    questions.forEach((q, idx) => {
      if (!map.has(q.category)) {
        map.set(q.category, {
          category: q.category,
          label: q.categoryLabel,
          items: [],
        });
      }
      map.get(q.category).items.push({ q, idx });
    });

    return CATEGORY_ORDER.filter((cat) => map.has(cat))
      .map((cat) => map.get(cat))
      .concat(
        Array.from(map.values()).filter((g) => !CATEGORY_ORDER.includes(g.category))
      );
  }, [questions]);

  if (loading) {
    return (
      <div className="layout-container">
        <Header />
        <div className="studio-shell" style={{ textAlign: "center", paddingTop: "var(--space-xxl)" }}>
          <div className="card" style={{ maxWidth: "480px", margin: "0 auto", padding: "var(--space-xl)" }}>
            <h2 style={{ margin: "0 0 var(--space-xs)" }}>Loading Workspace...</h2>
            <p className="tech-text" style={{ margin: 0, color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>
              Retrieving your PIQ Answer Studio preparation
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="layout-container">
        <Header />
        <div className="studio-shell">
          <div className="studio-banner studio-banner-danger">
            <div className="studio-banner-body">
              <strong>Unable to open workspace:</strong> {loadError}
            </div>
            <div className="studio-banner-actions">
              <Link to="/piq" className="btn btn-outline btn-sm">
                Return to PIQ Form
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!preparation || !activeQuestion) {
    return (
      <div className="layout-container">
        <Header />
        <div className="studio-shell">
          <div className="studio-banner studio-banner-info">
            <div className="studio-banner-body">
              No PIQ Answer Studio preparation found yet. Fill your PIQ to generate 20 personalized SSB questions.
            </div>
            <div className="studio-banner-actions">
              <Link to="/piq" className="btn btn-primary btn-sm">
                Open PIQ Form
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeReview =
    !dismissedReviewByQ[activeQuestionId] && activeQuestion.latestReview
      ? activeQuestion.latestReview
      : null;

  return (
    <div className="layout-container">
      <Header />
      <div className="studio-shell">
        <div className="studio-topbar">
          <nav className="studio-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Dashboard</Link>
            <span>/</span>
            <Link to="/piq">PIQ Dossier</Link>
            <span>/</span>
            <span>Answer Studio</span>
          </nav>

          <div className="studio-topbar-actions">
            <Link to="/piq" className="btn btn-outline btn-sm">
              Edit PIQ Form
            </Link>
          </div>
        </div>

        <PreparationDashboard
          preparation={preparation}
          versions={versions}
          onSelectVersion={handleSelectVersion}
          onRequestRegenerate={() => {
            setRegenError("");
            setShowRegenModal(true);
          }}
          regenerating={regenerating}
          piqChangedOnClient={piqChangedOnClient}
        />

        <div className="studio-workspace-grid">
          <aside className="studio-sidebar" aria-label="Question navigator">
            <div className="studio-sidebar-header">
              <h2>20-Question Index</h2>
              <span className="tech-text" style={{ fontSize: "11px", color: "var(--color-text-muted)" }}>
                {preparation.completedCount || 0}/20
              </span>
            </div>

            <div className="studio-cat-filters">
              {groupedCategories.map((group) => {
                const groupDone = group.items.filter((item) => item.q.isCompleted).length;
                return (
                  <div className="studio-cat-group" key={group.category}>
                    <div className="studio-cat-group-title">
                      <span>{group.label}</span>
                      <span>
                        {groupDone}/{group.items.length}
                      </span>
                    </div>
                    <div className="studio-q-grid">
                      {group.items.map(({ q, idx }) => {
                        const hasDraft =
                          !q.isCompleted &&
                          ((draftsByQ[q.questionId] ?? q.candidateAnswer?.draftText ?? "").trim().length > 0);
                        const classes = [
                          "studio-q-chip",
                          idx === activeIndex ? "is-active" : "",
                          q.isCompleted ? "is-completed" : "",
                          hasDraft ? "is-draft" : "",
                        ]
                          .filter(Boolean)
                          .join(" ");

                        return (
                          <button
                            key={q.questionId}
                            type="button"
                            className={classes}
                            onClick={() => handleSelectQuestion(idx)}
                            title={`${q.categoryLabel}: ${q.question}`}
                            aria-current={idx === activeIndex ? "true" : undefined}
                          >
                            <span>{String(q.number || idx + 1).padStart(2, "0")}</span>
                            <span className="studio-q-chip-status">
                              {q.isCompleted ? "Done" : hasDraft ? "Draft" : "Open"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="studio-legend">
              <span>
                <span className="studio-legend-dot" style={{ backgroundColor: "var(--color-success)" }} />
                Final
              </span>
              <span>
                <span className="studio-legend-dot" style={{ backgroundColor: "var(--color-accent)" }} />
                Draft
              </span>
              <span>
                <span className="studio-legend-dot" style={{ backgroundColor: "var(--color-secondary)" }} />
                Active
              </span>
            </div>
          </aside>

          <main className="studio-main">
            <QuestionWorkspace
              question={activeQuestion}
              index={activeIndex}
              total={questions.length}
              showModelAnswer={showModelAnswer}
              onToggleModelAnswer={() => setShowModelAnswer((v) => !v)}
              onPrev={() => handleSelectQuestion(activeIndex - 1)}
              onNext={() => handleSelectQuestion(activeIndex + 1)}
            />

            {showModelAnswer && (
              <ModelAnswerPanel
                question={activeQuestion}
                onCollapse={() => setShowModelAnswer(false)}
              />
            )}

            <CandidateAnswerEditor
              question={activeQuestion}
              draftText={activeDraftText}
              onChangeText={handleChangeText}
              saveStatus={saveStatus}
              saveError={saveError}
              onSaveDraft={handleSaveDraft}
              onSaveFinal={handleSaveFinal}
              onRestoreFinal={handleRestoreFinal}
              onRequestReview={handleRequestReview}
              reviewLoadingAction={reviewLoadingAction}
              reviewError={reviewError}
              textareaRef={textareaRef}
            />

            {activeReview && (
              <AIReviewPanel
                review={activeReview}
                cached={Boolean(reviewCachedByQ[activeQuestionId])}
                isStale={Boolean(activeQuestion.isReviewStale)}
                onAcceptSuggestion={handleAcceptSuggestion}
                onEditManually={handleEditManually}
                onDismiss={handleDismissReview}
              />
            )}
          </main>
        </div>

        {showRegenModal && (
          <div className="studio-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="regen-modal-title">
            <div className="studio-modal">
              <h3 id="regen-modal-title">Regenerate 20 New Questions?</h3>
              <p>
                This will generate a fresh set of 20 personalized SSB questions from your latest PIQ. Your current preparation (v{preparation.version || 1}) and all of your saved drafts and final answers will be <strong>archived safely</strong> and remain accessible from the Version switcher.
              </p>
              {regenError && (
                <div
                  className="studio-banner studio-banner-danger"
                  style={{ padding: "var(--space-xs) var(--space-sm)", marginBottom: "var(--space-md)" }}
                >
                  <div className="studio-banner-body">{regenError}</div>
                </div>
              )}
              <div className="studio-modal-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowRegenModal(false)}
                  disabled={regenerating}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleConfirmRegenerate}
                  disabled={regenerating}
                >
                  {regenerating ? "Generating v" + ((preparation.version || 1) + 1) + "..." : "Confirm & Regenerate"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AnswerStudioPage;
