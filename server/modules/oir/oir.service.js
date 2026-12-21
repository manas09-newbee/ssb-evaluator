const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const oirDataDir = path.join(__dirname, "../../data/oir");
const VALID_DIFFICULTIES = new Set(["all", "easy", "medium", "hard"]);
const VALID_QUESTION_COUNTS = new Set([25, 50, 75, 100]);

if (!fs.existsSync(oirDataDir)) {
  fs.mkdirSync(oirDataDir, { recursive: true });
}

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

const loadAllQuestions = () => {
  try {
    const files = fs.readdirSync(oirDataDir).sort();
    let allQuestions = [];

    files.forEach((file) => {
      if (path.extname(file).toLowerCase() === ".json") {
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

    return allQuestions;
  } catch (err) {
    console.error("[Question Loader] Service directory parsing error:", err.message);
    return [];
  }
};

const getQuestionLookupMap = () => {
  const map = new Map();
  const allQuestions = loadAllQuestions();
  for (const q of allQuestions) {
    const id = hashQuestionId(q);
    if (!map.has(id)) {
      map.set(id, q);
    }
  }
  return map;
};

const getQuestionById = (id) => {
  return getQuestionLookupMap().get(id);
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
  loadAllQuestions,
  getQuestionLookupMap,
  getTestQuestions,
  getQuestionById,
};