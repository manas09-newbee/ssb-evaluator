/**
 * Rebuilds server/data/oir/{easy,medium,hard}.json, server/data/oir/mocks.json,
 * and server/public/oir_images/*.svg from the verified programmatic generators.
 *
 * Partitioning guarantee:
 *   - 10 curated SSB OIR Mock Tests (mock-1 .. mock-10)
 *   - Exactly 50 questions per mock (30 Verbal/Aptitude + 20 Visual SVGs)
 *   - 500 strictly disjoint question IDs across all 10 mocks (ZERO repeats across mocks)
 *
 * Usage: node server/scripts/buildOirBank.js
 */

const fs = require("fs");
const path = require("path");
const { generateVerbalQuestions, seededShuffle } = require("./oir/verbalQuestions");
const { generateExpandedVerbalQuestions } = require("./oir/aptitudeAndExpandedQuestions");
const { generateVisualQuestions } = require("./oir/visualGenerators");
const { generateExpandedVisualQuestions } = require("./oir/visualExpanded");

const dataDir = path.join(__dirname, "../data/oir");
const imgDir = path.join(__dirname, "../public/oir_images");

// Clean previous generated OIR SVGs so no stale assets linger
if (fs.existsSync(imgDir)) {
  for (const f of fs.readdirSync(imgDir)) {
    if (f.endsWith(".svg")) fs.unlinkSync(path.join(imgDir, f));
  }
} else {
  fs.mkdirSync(imgDir, { recursive: true });
}

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const verbal = [...generateVerbalQuestions(), ...generateExpandedVerbalQuestions()];
const visual = [...generateVisualQuestions(imgDir), ...generateExpandedVisualQuestions(imgDir)];
const all = [...verbal, ...visual];

const byDifficulty = { Easy: [], Medium: [], Hard: [] };
for (const q of all) {
  if (!byDifficulty[q.difficulty]) {
    throw new Error(`Unexpected difficulty '${q.difficulty}' for ${q.id}`);
  }
  byDifficulty[q.difficulty].push(q);
}

/**
 * Interleave questions round-robin by category so every slice taken for a mock
 * has broad category diversity rather than clumping a single topic together.
 */
function interleaveByCategory(items, seed) {
  const groups = new Map();
  for (const q of items) {
    if (!groups.has(q.category)) groups.set(q.category, []);
    groups.get(q.category).push(q);
  }
  const catNames = seededShuffle(Array.from(groups.keys()).sort(), seed);
  const queues = catNames.map((cat, idx) => seededShuffle(groups.get(cat), seed + idx * 31));
  const out = [];
  let added = true;
  while (added) {
    added = false;
    for (const qList of queues) {
      if (qList.length > 0) {
        out.push(qList.shift());
        added = true;
      }
    }
  }
  return out;
}

const pools = {
  verbal: {
    Easy: interleaveByCategory(verbal.filter((q) => q.difficulty === "Easy"), 901),
    Medium: interleaveByCategory(verbal.filter((q) => q.difficulty === "Medium"), 902),
    Hard: interleaveByCategory(verbal.filter((q) => q.difficulty === "Hard"), 903),
  },
  visual: {
    Easy: interleaveByCategory(visual.filter((q) => q.difficulty === "Easy"), 911),
    Medium: interleaveByCategory(visual.filter((q) => q.difficulty === "Medium"), 912),
    Hard: interleaveByCategory(visual.filter((q) => q.difficulty === "Hard"), 913),
  },
};

