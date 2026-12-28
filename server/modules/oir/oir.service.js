const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const oirDataDir = path.join(__dirname, "../../data/oir");
const VALID_DIFFICULTIES = new Set(["all", "easy", "medium", "hard"]);
const VALID_QUESTION_COUNTS = new Set([25, 50, 75, 100]);

if (!fs.existsSync(oirDataDir)) {
  fs.mkdirSync(oirDataDir, { recursive: true });
}

let cachedAllQuestions = null;
let cachedLookupMap = null;
let cachedMocks = null;

const clearOirCache = () => {
  cachedAllQuestions = null;
  cachedLookupMap = null;
  cachedMocks = null;
};

const hashQuestionId = (q) => {
  if (typeof q?.id === "string" && q.id.trim()) {
    return q.id.trim();
  }
  const diff = String(q?.difficulty || "").trim().toLowerCase();
  const text = String(q?.question || "").trim();
  const diagram = String(q?.diagram || "").trim();
  return crypto.createHash("sha256").update(`${diff}::${text}::${diagram}`).digest("hex");
};

function shuffleArray(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Official-style SSB Officer Intelligence Rating (OIR 1 = highest, OIR 5 = lowest).
 */
function computeOirRating(accuracyPercent) {
  const pct = Number(accuracyPercent) || 0;
  if (pct >= 90) return { grade: "OIR 1", band: 1, label: "Outstanding" };
  if (pct >= 80) return { grade: "OIR 2", band: 2, label: "Very Good" };
  if (pct >= 65) return { grade: "OIR 3", band: 3, label: "Above Average" };
  if (pct >= 50) return { grade: "OIR 4", band: 4, label: "Average" };
  return { grade: "OIR 5", band: 5, label: "Needs Improvement" };
}

const loadAllQuestions = () => {
  if (cachedAllQuestions) {
    return cachedAllQuestions;
  }

  try {
    const files = fs.readdirSync(oirDataDir).sort();
    let allQuestions = [];

    files.forEach((file) => {
      if (path.extname(file).toLowerCase() === ".json" && file.toLowerCase() !== "mocks.json") {
        const filePath = path.join(oirDataDir, file);
        const fileContent = fs.readFileSync(filePath, "utf-8");
        try {
          const questions = JSON.parse(fileContent);
          if (Array.isArray(questions)) {
            allQuestions = allQuestions.concat(questions);
          }
        } catch (err) {
          console.error(`[Question Loader] Error parsing JSON file: ${file}`, err.message);
        }
      }
    });

    cachedAllQuestions = allQuestions;
    return allQuestions;
  } catch (err) {
    console.error("[Question Loader] Service directory parsing error:", err.message);
    return [];
  }
};

const getQuestionLookupMap = () => {
  if (cachedLookupMap) {
    return cachedLookupMap;
  }
  const map = new Map();
  const allQuestions = loadAllQuestions();
  for (const q of allQuestions) {
    const id = hashQuestionId(q);
    if (!map.has(id)) {
      map.set(id, q);
    }
  }
  cachedLookupMap = map;
  return map;
};

const getQuestionById = (id) => {
  return getQuestionLookupMap().get(id);
};

const loadMocksManifest = () => {
  if (cachedMocks) {
    return cachedMocks;
  }
  const mocksPath = path.join(oirDataDir, "mocks.json");
  if (!fs.existsSync(mocksPath)) {
    cachedMocks = [];
    return cachedMocks;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(mocksPath, "utf-8"));
    cachedMocks = Array.isArray(parsed?.mocks) ? parsed.mocks : [];
  } catch (err) {
    console.error("[OIR Mocks Loader] Failed to parse mocks.json:", err.message);
    cachedMocks = [];
  }
  return cachedMocks;
};

const getMocksCatalog = () => {
  return loadMocksManifest().map((m) => ({
    id: m.id,
    number: m.number,
    title: m.title,
    subtitle: m.subtitle,
    level: m.level,
    questionCount: m.questionCount,
    durationMinutes: m.durationMinutes,
    durationSeconds: m.durationSeconds,
    verbalCount: m.verbalCount,
    visualCount: m.visualCount,
    difficultyMix: m.difficultyMix,
  }));
};

