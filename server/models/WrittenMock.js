const mongoose = require("mongoose");

const writtenQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    section: { type: String, required: true, trim: true, default: "General" },
    question: { type: String, required: true, trim: true },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 4,
        message: "Each question must have exactly 4 options",
      },
    },
    correctAnswer: { type: String, required: true, trim: true },
    explanation: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const writtenMockSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Exam title is required"],
      trim: true,
      maxlength: [140, "Exam title cannot exceed 140 characters"],
    },
    examType: {
      type: String,
      enum: ["CDS", "AFCAT", "ICG", "CUSTOM"],
      default: "CUSTOM",
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [400, "Description cannot exceed 400 characters"],
      default: "",
    },
    academy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Academy",
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 180,
      default: 30,
    },
    positiveMarks: {
      type: Number,
      required: true,
      min: 0.5,
      max: 10,
      default: 1,
    },
    negativeMarks: {
      type: Number,
      required: true,
      min: 0,
      max: 5,
      default: 0,
    },
    questions: {
      type: [writtenQuestionSchema],
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("WrittenMock", writtenMockSchema);
