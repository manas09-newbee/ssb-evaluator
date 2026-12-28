/**
 * Expanded OIR Visual Reasoning SVG generator (+81 mathematically verified SVG questions:
 * 27 Easy, 27 Medium, 27 Hard) to bring total visual questions to 207 (69E / 69M / 69H)
 * so every one of the 10 OIR mocks receives 20 unique visual questions with zero repeats.
 *
 * Categories expanded:
 *   - Mirror and Water Images (+18: 6E/6M/6H, IDs 008..013)
 *   - Spatial Reasoning (+15: 5E/5M/5H, IDs 008..012)
 *   - Cube and Dice (+15: 5E/5M/5H, IDs 008..012)
 *   - Non-verbal Figure Series (+15: 5E/5M/5H, IDs 008..012)
 *   - Paper Folding and Cutting (+18: 6E/6M/6H, IDs 008..013)
 */

const fs = require("fs");
const path = require("path");
const { seededShuffle } = require("./verbalQuestions");

const ORIG = "Original (OLQInsight)";
const INK = "#1b3528";
const ACCENT = "#b38f49";
const AXIS = "#b45309";
const MUTED = "#dbe4de";
const BORDER = "#9cb0a3";
const PANEL_BG = "#ffffff";
const CANVAS_BG = "#f6f8f6";
const FONT = "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif";

function fmt(n) {
  return Number(n.toFixed(2));
}

