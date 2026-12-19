import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "../../../components/common/Header";
import { useToast } from "../../../context/useToast";
import { LoadingSkeleton, ErrorNotice } from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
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

const COMPACT_CATEGORY_LABELS = {
  personal_awareness: "Personal",
  family_relationships: "Family",
  education_academics: "Education",
  hobbies_interests: "Hobbies",
  achievements_responsibilities: "Responsibilities",
  friends_social: "Social",
  defence_motivation: "Defence",
};

function AnswerStudioPage() {
  const { id: routePrepId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [preparation, setPreparation] = useState(null);
  const [versions, setVersions] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
    setMobileNavOpen(false);
    setSaveStatus("idle");
    setSaveError("");
    setReviewError("");
    setReviewCachedByQ({});
    setDismissedReviewByQ({});
  }, []);

  const [reloadKey, setReloadKey] = useState(0);

  const retryLoadPreparation = useCallback(() => {
    setLoading(true);
    setLoadError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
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
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            getApiErrorMessage(
              err,
              "Could not load your SSB Interview Prep workspace. Please try again."
            )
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
  }, [routePrepId, navigate, hydratePreparation, reloadKey]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (saveStatus === "unsaved" || saveStatus === "saving") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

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
        if (mode === "final") {
          toast.success("Final answer saved.");
        }
        return true;
      } catch (err) {
        if (err.response?.status === 409) {
          const msg = getApiErrorMessage(
            err,
            "Answer changed in another session. Reload before saving."
          );
          setSaveStatus("conflict");
          setSaveError(msg);
          toast.warning(msg);
        } else {
          const msg = getApiErrorMessage(
            err,
            "Failed to save answer. Your text stays here."
          );
          setSaveStatus("error");
          setSaveError(msg);
          toast.error(msg);
        }
        return false;
      }
    },
    [updatedAtByQ, toast]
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
    setMobileNavOpen(false);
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
      const msg = getApiErrorMessage(
        err,
        "AI review could not complete right now. Your draft is completely safe."
      );
      setReviewError(msg);
      toast.error(msg);
    } finally {
      setReviewLoadingAction(null);
    }
  };

  const handleAcceptSuggestion = (suggestedText) => {
    if (!activeQuestionId || !suggestedText) return;
    // Moves suggestion into editor as draft (user explicitly clicked Accept suggestion)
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
        toast.success("Fresh set of 20 questions created.");
        navigate(`/answer-studio/${data.preparation._id}`);
      }
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        "Could not regenerate questions right now. Your existing preparation and answers remain untouched."
      );
      setRegenError(msg);
      toast.error(msg);
    } finally {
      setRegenerating(false);
    }
  };

  // Group questions by category with compact display labels
  const groupedCategories = useMemo(() => {
    const map = new Map();
    questions.forEach((q, idx) => {
      if (!map.has(q.category)) {
        map.set(q.category, {
          category: q.category,
          label: COMPACT_CATEGORY_LABELS[q.category] || q.categoryLabel,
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
      <div className="studio-page">
        <Header />
        <div className="studio-shell">
          <LoadingSkeleton variant="page" label="Loading your SSB Interview Prep workspace..." />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="studio-page">
        <Header />
        <div className="studio-shell">
          <div style={{ marginTop: "var(--space-lg)" }}>
            <ErrorNotice
              message={loadError}
              onRetry={retryLoadPreparation}
              retryLabel="Retry Loading"
            />
            <div style={{ marginTop: "var(--space-md)" }}>
              <Link to="/piq" className="st-btn st-btn-secondary">
                Return to PIQ form
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!preparation || !activeQuestion) {
    return (
      <div className="studio-page">
        <Header />
        <div className="studio-shell">
          <div className="studio-state-card">
            <h2>No preparation found yet</h2>
            <p>
              Fill in your PIQ to generate 20 personalized SSB interview
              questions.
            </p>
            <Link to="/piq" className="st-btn st-btn-primary">
              Open PIQ form
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalCount = preparation.totalQuestions || questions.length || 20;
  const completedCount = preparation.completedCount || 0;
  const activeReview =
    !dismissedReviewByQ[activeQuestionId] && activeQuestion.latestReview
      ? activeQuestion.latestReview
      : null;

  return (
    <div className="studio-page">
      <Header />
      <div className="studio-shell">
        <div className="studio-topbar">
          <nav className="studio-breadcrumb" aria-label="Breadcrumb">
            <Link to="/piq">Edit PIQ Form</Link>
            <span className="studio-sep">/</span>
            <span>SSB Interview Prep</span>
          </nav>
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

        <div className="studio-layout">
          <div>
            <button
              type="button"
              className="studio-mobile-nav-toggle"
              onClick={() => setMobileNavOpen((open) => !open)}
              aria-expanded={mobileNavOpen}
              aria-controls="studio-question-sidebar"
            >
              <span className="studio-mobile-nav-left">
                Question {activeQuestion.number || activeIndex + 1} of {totalCount}
              </span>
              <span className="studio-mobile-nav-right">
                {completedCount}/{totalCount} done {mobileNavOpen ? "▴" : "▾"}
              </span>
            </button>

            <aside
              id="studio-question-sidebar"
              className={`studio-sidebar${mobileNavOpen ? " is-open" : ""}`}
              aria-label="Question navigator"
            >
              <div className="studio-sidebar-head">
                <h2 className="studio-sidebar-title">Questions</h2>
                <span className="studio-sidebar-count">
                  {completedCount}/{totalCount}
                </span>
              </div>

              <div className="studio-cat-list">
                {groupedCategories.map((group) => {
                  const groupDone = group.items.filter((item) => item.q.isCompleted).length;
                  return (
                    <div key={group.category}>
                      <div className="studio-cat-label">
                        <span>{group.label}</span>
                        <span>
                          {groupDone}/{group.items.length}
                        </span>
                      </div>
                      <div className="studio-num-grid">
                        {group.items.map(({ q, idx }) => {
                          const num = q.number || idx + 1;
                          const hasDraft =
                            !q.isCompleted &&
                            (draftsByQ[q.questionId] ?? q.candidateAnswer?.draftText ?? "").trim()
                              .length > 0;
                          const isActive = idx === activeIndex;
                          const stateLabel = q.isCompleted
                            ? "completed"
                            : hasDraft
                            ? "draft saved"
                            : "not started";

                          const classes = [
                            "studio-num-btn",
                            isActive ? "is-active" : "",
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
                              title={`${group.label}: ${q.question}`}
                              aria-label={`Question ${num}, ${group.label}, ${stateLabel}`}
                              aria-current={isActive ? "true" : undefined}
                            >
                              <span>{num}</span>
                              {!isActive && q.isCompleted && (
                                <span className="studio-num-mark" aria-hidden="true">
                                  ✓
                                </span>
                              )}
                              {!isActive && !q.isCompleted && hasDraft && (
                                <span className="studio-num-mark" aria-hidden="true">
                                  •
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="studio-nav-legend" aria-hidden="true">
                <span className="studio-legend-item">
                  <span className="studio-swatch is-current" />
                  Current
                </span>
                <span className="studio-legend-item">
                  <span className="studio-swatch is-saved" />
                  Completed
                </span>
                <span className="studio-legend-item">
                  <span className="studio-swatch is-draft" />
                  Draft
                </span>
              </div>
            </aside>
          </div>

          <main className="studio-main">
            <QuestionWorkspace
              key={activeQuestion.questionId}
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
                key={`model-${activeQuestion.questionId}`}
                question={activeQuestion}
                onCollapse={() => setShowModelAnswer(false)}
              />
            )}

            <CandidateAnswerEditor
              key={`editor-${activeQuestion.questionId}`}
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
          <div
            className="studio-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="regen-modal-title"
          >
            <div className="studio-modal">
              <h3 id="regen-modal-title">Regenerate 20 questions?</h3>
              <p>
                A fresh set of 20 questions will be created from your latest
                PIQ. Your current preparation (v{preparation.version || 1}) and
                all saved drafts and final answers stay archived under the
                version switcher.
              </p>
              {regenError && (
                <div
                  className="studio-inline-notice is-danger"
                  role="alert"
                  style={{ marginTop: 0, marginBottom: "16px" }}
                >
                  <span>{regenError}</span>
                </div>
              )}
              <div className="studio-modal-actions">
                <button
                  type="button"
                  className="st-btn st-btn-secondary st-btn-sm"
                  onClick={() => setShowRegenModal(false)}
                  disabled={regenerating}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="st-btn st-btn-primary st-btn-sm"
                  onClick={handleConfirmRegenerate}
                  disabled={regenerating}
                >
                  {regenerating
                    ? `Generating v${(preparation.version || 1) + 1}…`
                    : "Regenerate"}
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
