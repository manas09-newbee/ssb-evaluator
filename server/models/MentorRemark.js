const mongoose = require("mongoose");

const mentorRemarkSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    mentor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    mentorName: {
      type: String,
      trim: true,
      default: "Academy Mentor",
    },
    module: {
      type: String,
      enum: ["GENERAL", "PPDT", "OIR", "WRITTEN", "INTERVIEW"],
      default: "GENERAL",
    },
    readinessTag: {
      type: String,
      enum: ["Recommended Track", "Borderline", "Needs Attention"],
      default: "Borderline",
    },
    remark: {
      type: String,
      required: [true, "Mentor remark is required"],
      trim: true,
      maxlength: [1000, "Remark cannot exceed 1000 characters"],
    },
    actionItem: {
      type: String,
      trim: true,
      maxlength: [300, "Action item cannot exceed 300 characters"],
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MentorRemark", mentorRemarkSchema);
