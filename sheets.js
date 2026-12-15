// =====================================================================
// KEPT — Sheets (nesting)
// sheets.js — 04 Make: fits every piece onto as few laser sheets as it can.
//
// A laser cuts one board (sheet) at a time, so instead of one file per
// piece, Kept also makes one file per SHEET, with the pieces packed close
// together so little material is wasted. This is called NESTING.
//
// THE SHEET: the size of the laser's bed, set in 04 Make (24 x 18 in to
// start). Saved in the project as project.sheet = { w, h } in inches.
// Pieces are SHEET_GAP (1/8 in) apart, and SHEET_EDGE (1/4 in) from the
// sheet's edges, so every cut stays clean and the board's edge is never cut.
//
// HOW THE PIECES ARE PACKED, in 3 steps:
//  1. PAIRING THE LAYERS (interlocking). A layer is flat on the bottom (its
//     ground) and bumpy on top (trees, roofs...). Two layers can share
//     space: turn one upside down and slide it down into the other, so
//     each one's trees fill the other's empty sky. Kept measures each
//     layer's height every 0.05 in across (its "skyline") and works out how
//     close two layers can come without touching (with the 1/8 in gap).
//     It pairs up the layers that save the most space this way.
//  2. PACKING THE BOXES. Every piece (or pair of layers) now takes up a
//     rectangle. They're packed onto the sheet with a standard method
//     called MaxRects: keep a list of the empty rectangles left on the
//     sheet, put each piece in the one it fits most snugly (turned 90° if
//     that fits better), then work out the empty rectangles again. When a
//     piece fits on no sheet, a new sheet is started. Kept tries a few
//     orders (biggest first, tallest first...) and keeps the one that needs
//     the fewest sheets.
//  3. WRITING THE FILES. Each piece is moved (and maybe turned) to its spot.
//     The points are moved for real (not with an SVG "transform"), so every
//     program reads the file the same way.
//
// CLEAN CUTS: in every file, all the engraving comes first, then the cuts.
// Within each piece, the holes are cut BEFORE its outline, so the piece is
// still held by the board while its holes are cut and can't shift.
//
// Moving and turning points: a "matrix" [a, b, c, d, e, f] (the same as
// SVG's). A point (x, y) goes to (a*x + c*y + e, b*x + d*y + f).
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const SHEET_GAP = 12.5;                // space between pieces: 1/8 in
const SHEET_EDGE = 25;                 // space from the sheet's edges: 1/4 in
const DEFAULT_SHEET = { w: 24, h: 18 };   // the sheet (laser bed) to start with, in inches
const SHEET_MIN = 4, SHEET_MAX = 60;   // the smallest and biggest sheet you can type, in inches
const NEST_STEP = 5;                   // a layer's skyline is measured every 5 units (0.05 in)
const PAIR_SAVES = 50;                 // pair two layers only if it saves at least 0.5 in


// ---------------------------------------------------------------------
// THE SHEET SIZE (in inches)
// ---------------------------------------------------------------------
function sheetInches() {
  return project.sheet || DEFAULT_SHEET;
}

// The two number boxes in 04 Make. Called once, from setupMake() in make.js.
function setupSheets() {
  showSheetSize();
  for (const side of ["w", "h"]) {
    const box = document.getElementById("sheet-" + side);
    box.addEventListener("change", () => {
      const value = constrain(Number(box.value) || DEFAULT_SHEET[side], SHEET_MIN, SHEET_MAX);
      box.value = value;                                // (shows the number it was kept to)
      project.sheet = { ...sheetInches(), [side]: value };
      renderMake();
    });
  }
}

// Puts the project's sheet size in the boxes (also when 04 Make opens,
// in case a different project was opened from a backup)
function showSheetSize() {
  document.getElementById("sheet-w").value = sheetInches().w;
  document.getElementById("sheet-h").value = sheetInches().h;
}


