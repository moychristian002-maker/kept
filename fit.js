// =====================================================================
// KEPT — Fit (piece 3)
// fit.js — step 03 Fit: style the whole shadowbox and see it in 3D.
//
// WHAT YOU CAN DO HERE (3a):
// - "Minimal ↔ Bold": ONE slider for the hills of the whole box, from flat
//   (clean silhouettes) to tall hills that sit closer together.
// - Each layer also has its OWN hills slider, to make one layer flatter or
//   bumpier than the rest (for example a flat court in front of hilly parks).
//   Both sliders feed into groundY() in sketch.js, so the Build step changes
//   too, and shapes on the ground ride along with the new hills.
// - Colors: the preview is black and white. The layers go from light gray at
//   the back to near-black at the front, the way things far away look paler,
//   in front of a white background. You can still give any layer, and the
//   background (the board at the very back), its own color.
//   Each layer is cut from ONE sheet of material, so a layer has one color.
//   These colors are ONLY for the preview. The laser files (piece 4) stay
//   red / blue / black, because the laser only cares about lines.
// - A 3D preview of the layers stacked inside a frame. Drag it to turn it,
//   or click Front / Angle / Side / Exploded.
//
// HOW THE 3D PREVIEW WORKS:
// - It's a SECOND p5 sketch, in "instance mode". The main sketch (sketch.js)
//   owns the Build canvas; this one owns the preview canvas, in 3D (WEBGL).
//   In instance mode every p5 function is written as p.something (p.box,
//   p.rotateY...), so the two sketches don't get mixed up.
// - Each layer is drawn flat, once, onto its own picture (a p5.Graphics) in
//   its color, see-through everywhere else. In 3D, each picture is put on a
//   flat rectangle (a "plane"), one behind the other, like the real layers.
// - The pictures are only redrawn when something changes (a slider, a color),
//   not 60 times a second, because drawing every shape is the slow part.
// - The Make page borrows this same 3D preview ("Flat file / 3D" switch).
//   movePreviewTo() moves the canvas there, and then the pictures also show
//   the engraving, and the frame front is drawn on top.
// - Layers are drawn from back to front, so the front ones cover the back
//   ones. That's also why you can't turn it all the way around: from behind,
//   that order would be wrong. (It's turned at most about 80° either way.)
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
// The black-and-white colors of the preview.
// BACK_COLOR = the board at the very back of the box (off-white).
// LAYER_GRAYS = 5 grays from the BACK layer (light) to the FRONT layer (near-black).
// With fewer than 5 layers, layers get grays spread out across the 5.
const BACK_COLOR = "#f4f4f2";
const LAYER_GRAYS = ["#d9d9d5", "#b3b3ae", "#8a8a85", "#555552", "#1e1e1e"];

// Sizes in the 3D preview, in units (100 units = 1 inch, same as everywhere)
const LAYER_GAP = 12.5;       // from one layer to the next: one sheet (1/8 in), because
                              // the layers are glued face to face (SHEET_THICK in make.js)
const EXPLODED_GAP = 230;     // space between layers in the Exploded view
const LAYER_THICK = 12;       // how thick each layer looks (about 1/8 in)
const PICTURE_SCALE = 0.6;    // pixels per unit in each layer's picture (higher = sharper, slower)
const ETCH_LINE = 3;          // how thick etched outlines look in 3D, in units (about 2 pixels;
                              // the real line is far thinner, but it would be invisible here)

// The camera angles for the view buttons.
// yaw = turn left / right, pitch = tilt up / down (both in radians), gap = space between layers
const VIEWS = {
  front:    { yaw: 0,     pitch: 0,     gap: LAYER_GAP },
  angle:    { yaw: -0.55, pitch: -0.12, gap: LAYER_GAP },
  side:     { yaw: -1.3,  pitch: -0.05, gap: LAYER_GAP },
  exploded: { yaw: -0.75, pitch: -0.2,  gap: EXPLODED_GAP }
};
const MAX_YAW = 1.4;          // about 80°: how far you can turn it by dragging
const MAX_PITCH = 0.6;        // about 35°: how far you can tilt it


// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
let preview = null;               // the 3D p5 sketch (made in setupFit)
let previewReady = false;         // true once its setup() has run
let layerPictures = [];           // one p5.Graphics picture per layer, back to front
let backPicture = null;           // the Background layer's sky shapes, in white (tinted when drawn)
let picturesStale = true;         // true = the pictures need redrawing (something changed)
let view   = { ...VIEWS.angle };  // the camera right now...
let target = { ...VIEWS.angle };  // ...and where it's moving to (it glides there smoothly)
let turning = false;              // true while you're dragging the preview to turn it

// The SAME 3D preview is also used on the Make page ("Flat file / 3D" switch).
// There's only one 3D canvas; we move it to whichever page needs it.
let previewCanvasEl = null;               // the 3D canvas as a plain HTML element
let previewHolderId = "preview-holder";   // the box the canvas is in right now
let previewShowsCuts = false;             // true on the Make page: also show the
                                          // engraving and the frame front, like the real cut pieces


// ---------------------------------------------------------------------
// SETTING UP (called once, from setup() in sketch.js)
// ---------------------------------------------------------------------
function setupFit() {
  // The Minimal ↔ Bold slider: 0..100 on screen, 0..1 in the project
  document.getElementById("bold-slider").addEventListener("input", (e) => {
    fitStyle().bumpiness = Number(e.target.value) / 100;
    refreshPreview();
  });

  // The view buttons (Front, Angle, Side, Exploded), on the Fit page AND the Make page
  for (const btn of document.querySelectorAll(".view-btn[data-view]")) {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  }

  document.getElementById("next-make").addEventListener("click", () => showStep("make"));

  // Start the 3D sketch inside <div id="preview-holder">
  preview = new p5(previewSketch, "preview-holder");
}

// Runs every time you open the Fit step (called from showStep() in sketch.js)
function openFit() {
  const style = fitStyle();
  document.getElementById("bold-slider").value = Math.round(style.bumpiness * 100);
  renderFitLayers();
  movePreviewTo("preview-holder", false);   // the 3D canvas comes back from Make, if it was there
}

// Puts the 3D canvas inside another box on the page (appendChild MOVES an
// element if it's already on the page) and sets what it shows.
function movePreviewTo(holderId, showCuts) {
  if (!previewReady) return;
  previewHolderId = holderId;
  previewShowsCuts = showCuts;
  document.getElementById(holderId).appendChild(previewCanvasEl);
  sizePreview();
  refreshPreview();
}

// The Fit settings. Gifts saved before piece 3 don't have them yet,
// so this adds the normal ones the first time they're needed.
function fitStyle() {
  if (!project.style) project.style = { bumpiness: 0.5 };
  delete project.style.palette;       // (gifts saved when there were color palettes had one)
  return project.style;
}

// Something changed: redraw the layer pictures before the next frame
function refreshPreview() {
  picturesStale = true;
}


// ---------------------------------------------------------------------
// COLORS
// ---------------------------------------------------------------------
// The color a layer shows in the preview: its own color if you picked one,
// otherwise its gray for its spot (back = light, front = dark).
function layerColor(layer) {
  if (layer.color) return layer.color;
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;
  const t = count > 1 ? index / (count - 1) : 1;                // 0 at the back, 1 at the front
  return LAYER_GRAYS[Math.round(t * (LAYER_GRAYS.length - 1))]; // the nearest of the 5 grays
}

// The color of the background (the board at the very back of the box):
// the color you picked for it, otherwise off-white.
function backColor() {
  return fitStyle().backColor || BACK_COLOR;
}