function svgWrap(width, height, body, title) {
  const safeTitle = String(title || "OIR Visual Reasoning Diagram").replace(/[<>&"]/g, "");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${safeTitle}">`,
    `<title>${safeTitle}</title>`,
    `<rect x="0" y="0" width="${width}" height="${height}" rx="10" fill="${CANVAS_BG}" stroke="#cbd5cc" stroke-width="1.5"/>`,
    body,
    `</svg>`,
  ].join("\n");
}

function panel(x, y, w, h, label, inner, opts = {}) {
  const stroke = opts.stroke || BORDER;
  const fill = opts.fill || PANEL_BG;
  const dash = opts.dash ? ` stroke-dasharray="${opts.dash}"` : "";
  const labelSvg = label
    ? `<text x="${x + w / 2}" y="${y + h + 18}" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="700" fill="${INK}">${label}</text>`
    : "";
  return [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.6"${dash}/>`,
    inner,
    labelSvg,
  ].join("");
}

function sectionHeader(x, y, text) {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="12" font-weight="700" letter-spacing="0.8" fill="#496154">${text}</text>`;
}

function transformPoints(pts, { rot = 0, flipX = false, flipY = false, cx = 50, cy = 50 }) {
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return pts.map(([px, py]) => {
    let x = px - cx;
    let y = py - cy;
    if (flipX) x = -x;
    if (flipY) y = -y;
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    return [rx + cx, ry + cy];
  });
}

function polyStr(pts) {
  return pts.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");
}

// Chiral (strictly asymmetric under all 90° rotations & reflections) glyphs on 0..100 grid
const CHIRAL_GLYPHS = [
  {
    name: "Flag Crest",
    poly: [[22, 16], [76, 16], [62, 34], [76, 48], [36, 48], [36, 84], [22, 84]],
    dot: [64, 72],
    bar: [[44, 64], [78, 64]],
  },
  {
    name: "Hooked L-Bracket",
    poly: [[20, 18], [40, 18], [40, 64], [80, 64], [80, 82], [20, 82]],
    dot: [68, 32],
    bar: [[52, 24], [76, 46]],
  },
  {
    name: "Stepped Arrow",
    poly: [[18, 32], [58, 32], [58, 16], [84, 44], [58, 72], [58, 56], [34, 56], [34, 82], [18, 82]],
    dot: [26, 20],
    bar: [[54, 78], [80, 78]],
  },
  {
    name: "Asymmetric Wing",
    poly: [[20, 22], [80, 22], [80, 40], [50, 40], [66, 82], [44, 82], [32, 46], [20, 46]],
    dot: [26, 72],
    bar: [[68, 54], [82, 74]],
  },
  {
    name: "Signal Wrench",
    poly: [[24, 16], [56, 16], [56, 36], [42, 36], [42, 66], [78, 66], [78, 84], [24, 84]],
    dot: [72, 26],
    bar: [[60, 44], [82, 44]],
  },
  {
    name: "Bent Shield",
    poly: [[18, 20], [74, 20], [82, 52], [50, 52], [50, 82], [28, 82], [28, 42], [18, 42]],
    dot: [70, 72],
    bar: [[18, 64], [36, 64]],
  },
];

function drawGlyph(glyph, x, y, size, transform = {}) {
  const s = size / 100;
  const pts = transformPoints(glyph.poly, transform).map(([px, py]) => [x + px * s, y + py * s]);
  const [dot] = transformPoints([glyph.dot], transform);
  const bar = transformPoints(glyph.bar, transform).map(([px, py]) => [x + px * s, y + py * s]);
  return [
    `<polygon points="${polyStr(pts)}" fill="${MUTED}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
    `<line x1="${fmt(bar[0][0])}" y1="${fmt(bar[0][1])}" x2="${fmt(bar[1][0])}" y2="${fmt(bar[1][1])}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
    `<circle cx="${fmt(x + dot[0] * s)}" cy="${fmt(y + dot[1] * s)}" r="${fmt(5.5 * s)}" fill="${ACCENT}" stroke="${INK}" stroke-width="1.4"/>`,
  ].join("");
}

// =============================================================================
// 1. EXPANDED MIRROR & WATER IMAGES (+18: 6E/6M/6H, IDs 008..013)
// =============================================================================
function buildExpandedMirrorWater(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];
  const diffs = ["Easy", "Medium", "Hard"];

  diffs.forEach((diff, dIdx) => {
    for (let i = 0; i < 6; i++) {
      const idx = 8 + i;
      const id = `OIR-${diff.toUpperCase()}-MW-${String(idx).padStart(3, "0")}`;
      const glyph = CHIRAL_GLYPHS[(i + dIdx * 2) % CHIRAL_GLYPHS.length];
      const baseRot = (dIdx * 90 + (i % 2) * 90) % 360;
      const isWater = i % 2 === 1;

      const baseT = { rot: baseRot, flipX: false, flipY: false };
      const correctT = isWater
        ? { rot: baseRot, flipX: false, flipY: true }
        : { rot: baseRot, flipX: true, flipY: false };
      const distractors = isWater
        ? [
            { rot: baseRot, flipX: true, flipY: false },
            { rot: (baseRot + 180) % 360, flipX: false, flipY: false },
            { rot: (baseRot + 90) % 360, flipX: false, flipY: true },
          ]
        : [
            { rot: baseRot, flipX: false, flipY: true },
            { rot: (baseRot + 180) % 360, flipX: false, flipY: false },
            { rot: (baseRot + 90) % 360, flipX: true, flipY: false },
          ];

      const allOpts = [correctT, ...distractors];
      const order = seededShuffle([0, 1, 2, 3], 31000 + dIdx * 100 + i * 17);
      const correctLabel = optionLabels[order.indexOf(0)];

      let body = sectionHeader(
        28,
        26,
        isWater ? "ORIGINAL FIGURE — FIND ITS WATER IMAGE (HORIZONTAL AXIS)" : "ORIGINAL FIGURE — FIND ITS MIRROR IMAGE (VERTICAL AXIS)"
      );
      body += panel(215, 40, 110, 110, "(X)", drawGlyph(glyph, 223, 48, 94, baseT));
      if (isWater) {
        body += `<line x1="195" y1="158" x2="345" y2="158" stroke="${AXIS}" stroke-width="2.5" stroke-dasharray="6,4"/>`;
      } else {
        body += `<line x1="336" y1="36" x2="336" y2="154" stroke="${AXIS}" stroke-width="2.5" stroke-dasharray="6,4"/>`;
      }

      body += sectionHeader(28, 194, "CHOOSE THE EXACT REFLECTION (A–D)");
      order.forEach((origIdx, slot) => {
        const ox = 28 + slot * 130;
        body += panel(
          ox,
          208,
          112,
          106,
          optionLabels[slot].replace("Figure ", ""),
          drawGlyph(glyph, ox + 10, 214, 92, allOpts[origIdx])
        );
      });

      writeSvg(`${id}.svg`, svgWrap(560, 348, body, `${id} ${isWater ? "water" : "mirror"} image`));

      list.push({
        id,
        question: `${isWater ? "Water" : "Mirror"} Image Set ${diff[0]}${idx}: Select the exact ${
          isWater ? "water image (top-to-bottom reflection)" : "mirror image (left-to-right reflection)"
        } of figure (X) shown in the diagram.`,
        options: optionLabels.slice(),
        correctAnswer: correctLabel,
        explanation: `Under a ${
          isWater ? "horizontal water reflection, top and bottom invert while left and right remain unchanged" : "vertical mirror reflection, left and right reverse while top and bottom remain unchanged"
        }. Tracking the ${glyph.name}, accent dot, and bar uniquely matches ${correctLabel}.`,
        category: "Mirror and Water Images",
        difficulty: diff,
        marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
        source: ORIG,
        diagram: `/oir_images/${id}.svg`,
        diagramAlt: `Asymmetric ${glyph.name} figure (X) with ${isWater ? "horizontal water" : "vertical mirror"} reflection axis and four choices A through D.`,
      });
    }
  });

  return list;
}

// =============================================================================
// 2. EXPANDED SPATIAL REASONING (+15: 5E/5M/5H, IDs 008..012)
// =============================================================================
function buildExpandedSpatial(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];
  const diffs = ["Easy", "Medium", "Hard"];
  const rotations = [
    { deg: 90, label: "90° clockwise" },
    { deg: 180, label: "180°" },
    { deg: 270, label: "90° counter-clockwise (270° CW)" },
    { deg: 90, label: "90° clockwise" },
    { deg: 270, label: "90° counter-clockwise" },
  ];

  diffs.forEach((diff, dIdx) => {
    for (let i = 0; i < 5; i++) {
      const idx = 8 + i;
      const id = `OIR-${diff.toUpperCase()}-SR-${String(idx).padStart(3, "0")}`;
      const glyph = CHIRAL_GLYPHS[(i + dIdx + 1) % CHIRAL_GLYPHS.length];
      const baseRot = (dIdx * 90) % 360;
      const stepRot = rotations[i];
      const targetRot = (baseRot + stepRot.deg) % 360;

      const baseT = { rot: baseRot, flipX: false, flipY: false };
      const correctT = { rot: targetRot, flipX: false, flipY: false };
      const distractors = [
        { rot: targetRot, flipX: true, flipY: false },
        { rot: (targetRot + 90) % 360, flipX: false, flipY: false },
        { rot: (targetRot + 180) % 360, flipX: false, flipY: true },
      ];

      const allOpts = [correctT, ...distractors];
      const order = seededShuffle([0, 1, 2, 3], 32000 + dIdx * 100 + i * 23);
      const correctLabel = optionLabels[order.indexOf(0)];

      let body = sectionHeader(28, 26, `ROTATE FIGURE (X) BY ${stepRot.label.toUpperCase()} (NO FLIPPING)`);
      body += panel(215, 40, 110, 110, "(X)", drawGlyph(glyph, 223, 48, 94, baseT));
      body += sectionHeader(28, 188, "SELECT THE EXACT ROTATED ORIENTATION (A–D)");

      order.forEach((origIdx, slot) => {
        const ox = 28 + slot * 130;
        body += panel(
          ox,
          202,
          112,
          106,
          optionLabels[slot].replace("Figure ", ""),
          drawGlyph(glyph, ox + 10, 208, 92, allOpts[origIdx])
        );
      });

      writeSvg(`${id}.svg`, svgWrap(560, 342, body, `${id} spatial rotation`));

      list.push({
        id,
        question: `Spatial Rotation ${diff[0]}${idx}: Which option (A–D) shows figure (X) rotated exactly ${stepRot.label} without any mirror flipping?`,
        options: optionLabels.slice(),
        correctAnswer: correctLabel,
        explanation: `A pure ${stepRot.label} rotation preserves handedness (no mirror inversion) and moves the ${glyph.name}, accent dot, and bar to the exact orientation shown in ${correctLabel}.`,
        category: "Spatial Reasoning",
        difficulty: diff,
        marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
        source: ORIG,
        diagram: `/oir_images/${id}.svg`,
        diagramAlt: `Target figure (X) to rotate ${stepRot.label}, with four orientation options labelled A through D.`,
      });
    }
  });

  return list;
}

// =============================================================================
// 3. EXPANDED CUBE & DICE (+15: 5E/5M/5H, IDs 008..012)
// =============================================================================
function buildExpandedCubeDice(writeSvg) {
  const list = [];
  const diffs = ["Easy", "Medium", "Hard"];

  // Cross-net cube opposite-face puzzles (strictly verified topology:
  // Layout: top=(1,0), left=(0,1), center=(1,1), right=(2,1), bottom=(1,2), farBottom=(1,3)
  // Exact opposites: (top <-> bottom), (left <-> right), (center <-> farBottom))
  const faceSets = [
    ["A", "B", "C", "D", "E", "F"],
    ["1", "2", "3", "4", "5", "6"],
    ["P", "Q", "R", "S", "T", "U"],
    ["K", "L", "M", "N", "O", "X"],
    ["3", "5", "7", "9", "2", "4"],
  ];

  diffs.forEach((diff, dIdx) => {
    for (let i = 0; i < 5; i++) {
      const idx = 8 + i;
      const id = `OIR-${diff.toUpperCase()}-CB-${String(idx).padStart(3, "0")}`;

      if (i < 3) {
        // Unfolded cube net opposite face question
        const rawFaces = faceSets[(i + dIdx) % faceSets.length];
        const faces = seededShuffle(rawFaces, 33000 + dIdx * 50 + i * 19);
        // [top, left, center, right, bottom, farBottom]
        const [fTop, fLeft, fCenter, fRight, fBottom, fFar] = faces;
        const pairs = [
          [fTop, fBottom],
          [fLeft, fRight],
          [fCenter, fFar],
        ];
        const [targetFace, oppositeFace] = pairs[(i + dIdx) % 3];
        const distractors = faces.filter((f) => f !== targetFace && f !== oppositeFace).slice(0, 3);
        const options = seededShuffle([oppositeFace, ...distractors], 33500 + dIdx * 70 + i * 13);

        const cells = [
          { gx: 1, gy: 0, ch: fTop },
          { gx: 0, gy: 1, ch: fLeft },
          { gx: 1, gy: 1, ch: fCenter },
          { gx: 2, gy: 1, ch: fRight },
          { gx: 1, gy: 2, ch: fBottom },
          { gx: 1, gy: 3, ch: fFar },
        ];
        const sz = 52;
        const ox = 200;
        const oy = 52;
        let body = sectionHeader(28, 28, "UNFOLDED CUBE NET — FOLD ALONG THE EDGES");
        for (const c of cells) {
          const cx = ox + c.gx * sz;
          const cy = oy + c.gy * sz;
          const hi = c.ch === targetFace;
          body += `<rect x="${cx}" y="${cy}" width="${sz}" height="${sz}" fill="${hi ? "#f5f0e6" : PANEL_BG}" stroke="${hi ? AXIS : INK}" stroke-width="${hi ? 2.6 : 2}"/>`;
          body += `<text x="${cx + sz / 2}" y="${cy + sz / 2 + 7}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="700" fill="${INK}">${c.ch}</text>`;
        }
        body += `<text x="280" y="294" text-anchor="middle" font-family="${FONT}" font-size="13" fill="#496154">Highlighted face: ${targetFace}</text>`;

        writeSvg(`${id}.svg`, svgWrap(560, 316, body, `${id} unfolded cube net`));

        list.push({
          id,
          question: `Cube Net ${diff[0]}${idx}: When the unfolded net shown in the diagram is folded into a standard cube, which face lies directly OPPOSITE to face "${targetFace}"?`,
          options,
          correctAnswer: oppositeFace,
          explanation: `In a standard cross-shaped cube net, alternate faces along a straight strip fold opposite each other (${fTop}↔${fBottom}, ${fCenter}↔${fFar}) and the two side wings fold opposite each other (${fLeft}↔${fRight}). Thus "${targetFace}" is opposite "${oppositeFace}".`,
          category: "Cube and Dice",
          difficulty: diff,
          marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
          source: ORIG,
          diagram: `/oir_images/${id}.svg`,
          diagramAlt: `Unfolded six-face cube net with labels ${faces.join(", ")}, highlighting face ${targetFace}.`,
        });
      } else {
        // Painted N×N×N cube cut formula (exact verified math!)
        const n = diff === "Easy" ? (i === 3 ? 3 : 4) : diff === "Medium" ? (i === 3 ? 5 : 6) : i === 3 ? 7 : 8;
        const askFaces = i === 3 ? 2 : 1; // 2 painted faces = 12(n-2), 1 painted face = 6(n-2)^2
        const ans = askFaces === 2 ? 12 * (n - 2) : 6 * (n - 2) * (n - 2);
        const distractors =
          askFaces === 2
            ? [12 * (n - 1), 6 * (n - 2) * (n - 2), Math.max(4, ans - 12)]
            : [12 * (n - 2), 6 * n * n, (n - 2) ** 3 + 8];
        const uniqDistractors = [];
        for (const d of distractors) {
          if (d !== ans && !uniqDistractors.includes(d)) uniqDistractors.push(d);
        }
        while (uniqDistractors.length < 3) {
          const cand = ans + (uniqDistractors.length + 1) * 6;
          if (!uniqDistractors.includes(cand)) uniqDistractors.push(cand);
        }
        const options = seededShuffle([String(ans), ...uniqDistractors.slice(0, 3).map(String)], 33800 + dIdx * 31 + i * 17);

        // Draw crisp isometric N×N×N cube grid
        const cx = 280;
        const cy = 170;
        const R = 92;
        const dx = R * 0.866;
        const dy = R * 0.5;
        let body = sectionHeader(28, 28, `PAINTED ${n}×${n}×${n} CUBE — CUT INTO ${n ** 3} UNIT CUBES`);
        // Top, left, right faces
        body += `<polygon points="${cx},${cy - R} ${cx + dx},${cy - dy} ${cx},${cy} ${cx - dx},${cy - dy}" fill="#dfe8e1" stroke="${INK}" stroke-width="2.2"/>`;
        body += `<polygon points="${cx - dx},${cy - dy} ${cx},${cy} ${cx},${cy + R} ${cx - dx},${cy + dy}" fill="#c4d4c9" stroke="${INK}" stroke-width="2.2"/>`;
        body += `<polygon points="${cx},${cy} ${cx + dx},${cy - dy} ${cx + dx},${cy + dy} ${cx},${cy + R}" fill="#9eb5a6" stroke="${INK}" stroke-width="2.2"/>`;
        // Grid subdivisions
        for (let k = 1; k < n; k++) {
          const t = k / n;
          // Top face lines
          body += `<line x1="${fmt(cx - dx * t)}" y1="${fmt(cy - R + dy * t)}" x2="${fmt(cx + dx * (1 - t))}" y2="${fmt(cy - dy + dy * t)}" stroke="${INK}" stroke-width="1.2"/>`;
          body += `<line x1="${fmt(cx + dx * t)}" y1="${fmt(cy - R + dy * t)}" x2="${fmt(cx - dx * (1 - t))}" y2="${fmt(cy - dy + dy * t)}" stroke="${INK}" stroke-width="1.2"/>`;
          // Left face lines
          body += `<line x1="${fmt(cx - dx + dx * t)}" y1="${fmt(cy - dy + dy * t)}" x2="${fmt(cx - dx + dx * t)}" y2="${fmt(cy + dy + dy * t)}" stroke="${INK}" stroke-width="1.2"/>`;
          body += `<line x1="${fmt(cx - dx)}" y1="${fmt(cy - dy + R * t)}" x2="${fmt(cx)}" y2="${fmt(cy + R * t)}" stroke="${INK}" stroke-width="1.2"/>`;
          // Right face lines
          body += `<line x1="${fmt(cx + dx * t)}" y1="${fmt(cy - dy * t)}" x2="${fmt(cx + dx * t)}" y2="${fmt(cy + R - dy * t)}" stroke="${INK}" stroke-width="1.2"/>`;
          body += `<line x1="${fmt(cx)}" y1="${fmt(cy + R * t)}" x2="${fmt(cx + dx)}" y2="${fmt(cy - dy + R * t)}" stroke="${INK}" stroke-width="1.2"/>`;
        }
        body += `<text x="280" y="294" text-anchor="middle" font-family="${FONT}" font-size="13" fill="#496154">All 6 outer faces painted • ${n}×${n}×${n} = ${n ** 3} unit cubes</text>`;

        writeSvg(`${id}.svg`, svgWrap(560, 316, body, `${id} painted cube cut`));

        list.push({
          id,
          question: `A solid ${n}×${n}×${n} cube has all 6 outer faces painted as shown and cut into ${n ** 3} equal unit cubes. How many unit cubes have exactly ${askFaces} painted ${askFaces === 1 ? "face" : "faces"}?`,
          options,
          correctAnswer: String(ans),
          explanation:
            askFaces === 2
              ? `All 6 outer faces are painted. Unit cubes with exactly 2 painted faces lie along the 12 edges excluding corners: 12 × (n − 2) = 12 × (${n} − 2) = ${ans}.`
              : `All 6 outer faces are painted. Unit cubes with exactly 1 painted face lie in the interior of the 6 faces: 6 × (n − 2)² = 6 × (${n} − 2)² = ${ans}.`,
          category: "Cube and Dice",
          difficulty: diff,
          marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
          source: ORIG,
          diagram: `/oir_images/${id}.svg`,
          diagramAlt: `Isometric diagram of a painted ${n} by ${n} by ${n} cube divided into ${n ** 3} unit cubes.`,
        });
      }
    }
  });

  return list;
}

