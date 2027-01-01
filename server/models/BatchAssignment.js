const mongoose = require("mongoose");

const batchAssignmentSchema = new mongoose.Schema(
  {
    academy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Academy",
      required: true,
      index: true,
    },
    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    mockKey: {
      type: String,
      required: true,
      trim: true,
    },
    mockSource: {
      type: String,
      enum: ["curated", "custom"],
      required: true,
    },
    examType: {
      type: String,
      enum: ["CDS", "AFCAT", "ICG", "CUSTOM"],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    isLive: {
      type: Boolean,
      default: true,
      index: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: [400, "Instructions cannot exceed 400 characters"],
      default: "",
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

batchAssignmentSchema.index({ batch: 1, mockKey: 1 }, { unique: true });

module.exports = mongoose.model("BatchAssignment", batchAssignmentSchema);
