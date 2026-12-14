// =====================================================================
// KEPT — Print a template (piece 4c)
// template.js — the "Print a template" side of step 04 Make.
//
// No laser? This makes a PDF to print at full size. You tape or trace each
// page onto any material (felt, foam board, fabric, cardboard...) and cut
// along the lines by hand.
//
// THE PDF:
//   page 1     how to print, a 1-inch test square (to check the printer
//              printed at the real size), and the order to stack the pieces
//   then       one page per piece, back to front: its outline in black, at
//              actual size, with gray corner marks and a small label
// A piece that's bigger than the paper (an 8 x 10 in layer on A4) is split
// across pages ("tiles"). The pages overlap a little, and a dashed line on
// each shows where to line them up before taping them together.
//
// ONE DRAWING, TWO PLACES: each page is drawn by ONE function, with a "pen"
// it's handed. The screen preview gets a pen that writes SVG, the PDF gets
// a pen that draws with jsPDF. So the preview always matches the PDF.
//
// The PDF is made with a library called jsPDF (loaded in index.html, like
// JSZip). Its text uses Inter, the same font file as the engraving.
//
// Everything on a page is measured in INCHES from the page's top-left corner.
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
// The paper sizes, in inches (A4 is 210 x 297 mm)
const PAPERS = {
  letter:  { label: "Letter",  size: "8.5 × 11 in",  w: 8.5,  h: 11 },
  a4:      { label: "A4",      size: "210 × 297 mm", w: 8.27, h: 11.69 },
  tabloid: { label: "Tabloid", size: "11 × 17 in",   w: 11,   h: 17 }
};
const PAPER_ORDER = ["letter", "a4", "tabloid"];

const PAGE_MARGIN = 0.25;     // most printers can't print closer than 1/4 in to the edge
const LABEL_SPACE = 0.25;     // room at the bottom of each page for its label
const PAGE_OVERLAP = 0.5;          // split pieces: how much the pages overlap (1/2 in)
const MARK_LENGTH = 0.3;      // the corner marks' arms (in)

const CUT_LINE = 0.75;        // line widths, in points (72 points = 1 inch)
const THIN_LINE = 0.5;
const PRINT_INK = "#000000";        // the cut lines and the text
const PRINT_GRAY = "#888888";       // corner marks, overlap lines, engraved letters, small text

// "Before you cut": shown on the page AND on page 1 of the PDF
const TEMPLATE_STEPS = [
  'Print at 100% or "Actual size", never "Fit to page".',
  "Measure the test square on page 1. It should be exactly 1 inch.",
  "Tape or trace each page onto your material, then cut along the black lines.",
  "Glue the layers face to face in number order, then fit them into the frame (if you print it)."
];


// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
let makeOutput = "laser";     // the switch at the top of 04 Make: "laser" or "print"
let printPage = 0;            // which page the preview shows (0 = page 1)
let templateFont = null;      // the font file for the PDF, once loaded (a Promise)

// The print settings are saved with the project (so they're there next time):
//   paper  = "letter", "a4" or "tabloid"
//   marks  = draw the corner marks?
//   mirror = flip every piece left to right (to trace onto the BACK of a material)
//   skip   = the pieces NOT to print, by key ("back", "front" or a layer's id).
//            (A list of the ones to skip, so a new place is printed automatically.)
function printSettings() {
  if (!project.print) project.print = { paper: "letter", marks: true, mirror: false, skip: ["back"] };
  return project.print;
}