// ---------------------------------------------------------------------
// MOVING POINTS (matrices)
// ---------------------------------------------------------------------
// Where the point (x, y) goes
function nestMove(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

// One matrix that does "inner" first, then "outer"
function nestCombine(outer, inner) {
  const [a1, b1, c1, d1, e1, f1] = outer;
  const [a2, b2, c2, d2, e2, f2] = inner;
  return [a1 * a2 + c1 * b2, b1 * a2 + d1 * b2,
          a1 * c2 + c1 * d2, b1 * c2 + d1 * d2,
          a1 * e2 + c1 * f2 + e1, b1 * e2 + d1 * f2 + f1];
}

// Slide over by (x, y)
function nestShift(x, y) { return [1, 0, 0, 1, x, y]; }

// Turn a w x h box a quarter turn clockwise; its corner stays at (0, 0)
// (so the turned box is h wide and w tall)
function nestQuarterTurn(h) { return [0, 1, -1, 0, h, 0]; }


// ---------------------------------------------------------------------
// ONE PIECE'S DRAWING ("art"), in the piece's own units
// ---------------------------------------------------------------------
// { piece, cut: rings, engraveRings, engraveCommands, engraveText }
// - cut: the red outlines (from pieceRings in make.js)
// - engraveRings: the back board's sky shapes (outlines)
// - engraveCommands: a layer's text as letter outlines (from the font)
// - engraveText: a layer's text as plain text (only if the font didn't load)
function pieceArt(piece) {
  const art = { piece, cut: pieceRings(piece), engraveRings: [], engraveCommands: null, engraveText: null };
  if (piece.kind === "back") art.engraveRings = shiftRings(backgroundRings(), pieceInset(piece));
  if (piece.kind === "layer") {
    const text = engraveText(piece.layer).trim();
    if (text) {
      const path = engravePath(piece.layer);
      if (path) art.engraveCommands = path.commands;
      else {
        const spot = textPlacement(piece.layer, text);
        art.engraveText = { text, x: spot.x, y: spot.baseline, size: spot.size, width: spot.width };
      }
    }
  }
  return art;
}

// The box around the engraving (or null): the laser marks inside it, so
// nothing else may sit there
function engraveBox(art) {
  const points = art.engraveRings.flat();
  for (const c of art.engraveCommands || []) {
    if (c.x !== undefined) points.push([c.x, c.y]);
    if (c.x1 !== undefined) points.push([c.x1, c.y1]);
    if (c.x2 !== undefined) points.push([c.x2, c.y2]);
  }
  if (art.engraveText) {
    const t = art.engraveText;
    points.push([t.x, t.y - t.size], [t.x + t.width, t.y + t.size * 0.25]);
  }
  return points.length ? pointsBox(points) : null;
}

// The smallest box around some points: { minX, minY, maxX, maxY }
function pointsBox(points) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of points) {
    box.minX = Math.min(box.minX, x); box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y); box.maxY = Math.max(box.maxY, y);
  }
  return box;
}

// The box around everything in a piece: its cuts and its engraving
function artBox(art) {
  const box = pointsBox(art.cut.flat());
  const e = engraveBox(art);
  if (e) {
    box.minX = Math.min(box.minX, e.minX); box.maxX = Math.max(box.maxX, e.maxX);
    box.minY = Math.min(box.minY, e.minY); box.maxY = Math.max(box.maxY, e.maxY);
  }
  return box;
}


// ---------------------------------------------------------------------
// STEP 1: PAIRING THE LAYERS (interlocking)
// ---------------------------------------------------------------------
// A layer's SKYLINE: for each thin column across the frame (NEST_STEP
// wide), how high its highest bit reaches above its base (the bottom of
// the layer). 0 = nothing in that column.
// How: every outline is a chain of straight edges. For each edge, look at
// the columns it passes over, and how high it gets inside each one.
function skyline(art, base) {
  const count = Math.round(frameW() / NEST_STEP);
  const tops = new Array(count).fill(Infinity);           // the highest point (smallest y) per column

  const addEdge = ([x1, y1], [x2, y2]) => {
    const left = Math.min(x1, x2), right = Math.max(x1, x2);
    const first = Math.max(0, Math.floor(left / NEST_STEP));
    const last = Math.min(count - 1, Math.floor(right / NEST_STEP));
    for (let i = first; i <= last; i++) {
      // The part of the edge inside this column, and the higher of its two ends
      const a = Math.max(left, i * NEST_STEP), b = Math.min(right, (i + 1) * NEST_STEP);
      const yAt = (x) => x1 === x2 ? Math.min(y1, y2) : y1 + (y2 - y1) * (x - x1) / (x2 - x1);
      tops[i] = Math.min(tops[i], yAt(a), yAt(b));
    }
  };
  for (const ring of art.cut) {
    ring.forEach((p, i) => addEdge(p, ring[(i + 1) % ring.length]));
  }
  // The engraving counts as part of the layer too (the laser marks there)
  const e = engraveBox(art);
  if (e) addEdge([e.minX, e.minY], [e.maxX, e.minY]);

  return tops.map(top => top === Infinity ? 0 : Math.max(0, base - top));
}