const MOCK_SPECS = [
  { number: 1, title: "OIR Mock 1", subtitle: "Foundation Drill A", level: "Foundation", durationMinutes: 25, v: { Easy: 18, Medium: 9, Hard: 3 }, vis: { Easy: 12, Medium: 6, Hard: 2 } },
  { number: 2, title: "OIR Mock 2", subtitle: "Foundation Drill B", level: "Foundation", durationMinutes: 25, v: { Easy: 18, Medium: 9, Hard: 3 }, vis: { Easy: 12, Medium: 6, Hard: 2 } },
  { number: 3, title: "OIR Mock 3", subtitle: "Foundation Speed Set", level: "Foundation", durationMinutes: 25, v: { Easy: 18, Medium: 9, Hard: 3 }, vis: { Easy: 12, Medium: 6, Hard: 2 } },
  { number: 4, title: "OIR Mock 4", subtitle: "SSB Standard Set A", level: "SSB Standard", durationMinutes: 25, v: { Easy: 9, Medium: 14, Hard: 7 }, vis: { Easy: 6, Medium: 8, Hard: 6 } },
  { number: 5, title: "OIR Mock 5", subtitle: "SSB Standard Set B", level: "SSB Standard", durationMinutes: 25, v: { Easy: 9, Medium: 14, Hard: 7 }, vis: { Easy: 6, Medium: 8, Hard: 6 } },
  { number: 6, title: "OIR Mock 6", subtitle: "SSB Standard Set C", level: "SSB Standard", durationMinutes: 25, v: { Easy: 9, Medium: 14, Hard: 7 }, vis: { Easy: 6, Medium: 8, Hard: 6 } },
  { number: 7, title: "OIR Mock 7", subtitle: "SSB Standard Set D", level: "SSB Standard", durationMinutes: 25, v: { Easy: 9, Medium: 14, Hard: 7 }, vis: { Easy: 6, Medium: 8, Hard: 6 } },
  { number: 8, title: "OIR Mock 8", subtitle: "Board Challenge A", level: "Board Challenge", durationMinutes: 25, v: { Easy: 3, Medium: 9, Hard: 18 }, vis: { Easy: 2, Medium: 6, Hard: 12 } },
  { number: 9, title: "OIR Mock 9", subtitle: "Board Challenge B", level: "Board Challenge", durationMinutes: 25, v: { Easy: 3, Medium: 9, Hard: 18 }, vis: { Easy: 2, Medium: 6, Hard: 12 } },
  { number: 10, title: "OIR Mock 10", subtitle: "Final Screening Simulation", level: "Board Challenge", durationMinutes: 25, v: { Easy: 3, Medium: 9, Hard: 18 }, vis: { Easy: 2, Medium: 6, Hard: 12 } },
];

const take = (poolArr, count, label) => {
  if (poolArr.length < count) {
    throw new Error(`Insufficient questions in pool ${label}: needed ${count}, available ${poolArr.length}`);
  }
  return poolArr.splice(0, count);
};

const mocks = MOCK_SPECS.map((spec) => {
  const pickedVerbal = [
    ...take(pools.verbal.Easy, spec.v.Easy, `verbal.Easy for mock-${spec.number}`),
    ...take(pools.verbal.Medium, spec.v.Medium, `verbal.Medium for mock-${spec.number}`),
    ...take(pools.verbal.Hard, spec.v.Hard, `verbal.Hard for mock-${spec.number}`),
  ];
  const pickedVisual = [
    ...take(pools.visual.Easy, spec.vis.Easy, `visual.Easy for mock-${spec.number}`),
    ...take(pools.visual.Medium, spec.vis.Medium, `visual.Medium for mock-${spec.number}`),
    ...take(pools.visual.Hard, spec.vis.Hard, `visual.Hard for mock-${spec.number}`),
  ];

  // Shuffle within each mock so verbal, numerical, and visual questions appear in a natural mixed order
  const combined = seededShuffle([...pickedVerbal, ...pickedVisual], 5000 + spec.number * 73);
  const difficultyMix = {
    Easy: spec.v.Easy + spec.vis.Easy,
    Medium: spec.v.Medium + spec.vis.Medium,
    Hard: spec.v.Hard + spec.vis.Hard,
  };

  return {
    id: `mock-${spec.number}`,
    number: spec.number,
    title: spec.title,
    subtitle: spec.subtitle,
    level: spec.level,
    questionCount: combined.length,
    durationMinutes: spec.durationMinutes,
    durationSeconds: spec.durationMinutes * 60,
    verbalCount: pickedVerbal.length,
    visualCount: pickedVisual.length,
    difficultyMix,
    questionIds: combined.map((q) => q.id),
  };
});

fs.writeFileSync(path.join(dataDir, "easy.json"), JSON.stringify(byDifficulty.Easy, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(dataDir, "medium.json"), JSON.stringify(byDifficulty.Medium, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(dataDir, "hard.json"), JSON.stringify(byDifficulty.Hard, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(dataDir, "mocks.json"), JSON.stringify({ mocks }, null, 2) + "\n", "utf8");

console.log(
  `Built OIR bank: Easy=${byDifficulty.Easy.length}, Medium=${byDifficulty.Medium.length}, Hard=${byDifficulty.Hard.length}, Total=${all.length}, SVGs=${fs.readdirSync(imgDir).length}, Mocks=${mocks.length} (${mocks.reduce((s, m) => s + m.questionCount, 0)} unique mock slots)`
);
