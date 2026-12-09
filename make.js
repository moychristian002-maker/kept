// =====================================================================
// KEPT — Make (piece 4)
// make.js — step 04 Make: the laser-cut files.
//
// WHAT IT MAKES (4a): one SVG file per piece of the shadowbox, back to front,
// all packed into one ZIP file:
//   01 Background   a plain rectangle (the board at the very back)
//   02.. layers     one per place: its scene's outline, plus any text you add (engraved)
//   last Frame front (optional) a rectangle with a window cut out, that sits
//                   on top and hides the edges of the layers
// Every piece is the same size as the frame (8 x 10 in), so they all line up.
//
// THE LASER COLORS (the laser software reads these):
//   red   #FF0000 thin line (0.01 in) = CUT all the way through
//   blue  #0000FF filled              = ENGRAVE (mark the surface)
//   black #000000 filled              = RASTER (burn a filled area; not used yet)
//
// REAL SIZE: the files say width="8in" height="10in", and inside them
// 1 unit = 0.01 in (the same units as the rest of the app, 100 per inch).
// So the laser software opens them at the exact size.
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
// engraving as a darker burned mark, and the frame front on top.
//
// THE ZIP: made with a library called JSZip (also loaded in index.html).
//
// COMING NEXT: 4b = cut check (too-thin parts, pieces that would fall out),
// material and laser bed size. 4c = Print a template (PDF).
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const CUT_COLOR = "#FF0000";       // red line = cut
const ENGRAVE_COLOR = "#0000FF";   // blue fill = engrave
const CUT_WIDTH = 1;               // the cut line's width: 1 unit = 0.01 in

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
let includeFrameFront = true;      // the "Include a frame front" checkbox
let makeMode = "flat";             // the middle shows "flat" (one piece's file) or "3d" (all pieces stacked)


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
    includeFrameFront = e.target.checked;
    if (makeSelected === "front" && !includeFrameFront) makeSelected = "back";
    renderMake();
  });

  // Typing in the "Engraved text" box changes the selected layer's text
  document.getElementById("engrave-text").addEventListener("input", (e) => {
    const layer = getLayer(makeSelected);
    if (!layer) return;
    layer.engrave = e.target.value;
    renderMakePreview();                     // (not the whole page, so the box keeps the keyboard)
    refreshPreview();                        // and the 3D view's pictures (fit.js)
  });

  // The "Flat file / 3D" switch above the preview
  for (const btn of document.querySelectorAll(".mode-btn")) {
    btn.addEventListener("click", () => setMakeMode(btn.dataset.mode));
  }

  document.getElementById("download-zip").addEventListener("click", downloadZip);
}

// Runs every time you open the Make step (called from showStep() in sketch.js)
function openMake() {
  // If the selected layer was deleted, show the back board instead
  if (makeSelected !== "back" && makeSelected !== "front" && !getLayer(makeSelected)) {
    makeSelected = "back";
  }
  renderMake();
  setMakeMode(makeMode);                     // (moves the 3D canvas here if 3D was on)
}

