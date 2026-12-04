const mongoose = require("mongoose");

const ppdtReportSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    piq: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PIQ",
      required: false,
      default: null
    },
    extractedText: {
      type: String,
      default: ""
    },
    handwrittenStory: {
      type: String,
      default: ""
    },
    handwritingScore: {
      type: Number,
      default: 0
    },
    grammarScore: {
      type: Number,
      default: 0
    },
    storyScore: {
      type: Number,
      default: 0
    },
    positiveIndicators: {
      type: [String],
      default: []
    },
    negativeIndicators: {
      type: [String],
      default: []
    },
    strengths: {
      type: [String],
      default: []
    },
    weaknesses: {
      type: [String],
      default: []
    },
    recommendations: {
      type: [String],
      default: []
    },
    evaluation: {
      aiEvaluation: { type: String, default: "" },
      narration: { type: String, default: "" },
      imagination: { type: String, default: "" },
      positivity: { type: String, default: "" },
      officerLikeQualities: { type: String, default: "" },
      recommendations: { type: String, default: "" }
    },
    olqScores: {
      effectiveIntelligence: { type: Number, default: 0 },
      reasoning: { type: Number, default: 0 },
      initiative: { type: Number, default: 0 },
      leadership: { type: Number, default: 0 },
      cooperation: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      responsibility: { type: Number, default: 0 },
      courage: { type: Number, default: 0 },
      selfConfidence: { type: Number, default: 0 }
    },
    provider: {
      type: String,
      default: null
    },
    pictureId: {
      type: String,
      required: true
    },
    attemptNumber: {
      type: Number,
      default: 1
    }
  },
  {
    timestamps: true
  }
);

ppdtReportSchema.index({ user: 1, createdAt: -1 });
ppdtReportSchema.index({ user: 1, attemptNumber: 1 }, { unique: true });

module.exports = mongoose.models.PPDTReport || mongoose.model("PPDTReport", ppdtReportSchema);