// ---------------------------------------------------------------------
// SETTING UP (called once, from setupMake() in make.js)
// ---------------------------------------------------------------------
function setupTemplate() {
  // The Laser cut / Print a template switch at the top of 04 Make
  for (const btn of document.querySelectorAll(".output-btn")) {
    btn.addEventListener("click", () => setMakeOutput(btn.dataset.output));
  }

  // One button per paper size
  const paperButtons = document.getElementById("paper-buttons");
  for (const key of PAPER_ORDER) {
    const btn = makeEl("button", "view-btn", PAPERS[key].label);
    btn.type = "button";
    btn.dataset.paper = key;
    btn.title = PAPERS[key].size;
    btn.addEventListener("click", () => { printSettings().paper = key; renderTemplate(); });
    paperButtons.appendChild(btn);
  }

  // The two checkboxes
  document.getElementById("print-marks").addEventListener("change", (e) => {
    printSettings().marks = e.target.checked;
    renderTemplate();
  });
  document.getElementById("print-mirror").addEventListener("change", (e) => {
    printSettings().mirror = e.target.checked;
    renderTemplate();
  });

  // Page back / next
  onClick("print-prev", () => { printPage--; renderTemplate(); });
  onClick("print-next", () => { printPage++; renderTemplate(); });

  // The "Before you cut" steps on the page
  const steps = document.getElementById("print-steps");
  TEMPLATE_STEPS.forEach((step, i) => {
    const li = makeEl("li");
    li.appendChild(makeEl("span", "mono", pad2(i + 1)));
    li.appendChild(makeEl("span", "", step));
    steps.appendChild(li);
  });

  onClick("download-pdf", downloadTemplate);
  onClick("print-now", printTemplate);
}

// Switches 04 Make between "laser" (the SVG files) and "print" (the template)
function setMakeOutput(output) {
  makeOutput = output;
  for (const btn of document.querySelectorAll(".output-btn")) {
    btn.classList.toggle("active", btn.dataset.output === output);
  }
  document.getElementById("make-laser").hidden = (output !== "laser");
  document.getElementById("make-print").hidden = (output !== "print");
  if (output === "print") renderTemplate();
}

// 1 → "01"
function pad2(n) {
  return String(n).padStart(2, "0");
}


// ---------------------------------------------------------------------
// THE PAGES
// ---------------------------------------------------------------------
// Is this piece ticked in "Pieces to print"?
function piecePrinted(piece) {
  return !printSettings().skip.includes(piece.key);
}

// How a piece goes onto the paper (pieces come in different sizes: the
// layers, the bigger back board and front, the thin walls). Gives a list
// of "tiles", one per page:
//   x, y, w, h = which part of the piece is on this page (in inches, from
//                the piece's top-left corner)
//   left, top  = where that part goes on the page
//   col, row, cols, rows = for split pieces: which tile this is, of how many
function pieceTiles(paper, piece) {
  const { w: pieceW, h: pieceH } = pieceInches(piece);  // (make.js)
  // The room on the paper: inside the margins, above the label
  const roomW = paper.w - PAGE_MARGIN * 2;
  const roomH = paper.h - PAGE_MARGIN * 2 - LABEL_SPACE;

  // It fits: one page, with the piece in the middle of the room
  if (pieceW <= roomW && pieceH <= roomH) {
    return [{ x: 0, y: 0, w: pieceW, h: pieceH,
              left: PAGE_MARGIN + (roomW - pieceW) / 2, top: PAGE_MARGIN + (roomH - pieceH) / 2,
              col: 0, row: 0, cols: 1, rows: 1 }];
  }

  // It doesn't fit: split it. Each page shows a full room of the piece, but
  // the next page starts PAGE_OVERLAP before this one ends (so they overlap).
  const cols = Math.ceil((pieceW - PAGE_OVERLAP) / (roomW - PAGE_OVERLAP));
  const rows = Math.ceil((pieceH - PAGE_OVERLAP) / (roomH - PAGE_OVERLAP));
  const tiles = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * (roomW - PAGE_OVERLAP), y = row * (roomH - PAGE_OVERLAP);
      tiles.push({ x, y, w: Math.min(roomW, pieceW - x), h: Math.min(roomH, pieceH - y),
                   left: PAGE_MARGIN, top: PAGE_MARGIN, col, row, cols, rows });
    }
  }
  return tiles;
}

// Every page of the PDF, in order: page 1 (the instructions), then every
// tile of every ticked piece
function templatePages() {
  const pages = [{ kind: "intro" }];
  for (const piece of makePieces()) {
    if (!piecePrinted(piece)) continue;
    for (const tile of pieceTiles(PAPERS[printSettings().paper], piece)) pages.push({ kind: "piece", piece, tile });
  }
  return pages;
}

// Draws page number i (0 = page 1) of "pages" with a pen (see THE PENS below)
function drawTemplatePage(pages, i, pen) {
  if (pages[i].kind === "intro") drawIntroPage(pages, pen);
  else drawPiecePage(pages, i, pen);
}