// ---------------------------------------------------------------------
// THE LAYER LIST (left panel): a color and a hills slider for each layer
// ---------------------------------------------------------------------
function renderFitLayers() {
  const list = document.getElementById("fit-layers");
  list.innerHTML = "";

  // First row: the BACKGROUND, behind every layer. It only has a color
  // (it's flat, so no hills slider).
  const backRow = makeEl("div", "fit-layer fit-background");
  const backHead = makeEl("div", "fit-layer-head");
  backHead.appendChild(makeEl("strong", "", "Background"));
  backHead.appendChild(makeEl("span", "mono tag", "BEHIND ALL"));
  backRow.appendChild(backHead);
  const backControls = makeEl("div", "fit-layer-controls");
  const backInput = document.createElement("input");
  backInput.type = "color";
  backInput.className = "color-swatch";
  backInput.value = backColor();
  backInput.title = "Pick the background's color (white unless you pick one)";
  backInput.addEventListener("input", () => {
    fitStyle().backColor = backInput.value;
    // (The background isn't one of the layer pictures, so nothing needs redrawing:
    // draw() reads backColor() every frame.)
  });
  backControls.appendChild(backInput);
  backControls.appendChild(makeEl("span", "hint small-hint", "The board at the very back of the box"));
  backRow.appendChild(backControls);
  list.appendChild(backRow);

  project.layers.forEach((layer, index) => {
    const row = makeEl("div", "fit-layer");

    // Top line: "L1  The park                BACK"
    // (To change the order, drag the layer tabs in 02 Build.)
    const head = makeEl("div", "fit-layer-head");
    head.appendChild(makeEl("span", "mono", "L" + (index + 1)));
    head.appendChild(makeEl("strong", "", layer.name));       // as text, so any name is safe
    if (index === 0) head.appendChild(makeEl("span", "mono tag", "BACK"));
    if (index === project.layers.length - 1) head.appendChild(makeEl("span", "mono tag", "FRONT"));
    row.appendChild(head);

    const controls = makeEl("div", "fit-layer-controls");

    // Color: the browser's own color picker. Changing it gives this layer its own color.
    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "color-swatch";
    colorInput.value = layerColor(layer);
    colorInput.title = "Pick this layer's own color (gray unless you pick one)";
    colorInput.addEventListener("input", () => {
      layer.color = colorInput.value;
      refreshPreview();
    });
    controls.appendChild(colorInput);

    // Hills: 0..200 on screen = 0..2 in the project (100 = same as the rest)
    const hillsLabel = makeEl("label", "hills-label");
    hillsLabel.appendChild(makeEl("span", "mono", "Flat"));
    const hillsInput = document.createElement("input");
    hillsInput.type = "range";
    hillsInput.min = 0;
    hillsInput.max = 200;
    hillsInput.value = Math.round((layer.hills ?? 1) * 100);
    hillsInput.title = "This layer's ground: flatter or bumpier than the rest (same as Size in 02 Build)";
    hillsInput.addEventListener("input", () => {
      // Undo (in 02 Build) remembers the ground's size too, so save once per drag
      if (!groundSliding) { saveForUndo(); groundSliding = true; }
      layer.hills = Number(hillsInput.value) / 100;
      refreshPreview();
    });
    hillsInput.addEventListener("change", () => groundSliding = false);
    hillsLabel.appendChild(hillsInput);
    hillsLabel.appendChild(makeEl("span", "mono", "Bumpy"));
    controls.appendChild(hillsLabel);

    row.appendChild(controls);
    list.appendChild(row);
  });
}


// ---------------------------------------------------------------------
// A LAYER AS POLYGONS
// ---------------------------------------------------------------------
// Every outline in one layer, as lists of [x, y] points in units:
// each part of each shape (moved, turned, flipped and sized into place),
// and the ground under the hills. Piece 4 (the SVG export) will use this too.
function layerPolygons(layer) {
  const polys = [];

  for (const s of layer.shapes) {
    const pivotY = shapePivotY(layer, s);
    for (const poly of SHAPES[s.type].polys) {
      // placePoint() (sketch.js) does the flip, size and turn around the pivot
      polys.push(poly.map(([x, y]) => {
        const [px, py] = placePoint(s, x, y);
        return [s.x + px, pivotY + py];
      }));
    }
  }

  // The ground: along the hills from left to right, then down and around the bottom
  const ground = [[0, frameH()]];
  for (let x = 0; x <= frameW(); x += 10) ground.push([x, groundY(layer, x)]);
  ground.push([frameW(), frameH()]);
  polys.push(ground);

  return polys;
}

// Draws one layer, flat, onto a picture (p5.Graphics) in one color.
// Everything else on the picture stays see-through.
function drawLayerPicture(g, layer) {
  g.clear();                      // see-through everywhere
  g.push();
  g.scale(PICTURE_SCALE);         // so we can draw in units
  g.noStroke();
  g.fill(layerColor(layer));
  for (const poly of layerPolygons(layer)) {
    g.beginShape();
    for (const [x, y] of poly) g.vertex(x, y);
    g.endShape(g.CLOSE);
  }

  // On the Make page: the engraving too. The laser etches the letters'
  // OUTLINES, so they're drawn as thin lines in a darker "burned" version of
  // the layer's color. engravePath() (make.js) gives the letters as an
  // outline (an opentype.js Path), which can draw itself onto a canvas.
  if (previewShowsCuts) {
    const path = engravePath(layer);
    if (path) {
      path.fill = null;                       // no fill: just the outline
      path.stroke = lerpColor(color(layerColor(layer)), color(0), 0.45).toString("#rrggbb");
      path.strokeWidth = ETCH_LINE;
      path.draw(g.drawingContext);            // drawingContext = the picture's plain canvas
    }
  }
  g.pop();
}


