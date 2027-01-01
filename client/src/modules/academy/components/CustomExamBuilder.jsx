import { useState } from "react";
import { InlineSpinner } from "../../../components/common/FeedbackUI";
import { useToast } from "../../../context/useToast";
import { getApiErrorMessage } from "../../../utils/apiError";
import { createCustomExam, deleteCustomExam } from "../services/academyService";

function makeBlankQuestion() {
  return {
    section: "General Knowledge",
    question: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
  };
}

function CustomExamBuilder({ batches, customExams, onExamCreated }) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [examType, setExamType] = useState("CDS");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [positiveMarks, setPositiveMarks] = useState(1);
  const [negativeMarks, setNegativeMarks] = useState(0.33);
  const [publishToBatchId, setPublishToBatchId] = useState(batches[0]?.id || "");
  const [dueDate, setDueDate] = useState("");
  const [instructions, setInstructions] = useState("");
  const [questions, setQuestions] = useState([makeBlankQuestion()]);
  const [saving, setSaving] = useState(false);

  const handleExamTypePreset = (nextType) => {
    setExamType(nextType);
    if (nextType === "CDS") {
      setPositiveMarks(1);
      setNegativeMarks(0.33);
    } else if (nextType === "AFCAT") {
      setPositiveMarks(3);
      setNegativeMarks(1);
    } else if (nextType === "ICG") {
      setPositiveMarks(1);
      setNegativeMarks(0);
    }
  };

  const updateQuestion = (idx, patch) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx, optIdx, val) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = q.options.slice();
        nextOpts[optIdx] = val;
        return { ...q, options: nextOpts };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (title.trim().length < 3) {
      toast.error("Exam title must be at least 3 characters.");
      return;
    }

    const formatted = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const cleanedOpts = q.options.map((o) => o.trim());
      if (q.question.trim().length < 5) {
        toast.error(`Question ${i + 1}: enter at least 5 characters.`);
        return;
      }
      if (cleanedOpts.some((o) => !o)) {
        toast.error(`Question ${i + 1}: fill in all 4 answer options.`);
        return;
      }
      formatted.push({
        section: q.section.trim() || "General",
        question: q.question.trim(),
        options: cleanedOpts,
        correctAnswer: cleanedOpts[q.correctIndex] || cleanedOpts[0],
        explanation: q.explanation.trim(),
      });
    }

    setSaving(true);
    try {
      const res = await createCustomExam({
        title: title.trim(),
        examType,
        description: description.trim(),
        durationMinutes: Number(durationMinutes) || 30,
        positiveMarks: Number(positiveMarks) || 1,
        negativeMarks: Number(negativeMarks) || 0,
        questions: formatted,
        publishToBatchId: publishToBatchId || undefined,
        dueDate: dueDate || null,
        instructions: instructions.trim(),
      });
      toast.success(res.message || "Custom exam published!");
      setTitle("");
      setDescription("");
      setDueDate("");
      setInstructions("");
      setQuestions([makeBlankQuestion()]);
      onExamCreated();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create custom exam."));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (examId, examTitle) => {
    if (!window.confirm(`Archive "${examTitle}" and close it for batches?`)) return;
    try {
      await deleteCustomExam(examId);
      toast.success("Custom exam archived.");
      onExamCreated();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not archive exam."));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <form className="card" onSubmit={handleSubmit}>
        <div className="card-header">
          <h2 className="card-title" style={{ margin: 0, fontSize: "var(--font-size-lg)" }}>
            Create Custom MCQ Exam
          </h2>
        </div>
        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
          <div className="form-grid form-grid-2">
            <div className="form-group">
              <label className="form-label form-label-required" htmlFor="ce-title">
                Exam Title
              </label>
              <input
                id="ce-title"
                className="form-control"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Weekly CDS Current Affairs & Maths Drill"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="ce-type">
                Exam Pattern Preset
              </label>
              <select
                id="ce-type"
                className="form-control"
                value={examType}
                onChange={(e) => handleExamTypePreset(e.target.value)}
              >
                <option value="CDS">CDS (+1 / -0.33)</option>
                <option value="AFCAT">AFCAT (+3 / -1)</option>
                <option value="ICG">Coast Guard ICG (+1 / 0)</option>
                <option value="CUSTOM">Custom Pattern</option>
              </select>
            </div>
          </div>

          <div className="form-grid form-grid-3">
            <div className="form-group">
              <label className="form-label" htmlFor="ce-dur">
                Duration (Minutes)
              </label>
              <input
                id="ce-dur"
                type="number"
                min={5}
                max={180}
                className="form-control"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ce-pos">
                Marks per Correct
              </label>
              <input
                id="ce-pos"
                type="number"
                step="0.5"
                min={0.5}
                max={10}
                className="form-control"
                value={positiveMarks}
                onChange={(e) => setPositiveMarks(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ce-neg">
                Negative Marks per Wrong
              </label>
              <input
                id="ce-neg"
                type="number"
                step="0.01"
                min={0}
                max={5}
                className="form-control"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="ce-desc">
              Description (Optional)
            </label>
            <input
              id="ce-desc"
              className="form-control"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Topics covered or instructions for students"
            />
          </div>

          <div className="form-grid form-grid-3">
            <div className="form-group">
              <label className="form-label" htmlFor="ce-batch">
                Push LIVE to Batch Immediately
              </label>
              <select
                id="ce-batch"
                className="form-control"
                value={publishToBatchId}
                onChange={(e) => setPublishToBatchId(e.target.value)}
              >
                <option value="">Save to library only (push live later)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.joinCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ce-due">
                Due Date (Optional)
              </label>
              <input
                id="ce-due"
                type="date"
                className="form-control"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ce-inst">
                Mentor Instructions (Optional)
              </label>
              <input
                id="ce-inst"
                className="form-control"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g., Complete before Saturday briefing"
              />
            </div>
          </div>

          {/* Questions List */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>
            <h3 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
              Questions ({questions.length})
            </h3>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setQuestions((prev) => [...prev, makeBlankQuestion()])}
            >
              + Add Question
            </button>
          </div>

          {questions.map((q, qIdx) => (
            <div key={qIdx} className="ac-builder-q">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <strong style={{ fontSize: "var(--font-size-sm)", color: "var(--color-primary)" }}>
                  Question {qIdx + 1}
                </strong>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    className="form-control"
                    style={{ width: "180px", padding: "6px 10px", fontSize: "var(--font-size-xs)" }}
                    value={q.section}
                    onChange={(e) => updateQuestion(qIdx, { section: e.target.value })}
                    placeholder="Section name"
                  />
                  {questions.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <textarea
                className="form-control"
                rows={2}
                value={q.question}
                onChange={(e) => updateQuestion(qIdx, { question: e.target.value })}
                placeholder="Type the question text here..."
              />

              <div className="ac-builder-opts">
                {q.options.map((opt, optIdx) => (
                  <div key={optIdx} className="ac-builder-opt-row">
                    <input
                      type="radio"
                      name={`correct-${qIdx}`}
                      checked={q.correctIndex === optIdx}
                      onChange={() => updateQuestion(qIdx, { correctIndex: optIdx })}
                      title="Mark as correct answer"
                    />
                    <input
                      className="form-control"
                      value={opt}
                      onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                      placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                    />
                  </div>
                ))}
              </div>

              <input
                className="form-control"
                value={q.explanation}
                onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                placeholder="Explanation shown after test submission (optional)"
              />
            </div>
          ))}

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setQuestions((prev) => [...prev, makeBlankQuestion()])}
            >
              + Add Another Question
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <InlineSpinner size={14} /> Publishing Exam…
                </>
              ) : publishToBatchId ? (
                "Create & Push LIVE to Batch"
              ) : (
                "Save Custom Exam"
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Existing Custom Exams Library */}
      {customExams.length > 0 && (
        <section className="ac-table-card">
          <div className="ac-table-head">
            <h3 style={{ margin: 0, fontSize: "var(--font-size-md)" }}>
              Your Academy&apos;s Custom Exam Library ({customExams.length})
            </h3>
          </div>
          <div className="ac-table-scroll">
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Pattern</th>
                  <th className="num">Questions</th>
                  <th className="num">Duration</th>
                  <th className="num">Marking</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {customExams.map((ex) => (
                  <tr key={ex.id}>
                    <td>
                      <strong style={{ color: "var(--color-text-primary)" }}>{ex.title}</strong>
                    </td>
                    <td>
                      <span className="badge badge-outline badge-info">{ex.examType}</span>
                    </td>
                    <td className="num">{ex.totalQuestions}</td>
                    <td className="num">{ex.durationMinutes} min</td>
                    <td className="num">
                      +{ex.positiveMarks} / {ex.negativeMarks > 0 ? `-${ex.negativeMarks}` : "0"}
                    </td>
                    <td className="num">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleArchive(ex.id, ex.title)}
                      >
                        Archive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default CustomExamBuilder;