// How tall a pair is when layer B is turned upside down and slid down onto
// layer A, as close as they can come with the gap between them.
// At each column, A's skyline and B's (upside down, so read from the other
// end) must leave the gap. Near a tall bit of B, A also has to stay a gap
// away sideways, so B's skyline is widened by the gap first.
function pairHeight(skyA, skyB) {
  const count = skyA.length;
  const reach = Math.ceil(SHEET_GAP / NEST_STEP);         // how many columns the gap covers
  let height = 0;
  for (let i = 0; i < count; i++) {
    let b = 0;                                            // B's tallest bit near this column
    for (let j = Math.max(0, i - reach); j <= Math.min(count - 1, i + reach); j++) {
      b = Math.max(b, skyB[count - 1 - j]);               // upside down: B's columns run the other way
    }
    height = Math.max(height, skyA[i] + b);
  }
  return height + SHEET_GAP;
}

// One packing ITEM: a w x h box holding one piece, or a pair of layers.
// parts = [{ art, m }]: each piece's drawing and the matrix that puts it
// in the box (its corner at 0, 0).
function singleItem(art) {
  const box = artBox(art);
  return { w: box.maxX - box.minX, h: box.maxY - box.minY, parts: [{ art, m: nestShift(-box.minX, -box.minY) }] };
}

function pairItem(a, b, height) {
  const W = frameW();
  return {
    w: W, h: height, paired: true,
    parts: [
      // A the right way up, its base at the bottom of the box
      { art: a.art, m: nestShift(0, height - a.base) },
      // B turned upside down (half a turn): x -> W - x, its base at the top of the box
      { art: b.art, m: [-1, 0, 0, -1, W, b.base] }
    ]
  };
}

// Pairs up the layers that save the most space, until no pair saves
// at least PAIR_SAVES. Gives back the packing items for the layers.
function layerItems(arts) {
  const layers = arts.map(art => {
    const box = artBox(art);
    const sky = skyline(art, box.maxY);
    // Only layers that span the frame from edge to edge (they all do: the
    // ground goes all the way across) can be paired this way
    const fullWidth = box.minX >= -0.5 && box.maxX <= frameW() + 0.5;
    return { art, base: box.maxY, height: box.maxY - box.minY, sky, fullWidth };
  });

  // Every possible pair, and how much it saves over two separate boxes
  const pairs = [];
  for (let i = 0; i < layers.length; i++) {
    for (let j = i + 1; j < layers.length; j++) {
      const a = layers[i], b = layers[j];
      if (!a.fullWidth || !b.fullWidth) continue;
      const height = pairHeight(a.sky, b.sky);
      const saves = (a.height + SHEET_GAP + b.height) - height;
      if (saves >= PAIR_SAVES) pairs.push({ a, b, height, saves });
    }
  }

  // Best savings first; each layer is used once
  pairs.sort((p, q) => q.saves - p.saves);
  const used = new Set(), items = [];
  for (const p of pairs) {
    if (used.has(p.a) || used.has(p.b)) continue;
    used.add(p.a); used.add(p.b);
    items.push(pairItem(p.a, p.b, p.height));
  }
  for (const layer of layers) if (!used.has(layer)) items.push(singleItem(layer.art));
  return items;
}


// ---------------------------------------------------------------------
// STEP 2: PACKING THE BOXES ONTO SHEETS (MaxRects)
// ---------------------------------------------------------------------
// Each item takes its size plus the gap. The room on a sheet is the sheet
// minus its edges, plus one gap (the last piece in a row needs no gap after it).
function packItems(items, order) {
  const roomW = sheetInches().w * UNITS_PER_INCH - SHEET_EDGE * 2 + SHEET_GAP;
  const roomH = sheetInches().h * UNITS_PER_INCH - SHEET_EDGE * 2 + SHEET_GAP;
  const sheets = [], tooBig = [];

  for (const item of [...items].sort(order)) {
    const w = item.w + SHEET_GAP, h = item.h + SHEET_GAP;
    if (!(w <= roomW && h <= roomH) && !(h <= roomW && w <= roomH)) { tooBig.push(item); continue; }

    // The first sheet it fits on (or a new one)
    let sheet = null, spot = null;
    for (const s of sheets) {
      spot = snuggestSpot(s.free, w, h);
      if (spot) { sheet = s; break; }
    }
    if (!sheet) {
      sheet = { free: [{ x: 0, y: 0, w: roomW, h: roomH }], placed: [] };
      sheets.push(sheet);
      spot = snuggestSpot(sheet.free, w, h);
    }

    sheet.placed.push({ item, x: spot.x, y: spot.y, turned: spot.turned });
    takeSpace(sheet, { x: spot.x, y: spot.y, w: spot.turned ? h : w, h: spot.turned ? w : h });
  }
  return { sheets, tooBig };
}

