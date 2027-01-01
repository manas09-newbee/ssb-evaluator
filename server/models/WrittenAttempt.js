const mongoose = require("mongoose");

const writtenAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    academy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Academy",
      default: null,
      index: true,
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      default: null,
      index: true,
    },
    mockKey: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    mockSource: {
      type: String,
      enum: ["curated", "custom"],
      default: "curated",
    },
    examType: {
      type: String,
      enum: ["CDS", "AFCAT", "ICG", "CUSTOM"],
      required: true,
      index: true,
    },
    mockTitle: {
      type: String,
      required: true,
      trim: true,
    },
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    positiveMarks: { type: Number, default: 1 },
    negativeMarks: { type: Number, default: 0 },
    correctCount: { type: Number, required: true },
    incorrectCount: { type: Number, required: true },
    skippedCount: { type: Number, required: true },
    totalQuestions: { type: Number, required: true },
    accuracy: { type: Number, required: true },
    timeTaken: { type: Number, default: 0 },
    sectionBreakdown: [
      {
        section: String,
        correct: Number,
        incorrect: Number,
        skipped: Number,
        total: Number,
        accuracy: Number,
      },
    ],
    responses: [
      {
        questionId: String,
        section: String,
        selectedAnswer: String,
        correctAnswer: String,
        isCorrect: Boolean,
        isSkipped: Boolean,
      },
    ],
    submissionId: {
      type: String,
      trim: true,
      default: undefined,
    },
  },
  { timestamps: true }
);

writtenAttemptSchema.index(
  { user: 1, submissionId: 1 },
  { unique: true, sparse: true }
);

module.exports = mongoose.model("WrittenAttempt", writtenAttemptSchema);
