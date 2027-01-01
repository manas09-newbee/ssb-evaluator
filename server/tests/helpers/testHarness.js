const crypto = require("crypto");
const mongoose = require("mongoose");
const { OAuth2Client } = require("google-auth-library");

process.env.NODE_ENV = process.env.NODE_ENV || "test";
process.env.JWT_SECRET =
  process.env.JWT_SECRET || "olqinsight-test-secret-key-at-least-32-chars";
process.env.GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID || "test-google-client-id.apps.googleusercontent.com";
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "test-gemini-key";
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "test-groq-key";

// Controllable AI & OAuth mocks
let geminiMockImpl = async () => "{}";
let groqTextMockImpl = async () => "{}";
let whisperMockImpl = async () => "Transcribed spoken answer.";
let googleVerifyMockImpl = async () => {
  throw new Error("Invalid token");
};
let dbOutage = false;

// Patch geminiClient BEFORE loading services/app so destructured imports bind to stubs
const geminiClientPath = require.resolve("../../services/geminiClient");
const geminiClientMod = require(geminiClientPath);
geminiClientMod.generateWithGemini = async (contents, opts) => geminiMockImpl(contents, opts);

// Patch groqService helpers BEFORE loading controllers/services
const groqServicePath = require.resolve("../../services/groqService");
const groqServiceMod = require(groqServicePath);
const originalCallWithFallback = groqServiceMod.callWithFallback;
groqServiceMod.generateWithGroq = async (prompt, imageBase64, opts) =>
  groqTextMockImpl(prompt, imageBase64, opts);
groqServiceMod.transcribeWithGroq = async (buf, name, opts) => whisperMockImpl(buf, name, opts);
groqServiceMod.callWithFallback = async (optsOrFn, ...rest) => {
  if (typeof optsOrFn === "object" && optsOrFn !== null) {
    return originalCallWithFallback({
      ...optsOrFn,
      // Wrap prompt execution cleanly through mocked generateWithGroq if Gemini fails
      geminiCall: optsOrFn.geminiCall,
    });
  }
  return originalCallWithFallback(optsOrFn, ...rest);
};

// Patch Google OAuth2Client.prototype.verifyIdToken
OAuth2Client.prototype.verifyIdToken = async function ({ idToken, audience }) {
  const payload = await googleVerifyMockImpl({ idToken, audience });
  return {
    getPayload: () => payload,
  };
};

// Load models
const User = require("../../models/User");
const PIQ = require("../../models/PIQ");
const Interview = require("../../models/Interview");
const InterviewPreparation = require("../../models/InterviewPreparation");
const PPDTReport = require("../../models/PPDTReport");
const OIRAttempt = require("../../models/OIRAttempt");
const Academy = require("../../models/Academy");
const Batch = require("../../models/Batch");
const WrittenMock = require("../../models/WrittenMock");
const BatchAssignment = require("../../models/BatchAssignment");
const WrittenAttempt = require("../../models/WrittenAttempt");
const MentorRemark = require("../../models/MentorRemark");

const store = {
  users: [],
  piqs: [],
  interviews: [],
  interviewPreparations: [],
  ppdtReports: [],
  oirAttempts: [],
  academies: [],
  batches: [],
  writtenMocks: [],
  batchAssignments: [],
  writtenAttempts: [],
  mentorRemarks: [],
};

function makeDbError() {
  const err = new Error("Topology was destroyed");
  err.name = "MongoNetworkError";
  return err;
}

