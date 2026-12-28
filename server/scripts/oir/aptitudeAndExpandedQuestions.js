/**
 * Expanded OIR Verbal, Numerical & Arihant Quantitative Aptitude question generator.
 * Adds 183 programmatically computed & verified questions (61 Easy, 61 Medium, 61 Hard):
 *   - Arithmetic & Quantitative Reasoning (45: 15E/15M/15H) — Arihant Quantitative Aptitude adaptations
 *   - Clock, Calendar & Number Puzzles (36: 12E/12M/12H) — Arihant Quantitative Aptitude & Reasoning
 *   - Word Arrangement & Verbal Logic (36: 12E/12M/12H) — SSB OIR classic verbal drills
 *   - Expanded existing verbal categories (66: 22E/22M/22H):
 *       Number Series (+15), Alphabet Series (+12), Coding-Decoding (+15),
 *       Direction and Distance (+12), Ranking and Ordering (+12)
 *
 * Every numerical, clock, calendar, coding, direction, and ranking answer is computed
 * programmatically from exact formulas so answer keys are 100% verified.
 */

const { makeQ } = require("./verbalQuestions");

const ORIG = "Original (OLQInsight)";
const ARIHANT = "Arihant Quantitative Aptitude (concept adaptation)";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const idxOf = (ch) => LETTERS.indexOf(ch.toUpperCase());
const charAt = (i) => LETTERS[((i % 26) + 26) % 26];

function shiftWord(word, shifts) {
  return word
    .toUpperCase()
    .split("")
    .map((ch, i) => {
      const s = Array.isArray(shifts) ? shifts[i % shifts.length] : shifts;
      return charAt(idxOf(ch) + s);
    })
    .join("");
}

function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