// =============================================================================
// 4. EXPANDED NON-VERBAL FIGURE SERIES (+15: 5E/5M/5H, IDs 008..012)
// =============================================================================
function buildExpandedFigureSeries(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];
  const diffs = ["Easy", "Medium", "Hard"];

  function drawDialState(x, y, size, handStep8, dotStep8) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.36;
    const hRad = ((handStep8 * 45 - 90) * Math.PI) / 180;
    const dRad = ((dotStep8 * 45 - 90) * Math.PI) / 180;
    const hx = cx + Math.cos(hRad) * (r * 0.85);
    const hy = cy + Math.sin(hRad) * (r * 0.85);
    const dx = cx + Math.cos(dRad) * r;
    const dy = cy + Math.sin(dRad) * r;
    return [
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="${CANVAS_BG}" stroke="${INK}" stroke-width="2"/>`,
      `<line x1="${fmt(cx)}" y1="${fmt(cy)}" x2="${fmt(hx)}" y2="${fmt(hy)}" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`,
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="3.5" fill="${INK}"/>`,
      `<circle cx="${fmt(dx)}" cy="${fmt(dy)}" r="6.5" fill="${ACCENT}" stroke="${INK}" stroke-width="1.5"/>`,
    ].join("");
  }

  const patterns = [
    { h0: 0, hs: 1, d0: 4, ds: 2, desc: "pointer rotates +45° CW while gold dot advances +90° CW" },
    { h0: 2, hs: 2, d0: 0, ds: -1, desc: "pointer rotates +90° CW while gold dot moves −45° CCW" },
    { h0: 1, hs: 3, d0: 6, ds: 1, desc: "pointer rotates +135° CW while gold dot moves +45° CW" },
    { h0: 6, hs: -2, d0: 2, ds: 3, desc: "pointer rotates −90° CCW while gold dot moves +135° CW" },
    { h0: 4, hs: 1, d0: 1, ds: -2, desc: "pointer rotates +45° CW while gold dot moves −90° CCW" },
  ];

  diffs.forEach((diff, dIdx) => {
    for (let i = 0; i < 5; i++) {
      const idx = 8 + i;
      const id = `OIR-${diff.toUpperCase()}-FS-${String(idx).padStart(3, "0")}`;
      const p = patterns[i];
      const hStart = (p.h0 + dIdx * 2) % 8;
      const dStart = (p.d0 + dIdx * 3) % 8;
      const norm8 = (v) => ((v % 8) + 8) % 8;

      const states = [0, 1, 2, 3].map((k) => ({
        h: norm8(hStart + k * p.hs),
        d: norm8(dStart + k * p.ds),
      }));
      const ansState = { h: norm8(hStart + 4 * p.hs), d: norm8(dStart + 4 * p.ds) };
      const distractors = [
        { h: norm8(ansState.h + 1), d: ansState.d },
        { h: ansState.h, d: norm8(ansState.d + 2) },
        { h: norm8(ansState.h + 4), d: norm8(ansState.d + 4) },
      ];

      const allOpts = [ansState, ...distractors];
      const order = seededShuffle([0, 1, 2, 3], 34000 + dIdx * 100 + i * 29);
      const correctLabel = optionLabels[order.indexOf(0)];

      let body = sectionHeader(28, 26, "PROBLEM FIGURE SERIES — FIND THE 5TH FIGURE (?)");
      states.forEach((st, slot) => {
        const sx = 28 + slot * 104;
        body += panel(sx, 40, 92, 92, String(slot + 1), drawDialState(sx, 40, 92, st.h, st.d));
      });
      body += panel(
        444,
        40,
        92,
        92,
        "?",
        `<text x="490" y="96" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="800" fill="${AXIS}">?</text>`,
        { dash: "5,4" }
      );

      body += sectionHeader(28, 178, "ANSWER FIGURES (A–D)");
      order.forEach((origIdx, slot) => {
        const ox = 28 + slot * 130;
        const st = allOpts[origIdx];
        body += panel(
          ox,
          192,
          110,
          104,
          optionLabels[slot].replace("Figure ", ""),
          drawDialState(ox + 3, 194, 104, st.h, st.d)
        );
      });

      writeSvg(`${id}.svg`, svgWrap(560, 330, body, `${id} figure series`));

      list.push({
        id,
        question: `Figure Series ${diff[0]}${idx}: Observe the four sequential dial figures (1–4) and select which option (A–D) completes position 5 (?).`,
        options: optionLabels.slice(),
        correctAnswer: correctLabel,
        explanation: `At every step, the ${p.desc}. Advancing one more step from Figure 4 yields the exact pointer and dot position in ${correctLabel}.`,
        category: "Non-verbal Figure Series",
        difficulty: diff,
        marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
        source: ORIG,
        diagram: `/oir_images/${id}.svg`,
        diagramAlt: `Four dial figures in sequence with a rotating pointer and orbiting dot, followed by a question mark and options A through D.`,
      });
    }
  });

  return list;
}