function getField(obj, path) {
  return path.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function compareFilterValues(val, target) {
  if (val == null) return null;
  if (target instanceof Date || val instanceof Date) {
    return [new Date(val).getTime(), new Date(target).getTime()];
  }
  if (typeof target === "number") {
    return [Number(val), target];
  }
  return [val, target];
}

function matchesFilter(doc, filter = {}) {
  if (!filter || Object.keys(filter).length === 0) return true;

  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }

    const val = getField(doc, key);
    if (
      cond &&
      typeof cond === "object" &&
      !(cond instanceof Date) &&
      !(cond instanceof mongoose.Types.ObjectId)
    ) {
      if ("$exists" in cond) {
        const exists = val !== undefined;
        if (Boolean(cond.$exists) !== exists) return false;
      }
      if ("$gt" in cond) {
        const pair = compareFilterValues(val, cond.$gt);
        if (!pair || !(pair[0] > pair[1])) return false;
      }
      if ("$gte" in cond) {
        const pair = compareFilterValues(val, cond.$gte);
        if (!pair || !(pair[0] >= pair[1])) return false;
      }
      if ("$lt" in cond) {
        const pair = compareFilterValues(val, cond.$lt);
        if (!pair || !(pair[0] < pair[1])) return false;
      }
      if ("$ne" in cond) {
        if (cond.$ne === null) {
          if (val === null || val === undefined) return false;
        } else if (val === cond.$ne || String(val) === String(cond.$ne)) {
          return false;
        }
      }
      continue;
    }

    if (cond === null) {
      if (val !== null && val !== undefined) return false;
    } else if (String(val) !== String(cond)) {
      return false;
    }
  }
  return true;
}

function applyMockUpdate(doc, update = {}) {
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      doc[k] = v;
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) {
      doc[k] = undefined;
    }
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      doc[k] = (Number(doc[k]) || 0) + v;
    }
  }
  if (update.$max) {
    for (const [k, v] of Object.entries(update.$max)) {
      doc[k] = Math.max(Number(doc[k]) || 0, Number(v) || 0);
    }
  }
  doc.updatedAt = new Date();
  return doc;
}

function createQuery(resolver) {
  const state = {
    selectSpec: null,
    sortSpec: null,
  };

  const query = {
    select(spec) {
      state.selectSpec = spec;
      return query;
    },
    sort(spec) {
      state.sortSpec = spec;
      return query;
    },
    lean() {
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve()
        .then(() => resolver(state))
        .then(onFulfilled, onRejected);
    },
    catch(onRejected) {
      return Promise.resolve()
        .then(() => resolver(state))
        .catch(onRejected);
    },
  };

  return query;
}

function applySelect(doc, selectSpec) {
  if (!doc || !selectSpec) return doc;
  const fields = String(selectSpec).trim().split(/\s+/).filter(Boolean);
  const excludesPassword = fields.includes("-password");
  if (!excludesPassword && doc.password && typeof doc.toObject === "function") {
    return doc;
  }
  return doc;
}

function sortList(list, sortSpec) {
  if (!sortSpec) return list;
  const entries = Object.entries(sortSpec);
  return list.slice().sort((a, b) => {
    for (const [field, dir] of entries) {
      const va = getField(a, field);
      const vb = getField(b, field);
      const na = va instanceof Date ? va.getTime() : va ?? 0;
      const nb = vb instanceof Date ? vb.getTime() : vb ?? 0;
      if (na < nb) return dir < 0 ? 1 : -1;
      if (na > nb) return dir < 0 ? -1 : 1;
    }
    return 0;
  });
}