// ---------------------------------------------------------------------
// PAGE 1: how to print, the test square, the stacking order
// ---------------------------------------------------------------------
function drawIntroPage(pages, pen) {
  const s = printSettings();
  const paper = PAPERS[s.paper];
  const left = 0.75, right = paper.w - 0.75;           // a wider margin: this page is for reading

  // Title
  pen.text("Kept", left, 1.05, { size: 30 });
  pen.text("Print template" + (project.friend ? " · a gift for " + project.friend : ""), left, 1.42, { size: 12, color: PRINT_GRAY });

  // The 1-inch test square, top right. If it doesn't measure 1 inch, the
  // printer shrank or stretched the page.
  const top = 0.7;
  pen.rect(right - 1, top, 1, 1, { width: CUT_LINE });
  pen.text("1 in", right - 0.5, top + 0.56, { size: 10, align: "center" });
  pen.text("Test square", right - 0.5, top + 1.22, { size: 8, align: "center", color: PRINT_GRAY });

  // Before you cut
  let y = 2.4;
  pen.text("Before you cut", left, y, { size: 15 });
  TEMPLATE_STEPS.forEach((step, i) => {
    y += 0.34;
    pen.text(pad2(i + 1), left, y, { size: 9, color: PRINT_GRAY });
    pen.text(step, left + 0.35, y, { size: 10.5 });
  });

  // Extra notes, only when they apply
  const notes = [];
  // (the biggest piece is the back board, so if any piece is split, it is)
  const tiles = pieceTiles(paper, makePieces()[0]);
  if (tiles.length > 1) notes.push("Pieces too big for one page are split across pages: overlap them so the dashed lines meet, then tape.");
  if (s.mirror) notes.push("Mirrored: trace onto the BACK of your material, so each piece faces the right way.");
  if (project.layers.some(l => engraveText(l).trim())) notes.push("Gray letters are the text you added. Draw, paint or stitch them on.");
  y += 0.12;
  for (const note of notes) {
    y += 0.3;
    pen.text(note, left + 0.35, y, { size: 9.5, color: PRINT_GRAY });
  }

  // The pieces, back to front, and which page(s) each one is on
  y += 0.75;
  pen.text("Pieces, back to front", left, y, { size: 15 });
  y += 0.12;
  for (const piece of makePieces()) {
    y += 0.32;
    // The page numbers of this piece's pages (page numbers count from 1)
    const onPages = [];
    pages.forEach((p, i) => { if (p.piece && p.piece.key === piece.key) onPages.push(i + 1); });
    let where = "not printed";
    if (onPages.length === 1) where = "page " + onPages[0];
    if (onPages.length > 1) where = "pages " + onPages[0] + "–" + onPages[onPages.length - 1];

    pen.text(piece.number, left, y, { size: 9, color: PRINT_GRAY });
    pen.text(piece.name, left + 0.35, y, { size: 10.5 });
    pen.text(where, right, y, { size: 9, align: "right", color: onPages.length ? PRINT_INK : PRINT_GRAY });
    pen.line(left, y + 0.1, right, y + 0.1, { width: THIN_LINE, color: "#DDDDDD" });
  }

  pageLabel(pen, paper, "KEPT · PRINT TEMPLATE", "PAGE 1 OF " + pages.length);
}


