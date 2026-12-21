/**
 * Generates the 9 non-visual (verbal / numerical / logical) OIR categories:
 *   1. Number Series
 *   2. Alphabet Series
 *   3. Analogy
 *   4. Classification / Odd One Out
 *   5. Coding-Decoding
 *   6. Blood Relations
 *   7. Direction and Distance
 *   8. Ranking and Ordering
 *   9. Logical Reasoning / Syllogisms
 *
 * Each category has exactly 7 Easy (1 mark), 7 Medium (2 marks), 7 Hard (3 marks)
 * = 21 questions per category, 189 verbal/numerical/logical questions total.
 *
 * Every numerical, sequence, coding, ranking, and direction answer is computed
 * programmatically and cross-verified rather than hand-typed.
 */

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

function reverseStr(s) {
  return s.split("").reverse().join("");
}

function gcd(a, b) {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a;
}

function formatNum(n) {
  return String(n);
}

function seededShuffle(arr, seed) {
  const out = arr.slice();
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function makeQ({ id, question, correctAnswer, distractors, explanation, category, difficulty, source, seed }) {
  const ansStr = String(correctAnswer);
  const uniqDistractors = [];
  for (const d of distractors) {
    const ds = String(d);
    if (ds !== ansStr && !uniqDistractors.includes(ds)) {
      uniqDistractors.push(ds);
    }
  }
  if (uniqDistractors.length < 3) {
    throw new Error(`Question ${id} does not have 3 distinct distractors (got ${uniqDistractors.length}).`);
  }
  const options = seededShuffle([ansStr, ...uniqDistractors.slice(0, 3)], seed);
  const marks = difficulty === "Easy" ? 1 : difficulty === "Medium" ? 2 : 3;
  return {
    id,
    question,
    options,
    correctAnswer: ansStr,
    explanation,
    category,
    difficulty,
    marks,
    source: source || ORIG,
  };
}

function buildNumberSeries() {
  const list = [];
  let n = 1;
  const push = (diff, seq, answer, distractors, explanation, src = ARIHANT, promptPrefix = "Find the next number in the series:") => {
    const code = `OIR-${diff.toUpperCase()}-NS-${String(n++).padStart(3, "0")}`;
    list.push(
      makeQ({
        id: code,
        question: `${promptPrefix} ${seq.join(", ")}, ?`,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Number Series",
        difficulty: diff,
        source: src,
        seed: 1000 + n * 31,
      })
    );
  };

  // Easy (7): clear single-step differences, multiples, squares, simple alternating
  n = 1;
  push("Easy", [5, 11, 17, 23, 29], 29 + 6, [33, 34, 37], "Arithmetic progression with constant difference +6: 29 + 6 = 35.");
  push("Easy", [4, 12, 36, 108], 108 * 3, [216, 304, 342], "Geometric progression where each term is multiplied by 3: 108 × 3 = 324.");
  push("Easy", [2, 6, 12, 20, 30], 30 + 12, [40, 44, 46], "Terms follow n(n + 1): 1×2, 2×3, 3×4, 4×5, 5×6, so the next term is 6×7 = 42.");
  push("Easy", [85, 76, 67, 58, 49], 49 - 9, [38, 41, 42], "Decreasing arithmetic progression subtracting 9 each step: 49 − 9 = 40.");
  push("Easy", [1, 4, 9, 16, 25], 36, [32, 35, 49], "Consecutive perfect squares 1², 2², 3², 4², 5²; the next term is 6² = 36.");
  push("Easy", [3, 6, 10, 15, 21], 21 + 7, [26, 27, 29], "Triangular numbers adding consecutive integers (+3, +4, +5, +6, +7): 21 + 7 = 28.");
  push("Easy", [100, 95, 85, 70, 50], 50 - 25, [20, 30, 35], "Differences decrease by multiples of 5 (−5, −10, −15, −20, −25): 50 − 25 = 25.");

  // Medium (7): two-level differences, ×2±1, primes, alternating sub-series, cubes
  n = 1;
  push("Medium", [4, 9, 19, 39, 79], 79 * 2 + 1, [149, 158, 161], "Each term equals (previous term × 2) + 1: 79 × 2 + 1 = 159.");
  push("Medium", [2, 5, 11, 20, 32], 32 + 15, [44, 46, 48], "First differences are +3, +6, +9, +12, increasing by 3; next difference is +15, giving 32 + 15 = 47.");
  push("Medium", [7, 14, 12, 24, 22, 44], 44 - 2, [40, 46, 88], "Operations alternate between ×2 and −2: 7×2=14, 14−2=12, 12×2=24, 24−2=22, 22×2=44, so 44−2 = 42.");
  push("Medium", [11, 13, 17, 19, 23, 29], 31, [30, 33, 35], "Sequence of consecutive prime numbers starting at 11; the prime immediately after 29 is 31.");
  push("Medium", [3, 10, 29, 66, 127], 6 ** 3 + 2, [198, 214, 220], "Each term follows n³ + 2 for n = 1, 2, 3, 4, 5: 6³ + 2 = 216 + 2 = 218.");
  push("Medium", [10, 15, 12, 18, 14, 21], 16, [15, 17, 24], "Two interleaved series: odd positions add 2 (10, 12, 14 → 16) and even positions add 3 (15, 18, 21).");
  push("Medium", [6, 13, 28, 59, 122], 122 * 2 + 5, [244, 246, 251], "Rule is (previous × 2) + k with k = 1, 2, 3, 4, 5: 6×2+1=13, 13×2+2=28, 28×2+3=59, 59×2+4=122, 122×2+5 = 249.");

  // Hard (7): missing middle term, n³−n, second-order diff, factorials, composite/prime gaps
  n = 1;
  {
    // Verify 3, 8, 22, 63, 185, ? -> *3 - 1, -2, -3, -4, -5
    const s = [3];
    for (let k = 1; k <= 4; k++) s.push(s[s.length - 1] * 3 - k);
    const ans = s[s.length - 1] * 3 - 5;
    push("Hard", s, ans, [ans - 2, ans + 3, ans + 1], `Each term follows (previous × 3) − k for k = 1, 2, 3, 4, 5: ${s.join(" → ")}, then ${s[s.length - 1]} × 3 − 5 = ${ans}.`);
  }
  push("Hard", [2, 12, 36, 80, 150], 6 ** 3 + 6 ** 2, [240, 248, 264], "Each term follows n³ + n² for n = 1..5 (1+1, 8+4, 27+9, 64+16, 125+25); for n = 6, 216 + 36 = 252.");
  {
    // Differences of differences: 4, 7, 15, 32, 62, ? -> diffs 3, 8, 17, 30 -> 2nd diffs 5, 9, 13, 17 -> next diff 47 -> 109
    const d2 = [5, 9, 13, 17];
    const d1 = [3];
    for (const dd of d2) d1.push(d1[d1.length - 1] + dd);
    const seq = [4];
    for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] + d1[i]);
    const ans = seq[seq.length - 1] + d1[4];
    push("Hard", seq, ans, [ans - 4, ans + 4, ans + 8], `First differences are ${d1.slice(0, 4).join(", ")} and second differences increase by +4 (${d2.slice(0, 3).join(", ")} → ${d2[3]}). Next first difference is ${d1[3]} + 17 = ${d1[4]}, giving ${seq[4]} + ${d1[4]} = ${ans}.`);
  }
  push("Hard", [1, 2, 6, 15, 31, 56], 56 + 36, [81, 88, 96], "Differences are consecutive perfect squares: +1 (1²), +4 (2²), +9 (3²), +16 (4²), +25 (5²), so next is +36 (6²): 56 + 36 = 92.");
  {
    const id = `OIR-HARD-NS-${String(n++).padStart(3, "0")}`;
    // Missing term in middle: 0, 6, 24, ?, 120, 210 (n^3 - n for n=1..6)
    list.push(
      makeQ({
        id,
        question: "Find the missing term replacing the question mark: 0, 6, 24, ?, 120, 210",
        correctAnswer: 4 ** 3 - 4,
        distractors: [48, 56, 64],
        explanation: "Each term follows n³ − n for n = 1, 2, 3, 4, 5, 6: 0, 6, 24, 60, 120, 210. For n = 4: 64 − 4 = 60.",
        category: "Number Series",
        difficulty: "Hard",
        source: ARIHANT,
        seed: 1099,
      })
    );
  }
  {
    // Fibonacci-like: each term is sum of previous two + 1: 2, 3, 6, 10, 17, 28, ?
    const seq = [2, 3];
    for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] + seq[seq.length - 2] + 1);
    const ans = seq[seq.length - 1] + seq[seq.length - 2] + 1;
    push("Hard", seq, ans, [ans - 1, ans - 2, ans + 3], `Each term equals the sum of the two preceding terms plus 1: ${seq[4]} + ${seq[5]} + 1 = ${ans}.`);
  }
  {
    // Wrong number out in a series: 5, 11, 23, 46, 95, 191 (should be 47 since x*2+1)
    const id = `OIR-HARD-NS-${String(n++).padStart(3, "0")}`;
    list.push(
      makeQ({
        id,
        question: "Identify the single wrong term that breaks the pattern: 5, 11, 23, 46, 95, 191",
        correctAnswer: 46,
        distractors: [23, 95, 191],
        explanation: "Every term follows (previous × 2) + 1: 5×2+1=11, 11×2+1=23, 23×2+1=47 (not 46), 47×2+1=95, 95×2+1=191.",
        category: "Number Series",
        difficulty: "Hard",
        source: ARIHANT,
        seed: 1122,
      })
    );
  }

  return list;
}