// ---------------------------------------------------------------------
// CAMERA: the view buttons and dragging
// ---------------------------------------------------------------------
// Glide to one of the views (the camera moves there smoothly in draw)
function setView(name) {
  target = { ...VIEWS[name] };
  for (const btn of document.querySelectorAll(".view-btn[data-view]")) {
    btn.classList.toggle("active", btn.dataset.view === name);
  }
}

// Makes the preview canvas fill the space it has
function sizePreview() {
  if (!previewReady) return;
  const holder = document.getElementById(previewHolderId);
  const w = holder.clientWidth;
  if (w === 0) return;                                  // its page is hidden
  const h = Math.max(380, Math.min(window.innerHeight - 260, 680));
  preview.resizeCanvas(w, h);
}


// ---------------------------------------------------------------------
// THE 3D SKETCH (instance mode: everything p5 is p.something)
// ---------------------------------------------------------------------
function previewSketch(p) {

  p.setup = () => {
    const cnv = p.createCanvas(600, 500, p.WEBGL);
    previewCanvasEl = cnv.elt;                          // the plain HTML canvas (to move it between pages)
    // Pressing on the preview starts turning it. The view buttons let go,
    // because now you're choosing the angle yourself.
    cnv.mousePressed(() => {
      turning = true;
      for (const btn of document.querySelectorAll(".view-btn[data-view]")) btn.classList.remove("active");
    });
    previewReady = true;
  };

  p.windowResized = () => sizePreview();

  // Dragging turns it: left / right = yaw, up / down = pitch.
  // movedX / movedY = how far the mouse moved since the last frame, in pixels.
  p.mouseDragged = () => {
    if (!turning) return;
    target.yaw   = p.constrain(target.yaw   + p.movedX * 0.01, -MAX_YAW,   MAX_YAW);
    target.pitch = p.constrain(target.pitch - p.movedY * 0.01, -MAX_PITCH, MAX_PITCH);
    view.yaw = target.yaw;                              // follow the mouse right away
    view.pitch = target.pitch;
  };
  p.mouseReleased = () => { turning = false; };

  p.draw = () => {
    // Only draw when the canvas can be seen. (offsetParent is null when the
    // canvas, or a box it's inside, is hidden.)
    if (!previewCanvasEl.offsetParent) return;

    // Redraw the layer pictures if something changed
    if (picturesStale) makeLayerPictures(p);

    // Glide the camera 15% of the way to its target each frame (a smooth ease)
    view.yaw   = p.lerp(view.yaw,   target.yaw,   0.15);
    view.pitch = p.lerp(view.pitch, target.pitch, 0.15);
    view.gap   = p.lerp(view.gap,   target.gap,   0.15);

    p.background(243);              // the light gray of the page panels (#f3f3f1)
    p.noStroke();

    // Where everything sits front to back (z). Bigger z = closer to you.
    // The layers are centered on z = 0, each one gap in front of the last.
    // The back board is one gap behind the back layer, and the frame front
    // one gap in front of the front layer.
    const count = project.layers.length;
    const layerZ = (i) => (i - (count - 1) / 2) * view.gap;
    const backZ  = layerZ(0) - view.gap;
    const frontZ = layerZ(count - 1) + view.gap;

    // Turn the whole box, then size it to fit the canvas.
    // (How wide it looks depends on the angle: turned, you also see its depth.)
    p.rotateX(view.pitch);
    p.rotateY(view.yaw);
    // (the layers + a wall on each side; exploded on the Make page, the walls
    // are pulled out 120 units more on each side, see drawBox)
    const pulled = previewShowsCuts && view.gap >= LAYER_GAP * 2 ? 120 * 2 : 0;
    const boxW  = frameW() + SHEET_THICK * 2 + pulled;
    const boxH  = frameH() + SHEET_THICK * 2 + pulled;
    const depth = frontZ - backZ;
    const seenW = boxW * Math.abs(Math.cos(view.yaw))   + depth * Math.abs(Math.sin(view.yaw));
    const seenH = boxH * Math.abs(Math.cos(view.pitch)) + depth * Math.abs(Math.sin(view.pitch));
    p.scale(Math.min(p.width / seenW, p.height / seenH) * 0.78);

    // 1. The background (back board), in its color (see backColor())
    p.push();
    p.translate(0, 0, backZ);
    p.fill(backColor());
    p.plane(frameW(), frameH());
    p.pop();

    //    ...and the sky shapes' outlines etched into it (the Background tab in
    //    02 Build), a darker "burned" version of its color, a hair in front of the board
    if (backPicture && project.background.shapes.length > 0) {
      p.push();
      p.translate(0, 0, backZ + 0.5);
      p.tint(p.lerpColor(p.color(backColor()), p.color(0), 0.45));
      p.texture(backPicture);
      p.plane(frameW(), frameH());
      p.pop();
      p.tint(255);
    }

    // 2. The frame (the box): its 4 walls and the front border, at their real
    //    size (see THE BOX in make.js). Lights make its sides a little
    //    different shades, so it looks solid.
    //    On 03 Fit it's black, like a painted frame (hidden when exploded).
    //    On the Make page it's every cut piece, in the board's color with
    //    dark edges (so the light pieces show against the light page), and
    //    only if the frame is included. Exploded, its pieces are pulled apart.
    const exploded = view.gap >= LAYER_GAP * 2;
    if (previewShowsCuts && includeFrame) drawBox(p, backZ, frontZ, backColor(), exploded, true);
    if (!previewShowsCuts && !exploded)   drawBox(p, backZ, frontZ, 40, false, false);

    // 3. The layers, back to front. Each one is its picture on a plane, stacked
    //    a few times with darker copies behind it, so it looks like it has thickness.
    //    tint(150) darkens a picture; tint(255) = normal.
    //    (NOT noTint(): in p5 1.9.4's 3D mode, noTint() breaks anything drawn
    //    with lights afterwards, like the frame on the next frame.)
    for (let i = 0; i < count; i++) {
      const picture = layerPictures[i];
      if (!picture) continue;
      for (let step = 3; step >= 0; step--) {
        p.push();
        p.translate(0, 0, layerZ(i) - step * (LAYER_THICK / 3));
        p.tint(step > 0 ? 150 : 255);                   // the copies behind = the darker edge
        p.texture(picture);
        p.plane(frameW(), frameH());
        p.pop();
      }
    }
  };
}