// ---------------------------------------------------------------------
// A PIECE'S PAGE
// ---------------------------------------------------------------------
function drawPiecePage(pages, i, pen) {
  const s = printSettings();
  const paper = PAPERS[s.paper];
  const { piece, tile } = pages[i];

  // Turns a point of the piece (in units, 100 per inch) into a point on
  // this page (in inches): mirrored if Mirror is on, then moved so this
  // page's part of the piece lands in the right spot.
  const toPage = ([x, y]) => {
    let inX = x / UNITS_PER_INCH, inY = y / UNITS_PER_INCH;
    if (s.mirror) inX = pieceInches(piece).w - inX;
    return [tile.left + inX - tile.x, tile.top + inY - tile.y];
  };

  // Only draw inside this page's part of the piece (a little extra, so the
  // lines along the edge aren't cut in half)
  pen.clip(tile.left - 0.02, tile.top - 0.02, tile.w + 0.04, tile.h + 0.04);

  // The outline: the lines to cut
  pen.lines(pieceRings(piece).map(ring => ring.map(toPage)), { width: CUT_LINE });

  // Text added in 04 Make: its letter outlines, in gray
  if (piece.kind === "layer") {
    const path = engravePath(piece.layer);              // (make.js; null = no text)
    if (path) pen.curves(path.commands, toPage, { width: THIN_LINE, color: PRINT_GRAY });
  }
  // The back board: the sky shapes from the Background tab, in gray
  // (to trace, paint or draw on, since they aren't cut out)
  const sky = piece.kind === "back" ? shiftRings(backgroundRings(), pieceInset(piece)) : [];   // (make.js)
  if (sky.length > 0) pen.lines(sky.map(ring => ring.map(toPage)), { width: THIN_LINE, color: PRINT_GRAY });

  // Corner marks: a small gray "L" in each corner of the piece, along its
  // edges. They show exactly where the frame's corners are, even where a
  // layer has no outline (the sky), so the pieces can be lined up.
  if (s.marks) {
    const { w: W, h: H } = pieceSize(piece), arm = MARK_LENGTH * UNITS_PER_INCH;
    for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
      pen.open([[cx + dx * arm, cy], [cx, cy], [cx, cy + dy * arm]].map(toPage), { width: THIN_LINE, color: PRINT_GRAY });
    }
  }
  pen.unclip();

  // Split pieces: a dashed line in the middle of each overlap, with the page
  // to line it up with. (The neighbor tile is the next / previous page, or
  // a whole row of pages away.)
  const pageNumber = i + 1;
  const dashed = { width: THIN_LINE, color: PRINT_GRAY, dash: [0.06, 0.05] };
  const tileTop = tile.top, tileBottom = tile.top + tile.h;
  const tileLeft = tile.left, tileRight = tile.left + tile.w;
  if (tile.col < tile.cols - 1) {                       // a page to the right
    const x = tileRight - PAGE_OVERLAP / 2;
    pen.line(x, tileTop, x, tileBottom, dashed);
    pen.text("line up with page " + (pageNumber + 1) + " ›", x - 0.06, tileTop + MARK_LENGTH + 0.2, { size: 7, align: "right", color: PRINT_GRAY });
  }
  if (tile.col > 0) {                                   // a page to the left
    const x = tileLeft + PAGE_OVERLAP / 2;
    pen.line(x, tileTop, x, tileBottom, dashed);
    pen.text("‹ line up with page " + (pageNumber - 1), x + 0.06, tileTop + MARK_LENGTH + 0.2, { size: 7, color: PRINT_GRAY });
  }
  if (tile.row < tile.rows - 1) {                       // a page below
    const y = tileBottom - PAGE_OVERLAP / 2;
    pen.line(tileLeft, y, tileRight, y, dashed);
    pen.text("line up with page " + (pageNumber + tile.cols) + " below", tileLeft + 0.1, y - 0.06, { size: 7, color: PRINT_GRAY });
  }
  if (tile.row > 0) {                                   // a page above
    const y = tileTop + PAGE_OVERLAP / 2;
    pen.line(tileLeft, y, tileRight, y, dashed);
    pen.text("line up with page " + (pageNumber - tile.cols) + " above", tileLeft + 0.1, y + 0.14, { size: 7, color: PRINT_GRAY });
  }

  // The label at the bottom
  const parts = tile.cols * tile.rows;
  const partText = parts > 1 ? " · PART " + (tile.row * tile.cols + tile.col + 1) + " OF " + parts : "";
  pageLabel(pen, paper,
            "KEPT · " + piece.number + " " + piece.name.toUpperCase() + (s.mirror ? " · MIRRORED" : "") + " · PRINT AT 100% / ACTUAL SIZE",
            "CUT ALONG THE BLACK LINES · PAGE " + pageNumber + " OF " + pages.length + partText);
}