const getMockTestById = (mockId) => {
  const normalizedId = String(mockId || "").trim().toLowerCase();
  const mockDef = loadMocksManifest().find((m) => m.id.toLowerCase() === normalizedId);
  if (!mockDef) {
    const err = new Error(`OIR mock '${mockId}' not found.`);
    err.statusCode = 404;
    err.code = "MOCK_NOT_FOUND";
    throw err;
  }

  const lookup = getQuestionLookupMap();
  const questions = [];
  for (const qId of mockDef.questionIds || []) {
    const q = lookup.get(qId);
    if (!q) continue;
    const { correctAnswer: _correct, explanation: _expl, ...clientFacingQ } = q;
    questions.push({ ...clientFacingQ, id: hashQuestionId(q) });
  }

  return {
    mock: {
      id: mockDef.id,
      number: mockDef.number,
      title: mockDef.title,
      subtitle: mockDef.subtitle,
      level: mockDef.level,
      questionCount: questions.length,
      durationMinutes: mockDef.durationMinutes,
      durationSeconds: mockDef.durationSeconds,
      verbalCount: mockDef.verbalCount,
      visualCount: mockDef.visualCount,
      difficultyMix: mockDef.difficultyMix,
    },
    questions,
  };
};

const getTestQuestions = (difficulty = "all", limit = 25) => {
  const normalizedDifficulty = String(difficulty || "all").trim().toLowerCase();
  if (!VALID_DIFFICULTIES.has(normalizedDifficulty)) {
    const err = new Error(
      `Invalid difficulty '${difficulty}'. Expected one of: all, easy, medium, hard.`
    );
    err.statusCode = 400;
    err.code = "INVALID_DIFFICULTY";
    throw err;
  }

  const targetCount = Number(limit);
  if (!Number.isInteger(targetCount) || !VALID_QUESTION_COUNTS.has(targetCount)) {
    const err = new Error(
      `Invalid question count '${limit}'. Supported counts are 25, 50, 75, or 100.`
    );
    err.statusCode = 400;
    err.code = "INVALID_QUESTION_COUNT";
    throw err;
  }

  const allQuestions = loadAllQuestions();
  let filtered = allQuestions;
  if (normalizedDifficulty !== "all") {
    filtered = allQuestions.filter(
      (q) => String(q.difficulty || "").toLowerCase() === normalizedDifficulty
    );
  }

  // Deduplicate cleanly by normalized question text + diagram so no question repeats inside a single test
  const uniqueByQuestionKey = new Map();
  for (const q of filtered) {
    const textKey = String(q.question || "").trim().toLowerCase();
    const diagramKey = String(q.diagram || "").trim().toLowerCase();
    const dedupeKey = `${textKey}::${diagramKey}`;
    if (!uniqueByQuestionKey.has(dedupeKey)) {
      uniqueByQuestionKey.set(dedupeKey, { ...q, id: hashQuestionId(q) });
    }
  }

  const uniquePool = Array.from(uniqueByQuestionKey.values());
  if (uniquePool.length === 0) {
    const err = new Error(`No questions available for difficulty '${normalizedDifficulty}'.`);
    err.statusCode = 404;
    err.code = "NO_QUESTIONS_FOUND";
    throw err;
  }

  if (uniquePool.length < targetCount) {
    const err = new Error(
      `Insufficient unique questions available for difficulty '${normalizedDifficulty}'. Requested ${targetCount}, available ${uniquePool.length}.`
    );
    err.statusCode = 400;
    err.code = "INSUFFICIENT_QUESTIONS";
    throw err;
  }

  // Never silently duplicate or truncate requested question counts
  const selected = shuffleArray(uniquePool).slice(0, targetCount);

  return selected.map((q) => {
    const { correctAnswer: _correct, explanation: _expl, ...clientFacingQ } = q;
    return clientFacingQ;
  });
};

module.exports = {
  VALID_DIFFICULTIES,
  VALID_QUESTION_COUNTS,
  hashQuestionId,
  computeOirRating,
  clearOirCache,
  loadAllQuestions,
  getQuestionLookupMap,
  getMocksCatalog,
  getMockTestById,
  getTestQuestions,
  getQuestionById,
};