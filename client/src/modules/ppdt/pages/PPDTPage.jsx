import { useState, useEffect, useRef, useCallback } from "react";
import Header from "../../../components/common/Header";
import { useToast } from "../../../context/useToast";
import {
  ErrorNotice,
  LoadingSkeleton,
  ConfirmDialog,
  InlineSpinner,
} from "../../../components/common/FeedbackUI";
import { getApiErrorMessage } from "../../../utils/apiError";
import { warmUpServer } from "../../../utils/apiClient";
import {
  extractHandwritingOcr,
  evaluateTranscribedStory,
  getPpdtImages,
  getPpdtHistory,
} from "../services/ppdtservice";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression cap
const MAX_DIMENSION_PX = 1200; // Crisp for A4 handwriting while ~55% smaller upload

function compressHandwritingImage(file, rotationDeg = 0) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width <= 0 || height <= 0) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Image has invalid dimensions."));
          return;
        }

        if (width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
          const ratio = Math.min(MAX_DIMENSION_PX / width, MAX_DIMENSION_PX / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const normalizedRot = ((rotationDeg % 360) + 360) % 360;
        const swapAxes = normalizedRot === 90 || normalizedRot === 270;
        const canvas = document.createElement("canvas");
        canvas.width = swapAxes ? height : width;
        canvas.height = swapAxes ? width : height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Could not initialize image canvas."));
          return;
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((normalizedRot * Math.PI) / 180);
        ctx.drawImage(img, -width / 2, -height / 2, width, height);
        ctx.restore();

        // Convert to clean high-contrast grayscale so pen ink stands out for Vision OCR and JPEG shrinks ~55%
        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const pixels = imgData.data;
          const contrast = 1.18;
          const intercept = 128 * (1 - contrast);
          for (let i = 0; i < pixels.length; i += 4) {
            const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            const boosted = Math.max(0, Math.min(255, lum * contrast + intercept));
            pixels[i] = boosted;
            pixels[i + 1] = boosted;
            pixels[i + 2] = boosted;
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // Proceed with standard color render if getImageData is restricted
        }

        const dataUrl = canvas.toDataURL("image/jpeg", 0.76);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Selected image is unreadable or corrupted. Please choose another photo."));
    };

    img.src = objectUrl;
  });
}