// The small label along the bottom of a page: one text on the left, one on the right
function pageLabel(pen, paper, leftText, rightText) {
  const y = paper.h - PAGE_MARGIN - 0.06;
  pen.text(leftText, PAGE_MARGIN, y, { size: 6.5, color: PRINT_GRAY });
  pen.text(rightText, paper.w - PAGE_MARGIN, y, { size: 6.5, align: "right", color: PRINT_GRAY });
}


// ---------------------------------------------------------------------
// THE PENS
// ---------------------------------------------------------------------
// A pen is an object with the same drawing commands, whatever it draws on.
// All sizes in inches, except line widths and text sizes, in points.
//   lines(rings, style)           closed outlines (each ring = a list of [x, y])
//   open(points, style)           one line through some points, not closed
//   line(x1, y1, x2, y2, style)   one straight line
//   rect(x, y, w, h, style)       a rectangle's outline
//   curves(commands, move, style) letter outlines (opentype.js commands; "move"
//                                 turns each of their points into a page point)
//   text(words, x, y, style)      text; style.align = "left", "center" or "right"
//   clip(x, y, w, h) ... unclip() only draw inside a rectangle, in between
// style = { width (points), color, dash: [line, gap] (inches), size (points) }

// THE SCREEN PEN: writes SVG elements (as text), for the preview
function svgPen() {
  const parts = [];
  const num = (n) => +n.toFixed(4);
  // The stroke settings of a style, written as SVG
  const stroke = (st) => 'fill="none" stroke="' + (st.color || PRINT_INK) + '" stroke-width="' + num((st.width || CUT_LINE) / 72) + '"' +
                         ' stroke-linejoin="round"' + (st.dash ? ' stroke-dasharray="' + st.dash.join(" ") + '"' : "");
  const pointsText = (points) => points.map(([x, y]) => num(x) + " " + num(y)).join(" L");

  return {
    parts,
    lines(rings, st) {
      parts.push('<path fill-rule="evenodd" d="' + rings.map(r => "M" + pointsText(r) + "Z").join("") + '" ' + stroke(st) + "/>");
    },
    open(points, st) {
      parts.push('<path d="M' + pointsText(points) + '" ' + stroke(st) + "/>");
    },
    line(x1, y1, x2, y2, st) { this.open([[x1, y1], [x2, y2]], st); },
    rect(x, y, w, h, st)     { this.lines([rectRing(x, y, w, h)], st); },
    curves(commands, move, st) {
      let d = "";
      for (const c of commands) {
        // M = move, L = line, Q = curve with 1 control point, C = with 2, Z = close
        if (c.type === "Z") { d += "Z"; continue; }
        const points = [];
        if (c.type === "C") points.push(move([c.x1, c.y1]), move([c.x2, c.y2]));
        if (c.type === "Q") points.push(move([c.x1, c.y1]));
        points.push(move([c.x, c.y]));
        d += c.type + points.map(([x, y]) => num(x) + " " + num(y)).join(" ");
      }
      parts.push('<path d="' + d + '" ' + stroke(st) + "/>");
    },
    text(words, x, y, st) {
      const anchor = { left: "start", center: "middle", right: "end" }[st.align || "left"];
      parts.push('<text x="' + num(x) + '" y="' + num(y) + '" font-size="' + num(st.size / 72) + '" fill="' + (st.color || PRINT_INK) +
                 '" text-anchor="' + anchor + '" font-family="Inter, sans-serif" font-weight="600">' + escapeXML(words) + "</text>");
    },
    clip(x, y, w, h) {
      parts.push('<clipPath id="tile-clip"><rect x="' + num(x) + '" y="' + num(y) + '" width="' + num(w) + '" height="' + num(h) + '"/></clipPath>' +
                 '<g clip-path="url(#tile-clip)">');
    },
    unclip() { parts.push("</g>"); }
  };
}