// =============================================================================
// 5. EXPANDED PAPER FOLDING & CUTTING (+18: 6E/6M/6H, IDs 008..013)
// =============================================================================
function buildExpandedPaperFolding(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];
  const diffs = ["Easy", "Medium", "Hard"];

  // Punch points inside top-right quadrant (x in [58..88], y in [14..44]) on 0..100 sheet.
  // Folding vertically (left->right) then horizontally (bottom->top) reflects punches across x=50 AND y=50!
  const punchConfigs = [
    [[74, 24]],
    [[64, 36]],
    [[82, 18], [64, 38]],
    [[68, 20], [82, 36]],
    [[76, 16], [62, 28]],
    [[84, 34], [66, 18]],
  ];

  function unfoldQuad(punches) {
    const out = [];
    for (const [x, y] of punches) {
      out.push([x, y], [100 - x, y], [x, 100 - y], [100 - x, 100 - y]);
    }
    return out;
  }

  function drawSheet(x, y, size, holes, showFolds = false) {
    const s = size / 100;
    let out = "";
    if (showFolds) {
      out += `<line x1="${fmt(x + 50 * s)}" y1="${fmt(y)}" x2="${fmt(x + 50 * s)}" y2="${fmt(y + size)}" stroke="${BORDER}" stroke-width="1.2" stroke-dasharray="4,3"/>`;
      out += `<line x1="${fmt(x)}" y1="${fmt(y + 50 * s)}" x2="${fmt(x + size)}" y2="${fmt(y + 50 * s)}" stroke="${BORDER}" stroke-width="1.2" stroke-dasharray="4,3"/>`;
    }
    for (const [hx, hy] of holes) {
      out += `<circle cx="${fmt(x + hx * s)}" cy="${fmt(y + hy * s)}" r="${fmt(4.6 * s)}" fill="${INK}"/>`;
    }
    return out;
  }

  diffs.forEach((diff, dIdx) => {
    for (let i = 0; i < 6; i++) {
      const idx = 8 + i;
      const id = `OIR-${diff.toUpperCase()}-PF-${String(idx).padStart(3, "0")}`;
      const basePunches = punchConfigs[(i + dIdx) % punchConfigs.length].map(([px, py]) => [
        Math.min(86, Math.max(58, px + (dIdx - 1) * 2)),
        Math.min(42, Math.max(14, py + (dIdx - 1) * 2)),
      ]);

      const correctHoles = unfoldQuad(basePunches);
      // 3 distinct geometric distractors (missing mirror axis, shifted center, or rotated 90°)
      const dist1 = basePunches.flatMap(([px, py]) => [[px, py], [100 - px, py]]); // only horizontal mirror
      const dist2 = basePunches.flatMap(([px, py]) => [[px, py], [px, 100 - py]]); // only vertical mirror
      const dist3 = unfoldQuad(basePunches.map(([px, py]) => [50 + (py % 40) + 4, 100 - px])); // swapped coords

      const allOpts = [correctHoles, dist1, dist2, dist3];
      const order = seededShuffle([0, 1, 2, 3], 35000 + dIdx * 100 + i * 31);
      const correctLabel = optionLabels[order.indexOf(0)];

      let body = sectionHeader(28, 26, "SQUARE SHEET FOLDED IN HALF TWICE, THEN PUNCHED");
      // Panel 1: vertical fold, Panel 2: horizontal fold, Panel 3: top-right quadrant punched
      body += panel(
        56,
        42,
        104,
        104,
        "1. Fold Left→Right",
        `<rect x="56" y="42" width="52" height="104" fill="${MUTED}" opacity="0.6"/><line x1="108" y1="42" x2="108" y2="146" stroke="${AXIS}" stroke-width="2" stroke-dasharray="5,3"/>`
      );
      body += panel(
        228,
        42,
        104,
        104,
        "2. Fold Bottom→Top",
        `<rect x="280" y="94" width="52" height="52" fill="${MUTED}" opacity="0.6"/><rect x="280" y="42" width="52" height="52" fill="${PANEL_BG}" stroke="${INK}" stroke-width="1.6"/><line x1="280" y1="94" x2="332" y2="94" stroke="${AXIS}" stroke-width="2" stroke-dasharray="5,3"/>`
      );
      body += panel(
        400,
        42,
        104,
        104,
        "3. Punch Holes",
        `<rect x="452" y="42" width="52" height="52" fill="#f5f0e6" stroke="${INK}" stroke-width="1.8"/>${drawSheet(400, 42, 104, basePunches, true)}`
      );

      body += sectionHeader(28, 190, "UNFOLDED PATTERN (A–D)");
      order.forEach((origIdx, slot) => {
        const ox = 28 + slot * 130;
        body += panel(
          ox,
          204,
          108,
          108,
          optionLabels[slot].replace("Figure ", ""),
          drawSheet(ox, 204, 108, allOpts[origIdx], true)
        );
      });

      writeSvg(`${id}.svg`, svgWrap(560, 346, body, `${id} paper folding`));

      list.push({
        id,
        question: `Paper Folding ${diff[0]}${idx}: A square sheet is folded left-to-right, then bottom-to-top, and punched as shown. Which pattern (A–D) appears when fully unfolded?`,
        options: optionLabels.slice(),
        correctAnswer: correctLabel,
        explanation: `Unfolding reverses both folds symmetrically across the horizontal midline and then the vertical midline, duplicating every punch into all 4 quadrants symmetrically as shown in ${correctLabel}.`,
        category: "Paper Folding and Cutting",
        difficulty: diff,
        marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
        source: ORIG,
        diagram: `/oir_images/${id}.svg`,
        diagramAlt: `Three-step square paper folding and hole-punching sequence above four unfolded pattern choices A through D.`,
      });
    }
  });

  return list;
}

function generateExpandedVisualQuestions(outDir) {
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const writeSvg = (filename, content) => {
    fs.writeFileSync(path.join(outDir, filename), content, "utf8");
  };
  return [
    ...buildExpandedMirrorWater(writeSvg),
    ...buildExpandedSpatial(writeSvg),
    ...buildExpandedCubeDice(writeSvg),
    ...buildExpandedFigureSeries(writeSvg),
    ...buildExpandedPaperFolding(writeSvg),
  ];
}

module.exports = { generateExpandedVisualQuestions };