// The empty rectangle the box fits most snugly ("best short side fit":
// the least room left over on its tighter side), the right way or turned.
function snuggestSpot(free, w, h) {
  let best = null;
  for (const r of free) {
    for (const turned of [false, true]) {
      const bw = turned ? h : w, bh = turned ? w : h;
      if (bw > r.w + 0.001 || bh > r.h + 0.001) continue;
      const short = Math.min(r.w - bw, r.h - bh), long = Math.max(r.w - bw, r.h - bh);
      if (!best || short < best.short || (short === best.short && long < best.long)) {
        best = { x: r.x, y: r.y, turned, short, long };
      }
    }
  }
  return best;
}

// After placing a box, every empty rectangle it overlaps is split into the
// (up to 4) parts left around it. Then any empty rectangle that sits
// entirely inside another one is dropped (it adds nothing).
function takeSpace(sheet, box) {
  const next = [];
  for (const r of sheet.free) {
    const overlaps = box.x < r.x + r.w && box.x + box.w > r.x && box.y < r.y + r.h && box.y + box.h > r.y;
    if (!overlaps) { next.push(r); continue; }
    if (box.x > r.x)             next.push({ x: r.x, y: r.y, w: box.x - r.x, h: r.h });                         // left of it
    if (box.x + box.w < r.x + r.w) next.push({ x: box.x + box.w, y: r.y, w: r.x + r.w - box.x - box.w, h: r.h }); // right
    if (box.y > r.y)             next.push({ x: r.x, y: r.y, w: r.w, h: box.y - r.y });                          // above
    if (box.y + box.h < r.y + r.h) next.push({ x: r.x, y: box.y + box.h, w: r.w, h: r.y + r.h - box.y - box.h }); // below
  }
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  sheet.free = next.filter((r, i) => !next.some((o, j) => j !== i && inside(r, o) && !(inside(o, r) && j > i)));
}

// The orders to try packing in. Each one is a sort (biggest first, etc.)
const PACK_ORDERS = [
  (a, b) => b.w * b.h - a.w * a.h,                                     // biggest area first
  (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h),                   // longest side first
  (a, b) => b.h - a.h,                                                 // tallest first
  (a, b) => b.w - a.w                                                  // widest first
];


// ---------------------------------------------------------------------
// THE LAYOUT: every piece's spot on every sheet
// ---------------------------------------------------------------------
// Gives back { sheets: [[{ art, m }...] per sheet], tooBig: [pieces], pairs: [[nameA, nameB]...], used }
// used = how much of the sheets' area the pieces' boxes cover (0 to 1).
function sheetLayout() {
  const arts = makePieces().map(pieceArt).filter(art => art.cut.length > 0);
  const others = arts.filter(a => a.piece.kind !== "layer").map(singleItem);
  const layerArts = arts.filter(a => a.piece.kind === "layer");

  // Try with the layers paired and without, in every order: keep the
  // layout with the fewest sheets (then the one that packs most onto the
  // first sheets, so the last sheet has the least on it)
  let best = null;
  for (const items of [others.concat(layerItems(layerArts)), others.concat(layerArts.map(singleItem))]) {
    for (const order of PACK_ORDERS) {
      const result = packItems(items, order);
      const last = result.sheets.length ? result.sheets[result.sheets.length - 1].placed.reduce((sum, p) => sum + p.item.w * p.item.h, 0) : 0;
      const score = result.sheets.length * 1e9 + last;
      if (!best || score < best.score) best = { ...result, score };
    }
  }

  // Each item's spot -> each piece's own matrix on its sheet
  const sheets = best.sheets.map(sheet => sheet.placed.flatMap(p => {
    // The box's spot on the sheet (inside the edge), turned if needed
    let place = nestShift(SHEET_EDGE + p.x, SHEET_EDGE + p.y);
    if (p.turned) place = nestCombine(place, nestQuarterTurn(p.item.h));
    return p.item.parts.map(part => ({ art: part.art, m: nestCombine(place, part.m), turned: p.turned }));
  }));

  // How much of the sheets' material ends up in pieces
  const area = sheetInches().w * sheetInches().h * UNITS_PER_INCH * UNITS_PER_INCH;
  const covered = sheets.flat().reduce((sum, part) => sum + pieceArea(part.art.cut), 0);
  const pairs = best.sheets.flatMap(s => s.placed).filter(p => p.item.paired)
                  .map(p => p.item.parts.map(part => part.art.piece));
  return {
    sheets,
    tooBig: best.tooBig.flatMap(item => item.parts.map(part => part.art.piece)),
    pairs,
    used: sheets.length ? covered / (area * sheets.length) : 0
  };
}


