// =====================================================================
// KEPT — Make (piece 4)
// make.js — step 04 Make: the laser-cut files.
//
// WHAT IT MAKES (4a): the SHEETS to cut (every piece nested onto as few
// laser sheets as it fits; that's sheets.js), plus one SVG file per piece
// of the shadowbox, back to front, all packed into one ZIP file:
//   01 Background   the board at the very back (plus its etched sky shapes)
//   02.. layers     one per place: its scene's outline, plus any text you add (engraved)
//   then THE FRAME (optional, on by default), a box that fits together like
//   a puzzle:
//     Frame front   a border with a window, that hides the edges of the layers
//     Top, Bottom, Left side, Right side   the 4 walls
// The layers are the size of the frame (8 x 10 in). They're glued into one
// stack, face to face, and the stack fits snugly INSIDE the walls.
//
// THE BOX (finger joints): the back board, the front and the 4 walls meet
// at their edges with interlocking teeth ("fingers"), like a puzzle. Each
// edge is split into an odd number of equal steps; one piece has a tooth on
// the 1st, 3rd, 5th... step and the other piece on the 2nd, 4th...
// The teeth are as deep as the material is thick (SHEET_THICK), so they
// end flush with the outside. The walls are as deep as everything they
// hold: the back board + every layer + the front, one sheet each.
//
// THE LASER COLORS (the laser software reads these):
//   red   #FF0000 line, 0.001 in   = CUT all the way through
//   blue  #0000FF line, 0.001 in   = ENGRAVE (vector etch: the laser traces
//                                    the outline on the surface, no cutting)
//   black #000000 filled           = RASTER (burn a filled area; not used yet)
// Cut and engrave lines are outlines only (no fill), 0.001 in wide: the
// laser software reads a hairline as "follow this line".
//
// REAL SIZE: each file says its real size (a layer: width="8in"
// height="10in"), and inside them 1 unit = 0.01 in (the same units as the
// rest of the app, 100 per inch). So the laser software opens them at the
// exact size.
//
// MERGING OUTLINES: in a layer, the shapes and the ground overlap. If we cut
// every shape's own outline, the laser would cut along every overlap and the
// layer would fall apart. So we MERGE everything into one outline first
// ("union"), with a small library called polygon-clipping (loaded in
// index.html, like p5). Then we trim it to the frame ("intersection"), so
// shapes sticking out past the edge get cut off at the edge.
// Holes come out right too: the gap under a bench becomes a hole that's cut out.
//
// ENGRAVED TEXT: in Inter (Kept's body font). The letters are turned into
// outlines (paths) using the font file in fonts/, so the laser computer
// doesn't need the font installed.
//
// 3D VIEW: the "Flat file / 3D" switch borrows Fit's 3D preview (fit.js) and
// shows the pieces the way they'll look cut: each layer in its color, the
// engraving as a darker burned mark, and the box around them.
//
// THE ZIP: made with a library called JSZip (also loaded in index.html).
//
// PRINT A TEMPLATE (4c): the other switch at the top of the page. Its code
// is in template.js (a PDF to print and cut by hand).
//
// COMING NEXT: 4b = cut check (too-thin parts, pieces that would fall out),
// material thickness. (The laser's sheet size is set in sheets.js.)
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const CUT_COLOR = "#FF0000";       // red line = cut
const ENGRAVE_COLOR = "#0000FF";   // blue line = engrave (etch the outline)
const LASER_LINE = 0.1;            // every cut and engrave line's width: 0.1 unit = 0.001 in

const SHEET_THICK = 12.5;          // how thick the material is: 1/8 in (12.5 units).
                                   // The finger joints' teeth are this deep.
const FINGER = 50;                 // about how wide each finger joint tooth is (0.5 in)

const MAT_WIDTH = 40;              // how wide the frame front's border is (0.4 in).
                                   // Anything closer to the edge than this is hidden.
const TEXT_SIZE = 28;              // engraved letters' size (0.28 in)
const TEXT_GAP = 12;               // space kept above and below the engraved text
const FONT_FILE = "./fonts/Inter-SemiBold.ttf";   // Inter, the same font as Kept's body text
                                                  // (SemiBold: thin lines engrave poorly)
const GUESS_WIDTH = 0.6;           // until the font loads: guess each letter is 0.6 x the size wide


// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
let engraveFont = null;            // the font, once it has loaded (a p5.Font)
let makeSelected = "back";         // which piece is showing: "back", "front", or a layer's id
let includeFrame = true;           // the "Include the frame" checkbox (the front + 4 walls)
let makeMode = "flat";             // the middle shows "flat" (one piece's file), "sheets" (every
                                   // piece nested onto the laser's sheets) or "3d" (all pieces stacked)
let textDrag = null;               // while dragging the text: where on the text you grabbed it
let sheetsTimer = null;            // the Sheets view's nesting, waiting to run (renderMakePreview)
let sheetsDrawn = false;           // (the first time, it nests right away)