// THE PDF PEN: draws on a jsPDF document ("doc"), in inches.
// fontName = the font to write with ("Inter", or "helvetica" if Inter didn't load)
function pdfPen(doc, fontName) {
  // Set the line width, color and dashes before drawing a line
  const setStroke = (st) => {
    doc.setLineWidth((st.width || CUT_LINE) / 72);
    doc.setDrawColor(st.color || PRINT_INK);
    doc.setLineDashPattern(st.dash || [], 0);
    doc.setLineJoin("round");
  };
  // Draws one line through some points. jsPDF's path() takes steps like
  // { op: "m", c: [x, y] } (m = move to, l = line to, h = close).
  const drawPoints = (points, closed) => {
    const steps = points.map(([x, y], i) => ({ op: i === 0 ? "m" : "l", c: [x, y] }));
    if (closed) steps.push({ op: "h", c: [] });
    doc.path(steps);
    doc.stroke();
  };

  return {
    lines(rings, st) { setStroke(st); for (const ring of rings) drawPoints(ring, true); },
    open(points, st) { setStroke(st); drawPoints(points, false); },
    line(x1, y1, x2, y2, st) { this.open([[x1, y1], [x2, y2]], st); },
    rect(x, y, w, h, st)     { this.lines([rectRing(x, y, w, h)], st); },
    curves(commands, move, st) {
      setStroke(st);
      // PDF has no curves with 1 control point (Q), only with 2 (C). A Q curve
      // is the same as a C curve with its 2 control points 2/3 of the way
      // from each end to the Q's control point.
      const steps = [];
      let at = [0, 0];                                 // where the pen is now
      for (const c of commands) {
        if (c.type === "Z") { steps.push({ op: "h", c: [] }); continue; }
        const end = move([c.x, c.y]);
        if (c.type === "M") steps.push({ op: "m", c: end });
        if (c.type === "L") steps.push({ op: "l", c: end });
        if (c.type === "C") steps.push({ op: "c", c: [...move([c.x1, c.y1]), ...move([c.x2, c.y2]), ...end] });
        if (c.type === "Q") {
          const q = move([c.x1, c.y1]);
          const c1 = [at[0] + (q[0] - at[0]) * 2 / 3, at[1] + (q[1] - at[1]) * 2 / 3];
          const c2 = [end[0] + (q[0] - end[0]) * 2 / 3, end[1] + (q[1] - end[1]) * 2 / 3];
          steps.push({ op: "c", c: [...c1, ...c2, ...end] });
        }
        at = end;
      }
      doc.path(steps);
      doc.stroke();
    },
    text(words, x, y, st) {
      doc.setFont(fontName, "normal");
      doc.setFontSize(st.size);
      doc.setTextColor(st.color || PRINT_INK);
      doc.text(words, x, y, { align: st.align || "left" });
    },
    clip(x, y, w, h) {
      doc.saveGraphicsState();                         // (so unclip can undo the clip)
      doc.rect(x, y, w, h, null);                      // null = just the shape, don't draw it
      doc.clip();
      doc.discardPath();
    },
    unclip() { doc.restoreGraphicsState(); }
  };
}