// "Flat file": one piece's SVG, exactly what gets downloaded.
// "3D": every piece stacked, the way they'll look cut (the 3D preview from fit.js).
function setMakeMode(mode) {
  makeMode = mode;
  for (const btn of document.querySelectorAll(".mode-btn")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
  document.getElementById("make-preview").hidden = (mode !== "flat");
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
// The list of every piece that gets a file, in stacking order (back first).
// key = how we find it ("back", "front", or the layer's id)
function makePieces() {
  const pieces = [{ key: "back", kind: "back", name: "Background" }];
  for (const layer of project.layers) {
    pieces.push({ key: layer.id, kind: "layer", name: layer.name, layer: layer });
  }
  if (includeFrameFront) pieces.push({ key: "front", kind: "front", name: "Frame front" });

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
// Gives back { x, baseline, size, width, hidden }.
// hidden = true means there's no spot where it shows: it's put below the
// hills anyway (it still gets engraved, it's just covered by a layer in front).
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

// The engraved text as SVG (blue). With the font loaded, the letters become
// outlines (a path). Without it, plain SVG text (needs the font on the laser computer).
function engraveSVG(layer) {
  const text = engraveText(layer).trim();
  if (!text) return "";

  const path = engravePath(layer);
  if (path) return '<path d="' + path.toPathData(2) + '"/>';   // toPathData writes the outlines as SVG

  const spot = textPlacement(layer, text);
  return '<text x="' + spot.x.toFixed(2) + '" y="' + spot.baseline.toFixed(2) + '" font-family="Inter" font-weight="600" ' +
         'font-size="' + spot.size.toFixed(2) + '">' + escapeXML(text) + "</text>";
}

// Makes text safe to put inside an SVG file (& < > would break it)
function escapeXML(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}


// ---------------------------------------------------------------------
// THE SVG FILE FOR ONE PIECE
// ---------------------------------------------------------------------
// forPreview = true adds a gray dashed line showing the frame front's window.
// That line is ONLY for the screen; it's never in the downloaded file
// (the laser would try to cut it).
function pieceSVG(piece, forPreview) {
  const W = frameW(), H = frameH();
  let cutPath = "";
  let engrave = "";

  if (piece.kind === "back") {
    cutPath = ringsToPath([rectRing(0, 0, W, H)]);
  }
  else if (piece.kind === "front") {
    // The outside, and the window (a ring inside a ring = a hole)
    cutPath = ringsToPath([rectRing(0, 0, W, H),
                           rectRing(MAT_WIDTH, MAT_WIDTH, W - MAT_WIDTH * 2, H - MAT_WIDTH * 2)]);
  }
  else {
    const shape = layerCutShape(piece.layer);
    if (shape) {
      cutPath = shape.map(polygon => ringsToPath(polygon)).join("");
    } else {
      cutPath = ringsToPath(layerPolygons(piece.layer));  // the not-merged fallback
    }
    engrave = engraveSVG(piece.layer);
  }

  const lines = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + project.frame.w + 'in" height="' + project.frame.h + 'in" viewBox="0 0 ' + W + " " + H + '">',
    "  <!-- Kept · " + piece.number + " " + escapeXML(piece.name) + " · " + project.frame.w + " x " + project.frame.h +
      " in · red line = cut, blue fill = engrave · open at 100% size -->"
  ];
  const engraveGroup = engrave ? '  <g id="engrave" fill="' + ENGRAVE_COLOR + '" stroke="none">' + engrave + "</g>" : "";
  const cutGroup = '  <g id="cut" fill="none" stroke="' + CUT_COLOR + '" stroke-width="' + CUT_WIDTH + '">' +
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
    let tag = "OPTIONAL";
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
  document.getElementById("download-zip").textContent = "Download SVGs · " + pieces.length + " files";

  // The engraved-text box, only for layers
  const layer = getLayer(makeSelected);
  document.getElementById("engrave-box").hidden = !layer;
  if (layer) document.getElementById("engrave-text").value = engraveText(layer);

  renderMakePreview();
}

// The middle: the selected piece's file, drawn right on the page
function renderMakePreview() {
  const piece = makePieces().find(p => p.key === makeSelected) || makePieces()[0];
  document.getElementById("make-title").textContent = piece.number + " · " + piece.name;
  document.getElementById("make-size").textContent = project.frame.w + " × " + project.frame.h + " in";

  // An SVG is just text, so we can put it straight into the page
  document.getElementById("make-preview").innerHTML = pieceSVG(piece, true);

  // A note under the preview, saying what this piece is
  let note = "";
  if (piece.kind === "back") note = "The board at the very back. Cut one rectangle.";
  if (piece.kind === "front") note = "Sits on top of everything. Its border (" + (MAT_WIDTH / UNITS_PER_INCH) + " in) hides the edges of the layers.";
  if (piece.kind === "layer") {
    note = "The dashed line is the frame front's window (only on screen, not in the file).";
    const text = engraveText(piece.layer).trim();
    if (text && textPlacement(piece.layer, text).hidden) {
      note += " The engraved text has no spot where it shows: the layers in front will cover it. A shorter text might fit.";
    }
  }
  // In 3D, the middle shows ALL the pieces, not just the selected one
  if (makeMode === "3d") {
    document.getElementById("make-title").textContent = "All pieces, stacked";
    note = "Drag to turn. Each layer is in its color from 03 Fit; the engraving shows as a darker burned mark.";
  }
  document.getElementById("make-note").textContent = note;
}


// ---------------------------------------------------------------------
// DOWNLOAD: every piece's SVG in one ZIP file
// ---------------------------------------------------------------------
async function downloadZip() {
  const pieces = makePieces();
  const zip = new JSZip();                             // an empty ZIP (JSZip library)

  // One file per piece, named so they sort in stacking order:
  // "01-background.svg", "02-the-park.svg", ...
  for (const piece of pieces) {
    zip.file(piece.number + "-" + fileSafe(piece.name) + ".svg", pieceSVG(piece, false));
  }

  // A short note for whoever runs the laser
  zip.file("README.txt", [
    "Kept · laser files" + (project.friend ? " · a gift for " + project.friend : ""),
    "",
    "Every file is " + project.frame.w + " x " + project.frame.h + " in. Open them at 100% / actual size.",
    "Red line (#FF0000, 0.01 in) = vector cut. Blue fill (#0000FF) = engrave.",
    "Engrave first, then cut.",
    "",
    "Stack them in number order: 01 at the back, " + pieces[pieces.length - 1].number + " at the front.",
    ...pieces.map(p => "  " + p.number + "  " + p.name)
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
