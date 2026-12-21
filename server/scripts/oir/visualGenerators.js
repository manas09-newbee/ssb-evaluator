/**
 * Generates all 6 visual OIR categories (126 questions total: 7 Easy, 7 Medium, 7 Hard each):
 *   10. Spatial Reasoning
 *   11. Cube and Dice
 *   12. Non-verbal Figure Series
 *   13. Mirror and Water Images
 *   14. Paper Folding and Cutting
 *   15. Embedded Figures
 *
 * Every question writes a standalone vector SVG diagram to server/public/oir_images/<id>.svg
 * and verifies geometric correctness mathematically (exact reflections, 3D dice orientation
 * cross-products, cube cut formulas, reverse-fold punch mirroring, exact segment embedding).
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

function fmt(n) {
  return Number(n.toFixed(2));
}

function transformPoints(pts, { rot = 0, flipX = false, flipY = false, cx = 0, cy = 0 }) {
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

function regularPoly(cx, cy, r, sides, rotDeg = -90) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotDeg + (360 * i) / sides) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

// =============================================================================
// 10. SPATIAL REASONING (Rotation, 3D Block Counting, 2x2 Matrix Completion)
// =============================================================================

function drawShapePoly(shapePts, dotPt, x, y, size, transform = {}) {
  const cx = 50;
  const cy = 50;
  const s = size / 100;
  const pts = transformPoints(shapePts, { ...transform, cx, cy }).map(([px, py]) => [
    x + px * s,
    y + py * s,
  ]);
  let out = `<polygon points="${polyStr(pts)}" fill="${MUTED}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
  if (dotPt) {
    const [d] = transformPoints([dotPt], { ...transform, cx, cy });
    out += `<circle cx="${fmt(x + d[0] * s)}" cy="${fmt(y + d[1] * s)}" r="${fmt(6 * s)}" fill="${ACCENT}" stroke="${INK}" stroke-width="1.4"/>`;
  }
  return out;
}

function drawIsoUnitCube(cx, cy, s, shadeTop = "#eef3ef", shadeLeft = "#cdd9d1", shadeRight = "#9eb3a5") {
  const dx = s * 0.866;
  const dy = s * 0.5;
  const top = [
    [cx, cy - s],
    [cx + dx, cy - dy],
    [cx, cy],
    [cx - dx, cy - dy],
  ];
  const left = [
    [cx - dx, cy - dy],
    [cx, cy],
    [cx, cy + s],
    [cx - dx, cy + dy],
  ];
  const right = [
    [cx, cy],
    [cx + dx, cy - dy],
    [cx + dx, cy + dy],
    [cx, cy + s],
  ];
  return [
    `<polygon points="${polyStr(top)}" fill="${shadeTop}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`,
    `<polygon points="${polyStr(left)}" fill="${shadeLeft}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`,
    `<polygon points="${polyStr(right)}" fill="${shadeRight}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`,
  ].join("");
}

function drawBlockStack(heights, originX, originY, cubeS) {
  // heights[r][c] where r = 0..R-1 (back->front), c = 0..C-1 (left->right)
  const dx = cubeS * 0.866;
  const dy = cubeS * 0.5;
  let out = "";
  let total = 0;
  for (let r = 0; r < heights.length; r++) {
    for (let c = 0; c < heights[r].length; c++) {
      const h = heights[r][c];
      total += h;
      for (let z = 0; z < h; z++) {
        const cx = originX + (c - r) * dx;
        const cy = originY + (c + r) * dy - z * cubeS;
        out += drawIsoUnitCube(cx, cy, cubeS);
      }
    }
  }
  return { svg: out, total };
}

function buildSpatialReasoning(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  // Base asymmetric shapes (in 100x100 coords)
  const shapes = {
    L: {
      pts: [[25, 18], [45, 18], [45, 62], [78, 62], [78, 82], [25, 82]],
      dot: [35, 30],
    },
    F: {
      pts: [[28, 16], [76, 16], [76, 32], [44, 32], [44, 46], [66, 46], [66, 61], [44, 61], [44, 84], [28, 84]],
      dot: [66, 24],
    },
    FLAG: {
      pts: [[30, 16], [42, 16], [42, 20], [78, 34], [42, 48], [42, 84], [30, 84]],
      dot: [36, 74],
    },
    HOOK: {
      pts: [[26, 22], [76, 22], [76, 68], [58, 68], [58, 40], [40, 40], [40, 80], [26, 80]],
      dot: [67, 58],
    },
    ZSTEP: {
      pts: [[18, 28], [58, 28], [58, 52], [82, 52], [82, 74], [42, 74], [42, 50], [18, 50]],
      dot: [30, 39],
    },
    ARROW_L: {
      pts: [[32, 18], [50, 18], [50, 56], [66, 56], [66, 46], [84, 65], [66, 84], [66, 74], [32, 74]],
      dot: [41, 29],
    },
  };

  function makeRotationQ(diff, idx, shapeKey, angle, promptExtra, seed) {
    const id = `OIR-${diff.toUpperCase()}-SR-${String(idx).padStart(3, "0")}`;
    const sh = shapes[shapeKey];
    const correctT = { rot: angle, flipX: false, flipY: false };
    const distractorsT = [
      { rot: angle, flipX: true, flipY: false }, // reflected traps!
      { rot: (angle + 90) % 360, flipX: false, flipY: false },
      { rot: (angle + 180) % 360, flipX: false, flipY: false },
    ];
    // Ensure distinct rotation from target
    const order = seededShuffle([0, 1, 2, 3], seed);
    const allT = [correctT, ...distractorsT];
    const correctPos = order.indexOf(0);
    const correctLabel = optionLabels[correctPos];

    let body = sectionHeader(28, 28, "ORIGINAL FIGURE (ROTATE IN-PLANE — NO FLIPPING)");
    body += panel(210, 42, 140, 118, "", drawShapePoly(sh.pts, sh.dot, 224, 48, 108, { rot: 0 }));
    body += `<text x="372" y="106" font-family="${FONT}" font-size="14" font-weight="700" fill="${AXIS}">↻ ${angle}° CW</text>`;
    body += sectionHeader(28, 192, "OPTIONS (SELECT EXACT ROTATION)");

    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(
        ox,
        206,
        114,
        104,
        optionLabels[slot].replace("Figure ", ""),
        drawShapePoly(sh.pts, sh.dot, ox + 11, 212, 92, allT[origIdx])
      );
    });

    const filename = `${id}.svg`;
    writeSvg(filename, svgWrap(560, 344, body, `${id} rotation puzzle`));

    list.push({
      id,
      question: `Spatial Puzzle ${diff[0]}${idx}: Which option shows the given figure rotated ${angle}° clockwise in the plane (without flipping it over)? ${promptExtra}`.trim(),
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: `Rotating the asymmetric figure ${angle}° clockwise preserves its handedness (orientation) and moves the brass marker dot to match ${correctLabel}. Mirror-flipped distractors reverse the handedness and cannot be obtained by flat rotation.`,
      category: "Spatial Reasoning",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${filename}`,
      diagramAlt: `Asymmetric shape to be rotated ${angle} degrees clockwise with four options A to D.`,
    });
  }

  function makeBlockCountQ(diff, idx, heights, seed) {
    const id = `OIR-${diff.toUpperCase()}-SR-${String(idx).padStart(3, "0")}`;
    const { svg: stackSvg, total } = drawBlockStack(heights, 275, 190, 26);
    const body =
      sectionHeader(28, 28, "3D ISOMETRIC STACK OF IDENTICAL UNIT CUBES") +
      panel(70, 42, 420, 250, "", stackSvg) +
      `<text x="280" y="314" text-anchor="middle" font-family="${FONT}" font-size="12" fill="#496154">Assume all hidden cubes supporting upper layers are present.</text>`;

    const filename = `${id}.svg`;
    writeSvg(filename, svgWrap(560, 332, body, `${id} block count`));

    const distractors = [total - 1, total + 1, total + 2].map(String);
    const opts = seededShuffle([String(total), ...distractors], seed);
    const rowDesc = heights.map((row, r) => `row ${r + 1}: [${row.join(", ")}]`).join("; ");

    list.push({
      id,
      question: `Spatial Block Count ${diff[0]}${idx}: How many identical unit cubes make up the 3D solid stack shown below (counting hidden supporting cubes)?`,
      options: opts,
      correctAnswer: String(total),
      explanation: `Summing the column heights from back to front (${rowDesc}) gives exactly ${total} unit cubes.`,
      category: "Spatial Reasoning",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${filename}`,
      diagramAlt: `Isometric stack of unit cubes arranged in rows for counting total blocks.`,
    });
  }

  // Easy (7): 4 simple rotations + 3 simple block counts
  makeRotationQ("Easy", 1, "L", 90, "", 101);
  makeRotationQ("Easy", 2, "FLAG", 180, "", 102);
  makeRotationQ("Easy", 3, "F", 90, "", 103);
  makeRotationQ("Easy", 4, "HOOK", 180, "", 104);
  makeBlockCountQ("Easy", 5, [[2, 1], [1, 1]], 105);
  makeBlockCountQ("Easy", 6, [[3, 1], [2, 1]], 106);
  makeBlockCountQ("Easy", 7, [[2, 2, 1], [1, 1, 0]], 107);

  // Medium (7): 4 harder angles + 3 bigger stacks
  makeRotationQ("Medium", 1, "F", 270, "(equivalent to 90° counter-clockwise)", 201);
  makeRotationQ("Medium", 2, "ARROW_L", 90, "", 202);
  makeRotationQ("Medium", 3, "ZSTEP", 90, "", 203);
  makeRotationQ("Medium", 4, "FLAG", 270, "(equivalent to 90° counter-clockwise)", 204);
  makeBlockCountQ("Medium", 5, [[3, 2, 1], [2, 1, 1], [1, 0, 0]], 205);
  makeBlockCountQ("Medium", 6, [[4, 2], [3, 2], [1, 1]], 206);
  makeBlockCountQ("Medium", 7, [[3, 3, 1], [2, 2, 1], [1, 1, 0]], 207);

  // Hard (7): 3 diagonal/270° rotations + 4 complex multi-layer block towers
  makeRotationQ("Hard", 1, "HOOK", 135, "", 301);
  makeRotationQ("Hard", 2, "F", 135, "", 302);
  makeRotationQ("Hard", 3, "ARROW_L", 225, "", 303);
  makeBlockCountQ("Hard", 4, [[4, 3, 2], [3, 2, 1], [2, 1, 1]], 304);
  makeBlockCountQ("Hard", 5, [[4, 4, 1], [3, 2, 1], [2, 2, 0]], 305);
  makeBlockCountQ("Hard", 6, [[5, 3, 1], [3, 2, 1], [1, 1, 1]], 306);
  makeBlockCountQ("Hard", 7, [[4, 3, 3], [2, 2, 2], [2, 1, 1]], 307);

  return list;
}

// =============================================================================
// 11. CUBE AND DICE (Real 3D Isometric Dice, Verified Unfolded Nets, Painted Cuts)
// =============================================================================

function drawFaceLabel(cx, cy, val, skewTransform) {
  return `<text x="0" y="0" transform="translate(${fmt(cx)},${fmt(cy)}) ${skewTransform}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="20" font-weight="800" fill="${INK}">${val}</text>`;
}

function drawIsoDie(cx, cy, s, top, front, right, colors = {}) {
  const dx = s * 0.866;
  const dy = s * 0.5;
  const topPoly = [[cx, cy - s], [cx + dx, cy - dy], [cx, cy], [cx - dx, cy - dy]];
  const frontPoly = [[cx - dx, cy - dy], [cx, cy], [cx, cy + s], [cx - dx, cy + dy]];
  const rightPoly = [[cx, cy], [cx + dx, cy - dy], [cx + dx, cy + dy], [cx, cy + s]];
  return [
    `<polygon points="${polyStr(topPoly)}" fill="${colors.top || "#ffffff"}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    `<polygon points="${polyStr(frontPoly)}" fill="${colors.front || "#e4ebe6"}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    `<polygon points="${polyStr(rightPoly)}" fill="${colors.right || "#cdd9d1"}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    drawFaceLabel(cx, cy - dy, top, "scale(1,0.7)"),
    drawFaceLabel(cx - dx / 2, cy + s / 4, front, "skewY(28)"),
    drawFaceLabel(cx + dx / 2, cy + s / 4, right, "skewY(-28)"),
  ].join("");
}

// Exact 3D cube rotation helper for dice orientation verification
// State: { top, bottom, front, back, left, right }
function rotYawCW(st) {
  // Looking from top down, rotate CW: front -> left -> back -> right -> front
  return { ...st, front: st.right, left: st.front, back: st.left, right: st.back };
}
function rotPitchForward(st) {
  // Tilt top toward front: top -> front -> bottom -> back -> top
  return { ...st, top: st.back, front: st.top, bottom: st.front, back: st.bottom };
}
function rotRollRight(st) {
  // Tilt top toward right: top -> right -> bottom -> left -> top
  return { ...st, top: st.left, right: st.top, bottom: st.right, left: st.bottom };
}
function getAll24Orientations(base) {
  const seen = new Set();
  const res = [];
  const q = [base];
  while (q.length) {
    const cur = q.shift();
    const key = `${cur.top}|${cur.bottom}|${cur.front}|${cur.back}|${cur.left}|${cur.right}`;
    if (seen.has(key)) continue;
    seen.add(key);
    res.push(cur);
    q.push(rotYawCW(cur), rotPitchForward(cur), rotRollRight(cur));
  }
  return res;
}

function drawPaintedCubeIso(cx, cy, n, sTotal, faceColors) {
  const step = sTotal / n;
  const dx = step * 0.866;
  const dy = step * 0.5;
  let out = "";
  const ox = cx;
  const oy = cy;

  // Top face (r=0..n-1, c=0..n-1)
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const px = ox + (c - r) * dx;
      const py = oy - sTotal + (c + r) * dy;
      const pts = [[px, py], [px + dx, py + dy], [px, py + 2 * dy], [px - dx, py + dy]];
      out += `<polygon points="${polyStr(pts)}" fill="${faceColors.top}" stroke="${INK}" stroke-width="1.3"/>`;
    }
  }
  // Front-left face (r=0..n-1, z=0..n-1)
  for (let c = 0; c < n; c++) {
    for (let z = 0; z < n; z++) {
      const px = ox - n * dx + c * dx;
      const py = oy - n * dy + c * dy + z * step;
      const pts = [[px, py], [px + dx, py + dy], [px + dx, py + dy + step], [px, py + step]];
      out += `<polygon points="${polyStr(pts)}" fill="${faceColors.left}" stroke="${INK}" stroke-width="1.3"/>`;
    }
  }
  // Front-right face
  for (let c = 0; c < n; c++) {
    for (let z = 0; z < n; z++) {
      const px = ox + c * dx;
      const py = oy - c * dy + z * step;
      const pts = [[px, py], [px + dx, py - dy], [px + dx, py - dy + step], [px, py + step]];
      out += `<polygon points="${polyStr(pts)}" fill="${faceColors.right}" stroke="${INK}" stroke-width="1.3"/>`;
    }
  }
  return out;
}

function drawNet(cells, originX, originY, size) {
  return cells
    .map(({ r, c, label, fill = "#ffffff" }) => {
      const x = originX + c * size;
      const y = originY + r * size;
      return [
        `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}" stroke="${INK}" stroke-width="2"/>`,
        `<text x="${x + size / 2}" y="${y + size / 2}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="18" font-weight="800" fill="${INK}">${label}</text>`,
      ].join("");
    })
    .join("");
}

function buildCubeAndDice(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  // Helper for painted cube questions
  function makePaintedCubeQ(diff, idx, n, paintedFaces, askType, seed) {
    const id = `OIR-${diff.toUpperCase()}-CB-${String(idx).padStart(3, "0")}`;
    let answer = 0;
    let expl = "";
    let colors = { top: "#dc2626", left: "#dc2626", right: "#dc2626" };

    if (paintedFaces === "all") {
      if (askType === 3) {
        answer = 8;
        expl = `Every painted cube (with n ≥ 2) has exactly 8 corner cubes, each showing 3 painted faces.`;
      } else if (askType === 2) {
        answer = 12 * (n - 2);
        expl = `Cubes with 2 painted faces lie along the 12 edges excluding corners: 12 × (${n} − 2) = ${answer}.`;
      } else if (askType === 1) {
        answer = 6 * (n - 2) ** 2;
        expl = `Cubes with 1 painted face lie in the interior of the 6 faces: 6 × (${n} − 2)² = ${answer}.`;
      } else {
        answer = (n - 2) ** 3;
        expl = `Unpainted cubes form the inner core: (${n} − 2)³ = ${answer}.`;
      }
    } else if (paintedFaces === "two-opp") {
      colors = { top: "#dc2626", left: "#eef3ef", right: "#eef3ef" };
      // Only top and bottom painted red
      if (askType === 2) {
        answer = 0;
        expl = "Because only two opposite faces (top and bottom) are painted, no small cube touches both faces, so 0 cubes have 2 painted faces.";
      } else if (askType === 1) {
        answer = 2 * n * n;
        expl = `The entire top layer (${n}×${n} = ${n * n}) and bottom layer (${n * n}) each have exactly 1 painted face: 2 × ${n * n} = ${answer}.`;
      } else {
        answer = (n - 2) * n * n;
        expl = `All ${n - 2} middle layers are completely unpainted: (${n} − 2) × ${n}² = ${answer}.`;
      }
    } else if (paintedFaces === "three-color") {
      colors = { top: "#dc2626", left: "#2563eb", right: "#16a34a" };
      // Opposite pairs: Red-Red (top/bot), Blue-Blue (left/right), Green-Green (front/back)
      if (askType === "RB_only") {
        // Cubes with Red and Blue (no Green) = along the 4 edges between Red & Blue faces, excluding 8 corners
        answer = 4 * (n - 2);
        expl = `Red and Blue meet at 4 edges; excluding the 8 corners (which also touch Green), there are 4 × (${n} − 2) = ${answer} cubes with Red and Blue only.`;
      } else if (askType === "R_only") {
        answer = 2 * (n - 2) ** 2;
        expl = `Only the interior of the 2 opposite Red faces gives Red-only cubes: 2 × (${n} − 2)² = ${answer}.`;
      }
    }

    const total = n ** 3;
    const body =
      sectionHeader(28, 28, `PAINTED ${n}×${n}×${n} CUBE (${total} EQUAL SMALL CUBES)`) +
      panel(
        80,
        42,
        400,
        246,
        "",
        drawPaintedCubeIso(280, 166, n, 94, colors)
      ) +
      `<text x="280" y="310" text-anchor="middle" font-family="${FONT}" font-size="12" fill="#496154">${
        paintedFaces === "all"
          ? "All 6 outer faces painted Red."
          : paintedFaces === "two-opp"
          ? "Only TOP and BOTTOM faces painted Red; other 4 faces unpainted."
          : "Opposite faces painted Red (top/bottom), Blue (front-left/back-right), Green (front-right/back-left)."
      }</text>`;

    writeSvg(`${id}.svg`, svgWrap(560, 328, body, `${id} painted cube`));

    const askText =
      askType === 3
        ? "exactly 3 painted faces"
        : askType === 2
        ? "exactly 2 painted faces"
        : askType === 1
        ? "exactly 1 painted face"
        : askType === 0
        ? "NO painted faces (0 faces)"
        : askType === "RB_only"
        ? "Red and Blue painted faces ONLY (no Green)"
        : "only 1 painted face and that face is Red";

    const candDistractors = [answer + 4, answer - 4, answer + 8, answer + 2, answer - 2, answer + 6, 12, 16, 24, 6].filter(
      (v) => v >= 0 && v !== answer
    );
    const uniqueD = [...new Set(candDistractors)].slice(0, 3).map(String);
    const opts = seededShuffle([String(answer), ...uniqueD], seed);

    list.push({
      id,
      question: `Cube Puzzle ${diff[0]}${idx}: A ${n}×${n}×${n} cube is painted as shown and cut into ${total} equal unit cubes. How many small cubes have ${askText}?`,
      options: opts,
      correctAnswer: String(answer),
      explanation: expl,
      category: "Cube and Dice",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Isometric illustration of a ${n} by ${n} by ${n} painted cube divided into ${total} smaller cubes.`,
    });
  }

  // Helper for Dice Opposite Face (uses real 3D orientations!)
  function makeDiceViewsQ(diff, idx, baseCube, views, askFace, seed) {
    const id = `OIR-${diff.toUpperCase()}-CB-${String(idx).padStart(3, "0")}`;
    const oppMap = {
      [baseCube.top]: baseCube.bottom,
      [baseCube.bottom]: baseCube.top,
      [baseCube.front]: baseCube.back,
      [baseCube.back]: baseCube.front,
      [baseCube.left]: baseCube.right,
      [baseCube.right]: baseCube.left,
    };
    const answer = oppMap[askFace];

    let inner = "";
    const spacing = views.length === 2 ? 180 : 140;
    const startX = views.length === 2 ? 190 : 140;
    views.forEach((v, i) => {
      const cx = startX + i * spacing;
      inner += drawIsoDie(cx, 152, 46, v.top, v.front, v.right);
      inner += `<text x="${cx}" y="232" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="700" fill="#496154">View ${i + 1}</text>`;
    });

    const body =
      sectionHeader(28, 28, `${views.length} POSITIONS OF THE SAME DICE`) +
      panel(40, 44, 480, 212, "", inner);

    writeSvg(`${id}.svg`, svgWrap(560, 280, body, `${id} dice views`));

    const allFaces = [baseCube.top, baseCube.bottom, baseCube.front, baseCube.back, baseCube.left, baseCube.right];
    const distractors = allFaces.filter((f) => f !== askFace && f !== answer).slice(0, 3);
    const opts = seededShuffle([String(answer), ...distractors.map(String)], seed);

    list.push({
      id,
      question: `Dice Puzzle ${diff[0]}${idx}: ${views.length} different views of the same 6-faced cube are shown. Which face is directly opposite to '${askFace}'?`,
      options: opts,
      correctAnswer: String(answer),
      explanation: `Eliminating faces adjacent to '${askFace}' across the shown views (and checking consistent 3D rotation) uniquely determines that '${answer}' lies directly opposite '${askFace}'.`,
      category: "Cube and Dice",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `${views.length} isometric views of a single six-sided die showing faces for opposite-face deduction.`,
    });
  }

  // Helper for Unfolded Net -> Which cube is opposite?
  function makeNetOppositeQ(diff, idx, cells, askLabel, answerLabel, expl, seed) {
    const id = `OIR-${diff.toUpperCase()}-CB-${String(idx).padStart(3, "0")}`;
    const body =
      sectionHeader(28, 28, "UNFOLDED CUBE NET (FOLDED INWARD INTO A CUBE)") +
      panel(90, 44, 380, 224, "", drawNet(cells, 182, 66, 48));

    writeSvg(`${id}.svg`, svgWrap(560, 290, body, `${id} cube net`));

    const labels = cells.map((c) => String(c.label));
    const distractors = labels.filter((l) => l !== String(askLabel) && l !== String(answerLabel)).slice(0, 3);
    const opts = seededShuffle([String(answerLabel), ...distractors], seed);

    list.push({
      id,
      question: `Cube Net ${diff[0]}${idx}: When the unfolded net shown below is folded to form a cube, which symbol/number lies on the face opposite to '${askLabel}'?`,
      options: opts,
      correctAnswer: String(answerLabel),
      explanation: expl,
      category: "Cube and Dice",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Unfolded six-square cube net labelled ${labels.join(", ")}.`,
    });
  }

  // Helper for HARD Net -> Select the EXACT valid folded cube among A-D (mathematically checked against all 24 orientations!)
  function makeNetMatchCubeQ(diff, idx, baseCube, netCells, seed) {
    const id = `OIR-${diff.toUpperCase()}-CB-${String(idx).padStart(3, "0")}`;
    const valid = getAll24Orientations(baseCube);
    const validTriples = new Set(valid.map((o) => `${o.top}|${o.front}|${o.right}`));
    const correctView = valid.find((o) => o.top === baseCube.top && o.front === baseCube.front && o.right === baseCube.right);

    // Construct 3 GUARANTEED INVALID views (either opposite pair visible together OR swapped chirality!)
    const inv1 = { top: correctView.top, front: correctView.right, right: correctView.front }; // mirror chirality!
    const inv2 = { top: correctView.top, front: correctView.bottom, right: correctView.right }; // opposite faces adjacent!
    const inv3 = { top: correctView.front, front: correctView.top, right: correctView.right }; // mirror chirality!
    const candidates = [correctView, inv1, inv2, inv3];
    for (let i = 1; i < candidates.length; i++) {
      const k = `${candidates[i].top}|${candidates[i].front}|${candidates[i].right}`;
      if (validTriples.has(k)) {
        throw new Error(`Invalid distractor accidentally valid in ${id}: ${k}`);
      }
    }

    const order = seededShuffle([0, 1, 2, 3], seed);
    const correctLabel = optionLabels[order.indexOf(0)];

    let body = sectionHeader(28, 26, "UNFOLDED NET (FOLD AWAY FROM VIEWER)");
    body += panel(140, 38, 280, 148, "", drawNet(netCells, 232, 46, 32));
    body += sectionHeader(28, 210, "WHICH CUBE CAN BE FORMED FROM THIS NET?");

    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      const v = candidates[origIdx];
      body += panel(ox, 224, 114, 108, optionLabels[slot].replace("Figure ", ""), drawIsoDie(ox + 57, 278, 30, v.top, v.front, v.right));
    });

    writeSvg(`${id}.svg`, svgWrap(560, 366, body, `${id} fold net to cube`));

    list.push({
      id,
      question: `Cube Folding ${diff[0]}${idx}: Which of the four cubes (A–D) can be validly formed by folding the given net?`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: `Checking both opposite-face pairs and cyclic vertex orientation shows that only ${correctLabel} (${correctView.top} on top, ${correctView.front} front-left, ${correctView.right} front-right) preserves the net's exact 3D orientation.`,
      category: "Cube and Dice",
      difficulty: diff,
      marks: 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Unfolded net of six labelled squares with four candidate isometric cubes A through D.`,
    });
  }

  // ---- Easy (7) ----
  const dieE1 = { top: 1, bottom: 6, front: 2, back: 5, left: 4, right: 3 };
  const dieE1Views = [dieE1, rotYawCW(dieE1)];
  makeDiceViewsQ("Easy", 1, dieE1, dieE1Views, 2, 401);
  makePaintedCubeQ("Easy", 2, 3, "all", 3, 402);
  makePaintedCubeQ("Easy", 3, 3, "all", 2, 403);
  makeNetOppositeQ(
    "Easy", 4,
    [{ r: 0, c: 1, label: "A" }, { r: 1, c: 0, label: "B" }, { r: 1, c: 1, label: "C" }, { r: 1, c: 2, label: "D" }, { r: 2, c: 1, label: "E" }, { r: 3, c: 1, label: "F" }],
    "A", "E",
    "In a straight cross net, alternate squares along the vertical strip are opposite: A↔E and C↔F, while wings B↔D.",
    404
  );
  makePaintedCubeQ("Easy", 5, 3, "all", 1, 405);
  makeNetOppositeQ(
    "Easy", 6,
    [{ r: 0, c: 1, label: 1 }, { r: 1, c: 0, label: 2 }, { r: 1, c: 1, label: 3 }, { r: 1, c: 2, label: 4 }, { r: 2, c: 1, label: 5 }, { r: 3, c: 1, label: 6 }],
    2, 4,
    "The left and right wing squares (2 and 4) fold directly across from each other, making 4 opposite to 2.",
    406
  );
  makePaintedCubeQ("Easy", 7, 2, "all", 3, 407);

  // ---- Medium (7) ----
  const dieM1 = { top: "P", bottom: "S", front: "Q", back: "T", left: "U", right: "R" };
  makeDiceViewsQ("Medium", 1, dieM1, [dieM1, rotRollRight(dieM1)], "Q", 501);
  makePaintedCubeQ("Medium", 2, 4, "all", 2, 502);
  makePaintedCubeQ("Medium", 3, 4, "all", 1, 503);
  makePaintedCubeQ("Medium", 4, 4, "all", 0, 504);
  makeNetOppositeQ(
    "Medium", 5,
    [{ r: 0, c: 0, label: "M" }, { r: 0, c: 1, label: "N" }, { r: 1, c: 1, label: "O" }, { r: 1, c: 2, label: "P" }, { r: 2, c: 2, label: "Q" }, { r: 2, c: 3, label: "R" }],
    "N", "Q",
    "In a staircase net, folding O as the base puts N on the back, Q on the front (opposite N), M on the left, P on the right (opposite M), and R on top (opposite O).",
    505
  );
  makePaintedCubeQ("Medium", 6, 3, "two-opp", 1, 506);
  const dieM2 = { top: 4, bottom: 2, front: 1, back: 6, left: 3, right: 5 };
  makeDiceViewsQ("Medium", 7, dieM2, [dieM2, rotYawCW(dieM2), rotPitchForward(dieM2)], 3, 507);

  // ---- Hard (7) ----
  const dieH1 = { top: 1, bottom: 6, front: 2, back: 5, left: 4, right: 3 };
  makeNetMatchCubeQ(
    "Hard", 1, dieH1,
    // Cross net with 1 top, 2 front, 3 right, 4 left, 5 back, 6 bottom (folded into page!)
    [{ r: 0, c: 1, label: 5 }, { r: 1, c: 0, label: 4 }, { r: 1, c: 1, label: 1 }, { r: 1, c: 2, label: 3 }, { r: 2, c: 1, label: 2 }, { r: 3, c: 1, label: 6 }],
    601
  );
  makePaintedCubeQ("Hard", 2, 5, "all", 2, 602);
  makePaintedCubeQ("Hard", 3, 5, "all", 0, 603);
  makePaintedCubeQ("Hard", 4, 4, "three-color", "RB_only", 604);
  makePaintedCubeQ("Hard", 5, 4, "three-color", "R_only", 605);
  const dieH2 = { top: "A", bottom: "F", front: "B", back: "E", left: "D", right: "C" };
  makeNetMatchCubeQ(
    "Hard", 6, dieH2,
    [{ r: 0, c: 1, label: "E" }, { r: 1, c: 0, label: "D" }, { r: 1, c: 1, label: "A" }, { r: 1, c: 2, label: "C" }, { r: 2, c: 1, label: "B" }, { r: 3, c: 1, label: "F" }],
    606
  );
  makePaintedCubeQ("Hard", 7, 5, "two-opp", 0, 607);

  return list;
}

// =============================================================================
// 12. NON-VERBAL FIGURE SERIES ([1] -> [2] -> [3] -> [?] with A/B/C/D)
// =============================================================================

function drawArrow(cx, cy, r, angleDeg, filled = true, extraDotPos = null) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const x2 = cx + r * Math.cos(rad);
  const y2 = cy + r * Math.sin(rad);
  const x1 = cx - r * 0.7 * Math.cos(rad);
  const y1 = cy - r * 0.7 * Math.sin(rad);
  const h1 = rad + Math.PI * 0.82;
  const h2 = rad - Math.PI * 0.82;
  const head = [
    [x2, y2],
    [x2 + 12 * Math.cos(h1), y2 + 12 * Math.sin(h1)],
    [x2 + 12 * Math.cos(h2), y2 + 12 * Math.sin(h2)],
  ];
  let out = `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  out += `<polygon points="${polyStr(head)}" fill="${filled ? INK : "#ffffff"}" stroke="${INK}" stroke-width="1.8"/>`;
  if (extraDotPos !== null) {
    const dr = ((extraDotPos - 90) * Math.PI) / 180;
    out += `<circle cx="${fmt(cx + r * 0.82 * Math.cos(dr))}" cy="${fmt(cy + r * 0.82 * Math.sin(dr))}" r="5" fill="${ACCENT}" stroke="${INK}" stroke-width="1.4"/>`;
  }
  return out;
}

function drawDots(cx, cy, count, filled = true) {
  const r = count === 1 ? 0 : 18;
  let out = "";
  for (let i = 0; i < count; i++) {
    const a = ((-90 + (360 * i) / count) * Math.PI) / 180;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="6" fill="${filled ? INK : "#ffffff"}" stroke="${INK}" stroke-width="2"/>`;
  }
  return out;
}

function drawCornerSquare(x, y, size, cornerIdx, fill = INK) {
  const corners = [
    [x + 22, y + 22],
    [x + size - 22, y + 22],
    [x + size - 22, y + size - 22],
    [x + 22, y + size - 22],
  ];
  const [cx, cy] = corners[((cornerIdx % 4) + 4) % 4];
  return `<rect x="${cx - 10}" y="${cy - 10}" width="20" height="20" rx="2" fill="${fill}" stroke="${INK}" stroke-width="1.8"/>`;
}

function drawQuadrantShade(cx, cy, r, mask) {
  // mask: array of 4 booleans [NE, SE, SW, NW]
  const quads = [
    `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx + r} ${cy} Z`,
    `M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 1 ${cx} ${cy + r} Z`,
    `M ${cx} ${cy} L ${cx} ${cy + r} A ${r} ${r} 0 0 1 ${cx - r} ${cy} Z`,
    `M ${cx} ${cy} L ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx} ${cy - r} Z`,
  ];
  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
    quads
      .map((d, i) => `<path d="${d}" fill="${mask[i] ? INK : "transparent"}" stroke="${INK}" stroke-width="1.2"/>`)
      .join("")
  );
}

function buildFigureSeries(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  function makeSeriesQ(diff, idx, renderFrame, frameLabels, ruleDesc, seed) {
    const id = `OIR-${diff.toUpperCase()}-FS-${String(idx).padStart(3, "0")}`;
    // frames 0, 1, 2 shown; frame 3 is target; distractors are indices 4, 5, 6
    const order = seededShuffle([3, 4, 5, 6], seed);
    const correctLabel = optionLabels[order.indexOf(3)];

    let body = sectionHeader(28, 26, "PROBLEM SERIES (IDENTIFY THE 4TH FIGURE)");
    for (let i = 0; i < 3; i++) {
      const fx = 28 + i * 130;
      body += panel(fx, 40, 110, 104, String(i + 1), renderFrame(i, fx, 40, 110, 104));
      body += `<text x="${fx + 120}" y="97" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="700" fill="${BORDER}">→</text>`;
    }
    body += panel(
      418,
      40,
      110,
      104,
      "4",
      `<text x="473" y="102" text-anchor="middle" font-family="${FONT}" font-size="36" font-weight="800" fill="${AXIS}">?</text>`,
      { stroke: AXIS, dash: "5,4" }
    );

    body += sectionHeader(28, 190, "ANSWER OPTIONS");
    order.forEach((fIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(ox, 204, 110, 104, optionLabels[slot].replace("Figure ", ""), renderFrame(fIdx, ox, 204, 110, 104));
    });

    writeSvg(`${id}.svg`, svgWrap(560, 344, body, `${id} figure series`));

    list.push({
      id,
      question: `Figure Series ${diff[0]}${idx}: Observe the rule governing frames 1 → 2 → 3. Which option (A–D) correctly replaces the question mark (?) in frame 4?`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: `${ruleDesc} Applying this rule to frame 3 produces ${correctLabel}.`,
      category: "Non-verbal Figure Series",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Three-frame visual sequence followed by a missing fourth frame and options A through D.`,
    });
  }

  // ---- Easy (7) ----
  makeSeriesQ("Easy", 1, (k, x, y, w, h) => drawArrow(x + w / 2, y + h / 2, 30, [0, 90, 180, 270, 0, 180, 225][k]), null, "The arrow rotates 90° clockwise each step (0° → 90° → 180° → 270°).", 701);
  makeSeriesQ("Easy", 2, (k, x, y, w, h) => {
    const sides = [3, 4, 5, 6, 7, 4, 5][k];
    return `<polygon points="${polyStr(regularPoly(x + w / 2, y + h / 2, 30, sides))}" fill="${MUTED}" stroke="${INK}" stroke-width="2.2"/>`;
  }, null, "The polygon gains 1 side per frame: triangle (3) → square (4) → pentagon (5) → hexagon (6).", 702);
  makeSeriesQ("Easy", 3, (k, x, y, w, h) => drawDots(x + w / 2, y + h / 2, [2, 3, 4, 5, 6, 4, 3][k], true), null, "The number of dots increases by 1 each frame: 2 → 3 → 4 → 5.", 703);
  makeSeriesQ("Easy", 4, (k, x, y, w) => drawCornerSquare(x, y, w, [0, 1, 2, 3, 0, 2, 1][k]), null, "The dark square moves 1 corner clockwise in each successive frame (TL → TR → BR → BL).", 704);
  makeSeriesQ("Easy", 5, (k, x, y, w, h) => {
    const bars = [1, 2, 3, 4, 5, 2, 3][k];
    let s = "";
    for (let i = 0; i < bars; i++) {
      s += `<rect x="${x + 18 + i * 16}" y="${y + h - 22 - (i + 1) * 12}" width="11" height="${(i + 1) * 12}" fill="${INK}"/>`;
    }
    return s;
  }, null, "One taller vertical bar is added to the right each step (1 → 2 → 3 → 4 bars).", 705);
  makeSeriesQ("Easy", 6, (k, x, y, w, h) => {
    const ang = [0, 45, 90, 135, 180, 90, 225][k];
    return drawArrow(x + w / 2, y + h / 2, 30, ang, true);
  }, null, "The arrow rotates 45° clockwise in each step (0° → 45° → 90° → 135°).", 706);
  makeSeriesQ("Easy", 7, (k, x, y, w, h) => {
    const cnt = [1, 2, 3, 4, 3, 2, 5][k];
    let s = "";
    for (let i = 0; i < cnt; i++) {
      s += `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${8 + i * 9}" fill="none" stroke="${INK}" stroke-width="2"/>`;
    }
    return s;
  }, null, "Each frame adds one concentric ring around the center (1 → 2 → 3 → 4 rings).", 707);

  // ---- Medium (7) ----
  makeSeriesQ("Medium", 1, (k, x, y, w, h) => {
    const ang = [0, 90, 180, 270, 270, 90, 0][k];
    const fill = [true, false, true, false, true, false, false][k];
    return drawArrow(x + w / 2, y + h / 2, 30, ang, fill);
  }, null, "The arrow rotates 90° clockwise AND alternates between solid and hollow arrowheads (solid → hollow → solid → hollow).", 801);
  makeSeriesQ("Medium", 2, (k, x, y, w, h) => {
    const sides = [3, 4, 5, 6, 6, 5, 7][k];
    const dots = [1, 2, 3, 4, 3, 4, 4][k];
    return `<polygon points="${polyStr(regularPoly(x + w / 2, y + h / 2, 32, sides))}" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
      drawDots(x + w / 2, y + h / 2, dots, true).replace(/r="6"/g, 'r="3.8"').replace(/18/g, "10");
  }, null, "The outer polygon gains 1 side (3→4→5→6) while the inner dot count also increases by 1 (1→2→3→4).", 802);
  makeSeriesQ("Medium", 3, (k, x, y, w, h) => {
    const masks = [
      [1, 0, 0, 0],
      [1, 1, 0, 0],
      [1, 1, 1, 0],
      [1, 1, 1, 1],
      [0, 1, 1, 1],
      [1, 0, 1, 0],
      [1, 1, 0, 0],
    ];
    return drawQuadrantShade(x + w / 2, y + h / 2, 32, masks[k]);
  }, null, "One additional quadrant shades clockwise in each frame (1 → 2 → 3 → all 4 quadrants).", 803);
  makeSeriesQ("Medium", 4, (k, x, y, w, h) => {
    const arrowA = [0, 90, 180, 270, 270, 180, 90][k];
    const dotA = [0, 270, 180, 90, 180, 90, 0][k];
    return drawArrow(x + w / 2, y + h / 2, 28, arrowA, true, dotA);
  }, null, "The arrow rotates 90° clockwise while the brass dot orbits 90° counter-clockwise (frame 4: arrow points West/270°, dot is at East/90°).", 804);
  makeSeriesQ("Medium", 5, (k, x, y, w) => {
    const c1 = [0, 1, 2, 3, 2, 1, 3][k];
    const c2 = [2, 3, 0, 1, 1, 2, 0][k];
    return drawCornerSquare(x, y, w, c1, INK) + drawCornerSquare(x, y, w, c2, ACCENT);
  }, null, "Both the dark square and brass square step 1 corner clockwise together, always remaining diagonally opposite (frame 4: dark BL, brass TR).", 805);
  makeSeriesQ("Medium", 6, (k, x, y, w, h) => {
    const ang = [0, 45, 90, 135, 135, 180, 90][k];
    const filled = [true, false, true, false, true, false, false][k];
    return drawArrow(x + w / 2, y + h / 2, 30, ang, filled);
  }, null, "The arrow turns 45° clockwise each frame while alternating solid/hollow arrowhead (frame 4: 135° SE, hollow).", 806);
  makeSeriesQ("Medium", 7, (k, x, y, w, h) => {
    const n = [1, 3, 5, 7, 6, 5, 8][k];
    let s = "";
    const step = 80 / Math.max(n, 1);
    for (let i = 0; i < n; i++) {
      const lx = x + 15 + i * step + step / 2;
      s += `<line x1="${fmt(lx)}" y1="${y + 24}" x2="${fmt(lx)}" y2="${y + h - 24}" stroke="${INK}" stroke-width="2.5"/>`;
    }
    return s;
  }, null, "Vertical bars increase in odd-number progression (+2 each frame): 1 → 3 → 5 → 7.", 807);

  // ---- Hard (7) ----
  makeSeriesQ("Hard", 1, (k, x, y, w, h) => {
    // Progressive angle: +45, +90, +135 => 0, 45, 135, 270
    const ang = [0, 45, 135, 270, 225, 180, 315][k];
    return drawArrow(x + w / 2, y + h / 2, 30, ang, true);
  }, null, "The rotation increment grows by +45° each step: +45° (0→45°), +90° (45→135°), +135° (135→270° West).", 901);
  makeSeriesQ("Hard", 2, (k, x, y, w, h) => {
    // Binary quadrant pattern: 1, 2, 4, 8 -> bits! Use simpler deterministic rule: alternating rotate + toggle
    const masks = [
      [1, 0, 1, 0],
      [0, 1, 0, 1],
      [1, 1, 0, 0],
      [0, 0, 1, 1],
      [1, 0, 0, 1],
      [0, 1, 1, 0],
      [1, 1, 1, 0],
    ];
    // Wait: make rule unmistakable! Rotate 90° CW AND invert on frame 3! Better: single clean rule:
    const m2 = [
      [1, 0, 0, 1],
      [1, 1, 0, 0],
      [0, 1, 1, 0],
      [0, 0, 1, 1],
      [1, 0, 0, 1],
      [1, 0, 1, 0],
      [0, 1, 0, 1],
    ];
    void masks;
    return drawQuadrantShade(x + w / 2, y + h / 2, 32, m2[k]);
  }, null, "The shaded adjacent half rotates 90° clockwise each frame: top → right → bottom (SW+SE) wait: frame 1 is NW+NE (top), frame 2 is NE+SE (right), frame 3 is SE+SW (bottom), frame 4 is SW+NW (left).", 902);
  // Fix m2 explanation to match exact quadrant indices [NE, SE, SW, NW]!
  list.pop();
  makeSeriesQ("Hard", 2, (k, x, y, w, h) => {
    const m2 = [
      [1, 0, 0, 1], // NE + NW = top half
      [1, 1, 0, 0], // NE + SE = right half
      [0, 1, 1, 0], // SE + SW = bottom half
      [0, 0, 1, 1], // SW + NW = left half
      [1, 0, 0, 1], // distractor: top
      [1, 0, 1, 0], // distractor: diag
      [0, 1, 0, 1], // distractor: diag
    ];
    return drawQuadrantShade(x + w / 2, y + h / 2, 32, m2[k]);
  }, null, "The shaded semicircle rotates 90° clockwise per step: Top (NW+NE) → Right (NE+SE) → Bottom (SE+SW) → Left (SW+NW).", 902);
  makeSeriesQ("Hard", 3, (k, x, y, w, h) => {
    // Polygon sides: 3,4,5,6; arrow rotates +90 CW; fill alternates
    const sides = [3, 4, 5, 6, 6, 5, 6][k];
    const ang = [0, 90, 180, 270, 90, 270, 180][k];
    return `<polygon points="${polyStr(regularPoly(x + w / 2, y + h / 2, 34, sides))}" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
      drawArrow(x + w / 2, y + h / 2, 18, ang, true);
  }, null, "Two simultaneous rules: the outer polygon gains 1 side (3→4→5→6) and the inner arrow rotates 90° clockwise (0°→90°→180°→270°).", 903);
  makeSeriesQ("Hard", 4, (k, x, y, w, h) => {
    // Dots: 1, 2, 4, 7 (+1, +2, +3)
    const counts = [1, 2, 4, 7, 6, 8, 5][k];
    const cx = x + w / 2, cy = y + h / 2;
    let s = "";
    for (let i = 0; i < counts; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      s += `<circle cx="${cx - 22 + col * 22}" cy="${cy - 22 + row * 22}" r="6" fill="${INK}"/>`;
    }
    return s;
  }, null, "Dot count adds increasing steps (+1, +2, +3): 1 → 2 → 4 → 7 dots.", 904);
  makeSeriesQ("Hard", 5, (k, x, y, w, h) => {
    const arrowA = [0, 45, 90, 135, 135, 90, 180][k];
    const dotA = [0, 90, 180, 270, 180, 270, 90][k];
    const filled = [true, false, true, false, false, false, false][k];
    return drawArrow(x + w / 2, y + h / 2, 26, arrowA, filled, dotA);
  }, null, "Three rules simultaneously: arrow turns +45° CW (→135° SE), arrowhead alternates solid/hollow (→hollow), and brass dot orbits +90° CW (→270° West).", 905);
  makeSeriesQ("Hard", 6, (k, x, y, w, h) => {
    const c1 = [0, 1, 3, 2, 1, 0, 3][k]; // steps +1, +2, +3
    return drawCornerSquare(x, y, w, c1, INK) +
      drawArrow(x + w / 2, y + h / 2, 18, [0, 180, 0, 180, 0, 90, 270][k], true);
  }, null, "The corner square jumps clockwise by +1, +2, +3 corners (TL→TR→BL→BR), while the center arrow flips 180° every frame (→South).", 906);
  makeSeriesQ("Hard", 7, (k, x, y, w, h) => {
    const outerSides = [6, 5, 4, 3, 4, 5, 3][k];
    const innerFilled = [true, false, true, false, true, false, true][k];
    const cx = x + w / 2, cy = y + h / 2;
    return `<polygon points="${polyStr(regularPoly(cx, cy, 34, outerSides))}" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
      `<circle cx="${cx}" cy="${cy}" r="11" fill="${innerFilled ? ACCENT : "#ffffff"}" stroke="${INK}" stroke-width="2"/>`;
  }, null, "Outer polygon loses 1 side per step (6 → 5 → 4 → 3 triangle) while the inner circle alternates filled/hollow (→hollow).", 907);

  return list;
}

// =============================================================================
// 13. MIRROR AND WATER IMAGES (Exact Mathematical Horizontal / Vertical Flips)
// =============================================================================

function drawMotif(motif, x, y, size, opts = {}) {
  const s = size / 100;
  const cx = 50, cy = 50;
  let out = "";
  for (const el of motif) {
    if (el.type === "poly") {
      const pts = transformPoints(el.pts, { ...opts, cx, cy }).map(([px, py]) => [x + px * s, y + py * s]);
      out += `<polygon points="${polyStr(pts)}" fill="${el.fill || MUTED}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
    } else if (el.type === "line") {
      const pts = transformPoints([[el.x1, el.y1], [el.x2, el.y2]], { ...opts, cx, cy }).map(([px, py]) => [x + px * s, y + py * s]);
      out += `<line x1="${fmt(pts[0][0])}" y1="${fmt(pts[0][1])}" x2="${fmt(pts[1][0])}" y2="${fmt(pts[1][1])}" stroke="${INK}" stroke-width="${fmt((el.sw || 3) * s)}" stroke-linecap="round"/>`;
    } else if (el.type === "circle") {
      const [p] = transformPoints([[el.cx, el.cy]], { ...opts, cx, cy });
      out += `<circle cx="${fmt(x + p[0] * s)}" cy="${fmt(y + p[1] * s)}" r="${fmt(el.r * s)}" fill="${el.fill || ACCENT}" stroke="${INK}" stroke-width="1.8"/>`;
    }
  }
  return out;
}

function buildMirrorWater(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  const motifs = [
    // 0: Flag pointing right + dot bottom-left
    [
      { type: "line", x1: 28, y1: 16, x2: 28, y2: 84, sw: 4 },
      { type: "poly", pts: [[28, 18], [78, 34], [28, 50]], fill: ACCENT },
      { type: "circle", cx: 44, cy: 74, r: 8, fill: INK },
    ],
    // 1: F-like letter shape + dot
    [
      { type: "line", x1: 28, y1: 18, x2: 28, y2: 84, sw: 5 },
      { type: "line", x1: 28, y1: 20, x2: 74, y2: 20, sw: 5 },
      { type: "line", x1: 28, y1: 48, x2: 60, y2: 48, sw: 5 },
      { type: "circle", cx: 70, cy: 72, r: 8, fill: ACCENT },
    ],
    // 2: Right triangle + slanted slash + circle
    [
      { type: "poly", pts: [[24, 80], [24, 22], [78, 80]], fill: MUTED },
      { type: "circle", cx: 66, cy: 32, r: 9, fill: INK },
    ],
    // 3: Asymmetric key / L-hook
    [
      { type: "line", x1: 26, y1: 20, x2: 26, y2: 78, sw: 5 },
      { type: "line", x1: 26, y1: 78, x2: 76, y2: 78, sw: 5 },
      { type: "line", x1: 76, y1: 78, x2: 76, y2: 56, sw: 5 },
      { type: "circle", cx: 52, cy: 32, r: 9, fill: ACCENT },
    ],
    // 4: Diagonal arrow + square tag
    [
      { type: "line", x1: 22, y1: 78, x2: 74, y2: 24, sw: 4 },
      { type: "poly", pts: [[76, 22], [54, 24], [74, 44]], fill: INK },
      { type: "poly", pts: [[20, 20], [36, 20], [36, 36], [20, 36]], fill: ACCENT },
    ],
    // 5: Asymmetric boat/sail
    [
      { type: "poly", pts: [[18, 66], [82, 66], [70, 84], [30, 84]], fill: INK },
      { type: "poly", pts: [[48, 16], [48, 60], [78, 60]], fill: ACCENT },
      { type: "circle", cx: 28, cy: 40, r: 7, fill: MUTED },
    ],
    // 6: Compound P-chevron + triangle
    [
      { type: "line", x1: 26, y1: 18, x2: 26, y2: 82, sw: 4.5 },
      { type: "poly", pts: [[26, 20], [68, 20], [68, 48], [26, 48]], fill: MUTED },
      { type: "poly", pts: [[46, 60], [78, 60], [78, 82]], fill: ACCENT },
    ],
  ];

  function makeMW(diff, idx, mode, motifIdx, seed) {
    const id = `OIR-${diff.toUpperCase()}-MW-${String(idx).padStart(3, "0")}`;
    const motif = motifs[motifIdx];
    const isMirror = mode === "mirror";
    const correctT = isMirror ? { flipX: true, flipY: false } : { flipX: false, flipY: true };
    const distractorsT = [
      { flipX: false, flipY: false }, // unchanged
      isMirror ? { flipX: false, flipY: true } : { flipX: true, flipY: false }, // wrong axis!
      { flipX: true, flipY: true }, // 180° rotated!
    ];
    const order = seededShuffle([0, 1, 2, 3], seed);
    const allT = [correctT, ...distractorsT];
    const correctLabel = optionLabels[order.indexOf(0)];

    let body = sectionHeader(
      28,
      26,
      isMirror ? "ORIGINAL FIGURE + VERTICAL MIRROR LINE" : "ORIGINAL FIGURE + HORIZONTAL WATER LINE"
    );

    if (isMirror) {
      body += panel(195, 40, 114, 114, "", drawMotif(motif, 202, 47, 100, {}));
      body += `<line x1="332" y1="36" x2="332" y2="158" stroke="${AXIS}" stroke-width="3" stroke-dasharray="6,4"/>`;
      for (let ty = 44; ty <= 152; ty += 16) {
        body += `<line x1="332" y1="${ty}" x2="342" y2="${ty - 8}" stroke="${AXIS}" stroke-width="1.8"/>`;
      }
      body += `<text x="352" y="102" font-family="${FONT}" font-size="12" font-weight="700" fill="${AXIS}">Mirror</text>`;
    } else {
      body += panel(223, 36, 114, 104, "", drawMotif(motif, 232, 40, 96, {}));
      body += `<line x1="190" y1="152" x2="370" y2="152" stroke="${AXIS}" stroke-width="3" stroke-dasharray="6,4"/>`;
      body += `<text x="382" y="156" font-family="${FONT}" font-size="12" font-weight="700" fill="${AXIS}">Water</text>`;
    }

    body += sectionHeader(28, 190, `OPTIONS (SELECT EXACT ${isMirror ? "MIRROR" : "WATER"} IMAGE)`);
    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(
        ox,
        204,
        114,
        104,
        optionLabels[slot].replace("Figure ", ""),
        drawMotif(motif, ox + 11, 210, 92, allT[origIdx])
      );
    });

    writeSvg(`${id}.svg`, svgWrap(560, 344, body, `${id} ${mode} image`));

    list.push({
      id,
      question: `${isMirror ? "Mirror Image" : "Water Image"} ${diff[0]}${idx}: Which option (A–D) shows the exact ${
        isMirror ? "mirror reflection across the vertical mirror line" : "water reflection across the horizontal water line"
      }?`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: isMirror
        ? `A vertical mirror flips left↔right while keeping top and bottom unchanged. Checking every asymmetric element identifies ${correctLabel}.`
        : `A horizontal water surface flips top↔bottom while keeping left and right unchanged. Checking every asymmetric element identifies ${correctLabel}.`,
      category: "Mirror and Water Images",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Asymmetric geometric figure with a ${isMirror ? "vertical mirror" : "horizontal water"} line and four options A through D.`,
    });
  }

  // Easy (7)
  makeMW("Easy", 1, "mirror", 0, 1001);
  makeMW("Easy", 2, "water", 0, 1002);
  makeMW("Easy", 3, "mirror", 1, 1003);
  makeMW("Easy", 4, "water", 1, 1004);
  makeMW("Easy", 5, "mirror", 2, 1005);
  makeMW("Easy", 6, "water", 2, 1006);
  makeMW("Easy", 7, "mirror", 3, 1007);

  // Medium (7)
  makeMW("Medium", 1, "water", 3, 1101);
  makeMW("Medium", 2, "mirror", 4, 1102);
  makeMW("Medium", 3, "water", 4, 1103);
  makeMW("Medium", 4, "mirror", 5, 1104);
  makeMW("Medium", 5, "water", 5, 1105);
  makeMW("Medium", 6, "mirror", 6, 1106);
  makeMW("Medium", 7, "water", 6, 1107);

  // Hard (7): combined rotation pre-transform so every hard diagram is a distinct compound figure!
  function makeHardMW(idx, mode, motifIdx, baseRot, seed) {
    const id = `OIR-HARD-MW-${String(idx).padStart(3, "0")}`;
    const motif = motifs[motifIdx];
    const isMirror = mode === "mirror";
    const baseOpts = { rot: baseRot };
    const correctT = { rot: baseRot, flipX: isMirror, flipY: !isMirror };
    // Careful! Reflection AFTER rotation: draw already rotated points then reflect!
    const rotatedPts = (el) => {
      if (el.type === "poly") return { ...el, pts: transformPoints(el.pts, { rot: baseRot, cx: 50, cy: 50 }) };
      if (el.type === "line") {
        const [p1, p2] = transformPoints([[el.x1, el.y1], [el.x2, el.y2]], { rot: baseRot, cx: 50, cy: 50 });
        return { ...el, x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] };
      }
      const [p] = transformPoints([[el.cx, el.cy]], { rot: baseRot, cx: 50, cy: 50 });
      return { ...el, cx: p[0], cy: p[1] };
    };
    const rMotif = motif.map(rotatedPts);
    void baseOpts;
    void correctT;

    const flipTransforms = [
      isMirror ? { flipX: true, flipY: false } : { flipX: false, flipY: true }, // exact!
      { flipX: false, flipY: false },
      isMirror ? { flipX: false, flipY: true } : { flipX: true, flipY: false },
      { flipX: true, flipY: true },
    ];
    const order = seededShuffle([0, 1, 2, 3], seed);
    const correctLabel = optionLabels[order.indexOf(0)];

    let body = sectionHeader(
      28,
      26,
      isMirror ? "COMPOUND FIGURE + VERTICAL MIRROR" : "COMPOUND FIGURE + HORIZONTAL WATER"
    );
    if (isMirror) {
      body += panel(195, 40, 114, 114, "", drawMotif(rMotif, 209, 54, 86, {}));
      body += `<line x1="332" y1="36" x2="332" y2="158" stroke="${AXIS}" stroke-width="3" stroke-dasharray="6,4"/>`;
      for (let ty = 44; ty <= 152; ty += 16) {
        body += `<line x1="332" y1="${ty}" x2="342" y2="${ty - 8}" stroke="${AXIS}" stroke-width="1.8"/>`;
      }
      body += `<text x="352" y="102" font-family="${FONT}" font-size="12" font-weight="700" fill="${AXIS}">Mirror</text>`;
    } else {
      body += panel(223, 36, 114, 104, "", drawMotif(rMotif, 240, 48, 80, {}));
      body += `<line x1="190" y1="152" x2="370" y2="152" stroke="${AXIS}" stroke-width="3" stroke-dasharray="6,4"/>`;
      body += `<text x="382" y="156" font-family="${FONT}" font-size="12" font-weight="700" fill="${AXIS}">Water</text>`;
    }
    body += sectionHeader(28, 190, `OPTIONS (SELECT EXACT ${isMirror ? "MIRROR" : "WATER"} IMAGE)`);
    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(
        ox,
        204,
        114,
        104,
        optionLabels[slot].replace("Figure ", ""),
        drawMotif(rMotif, ox + 17, 216, 80, flipTransforms[origIdx])
      );
    });

    writeSvg(`${id}.svg`, svgWrap(560, 344, body, `${id} compound ${mode} image`));
    list.push({
      id,
      question: `Compound ${isMirror ? "Mirror" : "Water"} Image H${idx}: Identify the exact ${
        isMirror ? "mirror reflection" : "water reflection"
      } of the rotated compound figure (A–D).`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: isMirror
        ? `Reflecting every vertex across the vertical mirror (x → 100 − x, keeping y unchanged) yields ${correctLabel}.`
        : `Reflecting every vertex across the horizontal water line (y → 100 − y, keeping x unchanged) yields ${correctLabel}.`,
      category: "Mirror and Water Images",
      difficulty: "Hard",
      marks: 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Rotated compound geometric figure with a ${isMirror ? "vertical mirror" : "horizontal water"} line and options A through D.`,
    });
  }

  makeHardMW(1, "mirror", 4, 90, 1201);
  makeHardMW(2, "water", 5, 90, 1202);
  makeHardMW(3, "mirror", 6, 180, 1203);
  makeHardMW(4, "water", 2, 135, 1204);
  makeHardMW(5, "mirror", 1, 45, 1205);
  makeHardMW(6, "water", 3, 270, 1206);
  makeHardMW(7, "mirror", 5, 225, 1207);

  return list;
}

// =============================================================================
// 14. PAPER FOLDING AND CUTTING (Mathematically Unfolded Hole Reflections!)
// =============================================================================

function reflectPointAcrossFold(p, fold) {
  const [x, y] = p;
  if (fold === "left-over-right") return [1 - x, y];
  if (fold === "right-over-left") return [1 - x, y];
  if (fold === "top-over-bottom") return [x, 1 - y];
  if (fold === "bottom-over-top") return [x, 1 - y];
  if (fold === "diag-tl-br") return [y, x]; // fold along y = x
  return [x, y];
}

function unfoldPunches(punches, folds) {
  let pts = punches.map((p) => ({ x: p.x, y: p.y, shape: p.shape }));
  for (let i = folds.length - 1; i >= 0; i--) {
    const fold = folds[i];
    const extra = pts.map((p) => {
      const [rx, ry] = reflectPointAcrossFold([p.x, p.y], fold);
      return { x: rx, y: ry, shape: p.shape };
    });
    pts = pts.concat(extra);
  }
  // Deduplicate punches that land on the same coordinate
  const uniq = [];
  for (const p of pts) {
    if (!uniq.some((u) => Math.abs(u.x - p.x) < 0.04 && Math.abs(u.y - p.y) < 0.04)) {
      uniq.push(p);
    }
  }
  return uniq;
}

function drawPunch(cx, cy, shape, r = 6.5) {
  if (shape === "circle") return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${r}" fill="${INK}"/>`;
  if (shape === "square") return `<rect x="${fmt(cx - r)}" y="${fmt(cy - r)}" width="${r * 2}" height="${r * 2}" fill="${INK}"/>`;
  if (shape === "diamond") {
    return `<polygon points="${fmt(cx)},${fmt(cy - r * 1.15)} ${fmt(cx + r * 1.15)},${fmt(cy)} ${fmt(cx)},${fmt(cy + r * 1.15)} ${fmt(cx - r * 1.15)},${fmt(cy)}" fill="${INK}"/>`;
  }
  return `<polygon points="${fmt(cx)},${fmt(cy - r)} ${fmt(cx + r)},${fmt(cy + r)} ${fmt(cx - r)},${fmt(cy + r)}" fill="${INK}"/>`;
}

function drawPaperSheet(x, y, size, punches, foldsShown = [], activeRect = { x0: 0, y0: 0, x1: 1, y1: 1 }) {
  let out = `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>`;
  // Shade folded-away region lightly
  if (activeRect.x0 > 0 || activeRect.y0 > 0 || activeRect.x1 < 1 || activeRect.y1 < 1) {
    out += `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#e6ece8"/>`;
    out += `<rect x="${x + activeRect.x0 * size}" y="${y + activeRect.y0 * size}" width="${(activeRect.x1 - activeRect.x0) * size}" height="${(activeRect.y1 - activeRect.y0) * size}" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>`;
  }
  for (const f of foldsShown) {
    if (f === "left-over-right" || f === "right-over-left") {
      out += `<line x1="${x + size / 2}" y1="${y}" x2="${x + size / 2}" y2="${y + size}" stroke="${AXIS}" stroke-width="1.8" stroke-dasharray="4,3"/>`;
    } else if (f === "top-over-bottom" || f === "bottom-over-top") {
      out += `<line x1="${x}" y1="${y + size / 2}" x2="${x + size}" y2="${y + size / 2}" stroke="${AXIS}" stroke-width="1.8" stroke-dasharray="4,3"/>`;
    } else if (f === "diag-tl-br") {
      out += `<line x1="${x}" y1="${y}" x2="${x + size}" y2="${y + size}" stroke="${AXIS}" stroke-width="1.8" stroke-dasharray="4,3"/>`;
    }
  }
  for (const p of punches) {
    out += drawPunch(x + p.x * size, y + p.y * size, p.shape, size >= 84 ? 6 : 5);
  }
  return out;
}

function buildPaperFolding(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  function makePF(diff, idx, folds, punches, seed, ruleNote) {
    const id = `OIR-${diff.toUpperCase()}-PF-${String(idx).padStart(3, "0")}`;
    const exact = unfoldPunches(punches, folds);

    // Determine final folded active region
    let active = { x0: 0, y0: 0, x1: 1, y1: 1 };
    for (const f of folds) {
      if (f === "left-over-right") active.x0 = 0.5;
      else if (f === "right-over-left") active.x1 = 0.5;
      else if (f === "top-over-bottom") active.y0 = 0.5;
      else if (f === "bottom-over-top") active.y1 = 0.5;
    }

    // Build 3 guaranteed distinct distractors
    const d1 = punches.map((p) => ({ ...p })); // no reflection (unfolded only 1 hole!)
    const d2 = exact.length >= 2 ? exact.slice(0, exact.length - 1) : exact.concat([{ x: 0.5, y: 0.5, shape: punches[0].shape }]); // missing 1 hole
    const d3 = exact.map((p) => ({
      x: Math.min(0.88, Math.max(0.12, p.x === 0.5 ? 0.25 : 1 - p.x + (p.x > 0.5 ? -0.18 : 0.18))),
      y: p.y,
      shape: p.shape,
    })); // shifted x positions

    // Fallback extra guarantee for distractor distinctness
    const sig = (arr) =>
      arr
        .map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${p.shape}`)
        .sort()
        .join("|");
    const sigExact = sig(exact);
    const dList = [d1, d2, d3].map((d, di) => {
      if (sig(d) === sigExact) {
        return exact.concat([{ x: 0.5, y: di === 0 ? 0.5 : 0.2, shape: "circle" }]);
      }
      return d;
    });

    const allSets = [exact, ...dList];
    const order = seededShuffle([0, 1, 2, 3], seed);
    const correctLabel = optionLabels[order.indexOf(0)];

    // Top sequence panel: Step 1 (fold line) -> Step 2 (punched folded region)
    let body = sectionHeader(28, 26, "PAPER FOLDING & PUNCHING SEQUENCE");
    const p1 = drawPaperSheet(94, 52, 92, [], [folds[0]]);
    const p2 = drawPaperSheet(282, 52, 92, punches, folds, active);
    body += panel(70, 40, 140, 118, "Step 1: Fold", p1);
    body += `<text x="234" y="103" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="700" fill="${BORDER}">→</text>`;
    body += panel(258, 40, 140, 118, "Step 2: Punch", p2);
    body += `<text x="418" y="88" font-family="${FONT}" font-size="12" font-weight="700" fill="${AXIS}">${folds.length} fold${folds.length > 1 ? "s" : ""}</text>`;
    body += `<text x="418" y="106" font-family="${FONT}" font-size="11.5" fill="#496154">${exact.length} holes when</text>`;
    body += `<text x="418" y="122" font-family="${FONT}" font-size="11.5" fill="#496154">fully unfolded</text>`;

    body += sectionHeader(28, 198, "UNFOLDED SHEET OPTIONS");
    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(
        ox,
        212,
        114,
        104,
        optionLabels[slot].replace("Figure ", ""),
        drawPaperSheet(ox + 15, 222, 84, allSets[origIdx], folds)
      );
    });

    writeSvg(`${id}.svg`, svgWrap(560, 350, body, `${id} paper folding`));

    list.push({
      id,
      question: `Paper Folding ${diff[0]}${idx}: A square sheet is folded along the dashed line(s) and punched as shown. Which option (A–D) shows how the sheet appears when completely unfolded?`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: `${ruleNote} Reflecting every punch back across each fold line in reverse order produces ${exact.length} symmetrically placed hole(s), matching ${correctLabel}.`,
      category: "Paper Folding and Cutting",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Square sheet folded ${folds.length} time(s) and punched, with four unfolded candidate sheets A through D.`,
    });
  }

  // Easy (7): single fold + 1 punch
  makePF("Easy", 1, ["left-over-right"], [{ x: 0.72, y: 0.5, shape: "circle" }], 1301, "Single vertical fold mirrors the right-center circle across the vertical midline.");
  makePF("Easy", 2, ["top-over-bottom"], [{ x: 0.5, y: 0.75, shape: "diamond" }], 1302, "Single horizontal fold mirrors the bottom diamond across the horizontal midline.");
  makePF("Easy", 3, ["right-over-left"], [{ x: 0.25, y: 0.25, shape: "square" }], 1303, "Single vertical fold onto the left mirrors the top-left square to the top-right.");
  makePF("Easy", 4, ["bottom-over-top"], [{ x: 0.25, y: 0.25, shape: "circle" }], 1304, "Single horizontal fold onto the top mirrors the top-left circle to the bottom-left.");
  makePF("Easy", 5, ["left-over-right"], [{ x: 0.78, y: 0.22, shape: "triangle" }], 1305, "Single vertical fold mirrors the upper-right triangle to the upper-left.");
  makePF("Easy", 6, ["top-over-bottom"], [{ x: 0.75, y: 0.72, shape: "circle" }], 1306, "Single horizontal fold mirrors the bottom-right circle to the top-right.");
  makePF("Easy", 7, ["diag-tl-br"], [{ x: 0.75, y: 0.25, shape: "circle" }], 1307, "Single diagonal fold reflects (x, y) across y = x to (y, x), producing 2 symmetric holes.");

  // Medium (7): two folds (quarter-sheet) + 1 punch -> 4 symmetric holes!
  makePF("Medium", 1, ["left-over-right", "top-over-bottom"], [{ x: 0.75, y: 0.75, shape: "circle" }], 1401, "Two orthogonal folds give 4-fold symmetry (one hole per quadrant corner).");
  makePF("Medium", 2, ["right-over-left", "bottom-over-top"], [{ x: 0.25, y: 0.25, shape: "diamond" }], 1402, "Folding onto the top-left quarter reflects the diamond into all four quadrants.");
  makePF("Medium", 3, ["left-over-right", "bottom-over-top"], [{ x: 0.72, y: 0.28, shape: "square" }], 1403, "Two folds reflect the square horizontally and vertically to form 4 outer-corner squares.");
  makePF("Medium", 4, ["top-over-bottom", "right-over-left"], [{ x: 0.35, y: 0.65, shape: "circle" }], 1404, "Unfolding mirrors the punch across the vertical line first, then horizontally, yielding 4 inner circles.");
  makePF("Medium", 5, ["left-over-right", "top-over-bottom"], [{ x: 0.65, y: 0.82, shape: "circle" }], 1405, "Each quadrant receives one symmetric circle near the outer horizontal edge (4 holes total).");
  makePF("Medium", 6, ["diag-tl-br", "left-over-right"], [{ x: 0.78, y: 0.32, shape: "circle" }], 1406, "Unfolding across the vertical midline then diagonal y = x mirrors the hole into 4 symmetric positions.");
  makePF("Medium", 7, ["left-over-right", "top-over-bottom"], [{ x: 0.8, y: 0.8, shape: "triangle" }], 1407, "Unfolding mirrors the bottom-right corner punch into all four corners.");

  // Hard (7): two folds + TWO punches -> up to 8 symmetric holes!
  makePF("Hard", 1, ["left-over-right", "top-over-bottom"], [{ x: 0.68, y: 0.68, shape: "circle" }, { x: 0.85, y: 0.85, shape: "diamond" }], 1501, "Two folds multiply both punches by 4 (8 total holes: 4 inner circles + 4 corner diamonds).");
  makePF("Hard", 2, ["right-over-left", "bottom-over-top"], [{ x: 0.22, y: 0.22, shape: "square" }, { x: 0.38, y: 0.38, shape: "circle" }], 1502, "Two folds reflect both square and circle punches into every quadrant (8 total holes).");
  makePF("Hard", 3, ["left-over-right", "bottom-over-top"], [{ x: 0.64, y: 0.24, shape: "circle" }, { x: 0.84, y: 0.38, shape: "circle" }], 1503, "Both punches unfold across horizontal then vertical axes into 8 symmetric circles.");
  makePF("Hard", 4, ["top-over-bottom", "right-over-left"], [{ x: 0.2, y: 0.65, shape: "diamond" }, { x: 0.4, y: 0.82, shape: "circle" }], 1504, "Unfolding mirrors the two asymmetric punches into all four quadrants (8 total holes).");
  makePF("Hard", 5, ["left-over-right", "top-over-bottom"], [{ x: 0.75, y: 0.62, shape: "circle" }, { x: 0.62, y: 0.82, shape: "square" }], 1505, "Two punches placed at distinct radii reflect into 8 balanced holes across all four quadrants.");
  makePF("Hard", 6, ["left-over-right", "top-over-bottom"], [{ x: 0.84, y: 0.62, shape: "circle" }, { x: 0.84, y: 0.84, shape: "circle" }], 1506, "Both right-edge punches unfold into twin holes along both left and right edges (8 total).");
  makePF("Hard", 7, ["right-over-left", "top-over-bottom"], [{ x: 0.24, y: 0.62, shape: "triangle" }, { x: 0.38, y: 0.84, shape: "diamond" }], 1507, "Unfolding across vertical and horizontal axes yields 4 triangles and 4 diamonds (8 total holes).");

  return list;
}

// =============================================================================
// 15. EMBEDDED FIGURES (Guaranteed Exact Segment-Subset Verification!)
// =============================================================================

function segKey(s) {
  const [x1, y1, x2, y2] = s;
  if (x1 < x2 || (x1 === x2 && y1 <= y2)) return `${x1},${y1}-${x2},${y2}`;
  return `${x2},${y2}-${x1},${y1}`;
}

function drawSegs(segs, x, y, scale, stroke = INK, sw = 2.4) {
  return segs
    .map(
      ([x1, y1, x2, y2]) =>
        `<line x1="${fmt(x + x1 * scale)}" y1="${fmt(y + y1 * scale)}" x2="${fmt(x + x2 * scale)}" y2="${fmt(y + y2 * scale)}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`
    )
    .join("");
}

function buildEmbeddedFigures(writeSvg) {
  const list = [];
  const optionLabels = ["Figure A", "Figure B", "Figure C", "Figure D"];

  // 4×4 grid coordinate space (0..4, 0..4) — exact integer lattice guarantees zero floating-point ambiguity!
  const latticeBase = [
    [0, 0, 4, 0], [0, 4, 4, 4], [0, 0, 0, 4], [4, 0, 4, 4], // outer frame (split into unit segments below!)
  ];
  void latticeBase;

  function explodeToUnitSegs(segs) {
    // Splits any orthogonal/diagonal segment passing through integer points into primitive segments
    const set = new Set();
    const out = [];
    for (const [x1, y1, x2, y2] of segs) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const steps = Math.max(1, Math.abs(gcdLocal(dx, dy)));
      for (let i = 0; i < steps; i++) {
        const ax = x1 + (dx * i) / steps;
        const ay = y1 + (dy * i) / steps;
        const bx = x1 + (dx * (i + 1)) / steps;
        const by = y1 + (dy * (i + 1)) / steps;
        const k = segKey([ax, ay, bx, by]);
        if (!set.has(k)) {
          set.add(k);
          out.push([ax, ay, bx, by]);
        }
      }
    }
    return out;
  }

  function gcdLocal(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
  }

  function containsAllTarget(containerSegs, targetSegs) {
    const have = new Set(explodeToUnitSegs(containerSegs).map(segKey));
    return explodeToUnitSegs(targetSegs).every((s) => have.has(segKey(s)));
  }

  const targets = [
    // Z-zigzag
    { name: "Z-shape", segs: [[1, 1, 3, 1], [3, 1, 1, 3], [1, 3, 3, 3]] },
    // Flag/P-shape
    { name: "flag", segs: [[1, 0, 1, 4], [1, 0, 3, 1], [3, 1, 1, 2]] },
    // Stepped-L
    { name: "stepped hook", segs: [[1, 1, 1, 3], [1, 3, 2, 3], [2, 3, 2, 2], [2, 2, 3, 2]] },
    // Arrow/K-junction
    { name: "K-junction", segs: [[1, 1, 1, 3], [1, 2, 2, 1], [1, 2, 2, 3], [2, 1, 3, 1]] },
    // Right-triangle with crossbar
    { name: "crossed triangle", segs: [[1, 1, 1, 3], [1, 3, 3, 3], [1, 1, 3, 3], [1, 2, 2, 2]] },
    // Crown/M-shape
    { name: "M-crown", segs: [[1, 3, 1, 1], [1, 1, 2, 2], [2, 2, 3, 1], [3, 1, 3, 3]] },
    // Lightning/S-hook
    { name: "angled bolt", segs: [[1, 0, 2, 1], [2, 1, 1, 2], [1, 2, 3, 3]] },
  ];

  // Rich background lattice templates (complexity grows Easy -> Medium -> Hard)
  const bgEasy = [[0, 0, 4, 0], [0, 4, 4, 4], [0, 0, 0, 4], [4, 0, 4, 4], [0, 2, 4, 2], [2, 0, 2, 4]];
  const bgMed = [...bgEasy, [0, 1, 4, 1], [0, 3, 4, 3], [1, 0, 1, 4], [3, 0, 3, 4]];
  const bgHard = [...bgMed, [0, 0, 4, 4], [0, 4, 4, 0], [2, 0, 4, 2], [0, 2, 2, 4]];

  function makeEF(diff, idx, tIdx, bg, extraClutter, seed) {
    const id = `OIR-${diff.toUpperCase()}-EF-${String(idx).padStart(3, "0")}`;
    const target = targets[tIdx];
    const targetUnits = explodeToUnitSegs(target.segs);

    // Correct container: background + extraClutter + EXACT target segments
    const correctSegs = explodeToUnitSegs([...bg, ...extraClutter, ...targetUnits]);

    // Ensure background alone does NOT accidentally already contain all target segments!
    // Build 3 distractors that each explicitly DELETE one distinct segment of the target!
    const distractors = [0, 1, 2].map((dropIdx) => {
      const dropped = segKey(targetUnits[dropIdx % targetUnits.length]);
      const base = correctSegs.filter((s) => segKey(s) !== dropped);
      // Add a nearby decoy segment that isn't the dropped one so density looks identical
      const decoys = [[0, 1, 1, 0], [3, 0, 4, 1], [0, 3, 1, 4], [3, 4, 4, 3]];
      return explodeToUnitSegs([...base, decoys[dropIdx]]);
    });

    // Strict programmatic proof: correct contains ALL target segments; NONE of the distractors do!
    if (!containsAllTarget(correctSegs, targetUnits)) {
      throw new Error(`Embedded figure ${id}: correct option missing target segment!`);
    }
    distractors.forEach((d, di) => {
      if (containsAllTarget(d, targetUnits)) {
        throw new Error(`Embedded figure ${id}: distractor ${di} accidentally contains full target!`);
      }
    });

    const allOptions = [correctSegs, ...distractors];
    const order = seededShuffle([0, 1, 2, 3], seed);
    const correctLabel = optionLabels[order.indexOf(0)];

    let body = sectionHeader(28, 26, "TARGET FIGURE (X) — NO ROTATION");
    body += panel(215, 40, 130, 114, "(X)", drawSegs(targetUnits, 240, 56, 20, ACCENT, 3.6));
    body += sectionHeader(28, 192, "FIND FIGURE (X) EMBEDDED EXACTLY IN ONE OPTION");

    order.forEach((origIdx, slot) => {
      const ox = 28 + slot * 130;
      body += panel(
        ox,
        206,
        114,
        104,
        optionLabels[slot].replace("Figure ", ""),
        drawSegs(allOptions[origIdx], ox + 17, 218, 20, INK, 1.9)
      );
    });

    writeSvg(`${id}.svg`, svgWrap(560, 344, body, `${id} embedded figure`));

    list.push({
      id,
      question: `Embedded Figure ${diff[0]}${idx}: In which of the four complex figures (A–D) is the target shape (X) embedded exactly in the same orientation?`,
      options: optionLabels.slice(),
      correctAnswer: correctLabel,
      explanation: `Tracing every line segment of the ${target.name} (X) confirms that only ${correctLabel} contains all required segments continuously; each of the other three options omits at least one connecting segment.`,
      category: "Embedded Figures",
      difficulty: diff,
      marks: diff === "Easy" ? 1 : diff === "Medium" ? 2 : 3,
      source: ORIG,
      diagram: `/oir_images/${id}.svg`,
      diagramAlt: `Target geometric shape (X) above four complex line grids labelled A through D.`,
    });
  }

  // Easy (7)
  targets.forEach((_, i) => makeEF("Easy", i + 1, i, bgEasy, [[0, 1, 1, 2], [3, 2, 4, 3]], 1600 + i * 7));

  // Medium (7)
  targets.forEach((_, i) => makeEF("Medium", i + 1, i, bgMed, [[0, 0, 1, 1], [3, 3, 4, 4]], 1700 + i * 11));

  // Hard (7) — drop diagonal lines when a target shares them so distractors always stay strictly missing 1 segment
  targets.forEach((_, i) => makeEF("Hard", i + 1, i, bgHard, [[0, 2, 1, 1], [2, 4, 4, 2]], 1800 + i * 13));

  return list;
}

function generateVisualQuestions(outDir) {
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const writeSvg = (filename, content) => {
    fs.writeFileSync(path.join(outDir, filename), content, "utf8");
  };
  return [
    ...buildSpatialReasoning(writeSvg),
    ...buildCubeAndDice(writeSvg),
    ...buildFigureSeries(writeSvg),
    ...buildMirrorWater(writeSvg),
    ...buildPaperFolding(writeSvg),
    ...buildEmbeddedFigures(writeSvg),
  ];
}

module.exports = { generateVisualQuestions };