// The box around the layers (see THE BOX in make.js), at its real size:
// - the 4 walls, one sheet thick and as deep as the whole box
//   ((layers + 2) sheets: the back board, every layer and the front)
// - the frame front: a border with a window, one sheet thick. Its border is
//   one sheet (the wall) plus MAT_WIDTH, so it hides MAT_WIDTH of every layer.
// - outlined (the Make page): every edge gets a thin dark line, and the back
//   board is drawn as a piece too (one sheet thick)
// - exploded: each wall is pulled straight out from the box (PULL units),
//   so you can see every piece on its own
// Every part is a p.box(width, height, depth) placed by its middle.
// (The finger joints aren't drawn: from this far away they'd be too small to see.)
function drawBox(p, backZ, frontZ, color, exploded, outlined) {
  const T = SHEET_THICK, w = frameW(), h = frameH();    // (both in make.js / sketch.js)
  const outW = w + T * 2, outH = h + T * 2;             // the outside of the box
  const PULL = exploded ? 120 : 0;                      // how far the walls are pulled out
  const part = (x, y, z, bw, bh, bd) => {
    p.push();
    p.translate(x, y, z);
    p.box(bw, bh, bd);
    p.pop();
  };

  p.push();
  p.ambientLight(color === 40 ? 110 : 170);             // a dark frame needs less light to look dark
  p.directionalLight(255, 255, 255, 0.4, 0.5, -1);
  p.fill(color);
  if (outlined) { p.stroke(60); p.strokeWeight(1); }    // thin dark edges
  else p.noStroke();

  // The back board, as a piece: one sheet thick, just behind where the
  // background is drawn (backZ - T to backZ, a hair back so they don't flicker)
  if (outlined) part(0, 0, backZ - T / 2 - 0.5, w, h, T);

  // The walls: from the back of the back board to the front of the frame
  // front. Exploded, they keep their real depth and stay by the back board
  // (that's where they're glued on first), pulled out to the sides.
  const depth = exploded ? (project.layers.length + 2) * T : frontZ - (backZ - T);
  const middleZ = (backZ - T) + depth / 2;
  part(0, -(h + T) / 2 - PULL, middleZ, outW, T, depth); // top (full width: it covers the corners)
  part(0,  (h + T) / 2 + PULL, middleZ, outW, T, depth); // bottom
  part(-(w + T) / 2 - PULL, 0, middleZ, T, h, depth);    // left (between the top and bottom)
  part( (w + T) / 2 + PULL, 0, middleZ, T, h, depth);    // right

  // The frame front: 4 bars around the window, one sheet thick, just in
  // front of the front layer (frontZ - T to frontZ, a hair forward so it
  // doesn't flicker against the layer)
  const m = T + MAT_WIDTH;                              // how wide the border is
  const z = frontZ - T / 2 + 0.5;
  p.noStroke();                                         // (its edges are drawn below, as ONE piece)
  part(0, -(outH - m) / 2, z, outW, m, T);               // top
  part(0,  (outH - m) / 2, z, outW, m, T);               // bottom
  part(-(outW - m) / 2, 0, z, m, outH - m * 2, T);       // left
  part( (outW - m) / 2, 0, z, m, outH - m * 2, T);       // right

  // Its edges: the outside and the window, on its front and back faces, and
  // the short lines joining them at the corners. (Drawn as lines, because
  // the 4 bars' own edges would make it look like 4 pieces.)
  if (outlined) {
    p.stroke(60);
    p.strokeWeight(1);
    const zFront = z + T / 2 + 0.2, zBack = z - T / 2 - 0.2;
    for (const [rw, rh] of [[outW, outH], [outW - m * 2, outH - m * 2]]) {   // the outside, the window
      const corners = [[-rw / 2, -rh / 2], [rw / 2, -rh / 2], [rw / 2, rh / 2], [-rw / 2, rh / 2]];
      corners.forEach(([x1, y1], i) => {
        const [x2, y2] = corners[(i + 1) % 4];                               // the next corner
        p.line(x1, y1, zFront, x2, y2, zFront);
        p.line(x1, y1, zBack, x2, y2, zBack);
        p.line(x1, y1, zFront, x1, y1, zBack);
      });
    }
  }

  p.pop();
  p.noLights();                         // the layers stay their true colors
}

