// =====================================================================
// KEPT — Landing page
// landing.js — the start page people see first (from the wireframes,
// without the sign-in: Kept has no server, so there are no accounts).
//
// WHAT'S ON IT: the name and what Kept does, a picture of a layered
// shadowbox, "Start a new gift" / "Open a saved gift", the 4 steps, an
// example to click through layer by layer, and the video of one being made.
//
// HOW IT SWITCHES: the landing page and the app (the top bar with the
// steps, and the steps themselves) are both in index.html. A class on the
// page's <body> decides which one shows:
//   <body class="landing-open">  = the landing page
//   <body>                       = the app
// Clicking "Kept" in the app's top bar comes back here.
//
// RELOADING: if you were in the app, reloading the page keeps you in the
// app (handy while working, or when Live Server reloads after a code
// change). The browser remembers this only for this tab (sessionStorage),
// so a new visit starts on the landing page. "Start over" also comes back
// here.
//
// SAVED GIFTS: the gift saves in this browser as you go (storage.js).
// If there's one saved, the second button says "Continue your gift".
// Otherwise it opens a backup file (.json), the same as "Open backup".
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const IN_APP_KEY = "kept-in-app";       // remembered in this tab: "1" = show the app, not the landing page

// "Watch one get made": the video, and the picture shown before it plays,
// e.g. "./media/kept-video.mp4" and "./media/kept-video-poster.jpg".
// Use an H.264 .mp4 so every browser can play it, and keep it well under
// 100 MB (GitHub won't take bigger files).
// While LANDING_VIDEO is "", the box says "Video coming soon".
const LANDING_VIDEO = "./media/kept-video.mp4";
const LANDING_POSTER = "./media/kept-video-poster.jpg";

// "See an example": the names shown while clicking through the layers
// (0 = all of them; then each layer, back to front, like 04 Make numbers them)
const EXAMPLE_STEPS = ["All 4 layers", "01 · Background (sun etched)", "02 · Mountains", "03 · The park", "04 · The court"];

// The picture's 3 layers, back to front: each one's ground line (an SVG
// path across the 800 x 1000 frame, closed along the bottom), its gray,
// and the starter shapes standing on it: [shape, x, ground y, size]
const LANDING_LAYERS = [
  { gray: "#d9d9d5", ground: "M0 470 L150 330 L260 430 L420 250 L560 420 L680 330 L800 420 L800 1000 L0 1000 Z", shapes: [] },
  { gray: "#8a8a85", ground: "M0 640 C150 610 300 600 420 615 C560 632 680 610 800 600 L800 1000 L0 1000 Z",
    shapes: [["tree", 220, 618, 1.25], ["bench", 450, 622, 0.95]] },
  { gray: "#1e1e1e", ground: "M0 790 C200 760 420 755 560 770 C680 782 740 775 800 768 L800 1000 L0 1000 Z",
    shapes: [["hoop", 640, 776, 1.25]] }
];


// ---------------------------------------------------------------------
// SETTING UP (called once, from setup() in sketch.js)
// ---------------------------------------------------------------------
function setupLanding() {
  document.getElementById("landing-art").innerHTML = landingArt();
  document.getElementById("example-art").innerHTML = landingArt();
  onClick("example-prev", () => showExampleStep(exampleStep - 1));
  onClick("example-next", () => showExampleStep(exampleStep + 1));
  renderVideo();
  onClick("landing-start", startNewGift);
  onClick("landing-open", openSavedGift);
  onClick("landing-backup", () => document.getElementById("open-backup").click());   // the file picker (storage.js)
  onClick("logo-home", showLanding);
  renderLanding();
}

// Is the landing page showing?
function landingIsOpen() {
  return document.body.classList.contains("landing-open");
}

// Back to the landing page (the "Kept" logo in the app's top bar)
function showLanding() {
  sessionStorage.removeItem(IN_APP_KEY);
  document.body.classList.add("landing-open");
  renderLanding();
  window.scrollTo(0, 0);
}

// Into the app, on a step (or the step that was open last)
function leaveLanding(step) {
  sessionStorage.setItem(IN_APP_KEY, "1");
  document.body.classList.remove("landing-open");
  // Open the step again now that it can be seen, so the canvases size
  // themselves to the screen (they couldn't while the app was hidden)
  showStep(step || openStepName());
}

// The step showing in the app: "collect", "build", "fit" or "make"
function openStepName() {
  const section = document.querySelector("section.step:not([hidden])");
  return section ? section.id.replace("step-", "") : "collect";
}


// ---------------------------------------------------------------------
// THE TWO BUTTONS
// ---------------------------------------------------------------------
// "Start a new gift". If a gift is saved in this browser, it would be
// replaced, so ask first. Then it's erased (storage.js) and the page
// reloads, straight into 01 Collect.
function startNewGift() {
  if (!giftIsSaved) { leaveLanding("collect"); return; }
  const whose = project.friend ? " (the gift for " + project.friend + ")" : "";
  const ok = confirm("Start a new gift? This replaces the gift saved in this browser" + whose +
                     ". To keep it, click Cancel, continue it, and use Download backup first.");
  if (!ok) return;
  sessionStorage.setItem(IN_APP_KEY, "1");             // after the reload: the app, on 01 Collect
  eraseGift();
}

