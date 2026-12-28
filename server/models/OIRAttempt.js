const mongoose = require("mongoose");

const oirAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    submissionId: {
      type: String,
      trim: true,
    },
    mockId: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    mockTitle: {
      type: String,
      trim: true,
      default: null,
    },
    oirRating: {
      type: String,
      trim: true,
      default: null,
    },
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    correct: { type: Number, required: true },
    incorrect: { type: Number, required: true },
    skipped: { type: Number, required: true },
    timeTaken: { type: Number, required: true }, // duration in seconds
    accuracy: { type: Number, required: true },
    difficulty: { type: String, required: true },
    totalQuestions: { type: Number, required: true },
    categoryPerformance: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    answers: [
      {
        question: String,
        options: [String],
        correctAnswer: String,
        selectedAnswer: String,
        isCorrect: Boolean,
        explanation: String,
        category: String,
        diagram: String,
        diagramAlt: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

oirAttemptSchema.index({ user: 1, submissionId: 1 }, { unique: true, sparse: true });
oirAttemptSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.models.OIRAttempt || mongoose.model("OIRAttempt", oirAttemptSchema);