// ---------------------------------------------------------------------
// STEP 3: THE SVG FILE FOR ONE SHEET
// ---------------------------------------------------------------------
const nestNum = (n) => +n.toFixed(2);                   // 2 decimals is 0.0001 in: plenty

// Rings as SVG path data, every point moved by m
function movedRingPath(ring, m) {
  return "M" + ring.map(([x, y]) => nestMove(m, x, y).map(nestNum).join(" ")).join("L") + "Z";
}

// Font outlines (opentype.js commands) as SVG path data, every point moved by m
function movedCommandsPath(commands, m) {
  const pt = (x, y) => nestMove(m, x, y).map(nestNum).join(" ");
  return commands.map(c => {
    if (c.type === "M" || c.type === "L") return c.type + pt(c.x, c.y);
    if (c.type === "Q") return "Q" + pt(c.x1, c.y1) + " " + pt(c.x, c.y);
    if (c.type === "C") return "C" + pt(c.x1, c.y1) + " " + pt(c.x2, c.y2) + " " + pt(c.x, c.y);
    return "Z";
  }).join("");
}

// Is the point inside the ring? (count how many edges a line going right crosses)
function insideRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// A piece's cut rings, the most-inside ones first (holes before the outline
// around them). depth = how many of the piece's other rings it's inside.
function insideFirst(rings) {
  return rings
    .map(ring => ({ ring, depth: rings.filter(o => o !== ring && insideRing(ring[0][0], ring[0][1], o)).length }))
    .sort((a, b) => b.depth - a.depth)
    .map(r => r.ring);
}

// How much material a piece is, in square units: its outlines' areas, minus
// its holes' (a ring inside an odd number of others is a hole)
function pieceArea(rings) {
  let total = 0;
  for (const ring of rings) {
    let area = 0;                                        // the "shoelace" formula
    ring.forEach(([x1, y1], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length];
      area += x1 * y2 - x2 * y1;
    });
    const depth = rings.filter(o => o !== ring && insideRing(ring[0][0], ring[0][1], o)).length;
    total += (depth % 2 === 0 ? 1 : -1) * Math.abs(area) / 2;
  }
  return total;
}

// A name that's safe as an SVG id: "cut-02-the-park"
function partId(prefix, piece) {
  return prefix + "-" + piece.number + "-" + fileSafe(piece.name);
}

