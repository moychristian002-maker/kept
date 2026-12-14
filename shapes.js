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

// Part of an ellipse (an oval): center cx, cy, half-width rx, half-height ry,
// from one angle to another (in degrees: 0 = right, 90 = up, 180 = left).
// From 0 to 180 gives a dome (like an umbrella top); 0 to 360 a whole oval.
function arcPoly(cx, cy, rx, ry, from, to, steps = 24) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (from + (to - from) * i / steps) * Math.PI / 180;
    pts.push([cx + Math.cos(angle) * rx, cy - Math.sin(angle) * ry]);   // minus: y goes up
  }
  return pts;
}

// A pointed leaf (for palm fronds and flower leaves): starts at x, y and
// grows in a direction (degrees, 0 = right, 90 = up), widest in the middle.
function leafPoly(x, y, angle, length, width, steps = 12) {
  const a = angle * Math.PI / 180;
  const alongX = Math.cos(a), alongY = -Math.sin(a);   // along the leaf
  const acrossX = -alongY, acrossY = alongX;           // across the leaf
  const sideA = [], sideB = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const half = Math.sin(Math.PI * t) * width / 2;    // 0 at both tips, widest in the middle
    sideA.push([x + alongX * t * length + acrossX * half, y + alongY * t * length + acrossY * half]);
    sideB.push([x + alongX * t * length - acrossX * half, y + alongY * t * length - acrossY * half]);
  }
  return sideA.concat(sideB.reverse().slice(1, -1));   // up one side, back down the other
}

// A crescent moon: a circle with a same-size circle "bitten" out of its
// right side. Two arcs: around the outside, then back along the bite.
function crescentPoly(cx, cy, r) {
  const shift = r * 0.6;                               // how far right the bite is
  const meet = Math.atan2(Math.sqrt(r * r - shift * shift / 4), shift / 2) * 180 / Math.PI;
  return arcPoly(cx, cy, r, r, meet, 360 - meet).concat(arcPoly(cx + shift, cy, r, r, 180 + meet, 180 - meet));
}

// A star: points alternate between the outer and inner radius
function starPoly(cx, cy, outer, inner, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (90 + i * 180 / points) * Math.PI / 180;   // the first point straight up
    const r = i % 2 === 0 ? outer : inner;
    pts.push([cx + Math.cos(angle) * r, cy - Math.sin(angle) * r]);
  }
  return pts;
}

// A heart, from the classic heart curve. Its bottom tip sits at [0, 0].
function heartPoly(size, steps = 48) {
  const s = size / 34;                                 // the curve is about 34 tall
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([x * s, -(y + 17) * s]);                  // +17 puts the bottom tip at 0
  }
  return pts;
}

// A row of books standing on a shelf whose top is at shelfY.
// books = [[width, height], ...], placed left to right from x with small gaps.
// Each book reaches 2 units into the shelf, so it stays attached when cut.
function booksRow(shelfY, x, books) {
  const polys = [];
  for (const [w, h] of books) {
    polys.push(rectPoly(x, shelfY - h, w, h + 2));
    x += w + 4;
  }
  return polys;
}

// Circles in a ring (for flower petals)
function ringOfCircles(cx, cy, distance, r, count) {
  const polys = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    polys.push(circlePoly(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance, r, 20));
  }
  return polys;
}

