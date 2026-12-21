/**
 * Rebuilds server/data/oir/{easy,medium,hard}.json and server/public/oir_images/*.svg
 * from the verified programmatic generators in ./oir/verbalQuestions.js and ./oir/visualGenerators.js.
 *
 * Usage: node server/scripts/buildOirBank.js
 */

const fs = require("fs");
const path = require("path");
const { generateVerbalQuestions } = require("./oir/verbalQuestions");
const { generateVisualQuestions } = require("./oir/visualGenerators");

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

const verbal = generateVerbalQuestions();
const visual = generateVisualQuestions(imgDir);
const all = [...verbal, ...visual];

const byDifficulty = { Easy: [], Medium: [], Hard: [] };
for (const q of all) {
  if (!byDifficulty[q.difficulty]) {
    throw new Error(`Unexpected difficulty '${q.difficulty}' for ${q.id}`);
  }
  byDifficulty[q.difficulty].push(q);
}

fs.writeFileSync(path.join(dataDir, "easy.json"), JSON.stringify(byDifficulty.Easy, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(dataDir, "medium.json"), JSON.stringify(byDifficulty.Medium, null, 2) + "\n", "utf8");
fs.writeFileSync(path.join(dataDir, "hard.json"), JSON.stringify(byDifficulty.Hard, null, 2) + "\n", "utf8");

console.log(
  `Built OIR bank: Easy=${byDifficulty.Easy.length}, Medium=${byDifficulty.Medium.length}, Hard=${byDifficulty.Hard.length}, Total=${all.length}, SVGs=${fs.readdirSync(imgDir).length}`
);
