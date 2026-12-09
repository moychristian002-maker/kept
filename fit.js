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
// - Colors: pick a palette (Grays, Sunset, Park greens, Wood / kraft). It
//   colors the layers from light at the back to dark at the front, the way
//   things far away look paler. Then you can give any layer, and the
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
// The palettes. "back" = the color of the board at the very back of the box.
// "colors" = 5 colors from the BACK layer (light) to the FRONT layer (dark).
// With fewer than 5 layers, layers get colors spread out across the 5.
const PALETTES = {
  grays:  { label: "Grays",       back: "#f4f4f2", colors: ["#d9d9d5", "#b3b3ae", "#8a8a85", "#555552", "#1e1e1e"] },
  sunset: { label: "Sunset",      back: "#fdeadb", colors: ["#f8c9a0", "#f1a07a", "#d86d6c", "#9c4669", "#4b2549"] },
  greens: { label: "Park greens", back: "#eef3e7", colors: ["#cfdcbf", "#a8c192", "#7ea06a", "#4f7548", "#25412b"] },
  wood:   { label: "Wood / kraft", back: "#f4eadb", colors: ["#e7d3b1", "#d4b58b", "#b58b5f", "#8a6241", "#5a3c27"] }
};
const PALETTE_ORDER = ["grays", "sunset", "greens", "wood"];   // the order of the buttons

// Sizes in the 3D preview, in units (100 units = 1 inch, same as everywhere)
const LAYER_GAP = 35;         // space between layers inside the box (0.35 in)
const EXPLODED_GAP = 230;     // space between layers in the Exploded view
const LAYER_THICK = 12;       // how thick each layer looks (about 1/8 in)
const FRAME_BORDER = 45;      // how wide the black frame is
const PICTURE_SCALE = 0.6;    // pixels per unit in each layer's picture (higher = sharper, slower)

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
  renderPalettes();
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
  if (!project.style) project.style = { bumpiness: 0.5, palette: "grays" };
  if (!PALETTES[project.style.palette]) project.style.palette = "grays";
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
// otherwise its palette color for its spot (back = light, front = dark).
function layerColor(layer) {
  if (layer.color) return layer.color;
  const colors = PALETTES[fitStyle().palette].colors;
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;
  const t = count > 1 ? index / (count - 1) : 1;      // 0 at the back, 1 at the front
  return colors[Math.round(t * (colors.length - 1))]; // the nearest of the 5 colors
}

// The color of the background (the board at the very back of the box):
// the color you picked for it, otherwise the palette's background color.
function backColor() {
  return fitStyle().backColor || PALETTES[fitStyle().palette].back;
}

// Picking a palette colors every layer AND the background with it, and clears
// colors you picked yourself (so the whole box matches again)
function choosePalette(name) {
  fitStyle().palette = name;
  delete fitStyle().backColor;
  for (const layer of project.layers) delete layer.color;
  renderPalettes();
  renderFitLayers();
  refreshPreview();
}

// The palette buttons: a strip of the 5 colors, and the name
function renderPalettes() {
  const list = document.getElementById("palette-list");
  list.innerHTML = "";

  for (const name of PALETTE_ORDER) {
    const palette = PALETTES[name];
    const btn = makeEl("button", "palette-btn");
    btn.type = "button";
    if (name === fitStyle().palette) btn.classList.add("active");

    const strip = makeEl("span", "palette-strip");
    for (const c of palette.colors) {
      const chip = makeEl("span");
      chip.style.background = c;
      strip.appendChild(chip);
    }
    btn.appendChild(strip);
    btn.appendChild(makeEl("span", "palette-name", palette.label));
    btn.addEventListener("click", () => choosePalette(name));
    list.appendChild(btn);
  }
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
  backInput.title = "Pick the background's color (choosing a palette again resets it)";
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
    colorInput.title = "Pick this layer's own color (choosing a palette again resets it)";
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

  // On the Make page: the engraving too, as a darker "burned" version of the
  // layer's color. engravePath() (make.js) gives the letters as an outline
  // (an opentype.js Path), which can draw itself onto a canvas.
  if (previewShowsCuts) {
    const path = engravePath(layer);
    if (path) {
      path.fill = lerpColor(color(layerColor(layer)), color(0), 0.45).toString("#rrggbb");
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
    // The layers are centered on z = 0; the back board is one gap behind the back layer.
    const count = project.layers.length;
    const layerZ = (i) => (i - (count - 1) / 2) * view.gap;
    const backZ  = layerZ(0) - view.gap;
    const frontZ = layerZ(count - 1) + view.gap * 0.7;

    // Turn the whole box, then size it to fit the canvas.
    // (How wide it looks depends on the angle: turned, you also see its depth.)
    p.rotateX(view.pitch);
    p.rotateY(view.yaw);
    const boxW  = frameW() + FRAME_BORDER * 2;
    const boxH  = frameH() + FRAME_BORDER * 2;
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

    // 2. The frame: 4 black bars around the layers. Lights make its sides
    //    a little different shades, so it looks solid. (Hidden when exploded.)
    //    On the Make page we show only the pieces you cut, so no black frame.
    if (view.gap < LAYER_GAP * 2 && !previewShowsCuts) drawFrame(p, backZ, frontZ);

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

    // 4. On the Make page: the frame front, on top of everything (if it's included)
    if (previewShowsCuts && includeFrameFront) drawFrameFront(p, frontZ);
  };
}

// The frame front piece (Make page): a flat border with a window, the same
// size as the layers. Drawn as 4 thin bars, in the background's color
// (it's usually cut from the same board as the background).
function drawFrameFront(p, z) {
  const w = frameW(), h = frameH(), m = MAT_WIDTH;     // MAT_WIDTH is in make.js
  p.push();
  p.ambientLight(170);
  p.directionalLight(255, 255, 255, 0.4, 0.5, -1);
  p.fill(backColor());
  // [x, y, width, height] of each bar, measured from the middle
  const bars = [
    [0, -(h - m) / 2, w, m],          // top
    [0,  (h - m) / 2, w, m],          // bottom
    [-(w - m) / 2, 0, m, h - m * 2],  // left
    [ (w - m) / 2, 0, m, h - m * 2]   // right
  ];
  for (const [x, y, bw, bh] of bars) {
    p.push();
    p.translate(x, y, z - LAYER_THICK / 2);
    p.box(bw, bh, LAYER_THICK);
    p.pop();
  }
  p.pop();
  p.noLights();
}

// The frame: top, bottom, left and right bars, from the back board to the front
function drawFrame(p, backZ, frontZ) {
  const w = frameW(), h = frameH(), b = FRAME_BORDER;
  const depth = frontZ - backZ;
  const middleZ = (backZ + frontZ) / 2;

  p.push();
  p.ambientLight(110);
  p.directionalLight(255, 255, 255, 0.4, 0.5, -1);
  p.fill(40);
  // [x, y, width, height] of each bar, measured from the middle of the frame
  const bars = [
    [0, -(h + b) / 2, w + b * 2, b],    // top
    [0,  (h + b) / 2, w + b * 2, b],    // bottom
    [-(w + b) / 2, 0, b, h],            // left
    [ (w + b) / 2, 0, b, h]             // right
  ];
  for (const [x, y, bw, bh] of bars) {
    p.push();
    p.translate(x, y, middleZ);
    p.box(bw, bh, depth);
    p.pop();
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
  picturesStale = false;
}
