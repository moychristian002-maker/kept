// =====================================================================
// Kept · the GROUND of each layer
// =====================================================================
// Every layer has a ground line along the bottom of its scene. This file
// works out where that line is, and makes the "Ground" controls in the
// 02 Build side panel.
//
// Each layer picks:
// - a ground SHAPE: Flat, Hills (the old bumpy ground), Hill, Valley,
//   Slope, Steps, Mountains or Waves
// - Flip: mirrors the shape left to right (the slope goes up the other way...)
// - Size: how tall the shape is. This is the same "hills" value as the
//   layer's slider in 03 Fit, so changing one changes the other.
// - Height: how high the ground sits in the frame. "Auto" = set by the
//   layer's place in the box (back layers high, front layers low).
//
// Everything else (drawing the layer, shapes sitting on the ground, the 3D
// preview, the laser files) asks groundY() where the ground is, so a new
// ground shape shows up everywhere by itself.
//
// Saved on each layer (old saves don't have them, so they get the normal value):
//   layer.ground       = the shape's name, e.g. "slope". Missing = "hills"
//   layer.groundFlip   = true = mirrored left to right. Missing = false
//   layer.groundLevel  = 0 (top of the frame) to 1 (bottom). Missing = Auto
//   layer.hills        = the size, 0 (flat) to 2. Missing = 1


// The ground shapes, in the order of their buttons.
//   label = the button's name
//   size  = how tall the shape is, as a part of the frame's height
//           (0.10 = a tenth of the frame), before the Size sliders.
//           Hills has no size here: it gets taller toward the back (see groundY).
const GROUND_TYPES = {
  flat:      { label: "Flat",      size: 0 },      // a straight, level line (no size)
  hills:     { label: "Hills" },
  hill:      { label: "Hill",      size: 0.10 },
  valley:    { label: "Valley",    size: 0.10 },
  slope:     { label: "Slope",     size: 0.12 },
  steps:     { label: "Steps",     size: 0.10 },
  mountains: { label: "Mountains", size: 0.14 },
  waves:     { label: "Waves",     size: 0.04 }
};
const GROUND_ORDER = ["flat", "hills", "hill", "valley", "slope", "steps", "mountains", "waves"];

const STEP_COUNT = 3;         // Steps: how many flat levels
const STEP_RISE = 0.1;        // Steps: how much of each level the step up takes (0.1 = a tenth)
const PEAK_COUNT = 3;         // Mountains: how many peaks
const WAVE_COUNT = 3;         // Waves: how many waves across the frame

// The ground always stays inside the frame: never higher than 5% from the
// top, and never lower than 3% from the bottom (so the piece still has a
// strip of ground holding it together)
const GROUND_TOP = 0.05;
const GROUND_BOTTOM = 0.97;


// ---------------------------------------------------------------------
// WHERE THE GROUND IS
// ---------------------------------------------------------------------
// Gives the height of the ground (its y, in units) at position x on a layer.
// (Bigger y = lower in the frame, like everywhere in p5.)
function groundY(layer, x) {
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;

  // depth: 0 = the back layer (L1), 1 = the front layer (the last one)
  const depth = count > 1 ? index / (count - 1) : 1;

  // The size settings:
  // bold  = the "Minimal ↔ Bold" slider in 03 Fit, for the whole box: 0 = flat, 0.5 = normal, 1 = twice as tall
  // hills = this layer's own Size slider: 0 = flat, 1 = normal, 2 = twice as tall
  const bold  = project.style?.bumpiness ?? 0.5;
  const hills = layer.hills ?? 1;
  const type  = groundType(layer);

  // How far down the frame the ground sits: the Height slider, or Auto
  // (back layers sit higher, so each layer peeks out above the one in front)
  const baseY = frameH() * (layer.groundLevel ?? autoGroundLevel(layer));

  // How tall the shape is. Hills: taller toward the back, like before.
  // lerp(a, b, t) blends from a to b: t = 0 gives a, t = 1 gives b
  const typeSize = type === "hills" ? lerp(0.10, 0.03, depth) : GROUND_TYPES[type].size;
  const size = frameH() * typeSize * (bold * 2) * hills;

  // u = how far across the frame we are: 0 = left edge, 1 = right edge.
  // Flip reads the shape from the other side, which mirrors it.
  let u = x / frameW();
  if (layer.groundFlip) u = 1 - u;

  // groundProfile gives -1 (low) to 1 (high); "minus" because up = smaller y
  const y = baseY - size * groundProfile(type, u, layer, bold);
  return constrain(y, frameH() * GROUND_TOP, frameH() * GROUND_BOTTOM);
}