function PPDTPage() {
  const { toast } = useToast();
  const [cards, setCards] = useState([]);
  const [cardsLoading, setCardsLoading] = useState(true);
  const [cardsError, setCardsError] = useState("");
  const [selectedCard, setSelectedCard] = useState(null);
  const [step, setStep] = useState("init"); // 'init' | 'viewing' | 'writing' | 'upload'
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(false);
  const [evalPhase, setEvalPhase] = useState("idle"); // 'idle' | 'ocr' | 'grading'
  const [liveOcrPreview, setLiveOcrPreview] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [evaluation, setEvaluation] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [history, setHistory] = useState([]);

  const timerRef = useRef(null);
  const audioContextRef = useRef(null);
  const submittingRef = useRef(false);

  const [reloadKey, setReloadKey] = useState(0);

  const fetchCards = useCallback(() => {
    setCardsLoading(true);
    setCardsError("");
    setReloadKey((k) => k + 1);
  }, []);

  const loadHistory = useCallback(() => {
    getPpdtHistory()
      .then((res) => {
        if (Array.isArray(res?.reports)) {
          setHistory(res.reports.slice(0, 6));
        }
      })
      .catch(() => {
        // Non-blocking background history fetch
      });
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    let cancelled = false;
    getPpdtImages()
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setCards(list);
        if (list.length > 0) {
          setSelectedCard((prev) => prev || list[0]);
          setCardsError("");
        } else {
          setCardsError("No PPDT scenario cards are currently available.");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCardsError(
            getApiErrorMessage(error, "Failed to load PPDT scenario cards from server.")
          );
        }
      })
      .finally(() => {
        if (!cancelled) setCardsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const playTimerBuzzer = useCallback(() => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;

      const audioContext = audioContextRef.current || new AudioContext();
      audioContextRef.current = audioContext;

      if (audioContext.state === "suspended") {
        audioContext.resume();
      }

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(440, audioContext.currentTime + 0.45);

      gainNode.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.25, audioContext.currentTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.5);

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.5);
    } catch (error) {
      console.warn("Timer buzzer could not be played:", error);
    }
  }, []);

  useEffect(() => {
    if (step !== "viewing" && step !== "writing") {
      return undefined;
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          if (step === "viewing") {
            setStep("writing");
            return 240;
          }
          playTimerBuzzer();
          setStep("upload");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [step, playTimerBuzzer]);

  const startViewingPhase = () => {
    setErrorMessage("");
    // Wake Render early during the 30s viewing + 4m writing window
    warmUpServer(true);
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext && !audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }
    } catch {
      // Optional audio context
    }

    setEvaluation(null);
    setLiveOcrPreview(null);
    setSelectedFile(null);
    setRotationDeg(0);
    setSelectedImage(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setTimeLeft(30);
    setStep("viewing");
  };

  const resetImageSelection = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setSelectedFile(null);
    setRotationDeg(0);
    setSelectedImage(null);
    setLiveOcrPreview(null);
    setUploadProgress(0);
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage("");
    warmUpServer();

    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setErrorMessage("Unsupported image format. Please select a JPEG, PNG, or WEBP photo.");
      return;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      setErrorMessage("Image file exceeds 15 MB. Please pick a smaller photograph.");
      return;
    }

    try {
      const compressedDataUrl = await compressHandwritingImage(file, 0);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setSelectedFile(file);
      setRotationDeg(0);
      setPreviewUrl(compressedDataUrl);
      setSelectedImage(compressedDataUrl);
    } catch (err) {
      resetImageSelection();
      setErrorMessage(err.message || "Failed to process selected image file.");
    }
  };

  const handleRotateImage = async () => {
    if (!selectedFile || loading) return;
    const nextRot = (rotationDeg + 90) % 360;
    try {
      const rotatedDataUrl = await compressHandwritingImage(selectedFile, nextRot);
      setRotationDeg(nextRot);
      setPreviewUrl(rotatedDataUrl);
      setSelectedImage(rotatedDataUrl);
    } catch (err) {
      setErrorMessage(err.message || "Could not rotate image.");
    }
  };

  const handleOpenPastReport = (reportDoc) => {
    if (!reportDoc) return;
    setErrorMessage("");
    setEvaluation({
      reportId: reportDoc._id,
      attemptNumber: reportDoc.attemptNumber,
      pictureId: reportDoc.pictureId,
      provider: reportDoc.provider || null,
      transcription: reportDoc.extractedText || reportDoc.handwrittenStory || "",
      handwritingScore: reportDoc.handwritingScore ?? 0,
      grammarScore: reportDoc.grammarScore ?? 0,
      storyScore: reportDoc.storyScore ?? 0,
      narration: reportDoc.evaluation?.narration || "",
      imagination: reportDoc.evaluation?.imagination || "",
      positivity: reportDoc.evaluation?.positivity || "",
      officerLikeQualities: reportDoc.evaluation?.officerLikeQualities || "",
      positiveIndicators: reportDoc.positiveIndicators || [],
      negativeIndicators: reportDoc.negativeIndicators || [],
      strengths: reportDoc.strengths || [],
      weaknesses: reportDoc.weaknesses || [],
      recommendations: reportDoc.recommendations || [],
      olqScores: reportDoc.olqScores || {},
    });
    setStep("upload");
  };

  const triggerEvaluation = async () => {
    if (submittingRef.current || loading) return;
    setErrorMessage("");

    if (!selectedImage) {
      setErrorMessage("Please capture or select an answer sheet image first.");
      return;
    }

    const pictureId = selectedCard?.id || "unknown_picture";

    try {
      submittingRef.current = true;
      setLoading(true);
      setEvalPhase("ocr");
      setLiveOcrPreview(null);
      setUploadProgress(0);

      // Stage 1: Fast Vision OCR (~2-4s) so the student sees their transcribed handwriting immediately
      const ocrData = await extractHandwritingOcr(
        selectedImage,
        pictureId,
        (pct) => setUploadProgress(pct)
      );

      setLiveOcrPreview(ocrData);
      setEvalPhase("grading");

      // Stage 2: Fast text-only OLQ grading (~1.5-2.5s via Groq primary)
      const data = await evaluateTranscribedStory({
        transcription: ocrData.transcription,
        handwritingScore: ocrData.handwritingScore,
        pictureId,
      });

      setEvaluation(data);
      loadHistory();
      toast.success("PPDT story evaluated.");
    } catch (error) {
      const msg = getApiErrorMessage(
        error,
        "Failed to evaluate handwritten story. Please check the photo clarity and try again."
      );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setEvalPhase("idle");
      submittingRef.current = false;
    }
  };

  const olqItems = evaluation?.olqScores
    ? [
        ["Effective Intelligence", evaluation.olqScores.effectiveIntelligence],
        ["Reasoning Ability", evaluation.olqScores.reasoning],
        ["Initiative", evaluation.olqScores.initiative],
        ["Leadership", evaluation.olqScores.leadership],
        ["Cooperation", evaluation.olqScores.cooperation],
        ["Communication", evaluation.olqScores.communication],
        ["Responsibility", evaluation.olqScores.responsibility],
        ["Courage", evaluation.olqScores.courage],
        ["Self Confidence", evaluation.olqScores.selfConfidence],
      ]
    : [];

  return (
    <div className="layout-container">
      <Header />
      <div className="card card-dossier" style={{ marginBottom: "var(--space-xl)" }}>
        <div className="card-dossier-inner">
          <div className="card-header">
            <h1 className="card-title">PPDT Screening Evaluator</h1>
            <span className="badge badge-info">Stage 1 Testing</span>
          </div>

          <div className="card-body">
            {errorMessage && (
              <div style={{ marginBottom: "var(--space-lg)" }}>
                <ErrorNotice message={errorMessage} />
              </div>
            )}

            {/* STEP 1: INITIAL STATE & CARD SELECTOR */}
            {step === "init" && (
              <div>
                <p
                  className="form-feedback"
                  style={{ fontSize: "var(--font-size-md)", marginBottom: "var(--space-lg)" }}
                >
                  This module simulates the physical screening environment of the Picture Perception
                  &amp; Description Test (PPDT).
                </p>

                <div
                  className="card card-interactive"
                  style={{
                    backgroundColor: "var(--color-bg-base)",
                    marginBottom: "var(--space-lg)",
                  }}
                >
                  <div className="card-body">
                    <div className="form-group">
                      <label className="form-label" htmlFor="ppdt-card-select">
                        1. Select Dynamic Scenario Card
                      </label>

                      {cardsLoading ? (
                        <LoadingSkeleton variant="rows" label="Loading PPDT scenario cards..." />
                      ) : cardsError ? (
                        <ErrorNotice
                          message={cardsError}
                          onRetry={fetchCards}
                          retryLabel="Retry Loading Cards"
                        />
                      ) : cards.length > 0 && selectedCard ? (
                        <div>
                          <select
                            id="ppdt-card-select"
                            className="form-control"
                            value={selectedCard.id}
                            onChange={(e) => {
                              const found = cards.find((c) => c.id === e.target.value);
                              if (found) setSelectedCard(found);
                            }}
                          >
                            {cards.map((card) => (
                              <option key={card.id} value={card.id}>
                                {card.title}
                              </option>
                            ))}
                          </select>

                          <div
                            className="tech-text"
                            style={{
                              color: "var(--color-text-secondary)",
                              marginTop: "var(--space-xs)",
                            }}
                          >
                            Active Scenario: {selectedCard.description}
                          </div>
                        </div>
                      ) : (
                        <div className="tech-text">No PPDT scenario cards available.</div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="card" style={{ marginBottom: "var(--space-lg)" }}>
                  <div className="card-header card-header-accent">
                    <h3 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
                      2. Standard Operating Procedures
                    </h3>
                  </div>

                  <div className="card-body">
                    <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "decimal" }}>
                      <li style={{ marginBottom: "var(--space-xs)" }}>
                        Prepare a physical sheet of paper and pen.
                      </li>
                      <li style={{ marginBottom: "var(--space-xs)" }}>
                        The designated hazy scenario picture will display on-screen for exactly 30
                        seconds.
                      </li>
                      <li style={{ marginBottom: "var(--space-xs)" }}>
                        Following observation, write your story on paper within a strict 4-minute
                        timeline.
                      </li>
                      <li style={{ marginBottom: "var(--space-xs)" }}>
                        Upload a clean photograph of the handwritten sheet to execute OCR and OLQ
                        evaluation.
                      </li>
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={startViewingPhase}
                  disabled={!selectedCard}
                  style={{ width: "100%" }}
                >
                  Start PPDT Assessment Run
                </button>

                {history.length > 0 && (
                  <div className="card" style={{ marginTop: "var(--space-xl)" }}>
                    <div className="card-header card-header-accent">
                      <h3 className="card-title" style={{ fontSize: "var(--font-size-md)" }}>
                        Recent PPDT Attempts
                      </h3>
                      <span className="badge badge-info">{history.length} saved</span>
                    </div>
                    <div className="card-body">
                      <ul style={{ padding: 0, margin: 0, listStyle: "none" }}>
                        {history.map((item) => (
                          <li
                            key={item._id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "var(--space-sm)",
                              padding: "var(--space-xs) 0",
                              borderBottom: "1px solid var(--color-border)",
                            }}
                          >
                            <div>
                              <strong style={{ fontSize: "var(--font-size-sm)" }}>
                                Attempt #{item.attemptNumber || 1}
                              </strong>
                              <span
                                className="tech-text"
                                style={{
                                  marginLeft: "var(--space-xs)",
                                  fontSize: "var(--font-size-xs)",
                                  color: "var(--color-text-muted)",
                                }}
                              >
                                {item.createdAt
                                  ? new Date(item.createdAt).toLocaleDateString("en-GB", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                    })
                                  : ""}
                              </span>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                              <span className="badge badge-outline badge-info">
                                Story {item.storyScore ?? 0}/10
                              </span>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => handleOpenPastReport(item)}
                              >
                                View Report
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2: OBSERVING DYNAMIC HAZY PICTURE */}
            {step === "viewing" && selectedCard && (
              <div style={{ textAlign: "center" }}>
                <h2>Observe the Hazy Scenario Card</h2>

                <div style={{ margin: "var(--space-md) 0" }}>
                  <span
                    className="badge badge-danger"
                    role="status"
                    aria-live="polite"
                    style={{
                      fontSize: "var(--font-size-md)",
                      padding: "var(--space-xs) var(--space-md)",
                    }}
                  >
                    Time Remaining: {timeLeft} seconds
                  </span>
                </div>

                <img
                  src={selectedCard.url}
                  alt="Trigger Scenario"
                  style={{
                    width: "100%",
                    maxWidth: "500px",
                    height: "auto",
                    filter: "grayscale(100%) contrast(70%) brightness(85%) blur(2.5px)",
                    border: "3px double var(--color-border-dark)",
                    borderRadius: "var(--radius-sm)",
                    display: "inline-block",
                    marginTop: "var(--space-md)",
                  }}
                />
              </div>
            )}

            {/* STEP 3: PHYSICAL WRITING TIMER */}
            {step === "writing" && (
              <div style={{ textAlign: "center" }}>
                <h2>Record Your Narrative on Paper</h2>

                <div style={{ margin: "var(--space-md) 0" }}>
                  <span
                    className="badge badge-danger"
                    role="status"
                    aria-live="polite"
                    style={{
                      fontSize: "var(--font-size-md)",
                      padding: "var(--space-xs) var(--space-md)",
                    }}
                  >
                    Time Remaining: {Math.floor(timeLeft / 60)}m {timeLeft % 60}s
                  </span>
                </div>

                <p className="form-feedback" style={{ fontSize: "var(--font-size-md)" }}>
                  Draw characters, mood, and age within the designated square first, then write
                  your structured narrative on paper.
                </p>

                <div
                  className="card"
                  style={{
                    maxWidth: "500px",
                    margin: "var(--space-lg) auto",
                    textAlign: "left",
                  }}
                >
                  <div className="card-header card-header-accent">
                    <h4 className="card-title" style={{ fontSize: "var(--font-size-sm)" }}>
                      Story Framework Rules
                    </h4>
                  </div>

                  <div className="card-body">
                    <p style={{ marginBottom: "var(--space-xs)" }}>
                      <strong>1. Past:</strong> What actions led to the scene?
                    </p>
                    <p style={{ marginBottom: "var(--space-xs)" }}>
                      <strong>2. Present:</strong> What is currently taking place?
                    </p>
                    <p style={{ marginBottom: "var(--space-xs)" }}>
                      <strong>3. Future:</strong> What is the logical resolution of the plot?
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setStep("upload")}
                >
                  Conclude Writing (Proceed to Submission)
                </button>
              </div>
            )}

            {/* STEP 4: UPLOADING HANDWRITING */}
            {step === "upload" && (
              <div>
                <h2>Submit Your Handwritten Sheet</h2>

                {loading ? (
                  <div
                    role="status"
                    aria-live="polite"
                    style={{ textAlign: "center", padding: "var(--space-xl) 0" }}
                  >
                    <div style={{ marginBottom: "var(--space-sm)", color: "var(--color-primary)" }}>
                      <InlineSpinner size={24} />
                    </div>
                    <h3>
                      {evalPhase === "grading"
                        ? "Step 2/2: Scoring Story & 9 OLQs…"
                        : "Step 1/2: Reading Handwriting (Fast OCR)…"}
                    </h3>

                    <p
                      className="form-feedback"
                      style={{ maxWidth: "600px", margin: "var(--space-sm) auto" }}
                    >
                      {evalPhase === "grading"
                        ? "Handwriting captured cleanly. Evaluating grammar, thematic flow, and Officer Like Qualities now."
                        : "Uploading high-contrast sheet and transcribing your handwritten narrative."}
                    </p>

                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={evalPhase === "grading" ? 75 : Math.min(60, Math.round(uploadProgress * 0.6))}
                      aria-label="Evaluation progress"
                      style={{
                        maxWidth: "360px",
                        margin: "var(--space-md) auto",
                        backgroundColor: "var(--color-bg-base)",
                        border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-sm)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${
                            evalPhase === "grading"
                              ? 78
                              : Math.max(12, Math.round(uploadProgress * 0.55))
                          }%`,
                          height: "10px",
                          backgroundColor: "var(--color-primary)",
                          transition: "width 0.3s ease",
                        }}
                      />
                    </div>
                    <div className="tech-text" style={{ color: "var(--color-text-muted)" }}>
                      {evalPhase === "grading"
                        ? "OCR complete — finalizing OLQ scorecard…"
                        : uploadProgress < 100
                        ? `Uploading sheet: ${uploadProgress}%`
                        : "Upload complete — transcribing handwriting…"}
                    </div>

                    {liveOcrPreview?.transcription && (
                      <div
                        className="card"
                        style={{
                          maxWidth: "620px",
                          margin: "var(--space-lg) auto 0",
                          textAlign: "left",
                          backgroundColor: "var(--color-bg-base)",
                        }}
                      >
                        <div className="card-header">
                          <span className="tech-text" style={{ fontWeight: 700 }}>
                            TRANSCRIBED STORY (LIVE PREVIEW)
                          </span>
                          <span className="badge badge-success">
                            Handwriting {liveOcrPreview.handwritingScore}/10
                          </span>
                        </div>
                        <div className="card-body">
                          <p style={{ margin: 0, fontStyle: "italic", lineHeight: 1.6 }}>
                            &ldquo;{liveOcrPreview.transcription}&rdquo;
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {!evaluation ? (
                      <div>
                        {!previewUrl ? (
                          <div className="card" style={{ backgroundColor: "var(--color-bg-base)" }}>
                            <div className="card-body" style={{ textAlign: "center" }}>
                              <p
                                style={{
                                  marginBottom: "var(--space-md)",
                                  fontSize: "var(--font-size-md)",
                                }}
                              >
                                Upload a clear photograph of your handwritten story sheet (JPEG,
                                PNG, or WEBP):
                              </p>

                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "var(--space-md)",
                                  alignItems: "center",
                                  maxWidth: "400px",
                                  margin: "0 auto",
                                  width: "100%",
                                }}
                              >
                                <div style={{ width: "100%" }}>
                                  <label
                                    className="btn btn-outline"
                                    style={{
                                      display: "block",
                                      width: "100%",
                                      padding: "var(--space-sm) var(--space-md)",
                                      cursor: "pointer",
                                      textAlign: "center",
                                    }}
                                  >
                                    Upload from Gallery
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      onChange={handleFileSelect}
                                      style={{ display: "none" }}
                                    />
                                  </label>
                                </div>

                                <div style={{ width: "100%" }}>
                                  <label
                                    className="btn btn-primary"
                                    style={{
                                      display: "block",
                                      width: "100%",
                                      padding: "var(--space-sm) var(--space-md)",
                                      cursor: "pointer",
                                      textAlign: "center",
                                    }}
                                  >
                                    Take Photo (Camera)
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      capture="environment"
                                      onChange={handleFileSelect}
                                      style={{ display: "none" }}
                                    />
                                  </label>
                                </div>
                              </div>

                              <div style={{ marginTop: "var(--space-lg)" }}>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => setStep("init")}
                                >
                                  Reset Test
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div
                            className="card"
                            style={{
                              backgroundColor: "var(--color-bg-base)",
                              maxWidth: "500px",
                              margin: "0 auto",
                            }}
                          >
                            <div className="card-body" style={{ textAlign: "center" }}>
                              <h3>Preview Answer Sheet</h3>

                              <p
                                className="form-feedback"
                                style={{ marginBottom: "var(--space-sm)" }}
                              >
                                Auto-enhanced in high-contrast grayscale for faster, sharper OCR.
                                Rotate if the sheet is sideways.
                              </p>

                              <img
                                src={previewUrl}
                                alt="Captured answer sheet preview"
                                style={{
                                  width: "100%",
                                  maxHeight: "350px",
                                  objectFit: "contain",
                                  border: "1px solid var(--color-border)",
                                  borderRadius: "var(--radius-sm)",
                                  marginBottom: "var(--space-md)",
                                  display: "inline-block",
                                }}
                              />

                              <div
                                style={{
                                  display: "flex",
                                  gap: "var(--space-sm)",
                                  justifyContent: "center",
                                  flexWrap: "wrap",
                                }}
                              >
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={triggerEvaluation}
                                  disabled={loading}
                                >
                                  Confirm &amp; Evaluate
                                </button>

                                {selectedFile && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleRotateImage}
                                    disabled={loading}
                                  >
                                    Rotate 90&deg;
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  onClick={() => setConfirmDiscardOpen(true)}
                                  disabled={loading}
                                >
                                  Retake / Cancel
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div style={{ marginBottom: "var(--space-md)" }}>
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => {
                              resetImageSelection();
                              setEvaluation(null);
                              setStep("init");
                            }}
                          >
                            Reset &amp; Select New Card
                          </button>
                        </div>

                        <div className="card" style={{ borderColor: "var(--color-primary)" }}>
                          <div className="card-header">
                            <div>
                              <h2 className="card-title" style={{ margin: 0 }}>
                                PPDT Evaluation Report
                              </h2>
                              {evaluation.provider && (
                                <span
                                  className="tech-text"
                                  style={{
                                    fontSize: "var(--font-size-xs)",
                                    color: "var(--color-text-muted)",
                                  }}
                                >
                                  Assessor Model: {evaluation.provider}
                                </span>
                              )}
                            </div>

                            <span className="badge badge-success">Analysis Finished</span>
                          </div>

                          <div className="card-body">
                            <h3
                              className="card-title"
                              style={{
                                fontSize: "var(--font-size-md)",
                                marginBottom: "var(--space-xs)",
                              }}
                            >
                              1. Handwritten Transcription (OCR)
                            </h3>

                            <p
                              className="form-control-tech"
                              style={{
                                backgroundColor: "var(--color-bg-base)",
                                padding: "var(--space-md)",
                                borderLeft: "4px solid var(--color-primary)",
                                borderRadius: "var(--radius-sm)",
                                fontStyle: "italic",
                                lineHeight: "1.6",
                              }}
                            >
                              &ldquo;{evaluation.transcription}&rdquo;
                            </p>

                            <h3
                              className="card-title"
                              style={{
                                fontSize: "var(--font-size-md)",
                                marginTop: "var(--space-lg)",
                                marginBottom: "var(--space-xs)",
                              }}
                            >
                              2. Narrative &amp; Penmanship Scoring
                            </h3>

                            <div
                              className="form-grid form-grid-3"
                              style={{ marginBottom: "var(--space-lg)" }}
                            >
                              <div
                                className="card"
                                style={{
                                  textAlign: "center",
                                  backgroundColor: "var(--color-bg-base)",
                                  margin: 0,
                                }}
                              >
                                <div className="card-body">
                                  <span
                                    className="tech-text"
                                    style={{ color: "var(--color-text-secondary)" }}
                                  >
                                    Penmanship Legibility
                                  </span>
                                  <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>
                                    {evaluation.handwritingScore}/10
                                  </h3>
                                </div>
                              </div>

                              <div
                                className="card"
                                style={{
                                  textAlign: "center",
                                  backgroundColor: "var(--color-bg-base)",
                                  margin: 0,
                                }}
                              >
                                <div className="card-body">
                                  <span
                                    className="tech-text"
                                    style={{ color: "var(--color-text-secondary)" }}
                                  >
                                    Grammar &amp; Syntax
                                  </span>
                                  <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>
                                    {evaluation.grammarScore}/10
                                  </h3>
                                </div>
                              </div>

                              <div
                                className="card"
                                style={{
                                  textAlign: "center",
                                  backgroundColor: "var(--color-bg-base)",
                                  margin: 0,
                                }}
                              >
                                <div className="card-body">
                                  <span
                                    className="tech-text"
                                    style={{ color: "var(--color-text-secondary)" }}
                                  >
                                    Thematic Structure
                                  </span>
                                  <h3 style={{ margin: "var(--space-xxs) 0 0 0" }}>
                                    {evaluation.storyScore}/10
                                  </h3>
                                </div>
                              </div>
                            </div>

                            {(evaluation.narration ||
                              evaluation.imagination ||
                              evaluation.positivity ||
                              evaluation.officerLikeQualities) && (
                              <div
                                className="card"
                                style={{
                                  marginBottom: "var(--space-lg)",
                                  backgroundColor: "var(--color-bg-base)",
                                }}
                              >
                                <div className="card-header card-header-accent">
                                  <h4
                                    className="card-title"
                                    style={{ fontSize: "var(--font-size-md)" }}
                                  >
                                    Qualitative Assessor Breakdown
                                  </h4>
                                </div>
                                <div
                                  className="card-body"
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "var(--space-xs)",
                                  }}
                                >
                                  {evaluation.narration && (
                                    <p>
                                      <strong>Narration:</strong> {evaluation.narration}
                                    </p>
                                  )}
                                  {evaluation.imagination && (
                                    <p>
                                      <strong>Imagination:</strong> {evaluation.imagination}
                                    </p>
                                  )}
                                  {evaluation.positivity && (
                                    <p>
                                      <strong>Positivity:</strong> {evaluation.positivity}
                                    </p>
                                  )}
                                  {evaluation.officerLikeQualities && (
                                    <p>
                                      <strong>Officer Like Qualities:</strong>{" "}
                                      {evaluation.officerLikeQualities}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            <h3
                              className="card-title"
                              style={{
                                fontSize: "var(--font-size-md)",
                                marginBottom: "var(--space-xs)",
                              }}
                            >
                              3. Officer Like Qualities (OLQ) Assessment
                            </h3>

                            <div className="card" style={{ marginBottom: "var(--space-lg)" }}>
                              <div className="card-body" style={{ padding: "var(--space-md)" }}>
                                <div className="form-grid form-grid-3">
                                  {olqItems.map(([label, score]) => (
                                    <div
                                      key={label}
                                      className="tech-text"
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "var(--space-xs)",
                                        borderBottom: "1px solid var(--color-border)",
                                      }}
                                    >
                                      <span>{label}:</span>
                                      <span className="badge badge-outline badge-info">
                                        {score ?? "—"}/10
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div
                              className="form-grid form-grid-2"
                              style={{ marginBottom: "var(--space-lg)" }}
                            >
                              <div className="card">
                                <div className="card-header card-header-accent">
                                  <h4
                                    className="card-title"
                                    style={{ fontSize: "var(--font-size-md)" }}
                                  >
                                    Narrative Strengths
                                  </h4>
                                </div>
                                <div className="card-body">
                                  <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "circle" }}>
                                    {(evaluation.strengths || []).map((str, idx) => (
                                      <li
                                        key={idx}
                                        style={{
                                          marginBottom: "var(--space-xxs)",
                                          fontSize: "var(--font-size-sm)",
                                        }}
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
                                    style={{
                                      fontSize: "var(--font-size-md)",
                                      color: "var(--color-danger)",
                                    }}
                                  >
                                    Narrative Weaknesses
                                  </h4>
                                </div>
                                <div className="card-body">
                                  <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "circle" }}>
                                    {(evaluation.weaknesses || []).map((wk, idx) => (
                                      <li
                                        key={idx}
                                        style={{
                                          marginBottom: "var(--space-xxs)",
                                          fontSize: "var(--font-size-sm)",
                                        }}
                                      >
                                        {wk}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            </div>

                            <div
                              className="form-grid form-grid-2"
                              style={{ marginBottom: "var(--space-md)" }}
                            >
                              <div
                                className="card"
                                style={{ borderColor: "var(--color-success-border)" }}
                              >
                                <div
                                  className="card-header"
                                  style={{ backgroundColor: "var(--color-success-bg)" }}
                                >
                                  <h4
                                    className="card-title"
                                    style={{
                                      fontSize: "var(--font-size-md)",
                                      color: "var(--color-success)",
                                    }}
                                  >
                                    Positive Narrative Indicators
                                  </h4>
                                </div>
                                <div
                                  className="card-body"
                                  style={{ backgroundColor: "var(--color-success-bg)" }}
                                >
                                  <ul style={{ paddingLeft: "var(--space-md)" }}>
                                    {(evaluation.positiveIndicators || []).map((pos, idx) => (
                                      <li
                                        className="tech-text"
                                        key={idx}
                                        style={{
                                          color: "var(--color-success)",
                                          marginBottom: "var(--space-xs)",
                                        }}
                                      >
                                        {pos}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>

                              <div
                                className="card"
                                style={{ borderColor: "var(--color-danger-border)" }}
                              >
                                <div
                                  className="card-header"
                                  style={{ backgroundColor: "var(--color-danger-bg)" }}
                                >
                                  <h4
                                    className="card-title"
                                    style={{
                                      fontSize: "var(--font-size-md)",
                                      color: "var(--color-danger)",
                                    }}
                                  >
                                    Negative Narrative Indicators
                                  </h4>
                                </div>
                                <div
                                  className="card-body"
                                  style={{ backgroundColor: "var(--color-danger-bg)" }}
                                >
                                  <ul style={{ paddingLeft: "var(--space-md)" }}>
                                    {(evaluation.negativeIndicators || []).map((neg, idx) => (
                                      <li
                                        className="tech-text"
                                        key={idx}
                                        style={{
                                          color: "var(--color-danger)",
                                          marginBottom: "var(--space-xs)",
                                        }}
                                      >
                                        {neg}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            </div>

                            {evaluation.recommendations && evaluation.recommendations.length > 0 && (
                              <div className="card" style={{ marginTop: "var(--space-md)" }}>
                                <div className="card-header card-header-accent">
                                  <h4
                                    className="card-title"
                                    style={{ fontSize: "var(--font-size-md)" }}
                                  >
                                    Actionable Recommendations
                                  </h4>
                                </div>
                                <div className="card-body">
                                  <ul style={{ paddingLeft: "var(--space-md)", listStyleType: "disc" }}>
                                    {evaluation.recommendations.map((rec, idx) => (
                                      <li key={idx} style={{ marginBottom: "var(--space-xs)" }}>
                                        {rec}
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
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard selected photo?"
        message="This will remove the previewed answer sheet so you can upload or capture a different photograph."
        confirmLabel="Discard Photo"
        cancelLabel="Keep Photo"
        danger
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          resetImageSelection();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </div>
  );
}

export default PPDTPage;