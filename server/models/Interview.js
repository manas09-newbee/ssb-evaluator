const mongoose = require("mongoose");

const transcriptItemSchema = new mongoose.Schema({
  question: { type: String, required: true },
  answer: { type: String, default: "" },
  followUpQuestion: { type: String, default: null },
  stage: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  answerLength: { type: Number, default: 0 },
  questionNumber: { type: Number, default: 1 },
  confidenceScore: { type: Number, default: 1.0 }
}, { _id: false });

const contradictionItemSchema = new mongoose.Schema({
  atQuestion: { type: Number, default: 0 },
  question: { type: String, default: "" },
  finding: { type: String, required: true },
  severity: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium"
  },
  timestamp: { type: Date, default: Date.now }
}, { _id: false });

const interviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    piq: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PIQ",
      required: true
    },
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    status: {
      type: String,
      enum: ["ongoing", "completed", "aborted"],
      default: "ongoing"
    },
    // Persistent resumable interview state
    piqSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    currentQuestion: {
      type: String,
      default: ""
    },
    questionBank: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    stage: {
      type: String,
      default: "introduction"
    },
    stageIndex: {
      type: Number,
      default: 0
    },
    questionIndex: {
      type: Number,
      default: 0
    },
    askedQuestions: {
      type: [String],
      default: []
    },
    followUpQuestions: {
      type: [String],
      default: []
    },
    responseMetrics: {
      averageAnswerLength: { type: Number, default: 0 },
      totalQuestionsAnswered: { type: Number, default: 0 },
      totalInterviewDuration: { type: Number, default: 0 }
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    lastActivityAt: {
      type: Date,
      default: Date.now
    },
    completedAt: {
      type: Date
    },
    durationSeconds: {
      type: Number,
      default: 0
    },
    transcript: [transcriptItemSchema],
    evaluation: {
      overallFeedback: { type: String, default: "" },
      overallScore: { type: Number, default: null },
      evaluationUnavailable: { type: Boolean, default: false },
      unavailableReason: { type: String, default: "" },
      provider: { type: String, default: null },
      strengths: { type: [String], default: [] },
      weaknesses: { type: [String], default: [] },
      contradictionsSummary: { type: [String], default: [] },
      olqScores: {
        communication: { type: Number, default: null },
        reasoning: { type: Number, default: null },
        leadership: { type: Number, default: null },
        socialAdaptability: { type: Number, default: null },
        effectiveIntelligence: { type: Number, default: null },
        initiative: { type: Number, default: null },
        responsibility: { type: Number, default: null },
        courage: { type: Number, default: null },
        selfConfidence: { type: Number, default: null }
      }
    },
    contradictions: [contradictionItemSchema],
    // Consistent TTL for incomplete/abandoned ongoing sessions (unset when completed)
    expiresAt: {
      type: Date,
      default: function () {
        return !this.status || this.status === "ongoing"
          ? new Date(Date.now() + 24 * 60 * 60 * 1000)
          : undefined;
      },
    }
  },
  {
    timestamps: true
  }
);

interviewSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
interviewSchema.index({ user: 1, status: 1, updatedAt: -1 });
interviewSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.models.Interview || mongoose.model("Interview", interviewSchema);