// Rays around a sun: thin triangles that start just inside the circle
function sunRays(cx, cy, from, to, count) {
  const polys = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 360;
    const point = (deg, r) => [cx + Math.cos(deg * Math.PI / 180) * r, cy - Math.sin(deg * Math.PI / 180) * r];
    polys.push([point(a - 7, from), point(a, to), point(a + 7, from)]);
  }
  return polys;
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
  },

  // ----- NATURE -----
  pine: {
    label: "Pine",
    polys: [
      rectPoly(-9, -40, 18, 40),                       // trunk
      [[-60, -30], [0, -115], [60, -30]],              // three layers of branches,
      [[-50, -90], [0, -170], [50, -90]],              // each overlapping the one below
      [[-38, -145], [0, -220], [38, -145]]
    ]
  },

  palm: {
    label: "Palm tree",
    polys: [
      [[-10, 0], [10, 0], [24, -90], [22, -185], [10, -185], [12, -90]],   // curved trunk
      leafPoly(16, -188, 170, 95, 24),                 // fronds, all growing from the top
      leafPoly(16, -188, 130, 95, 24),
      leafPoly(16, -188, 85, 80, 22),
      leafPoly(16, -188, 45, 95, 24),
      leafPoly(16, -188, 8, 95, 24),
      leafPoly(16, -188, 205, 70, 20),
      leafPoly(16, -188, -25, 70, 20),
      circlePoly(10, -178, 9, 16),                     // coconuts
      circlePoly(24, -176, 9, 16)
    ]
  },

  flower: {
    label: "Flower",
    polys: [
      rectPoly(-3, -85, 6, 85),                        // stem
      leafPoly(0, -28, 35, 38, 14),                    // leaves
      leafPoly(0, -45, 145, 32, 12),
      ...ringOfCircles(0, -95, 16, 12, 6),             // six petals...
      circlePoly(0, -95, 11, 20)                       // ...around the middle
    ]
  },

  cactus: {
    label: "Cactus",
    polys: [
      rectPoly(-13, -150, 26, 150), circlePoly(0, -150, 13, 20),          // the main stem, rounded top
      rectPoly(-42, -80, 32, 14), rectPoly(-42, -118, 14, 52), circlePoly(-35, -118, 7, 16),   // left arm
      rectPoly(10, -102, 32, 14), rectPoly(28, -138, 14, 50), circlePoly(35, -138, 7, 16)      // right arm
    ]
  },

  rock: {
    label: "Rock",
    polys: [
      [[-60, 0], [-56, -22], [-36, -42], [-6, -50], [24, -44], [48, -26], [60, 0]]
    ]
  },

  // ----- SKY -----
  sun: {
    label: "Sun",
    polys: [
      circlePoly(0, -66, 38),
      ...sunRays(0, -66, 34, 62, 12)                   // 12 rays (they overlap the circle)
    ]
  },

  moon: {
    label: "Moon",
    polys: [crescentPoly(0, -50, 50)]
  },

  cloud: {
    label: "Cloud",
    polys: [
      circlePoly(-42, -30, 28), circlePoly(0, -48, 38), circlePoly(44, -32, 28),
      rectPoly(-55, -28, 110, 28)                      // flat bottom
    ]
  },

  bird: {
    label: "Bird",
    polys: [
      // a "V" of two wings, about 8 units thick
      [[-50, -12], [-25, -27], [0, -10], [25, -27], [50, -12], [25, -19], [0, 0], [-25, -19]]
    ]
  },

  airplane: {
    label: "Airplane",
    polys: [
      [[-90, -22], [70, -22], [94, -30], [70, -40], [-80, -40]],   // body, nose on the right
      [[-82, -38], [-62, -38], [-86, -70], [-98, -70]],            // tail fin
      [[-12, -28], [22, -28], [-12, 0], [-28, 0]]                  // wing
    ]
  },

  balloon: {
    label: "Balloon",
    polys: [
      arcPoly(0, -118, 28, 34, 0, 360),                // the balloon (an oval)
      [[-7, -78], [7, -78], [0, -90]],                 // knot
      rectPoly(-2.5, -80, 5, 80)                       // string
    ]
  },

  // ----- BUILDINGS -----
  house: {
    label: "House",
    polys: [
      rectPoly(-60, -82, 120, 82),                     // walls
      [[-76, -80], [0, -148], [76, -80]],              // roof
      rectPoly(30, -140, 16, 40)                       // chimney (goes into the roof)
    ]
  },

  skyline: {
    label: "Skyline",
    polys: [
      // towers of different heights, each overlapping the next
      rectPoly(-105, -150, 45, 150), rectPoly(-62, -225, 40, 225), rectPoly(-24, -130, 48, 130),
      rectPoly(22, -265, 36, 265), rectPoly(56, -175, 48, 175),
      rectPoly(37, -305, 6, 42)                        // a spire on the tallest one
    ]
  },

  tower: {
    label: "Tower",
    polys: [
      rectPoly(-30, -250, 60, 250),                    // the tower
      rectPoly(-36, -200, 72, 10),                     // a ledge
      rectPoly(-36, -262, 72, 14),                     // the top ledge
      [[-32, -260], [0, -325], [32, -260]]             // pointed roof
    ]
  },

  lighthouse: {
    label: "Lighthouse",
    polys: [
      [[-30, 0], [30, 0], [18, -200], [-18, -200]],    // the tower, narrower at the top
      rectPoly(-27, -212, 54, 14),                     // walkway
      rectPoly(-14, -245, 28, 36),                     // the light room
      [[-21, -243], [0, -268], [21, -243]]             // roof
    ]
  },

  // ----- STREET -----
  lamppost: {
    label: "Street lamp",
    polys: [
      rectPoly(-14, -18, 28, 18),                      // base
      rectPoly(-4, -205, 8, 190),                      // pole
      [[-16, -200], [16, -200], [11, -228], [-11, -228]],   // lantern
      [[-14, -226], [0, -242], [14, -226]]             // cap
    ]
  },

  sign: {
    label: "Sign",
    polys: [
      rectPoly(-4, -150, 8, 150),                      // pole
      circlePoly(0, -172, 28, 8)                       // an 8-sided sign (like a stop sign)
    ]
  },

  mailbox: {
    label: "Mailbox",
    polys: [
      rectPoly(-5, -72, 10, 72),                       // post
      rectPoly(-28, -102, 56, 32),                     // box...
      arcPoly(0, -100, 28, 16, 0, 180),                // ...with a round top
      rectPoly(22, -122, 6, 26), rectPoly(22, -122, 16, 10)   // little flag
    ]
  },

  flag: {
    label: "Flag",
    polys: [
      rectPoly(-3, -190, 6, 190),                      // pole
      rectPoly(2, -186, 64, 40),                       // flag
      circlePoly(0, -192, 6, 16)                       // ball on top
    ]
  },

  fence: {
    label: "Fence",
    polys: [
      // five pointed pickets...
      ...[-72, -40, -8, 24, 56].map(x => [[x, 0], [x + 16, 0], [x + 16, -60], [x + 8, -70], [x, -60]]),
      // ...held together by two rails
      rectPoly(-80, -50, 160, 8), rectPoly(-80, -22, 160, 8)
    ]
  },

  car: {
    label: "Car",
    polys: [
      [[-82, -16], [82, -16], [82, -44], [48, -50], [26, -78], [-36, -78], [-56, -50], [-82, -44]],   // body
      circlePoly(-48, -17, 17), circlePoly(48, -17, 17)   // wheels
    ]
  },

  bus: {
    label: "Bus",
    polys: [
      rectPoly(-110, -118, 220, 100),                  // body
      circlePoly(-68, -18, 18), circlePoly(68, -18, 18)   // wheels
    ]
  },

  boat: {
    label: "Sailboat",
    polys: [
      [[-75, -28], [75, -28], [52, 0], [-52, 0]],      // hull
      rectPoly(-3, -160, 6, 135),                      // mast
      [[3, -155], [3, -36], [62, -36]],                // big sail
      [[-3, -130], [-3, -36], [-50, -36]]              // small sail
    ]
  },

  // ----- OUTDOORS -----
  picnic: {
    label: "Picnic table",
    polys: [
      rectPoly(-72, -64, 144, 10),                     // table top
      rectPoly(-90, -34, 180, 8),                      // seats
      [[-52, 0], [-40, 0], [32, -58], [20, -58]],      // crossed legs (they hold up both)
      [[52, 0], [40, 0], [-32, -58], [-20, -58]]
    ]
  },

  tent: {
    label: "Tent",
    polys: [
      [[-72, 0], [0, -104], [72, 0], [16, 0], [0, -42], [-16, 0]],   // tent with a door
      rectPoly(-3, -118, 6, 18)                        // pole sticking out the top
    ]
  },

  campfire: {
    label: "Campfire",
    polys: [
      [[-48, -8], [42, -26], [46, -16], [-44, 0]],     // two crossed logs
      [[48, -8], [-42, -26], [-46, -16], [44, 0]],
      [[-24, -14], [24, -14], [30, -42], [14, -56], [16, -84], [2, -64], [-6, -100], [-16, -62], [-30, -44]]   // flames
    ]
  },

  umbrella: {
    label: "Umbrella",
    polys: [
      rectPoly(-3, -128, 6, 128),                      // pole
      arcPoly(0, -118, 72, 42, 0, 180)                 // canopy (half an oval)
    ]
  },

  swing: {
    label: "Swing set",
    polys: [
      rectPoly(-95, -165, 190, 10),                    // top bar
      [[-110, 0], [-98, 0], [-84, -162], [-94, -162]], // left legs (an upside-down V)
      [[-66, 0], [-78, 0], [-92, -162], [-82, -162]],
      [[110, 0], [98, 0], [84, -162], [94, -162]],     // right legs
      [[66, 0], [78, 0], [92, -162], [82, -162]],
      rectPoly(-40, -157, 5, 105), rectPoly(-5, -157, 5, 105), rectPoly(-46, -56, 52, 8),   // one swing...
      rectPoly(22, -157, 5, 90), rectPoly(57, -157, 5, 90), rectPoly(16, -71, 52, 8)       // ...and a higher one
    ]
  },

  snowman: {
    label: "Snowman",
    polys: [
      circlePoly(0, -36, 36), circlePoly(0, -96, 27), circlePoly(0, -140, 20),   // three snowballs
      rectPoly(-24, -162, 48, 8),                      // hat brim
      rectPoly(-16, -184, 32, 26),                     // hat
      [[-24, -100], [-62, -124], [-58, -130], [-22, -108]],   // stick arms
      [[24, -100], [62, -124], [58, -130], [22, -108]]
    ]
  },

  // ----- SPORTS -----
  goal: {
    label: "Goal",
    polys: [
      rectPoly(-105, -105, 10, 105), rectPoly(95, -105, 10, 105),   // posts
      rectPoly(-105, -105, 210, 10)                    // crossbar
    ]
  },

  // ----- INSIDE -----
  bookshelf: {
    label: "Bookshelf",
    polys: [
      rectPoly(-62, -190, 10, 190), rectPoly(52, -190, 10, 190),    // sides
      rectPoly(-62, -190, 124, 10),                    // top
      rectPoly(-62, -132, 124, 7), rectPoly(-62, -72, 124, 7),      // shelves
      rectPoly(-62, -12, 124, 12),                     // bottom
      ...booksRow(-132, -50, [[10, 40], [8, 44], [12, 34], [9, 42], [10, 38], [9, 44], [11, 36]]),
      ...booksRow(-72, -50, [[12, 44], [9, 48], [10, 40], [8, 46], [13, 38], [10, 48], [9, 42]]),
      ...booksRow(-12, -50, [[9, 46], [11, 40], [10, 48], [12, 36], [8, 44], [10, 46], [13, 40]])
    ]
  },

  books: {
    label: "Books",
    polys: [
      // a stack, each book a little off from the one below
      rectPoly(-52, -15, 104, 15), rectPoly(-44, -30, 92, 16),
      rectPoly(-50, -44, 96, 15), rectPoly(-38, -58, 78, 15)
    ]
  },

  table: {
    label: "Table",
    polys: [
      rectPoly(-72, -78, 144, 10),                     // top
      rectPoly(-64, -70, 9, 70), rectPoly(55, -70, 9, 70)   // legs
    ]
  },

  chair: {
    label: "Chair",
    polys: [
      rectPoly(-26, -52, 52, 8),                       // seat
      rectPoly(18, -118, 8, 118),                      // back leg + back, in one
      rectPoly(-26, -48, 8, 48)                        // front leg
    ]
  },

  couch: {
    label: "Couch",
    polys: [
      rectPoly(-84, -90, 168, 44),                     // back
      rectPoly(-84, -48, 168, 38),                     // seat
      rectPoly(-102, -68, 22, 58), rectPoly(80, -68, 22, 58),   // arms
      rectPoly(-96, -12, 8, 12), rectPoly(88, -12, 8, 12)       // legs
    ]
  },

  lamp: {
    label: "Lamp",
    polys: [
      [[-26, 0], [26, 0], [20, -9], [-20, -9]],        // base
      rectPoly(-3, -122, 6, 116),                      // pole
      [[-32, -116], [32, -116], [19, -164], [-19, -164]]   // shade
    ]
  },

  mug: {
    label: "Mug",
    polys: [
      [[-26, 0], [26, 0], [29, -64], [-29, -64]],      // cup
      [[27, -54], [46, -52], [50, -34], [42, -17], [24, -13], [24, -22], [36, -26], [39, -38], [28, -44]]   // handle
    ]
  },

  guitar: {
    label: "Guitar",
    polys: [
      circlePoly(0, -34, 34), circlePoly(0, -84, 25),  // body (big and small round parts)
      rectPoly(-5, -192, 10, 120),                     // neck
      rectPoly(-10, -214, 20, 26)                      // head
    ]
  },

  // ----- PEOPLE & PETS -----
  dog: {
    label: "Dog",
    polys: [
      rectPoly(-35, -55, 65, 28),                      // body
      rectPoly(-33, -30, 9, 30), rectPoly(-20, -30, 9, 30),   // legs
      rectPoly(10, -30, 9, 30), rectPoly(21, -30, 9, 30),
      [[16, -55], [32, -55], [46, -74], [30, -84]],    // neck
      circlePoly(40, -82, 14, 20),                     // head
      [[44, -90], [64, -82], [62, -72], [44, -72]],    // snout
      [[30, -90], [33, -106], [42, -93]],              // ear
      [[-34, -52], [-56, -78], [-50, -82], [-31, -60]] // tail
    ]
  },

  cat: {
    label: "Cat",
    polys: [
      [[-26, 0], [26, 0], [22, -40], [12, -60], [-12, -60], [-22, -40]],   // sitting body
      circlePoly(0, -74, 18, 20),                      // head
      [[-15, -80], [-15, -100], [-4, -90]],            // ears
      [[15, -80], [15, -100], [4, -90]],
      [[20, -2], [46, -6], [54, -26], [48, -30], [42, -14], [22, -10]]   // tail curling up
    ]
  },

  // ----- SYMBOLS -----
  heart: {
    label: "Heart",
    polys: [heartPoly(70)]
  },

  star: {
    label: "Star",
    polys: [starPoly(0, -39, 48, 20)]
  }
};