// "Continue your gift" (one is saved here) or "Open a saved gift" (opens
// a backup file; once it's loaded, openBackupFile in storage.js comes into the app)
function openSavedGift() {
  if (giftIsSaved) leaveLanding();
  else document.getElementById("open-backup").click();
}

// The second button's words and the note under the buttons
function renderLanding() {
  const who = project.friend ? " for " + project.friend : "";
  document.getElementById("landing-open").textContent = giftIsSaved ? "Continue your gift" : "Open a saved gift";
  document.getElementById("landing-note-text").textContent = giftIsSaved
    ? "Your gift" + who + " is saved in this browser. Or "
    : "Your gift saves in this browser as you go. Have a backup file? ";
  document.getElementById("landing-backup").textContent = giftIsSaved ? "open a backup file" : "Open it";
}


// ---------------------------------------------------------------------
// "SEE AN EXAMPLE": the same shadowbox, one layer at a time
// ---------------------------------------------------------------------
let exampleStep = 0;                     // 0 = all layers, 1-4 = one layer (see EXAMPLE_STEPS)

// Shows one step: that layer stays dark, the others fade to a ghost.
// The steps go round: after the last one comes "all" again.
function showExampleStep(step) {
  exampleStep = (step + EXAMPLE_STEPS.length) % EXAMPLE_STEPS.length;
  for (const layer of document.querySelectorAll("#example-art .art-layer")) {
    const shown = exampleStep === 0 || Number(layer.dataset.i) === exampleStep - 1;
    layer.style.opacity = shown ? 1 : 0.12;
  }
  document.getElementById("example-name").textContent = EXAMPLE_STEPS[exampleStep];
}


// ---------------------------------------------------------------------
// "WATCH ONE GET MADE": the video (or a "coming soon" box)
// ---------------------------------------------------------------------
function renderVideo() {
  const box = document.getElementById("video-box");
  if (LANDING_VIDEO) {
    // preload="metadata": only the length loads until you press play (the video is 25 MB)
    const poster = LANDING_POSTER ? ' poster="' + LANDING_POSTER + '"' : "";
    box.innerHTML = '<video controls playsinline preload="metadata"' + poster + '>' +
                    '<source src="' + LANDING_VIDEO + '" type="video/mp4">Your browser can\'t play this video.</video>';
  } else {
    box.innerHTML = '<p class="mono"><span class="play-icon">▶</span> Video coming soon</p>';
  }
}


// ---------------------------------------------------------------------
// THE PICTURE: a framed shadowbox, drawn with Kept's own starter shapes
// ---------------------------------------------------------------------
// One starter shape as SVG polygons: its points are around its pivot (the
// middle of its bottom edge), so each point is scaled and moved to (x, y)
function landingShape(type, x, y, size) {
  return SHAPES[type].polys.map(poly =>
    '<polygon points="' + poly.map(([px, py]) => (x + px * size).toFixed(1) + "," + (y + py * size).toFixed(1)).join(" ") + '"/>'
  ).join("");
}

// Each piece is its own group (class "art-layer", data-i = 0 for the back
// board, then 1, 2, 3), so "See an example" can fade all but one
function landingArt() {
  const layers = LANDING_LAYERS.map((layer, i) =>
    '<g class="art-layer" data-i="' + (i + 1) + '" fill="' + layer.gray + '"><path d="' + layer.ground + '"/>' +
    layer.shapes.map(([type, x, y, size]) => landingShape(type, x, y, size)).join("") + "</g>"
  ).join("");
  return '<svg viewBox="-50 -50 900 1100" role="img" aria-label="A layered shadowbox: mountains, a park with a tree and a bench, and a basketball hoop">' +
    '<rect x="-50" y="-50" width="900" height="1100" fill="#111"/>' +          // the frame
    '<rect x="0" y="0" width="800" height="1000" fill="#fff"/>' +              // white under the layers, so a faded one looks pale (not dark)
    '<g class="art-layer" data-i="0">' +
      '<rect x="0" y="0" width="800" height="1000" fill="#f3f3f1"/>' +         // the back board
      '<circle cx="610" cy="200" r="80" fill="none" stroke="#8a8a85" stroke-width="5"/>' +   // the sun, etched
    "</g>" +
    layers +
    '<text x="34" y="960" class="landing-art-label">4 layers</text>' +
    "</svg>";
}


// ---------------------------------------------------------------------
// ON LOAD: back in the app if you were in it before reloading this tab.
// (Runs right away, before p5's setup, so the landing page doesn't flash.)
// ---------------------------------------------------------------------
if (sessionStorage.getItem(IN_APP_KEY)) document.body.classList.remove("landing-open");