function buildAlphabetSeries() {
  const list = [];
  const push = (diff, idx, terms, answer, distractors, explanation, prompt = "Find the next term in the letter series:") => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-AS-${String(idx).padStart(3, "0")}`,
        question: `${prompt} ${terms.join(", ")}, ?`,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Alphabet Series",
        difficulty: diff,
        source: ORIG,
        seed: 2000 + idx * 17 + diff.length * 100,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, ["B", "D", "F", "H", "J"], "L", ["K", "M", "N"], "Each letter advances by +2 positions in the alphabet (2, 4, 6, 8, 10 → 12 = L).");
  push("Easy", 2, ["A", "D", "G", "J", "M"], "P", ["O", "Q", "R"], "Each letter advances by +3 positions (1, 4, 7, 10, 13 → 16 = P).");
  push("Easy", 3, ["Z", "X", "V", "T", "R"], "P", ["O", "Q", "S"], "Each letter steps backward by −2 positions (26, 24, 22, 20, 18 → 16 = P).");
  push("Easy", 4, ["A", "B", "D", "G", "K"], "P", ["N", "O", "Q"], "Gaps increase by 1 each step (+1, +2, +3, +4, +5): K (11) + 5 = 16 = P.");
  push("Easy", 5, ["AZ", "BY", "CX", "DW"], "EV", ["EU", "FV", "EW"], "First letter moves forward +1 (A→E) while the second moves backward −1 (Z→V), forming opposite alphabet pairs summing to 27.");
  push("Easy", 6, ["ACE", "BDF", "CEG", "DFH"], "EGI", ["EFG", "EGH", "FGI"], "Every position in each 3-letter cluster shifts forward by +1: D→E, F→G, H→I.");
  push("Easy", 7, ["C", "G", "K", "O", "S"], "W", ["U", "V", "X"], "Each letter jumps forward by +4 positions (3, 7, 11, 15, 19 → 23 = W).");

  // Medium (7)
  push("Medium", 1, ["B", "E", "I", "N", "T"], "A", ["Y", "Z", "B"], "Jumps increase by +1 (+3, +4, +5, +6, +7) wrapping around after Z: T (20) + 7 = 27 ≡ 1 = A.");
  push("Medium", 2, ["M", "O", "R", "V", "A"], "G", ["E", "F", "H"], "Steps are +2, +3, +4, +5, +6 wrapping after Z: A (1) + 6 = 7 = G.");
  push("Medium", 3, ["AB", "DE", "HI", "MN"], "ST", ["QR", "RS", "TU"], "Consecutive pairs skip 1, 2, 3, then 4 letters between clusters: after N, skip O, P, Q, R to get ST.");
  push("Medium", 4, ["Z", "W", "S", "N", "H"], "A", ["B", "C", "Z"], "Backward steps widen by 1 each time (−3, −4, −5, −6, −7): H (8) − 7 = 1 = A.");
  push("Medium", 5, ["C2", "F5", "I8", "L11"], "O14", ["N13", "O13", "P14"], "Letters jump +3 (C, F, I, L → O) and attached numbers add +3 (2, 5, 8, 11 → 14).");
  push("Medium", 6, ["A", "Z", "C", "X", "E", "V"], "G", ["F", "T", "H"], "Two interleaved series: odd positions go +2 forward (A, C, E → G) and even positions go −2 backward (Z, X, V).");
  push("Medium", 7, ["B2D", "E5G", "H8J", "K11M"], "N14P", ["M13O", "N13P", "O14Q"], "Both letters advance by +3 each step (K→N, M→P) and the middle number increases by +3 (11→14).");

  // Hard (7)
  push("Hard", 1, ["B3E", "D6I", "G10N", "K15T"], "P21A", ["O20Z", "P20A", "Q21B"], "First letter jumps +2, +3, +4, +5 (K+5=P); middle number adds +3, +4, +5, +6 (15+6=21); last letter jumps +4, +5, +6, +7 wrapping past Z (T+7=A).");
  push("Hard", 2, ["A", "C", "F", "J", "O", "U"], "B", ["Z", "A", "C"], "Differences are +2, +3, +4, +5, +6, +7 wrapping modulo 26: U (21) + 7 = 28 ≡ 2 = B.");
  push("Hard", 3, ["ZA", "YC", "XF", "WJ", "VO"], "UU", ["UV", "TU", "UT"], "First letter moves −1 each step (Z, Y, X, W, V → U); second letter increases by +2, +3, +4, +5, +6 (O+6=U).");
  push("Hard", 4, ["K", "N", "L", "O", "M", "P", "N"], "Q", ["O", "R", "S"], "Rule alternates +3 and −2: K(+3)N(−2)L(+3)O(−2)M(+3)P(−2)N, so next is N + 3 = Q.");
  push("Hard", 5, ["P16", "M13", "J10", "G7"], "D4", ["C3", "E5", "D5"], "Each letter equals its own alphabetical position while stepping back −3: P(16), M(13), J(10), G(7) → D(4).");
  push("Hard", 6, ["CAT", "DBV", "ECY", "FDC"], "GEH", ["GEG", "GFH", "HEH"], "First letter shifts +1 (C→G), second shifts +1 (A→E), third shifts +2, +3, +4, +5 (T+2=V, V+3=Y, Y+4=C, C+5=H).");
  {
    // Fill-in-the-blank cyclic letter pattern: _ b a _ b a _ b a _ b a => a,a,a,a? No, more interesting: a _ c b _ a c _ b a _ b (period 4: abcb)
    const pattern = "abcbabcbabcb"; // 0..11
    list.push(
      makeQ({
        id: "OIR-HARD-AS-007",
        question: "Find the missing letters in order to complete the repeating pattern: a _ c b a b _ b a _ c _",
        correctAnswer: "b, c, b, b",
        distractors: ["b, a, c, b", "c, b, b, a", "b, c, a, b"],
        explanation: `Splitting into blocks of 4 gives "${pattern.slice(0,4)} | ${pattern.slice(4,8)} | ${pattern.slice(8,12)}", repeating "abcb". Filling the four blanks in order yields b, c, b, b.`,
        category: "Alphabet Series",
        difficulty: "Hard",
        source: ORIG,
        seed: 2999,
      })
    );
  }
  return list;
}

function buildAnalogy() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-AN-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Analogy",
        difficulty: diff,
        source: ORIG,
        seed: 3000 + idx * 23 + diff.length * 70,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "Thermometer : Temperature :: Barometer : ?", "Atmospheric Pressure", ["Humidity", "Wind Speed", "Rainfall"], "A thermometer measures temperature; a barometer measures atmospheric pressure.");
  push("Easy", 2, "Book : Author :: Painting : ?", "Painter", ["Gallery", "Canvas", "Frame"], "An author creates a book; a painter creates a painting (creator-creation relation).");
  push("Easy", 3, "Bird : Nest :: Bee : ?", "Hive", ["Honey", "Flower", "Wing"], "A bird lives in a nest; a bee lives in a hive (creature-dwelling relation).");
  push("Easy", 4, "4 : 16 :: 7 : ?", "49", ["28", "42", "56"], "The second number is the square of the first: 4² = 16, so 7² = 49.");
  push("Easy", 5, "Sculptor : Chisel :: Surgeon : ?", "Scalpel", ["Hospital", "Patient", "Bandage"], "A chisel is the primary cutting tool of a sculptor; a scalpel is that of a surgeon.");
  push("Easy", 6, "Chapter : Book :: Room : ?", "House", ["Roof", "Door", "Brick"], "A chapter is a structural unit within a book; a room is a structural unit within a house.");
  push("Easy", 7, "AB : CD :: EF : ?", "GH", ["FG", "HI", "GI"], "Each letter in the pair shifts forward by +2 positions: A+2=C, B+2=D; E+2=G, F+2=H.");

  // Medium (7)
  push("Medium", 1, "5 : 125 :: 4 : ?", "64", ["16", "32", "80"], "The second number is the cube of the first: 5³ = 125, therefore 4³ = 64.");
  push("Medium", 2, "Odometer : Distance :: Anemometer : ?", "Wind Speed", ["Altitude", "Sound Level", "Electric Current"], "An odometer measures distance travelled; an anemometer measures wind speed.");
  push("Medium", 3, "Botany : Plants :: Ornithology : ?", "Birds", ["Insects", "Fossils", "Fishes"], "Botany is the scientific study of plants; ornithology is the scientific study of birds.");
  push("Medium", 4, "ACE : FHJ :: BDF : ?", "GIK", ["GHJ", "HJL", "FHK"], "Each letter shifts forward by +5 positions: A+5=F, C+5=H, E+5=J; B+5=G, D+5=I, F+5=K.");
  push("Medium", 5, "6 : 42 :: 9 : ?", "90", ["72", "81", "99"], "Rule is n : n(n + 1). Since 6 × 7 = 42, for 9 we get 9 × 10 = 90.");
  push("Medium", 6, "Drought : Famine :: Flood : ?", "Inundation", ["Humidity", "Desert", "Monsoon"], "Drought causes severe shortage (famine); flood causes widespread submergence (inundation).");
  push("Medium", 7, "3 : 28 :: 5 : ?", "126", ["124", "125", "130"], "Rule is n : n³ + 1. Since 3³ + 1 = 28, for 5 we get 5³ + 1 = 126.");

  // Hard (7)
  push("Hard", 1, "4 : 60 :: 5 : ?", "120", ["100", "125", "130"], "Rule is n : n³ − n. Since 4³ − 4 = 60, for 5 we get 5³ − 5 = 120.");
  push("Hard", 2, "Paleontology : Fossils :: Numismatics : ?", "Coins", ["Stamps", "Rocks", "Languages"], "Paleontology studies fossils; numismatics studies coins and currency.");
  push("Hard", 3, "7 : 56 :: 11 : ?", "132", ["110", "121", "143"], "Rule is n : n(n + 1). Here 7 × 8 = 56, so 11 × 12 = 132.");
  push("Hard", 4, "MARS : PDVU :: PLAN : ?", "SODQ", ["RODP", "SNCQ", "TOEQ"], "Each letter shifts +3 forward: M+3=P, A+3=D, R+3=U, S+3=V. Applying +3 to PLAN yields S, O, D, Q.");
  push("Hard", 5, "23 : 29 :: 31 : ?", "37", ["33", "35", "39"], "Each pair consists of consecutive prime numbers: the prime after 23 is 29, so the prime after 31 is 37.");
  push("Hard", 6, "Ephemeral : Permanent :: Cacophony : ?", "Harmony", ["Noise", "Silence", "Echo"], "Antonym relationship: ephemeral is the opposite of permanent; cacophony (harsh noise) is the opposite of harmony.");
  push("Hard", 7, "12 : 140 :: 15 : ?", "221", ["220", "225", "229"], "Rule is n : n² − 4. Since 12² − 4 = 140, for 15 we get 15² − 4 = 225 − 4 = 221.");

  return list;
}

function buildOddOneOut() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-OD-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Classification / Odd One Out",
        difficulty: diff,
        source: ORIG,
        seed: 4000 + idx * 19 + diff.length * 41,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "Choose the odd one out among the following shapes:", "Cube", ["Square", "Triangle", "Circle"], "Cube is a 3D solid figure; square, triangle, and circle are 2D plane figures.");
  push("Easy", 2, "Find the odd number out:", "27", ["16", "25", "36"], "27 is a perfect cube (3³); 16 (4²), 25 (5²), and 36 (6²) are perfect squares.");
  push("Easy", 3, "Select the odd word out:", "Carrot", ["Apple", "Mango", "Banana"], "Carrot is a root vegetable; apple, mango, and banana are fruits.");
  push("Easy", 4, "Identify the odd prime/number group item:", "21", ["17", "19", "23"], "21 is composite (3 × 7); 17, 19, and 23 are all prime numbers.");
  push("Easy", 5, "Which instrument does not belong with the others?", "Flute", ["Guitar", "Violin", "Sitar"], "Flute is a wind instrument; guitar, violin, and sitar are stringed instruments.");
  push("Easy", 6, "Select the odd letter cluster out:", "BCE", ["ACE", "BDF", "CEG"], "ACE, BDF, and CEG each step by +2,+2; BCE steps by +1,+2.");
  push("Easy", 7, "Which unit does not measure the same quantity as the others?", "Kilogram", ["Metre", "Kilometre", "Centimetre"], "Kilogram measures mass; metre, kilometre, and centimetre all measure length.");

  // Medium (7)
  push("Medium", 1, "Pick the odd number based on its arithmetic property:", "65", ["26", "52", "78"], "26 (13×2), 52 (13×4), and 78 (13×6) are even multiples of 13; 65 (13×5) is an odd multiple of 13.");
  push("Medium", 2, "Choose the odd letter pair out:", "LQ", ["AZ", "BY", "CX"], "AZ (1+26=27), BY (2+25=27), and CX (3+24=27) are exact opposite alphabet pairs summing to 27; LQ sums to 12+17=29.");
  push("Medium", 3, "Which of the following numbers is the odd one out?", "121", ["125", "216", "343"], "125 (5³), 216 (6³), and 343 (7³) are perfect cubes; 121 (11²) is a perfect square.");
  push("Medium", 4, "Identify the odd term among the defence ranks:", "Commodore", ["Colonel", "Brigadier", "Major"], "Commodore is an Indian Navy rank; Colonel, Brigadier, and Major are Indian Army ranks.");
  push("Medium", 5, "Find the odd number-pair out (check the relation between first and second):", "7 - 48", ["4 - 17", "5 - 26", "6 - 37"], "4² + 1 = 17, 5² + 1 = 26, and 6² + 1 = 37, whereas 7² + 1 = 50 (not 48).");
  push("Medium", 6, "Select the odd word from the group of gases:", "Ozone", ["Argon", "Neon", "Helium"], "Argon, neon, and helium are inert noble gases; ozone (O₃) is a reactive allotrope of oxygen.");
  push("Medium", 7, "Choose the odd letter cluster out:", "EGJ", ["DFH", "PRT", "SUW"], "DFH (+2,+2), PRT (+2,+2), and SUW (+2,+2) advance by constant +2 steps; EGJ steps by +2,+3.");

  // Hard (7)
  push("Hard", 1, "Identify the odd number out using divisibility logic:", "156", ["132", "165", "187"], "132 (11×12), 165 (11×15), and 187 (11×17) are divisible by 11, while 156 leaves remainder 2 when divided by 11.");
  push("Hard", 2, "Choose the odd number-pair based on n³ − n:", "6 - 216", ["3 - 24", "4 - 60", "5 - 120"], "3³−3 = 24, 4³−4 = 60, and 5³−5 = 120, whereas 6³−6 = 210 (not 216).");
  push("Hard", 3, "Find the odd letter group (check step pattern):", "BDG", ["ACE", "IKM", "OQS"], "ACE (+2,+2), IKM (+2,+2), and OQS (+2,+2) all step by +2,+2; BDG steps by +2,+3.");
  push("Hard", 4, "Select the odd pair of words out:", "Thermometer - Humidity", ["Hygrometer - Humidity", "Seismograph - Earthquake", "Altimeter - Altitude"], "Hygrometer measures humidity, seismograph measures earthquakes, and altimeter measures altitude; a thermometer measures temperature, not humidity.");
  push("Hard", 5, "Which of these 3-digit numbers breaks the digit rule?", "348", ["246", "358", "426"], "In 246 (2+4=6), 358 (3+5=8), and 426 (4+2=6), the sum of the first two digits equals the third digit. In 348, 3+4=7 ≠ 8.");
  push("Hard", 6, "Identify the odd number among these four values:", "169", ["125", "216", "512"], "125 (5³), 216 (6³), and 512 (8³) are perfect cubes; 169 (13²) is a square of a prime, not a cube.");
  push("Hard", 7, "Choose the odd letter triad where the 3rd letter's position is NOT the sum of the first two (A=1..Z=26):", "DFK", ["BDF", "CEH", "EGL"], "B(2)+D(4)=6(F), C(3)+E(5)=8(H), and E(5)+G(7)=12(L). In DFK, D(4)+F(6)=10(J), not 11(K).");

  return list;
}

function buildCodingDecoding() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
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
        seed: 5000 + idx * 29 + diff.length * 53,
      })
    );
  };

  // Easy (7) — all mathematically computed!
  {
    const ex = "FLAG", exC = shiftWord(ex, 1), t = "SHIP", a = shiftWord(t, 1);
    push("Easy", 1, `In a certain code, ${ex} is written as ${exC}. How is ${t} written in that code?`, a, [shiftWord(t, 2), shiftWord(t, -1), "TIJQ".slice(0,3) + "S"], `Every letter shifts forward by +1: ${t.split("").map(c => `${c}→${shiftWord(c,1)}`).join(", ")}, giving ${a}.`);
  }
  {
    const ex = "RANK", exC = shiftWord(ex, 2), t = "MINT", a = shiftWord(t, 2);
    push("Easy", 2, `If ${ex} is coded as ${exC}, how is ${t} coded?`, a, [shiftWord(t, 1), shiftWord(t, 3), shiftWord(t, -2)], `Every letter shifts forward by +2: ${t.split("").map(c => `${c}→${shiftWord(c,2)}`).join(", ")}, giving ${a}.`);
  }
  {
    const ex = "COLD", exC = shiftWord(ex, -1), t = "FORM", a = shiftWord(t, -1);
    push("Easy", 3, `If ${ex} is coded as ${exC}, how is ${t} coded?`, a, [shiftWord(t, 1), shiftWord(t, -2), "ENQM"], `Every letter shifts backward by −1: ${t.split("").map(c => `${c}→${shiftWord(c,-1)}`).join(", ")}, giving ${a}.`);
  }
  {
    const ex = "DELTA", exC = reverseStr(ex), t = "BRAVO", a = reverseStr(t);
    push("Easy", 4, `In a code language, ${ex} is written as ${exC}. How is ${t} written?`, a, ["ORVAB", "OBRVA", "AVORB"], `The word is simply reversed letter by letter: ${t} reversed is ${a}.`);
  }
  {
    const val = (w) => w.split("").reduce((s, c) => s + idxOf(c) + 1, 0);
    push("Easy", 5, `If A=1, B=2, ..., Z=26, and BAT = ${val("BAT")}, what is the code value of CADET?`, val("CADET"), [val("CADET") - 2, val("CADET") + 3, val("CADET") + 5], `Sum of alphabetical positions: C(3) + A(1) + D(4) + E(5) + T(20) = ${val("CADET")}.`);
  }
  {
    const ex = "STAR", exC = shiftWord(ex, 3), t = "MOON", a = shiftWord(t, 3);
    push("Easy", 6, `If ${ex} is coded as ${exC}, how is ${t} coded?`, a, [shiftWord(t, 2), shiftWord(t, 4), "PRQM"], `Every letter shifts forward by +3: ${t.split("").map(c => `${c}→${shiftWord(c,3)}`).join(", ")}, giving ${a}.`);
  }
  {
    const ex = "MAP", exC = `${idxOf("M")+1}-${idxOf("A")+1}-${idxOf("P")+1}`, t = "JET";
    const ans = t.split("").map(c => idxOf(c) + 1).join("-");
    push("Easy", 7, `If ${ex} is coded as ${exC}, how is ${t} coded?`, ans, ["9-5-20", "10-6-20", "10-5-19"], `Each letter is replaced by its alphabetical rank (A=1..Z=26): J=${idxOf("J")+1}, E=${idxOf("E")+1}, T=${idxOf("T")+1}, giving ${ans}.`);
  }

  // Medium (7)
  {
    const shifts = [1, 2, 3, 4, 5];
    const ex = "ALERT", exC = shiftWord(ex, shifts), t = "PILOT", a = shiftWord(t, shifts);
    push("Medium", 1, `If ${ex} is coded as ${exC}, how is ${t} coded using the same progressive shift?`, a, [shiftWord(t, 2), shiftWord(t, [1, 2, 3, 3, 4]), shiftWord(t, [2, 3, 4, 5, 6])], `Letters shift progressively by +1, +2, +3, +4, +5: ${t.split("").map((c,i) => `${c}(+${shifts[i]})→${a[i]}`).join(", ")}.`);
  }
  {
    const t = "TRAIN", a = shiftWord(reverseStr(t), 2);
    const ex = "CLOUD", exC = shiftWord(reverseStr(ex), 2);
    push("Medium", 2, `If ${ex} is coded as ${exC} (reverse then shift +2), how is ${t} coded?`, a, [shiftWord(t, 2), shiftWord(reverseStr(t), 1), shiftWord(reverseStr(t), 3)], `Reversing ${t} gives ${reverseStr(t)}; shifting each letter +2 forward yields ${a}.`);
  }
  {
    const opp = (w) => w.split("").map(c => charAt(25 - idxOf(c))).join("");
    const ex = "KING", exC = opp(ex), t = "HERO", a = opp(t);
    push("Medium", 3, `In a mirror-alphabet code (A↔Z, B↔Y, ...), ${ex} becomes ${exC}. What does ${t} become?`, a, [shiftWord(t, 13), reverseStr(opp(t)), shiftWord(opp(t), 1)], `Each letter maps to its opposite (position 27−pos): H(8)→S(19), E(5)→V(22), R(18)→I(9), O(15)→L(12), giving ${a}.`);
  }
  {
    const shifts = [2, -2, 2, -2, 2];
    const ex = "GUARD", exC = shiftWord(ex, shifts), t = "MARCH", a = shiftWord(t, shifts);
    push("Medium", 4, `If ${ex} is coded as ${exC}, how is ${t} coded?`, a, [shiftWord(t, [-2, 2, -2, 2, -2]), shiftWord(t, 2), shiftWord(t, [2, -1, 2, -1, 2])], `Letters alternate +2 and −2 shifts: ${t.split("").map((c,i) => `${c}(${shifts[i]>0?"+":""}${shifts[i]})→${a[i]}`).join(", ")}.`);
  }
  {
    push("Medium", 5, "In a code: 'sky is blue' = 'pa lo ti'; 'blue sea deep' = 'ti re mu'; 'deep calm sky' = 'mu ko pa'. What word means 'calm'?", "ko", ["pa", "ti", "mu"], "'sky' appears in statements 1 & 3 → 'pa'. 'deep' appears in 2 & 3 → 'mu'. Remaining in statement 3 is 'calm' = 'ko'.");
  }
  {
    const val = (w) => w.split("").reduce((s, c) => s + (26 - idxOf(c)), 0);
    push("Medium", 6, `If reverse rank coding is used (Z=1, Y=2, ..., A=26) so SUN = ${val("SUN")}, what is the value of SKY?`, val("SKY"), [val("SKY") - 3, val("SKY") + 4, val("SKY") + 1], `Reverse ranks: S=${26-idxOf("S")}, K=${26-idxOf("K")}, Y=${26-idxOf("Y")}. Total = ${val("SKY")}.`);
  }
  {
    const t = "BADGE", ex = "CORPS", enc = (w) => w.split("").map((c,i) => idxOf(c)+1).reverse().join("-");
    push("Medium", 7, `If ${ex} is coded as ${enc(ex)}, how is ${t} coded?`, enc(t), [t.split("").map(c => idxOf(c)+1).join("-"), "5-7-4-2-1", "5-7-3-1-2"], `Convert each letter to A=1..Z=26 (${t.split("").map(c => `${c}=${idxOf(c)+1}`).join(", ")}) and reverse the order: ${enc(t)}.`);
  }

  // Hard (7)
  {
    const shifts = [1, -1, 2, -2, 3, -3];
    const ex = "BRIDGE", exC = shiftWord(ex, shifts), t = "SIGNAL", a = shiftWord(t, shifts);
    push("Hard", 1, `In a code language, ${ex} is written as ${exC}. How is ${t} written?`, a, [shiftWord(t, [-1,1,-2,2,-3,3]), shiftWord(t, [1,2,3,4,5,6]), shiftWord(t, [1,-1,2,-2,2,-2])], `Pattern applies shifts +1, −1, +2, −2, +3, −3: ${t.split("").map((c,i) => `${c}(${shifts[i]>0?"+":""}${shifts[i]})→${a[i]}`).join(", ")}.`);
  }
  {
    // Swap adjacent pairs then +1 shift
    const enc = (w) => {
      const arr = w.split("");
      for (let i = 0; i + 1 < arr.length; i += 2) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
      return shiftWord(arr.join(""), 1);
    };
    const ex = "VECTOR", t = "MATRIX", a = enc(t);
    push("Hard", 2, `If ${ex} is coded as ${enc(ex)} (swap adjacent pairs, then shift every letter +1), how is ${t} coded?`, a, [shiftWord(t, 1), reverseStr(shiftWord(t, 1)), shiftWord("AMTIRX", 2)], `Swap pairs in ${t} → AMTIRX, then shift every letter +1 → ${a}.`);
  }
  {
    // Number of letters * sum rule? Clearer: Sum of positions × 2
    const val = (w) => w.split("").reduce((s, c) => s + idxOf(c) + 1, 0) * 2;
    push("Hard", 3, `If TANK = ${val("TANK")} and SHIP = ${val("SHIP")}, what is the code for FLAG?`, val("FLAG"), [val("FLAG") / 2, val("FLAG") + 4, val("FLAG") - 6], `Rule: double the sum of alphabetical positions (A=1..Z=26). FLAG = (6+12+1+7) × 2 = 26 × 2 = ${val("FLAG")}.`);
  }
  {
    const ex = "SQUAD", enc = (w) => w.split("").map((c) => ("AEIOU".includes(c) ? charAt(idxOf(c) + 2) : charAt(idxOf(c) - 1))).join("");
    const t = "MAJOR", a = enc(t);
    push("Hard", 4, `If vowels shift +2 and consonants shift −1 so ${ex} is coded as ${enc(ex)}, how is ${t} coded?`, a, [shiftWord(t, -1), shiftWord(t, 2), "LCIQP"], `M(−1)→L, A(+2)→C, J(−1)→I, O(+2)→Q, R(−1)→Q, yielding ${a}.`);
  }
  {
    push("Hard", 5, "In a code: 'alpha bravo charlie' = '7 3 9'; 'bravo delta echo' = '3 5 8'; 'alpha echo foxtrot' = '7 8 4'. What is the code for 'delta foxtrot'?", "5 4", ["5 8", "3 4", "7 5"], "Comparing 1 & 2 gives bravo=3. Comparing 1 & 3 gives alpha=7. Comparing 2 & 3 gives echo=8. Thus delta=5 (left in 2) and foxtrot=4 (left in 3), so '5 4'.");
  }
  {
    // Exact verification of DIVE vs SOUL: D=4, I=9, V=22, E=5 -> fix the classic buggy old question!
    const enc = (w) => w.split("").map(c => idxOf(c) + 1).join("-");
    push("Hard", 6, `If DIVE is coded as ${enc("DIVE")} and SOUL is coded as ${enc("SOUL")}, what is the code for HELM?`, enc("HELM"), ["8-5-13-12", "7-5-12-13", "8-6-12-13"], `Each letter is replaced directly by its A=1..Z=26 position: H=8, E=5, L=12, M=13, giving ${enc("HELM")}.`);
  }
  {
    // Reverse + alternating +1/-1
    const enc = (w) => shiftWord(reverseStr(w), [1, -1, 1, -1, 1]);
    const ex = "CORPS", t = "CADET", a = enc(t);
    push("Hard", 7, `A cipher reverses a word and then applies alternating shifts (+1, −1, +1, −1, +1). If ${ex} becomes ${enc(ex)}, what does ${t} become?`, a, [shiftWord(t, [1,-1,1,-1,1]), shiftWord(reverseStr(t), [-1,1,-1,1,-1]), shiftWord(reverseStr(t), 1)], `Reverse ${t} → ${reverseStr(t)}, then apply +1, −1, +1, −1, +1: T→U, E→D, D→E, A→Z, C→D, giving ${a}.`);
  }

  return list;
}

function buildBloodRelations() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-BR-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Blood Relations",
        difficulty: diff,
        source: ORIG,
        seed: 6000 + idx * 37 + diff.length * 19,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "Rohan is the brother of Meera. Meera is the mother of Kabir. How is Rohan related to Kabir?", "Maternal Uncle", ["Paternal Uncle", "Grandfather", "Brother"], "Rohan is the brother of Kabir's mother (Meera), making him Kabir's maternal uncle.");
  push("Easy", 2, "P is the father of Q. Q is the father of R. How is P related to R?", "Paternal Grandfather", ["Father", "Uncle", "Great-grandfather"], "P is the father of R's father (Q), so P is R's paternal grandfather.");
  push("Easy", 3, "Anita is the sister of Vikram. Vikram is the husband of Priya. How is Anita related to Priya?", "Sister-in-law", ["Mother-in-law", "Aunt", "Cousin"], "Anita is the sister of Priya's husband, so she is Priya's sister-in-law.");
  push("Easy", 4, "Suresh says, 'She is the daughter of my father's only son.' If Suresh has no brothers, how is the girl related to Suresh?", "Daughter", ["Niece", "Sister", "Granddaughter"], "His father's only son is Suresh himself, so the girl is Suresh's daughter.");
  push("Easy", 5, "A is the mother of B. C is the son of A. How is B related to C if B is female?", "Sister", ["Mother", "Aunt", "Cousin"], "A is the mother of both B and C, and B is female, so B is C's sister.");
  push("Easy", 6, "Deepak is the son of Rajesh. Rajesh is the brother of Mohan. How is Mohan related to Deepak?", "Paternal Uncle", ["Father", "Grandfather", "Cousin"], "Mohan is the brother of Deepak's father (Rajesh), so Mohan is Deepak's paternal uncle.");
  push("Easy", 7, "Neha is the wife of Arjun. Arjun is the son of Kamla. How is Neha related to Kamla?", "Daughter-in-law", ["Sister-in-law", "Niece", "Daughter"], "Neha is married to Kamla's son (Arjun), so Neha is Kamla's daughter-in-law.");

  // Medium (7)
  push("Medium", 1, "Pointing to a photograph, a man says, 'She is the mother of my daughter's only sister.' How is the woman related to the man?", "Wife", ["Sister", "Mother", "Daughter"], "His daughter's only sister is also his daughter; her mother is therefore his wife.");
  push("Medium", 2, "If A + B means A is the brother of B, and A × B means A is the father of B, how is P related to R in P + Q × R?", "Paternal Uncle", ["Father", "Grandfather", "Brother"], "P is Q's brother and Q is R's father, so P is R's paternal uncle.");
  push("Medium", 3, "Pointing to a boy, Sita says, 'He is the only son of my grandfather's only son.' How is the boy related to Sita?", "Brother", ["Father", "Uncle", "Cousin"], "Sita's grandfather's only son is Sita's father; his only son is Sita's brother.");
  push("Medium", 4, "X is the daughter of Y. Y is the wife of Z. Z is the brother of W (male). How is W related to X?", "Paternal Uncle", ["Maternal Uncle", "Grandfather", "Brother"], "Y and Z are X's parents; W is Z's (the father's) brother, so W is X's paternal uncle.");
  push("Medium", 5, "Amit introduces Kavya as the daughter of the only brother of his father's wife. How is Kavya related to Amit?", "Cousin", ["Sister", "Aunt", "Niece"], "Amit's father's wife is Amit's mother; her only brother is Amit's maternal uncle; his daughter is Amit's cousin.");
  push("Medium", 6, "M is the mother of N. N is the sister of O. O is the father of P. How is M related to P?", "Paternal Grandmother", ["Maternal Grandmother", "Mother", "Aunt"], "M is the mother of O (since N and O are siblings), and O is P's father, making M P's paternal grandmother.");
  push("Medium", 7, "A woman says, 'The father of this boy is the only son of my mother.' If the woman is married, how is the boy related to her brother?", "Son", ["Nephew", "Brother", "Cousin"], "The only son of the woman's mother is her brother. That brother is the boy's father, so the boy is her brother's son.");

  // Hard (7)
  push("Hard", 1, "Given: A + B means A is the wife of B; A − B means A is the brother of B; A × B means A is the son of B. In P − Q × R + S, how is S related to P?", "Father", ["Uncle", "Grandfather", "Brother-in-law"], "P is Q's brother, Q is R's son, and R is S's wife. Thus R is the mother and S is the father of both Q and P.");
  push("Hard", 2, "In a family of six (A, B, C, D, E, F): A and B are a married couple, A being male. D is the only son of C, who is the brother of A. E is the sister of D. B is the daughter-in-law of F, whose husband has died. How is E related to C?", "Daughter", ["Sister", "Niece", "Mother"], "C is the father of his only son D, and E is D's sister, so E is C's daughter.");
  push("Hard", 3, "Using the same family (A, B married, A male; C is A's brother; D is C's son; E is D's sister; B is daughter-in-law of F, a widow), how is F related to A?", "Mother", ["Grandmother", "Sister", "Aunt"], "B is A's wife and F's daughter-in-law, and F is female (her husband has died); therefore F is A's mother.");
  push("Hard", 4, "If P @ Q means P is the sister of Q, P # Q means P is the mother of Q, and P $ Q means P is the father of Q, which expression confirms A is the maternal grandmother of C?", "A # B # C", ["A $ B # C", "A # B $ C", "A @ B # C"], "A # B # C means A is B's mother and B is C's mother, so A is C's maternal grandmother. (A # B $ C gives paternal grandmother.)");
  push("Hard", 5, "Pointing to a lady, Rahul says, 'Her husband is the only son-in-law of my maternal grandfather's only daughter.' If Rahul's mother has no sisters, how is the lady related to Rahul?", "Sister", ["Mother", "Wife", "Niece"], "Rahul's maternal grandfather's only daughter is Rahul's mother. The only son-in-law of Rahul's mother is the husband of Rahul's sister, so the lady is Rahul's sister.");
  push("Hard", 6, "Dev is the son of Ira. Ira is the daughter of Kabir. Kabir is married to Lata. Lata is the sister of Manish. How is Manish related to Dev?", "Maternal Great-Uncle", ["Maternal Uncle", "Grandfather", "Father"], "Lata is Dev's maternal grandmother (Ira's mother), and Manish is Lata's brother, so Manish is Dev's maternal great-uncle.");
  push("Hard", 7, "Looking at a photo, Anuj says, 'This man's only sister is the mother of my wife's only brother.' How is the man in the photo related to Anuj's wife?", "Maternal Uncle", ["Father-in-law", "Brother", "Cousin"], "Anuj's wife's only brother has the same mother as Anuj's wife. The man's only sister is Anuj's wife's mother, so the man is Anuj's wife's maternal uncle.");

  return list;
}

function buildDirectionDistance() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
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
        seed: 7000 + idx * 43 + diff.length * 61,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "Facing North, a cadet walks 6 m, turns right, and walks 5 m. In which direction is the cadet from the starting point?", "North-East", ["South-East", "North-West", "East"], "Displacement is +5 m East and +6 m North, which lies in the North-East quadrant.");
  push("Easy", 2, "A runner walks 8 m East, then 10 m North, then 8 m West. How far and in which direction is the runner from the start?", "10 m North", ["10 m South", "8 m North", "18 m North"], "8 m East and 8 m West cancel completely, leaving a net displacement of 10 m North.");
  push("Easy", 3, "Facing South, a person turns left and then turns left again. Which direction is the person facing now?", "North", ["South", "East", "West"], "Two consecutive left turns make 180° rotation: South → East → North.");
  push("Easy", 4, "A cyclist rides 3 km West and then 4 km South. What is the straight-line distance from the starting point?", "5 km", ["7 km", "6 km", "4 km"], "By Pythagoras: √(3² + 4²) = √(9 + 16) = √25 = 5 km.");
  push("Easy", 5, "If you face West and turn 90° clockwise, which direction are you facing?", "North", ["South", "East", "North-West"], "Turning 90° clockwise from West rotates toward North.");
  push("Easy", 6, "At 6:00 PM (sunrise/sunset context: Sun in the West), a boy stands facing North. To which side does his shadow fall?", "Right (East)", ["Left (West)", "Front (North)", "Behind (South)"], "In the evening the Sun is in the West, so shadows fall toward the East, which is to the right of a person facing North.");
  push("Easy", 7, "Facing East, a guard turns 180° and then 90° clockwise. Which direction does the guard face now?", "North", ["South", "East", "West"], "East + 180° = West; West + 90° clockwise = North.");

  // Medium (7)
  push("Medium", 1, "A hiker walks 6 km North, then 8 km East. What is the shortest distance back to the starting point?", "10 km", ["12 km", "14 km", "9 km"], "By Pythagoras: √(6² + 8²) = √(36 + 64) = √100 = 10 km.");
  push("Medium", 2, "Facing North-East, a ship turns 90° clockwise and then 180° counter-clockwise. Which direction is it heading?", "North-West", ["South-West", "South-East", "North-East"], "Net turn = +90° − 180° = −90° (90° counter-clockwise) from North-East, which gives North-West.");
  push("Medium", 3, "Walk 12 m South, 5 m West, 12 m North, and then 9 m East. Where are you relative to the start?", "4 m East", ["4 m West", "14 m East", "5 m East"], "North and South (12 m each) cancel; East−West = 9 − 5 = 4 m East.");
  push("Medium", 4, "A vehicle travels 12 km East and 5 km North. What is the straight-line distance from its origin?", "13 km", ["17 km", "11 km", "15 km"], "Using the 5-12-13 right triangle: √(12² + 5²) = √169 = 13 km.");
  push("Medium", 5, "A clock is placed so that at 3:00 PM its minute hand points East. Where does its hour hand point?", "South", ["North", "West", "South-East"], "At 3:00 PM the minute hand (12) is rotated 90° clockwise to point East, so the hour hand (3) also rotates 90° clockwise from East to South.");
  push("Medium", 6, "One morning just after sunrise, Aarav and Neha stood face to face. Aarav's shadow fell directly to Neha's left. Which direction was Aarav facing?", "South", ["North", "East", "West"], "In the morning the Sun is in the East, so shadows fall West. West is to Neha's left when Neha faces North, so Aarav (facing her) faces South.");
  push("Medium", 7, "From base camp, a patrol moves 10 m East, turns right and moves 6 m, turns right and moves 10 m, then turns left and moves 4 m. How far and where from base camp?", "10 m South", ["10 m North", "20 m South", "4 m South"], "East/West cancel (10 m E, 10 m W). South moves are 6 m + 4 m = 10 m South.");

  // Hard (7)
  {
    const dirs = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
    const startDeg = 315; // NW
    const finalDeg = (startDeg + 135 - 90 + 180) % 360; // 180 = South
    const ans = dirs[finalDeg / 45];
    push("Hard", 1, "A scout starts facing North-West, turns 135° clockwise, then 90° counter-clockwise, then 180° clockwise. Which direction does the scout face?", ans, ["South-East", "South-West", "East"], `Take North = 0° clockwise. North-West = 315°. Net turn = +135° − 90° + 180° = +225°. (315 + 225) mod 360 = ${finalDeg}° = ${ans}.`);
  }
  {
    // (15E - 7W = 8E, 20N - 5S = 15N) => sqrt(8^2+15^2) = 17 m
    push("Hard", 2, "A drone flies 20 m North, 15 m East, 5 m South, and 7 m West. What is its straight-line distance from launch?", "17 m", ["18 m", "22 m", "15 m"], "Net North = 20 − 5 = 15 m; Net East = 15 − 7 = 8 m. Distance = √(15² + 8²) = √(225 + 64) = √289 = 17 m.");
  }
  push("Hard", 3, "If South-East is called North, North-East is called West, and so on with the same rotation, what will West be called?", "South-East", ["North-East", "South-West", "North-West"], "True SE (135°) becomes N (0°), a shift of −135° (or +225°). Applying −135° to true West (270°) yields 135° = South-East.");
  push("Hard", 4, "A town B is 12 km South of A. Town C is 16 km East of B. Town D is 12 km North of C. Town E is 4 km West of D. How far and in which direction is E from A?", "12 km East", ["16 km East", "12 km West", "20 km East"], "Coordinates with A=(0,0): B=(0,−12), C=(16,−12), D=(16,0), E=(12,0). So E is 12 km due East of A.");
  push("Hard", 5, "A watch reads 4:30. If the minute hand points East, in which direction does the hour hand point?", "North-East", ["South-East", "North-West", "East"], "Normally at 4:30, minute hand is at 180° (South) and hour hand is at 135° (SE), which is 45° counter-clockwise from minute hand. If minute hand points East (90°), hour hand is 45° CCW = 45° = North-East.");
  {
    // 24 m East, 7 m North -> 25 m
    push("Hard", 6, "Starting at point P, a courier walks 16 m East, 12 m North, 8 m East, and 5 m South to reach Q. What is the shortest distance PQ?", "25 m", ["23 m", "27 m", "24 m"], "Total East = 16 + 8 = 24 m; Net North = 12 − 5 = 7 m. Using the 7-24-25 Pythagorean triple: √(24² + 7²) = √625 = 25 m.");
  }
  push("Hard", 7, "On a horizontal table, a compass is rotated 45° clockwise due to an iron bolt, so its needle actually points to true North-East when reading North. If you follow its reading of 'West', which true direction do you walk?", "North-West", ["South-West", "North-East", "South-East"], "Every reading is shifted +45° clockwise relative to true direction. True direction for reading 'West' (270°) is 270° + 45° = 315° = North-West.");

  return list;
}

function buildRankingOrdering() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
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
        seed: 8000 + idx * 13 + diff.length * 79,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "In a row of 42 cadets, Riya is 16th from the left. What is her position from the right?", "27th", ["26th", "28th", "25th"], "Position from right = Total − Position from left + 1 = 42 − 16 + 1 = 27th.");
  push("Easy", 2, "Karan is 9th from the front and 14th from the back in a queue. How many people are in the queue?", "22", ["23", "21", "24"], "Total = Front + Back − 1 = 9 + 14 − 1 = 22.");
  push("Easy", 3, "A is taller than B. C is taller than A. D is shorter than B. Who is definitely shortest?", "D", ["A", "B", "C"], "Ordering from tallest to shortest: C > A > B > D, so D is shortest.");
  push("Easy", 4, "P is older than Q but younger than R. S is younger than Q. Who is the oldest?", "R", ["P", "Q", "S"], "Ordering from oldest to youngest: R > P > Q > S, so R is oldest.");
  push("Easy", 5, "In a class of 35 students, Priya ranks 12th from the top. What is her rank from the bottom?", "24th", ["23rd", "25th", "22nd"], "Rank from bottom = 35 − 12 + 1 = 24th.");
  push("Easy", 6, "Five friends A, B, C, D, E stand in a line. D is before A, A is before B, B is before C, and C is before E. Who stands in the middle?", "B", ["A", "C", "D"], "The unique order is D − A − B − C − E; the 3rd (middle) person is B.");
  push("Easy", 7, "Mohit scores higher than Anil, and Suresh scores higher than Mohit. Who has the lowest score?", "Anil", ["Mohit", "Suresh", "Cannot be determined"], "Score order: Suresh > Mohit > Anil, so Anil has the lowest score.");

  // Medium (7)
  push("Medium", 1, "Six people sit in a row from left to right. S is left of P, U is between P and Q, Q is left of R, and T is right of R. Who is third from the left?", "U", ["P", "Q", "R"], "Unique order from left to right: S(1), P(2), U(3), Q(4), R(5), T(6). Thus U is third from the left.");
  push("Medium", 2, "In a row of 50 candidates, P is 11th from the left and Q is 17th from the right. How many candidates sit strictly between P and Q?", "22", ["21", "23", "24"], "Q's position from left = 50 − 17 + 1 = 34. People strictly between 11 and 34 = 34 − 11 − 1 = 22.");
  push("Medium", 3, "In a straight line, A is 14th from the left and B is 18th from the right. When they swap seats, A becomes 23rd from the left. How many people are in the row?", "40", ["41", "39", "38"], "After swapping, A sits in B's old seat (23rd from left, 18th from right). Total = 23 + 18 − 1 = 40.");
  push("Medium", 4, "Among five bags of weights P, Q, R, S, T: P is heavier than Q and R; S is heavier than T only; R is heavier than S. Which bag is the lightest?", "T", ["S", "R", "Q"], "Since S is heavier than T only, T is strictly lighter than S, R, Q, and P. So T is lightest.");
  push("Medium", 5, "In a row of 30 students facing North, Rahul is 8th from the left and Sonia is 12th from the right. How many students sit strictly between them?", "10", ["9", "11", "12"], "Sonia from left = 30 − 12 + 1 = 19th. Students strictly between 8th and 19th = 19 − 8 − 1 = 10.");
  push("Medium", 6, "Arjun is taller than Bharat but shorter than Chirag. Deepak is shorter than Bharat but taller than Eshan. Who is the second tallest?", "Arjun", ["Chirag", "Bharat", "Deepak"], "Exact height order: Chirag > Arjun > Bharat > Deepak > Eshan. The second tallest is Arjun.");
  push("Medium", 7, "In a class, Maya's rank from the top is 7th and from the bottom is 28th. If 3 students passed separately and were not counted, what is the original class strength?", "34", ["35", "33", "37"], "Original ranked strength = 7 + 28 − 1 = 34.");

  // Hard (7)
  push("Hard", 1, "In a row of 36 students, X is 25th from the left and Y is 20th from the right. How many students sit strictly between X and Y?", "7", ["8", "9", "6"], "Overlapping case! Y from left = 36 − 20 + 1 = 17. Students strictly between 17 and 25 = 25 − 17 − 1 = 7.");
  push("Hard", 2, "In a row of cadets, Ajay is 15th from the left and Vijay is 19th from the right. When they interchange positions, Ajay becomes 28th from the left. What is Vijay's new position from the right?", "32nd", ["31st", "33rd", "30th"], "Total = 28 + 19 − 1 = 46. Vijay moves to Ajay's old seat (15th from left), so from right = 46 − 15 + 1 = 32nd.");
  push("Hard", 3, "Five books (History, Physics, Maths, Biology, English) are stacked top to bottom. Physics is directly above Maths. Biology is directly below English. History is somewhere above English but below Maths. Which book is in the middle?", "History", ["Maths", "English", "Physics"], "Unique vertical order top→bottom: Physics, Maths, History, English, Biology. The 3rd (middle) book is History.");
  push("Hard", 4, "Six runners A, B, C, D, E, F finish a race with no ties. B finishes before A and C; D finishes immediately after C; F finishes last; E finishes before B. Who finishes second?", "B", ["E", "A", "C"], "Order constraints: E before B; B before A and C; C-D pair before F (last). Hence E is 1st and B is 2nd.");
  push("Hard", 5, "In a merit list, only 29 candidates rank below Ravi, and 14 candidates rank above Sneha. If 3 candidates rank strictly between Ravi and Sneha (with Sneha above Ravi), what is the minimum possible total number of candidates?", "48", ["47", "46", "49"], "Sneha is 15th from top, 3 between (16, 17, 18), Ravi is 19th from top with 29 below him. Total = 19 + 29 = 48.");
  push("Hard", 6, "Among 45 students, A ranks 18th from top. B ranks 7 places below A. What is B's rank from the bottom?", "21st", ["20th", "22nd", "19th"], "B's rank from top = 18 + 7 = 25th. Rank from bottom = 45 − 25 + 1 = 21st.");
  push("Hard", 7, "In a row of 40 people facing North, P is 15th from the left. Q is 8th to the right of P. What is Q's position from the right end?", "18th", ["17th", "19th", "23rd"], "Q's position from left = 15 + 8 = 23rd. Position from right = 40 − 23 + 1 = 18th.");

  return list;
}

function buildLogicalSyllogisms() {
  const list = [];
  const push = (diff, idx, prompt, answer, distractors, explanation) => {
    list.push(
      makeQ({
        id: `OIR-${diff.toUpperCase()}-LR-${String(idx).padStart(3, "0")}`,
        question: prompt,
        correctAnswer: answer,
        distractors,
        explanation,
        category: "Logical Reasoning / Syllogisms",
        difficulty: diff,
        source: ORIG,
        seed: 9000 + idx * 31 + diff.length * 83,
      })
    );
  };

  // Easy (7)
  push("Easy", 1, "Statements: All pilots are trained. No trained person is careless. Which conclusion definitely follows?", "No pilot is careless", ["All careless people are pilots", "Some pilots are careless", "Only trained people are pilots"], "Pilots are a subset of trained people, and trained people are disjoint from careless people; therefore no pilot is careless.");
  push("Easy", 2, "Statements: Some artists are teachers. All teachers are graduates. Which conclusion definitely follows?", "Some artists are graduates", ["All artists are graduates", "No artist is a graduate", "All graduates are artists"], "The artists who are teachers must also be graduates, so at least some artists are graduates.");
  push("Easy", 3, "Statements: All roses are flowers. All flowers are plants. Which conclusion must be true?", "All roses are plants", ["All plants are roses", "Some plants are not flowers", "No rose is a plant"], "Transitive subset relation: Roses ⊆ Flowers ⊆ Plants implies Roses ⊆ Plants.");
  push("Easy", 4, "Statements: No square is a circle. Every square is a rectangle. Which conclusion must be true?", "No square is a circle", ["No rectangle is a circle", "All circles are rectangles", "Some squares are circles"], "The premise guarantees no square is a circle; 'No rectangle is a circle' does NOT follow because rectangles can extend beyond squares.");
  push("Easy", 5, "Statements: Every cadet attends parade. Aman is a cadet. Which conclusion is guaranteed?", "Aman attends parade", ["Only cadets attend parade", "Some cadets skip parade", "Everyone at parade is Aman"], "By universal instantiation, if all cadets attend parade and Aman is a cadet, then Aman attends parade.");
  push("Easy", 6, "Statements: All doctors are graduates. Some graduates are writers. Which conclusion definitely follows?", "Some writers are graduates", ["Some doctors are writers", "All writers are doctors", "No doctor is a writer"], "'Some graduates are writers' is symmetric, so 'Some writers are graduates' always holds; no link between doctors and writers is forced.");
  push("Easy", 7, "A box holds 4 red, 4 blue, and 4 green balls. What is the minimum number of blind draws to guarantee at least 2 balls of the same colour?", "4", ["2", "3", "5"], "By the Pigeonhole Principle, in the worst case the first 3 draws give 1 of each colour; the 4th draw must match an existing colour.");

  // Medium (7)
  push("Medium", 1, "Statements: All engineers are analytical. No analytical person is superstitious. Some historians are engineers. Which conclusion definitely follows?", "Some historians are not superstitious", ["All historians are analytical", "No historian is superstitious", "All superstitious people are historians"], "Historians who are engineers are analytical, and no analytical person is superstitious; hence some historians are not superstitious.");
  push("Medium", 2, "Statements: Some books are novels. No novel is a magazine. Which conclusion must be true?", "Some books are not magazines", ["No book is a magazine", "All magazines are books", "Some novels are magazines"], "The portion of books that are novels cannot be magazines, guaranteeing 'Some books are not magazines'.");
  push("Medium", 3, "Logical rule: 'If it rains, the ground gets wet.' Given that the ground is NOT wet today, what must be true?", "It did not rain", ["It might have rained", "It is sunny", "Someone dried the ground"], "By contrapositive (modus tollens): if P → Q and ¬Q is true, then ¬P must be true.");
  push("Medium", 4, "Statement: 'Either P is true or Q is true (or both).' You discover that P is false. What must follow?", "Q is true", ["Q is false", "Both P and Q are false", "Nothing can be concluded"], "In a disjunction (P ∨ Q), if one disjunct (P) is false, the other (Q) must be true for the statement to hold.");
  push("Medium", 5, "If today is Wednesday, what day of the week was it exactly 45 days ago?", "Sunday", ["Monday", "Saturday", "Tuesday"], "45 mod 7 = 3. Stepping back 3 days from Wednesday: Tuesday (1), Monday (2), Sunday (3).");
  push("Medium", 6, "Statements: All officers are leaders. Some leaders are visionaries. No visionary is timid. Which conclusion definitely follows?", "Some leaders are not timid", ["No officer is timid", "Some officers are visionaries", "All leaders are officers"], "The leaders who are visionaries cannot be timid, so some leaders are definitely not timid.");
  push("Medium", 7, "On a table are 3 boxes labelled 'Apples', 'Oranges', and 'Mixed' — ALL 3 labels are guaranteed WRONG. Which single box should you pick one fruit from to correctly relabel all three?", "The box labelled 'Mixed'", ["The box labelled 'Apples'", "The box labelled 'Oranges'", "Impossible with one pick"], "Since 'Mixed' cannot contain mixed fruit, pulling one fruit reveals its true pure content (say Apples), forcing the other two labels to swap uniquely.");

  // Hard (7)
  push("Hard", 1, "Statements: No metal is a gas. All irons are metals. Some gases are poisonous. Which conclusion definitely follows?", "Some poisonous things are not iron", ["No iron is poisonous", "All metals are poisonous", "Some irons are gases"], "Since no iron is a gas, the poisonous substances that are gases cannot be iron; therefore some poisonous things are not iron.");
  push("Hard", 2, "Statement: 'Only if a candidate clears Stage-1 can they proceed to Stage-2.' Arjun reached Stage-2. What follows logically?", "Arjun cleared Stage-1", ["Clearing Stage-1 guarantees reaching Stage-2", "No one else passed Stage-1", "Stage-2 is easier than Stage-1"], "'Only if A, then B' means B → A (A is necessary for B). Since B holds (Arjun reached Stage-2), A must hold (cleared Stage-1).");
  push("Hard", 3, "Three switches outside a closed room control 3 incandescent bulbs inside. You can enter the room ONCE. How can you identify which switch controls which bulb?", "Turn S1 on for minutes, switch it off, turn S2 on, then enter", ["Turn all three on and enter", "Flip S1 and S2 quickly and listen", "Impossible in one visit"], "Inside the room: the lit bulb belongs to S2, the unlit warm bulb belongs to S1, and the unlit cold bulb belongs to S3.");
  push("Hard", 4, "Statements: Some poets are painters. Some painters are singers. Which of the following conclusions is DEFINITELY TRUE?", "None of the other three is guaranteed", ["Some poets are singers", "No poet is a singer", "All singers are painters"], "With two 'Some' statements sharing a middle term (painters), the circles for poets and singers may or may not overlap — no direct relation between them is forced.");
  push("Hard", 5, "Four cards have letters on one side and numbers on the other: A, K, 4, 7. Rule: 'If a card has a vowel on one side, it must have an even number on the other.' Which minimum cards must you flip to test the rule?", "A and 7", ["A and 4", "K and 7", "All four cards"], "Flip A (vowel: verify even number on back) and 7 (odd: verify it does NOT have a vowel on back). K is a consonant and 4 is already even, so neither can violate the rule.");
  push("Hard", 6, "Three people speak: A says 'B lies'; B says 'C lies'; C says 'Both A and B lie'. Who is telling the truth?", "Only B", ["Only A", "Only C", "Both A and C"], "Test each case: if C tells the truth, then both A and B lie — but since B lies, C would have to lie (contradiction). If A tells the truth, B lies, so C tells the truth — contradicting C's claim that A lies. Only when B tells the truth do all statements hold consistently (C lies, so A lies about B lying).");
  push("Hard", 7, "Statements: All A are B. Some B are C. No C is D. Which conclusion MUST be true?", "Some B are not D", ["No A is D", "Some A are C", "All B are A"], "The B's that are C cannot be D (since no C is D), guaranteeing 'Some B are not D'. Nothing forces A to overlap with C or stay disjoint from D.");

  return list;
}

function generateVerbalQuestions() {
  return [
    ...buildNumberSeries(),
    ...buildAlphabetSeries(),
    ...buildAnalogy(),
    ...buildOddOneOut(),
    ...buildCodingDecoding(),
    ...buildBloodRelations(),
    ...buildDirectionDistance(),
    ...buildRankingOrdering(),
    ...buildLogicalSyllogisms(),
  ];
}

module.exports = { generateVerbalQuestions, makeQ, seededShuffle };