// ---------------------------------------------------------------------
// THE PAGE ON SCREEN
// ---------------------------------------------------------------------
function renderTemplate() {
  const s = printSettings();
  const paper = PAPERS[s.paper];
  const pages = templatePages();
  printPage = constrain(printPage, 0, pages.length - 1);

  // LEFT: the paper buttons, the note under them, the checkboxes
  for (const btn of document.querySelectorAll("#paper-buttons .view-btn")) {
    btn.classList.toggle("active", btn.dataset.paper === s.paper);
  }
  // (the back board is the biggest piece: if it fits, everything does)
  const tiles = pieceTiles(paper, makePieces()[0]);
  document.getElementById("paper-note").textContent = paper.size + " · " +
    (tiles.length === 1 ? "every piece fits on one page."
                        : "too small for the biggest pieces, so they're split across pages, with overlap lines to tape them together.");
  document.getElementById("print-size").textContent = project.frame.w + " × " + project.frame.h + " in";
  document.getElementById("print-marks").checked = s.marks;
  document.getElementById("print-mirror").checked = s.mirror;

  // LEFT: "Pieces to print", one checkbox per piece
  const list = document.getElementById("print-pieces");
  list.innerHTML = "";
  for (const piece of makePieces()) {
    const label = makeEl("label", "check-label print-piece");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = piecePrinted(piece);
    box.addEventListener("change", () => {
      // Ticked = take it off the skip list. Not ticked = put it on.
      s.skip = s.skip.filter(key => key !== piece.key);
      if (!box.checked) s.skip.push(piece.key);
      renderTemplate();
    });
    label.appendChild(box);
    label.appendChild(makeEl("span", "mono", piece.number));
    label.appendChild(makeEl("span", "", piece.name));     // as text, so any name is safe
    list.appendChild(label);
  }

  // MIDDLE: the title, the page itself, the back / next buttons
  const page = pages[printPage];
  let title = "Page " + (printPage + 1) + " of " + pages.length + " · ";
  title += page.kind === "intro" ? "How to print" : page.piece.number + " · " + page.piece.name;
  document.getElementById("print-title").textContent = title;
  document.getElementById("print-prev").disabled = printPage === 0;
  document.getElementById("print-next").disabled = printPage === pages.length - 1;

  // The page: a white sheet of paper (an SVG the paper's size), drawn with the screen pen
  const pen = svgPen();
  drawTemplatePage(pages, printPage, pen);
  document.getElementById("print-preview").innerHTML =
    '<svg class="paper" viewBox="0 0 ' + paper.w + " " + paper.h + '">' +
    '<rect width="' + paper.w + '" height="' + paper.h + '" fill="#fff"/>' + pen.parts.join("") + "</svg>";

  // The note under the page
  let note = "Page 1 has the test square and the order to stack the pieces.";
  if (page.kind === "piece") {
    note = "Cut along the black lines." + (s.marks ? " The gray corner marks show the frame's corners." : "");
    if (tiles.length > 1) note += " This piece is split across " + tiles.length + " pages: overlap them so the dashed lines meet, then tape.";
  }
  document.getElementById("print-note").textContent = note;

  // RIGHT: the download button says how many pages
  document.getElementById("download-pdf").textContent = "Download PDF · " + pages.length + (pages.length === 1 ? " page" : " pages");
}


// ---------------------------------------------------------------------
// THE PDF
// ---------------------------------------------------------------------
// Makes the whole PDF (a jsPDF document), every page drawn with the PDF pen
async function makeTemplatePDF() {
  const paper = PAPERS[printSettings().paper];
  const pages = templatePages();

  // A new PDF, measured in inches, the size of the paper
  const doc = new jspdf.jsPDF({ unit: "in", format: [paper.w, paper.h], orientation: "portrait" });
  const fontName = await addTemplateFont(doc);

  pages.forEach((page, i) => {
    if (i > 0) doc.addPage([paper.w, paper.h], "portrait");   // (the PDF starts with page 1 already)
    drawTemplatePage(pages, i, pdfPen(doc, fontName));
  });
  return doc;
}

// Puts Inter (the font file in fonts/) into the PDF, so its text looks like
// Kept. Gives back the font's name to write with. If the file can't be
// loaded, the PDF uses Helvetica (built into every PDF reader) instead.
async function addTemplateFont(doc) {
  try {
    // Load the file once, and keep it for the next PDF
    if (!templateFont) templateFont = fetch(FONT_FILE).then(r => r.arrayBuffer());
    const bytes = new Uint8Array(await templateFont);
    // jsPDF wants the file as "base64" text. btoa() makes that from a string
    // with one character per byte, built here in chunks (one big one is too much at once).
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    doc.addFileToVFS("Inter-SemiBold.ttf", btoa(binary));
    doc.addFont("Inter-SemiBold.ttf", "Inter", "normal");
    return "Inter";
  } catch (err) {
    console.warn("Kept: couldn't load Inter for the PDF, using Helvetica.", err);
    templateFont = null;                               // (try again next time)
    return "helvetica";
  }
}

// "Download PDF": saves the file
async function downloadTemplate() {
  const doc = await makeTemplatePDF();
  doc.save("kept-" + fileSafe(project.friend || "gift") + "-template.pdf");   // (fileSafe is in make.js)
}

// "Print now": opens the PDF in a new tab, and asks it to open the print
// window (autoPrint). If the browser blocks the new tab, it downloads instead.
async function printTemplate() {
  const doc = await makeTemplatePDF();
  doc.autoPrint();
  const tab = window.open(doc.output("bloburl"), "_blank");
  if (!tab) doc.save("kept-" + fileSafe(project.friend || "gift") + "-template.pdf");
}
