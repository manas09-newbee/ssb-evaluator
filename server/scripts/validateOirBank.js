/**
 * Automated OIR Question Bank Validator.
 * Checks schema, uniqueness, distinct options, exact single answer key,
 * categories, difficulties, marks, provenance, explanation quality,
 * visual SVG asset existence & integrity, and mathematical/logical checks.
 *
 * Usage: node server/scripts/validateOirBank.js
 */

const fs = require("fs");
const path = require("path");

const ALLOWED_CATEGORIES = new Set([
  "Number Series",
  "Alphabet Series",
  "Analogy",
  "Classification / Odd One Out",
  "Coding-Decoding",
  "Blood Relations",
  "Direction and Distance",
  "Ranking and Ordering",
  "Logical Reasoning / Syllogisms",
  "Arithmetic & Quantitative Reasoning",
  "Clock, Calendar & Number Puzzles",
  "Word Arrangement & Verbal Logic",
  "Spatial Reasoning",
  "Cube and Dice",
  "Non-verbal Figure Series",
  "Mirror and Water Images",
  "Paper Folding and Cutting",
  "Embedded Figures",
]);

const VISUAL_CATEGORIES = new Set([
  "Spatial Reasoning",
  "Cube and Dice",
  "Non-verbal Figure Series",
  "Mirror and Water Images",
  "Paper Folding and Cutting",
  "Embedded Figures",
]);

const ALLOWED_DIFFICULTIES = new Set(["Easy", "Medium", "Hard"]);
const EXPECTED_MARKS = { Easy: 1, Medium: 2, Hard: 3 };
const GENERIC_EXPLANATION_PATTERNS = [
  /^this is the correct answer/i,
  /^based on the pattern\.?$/i,
  /^follows the logic\.?$/i,
  /^apply the formula\.?$/i,
  /\bwait\b[:!]/i,
  /\btodo\b/i,
  /\bfixme\b/i,
  /\bplaceholder\b/i,
];

