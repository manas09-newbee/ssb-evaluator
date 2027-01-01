const mongoose = require("mongoose");

const academySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Academy name is required"],
      trim: true,
      maxlength: [120, "Academy name cannot exceed 120 characters"],
    },
    city: {
      type: String,
      trim: true,
      maxlength: [80, "City cannot exceed 80 characters"],
      default: "",
    },
    tagline: {
      type: String,
      trim: true,
      maxlength: [180, "Tagline cannot exceed 180 characters"],
      default: "",
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    mentors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Academy", academySchema);