function installModelMock(Model, collectionName, hooks = {}) {
  Model.prototype.save = async function () {
    if (dbOutage) throw makeDbError();
    if (hooks.preSave) {
      await hooks.preSave(this);
    }
    if (!this._id) {
      this._id = new mongoose.Types.ObjectId();
    }
    const now = new Date();
    if (!this.createdAt) this.createdAt = now;
    this.updatedAt = now;

    if (hooks.uniqueCheck) {
      hooks.uniqueCheck(this, store[collectionName]);
    }

    const idx = store[collectionName].findIndex((d) => String(d._id) === String(this._id));
    if (idx >= 0) {
      store[collectionName][idx] = this;
    } else {
      store[collectionName].push(this);
    }
    this.isNew = false;
    return this;
  };

  Model.create = async (data) => {
    if (dbOutage) throw makeDbError();
    const doc = new Model(data);
    await doc.save();
    return doc;
  };

  Model.findOne = (filter = {}) =>
    createQuery((state) => {
      if (dbOutage) throw makeDbError();
      const sorted = sortList(
        store[collectionName].filter((d) => matchesFilter(d, filter)),
        state.sortSpec
      );
      const found = sorted[0] || null;
      return applySelect(found, state.selectSpec);
    });

  Model.findById = (id) =>
    createQuery((state) => {
      if (dbOutage) throw makeDbError();
      const found = store[collectionName].find((d) => String(d._id) === String(id)) || null;
      return applySelect(found, state.selectSpec);
    });

  Model.find = (filter = {}) =>
    createQuery((state) => {
      if (dbOutage) throw makeDbError();
      const filtered = store[collectionName].filter((d) => matchesFilter(d, filter));
      return sortList(filtered, state.sortSpec);
    });

  Model.countDocuments = async (filter = {}) => {
    if (dbOutage) throw makeDbError();
    return store[collectionName].filter((d) => matchesFilter(d, filter)).length;
  };

  Model.findByIdAndUpdate = (id, update = {}, _opts = {}) =>
    createQuery(() => {
      if (dbOutage) throw makeDbError();
      const doc = store[collectionName].find((d) => String(d._id) === String(id)) || null;
      if (!doc) return null;
      return applyMockUpdate(doc, update);
    });

  Model.findOneAndUpdate = (filter = {}, update = {}, _opts = {}) =>
    createQuery((state) => {
      if (dbOutage) throw makeDbError();
      const sorted = sortList(
        store[collectionName].filter((d) => matchesFilter(d, filter)),
        state.sortSpec
      );
      const doc = sorted[0] || null;
      if (!doc) return null;
      return applyMockUpdate(doc, update);
    });

  Model.updateMany = async (filter = {}, update = {}) => {
    if (dbOutage) throw makeDbError();
    let modifiedCount = 0;
    for (const doc of store[collectionName]) {
      if (matchesFilter(doc, filter)) {
        applyMockUpdate(doc, update);
        modifiedCount++;
      }
    }
    return { modifiedCount };
  };
}

installModelMock(User, "users", {
  preSave: async (doc) => {
    if (doc.email) doc.email = String(doc.email).trim().toLowerCase();
    // Run User pre-save password hashing manually only if not yet bcrypt hashed
    if (doc.password && !String(doc.password).startsWith("$2")) {
      const bcrypt = require("bcryptjs");
      const salt = await bcrypt.genSalt(10);
      doc.password = await bcrypt.hash(doc.password, salt);
    }
  },
  uniqueCheck: (doc, list) => {
    const dup = list.find(
      (u) => String(u._id) !== String(doc._id) && u.email === doc.email
    );
    if (dup) {
      const err = new Error("Duplicate email");
      err.code = 11000;
      throw err;
    }
  },
});

installModelMock(PIQ, "piqs");
installModelMock(Interview, "interviews");
installModelMock(InterviewPreparation, "interviewPreparations", {
  uniqueCheck: (doc, list) => {
    if (doc.generationKey) {
      const dup = list.find(
        (p) =>
          String(p._id) !== String(doc._id) &&
          String(p.user) === String(doc.user) &&
          p.generationKey === doc.generationKey
      );
      if (dup) {
        const err = new Error("Duplicate InterviewPreparation generationKey");
        err.code = 11000;
        throw err;
      }
    }
  },
});
installModelMock(PPDTReport, "ppdtReports", {
  uniqueCheck: (doc, list) => {
    const dup = list.find(
      (r) =>
        String(r._id) !== String(doc._id) &&
        String(r.user) === String(doc.user) &&
        Number(r.attemptNumber) === Number(doc.attemptNumber)
    );
    if (dup) {
      const err = new Error("Duplicate PPDT attemptNumber");
      err.code = 11000;
      throw err;
    }
  },
});
installModelMock(OIRAttempt, "oirAttempts", {
  uniqueCheck: (doc, list) => {
    if (doc.submissionId) {
      const dup = list.find(
        (a) =>
          String(a._id) !== String(doc._id) &&
          String(a.user) === String(doc.user) &&
          a.submissionId === doc.submissionId
      );
      if (dup) {
        const err = new Error("Duplicate OIR submissionId");
        err.code = 11000;
        throw err;
      }
    }
  },
});
installModelMock(Academy, "academies");
installModelMock(Batch, "batches", {
  uniqueCheck: (doc, list) => {
    const dup = list.find(
      (b) => String(b._id) !== String(doc._id) && b.joinCode === doc.joinCode
    );
    if (dup) {
      const err = new Error("Duplicate batch joinCode");
      err.code = 11000;
      throw err;
    }
  },
});
installModelMock(WrittenMock, "writtenMocks");
installModelMock(BatchAssignment, "batchAssignments");
installModelMock(WrittenAttempt, "writtenAttempts", {
  uniqueCheck: (doc, list) => {
    if (doc.submissionId) {
      const dup = list.find(
        (a) =>
          String(a._id) !== String(doc._id) &&
          String(a.user) === String(doc.user) &&
          a.submissionId === doc.submissionId
      );
      if (dup) {
        const err = new Error("Duplicate WrittenAttempt submissionId");
        err.code = 11000;
        throw err;
      }
    }
  },
});
installModelMock(MentorRemark, "mentorRemarks");

