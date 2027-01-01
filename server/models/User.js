const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [100, "Name cannot exceed 100 characters"]
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address"
      ]
    },
    password: {
      type: String,
      // Conditionally required: Only enforced for local or linked local+google accounts
      required: function() {
        return this.authProvider === "local" || this.authProvider === "both";
      },
      minlength: [8, "Password must be at least 8 characters long"],
      select: false
    },
    authProvider: {
      type: String,
      enum: {
        values: ["local", "google", "both"],
        message: "{VALUE} is not a valid auth provider"
      },
      default: "local"
    },
    googleId: {
      type: String,
      sparse: true, // Allows standard local accounts to skip this unique index rule
      unique: true
    },
    avatarUrl: {
      type: String,
      default: null
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    credits: {
      type: Number,
      default: 100 // Default registration balance
    },
    role: {
      type: String,
      enum: ["candidate", "mentor", "admin"],
      default: "candidate"
    },
    academyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Academy",
      default: null,
      index: true
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Batch",
      default: null,
      index: true
    },
    activePiq: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PIQ",
      default: null
    },
    subscription: {
      type: String,
      enum: ["free", "pro", "premium"],
      default: "free"
    },
    subscriptionExpiresAt: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    showOnLeaderboard: {
      type: Boolean,
      default: true
    },
    ppdtAttemptSeq: {
      type: Number,
      default: 0
    },
    lastLogin: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// Hash local credentials before saving to MongoDB
// Promises-based definition required for Mongoose v9+ compatibility
userSchema.pre("save", async function() {
  if (this.password && (this.isNew || this.isModified("password"))) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
});

// Method to verify local password credentials
userSchema.methods.matchPassword = async function(enteredPassword) {
  if (!this.password) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.models.User || mongoose.model("User", userSchema);