// The groups of shape buttons in the side panel, in order
const SHAPE_GROUPS = [
  { name: "Nature",        types: ["tree", "pine", "palm", "bush", "flower", "grass", "cactus", "rock", "mountain"] },
  { name: "Sky",           types: ["sun", "moon", "cloud", "bird", "airplane", "balloon"] },
  { name: "Buildings",     types: ["building", "house", "skyline", "tower", "lighthouse", "bridge"] },
  { name: "Street",        types: ["lamppost", "sign", "mailbox", "flag", "fence", "car", "bus", "boat"] },
  { name: "Outdoors",      types: ["bench", "picnic", "tent", "campfire", "umbrella", "swing", "snowman"] },
  { name: "Sports",        types: ["hoop", "ball", "goal"] },
  { name: "Inside",        types: ["bookshelf", "books", "table", "chair", "couch", "lamp", "mug", "guitar"] },
  { name: "People & pets", types: ["person", "dog", "cat"] },
  { name: "Symbols",       types: ["heart", "star"] }
];

// Every shape, in button order (all the groups one after another)
const SHAPE_ORDER = SHAPE_GROUPS.flatMap(group => group.types);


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


// ---------------------------------------------------------------------
// WHICH SHAPES GO WHERE
// ---------------------------------------------------------------------
// Sky things can ONLY go on the background (the board at the very back),
// where they're engraved. They're hidden from the place layers: on a layer
// they'd have nothing to stand on, so they'd fall out when it's cut.
const BACKGROUND_ONLY = ["sun", "moon", "cloud", "bird", "airplane", "balloon", "star"];

// The background takes the sky things, and the heart (which can go anywhere)
function allowedOn(layer, type) {
  if (isBackground(layer)) return BACKGROUND_ONLY.includes(type) || type === "heart";
  return !BACKGROUND_ONLY.includes(type);
}

// Every shape that can go on a place (all but the sky things), in button order
function placeShapes() {
  return SHAPE_ORDER.filter(type => !BACKGROUND_ONLY.includes(type));
}