// ---------------------------------------------------------------------
// SETTING UP (called once, from setup() in sketch.js)
// ---------------------------------------------------------------------
function setupMake() {
  // Load the font for engraving. When it's ready, redraw the preview
  // (until then, the preview estimates where the text goes).
  loadFont(FONT_FILE,
    (font) => { engraveFont = font; refreshPreview(); if (makeIsOpen()) renderMake(); },
    (err) => console.warn("Kept: couldn't load the engraving font, text will be saved as plain text.", err));

  document.getElementById("include-front").addEventListener("change", (e) => {
    includeFrame = e.target.checked;
    // If a frame piece was showing and the frame is gone now, show the back board
    if (!makePieces().some(p => p.key === makeSelected)) makeSelected = "back";
    renderMake();
    refreshPreview();                        // the 3D view (fit.js)
  });

  // Typing in the "Engraved text" box changes the selected layer's text
  document.getElementById("engrave-text").addEventListener("input", (e) => {
    const layer = getLayer(makeSelected);
    if (!layer) return;
    layer.engrave = e.target.value;
    renderMakePreview();                     // (not the whole page, so the box keeps the keyboard)
    refreshPreview();                        // and the 3D view's pictures (fit.js)
  });

  // Dragging the text in the preview moves it (see MOVING THE TEXT below).
  // The listeners go on the box AROUND the drawing, because the drawing
  // itself is replaced every time it's redrawn.
  const previewBox = document.getElementById("make-preview");
  previewBox.addEventListener("pointerdown", startTextDrag);
  previewBox.addEventListener("pointermove", moveTextDrag);
  previewBox.addEventListener("pointerup", endTextDrag);
  previewBox.addEventListener("pointercancel", endTextDrag);

  // "Put it back in the automatic spot": forget the spot it was dragged to
  document.getElementById("engrave-reset").addEventListener("click", () => {
    const layer = getLayer(makeSelected);
    if (!layer) return;
    delete layer.engraveAt;
    renderMakePreview();
    refreshPreview();
  });

  // The "Flat file / 3D" switch above the preview
  for (const btn of document.querySelectorAll(".mode-btn")) {
    btn.addEventListener("click", () => setMakeMode(btn.dataset.mode));
  }

  document.getElementById("download-zip").addEventListener("click", downloadZip);

  setupSheets();                             // the sheet size boxes (sheets.js)
  setupTemplate();                           // the Print a template side (template.js)
}

// Runs every time you open the Make step (called from showStep() in sketch.js)
function openMake() {
  // If the selected piece is gone (a deleted layer), show the back board instead
  if (!makePieces().some(p => p.key === makeSelected)) makeSelected = "back";
  showSheetSize();                           // the sheet size boxes (sheets.js)
  renderMake();
  setMakeMode(makeMode);                     // (moves the 3D canvas here if 3D was on)
  setMakeOutput(makeOutput);                 // Laser cut or Print a template (template.js)
}