// Ensure mongoose.connection.readyState reflects outage flag in /ready checks
const dbConfigMod = require("../../config/db");
const origReadyStateDescriptor = Object.getOwnPropertyDescriptor(
  mongoose.connection,
  "readyState"
);
Object.defineProperty(mongoose.connection, "readyState", {
  configurable: true,
  get() {
    return dbOutage ? 0 : 1;
  },
});
// Keep reference to avoid unused lint
void dbConfigMod;
void origReadyStateDescriptor;

// Now load the Express app
const app = require("../../app");

function resetState() {
  store.users.length = 0;
  store.piqs.length = 0;
  store.interviews.length = 0;
  store.interviewPreparations.length = 0;
  store.ppdtReports.length = 0;
  store.oirAttempts.length = 0;
  store.academies.length = 0;
  store.batches.length = 0;
  store.writtenMocks.length = 0;
  store.batchAssignments.length = 0;
  store.writtenAttempts.length = 0;
  store.mentorRemarks.length = 0;
  dbOutage = false;

  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GROQ_API_KEY = "test-groq-key";
  process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
  process.env.JWT_SECRET = "olqinsight-test-secret-key-at-least-32-chars";

  geminiMockImpl = async () => "{}";
  groqTextMockImpl = async () => "{}";
  whisperMockImpl = async () => "Transcribed spoken answer.";
  googleVerifyMockImpl = async () => {
    throw new Error("Invalid Google token");
  };
  if (typeof groqServiceMod.resetProviderCircuits === "function") {
    groqServiceMod.resetProviderCircuits();
  }
  try {
    const { clearLeaderboardCache } = require("../../modules/leaderboard/leaderboard.service");
    clearLeaderboardCache();
  } catch {
    // Optional reset
  }
}

function makeSampleQuestionBank(suffix = "") {
  const s = suffix ? ` (${suffix})` : "";
  return {
    introduction: [`Tell me about yourself${s}.`, `Why do you want to join the armed forces${s}?`],
    family: [`Describe your family background${s}.`],
    familyRapidFire: [`Who are you closest to in your family${s}?`],
    education: [`What were your favorite subjects in graduation${s}?`],
    educationRapidFire: [`What was your percentage in class 12${s}?`],
    responsibilities: [`What positions of responsibility did you hold${s}?`],
    achievements: [`What is your proudest achievement${s}?`],
    failures: [`Describe a setback and how you recovered${s}.`],
    leadership: [`Tell me about leading a team under pressure${s}.`],
    hobbies: [`How do you pursue your hobbies regularly${s}?`],
    defenceMotivation: [`Why this specific service branch${s}?`],
    currentAffairs: [`Share a recent geopolitical event you follow${s}.`],
    situational: [`If two team members disagree during a task, what do you do${s}?`],
    closing: [`Is there anything else you would like to share${s}?`],
  };
}

module.exports = {
  app,
  store,
  resetState,
  makeSampleQuestionBank,
  setGeminiMock: (fn) => {
    geminiMockImpl = fn;
  },
  setGroqMock: (fn) => {
    groqTextMockImpl = fn;
  },
  setWhisperMock: (fn) => {
    whisperMockImpl = fn;
  },
  setGoogleVerifyMock: (fn) => {
    googleVerifyMockImpl = fn;
  },
  setDbOutage: (flag) => {
    dbOutage = Boolean(flag);
  },
  generateUniqueEmail: (prefix = "candidate") =>
    `${prefix}_${crypto.randomBytes(4).toString("hex")}@example.com`,
};