// Where a layer's ground sits on Auto: 0.55 of the way down for the back
// layer, to 0.85 for the front one
function autoGroundLevel(layer) {
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;
  const depth = count > 1 ? index / (count - 1) : 1;
  return lerp(0.55, 0.85, depth);
}

// A layer's ground shape (anything unknown counts as "hills")
function groundType(layer) {
  return GROUND_TYPES[layer.ground] ? layer.ground : "hills";
}

// The SHAPE of each kind of ground, without its size or height:
// at u (0 = left, 1 = right) it gives -1 (lowest) to 1 (highest).
//   layer = the layer, for the shapes that are a bit random (Hills,
//           Mountains). null = a fixed version, for the button pictures.
function groundProfile(type, u, layer, bold) {
  if (type === "hills") {
    if (!layer) return 0.6 * Math.sin(u * 9) + 0.3 * Math.sin(u * 23);   // (the button picture)
    // noise() is p5's Perlin noise: SMOOTH random, between 0 and 1. Numbers
    // next to each other are close together, so the ground rises and falls
    // gently. stretch = how close together the hills are (bolder = closer).
    // layer.id * 100 = each layer reads its own "row" of noise, so every
    // layer gets its own hills, and they don't change when it's renamed.
    const stretch = 0.004 * lerp(0.7, 1.3, bold);
    const n = noise(u * frameW() * stretch, layer.id * 100);
    return (0.5 - n) * 2;                     // 0..1 turned into 1..-1
  }

  if (type === "flat") {
    return 0;                                 // the same height all the way across
  }

  if (type === "hill") {
    // sin goes 0 → 1 → 0 across the frame; squared, it's a smooth mound.
    // (times 2 minus 1: the edges are low (-1), the middle is high (1))
    return Math.sin(PI * u) ** 2 * 2 - 1;
  }

  if (type === "valley") {
    return -(Math.sin(PI * u) ** 2 * 2 - 1);  // a hill, upside down
  }

  if (type === "slope") {
    return u * 2 - 1;                         // low on the left, high on the right
  }

  if (type === "steps") {
    // Split the frame into STEP_COUNT flat levels, low on the left.
    // Near the end of each level, the ground climbs smoothly to the next one.
    const t = u * STEP_COUNT;
    const level = Math.min(Math.floor(t), STEP_COUNT - 1);   // which level we're on: 0, 1, 2
    const along = t - level;                                 // how far along that level: 0..1
    let climb = 0;
    if (level < STEP_COUNT - 1 && along > 1 - STEP_RISE) {
      // smoothstep: 0 → 1, but easing in and out, so the step has round corners
      const s = (along - (1 - STEP_RISE)) / STEP_RISE;
      climb = s * s * (3 - 2 * s);
    }
    return (level + climb) / (STEP_COUNT - 1) * 2 - 1;      // 0..2 turned into -1..1
  }

  if (type === "mountains") {
    // PEAK_COUNT pointy peaks: in each part of the frame the ground goes
    // straight up to a point and straight down again (a "triangle").
    const t = u * PEAK_COUNT;
    const peak = Math.min(Math.floor(t), PEAK_COUNT - 1);    // which peak: 0, 1, 2
    const along = t - peak;                                  // 0..1 across this peak
    const triangle = 1 - Math.abs(along * 2 - 1);            // 0 → 1 (the point) → 0
    // Each peak gets its own height, so they don't look copy-pasted.
    // The button picture uses fixed heights instead.
    const tall = layer ? lerp(0.55, 1, noise(peak * 7.3, layer.id * 100 + 50))
                       : [0.75, 1, 0.6][peak % 3];
    return triangle * tall * 2 - 1;
  }

  if (type === "waves") {
    return Math.sin(TWO_PI * u * WAVE_COUNT);  // smooth, even waves
  }

  return 0;
}

