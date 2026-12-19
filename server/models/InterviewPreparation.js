const mongoose = require("mongoose");

const reviewResultSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["correct", "improve", "strengthen", "evaluate"],
      required: true,
    },
    answerHash: { type: String, required: true },
    originalAnswer: { type: String, default: "" },
    suggestedAnswer: { type: String, default: "" },
    explanationOfChanges: { type: String, default: "" },
    changesSummary: { type: [String], default: [] },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    missingInformation: { type: [String], default: [] },
    consistencyNotes: { type: String, default: "" },
    criteria: {
      relevance: { type: String, default: "" },
      clarity: { type: String, default: "" },
      authenticity: { type: String, default: "" },
      completeness: { type: String, default: "" },
      specificity: { type: String, default: "" },
      communication: { type: String, default: "" },
      followUpRisk: { type: String, default: "" },
    },
    followUpQuestions: { type: [String], default: [] },
    assessmentNote: {
      type: String,
      default:
        "AI feedback is preparation guidance only and not an official or scientifically validated SSB assessment.",
    },
    provider: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const preparationQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    number: { type: Number, required: true, min: 1, max: 20 },
    category: {
      type: String,
      enum: [
        "personal_awareness",
        "family_relationships",
        "education_academics",
        "hobbies_interests",
        "achievements_responsibilities",
        "friends_social",
        "defence_motivation",
      ],
      required: true,
    },
    categoryLabel: { type: String, required: true },
    question: { type: String, required: true, trim: true },
    whyGenerated: { type: String, default: "" },
    answerSource: {
      type: String,
      enum: ["piq_based", "partially_personalized", "illustrative"],
      required: true,
    },
    modelAnswer: { type: String, required: true },
    modelAnswerRationale: { type: String, default: "" },
    piqDetailsUsed: { type: [String], default: [] },
    missingDetails: { type: [String], default: [] },
    personalizationTips: { type: [String], default: [] },
    reflectionQuestions: { type: [String], default: [] },
    suggestedFollowUps: { type: [String], default: [] },
    candidateAnswer: {
      draftText: { type: String, default: "" },
      draftUpdatedAt: { type: Date, default: null },
      finalText: { type: String, default: "" },
      finalSavedAt: { type: Date, default: null },
      updatedAt: { type: Date, default: null },
    },
    latestReview: {
      type: reviewResultSchema,
      default: null,
    },
    reviewCache: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    answerSpecificFollowUps: { type: [String], default: [] },
    isCompleted: { type: Boolean, default: false },
  },
  { _id: false }
);

const interviewPreparationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    piq: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PIQ",
      required: true,
    },
    piqSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    piqHash: {
      type: String,
      required: true,
      index: true,
    },
    candidateName: {
      type: String,
      required: true,
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    isLatest: {
      type: Boolean,
      default: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
    },
    generationKey: {
      type: String,
      default: undefined,
    },
    totalQuestions: {
      type: Number,
      default: 20,
    },
    completedCount: {
      type: Number,
      default: 0,
    },
    progressPercent: {
      type: Number,
      default: 0,
    },
    generationProvider: {
      type: String,
      default: null,
    },
    questions: {
      type: [preparationQuestionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

interviewPreparationSchema.index({ user: 1, isLatest: 1, updatedAt: -1 });
interviewPreparationSchema.index({ user: 1, piqHash: 1, isLatest: 1 });
interviewPreparationSchema.index(
  { user: 1, generationKey: 1 },
  { unique: true, sparse: true }
);

module.exports =
  mongoose.models.InterviewPreparation ||
  mongoose.model("InterviewPreparation", interviewPreparationSchema);