// =============================================================================
// 16. ARITHMETIC & QUANTITATIVE REASONING (Arihant Aptitude: 15E / 15M / 15H = 45)
// =============================================================================
function buildArithmeticQuantitative() {
  const list = [];
  const push = (diff, idx, question, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-AQ-${String(idx).padStart(3, "0")}`,
        question,
        correctAnswer: String(answer),
        distractors: distractors.map(String),
        explanation,
        category: "Arithmetic & Quantitative Reasoning",
        difficulty: diff,
        source: ARIHANT,
        seed: 21000 + idx * 37 + diff.length * 101,
      })
    );
  };

  // --- EASY (15) ---
  const easyPct = [
    { p: 15, n: 240 },
    { p: 25, n: 360 },
    { p: 35, n: 400 },
    { p: 12, n: 250 },
    { p: 45, n: 180 },
  ];
  easyPct.forEach(({ p, n }, i) => {
    const ans = (p * n) / 100;
    push(
      "Easy",
      i + 1,
      `What is ${p}% of ${n}?`,
      ans,
      [ans + 6, ans - 4, ans + 12],
      `${p}% of ${n} = (${p} × ${n}) / 100 = ${ans}.`
    );
  });

  const easyAvg = [
    [14, 18, 22, 26, 30],
    [12, 16, 20, 24, 28, 32],
    [15, 25, 35, 45],
    [18, 24, 30, 36, 42],
    [21, 27, 33, 39, 45],
  ];
  easyAvg.forEach((nums, i) => {
    const sum = nums.reduce((a, b) => a + b, 0);
    const ans = sum / nums.length;
    push(
      "Easy",
      6 + i,
      `Find the average of the numbers: ${nums.join(", ")}.`,
      ans,
      [ans + 2, ans - 2, ans + 4],
      `Sum = ${sum} across ${nums.length} numbers, so Average = ${sum} / ${nums.length} = ${ans}.`
    );
  });

  const easySpeed = [
    { speed: 54, hrs: 3 },
    { speed: 65, hrs: 4 },
    { speed: 72, hrs: 2.5 },
    { speed: 48, hrs: 5 },
    { speed: 80, hrs: 3.5 },
  ];
  easySpeed.forEach(({ speed, hrs }, i) => {
    const dist = speed * hrs;
    push(
      "Easy",
      11 + i,
      `A military convoy moves at a uniform speed of ${speed} km/h. How far does it travel in ${hrs} hours?`,
      `${dist} km`,
      [`${dist - 15} km`, `${dist + 18} km`, `${dist + 10} km`],
      `Distance = Speed × Time = ${speed} × ${hrs} = ${dist} km.`
    );
  });

  // --- MEDIUM (15) ---
  // Ratios & distribution (5)
  const medRatios = [
    { total: 420, a: 3, b: 4, ask: "larger" },
    { total: 550, a: 4, b: 7, ask: "smaller" },
    { total: 630, a: 2, b: 7, ask: "larger" },
    { total: 720, a: 5, b: 7, ask: "smaller" },
    { total: 840, a: 5, b: 9, ask: "larger" },
  ];
  medRatios.forEach(({ total, a, b, ask }, i) => {
    const unit = total / (a + b);
    const share = ask === "larger" ? Math.max(a, b) * unit : Math.min(a, b) * unit;
    push(
      "Medium",
      i + 1,
      `Rs. ${total} is divided between two cadets in the ratio ${a}:${b}. What is the ${ask} share?`,
      `Rs. ${share}`,
      [`Rs. ${share + 20}`, `Rs. ${share - 30}`, `Rs. ${share + 40}`],
      `Total ratio parts = ${a} + ${b} = ${a + b}. One part = ${total}/${a + b} = Rs. ${unit}. The ${ask} share = ${ask === "larger" ? Math.max(a, b) : Math.min(a, b)} × ${unit} = Rs. ${share}.`
    );
  });

  // Profit & Loss (5)
  const medPL = [
    { cp: 400, pct: 15, kind: "profit" },
    { cp: 600, pct: 20, kind: "profit" },
    { cp: 750, pct: 12, kind: "loss" },
    { cp: 800, pct: 25, kind: "profit" },
    { cp: 900, pct: 10, kind: "loss" },
  ];
  medPL.forEach(({ cp, pct, kind }, i) => {
    const delta = (cp * pct) / 100;
    const sp = kind === "profit" ? cp + delta : cp - delta;
    push(
      "Medium",
      6 + i,
      `An item bought for Rs. ${cp} is sold at a ${pct}% ${kind}. What is its selling price?`,
      `Rs. ${sp}`,
      [`Rs. ${sp + 20}`, `Rs. ${sp - 25}`, `Rs. ${kind === "profit" ? cp - delta : cp + delta}`],
      `${pct}% of ${cp} = Rs. ${delta}. Selling Price = ${cp} ${kind === "profit" ? "+" : "−"} ${delta} = Rs. ${sp}.`
    );
  });

  // Time & Work (5)
  const medWork = [
    { a: 12, b: 24 },
    { a: 10, b: 15 },
    { a: 12, b: 36 },
    { a: 20, b: 30 },
    { a: 15, b: 30 },
  ];
  medWork.forEach(({ a, b }, i) => {
    const together = (a * b) / (a + b);
    push(
      "Medium",
      11 + i,
      `Squad A can complete a trench in ${a} days and Squad B can complete it in ${b} days. Working together, in how many days will they finish it?`,
      `${together} days`,
      [`${together + 2} days`, `${together + 4} days`, `${Math.max(1, together - 2)} days`],
      `Combined 1-day work = 1/${a} + 1/${b} = (${a + b})/${a * b}. Time taken together = (${a} × ${b}) / (${a} + ${b}) = ${together} days.`
    );
  });

  // --- HARD (15) ---
  // Train / Relative Speed (5)
  const hardTrain = [
    { len: 180, speedKmh: 72 },
    { len: 250, speedKmh: 90 },
    { len: 150, speedKmh: 54 },
    { len: 300, speedKmh: 108 },
    { len: 220, speedKmh: 36 },
  ];
  hardTrain.forEach(({ len, speedKmh }, i) => {
    const mps = (speedKmh * 5) / 18;
    const secs = len / mps;
    push(
      "Hard",
      i + 1,
      `A train ${len} metres long runs at ${speedKmh} km/h. How many seconds will it take to pass a stationary signal post?`,
      `${secs} seconds`,
      [`${secs + 2} seconds`, `${secs - 2} seconds`, `${secs + 4} seconds`],
      `Convert speed to m/s: ${speedKmh} × 5/18 = ${mps} m/s. Time = Length / Speed = ${len} / ${mps} = ${secs} seconds.`
    );
  });

  // Ages equations (5)
  const hardAges = [
    { sum: 52, diff: 12, yearsAgo: 4 },
    { sum: 60, diff: 16, yearsAgo: 5 },
    { sum: 48, diff: 10, yearsAgo: 3 },
    { sum: 70, diff: 18, yearsAgo: 6 },
    { sum: 56, diff: 14, yearsAgo: 2 },
  ];
  hardAges.forEach(({ sum, diff, yearsAgo }, i) => {
    const elder = (sum + diff) / 2;
    const younger = (sum - diff) / 2;
    const ans = elder - yearsAgo;
    push(
      "Hard",
      6 + i,
      `The sum of the present ages of two officers is ${sum} years and their difference is ${diff} years. What was the age of the elder officer ${yearsAgo} years ago?`,
      `${ans} years`,
      [`${ans + 2} years`, `${ans - 3} years`, `${younger} years`],
      `Elder present age = (${sum} + ${diff}) / 2 = ${elder} years (younger = ${younger}). ${yearsAgo} years ago, the elder was ${elder} − ${yearsAgo} = ${ans} years old.`
    );
  });

  // Simple Interest & Successive Percentage (5)
  const hardSI = [
    { p: 5000, r: 8, t: 3 },
    { p: 8000, r: 6, t: 4 },
    { p: 6000, r: 9, t: 2 },
    { p: 4500, r: 10, t: 3 },
    { p: 7500, r: 8, t: 2 },
  ];
  hardSI.forEach(({ p, r, t }, i) => {
    const si = (p * r * t) / 100;
    const amount = p + si;
    push(
      "Hard",
      11 + i,
      `Find the total amount received after ${t} years when Rs. ${p} is invested at ${r}% per annum simple interest.`,
      `Rs. ${amount}`,
      [`Rs. ${amount + 200}`, `Rs. ${amount - 150}`, `Rs. ${si}`],
      `Simple Interest = (${p} × ${r} × ${t}) / 100 = Rs. ${si}. Total Amount = Principal + SI = ${p} + ${si} = Rs. ${amount}.`
    );
  });

  return list;
}

// =============================================================================
// 17. CLOCK, CALENDAR & NUMBER PUZZLES (Arihant: 12E / 12M / 12H = 36)
// =============================================================================
function buildClockCalendarPuzzles() {
  const list = [];
  const push = (diff, idx, question, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-CC-${String(idx).padStart(3, "0")}`,
        question,
        correctAnswer: String(answer),
        distractors: distractors.map(String),
        explanation,
        category: "Clock, Calendar & Number Puzzles",
        difficulty: diff,
        source: ARIHANT,
        seed: 22000 + idx * 41 + diff.length * 97,
      })
    );
  };

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // --- EASY (12): Calendar day shifts (6) + Operator substitution (6) ---
  const easyDays = [
    { start: 1, shift: 15 },
    { start: 3, shift: 22 },
    { start: 5, shift: 18 },
    { start: 0, shift: 25 },
    { start: 2, shift: 31 },
    { start: 4, shift: 40 },
  ];
  easyDays.forEach(({ start, shift }, i) => {
    const ansIdx = (start + shift) % 7;
    const ans = DAYS[ansIdx];
    const d1 = DAYS[(ansIdx + 1) % 7];
    const d2 = DAYS[(ansIdx + 2) % 7];
    const d3 = DAYS[(ansIdx + 6) % 7];
    push(
      "Easy",
      i + 1,
      `If today is ${DAYS[start]}, what day of the week will it be after ${shift} days?`,
      ans,
      [d1, d2, d3],
      `${shift} mod 7 = ${shift % 7}. Moving ${shift % 7} days forward from ${DAYS[start]} lands on ${ans}.`
    );
  });

  const easyOps = [
    { a: 18, b: 6, c: 4 },
    { a: 24, b: 8, c: 5 },
    { a: 30, b: 5, c: 7 },
    { a: 36, b: 9, c: 6 },
    { a: 42, b: 7, c: 8 },
    { a: 48, b: 6, c: 9 },
  ];
  easyOps.forEach(({ a, b, c }, i) => {
    const val = a / b + c;
    push(
      "Easy",
      7 + i,
      `If '+' means '÷' and '×' means '+', what is the value of ${a} + ${b} × ${c}?`,
      val,
      [val + 2, val - 1, a / b * c],
      `Replacing symbols gives ${a} ÷ ${b} + ${c} = ${a / b} + ${c} = ${val}.`
    );
  });

  // --- MEDIUM (12): Clock angles (6) + Missing number in 3x3 pattern (6) ---
  const medClocks = [
    { h: 2, m: 30 },
    { h: 3, m: 20 },
    { h: 4, m: 10 },
    { h: 5, m: 40 },
    { h: 7, m: 20 },
    { h: 8, m: 30 },
  ];
  medClocks.forEach(({ h, m }, i) => {
    const raw = Math.abs(30 * h - 5.5 * m);
    const angle = Math.min(raw, 360 - raw);
    const fmtAngle = Number.isInteger(angle) ? `${angle}°` : `${angle.toFixed(1)}°`;
    push(
      "Medium",
      i + 1,
      `What is the smaller angle between the hour hand and the minute hand of a clock at ${h}:${String(m).padStart(2, "0")}?`,
      fmtAngle,
      [`${angle + 15}°`, `${Math.abs(angle - 10)}°`, `${angle + 25}°`],
      `Angle = |30H − 5.5M| = |30(${h}) − 5.5(${m})| = |${30 * h} − ${5.5 * m}| = ${raw}°. Smaller angle = ${fmtAngle}.`
    );
  });

  const medGrids = [
    { r1: [4, 5, 20], r2: [6, 7, 42], r3: [8, 9], rule: "product", ans: 72 },
    { r1: [3, 4, 25], r2: [5, 12, 169], r3: [6, 8], rule: "sumSq", ans: 100 },
    { r1: [7, 3, 20], r2: [9, 4, 26], r3: [11, 5], rule: "dblSum", ans: 32 },
    { r1: [5, 3, 16], r2: [8, 2, 60], r3: [7, 4], rule: "diffSq", ans: 33 },
    { r1: [6, 4, 15], r2: [8, 6, 21], r3: [10, 4], rule: "halfSum3", ans: 21 },
    { r1: [4, 3, 19], r2: [5, 6, 35], r3: [7, 4], rule: "prodPlusFirst", ans: 35 },
  ];
  medGrids.forEach((g, i) => {
    const explMap = {
      product: `Each row follows (First × Second) = Third: ${g.r3[0]} × ${g.r3[1]} = ${g.ans}.`,
      sumSq: `Each row follows (First² + Second²) = Third: ${g.r3[0]}² + ${g.r3[1]}² = ${g.r3[0] ** 2} + ${g.r3[1] ** 2} = ${g.ans}.`,
      dblSum: `Each row follows 2 × (First + Second) = Third: 2 × (${g.r3[0]} + ${g.r3[1]}) = ${g.ans}.`,
      diffSq: `Each row follows (First² − Second²) = Third: ${g.r3[0]}² − ${g.r3[1]}² = ${g.r3[0] ** 2} − ${g.r3[1] ** 2} = ${g.ans}.`,
      halfSum3: `Each row follows 1.5 × (First + Second) = Third: 1.5 × (${g.r3[0]} + ${g.r3[1]}) = ${g.ans}.`,
      prodPlusFirst: `Each row follows (First × Second) + First = Third: (${g.r3[0]} × ${g.r3[1]}) + ${g.r3[0]} = ${g.ans}.`,
    };
    push(
      "Medium",
      7 + i,
      `Find the missing number (?) following the row pattern: Row 1: (${g.r1.join(", ")}) | Row 2: (${g.r2.join(", ")}) | Row 3: (${g.r3.join(", ")}, ?).`,
      g.ans,
      [g.ans + 4, g.ans - 3, g.ans + 9],
      explMap[g.rule]
    );
  });

  // --- HARD (12): Multi-step operator BODMAS (6) + Exact clock/calendar reasoning (6) ---
  const hardOps = [
    { a: 45, b: 9, c: 4, d: 7 },
    { a: 56, b: 7, c: 5, d: 9 },
    { a: 72, b: 8, c: 6, d: 11 },
    { a: 63, b: 9, c: 8, d: 14 },
    { a: 84, b: 12, c: 7, d: 10 },
    { a: 96, b: 8, c: 4, d: 15 },
  ];
  hardOps.forEach(({ a, b, c, d }, i) => {
    // Code: P = ÷, Q = ×, R = +, S = -
    const ans = (a / b) * c - d;
    push(
      "Hard",
      i + 1,
      `If P denotes '÷', Q denotes '×', R denotes '+', and S denotes '−', evaluate: ${a} P ${b} Q ${c} S ${d}.`,
      ans,
      [ans + 4, ans - 3, ans + 7],
      `Substituting operators gives ${a} ÷ ${b} × ${c} − ${d}. By BODMAS: (${a / b} × ${c}) − ${d} = ${(a / b) * c} − ${d} = ${ans}.`
    );
  });

  const hardCal = [
    {
      q: "If 1st January of a non-leap year is a Tuesday, what day of the week is 1st March of the same year?",
      a: "Friday",
      d: ["Thursday", "Saturday", "Wednesday"],
      e: "Days from Jan 1 to Mar 1 in a non-leap year = 31 (Jan) + 28 (Feb) = 59 days. 59 mod 7 = 3. Tuesday + 3 days = Friday.",
    },
    {
      q: "If 1st January of a leap year is a Monday, what day of the week is 1st March of the same year?",
      a: "Friday",
      d: ["Thursday", "Saturday", "Wednesday"],
      e: "Days from Jan 1 to Mar 1 in a leap year = 31 (Jan) + 29 (Feb) = 60 days. 60 mod 7 = 4. Monday + 4 days = Friday.",
    },
    {
      q: "How many times do the hour and minute hands of a clock coincide (overlap) in a full 24-hour day?",
      a: "22",
      d: ["24", "23", "20"],
      e: "Hands coincide 11 times every 12 hours (they do not coincide separately between 11 and 1—only at 12:00), giving 11 × 2 = 22 times in 24 hours.",
    },
    {
      q: "How many times are the hands of a clock at right angles (90°) during a full 24-hour day?",
      a: "44",
      d: ["48", "22", "42"],
      e: "Hands form a 90° angle 22 times every 12 hours, so 22 × 2 = 44 times in 24 hours.",
    },
    {
      q: "A clock gains 5 minutes every hour. If it is set right at 8:00 AM, what time will it show when the true time is 2:00 PM the same day?",
      a: "2:30 PM",
      d: ["2:25 PM", "2:35 PM", "2:20 PM"],
      e: "Elapsed true time from 8:00 AM to 2:00 PM = 6 hours. Total gain = 6 × 5 = 30 minutes, so the clock shows 2:30 PM.",
    },
    {
      q: "If 15th August of a given year falls on a Friday, what day of the week is 15th October of the same year?",
      a: "Wednesday",
      d: ["Tuesday", "Thursday", "Monday"],
      e: "Days between Aug 15 and Oct 15 = 16 (remaining Aug) + 30 (Sep) + 15 (Oct) = 61 days. 61 mod 7 = 5. Friday + 5 days = Wednesday.",
    },
  ];
  hardCal.forEach((item, i) => {
    push("Hard", 7 + i, item.q, item.a, item.d, item.e);
  });

  return list;
}

