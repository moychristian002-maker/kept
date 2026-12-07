// =====================================================================
// KEPT — Starter shapes library
// shapes.js — the simple shapes you can add to a scene (tree, bench...).
//
// This file is only DATA (what each shape looks like). The code that
// draws, moves and resizes shapes lives in sketch.js.
//
// HOW A SHAPE IS DESCRIBED
// - Every shape is a list of POLYGONS. A polygon is a list of corner
//   points [x, y]. (A tree = a trunk rectangle + 3 circles for leaves.)
// - Units: 100 units = 1 inch, the same units the SVG export will use
//   (piece 4). So a tree 195 units tall is 1.95 inches tall when cut.
// - The point [0, 0] is the BOTTOM-MIDDLE of the shape. That makes
//   "snap to ground" easy: put [0, 0] on the ground line.
// - y goes UP with negative numbers (screens count y downward), so a
//   point at y = -100 is 1 inch ABOVE the bottom of the shape.
// - Every part of a shape touches another part, so nothing falls out
//   when it's cut. (The leaves overlap the trunk, the bench back has posts...)
// =====================================================================


// ---------------------------------------------------------------------
// HELPERS to make polygons without typing every point by hand
// ---------------------------------------------------------------------

// A rectangle: left x, top y, width, height -> 4 corner points
function rectPoly(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

// A circle, made of many short straight sides (laser files use straight
// lines and curves; straight sides are simpler and look round enough).
// cx, cy = center, r = radius, steps = how many sides
function circlePoly(cx, cy, r, steps = 32) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return pts;
}

// The bridge's arch: a solid deck with a curved opening underneath.
function bridgePoly() {
  const pts = [[-150, 0], [-150, -90], [150, -90], [150, 0], [120, 0]];
  // The underside of the arch: half an ellipse from the right foot to the left foot
  for (let i = 1; i < 24; i++) {
    const t = (i / 24) * Math.PI;
    pts.push([Math.cos(t) * 120, -Math.sin(t) * 60]);
  }
  pts.push([-120, 0]);
  return pts;
}


// ---------------------------------------------------------------------
// THE SHAPES
// ---------------------------------------------------------------------
// Each entry: a label for its button, and its list of polygons.
const SHAPES = {
  tree: {
    label: "Tree",
    polys: [
      rectPoly(-8, -120, 16, 120),         // trunk
      circlePoly(0, -150, 45),             // top of the leaves
      circlePoly(-35, -115, 35),           // left leaves
      circlePoly(35, -115, 35)             // right leaves
    ]
  },

  bench: {
    label: "Bench",
    polys: [
      rectPoly(-60, -70, 120, 10),         // back rest
      rectPoly(-60, -45, 120, 10),         // seat
      rectPoly(-52, -70, 8, 70),           // left post (holds up back AND seat)
      rectPoly(44, -70, 8, 70)             // right post
    ]
  },

  hoop: {
    label: "Hoop",
    polys: [
      rectPoly(-6, -255, 12, 255),         // pole
      rectPoly(0, -254, 32, 8),            // arm from pole to backboard
      rectPoly(30, -285, 8, 65),           // backboard
      rectPoly(36, -234, 36, 6),           // rim (overlaps the backboard so it stays attached)
      [[42, -229], [70, -229], [63, -196], [49, -196]]   // net (hangs from the rim)
    ]
  },

  ball: {
    label: "Ball",
    polys: [
      circlePoly(0, -25, 25)
    ]
  },

  mountain: {
    label: "Mountain",
    polys: [
      [[-200, 0], [-70, -230], [-20, -175], [60, -300], [200, 0]]   // two peaks
    ]
  },

  building: {
    label: "Building",
    polys: [
      rectPoly(-50, -220, 100, 220),       // main block
      rectPoly(-30, -255, 40, 40)          // small block on the roof
    ]
  },

  bridge: {
    label: "Bridge",
    polys: [
      bridgePoly(),                        // deck + arch
      rectPoly(-150, -112, 8, 24),         // railing posts...
      rectPoly(-4, -112, 8, 24),
      rectPoly(142, -112, 8, 24),
      rectPoly(-150, -116, 300, 6)         // ...and the rail on top of them
    ]
  },

  person: {
    label: "Person",
    polys: [
      circlePoly(0, -162, 17),             // head (overlaps the body so it stays attached)
      [[-18, -148], [18, -148], [22, -78], [-22, -78]],   // body
      rectPoly(-30, -144, 13, 58),         // left arm (overlaps the body)
      rectPoly(17, -144, 13, 58),          // right arm
      rectPoly(-17, -82, 13, 82),          // left leg
      rectPoly(4, -82, 13, 82)             // right leg
    ]
  },

  bush: {
    label: "Bush",
    polys: [
      circlePoly(0, -38, 34),
      circlePoly(-32, -24, 24),
      circlePoly(32, -24, 24),
      rectPoly(-50, -24, 100, 24)          // flat bottom so it sits on the ground
    ]
  },

  grass: {
    label: "Grass",
    polys: [
      // a zig-zag of blades. The blades are wide at the bottom so they're
      // not too thin to cut.
      [[-45, 0], [-36, -34], [-26, 0], [-14, -52], [-2, 0], [10, -42], [20, 0], [32, -30], [45, 0]]
    ]
  }
};

// The order the shape buttons appear in the side panel
const SHAPE_ORDER = ["tree", "bench", "hoop", "ball", "mountain", "building", "bridge", "person", "bush", "grass"];


// ---------------------------------------------------------------------
// SIZE OF EACH SHAPE (its "bounding box")
// ---------------------------------------------------------------------
// Works out the smallest box that fits around all of a shape's points.
// sketch.js uses it to know where you clicked, where the resize handles
// go, and how wide the shape is when snapping it to the ground.
// We work it out once per shape and remember it.
for (const type in SHAPES) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const poly of SHAPES[type].polys) {
    for (const [x, y] of poly) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  SHAPES[type].bounds = { minX, maxX, minY, maxY };
}


// ---------------------------------------------------------------------
// SHAPE -> SVG (used for the little icons on the shape buttons)
// ---------------------------------------------------------------------
// Turns a shape's polygons into SVG text. "M" = move to the first point,
// "L" = line to the next point, "Z" = close the shape.
// Piece 4 (SVG export for the laser) will build its paths the same way.
function shapeIconSVG(type) {
  const s = SHAPES[type];
  const b = s.bounds;
  const pad = 10;
  const viewBox = (b.minX - pad) + " " + (b.minY - pad) + " " +
                  (b.maxX - b.minX + pad * 2) + " " + (b.maxY - b.minY + pad * 2);

  let paths = "";
  for (const poly of s.polys) {
    let d = "M" + poly.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join(" L") + " Z";
    paths += '<path d="' + d + '"/>';
  }
  return '<svg viewBox="' + viewBox + '" width="40" height="40" fill="currentColor">' + paths + "</svg>";
}