// "Flat file": one piece's SVG, exactly what gets downloaded.
// "Sheets": every piece nested onto the laser's sheets (sheets.js), also as downloaded.
// "3D": every piece stacked, the way they'll look cut (the 3D preview from fit.js).
function setMakeMode(mode) {
  makeMode = mode;
  for (const btn of document.querySelectorAll(".mode-btn")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
  document.getElementById("make-preview").hidden = (mode !== "flat");
  document.getElementById("make-sheets").hidden = (mode !== "sheets");
  document.getElementById("make-3d").hidden = (mode !== "3d");
  if (mode === "3d") movePreviewTo("make-3d-holder", true);   // true = show the cuts and engraving
  renderMakePreview();                                        // (updates the title and the note)
}

function makeIsOpen() {
  return !document.getElementById("step-make").hidden;
}


// ---------------------------------------------------------------------
// THE PIECES (back to front)
// ---------------------------------------------------------------------
// The list of every piece that gets a file: the back board, the layers
// (back to front), then the frame's pieces.
// key = how we find it ("back", a layer's id, "front", "top"...)
// kind = "back", "layer", "front" or "wall"
function makePieces() {
  const pieces = [{ key: "back", kind: "back", name: "Background" }];
  for (const layer of project.layers) {
    pieces.push({ key: layer.id, kind: "layer", name: layer.name, layer: layer });
  }
  if (includeFrame) {
    pieces.push({ key: "front", kind: "front", name: "Frame front" });
    pieces.push({ key: "top",    kind: "wall", name: "Top" });
    pieces.push({ key: "bottom", kind: "wall", name: "Bottom" });
    pieces.push({ key: "left",   kind: "wall", name: "Left side" });
    pieces.push({ key: "right",  kind: "wall", name: "Right side" });
  }

  // Number them 01, 02, 03... (this is also the order to stack them in)
  pieces.forEach((piece, i) => piece.number = String(i + 1).padStart(2, "0"));
  return pieces;
}

// The text engraved on a layer: whatever you typed in the "Engraved text"
// box. Nothing is engraved unless you type something.
function engraveText(layer) {
  return layer.engrave ?? "";
}

// How wide a text is, in units, at a font size (measured with the real
// font once it has loaded, guessed before that).
// (Called engraveWidth, NOT textWidth: p5 already has a textWidth(), and
// p5 replaces any of our functions that share a name with one of its own,
// like selectAll in the Build step.)
function engraveWidth(text, size) {
  if (!engraveFont) return GUESS_WIDTH * size * text.length;
  return engraveFont.font.getAdvanceWidth(text, size);
}


// ---------------------------------------------------------------------
// CUT OUTLINES
// ---------------------------------------------------------------------
// A layer's cut outline: all its shapes and its ground MERGED into one,
// then trimmed to the frame. Gives back polygon-clipping's "MultiPolygon":
// a list of pieces, each = [outside ring, hole ring, hole ring...],
// each ring = a list of [x, y] points.
function layerCutShape(layer) {
  // layerPolygons() (fit.js) gives every outline in the layer, in units.
  // polygon-clipping wants each polygon as a list of rings, so each one
  // becomes [ring] (an outline with no holes).
  const polygons = layerPolygons(layer)
    .filter(ring => ring.length >= 3)
    .map(ring => [ring]);

  const W = frameW(), H = frameH();
  const frame = [[[0, 0], [W, 0], [W, H], [0, H]]];

  try {
    const merged = polygonClipping.union(...polygons);   // everything as one outline
    return polygonClipping.intersection(merged, frame);  // cut off at the frame's edge
  } catch (err) {
    // The library can (rarely) fail on very odd shapes. Then we fall back to
    // the outlines one by one, and say so.
    console.warn("Kept: couldn't merge the outlines of " + layer.name, err);
    return null;
  }
}

// The Background layer's shapes (the sun, clouds...) as rings, for engraving
// into the back board. Like layerCutShape: merged into one and trimmed to
// the frame, but with no ground. Gives back a list of rings ([] if there are
// no shapes). If merging fails, the outlines one by one.
function backgroundRings() {
  const outlines = project.background.shapes.flatMap(s => placedShape(project.background, s))   // (sketch.js)
    .filter(ring => ring.length >= 3);
  if (outlines.length === 0) return [];

  const W = frameW(), H = frameH();
  const frame = [[[0, 0], [W, 0], [W, H], [0, H]]];
  try {
    const merged = polygonClipping.union(...outlines.map(ring => [ring]));
    return polygonClipping.intersection(merged, frame).flat();
  } catch (err) {
    console.warn("Kept: couldn't merge the background's outlines", err);
    return outlines;
  }
}

// Turns rings into SVG path text: "M x y L x y L x y Z" for each ring.
// M = move to the first point, L = line to the next, Z = close the ring.
function ringsToPath(rings) {
  const num = (n) => +n.toFixed(2);                     // 2 decimals is 0.0001 in: plenty
  return rings.map(ring =>
    "M" + ring.map(([x, y]) => num(x) + " " + num(y)).join("L") + "Z"
  ).join("");
}

// A rectangle as one ring (for the back board and the frame front)
function rectRing(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}


// ---------------------------------------------------------------------
// ENGRAVED TEXT
// ---------------------------------------------------------------------
// Finds a spot for a layer's text where you'll SEE it in the finished box:
// below this layer's hills, but above everything in FRONT of it (the hills
// and shapes of the layers in front would hide it), and inside the frame
// front's window. It tries the middle first, then further and further to the sides.
// Gives back { x, baseline, size, width, hidden, offLayer }.
// hidden = true means there's no spot where it shows: it's put below the
// hills anyway (it still gets engraved, it's just covered by a layer in front).
// If the text was dragged to a spot by hand (layer.engraveAt), it goes
// there instead, and hidden / offLayer say whether that spot works.
function textPlacement(layer, text) {
  const W = frameW(), H = frameH();
  const index = project.layers.indexOf(layer);
  const inFront = project.layers.slice(index + 1);      // every layer in front of this one

  // Shrink the text if it's too long to fit across the window
  const room = W - MAT_WIDTH * 2 - 20;
  const fullWidth = engraveWidth(text, TEXT_SIZE);
  const size = fullWidth > room ? TEXT_SIZE * room / fullWidth : TEXT_SIZE;
  const width = engraveWidth(text, size);
  const height = size * 0.75;                           // capital letters are about 3/4 of the size tall

  // For a spot centered at cx: the lowest point of OUR ground under the text,
  // and the highest thing in front of it: the hills or shapes of any layer
  // in front (or the window's bottom edge)
  const strip = (cx) => {
    const left = cx - width / 2, right = cx + width / 2;
    let ownLow = -Infinity, frontTop = H - MAT_WIDTH;
    for (let x = left; x <= right; x += 5) {
      ownLow = Math.max(ownLow, groundY(layer, x));
      for (const front of inFront) frontTop = Math.min(frontTop, groundY(front, x));
    }
    // Shapes in front whose box reaches over the text, side to side
    // (with a TEXT_GAP of space beside them too)
    for (const front of inFront) {
      for (const s of front.shapes) {
        const box = shapeBox(front, s);                 // (sketch.js)
        if (box.right + TEXT_GAP > left && box.left - TEXT_GAP < right) frontTop = Math.min(frontTop, box.top);
      }
    }
    return { top: ownLow + TEXT_GAP, bottom: frontTop - TEXT_GAP };
  };

  // MOVED BY HAND (dragged in the 04 Make preview): engraveAt = where the
  // text's middle and its baseline go, in units. constrain() keeps it
  // inside the frame.
  if (layer.engraveAt) {
    const cx = constrain(layer.engraveAt.x, width / 2, W - width / 2);
    const baseline = constrain(layer.engraveAt.y, height, H);
    const left = cx - width / 2, top = baseline - height;
    // Covered: lower than something in front, or outside the frame front's window
    const front = strip(cx);
    const hidden = baseline > front.bottom + TEXT_GAP ||
                   left < MAT_WIDTH || left + width > W - MAT_WIDTH || top < MAT_WIDTH || baseline > H - MAT_WIDTH;
    // Off the layer: part of the text is where this layer is cut away (the
    // open sky above its hills), so those letters would have nothing to be
    // etched on. difference() = the text's box minus the layer's piece:
    // anything left over is off the layer.
    let offLayer = false;
    const piece = layerCutShape(layer);
    if (piece) {
      const box = [[[left, top], [left + width, top], [left + width, baseline], [left, baseline]]];
      offLayer = polygonClipping.difference(box, piece).length > 0;
    }
    return { x: left, baseline, size, width, hidden, offLayer };
  }

  // Try the middle, then 20 units left, 20 right, 40 left, 40 right...
  const minX = MAT_WIDTH + width / 2 + 10, maxX = W - MAT_WIDTH - width / 2 - 10;
  for (let step = 0; step <= W; step += 20) {
    for (const cx of [W / 2 - step, W / 2 + step]) {
      if (cx < minX || cx > maxX) continue;
      const s = strip(cx);
      if (s.bottom - s.top >= height) {
        // It fits: put it in the middle of the strip
        const baseline = (s.top + s.bottom) / 2 + height / 2;
        return { x: cx - width / 2, baseline, size, width, hidden: false };
      }
    }
  }

  // Nowhere fits: just under our hills, in the middle
  const s = strip(W / 2);
  return { x: W / 2 - width / 2, baseline: s.top + height, size, width, hidden: true };
}

// A layer's engraved text as letter outlines, in place (an opentype.js Path),
// or null if there's no text or the font hasn't loaded yet.
// engraveFont.font is the font's inner workings (opentype.js, which comes
// with p5). getPath turns text into outlines.
// (The 3D view in fit.js uses this too, to draw the "burned" letters.)
function engravePath(layer) {
  const text = engraveText(layer).trim();
  if (!text || !engraveFont) return null;
  const spot = textPlacement(layer, text);
  return engraveFont.font.getPath(text, spot.x, spot.baseline, spot.size);
}

// The engraved text as SVG (pieceSVG draws it as a blue outline). With the
// font loaded, the letters become outlines (a path). Without it, plain SVG text (needs the font on the laser computer).
function engraveSVG(layer) {
  const text = engraveText(layer).trim();
  if (!text) return "";

  const path = engravePath(layer);
  if (path) return '<path d="' + path.toPathData(2) + '"/>';   // toPathData writes the outlines as SVG

  const spot = textPlacement(layer, text);
  return '<text x="' + spot.x.toFixed(2) + '" y="' + spot.baseline.toFixed(2) + '" font-family="Inter" font-weight="600" ' +
         'font-size="' + spot.size.toFixed(2) + '">' + escapeXML(text) + "</text>";
}

// ---------------------------------------------------------------------
// MOVING THE TEXT (drag it in the Flat file preview)
// ---------------------------------------------------------------------
// Where the pointer is, in units (the drawing's own numbers, 100 per inch).
// getScreenCTM() = how the drawing is sized and placed on the screen;
// inverse() turns that around, from screen pixels back into units.
function previewPoint(e) {
  const svg = document.querySelector("#make-preview svg");
  if (!svg) return null;
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

// The selected layer and where its text is, or null (not a layer, or no text)
function selectedText() {
  const layer = getLayer(makeSelected);
  const text = layer ? engraveText(layer).trim() : "";
  if (!text) return null;
  return { layer, spot: textPlacement(layer, text) };
}

// Is the point on the text? (its box, plus a little extra so it's easy to grab)
function isOnText(pt, spot) {
  const extra = 8, height = spot.size * 0.75;
  return pt.x > spot.x - extra && pt.x < spot.x + spot.width + extra &&
         pt.y > spot.baseline - height - extra && pt.y < spot.baseline + extra;
}

// Pressing on the text starts a drag. textDrag remembers where on the text
// you grabbed it, so it doesn't jump to put its middle under the pointer.
function startTextDrag(e) {
  const found = selectedText();
  const pt = previewPoint(e);
  if (!found || !pt || !isOnText(pt, found.spot)) return;
  textDrag = { dx: pt.x - (found.spot.x + found.spot.width / 2), dy: pt.y - found.spot.baseline };
  e.currentTarget.setPointerCapture(e.pointerId);    // keep getting the moves, even off the box
  e.preventDefault();                                 // (don't start selecting text on the page)
}

function moveTextDrag(e) {
  const pt = previewPoint(e);
  if (!pt) return;
  // Not dragging: just show a "move" cursor over the text
  if (!textDrag) {
    const found = selectedText();
    e.currentTarget.style.cursor = found && isOnText(pt, found.spot) ? "move" : "";
    return;
  }
  // Dragging: the text's new spot. Saved the way textPlacement() kept it
  // (inside the frame), so it can't wander off where you can't grab it.
  const found = selectedText();
  found.layer.engraveAt = { x: pt.x - textDrag.dx, y: pt.y - textDrag.dy };
  const spot = textPlacement(found.layer, engraveText(found.layer).trim());
  found.layer.engraveAt = { x: spot.x + spot.width / 2, y: spot.baseline };
  renderMakePreview();
}

function endTextDrag() {
  if (!textDrag) return;
  textDrag = null;
  renderMakePreview();
  refreshPreview();                                   // the 3D view's pictures (fit.js)
}

// Makes text safe to put inside an SVG file (& < > would break it)
function escapeXML(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}


// ---------------------------------------------------------------------
// THE SVG FILE FOR ONE PIECE
// ---------------------------------------------------------------------
// Every outline of a piece, as rings of [x, y] points in units: the lines
// that get cut. (Used by the SVG file below, and by the print template in template.js.)
function pieceRings(piece) {
  const W = frameW(), H = frameH(), T = SHEET_THICK;
  const box = frameBoxSize();

  // The back board: with the frame, a finger-jointed face the size of the
  // whole box. Without it, a plain rectangle the size of the layers.
  if (piece.kind === "back") {
    return includeFrame ? fingerFace(box.w, box.h, ALL_TEETH) : [rectRing(0, 0, W, H)];
  }

  // The frame front: the same finger-jointed face, with the window cut out.
  // The window is measured from the layers' edge (they start one sheet in
  // from the outside), so the border hides MAT_WIDTH of every layer.
  if (piece.kind === "front") {
    const window = rectRing(T + MAT_WIDTH, T + MAT_WIDTH, W - MAT_WIDTH * 2, H - MAT_WIDTH * 2);
    return fingerFace(box.w, box.h, ALL_TEETH).concat([window]);   // a ring inside a ring = a hole
  }

  // The walls. Each one's teeth line up with the gaps in the pieces it meets:
  // - top and bottom: as wide as the box, as deep as the box. Gaps on
  //   every edge (the front, back and sides have the teeth at their corners).
  // - left and right sides: as tall as the box, as deep as the box. Teeth
  //   at the corners where they meet the top and bottom, gaps where they
  //   meet the front and back.
  // fingerFace(width, height, teeth): teeth = which edges have a tooth at
  // each end { top, bottom, left, right }.
  if (piece.key === "top" || piece.key === "bottom") {
    return fingerFace(box.w, box.d, { top: false, bottom: false, left: false, right: false });
  }
  if (piece.key === "left" || piece.key === "right") {
    return fingerFace(box.d, box.h, { top: true, bottom: true, left: false, right: false });
  }

  // A layer: its merged outline. flat() turns [piece [ring, hole...], piece...]
  // into one list of rings. If merging failed, the outlines one by one.
  const shape = layerCutShape(piece.layer);
  return shape ? shape.flat() : layerPolygons(piece.layer);
}

// How big a piece is, in units: { w, h }
function pieceSize(piece) {
  const box = frameBoxSize();
  if (piece.kind === "layer" || (piece.kind === "back" && !includeFrame)) return { w: frameW(), h: frameH() };
  if (piece.kind === "back" || piece.kind === "front") return { w: box.w, h: box.h };
  if (piece.key === "top" || piece.key === "bottom") return { w: box.w, h: box.d };
  return { w: box.d, h: box.h };                         // the left and right sides
}

// A piece's size in inches, rounded to 3 decimals: { w, h }
// (the + turns "8.250" back into the number 8.25)
function pieceInches(piece) {
  const size = pieceSize(piece);
  return { w: +(size.w / UNITS_PER_INCH).toFixed(3), h: +(size.h / UNITS_PER_INCH).toFixed(3) };
}

// Moves every point of some rings over by d units, right and down
function shiftRings(rings, d) {
  return rings.map(ring => ring.map(([x, y]) => [x + d, y + d]));
}

// Where the layers' corner is on a piece, in units. On the jointed back
// board it's one sheet in from the outside (inside the walls); everywhere
// else 0. (The sky shapes on the back board are drawn in the layers' units,
// so they're moved over by this much.)
function pieceInset(piece) {
  return piece.kind === "back" && includeFrame ? SHEET_THICK : 0;
}


// ---------------------------------------------------------------------
// THE BOX: finger joints
// ---------------------------------------------------------------------
// The outside size of the whole box, in units:
//   w, h = the layers' size plus a wall (one sheet) on each side
//   d    = how deep: the back board + every layer + the front, one sheet each
function frameBoxSize() {
  const T = SHEET_THICK;
  return { w: frameW() + T * 2, h: frameH() + T * 2, d: (project.layers.length + 2) * T };
}

// The back board and the front have a tooth at both ends of every edge
const ALL_TEETH = { top: true, bottom: true, left: true, right: true };

// How an edge of this length is split into steps: an ODD number of equal
// steps, about FINGER wide (at least 3), so both ends are the same kind.
function fingerSteps(length) {
  let count = Math.max(3, Math.floor(length / FINGER));
  if (count % 2 === 0) count -= 1;                       // make it odd
  return { count, size: length / count };
}

// One finger-jointed face, w x h units, as rings.
// teeth = for each edge, whether it has a TOOTH at its two ends (then
// steps 1, 3, 5... are teeth) or a GAP there (then steps 2, 4... are teeth).
// The two pieces that meet at an edge always get opposite answers, so
// one's teeth fill the other's gaps.
//
// How it's built: out of rectangles, merged into one outline (union):
// - the middle (everything more than one sheet in from the edge) is solid
// - along each edge, a strip one sheet wide: its teeth are solid, its gaps are left out
// - each corner square is solid only if BOTH edges there have a tooth at
//   that end (otherwise it belongs to another piece of the box)
function fingerFace(w, h, teeth) {
  const T = SHEET_THICK;
  const rects = [[T, T, w - T * 2, h - T * 2]];          // the middle: [x, y, width, height]

  // The teeth along one edge. along = how long the edge is; place(a, b)
  // gives the rectangle for the part of the strip from a to b along it.
  const addTeeth = (along, hasEndTeeth, place) => {
    const steps = fingerSteps(along);
    for (let k = 0; k < steps.count; k++) {
      const isTooth = (k % 2 === 0) === hasEndTeeth;     // even steps are teeth if the ends are
      if (!isTooth) continue;
      // Leave out the corner squares here (they're decided below)
      const a = Math.max(k * steps.size, T), b = Math.min((k + 1) * steps.size, along - T);
      if (b > a) rects.push(place(a, b));
    }
  };
  addTeeth(w, teeth.top,    (a, b) => [a, 0, b - a, T]);
  addTeeth(w, teeth.bottom, (a, b) => [a, h - T, b - a, T]);
  addTeeth(h, teeth.left,   (a, b) => [0, a, T, b - a]);
  addTeeth(h, teeth.right,  (a, b) => [w - T, a, T, b - a]);

  // The corners
  if (teeth.top && teeth.left)     rects.push([0, 0, T, T]);
  if (teeth.top && teeth.right)    rects.push([w - T, 0, T, T]);
  if (teeth.bottom && teeth.left)  rects.push([0, h - T, T, T]);
  if (teeth.bottom && teeth.right) rects.push([w - T, h - T, T, T]);

  // Merge every rectangle into one outline (polygon-clipping, like the layers)
  const merged = polygonClipping.union(...rects.map(([x, y, rw, rh]) => [rectRing(x, y, rw, rh)]));
  return merged.flat();
}

// forPreview = true adds a gray dashed line showing the frame front's window.
// That line is ONLY for the screen; it's never in the downloaded file
// (the laser would try to cut it).
function pieceSVG(piece, forPreview) {
  const W = frameW(), H = frameH();
  const size = pieceSize(piece);                        // this piece's own size, in units
  const cutPath = ringsToPath(pieceRings(piece));
  // What's engraved: a layer's text, or the back board's sky shapes
  // (their merged outlines, so the laser etches just the edge of each shape)
  let engrave = "";
  if (piece.kind === "layer") engrave = engraveSVG(piece.layer);
  if (piece.kind === "back") {
    const rings = shiftRings(backgroundRings(), pieceInset(piece));
    if (rings.length > 0) engrave = '<path d="' + ringsToPath(rings) + '"/>';
  }

  const inches = pieceInches(piece);                    // its real size, for the file
  const lines = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + inches.w + 'in" height="' + inches.h + 'in" viewBox="0 0 ' + size.w + " " + size.h + '">',
    // A note inside the file. Plain letters only (some laser programs trip
    // on symbols), and never "--" (that would end the note early).
    "  <!-- Kept - " + piece.number + " " + escapeXML(piece.name).replace(/-{2,}/g, "-") + " - " + inches.w + " x " + inches.h +
      " in - red line = cut, blue line = engrave, both 0.001 in - open at 100% size -->"
  ];
  // The FILE starts with the standard first line that says "this is XML,
  // written as UTF-8". Most programs don't need it, but some laser and
  // design programs won't open an SVG without it. (Not on screen: the page
  // shows the drawing straight inside its HTML.)
  if (!forPreview) lines.unshift('<?xml version="1.0" encoding="UTF-8"?>');
  // Both groups: outlines only (fill="none"), 0.001 in lines
  const engraveGroup = engrave ? '  <g id="engrave" fill="none" stroke="' + ENGRAVE_COLOR + '" stroke-width="' + LASER_LINE + '">' + engrave + "</g>" : "";
  const cutGroup = '  <g id="cut" fill="none" stroke="' + CUT_COLOR + '" stroke-width="' + LASER_LINE + '">' +
                   '<path fill-rule="evenodd" d="' + cutPath + '"/></g>';
  // In the FILE: engrave first, cut last (the piece stays in place while it's engraved).
  // On SCREEN: the cut goes first, because the preview fills it light gray,
  // and that fill would cover the engraving.
  if (forPreview) lines.push(cutGroup, engraveGroup);
  else            lines.push(engraveGroup, cutGroup);
  if (forPreview && piece.kind === "layer") {
    lines.push('  <rect class="window-guide" x="' + MAT_WIDTH + '" y="' + MAT_WIDTH + '" width="' + (W - MAT_WIDTH * 2) +
               '" height="' + (H - MAT_WIDTH * 2) + '" fill="none" stroke="#999" stroke-dasharray="8 6"/>');
  }
  lines.push("</svg>");
  return lines.filter(Boolean).join("\n");             // (filter skips the empty engrave line, if there's no text)
}


// ---------------------------------------------------------------------
// THE MAKE PAGE
// ---------------------------------------------------------------------
// The layer rows in the piece list: dragged up and down to reorder the
// layers (the same dragging as the tabs in 02 Build; see "layer order" in
// sketch.js). The background and the frame front aren't in this list, so
// they always stay first and last.
// After a drag, the dragged layer is the one shown.
const MAKE_LIST = {
  holder: "make-pieces",
  items: "#make-pieces .layer-piece",
  axis: "y",
  done: (layerId) => { makeSelected = layerId; renderMake(); }
};

function renderMake() {
  const pieces = makePieces();

  // LEFT: the list of pieces. Click one to see it.
  const list = document.getElementById("make-pieces");
  list.innerHTML = "";
  for (const piece of pieces) {
    const btn = makeEl("button", "make-piece");
    btn.type = "button";
    if (piece.key === makeSelected) btn.classList.add("active");
    // Grip dots on the layers, to show they can be dragged. The background
    // and frame front get the same space with no dots, so the rows line up.
    btn.appendChild(makeEl("span", piece.kind === "layer" ? "grip" : "grip empty"));
    // Same look as the layer rows in 03 Fit: number, name in bold, a small tag
    btn.appendChild(makeEl("span", "mono", piece.number));
    btn.appendChild(makeEl("strong", "", piece.name));      // as text, so any name is safe
    let tag = "FRAME";
    if (piece.kind === "back") tag = "BOARD";
    if (piece.kind === "layer") tag = "L" + (project.layers.indexOf(piece.layer) + 1);
    btn.appendChild(makeEl("span", "mono tag", tag));
    btn.addEventListener("click", () => {
      if (btn.dataset.justDragged) return;            // (the click a drag ends with doesn't count)
      makeSelected = piece.key;
      renderMake();
    });
    // Layers can be dragged up and down to change their order
    if (piece.kind === "layer") {
      btn.classList.add("layer-piece");
      btn.title = "Click to see it. Drag up or down to move it back or forward.";
      makeReorderable(btn, project.layers.indexOf(piece.layer), MAKE_LIST);
    }
    list.appendChild(btn);
  }

  // RIGHT: the download button says how many files there will be
  document.getElementById("download-zip").textContent = "Download SVGs · sheets + " + pieces.length + " pieces";

  // The engraved-text box, only for layers
  const layer = getLayer(makeSelected);
  document.getElementById("engrave-box").hidden = !layer;
  if (layer) document.getElementById("engrave-text").value = engraveText(layer);

  renderMakePreview();
  if (makeOutput === "print") renderTemplate();   // the print template too, if it's showing (template.js)
}

// The middle: the selected piece's file, drawn right on the page
function renderMakePreview() {
  const piece = makePieces().find(p => p.key === makeSelected) || makePieces()[0];
  document.getElementById("make-title").textContent = piece.number + " · " + piece.name;
  const inches = pieceInches(piece);
  document.getElementById("make-size").textContent = inches.w + " × " + inches.h + " in";

  // An SVG is just text, so we can put it straight into the page
  document.getElementById("make-preview").innerHTML = pieceSVG(piece, true);

  // A note under the preview, saying what this piece is
  let note = "";
  if (piece.kind === "back") {
    note = includeFrame ? "The board at the very back. Its teeth lock into the back edges of the 4 walls."
                        : "The board at the very back. Cut one rectangle.";
    if (project.background.shapes.length > 0) note += " The blue outlines are the sky shapes (from the Background tab in 02 Build), etched into it.";
  }
  if (piece.kind === "front") {
    note = "Closes the front of the box and holds the layers in. Its teeth lock into the front edges of the walls, " +
           "and its border (" + (MAT_WIDTH / UNITS_PER_INCH) + " in) hides the edges of the layers.";
  }
  if (piece.kind === "wall") {
    note = "One of the 4 walls. It's " + (frameBoxSize().d / UNITS_PER_INCH) + " in deep: the back board, the " +
           project.layers.length + " layers and the front, 1/8 in each. Its teeth fit the gaps in the back board, the front and the walls next to it.";
  }
  if (piece.kind === "layer") {
    note = "The dashed line is the frame front's window (only on screen, not in the file).";
    const text = engraveText(piece.layer).trim();
    if (text) {
      const spot = textPlacement(piece.layer, text);
      const moved = !!piece.layer.engraveAt;
      if (spot.offLayer) {
        note += " Part of the text is off this layer (where it's cut away), so those letters won't be etched on anything. Drag it lower, onto the layer.";
      } else if (spot.hidden && moved) {
        note += " The text is hidden behind a layer in front (or the frame front's border). Drag it somewhere you can see it.";
      } else if (spot.hidden) {
        note += " The engraved text has no spot where it shows: the layers in front will cover it. A shorter text might fit.";
      }
    }
  }
  // "Put it back in the automatic spot" shows only once the text has been dragged
  document.getElementById("engrave-reset").hidden = !(piece.kind === "layer" && piece.layer.engraveAt);
  // In 3D, the middle shows ALL the pieces, not just the selected one
  if (makeMode === "3d") {
    document.getElementById("make-title").textContent = "All pieces, stacked";
    note = "Drag to turn. Each layer is in its color from 03 Fit; the engraving shows as a darker burned mark.";
  }
  // Sheets: every piece too, nested onto the laser's sheets (sheets.js).
  // Nesting takes a moment, so while you type (engraved text), it waits
  // until you pause for a moment before nesting again.
  if (makeMode === "sheets") {
    const sheet = sheetInches();
    document.getElementById("make-title").textContent = "Nested on " + sheet.w + " × " + sheet.h + " in sheets";
    document.getElementById("make-size").textContent = "";
    clearTimeout(sheetsTimer);
    sheetsTimer = setTimeout(() => {
      document.getElementById("make-note").textContent = renderSheets();
    }, sheetsDrawn ? 200 : 0);
    sheetsDrawn = true;
    return;
  }
  document.getElementById("make-note").textContent = note;
}


// ---------------------------------------------------------------------
// DOWNLOAD: one ZIP file with
//   sheet-1.svg, sheet-2.svg...   every piece nested onto the laser's sheets (sheets.js): CUT THESE
//   pieces/01-background.svg...   every piece on its own (to recut one that broke)
//   README.txt                    what's what, and how it goes together
// ---------------------------------------------------------------------
async function downloadZip() {
  const pieces = makePieces();
  const zip = new JSZip();                             // an empty ZIP (JSZip library)

  // The sheets
  const layout = sheetLayout();
  layout.sheets.forEach((parts, i) => {
    zip.file("sheet-" + (i + 1) + ".svg", sheetSVG(parts, i, layout.sheets.length, false));
  });

  // One file per piece, named so they sort in stacking order:
  // "pieces/01-background.svg", "pieces/02-the-park.svg", ...
  for (const piece of pieces) {
    zip.file("pieces/" + piece.number + "-" + fileSafe(piece.name) + ".svg", pieceSVG(piece, false));
  }

  // A short note for whoever runs the laser
  const sheet = sheetInches();
  zip.file("README.txt", [
    "Kept · laser files" + (project.friend ? " · a gift for " + project.friend : ""),
    "",
    "CUT THE SHEETS: sheet-1.svg" + (layout.sheets.length > 1 ? " to sheet-" + layout.sheets.length + ".svg" : "") +
      " are " + sheet.w + " x " + sheet.h + " in, with every piece nested on them 1/8 in apart.",
    ...layout.sheets.map((parts, i) => "  sheet-" + (i + 1) + ": pieces " + parts.map(p => p.art.piece.number).join(", ")),
    ...layout.pairs.map(([a, b]) => "  (" + a.number + " and " + b.number + " are nested top to top: " + b.number + " is upside down.)"),
    ...(layout.tooBig.length ? ["  Too big for the sheet, so only in the pieces folder: " + layout.tooBig.map(p => p.number + " " + p.name).join(", ")] : []),
    "The pieces folder has every piece on its own, in case one needs recutting.",
    "",
    "Every file is at its real size. Open them at 100% / actual size.",
    "Cut everything from 1/8 in (3 mm) material: the joints are made for that thickness.",
    "Red line (#FF0000, 0.001 in) = vector cut. Blue line (#0000FF, 0.001 in) = engrave (vector etch the outline).",
    "Engrave first, then cut. In each piece the holes are listed before its outline, so cut inside-first.",
    "The lines are so thin that a web browser or photo viewer can make a file look empty.",
    "Open the files in your laser's software, Illustrator, or Inkscape (unzip the folder first).",
    "",
    ...pieces.map(p => "  " + p.number + "  " + p.name + "  (" + pieceInches(p).w + " x " + pieceInches(p).h + " in)"),
    "",
    ...(includeFrame ? [
      "Putting it together:",
      "  1. Fit the 4 walls onto the back board (01). The teeth lock together like a puzzle. Glue them.",
      "  2. Glue the layers together face to face, in number order, from the back one to the front one.",
      "  3. Drop the stack into the box, against the back board.",
      "  4. Fit the frame front on, so its teeth lock into the walls. Glue it."
    ] : [
      "Stack them in number order: 01 at the back, " + pieces[pieces.length - 1].number + " at the front."
    ])
  ].join("\n"));

  // Turn the ZIP into a file and "click" a download link for it
  const blob = await zip.generateAsync({ type: "blob" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "kept-" + fileSafe(project.friend || "gift") + "-laser-files.zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// "The Park!" -> "the-park" (safe to use in a file name)
function fileSafe(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "layer";
}