// (Re)draws every layer's picture. Makes new pictures only if the number
// of layers or the frame size changed; otherwise it reuses the old ones.
function makeLayerPictures(p) {
  const w = Math.round(frameW() * PICTURE_SCALE);
  const h = Math.round(frameH() * PICTURE_SCALE);

  const sameSize = layerPictures.length === project.layers.length &&
                   layerPictures.every(g => g.width === w && g.height === h);
  if (!sameSize) {
    for (const g of layerPictures) g.remove();          // free the old ones
    layerPictures = project.layers.map(() => {
      const g = p.createGraphics(w, h);
      g.pixelDensity(1);                                // 1 pixel per pixel, even on sharp screens
      return g;
    });
  }

  project.layers.forEach((layer, i) => drawLayerPicture(layerPictures[i], layer));

  // The background's sky shapes, as the laser etches them: just their
  // outlines (backgroundRings() in make.js merges each shape into one edge).
  // Drawn WHITE, so draw() can tint them to any color (a white picture
  // tinted brown shows brown). That way picking a new background color
  // doesn't need a redraw.
  if (!backPicture || backPicture.width !== w || backPicture.height !== h) {
    if (backPicture) backPicture.remove();
    backPicture = p.createGraphics(w, h);
    backPicture.pixelDensity(1);
  }
  backPicture.clear();
  backPicture.push();
  backPicture.scale(PICTURE_SCALE);
  backPicture.noFill();
  backPicture.stroke(255);
  backPicture.strokeWeight(ETCH_LINE);
  for (const ring of backgroundRings()) {
    backPicture.beginShape();
    for (const [x, y] of ring) backPicture.vertex(x, y);
    backPicture.endShape(backPicture.CLOSE);
  }
  backPicture.pop();
  picturesStale = false;
}