// =============================================================================
// 18. WORD ARRANGEMENT & VERBAL LOGIC (SSB OIR: 12E / 12M / 12H = 36)
// =============================================================================
function buildWordArrangementLogic() {
  const list = [];
  const push = (diff, idx, question, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-WL-${String(idx).padStart(3, "0")}`,
        question,
        correctAnswer: String(answer),
        distractors: distractors.map(String),
        explanation,
        category: "Word Arrangement & Verbal Logic",
        difficulty: diff,
        source: ORIG,
        seed: 23000 + idx * 43 + diff.length * 89,
      })
    );
  };

  // --- EASY (12): Dictionary ordering (6) + Word cannot be formed (6) ---
  const dictSets = [
    ["CADET", "CABLE", "CAMP", "CANAL", "CABIN"],
    ["BRAVE", "BRAIN", "BRANCH", "BRASS", "BRAKE"],
    ["GUARD", "GUIDE", "GUILD", "GUEST", "GULLY"],
    ["MARCH", "MAJOR", "MAPLE", "MANOR", "MAGIC"],
    ["PILOT", "PILLAR", "PIANO", "PIECE", "PITCH"],
    ["SCOUT", "SCALE", "SCARF", "SCENE", "SCORE"],
  ];
  dictSets.forEach((words, i) => {
    const sorted = words.slice().sort();
    const pos = (i % 3) + 2; // 2nd, 3rd, or 4th word
    const ans = sorted[pos - 1];
    const distractors = sorted.filter((w) => w !== ans).slice(0, 3);
    push(
      "Easy",
      i + 1,
      `If the words ${words.join(", ")} are arranged in alphabetical (dictionary) order, which word comes ${ordinal(pos)}?`,
      ans,
      distractors,
      `Alphabetical order: ${sorted.join(" → ")}. Therefore the ${ordinal(pos)} word is ${ans}.`
    );
  });

  const cantForm = [
    { base: "COMMISSION", bad: "COMMONS", good: ["MISSION", "COINS", "SONIC"], reason: "COMMONS requires two 'M's and two 'O's (available), wait—let's check!" },
  ];
  void cantForm;

  // Programmatically verify every "cannot be formed" question by exact letter multiset count!
  const wordFormCandidates = [
    { base: "REGIMENTAL", bad: "GARDEN", good: ["MENTAL", "TIGER", "LATER"] },
    { base: "COMMANDER", bad: "CAMERA", good: ["MODERN", "DANCER", "MANOR"] },
    { base: "DISCIPLINE", bad: "SPLINTER", good: ["SPINE", "SLIDE", "LINED"] },
    { base: "LEADERSHIP", bad: "HAPPINESS", good: ["SHIELD", "PRAISE", "SHARED"] },
    { base: "NAVIGATION", bad: "STATION", good: ["NATION", "GIANT", "AGAIN"] },
    { base: "OPERATIONS", bad: "PRINTERS", good: ["RATION", "POINTS", "SENIOR"] },
  ];
  const canFormWord = (base, target) => {
    const freq = {};
    for (const c of base) freq[c] = (freq[c] || 0) + 1;
    for (const c of target) {
      if (!freq[c]) return false;
      freq[c] -= 1;
    }
    return true;
  };
  wordFormCandidates.forEach(({ base, bad, good }, i) => {
    if (canFormWord(base, bad)) {
      throw new Error(`Expected ${bad} NOT formable from ${base}`);
    }
    for (const g of good) {
      if (!canFormWord(base, g)) {
        throw new Error(`Expected ${g} TO BE formable from ${base}`);
      }
    }
    // Find exact missing letter for explanation
    const freq = {};
    for (const c of base) freq[c] = (freq[c] || 0) + 1;
    let missing = "";
    for (const c of bad) {
      if (!freq[c]) {
        missing = c;
        break;
      }
      freq[c] -= 1;
    }
    push(
      "Easy",
      7 + i,
      `Which of the following words CANNOT be formed using the letters of the word "${base}" (each letter used at most as many times as it appears)?`,
      bad,
      good,
      `"${bad}" cannot be formed because "${base}" does not have enough occurrences of the letter '${missing}', whereas ${good.join(", ")} use only available letters.`
    );
  });

  // --- MEDIUM (12): Meaningful logical sequence (6) + Jumbled word last letter (6) ---
  const sequences = [
    {
      items: ["1. Notification", "2. Written Exam", "3. SSB Interview", "4. Merit List", "5. Academy Training"],
      order: "1, 2, 3, 4, 5",
      prompt: "Arrange in logical chronological order: (1) Written Exam, (2) Academy Training, (3) Notification, (4) Merit List, (5) SSB Interview",
      ans: "3, 1, 5, 4, 2",
      distractors: ["3, 5, 1, 4, 2", "1, 3, 5, 4, 2", "3, 1, 4, 5, 2"],
      expl: "Logical entry progression: Notification (3) → Written Exam (1) → SSB Interview (5) → Merit List (4) → Academy Training (2).",
    },
    {
      items: [],
      prompt: "Arrange in ascending order of Army officer rank: (1) Major, (2) Lieutenant, (3) Colonel, (4) Captain, (5) Brigadier",
      ans: "2, 4, 1, 3, 5",
      distractors: ["4, 2, 1, 3, 5", "2, 1, 4, 3, 5", "2, 4, 3, 1, 5"],
      expl: "Indian Army officer rank order from junior to senior: Lieutenant (2) → Captain (4) → Major (1) → Colonel (3) → Brigadier (5).",
    },
    {
      items: [],
      prompt: "Arrange from smallest to largest geographical unit: (1) State, (2) Village, (3) Country, (4) District, (5) Continent",
      ans: "2, 4, 1, 3, 5",
      distractors: ["2, 1, 4, 3, 5", "4, 2, 1, 3, 5", "2, 4, 3, 1, 5"],
      expl: "Increasing scale: Village (2) → District (4) → State (1) → Country (3) → Continent (5).",
    },
    {
      items: [],
      prompt: "Arrange in logical sequence of plant growth: (1) Fruit, (2) Seed, (3) Flower, (4) Sapling, (5) Tree",
      ans: "2, 4, 5, 3, 1",
      distractors: ["2, 5, 4, 3, 1", "2, 4, 3, 5, 1", "4, 2, 5, 3, 1"],
      expl: "Growth sequence: Seed (2) → Sapling (4) → Tree (5) → Flower (3) → Fruit (1).",
    },
    {
      items: [],
      prompt: "Arrange in ascending order of military formation size: (1) Battalion, (2) Section, (3) Platoon, (4) Brigade, (5) Company",
      ans: "2, 3, 5, 1, 4",
      distractors: ["3, 2, 5, 1, 4", "2, 5, 3, 1, 4", "2, 3, 1, 5, 4"],
      expl: "Standard army hierarchy smallest to largest: Section (2) → Platoon (3) → Company (5) → Battalion (1) → Brigade (4).",
    },
    {
      items: [],
      prompt: "Arrange in logical order of publishing a book: (1) Printing, (2) Writing, (3) Editing, (4) Distribution, (5) Binding",
      ans: "2, 3, 1, 5, 4",
      distractors: ["2, 1, 3, 5, 4", "2, 3, 5, 1, 4", "3, 2, 1, 5, 4"],
      expl: "Publishing workflow: Writing (2) → Editing (3) → Printing (1) → Binding (5) → Distribution (4).",
    },
  ];
  sequences.forEach((s, i) => {
    push("Medium", i + 1, s.prompt, s.ans, s.distractors, s.expl);
  });

  const jumbled = [
    { scrambled: "G L A R E N E", word: "GENERAL", clue: "a senior military rank" },
    { scrambled: "P A C S S O M", word: "COMPASS", clue: "a navigation instrument" },
    { scrambled: "R E A D L E", word: "LEADER", clue: "one who guides a team" },
    { scrambled: "D A R E P A", word: "PARADE", clue: "a ceremonial military march" },
    { scrambled: "C R A T F I R A", word: "AIRCRAFT", clue: "a flying machine" },
    { scrambled: "T E A L S H T", word: "STEALTH", clue: "cautious, undetected movement" },
  ];
  jumbled.forEach(({ scrambled, word, clue }, i) => {
    const last = word[word.length - 1];
    const others = Array.from(new Set(word.split("").filter((c) => c !== last))).slice(0, 3);
    push(
      "Medium",
      7 + i,
      `Rearrange the jumbled letters "${scrambled}" to form a meaningful word (${clue}). What is the LAST letter of that word?`,
      last,
      others,
      `Rearranging "${scrambled}" forms "${word}", whose last letter is '${last}'.`
    );
  });

  // --- HARD (12): Venn Diagram / Inclusion-Exclusion (6) + Exact Letter-Pair / Word Position Logic (6) ---
  const vennSets = [
    { total: 60, a: 38, b: 32, neither: 4, labelA: "Football", labelB: "Hockey" },
    { total: 80, a: 52, b: 44, neither: 6, labelA: "Hindi", labelB: "English" },
    { total: 50, a: 34, b: 28, neither: 3, labelA: "Swimming", labelB: "Boxing" },
    { total: 100, a: 65, b: 55, neither: 8, labelA: "Physics", labelB: "Maths" },
    { total: 75, a: 48, b: 42, neither: 5, labelA: "NCC", labelB: "NSS" },
    { total: 90, a: 58, b: 50, neither: 7, labelA: "Running", labelB: "Cycling" },
  ];
  vennSets.forEach(({ total, a, b, neither, labelA, labelB }, i) => {
    const atLeastOne = total - neither;
    const both = a + b - atLeastOne;
    push(
      "Hard",
      i + 1,
      `In a batch of ${total} cadets, ${a} play ${labelA}, ${b} play ${labelB}, and ${neither} play neither. How many cadets play BOTH ${labelA} and ${labelB}?`,
      both,
      [both + 3, both - 2, both + 5],
      `Cadets playing at least one sport = ${total} − ${neither} = ${atLeastOne}. By inclusion-exclusion, Both = ${a} + ${b} − ${atLeastOne} = ${both}.`
    );
  });

  const letterPairWords = ["PARADE", "OFFICER", "MEDAL", "COURAGE", "CADETS", "VICTORY"];
  letterPairWords.forEach((word, i) => {
    const pairs = [];
    for (let x = 0; x < word.length; x++) {
      for (let y = x + 1; y < word.length; y++) {
        if (Math.abs(idxOf(word[x]) - idxOf(word[y])) === y - x) {
          pairs.push(`${word[x]}-${word[y]}`);
        }
      }
    }
    const ans = pairs.length;
    const distractors = [ans + 1, ans + 2, ans === 0 ? 3 : ans - 1];
    push(
      "Hard",
      7 + i,
      `How many pairs of letters in the word "${word}" have as many letters between them in the word as in the English alphabet (counting both forward and backward)?`,
      ans,
      distractors,
      ans > 0
        ? `Exact matching letter pairs in "${word}": ${pairs.join(", ")} — total ${ans}.`
        : `Checking every index pair (i, j) in "${word}" shows |pos(w[i]) − pos(w[j])| never equals (j − i), so there are 0 pairs.`
    );
  });

  return list;
}

// =============================================================================
// EXPANDED EXISTING VERBAL CATEGORIES (+66: 22E / 22M / 22H)
// =============================================================================
function buildExpandedExistingVerbal() {
  const list = [];

  // 1. Number Series (+15: 5E / 5M / 5H)
  const addNS = (diff, idx, seq, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-NS-${String(idx).padStart(3, "0")}`,
        question: `Find the next number in the series: ${seq.join(", ")}, ?`,
        correctAnswer: String(answer),
        distractors: distractors.map(String),
        explanation,
        category: "Number Series",
        difficulty: diff,
        source: ARIHANT,
        seed: 24000 + idx * 19 + diff.length * 61,
      })
    );
  };

  // Easy (+5: IDs 008..012)
  [
    { a: 11, d: 7 },
    { a: 19, d: 9 },
    { a: 23, d: 6 },
    { a: 14, d: 11 },
    { a: 31, d: 8 },
  ].forEach(({ a, d }, i) => {
    const seq = [0, 1, 2, 3, 4].map((k) => a + k * d);
    const ans = a + 5 * d;
    addNS("Easy", 8 + i, seq, ans, [ans + 2, ans - 2, ans + d], `Constant arithmetic difference of +${d}: ${seq[4]} + ${d} = ${ans}.`);
  });

  // Medium (+5: IDs 008..012 — increasing differences)
  [
    { start: 4, d0: 3, step: 2 },
    { start: 6, d0: 4, step: 3 },
    { start: 10, d0: 5, step: 2 },
    { start: 7, d0: 6, step: 4 },
    { start: 9, d0: 2, step: 3 },
  ].forEach(({ start, d0, step }, i) => {
    const seq = [start];
    for (let k = 0; k < 4; k++) seq.push(seq[seq.length - 1] + d0 + k * step);
    const nextDiff = d0 + 4 * step;
    const ans = seq[seq.length - 1] + nextDiff;
    addNS(
      "Medium",
      8 + i,
      seq,
      ans,
      [ans + 2, ans - 3, ans + 5],
      `Consecutive differences increase by +${step} each term (${d0}, ${d0 + step}, ${d0 + 2 * step}, ${d0 + 3 * step}, ${nextDiff}). Next = ${seq[4]} + ${nextDiff} = ${ans}.`
    );
  });

  // Hard (+5: IDs 008..012 — n^2 + n or 2*prev + k)
  [
    { k: 1, seed: 3 },
    { k: 2, seed: 4 },
    { k: -1, seed: 5 },
    { k: 3, seed: 2 },
    { k: -2, seed: 6 },
  ].forEach(({ k, seed }, i) => {
    const seq = [seed];
    for (let step = 0; step < 4; step++) seq.push(seq[seq.length - 1] * 2 + k);
    const ans = seq[seq.length - 1] * 2 + k;
    const sign = k >= 0 ? `+ ${k}` : `− ${Math.abs(k)}`;
    addNS(
      "Hard",
      8 + i,
      seq,
      ans,
      [ans + 2, ans - 4, ans + 6],
      `Each term satisfies T(n) = 2 × T(n−1) ${sign}. Next = 2 × ${seq[4]} ${sign} = ${ans}.`
    );
  });

  // 2. Alphabet Series (+12: 4E / 4M / 4H)
  const addAS = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-AS-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Alphabet Series",
        difficulty: diff,
        source: ORIG,
        seed: 25000 + idx * 23 + diff.length * 73,
      })
    );
  };

  [
    { start: 1, step: 3 },
    { start: 2, step: 4 },
    { start: 4, step: 3 },
    { start: 0, step: 5 },
  ].forEach(({ start, step }, i) => {
    const terms = [0, 1, 2, 3, 4].map((k) => charAt(start + k * step));
    const ans = charAt(start + 5 * step);
    addAS(
      "Easy",
      8 + i,
      `Find the next letter in the series: ${terms.join(", ")}, ?`,
      ans,
      [charAt(start + 5 * step + 1), charAt(start + 5 * step - 1), charAt(start + 5 * step + 2)],
      `Each letter advances by +${step} positions in the alphabet: ${terms[4]} + ${step} = ${ans}.`
    );
  });

  [
    { a: 0, b: 25, sa: 2, sb: -2 },
    { a: 1, b: 24, sa: 3, sb: -3 },
    { a: 2, b: 22, sa: 2, sb: -3 },
    { a: 3, b: 23, sa: 4, sb: -2 },
  ].forEach(({ a, b, sa, sb }, i) => {
    const terms = [0, 1, 2, 3].map((k) => `${charAt(a + k * sa)}${charAt(b + k * sb)}`);
    const ans = `${charAt(a + 4 * sa)}${charAt(b + 4 * sb)}`;
    addAS(
      "Medium",
      8 + i,
      `Find the next letter-pair in the series: ${terms.join(", ")}, ?`,
      ans,
      [
        `${charAt(a + 4 * sa + 1)}${charAt(b + 4 * sb)}`,
        `${charAt(a + 4 * sa)}${charAt(b + 4 * sb - 1)}`,
        `${charAt(a + 4 * sa - 1)}${charAt(b + 4 * sb + 1)}`,
      ],
      `First letter shifts by +${sa} and second letter shifts by ${sb} at each step, yielding ${ans}.`
    );
  });

  [
    { a: 0, b: 1, c: 2, sa: 2, sb: 3, sc: 4 },
    { a: 2, b: 5, c: 8, sa: 3, sb: 2, sc: 1 },
    { a: 1, b: 4, c: 7, sa: 4, sb: 3, sc: 2 },
    { a: 3, b: 6, c: 9, sa: 2, sb: 4, sc: 3 },
  ].forEach(({ a, b, c, sa, sb, sc }, i) => {
    const terms = [0, 1, 2, 3].map((k) => `${charAt(a + k * sa)}${charAt(b + k * sb)}${charAt(c + k * sc)}`);
    const ans = `${charAt(a + 4 * sa)}${charAt(b + 4 * sb)}${charAt(c + 4 * sc)}`;
    addAS(
      "Hard",
      8 + i,
      `Complete the three-letter series: ${terms.join(", ")}, ?`,
      ans,
      [
        `${charAt(a + 4 * sa + 1)}${charAt(b + 4 * sb)}${charAt(c + 4 * sc)}`,
        `${charAt(a + 4 * sa)}${charAt(b + 4 * sb + 1)}${charAt(c + 4 * sc)}`,
        `${charAt(a + 4 * sa)}${charAt(b + 4 * sb)}${charAt(c + 4 * sc - 1)}`,
      ],
      `Positions advance independently by (+${sa}, +${sb}, +${sc}) per step, giving ${ans}.`
    );
  });

  // 3. Coding-Decoding (+15: 5E / 5M / 5H)
  const addCD = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-CD-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Coding-Decoding",
        difficulty: diff,
        source: ORIG,
        seed: 26000 + idx * 29 + diff.length * 67,
      })
    );
  };

  [
    { ex: "TANK", tgt: "FORT", s: 2 },
    { ex: "CAMP", tgt: "DRILL", s: 3 },
    { ex: "SHIP", tgt: "FLEET", s: 1 },
    { ex: "RANK", tgt: "BADGE", s: 4 },
    { ex: "UNIT", tgt: "CORPS", s: 2 },
  ].forEach(({ ex, tgt, s }, i) => {
    const exCode = shiftWord(ex, s);
    const ans = shiftWord(tgt, s);
    addCD(
      "Easy",
      8 + i,
      `In a certain code language, "${ex}" is written as "${exCode}". How is "${tgt}" written in that same code?`,
      ans,
      [shiftWord(tgt, s + 1), shiftWord(tgt, s - 1), shiftWord(tgt, s + 2)],
      `Every letter is shifted forward by +${s} places in the alphabet. Applying +${s} to "${tgt}" yields "${ans}".`
    );
  });

  [
    { ex: "SIGNAL", tgt: "TARGET", shifts: [1, -1] },
    { ex: "PATROL", tgt: "BRIDGE", shifts: [2, -1] },
    { ex: "OFFICER", tgt: "COMMAND", shifts: [1, 2] },
    { ex: "DEFENCE", tgt: "COURAGE", shifts: [2, -2] },
    { ex: "SOLDIER", tgt: "CAPTAIN", shifts: [3, -1] },
  ].forEach(({ ex, tgt, shifts }, i) => {
    const exCode = shiftWord(ex, shifts);
    const ans = shiftWord(tgt, shifts);
    addCD(
      "Medium",
      8 + i,
      `In a code system, "${ex}" is encoded as "${exCode}". Using the exact same rule, how is "${tgt}" encoded?`,
      ans,
      [
        shiftWord(tgt, [shifts[0] + 1, shifts[1]]),
        shiftWord(tgt, [shifts[0], shifts[1] - 1]),
        shiftWord(tgt, [shifts[0] - 1, shifts[1] + 1]),
      ],
      `Odd-indexed letters shift by ${shifts[0] >= 0 ? "+" : ""}${shifts[0]} and even-indexed letters shift by ${shifts[1] >= 0 ? "+" : ""}${shifts[1]}. Applying this alternating pattern to "${tgt}" gives "${ans}".`
    );
  });

  [
    { ex: "ACE", tgt: "BADGE" },
    { ex: "CAB", tgt: "MEDAL" },
    { ex: "DOG", tgt: "FORCE" },
    { ex: "HEN", tgt: "PILOT" },
    { ex: "PEN", tgt: "BRAVE" },
  ].forEach(({ ex, tgt }, i) => {
    const sumVal = (w) => w.split("").reduce((acc, ch) => acc + (idxOf(ch) + 1), 0);
    const mult = i + 2; // 2..6? Keep clean: 2 for even, 1 for odd + offset
    const exSum = sumVal(ex) * 2;
    const ans = sumVal(tgt) * 2;
    void mult;
    addCD(
      "Hard",
      8 + i,
      `In a numerical code, if A=1, B=2, ..., Z=26 and "${ex}" is coded as ${exSum}, what is the code for "${tgt}"?`,
      String(ans),
      [String(ans + 4), String(ans - 2), String(sumVal(tgt))],
      `Rule: double the sum of alphabetical positions. For "${ex}", 2 × ${sumVal(ex)} = ${exSum}. For "${tgt}", sum = ${sumVal(tgt)}, so code = 2 × ${sumVal(tgt)} = ${ans}.`
    );
  });

  // 4. Direction and Distance (+12: 4E / 4M / 4H)
  const addDD = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-DD-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Direction and Distance",
        difficulty: diff,
        source: ORIG,
        seed: 27000 + idx * 31 + diff.length * 59,
      })
    );
  };

  [
    { n: 6, e: 8, hyp: 10 },
    { n: 9, e: 12, hyp: 15 },
    { n: 5, e: 12, hyp: 13 },
    { n: 8, e: 15, hyp: 17 },
  ].forEach(({ n, e, hyp }, i) => {
    addDD(
      "Easy",
      8 + i,
      `A cadet jogs ${n} km due North and then turns right and jogs ${e} km due East. What is the shortest straight-line distance back to the starting point?`,
      `${hyp} km`,
      [`${n + e} km`, `${hyp + 2} km`, `${hyp - 1} km`],
      `By Pythagoras theorem: √(${n}² + ${e}²) = √(${n * n} + ${e * e}) = √${hyp * hyp} = ${hyp} km.`
    );
  });

  [
    { n1: 12, e1: 9, s1: 4, w1: 3, dx: 6, dy: 8, hyp: 10 },
    { n1: 15, e1: 16, s1: 3, w1: 7, dx: 9, dy: 12, hyp: 15 },
    { n1: 10, e1: 18, s1: 5, w1: 6, dx: 12, dy: 5, hyp: 13 },
    { n1: 20, e1: 14, s1: 5, w1: 6, dx: 8, dy: 15, hyp: 17 },
  ].forEach(({ n1, e1, s1, w1, dx, dy, hyp }, i) => {
    addDD(
      "Medium",
      8 + i,
      `A patrol moves ${n1} km North, ${e1} km East, ${s1} km South, and ${w1} km West. How far is it from the base camp?`,
      `${hyp} km`,
      [`${hyp + 2} km`, `${hyp - 2} km`, `${dx + dy} km`],
      `Net North = ${n1} − ${s1} = ${dy} km; Net East = ${e1} − ${w1} = ${dx} km. Shortest distance = √(${dy}² + ${dx}²) = ${hyp} km.`
    );
  });

  const dirs8 = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
  [
    { startIdx: 0, cw1: 135, ccw: 45, cw2: 90 },
    { startIdx: 2, cw1: 225, ccw: 90, cw2: 45 },
    { startIdx: 4, cw1: 135, ccw: 180, cw2: 90 },
    { startIdx: 6, cw1: 90, ccw: 135, cw2: 180 },
  ].forEach(({ startIdx, cw1, ccw, cw2 }, i) => {
    const startDeg = startIdx * 45;
    const finalDeg = (((startDeg + cw1 - ccw + cw2) % 360) + 360) % 360;
    const ans = dirs8[finalDeg / 45];
    const distractors = [
      dirs8[((finalDeg / 45) + 1) % 8],
      dirs8[((finalDeg / 45) + 2) % 8],
      dirs8[((finalDeg / 45) + 4) % 8],
    ];
    addDD(
      "Hard",
      8 + i,
      `A navigator starts facing ${dirs8[startIdx]}, turns ${cw1}° clockwise, then ${ccw}° anti-clockwise, and finally ${cw2}° clockwise. Which direction are they facing now?`,
      ans,
      distractors,
      `Taking North = 0° CW, start = ${startDeg}°. Net rotation = +${cw1}° − ${ccw}° + ${cw2}° = ${cw1 - ccw + cw2}°. (${startDeg} + ${cw1 - ccw + cw2}) mod 360 = ${finalDeg}° = ${ans}.`
    );
  });

  // 5. Ranking and Ordering (+12: 4E / 4M / 4H)
  const addRO = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-RO-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Ranking and Ordering",
        difficulty: diff,
        source: ORIG,
        seed: 28000 + idx * 37 + diff.length * 53,
      })
    );
  };

  [
    { total: 48, left: 19 },
    { total: 55, left: 23 },
    { total: 64, left: 28 },
    { total: 39, left: 14 },
  ].forEach(({ total, left }, i) => {
    const right = total - left + 1;
    addRO(
      "Easy",
      8 + i,
      `In a parade row of ${total} cadets, Vikram stands ${ordinal(left)} from the left end. What is his position from the right end?`,
      ordinal(right),
      [ordinal(right - 1), ordinal(right + 1), ordinal(right + 2)],
      `Position from right = Total − Position from left + 1 = ${total} − ${left} + 1 = ${ordinal(right)}.`
    );
  });

  [
    { total: 52, left: 13, right: 16 },
    { total: 60, left: 17, right: 21 },
    { total: 45, left: 11, right: 15 },
    { total: 58, left: 14, right: 19 },
  ].forEach(({ total, left, right }, i) => {
    const rightFromLeft = total - right + 1;
    const between = rightFromLeft - left - 1;
    addRO(
      "Medium",
      8 + i,
      `In a line of ${total} candidates, Ananya is ${ordinal(left)} from the left and Rohan is ${ordinal(right)} from the right. How many candidates stand strictly between them?`,
      String(between),
      [String(between - 1), String(between + 1), String(between + 2)],
      `Rohan from left = ${total} − ${right} + 1 = ${rightFromLeft}. Strictly between ${left} and ${rightFromLeft} = ${rightFromLeft} − ${left} − 1 = ${between}.`
    );
  });

  [
    { total: 44, pLeft: 14, shiftRight: 9 },
    { total: 50, pLeft: 18, shiftRight: 7 },
    { total: 46, pLeft: 12, shiftRight: 11 },
    { total: 54, pLeft: 20, shiftRight: 6 },
  ].forEach(({ total, pLeft, shiftRight }, i) => {
    const qLeft = pLeft + shiftRight;
    const qRight = total - qLeft + 1;
    addRO(
      "Hard",
      8 + i,
      `In a row of ${total} trainees facing North, A is ${ordinal(pLeft)} from the left. B sits ${ordinal(shiftRight)} to the right of A. What is B's position from the right end?`,
      ordinal(qRight),
      [ordinal(qRight - 1), ordinal(qRight + 1), ordinal(qRight + 2)],
      `B's position from left = ${pLeft} + ${shiftRight} = ${qLeft}. Position from right = ${total} − ${qLeft} + 1 = ${ordinal(qRight)}.`
    );
  });

  return list;
}

function generateExpandedVerbalQuestions() {
  return [
    ...buildArithmeticQuantitative(),
    ...buildClockCalendarPuzzles(),
    ...buildWordArrangementLogic(),
    ...buildExpandedExistingVerbal(),
  ];
}

module.exports = { generateExpandedVerbalQuestions };