// A small picture of a ground shape, for its button: the shape as a filled
// area, like a layer's ground. Drawn from groundProfile, so it always matches.
function groundIconSVG(type) {
  // Waves are much lower than the other shapes, so their picture is too
  // (drawn as tall, they'd look like spikes)
  const tall = type === "waves" ? 4 : 9;
  const points = [];
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    points.push((u * 40).toFixed(1) + " " + (20 - groundProfile(type, u, null, 0.5) * tall).toFixed(1));
  }
  return '<svg viewBox="0 0 40 34" width="40" height="34" fill="currentColor">' +
         '<path d="M0 34 L' + points.join(" L") + ' L40 34 Z"/></svg>';
}


// ---------------------------------------------------------------------
// THE "GROUND" CONTROLS (02 Build side panel)
// ---------------------------------------------------------------------
let groundSliding = false;    // is a Ground slider being dragged right now?
                              // (so Undo saves once per drag, not on every tiny move)

// Runs once, from setupBuilder(): makes the buttons and connects the controls
function setupGround() {
  // One button per ground shape, with its picture
  const grid = document.getElementById("ground-grid");
  for (const type of GROUND_ORDER) {
    const btn = makeEl("button", "shape-btn ground-btn");
    btn.type = "button";
    btn.dataset.ground = type;
    btn.innerHTML = groundIconSVG(type) + "<span>" + GROUND_TYPES[type].label + "</span>";
    btn.title = "Give this layer " + (type === "hills" ? "bumpy hills" :
                                      type === "flat"  ? "flat, level ground" :
                                      "a " + GROUND_TYPES[type].label.toLowerCase());
    btn.addEventListener("click", () => changeGround(layer => layer.ground = type));
    grid.appendChild(btn);
  }

  // Flip: mirror the ground left to right
  onClick("ground-flip", () => changeGround(layer => layer.groundFlip = !layer.groundFlip));

  // Size: 0..200 on the slider = 0..2 for layer.hills
  slideGround("ground-size", (layer, value) => layer.hills = value / 100);

  // Height: 5..97 on the slider = how far down the frame (5% to 97%)
  slideGround("ground-level", (layer, value) => layer.groundLevel = value / 100);

  // Auto: forget the Height, so it's set by the layer's place in the box again
  onClick("ground-auto", () => changeGround(layer => delete layer.groundLevel));
}

// Changes the open layer's ground (with Undo), then updates everything
function changeGround(change) {
  saveForUndo();
  change(getLayer(currentLayerId));
  groundChanged();
}

// Connects a Ground slider: "set" puts the slider's value on the layer
function slideGround(id, set) {
  const slider = document.getElementById(id);
  slider.addEventListener("input", () => {
    if (!groundSliding) { saveForUndo(); groundSliding = true; }   // one Undo step per drag
    set(getLayer(currentLayerId), Number(slider.value));
    groundChanged();
  });
  slider.addEventListener("change", () => groundSliding = false);  // let go of the slider
}

// After a ground change: the Build canvas redraws itself every frame, so
// just update the controls and tell the 3D preview to redraw its pictures
function groundChanged() {
  renderGroundPanel();
  refreshPreview();
}

// Shows the open layer's ground settings on the controls.
// Runs when a layer opens, and after every change.
function renderGroundPanel() {
  const layer = getLayer(currentLayerId);
  if (!layer || isBackground(layer)) return;          // (the background has no ground)
  const type = groundType(layer);

  // The chosen shape's button is dark
  for (const btn of document.querySelectorAll(".ground-btn")) {
    btn.classList.toggle("active", btn.dataset.ground === type);
  }
  document.getElementById("ground-flip").classList.toggle("active", !!layer.groundFlip);

  // The sliders show this layer's values (Height shows the Auto value if it's on Auto)
  const sizeSlider = document.getElementById("ground-size");
  sizeSlider.value = Math.round((layer.hills ?? 1) * 100);
  sizeSlider.disabled = type === "flat";      // flat ground has no size to change
  const auto = layer.groundLevel === undefined;
  document.getElementById("ground-level").value = Math.round((layer.groundLevel ?? autoGroundLevel(layer)) * 100);
  // The Auto button: grayed out while the height is already on Auto
  const autoBtn = document.getElementById("ground-auto");
  autoBtn.textContent = auto ? "Height: auto" : "Reset height to auto";
  autoBtn.disabled = auto;
}