function validateBank(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, "../data/oir");
  const publicDir = options.publicDir || path.join(__dirname, "../public");

  const errors = [];
  const warnings = [];
  const seenIds = new Set();
  const seenQuestions = new Set();
  const countsByCategory = {};
  const countsByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
  const countsMatrix = {};
  const countsBySource = {};
  const answerDistribution = { 0: 0, 1: 0, 2: 0, 3: 0 };

  let total = 0;
  let visualCount = 0;

  const files = fs
    .readdirSync(dataDir)
    .filter((f) => f.toLowerCase().endsWith(".json") && f.toLowerCase() !== "mocks.json")
    .sort();

  if (files.length === 0) {
    errors.push(`No JSON files found in ${dataDir}`);
    return { valid: false, errors, warnings, total, visualCount, countsByCategory, countsByDifficulty, countsMatrix, countsBySource, answerDistribution };
  }

  for (const file of files) {
    const filePath = path.join(dataDir, file);
    let questions;
    try {
      questions = JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch (err) {
      errors.push(`${file}: Invalid JSON — ${err.message}`);
      continue;
    }

    if (!Array.isArray(questions)) {
      errors.push(`${file}: Root JSON value must be an array.`);
      continue;
    }

    const expectedDiffFromFile =
      file === "easy.json" ? "Easy" : file === "medium.json" ? "Medium" : file === "hard.json" ? "Hard" : null;

    questions.forEach((q, idx) => {
      total += 1;
      const loc = `${file}[${idx}]${q?.id ? ` (${q.id})` : ""}`;

      if (!q || typeof q !== "object") {
        errors.push(`${loc}: Question entry is not an object.`);
        return;
      }

      // Required string fields
      for (const field of ["id", "question", "correctAnswer", "explanation", "category", "difficulty", "source"]) {
        if (typeof q[field] !== "string" || !q[field].trim()) {
          errors.push(`${loc}: Missing or empty required string field '${field}'.`);
        }
      }

      // Reject accidental NaN / undefined / null tokens in visible text
      for (const field of ["question", "correctAnswer", "explanation"]) {
        if (typeof q[field] === "string" && /\b(NaN|undefined|\[object Object\])\b/.test(q[field])) {
          errors.push(`${loc}: Field '${field}' contains invalid token (NaN/undefined/[object Object]).`);
        }
      }

      // Unique ID
      if (q.id) {
        if (seenIds.has(q.id)) errors.push(`${loc}: Duplicate question ID '${q.id}'.`);
        seenIds.add(q.id);
      }

      // Unique normalized question text
      if (typeof q.question === "string") {
        const qKey = q.question.trim().toLowerCase().replace(/\s+/g, " ");
        if (seenQuestions.has(qKey)) {
          errors.push(`${loc}: Duplicate question text '${q.question.slice(0, 70)}...'`);
        }
        seenQuestions.add(qKey);
      }

      // Options: exactly 4 distinct non-empty strings
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        errors.push(`${loc}: Must contain exactly 4 options.`);
      } else {
        const trimmedOpts = q.options.map((o) => (typeof o === "string" ? o.trim() : ""));
        if (trimmedOpts.some((o) => !o)) {
          errors.push(`${loc}: One or more options are empty or non-string.`);
        }
        if (new Set(trimmedOpts).size !== 4) {
          errors.push(`${loc}: Options are not all distinct: ${JSON.stringify(q.options)}`);
        }
        // Exactly one option matches correctAnswer
        const exactMatches = q.options.filter((o) => o === q.correctAnswer);
        if (exactMatches.length !== 1) {
          errors.push(`${loc}: correctAnswer '${q.correctAnswer}' matched ${exactMatches.length} options (expected 1).`);
        } else {
          answerDistribution[q.options.indexOf(q.correctAnswer)] += 1;
        }
      }

      // Category & Difficulty
      if (!ALLOWED_CATEGORIES.has(q.category)) {
        errors.push(`${loc}: Invalid category '${q.category}'.`);
      }
      if (!ALLOWED_DIFFICULTIES.has(q.difficulty)) {
        errors.push(`${loc}: Invalid difficulty '${q.difficulty}'.`);
      }
      if (expectedDiffFromFile && q.difficulty !== expectedDiffFromFile) {
        errors.push(`${loc}: Difficulty '${q.difficulty}' does not match file '${file}' (expected '${expectedDiffFromFile}').`);
      }

      // Marks
      if (typeof q.marks !== "number" || !Number.isInteger(q.marks) || q.marks !== EXPECTED_MARKS[q.difficulty]) {
        errors.push(`${loc}: Invalid marks '${q.marks}' for difficulty '${q.difficulty}' (expected ${EXPECTED_MARKS[q.difficulty]}).`);
      }

      // Explanation quality
      if (typeof q.explanation === "string") {
        const expl = q.explanation.trim();
        if (expl.length < 25) {
          errors.push(`${loc}: Explanation too short (${expl.length} chars): '${expl}'`);
        }
        for (const pat of GENERIC_EXPLANATION_PATTERNS) {
          if (pat.test(expl)) {
            errors.push(`${loc}: Explanation matches banned/generic/draft pattern ${pat}: '${expl}'`);
          }
        }
      }

      // Visual asset validation
      if (VISUAL_CATEGORIES.has(q.category)) {
        visualCount += 1;
        if (typeof q.diagram !== "string" || !q.diagram.startsWith("/oir_images/") || !q.diagram.endsWith(".svg")) {
          errors.push(`${loc}: Visual category '${q.category}' must reference a valid /oir_images/*.svg diagram.`);
        } else {
          const assetRel = q.diagram.replace(/^\/+/, "");
          const assetPath = path.join(publicDir, assetRel);
          if (!fs.existsSync(assetPath)) {
            errors.push(`${loc}: Referenced diagram file does not exist: ${assetPath}`);
          } else {
            const svg = fs.readFileSync(assetPath, "utf8");
            if (!svg.includes("<svg") || !svg.includes("</svg>") || svg.length < 150) {
              errors.push(`${loc}: Diagram SVG appears invalid or empty: ${assetPath}`);
            }
            if (/\b(NaN|undefined|null)\b/.test(svg)) {
              errors.push(`${loc}: Diagram SVG contains NaN/undefined/null: ${assetPath}`);
            }
          }
        }
        if (typeof q.diagramAlt !== "string" || q.diagramAlt.trim().length < 10) {
          warnings.push(`${loc}: Visual question missing descriptive diagramAlt text.`);
        }
      }

      // Lightweight independent math verification for standard patterns
      if (q.category === "Ranking and Ordering" && q.question.includes("position from the right")) {
        const shifted = q.question.match(/row of (\d+).*?(\d+)(?:st|nd|rd|th) from the left.*?(\d+)(?:st|nd|rd|th) to the right/i);
        if (shifted) {
          const expected = Number(shifted[1]) - (Number(shifted[2]) + Number(shifted[3])) + 1;
          const got = parseInt(q.correctAnswer, 10);
          if (got !== expected) {
            errors.push(`${loc}: Shifted ranking math mismatch — expected ${expected}, got ${q.correctAnswer}`);
          }
        } else if (!/to the right of|to the left of/i.test(q.question)) {
          const m = q.question.match(/row of (\d+).*?(\d+)(?:st|nd|rd|th) from the left/i);
          if (m) {
            const expected = Number(m[1]) - Number(m[2]) + 1;
            const got = parseInt(q.correctAnswer, 10);
            if (got !== expected) {
              errors.push(`${loc}: Ranking math mismatch — expected ${expected}, got ${q.correctAnswer}`);
            }
          }
        }
      }
      if (q.category === "Cube and Dice" && /painted as shown and cut into (\d+)/i.test(q.question)) {
        const mN = q.question.match(/(\d+)×\1×\1 cube/i);
        if (mN && /All 6 outer faces/i.test(q.explanation || "")) {
          const n = Number(mN[1]);
          if (/exactly 3 painted faces/i.test(q.question) && Number(q.correctAnswer) !== 8) {
            errors.push(`${loc}: 3-face painted cube count must be 8, got ${q.correctAnswer}`);
          }
          if (/exactly 2 painted faces/i.test(q.question) && Number(q.correctAnswer) !== 12 * (n - 2)) {
            errors.push(`${loc}: 2-face painted cube count expected ${12 * (n - 2)}, got ${q.correctAnswer}`);
          }
          if (/exactly 1 painted face/i.test(q.question) && Number(q.correctAnswer) !== 6 * (n - 2) ** 2) {
            errors.push(`${loc}: 1-face painted cube count expected ${6 * (n - 2) ** 2}, got ${q.correctAnswer}`);
          }
        }
      }
      if (q.category === "Number Series") {
        // Check pure arithmetic progressions automatically
        const m = q.question.match(/series:\s*([\d,\s]+),\s*\?$/i);
        if (m) {
          const nums = m[1].split(",").map((s) => Number(s.trim()));
          if (nums.length >= 4 && nums.every((x) => !Number.isNaN(x))) {
            const diffs = nums.slice(1).map((x, i) => x - nums[i]);
            if (diffs.every((d) => d === diffs[0])) {
              const expected = nums[nums.length - 1] + diffs[0];
              if (Number(q.correctAnswer) !== expected) {
                errors.push(`${loc}: AP series mismatch — expected ${expected}, got ${q.correctAnswer}`);
              }
            }
          }
        }
      }

      // Tally statistics
      if (ALLOWED_CATEGORIES.has(q.category)) {
        countsByCategory[q.category] = (countsByCategory[q.category] || 0) + 1;
        countsMatrix[q.category] = countsMatrix[q.category] || { Easy: 0, Medium: 0, Hard: 0 };
        if (ALLOWED_DIFFICULTIES.has(q.difficulty)) {
          countsMatrix[q.category][q.difficulty] += 1;
        }
      }
      if (ALLOWED_DIFFICULTIES.has(q.difficulty)) {
        countsByDifficulty[q.difficulty] += 1;
      }
      if (q.source) {
        countsBySource[q.source] = (countsBySource[q.source] || 0) + 1;
      }
    });
  }

  // Ensure all 15 categories are represented in all 3 difficulties
  for (const cat of ALLOWED_CATEGORIES) {
    if (!countsByCategory[cat]) {
      errors.push(`Category '${cat}' has 0 questions.`);
    }
    const row = countsMatrix[cat] || { Easy: 0, Medium: 0, Hard: 0 };
    for (const d of ["Easy", "Medium", "Hard"]) {
      if (row[d] === 0) {
        errors.push(`Category '${cat}' has 0 questions for difficulty '${d}'.`);
      }
    }
  }

  // Validate 10-mock manifest if present (strictly disjoint 50-question sets)
  const mocksPath = path.join(dataDir, "mocks.json");
  let mockCount = 0;
  let uniqueMockQuestionCount = 0;
  if (fs.existsSync(mocksPath)) {
    try {
      const mockData = JSON.parse(fs.readFileSync(mocksPath, "utf8"));
      const mocksList = Array.isArray(mockData?.mocks) ? mockData.mocks : [];
      mockCount = mocksList.length;
      if (mockCount !== 10) {
        errors.push(`mocks.json: Expected exactly 10 mocks, found ${mockCount}.`);
      }
      const seenAcrossMocks = new Set();
      for (const m of mocksList) {
        const qIds = Array.isArray(m.questionIds) ? m.questionIds : [];
        if (qIds.length !== 50) {
          errors.push(`mocks.json (${m.id}): Expected 50 questions, found ${qIds.length}.`);
        }
        for (const qId of qIds) {
          if (!seenIds.has(qId)) {
            errors.push(`mocks.json (${m.id}): Unknown question ID '${qId}'.`);
          }
          if (seenAcrossMocks.has(qId)) {
            errors.push(`mocks.json (${m.id}): Duplicate question ID '${qId}' across mocks.`);
          }
          seenAcrossMocks.add(qId);
        }
      }
      uniqueMockQuestionCount = seenAcrossMocks.size;
    } catch (err) {
      errors.push(`mocks.json: Invalid JSON — ${err.message}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    total,
    visualCount,
    mockCount,
    uniqueMockQuestionCount,
    countsByCategory,
    countsByDifficulty,
    countsMatrix,
    countsBySource,
    answerDistribution,
  };
}

if (require.main === module) {
  const report = validateBank();
  console.log("=== OIR QUESTION BANK VALIDATION REPORT ===");
  console.log(`Total questions: ${report.total}`);
  console.log(`Visual questions with SVGs: ${report.visualCount}`);
  console.log("By Difficulty:", report.countsByDifficulty);
  console.log("By Source:", report.countsBySource);
  console.log("Answer slot distribution (A/B/C/D):", report.answerDistribution);
  console.log("\nMatrix (Category | Easy | Medium | Hard | Total):");
  for (const cat of ALLOWED_CATEGORIES) {
    const r = report.countsMatrix[cat] || { Easy: 0, Medium: 0, Hard: 0 };
    console.log(`  ${cat.padEnd(32)} | ${String(r.Easy).padStart(4)} | ${String(r.Medium).padStart(6)} | ${String(r.Hard).padStart(4)} | ${String(r.Easy + r.Medium + r.Hard).padStart(5)}`);
  }
  if (report.warnings.length > 0) {
    console.warn(`\nWarnings (${report.warnings.length}):`);
    report.warnings.forEach((w) => console.warn("  -", w));
  }
  if (!report.valid) {
    console.error(`\nFAILED with ${report.errors.length} error(s):`);
    report.errors.forEach((e) => console.error("  x", e));
    process.exit(1);
  }
  console.log("\nPASSED — 0 validation errors.");
}

module.exports = { validateBank, ALLOWED_CATEGORIES, VISUAL_CATEGORIES, ALLOWED_DIFFICULTIES };