// forPreview = true adds, only on screen: the sheet's outline and each
// piece's number in gray (never in the file: the laser would read them)
function sheetSVG(parts, index, count, forPreview) {
  const sheet = sheetInches();
  const W = sheet.w * UNITS_PER_INCH, H = sheet.h * UNITS_PER_INCH;
  const lines = [];
  if (!forPreview) lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + sheet.w + 'in" height="' + sheet.h + 'in" viewBox="0 0 ' + W + " " + H + '">');
  lines.push("  <!-- Kept - sheet " + (index + 1) + " of " + count + " - " + sheet.w + " x " + sheet.h +
             " in - red line = cut, blue line = engrave, both 0.001 in - open at 100% size -->");
  if (forPreview) {
    lines.push('  <rect class="sheet-edge" x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff" stroke="#999"/>');
    // A light fill under each piece, so you can see which side is the piece
    // (holes stay white: "evenodd" leaves a ring inside a ring empty)
    for (const { art, m } of parts) {
      lines.push('  <path class="sheet-fill" fill-rule="evenodd" d="' + art.cut.map(ring => movedRingPath(ring, m)).join("") + '"/>');
    }
  }

  // ENGRAVE first (while every piece is still held by the board)
  const engrave = [];
  for (const { art, m } of parts) {
    const paths = art.engraveRings.map(ring => '<path d="' + movedRingPath(ring, m) + '"/>');
    if (art.engraveCommands) paths.push('<path d="' + movedCommandsPath(art.engraveCommands, m) + '"/>');
    if (art.engraveText) {
      // (only if the font didn't load: plain text, moved and turned with the piece)
      const t = art.engraveText;
      paths.push('<text transform="matrix(' + m.map(nestNum).join(" ") + ')" x="' + nestNum(t.x) + '" y="' + nestNum(t.y) +
                 '" font-family="Inter" font-weight="600" font-size="' + nestNum(t.size) + '">' + escapeXML(t.text) + "</text>");
    }
    if (paths.length) engrave.push('    <g id="' + partId("engrave", art.piece) + '">' + paths.join("") + "</g>");
  }
  if (engrave.length) {
    lines.push('  <g id="engrave" fill="none" stroke="' + ENGRAVE_COLOR + '" stroke-width="' + LASER_LINE + '">', ...engrave, "  </g>");
  }

  // Then CUT: each piece's holes first, then its outline
  lines.push('  <g id="cut" fill="none" stroke="' + CUT_COLOR + '" stroke-width="' + LASER_LINE + '">');
  for (const { art, m } of parts) {
    const paths = insideFirst(art.cut).map(ring => '<path d="' + movedRingPath(ring, m) + '"/>');
    lines.push('    <g id="' + partId("cut", art.piece) + '">' + paths.join("") + "</g>");
  }
  lines.push("  </g>");

  // On screen only: each piece's number in the middle of its box
  if (forPreview) {
    for (const { art, m } of parts) {
      const box = pointsBox(art.cut.flat().map(([x, y]) => nestMove(m, x, y)));
      lines.push('  <text class="sheet-label" x="' + nestNum((box.minX + box.maxX) / 2) + '" y="' + nestNum((box.minY + box.maxY) / 2) +
                 '" text-anchor="middle" dominant-baseline="middle">' + art.piece.number + "</text>");
    }
  }
  lines.push("</svg>");
  return lines.join("\n");
}


// ---------------------------------------------------------------------
// THE "SHEETS" VIEW in 04 Make (the middle of the page)
// ---------------------------------------------------------------------
// Draws every sheet, one under the other, and gives back the note to show
// under them.
function renderSheets() {
  const layout = sheetLayout();
  const holder = document.getElementById("make-sheets");
  holder.innerHTML = "";
  layout.sheets.forEach((parts, i) => {
    const box = makeEl("div", "sheet-box");
    box.appendChild(makeEl("p", "label", "Sheet " + (i + 1) + " · " + parts.map(p => p.art.piece.number).join(", ")));
    const drawing = makeEl("div", "sheet-drawing");
    drawing.innerHTML = sheetSVG(parts, i, layout.sheets.length, true);
    box.appendChild(drawing);
    holder.appendChild(box);
  });
  return sheetNote(layout);
}

// What the sheets view says under the drawings
function sheetNote(layout) {
  const sheet = sheetInches();
  const parts = [];
  if (layout.sheets.length) {
    parts.push(layout.sheets.length + " sheet" + (layout.sheets.length > 1 ? "s" : "") + " of " + sheet.w + " × " + sheet.h +
               " in. About " + Math.round(layout.used * 100) + "% of the material ends up in pieces.");
  }
  parts.push("Pieces are 1/8 in apart and 1/4 in from the edges; some are turned to fit. Gray numbers are only on screen.");
  for (const [a, b] of layout.pairs) {
    parts.push(a.number + " and " + b.number + " are nested top to top (" + b.number + " is upside down), so their shapes fill each other's gaps.");
  }
  if (layout.tooBig.length) {
    const one = layout.tooBig.length === 1;
    parts.push("Too big for this sheet: " + layout.tooBig.map(p => p.number + " " + p.name).join(", ") + ". " +
               (one ? "It's" : "They're") + " left off the sheets (still in the pieces folder). Make the sheet bigger to fit " +
               (one ? "it." : "them."));
  }
  return parts.join(" ");
}
