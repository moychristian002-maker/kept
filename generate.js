// =====================================================================
// KEPT — Scenes from photos
// generate.js — connects 01 Collect to 02 Build.
//
// The first time you open 02 Build, each place gets a first scene made
// for it from its photos, name and note (from 01 Collect). The result is
// a PLAN that uses only Kept's own tools:
//   - which starter shapes (tree, bench, hoop...) to place, as many copies
//     as it likes (like Duplicate), where, how big, which way they face
//     (Flip), how far they're turned, front-to-back order, and whether one
//     sits on top of another (books on a table)
//   - which ground shape (flat, hills, slope...), flipped or not, its size,
//     and its height (anywhere the Height slider goes, or Auto)
//   These are the same tools a person has in 02 Build.
// Kept then builds that scene, and it's a normal scene: you can move,
// resize, delete or add anything. "Regenerate" in the side panel makes a
// new one for the open layer (Ctrl+Z brings the old one back).
//
// Only places that were never made before AND are still empty get a scene
// automatically, so a scene you built yourself is never replaced.
//
// TWO WAYS TO MAKE THE PLAN:
//   - Normally (no key): a free image model runs in this browser and
//     spots which shapes are in the photos, and code rules lay them out.
//     That's all in photoscene.js.
//   - With a Claude API key (optional, "Use Claude" button): the photos
//     and words go to Claude, Anthropic's AI, which plans the whole scene.
//     That's the rest of this file.
//
// THE API KEY: Claude needs a key (from platform.claude.com). Kept has no
// server, so you paste your key into Kept, and it's saved ONLY in this
// browser (localStorage). It's never in the code, the project, or its
// backup files: the code is public on GitHub, and keys found there get
// stolen. There's an optional backup key, used if the first one runs out.
//
// The photos are made smaller (1024 px) before sending: big enough for
// Claude to see the place, small enough to be quick and cheap.
//
// Claude is reached with Anthropic's official JavaScript library (the
// "SDK"), loaded from a CDN the first time it's needed.
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const AI_MODEL = "claude-opus-5-5";                              // Claude Opus 5.5
const SDK_URL = "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.20.0/+esm";
const MAX_PHOTOS = 4;           // at most 4 photos per place go to Claude
const PHOTO_SIZE = 1024;        // photos are shrunk to at most 1024 px on their long side
const MAX_AI_SHAPES = 12;       // at most 12 shapes per scene
const KEY_STORE = "kept-claude-key";                // where the keys are saved in this browser
const BACKUP_KEY_STORE = "kept-claude-key-backup";
// (The highest and lowest the ground can sit, GROUND_TOP and GROUND_BOTTOM,
//  come from ground.js: the same range as the Height slider.)
const MAX_TURN = 180;           // a shape can be turned up to 180° either way (degrees)
const FRAME_SIDE = 0.08;        // keep shapes this far from the sides (the frame front hides the edge)

// What Claude is told, every time. (The place's own details are added per layer.)
const SCENE_SYSTEM = `You design one layer of a layered paper shadowbox: a handmade gift about a place two friends share. Each layer is one silhouette cut from paper or wood, standing in an 8 x 10 inch portrait frame, with other layers in front of and behind it.

You can ONLY build with the starter shapes and ground shapes you are given. Read the photos (and the giver's words) and choose and place a few shapes so the silhouette captures what makes this place recognizable: the things in it, their sizes, how they sit together, its kind of ground. Prefer a clear, simple composition over many shapes. It is fine to leave out what the shapes can't show.`;


// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
let sceneJobs = {};             // layer id -> "working", or { error: "what went wrong" }
let anthropicSDK = null;        // the Anthropic library, once loaded


// ---------------------------------------------------------------------
// SETTING UP (called once, from setupBuilder() in sketch.js)
// ---------------------------------------------------------------------
function setupGenerate() {
  onClick("ai-regenerate", regenerateScene);
  onClick("ai-key-btn", () => openKeyDialog(null));

  // The key window's buttons
  onClick("key-save", () => {
    saveClaudeKey(KEY_STORE, document.getElementById("key-main").value);
    saveClaudeKey(BACKUP_KEY_STORE, document.getElementById("key-backup").value);
    closeKeyDialog(true);
  });
  onClick("key-cancel", () => closeKeyDialog(false));
  onClick("key-remove", () => {
    localStorage.removeItem(KEY_STORE);
    localStorage.removeItem(BACKUP_KEY_STORE);
    document.getElementById("key-main").value = "";
    document.getElementById("key-backup").value = "";
    renderScenePanel();
  });
}

// The saved keys: the main one first, then the backup (only the ones that are set)
function claudeKeys() {
  return [localStorage.getItem(KEY_STORE), localStorage.getItem(BACKUP_KEY_STORE)].filter(Boolean);
}

// Saves a key (spaces trimmed), or forgets it if the box is empty
function saveClaudeKey(store, value) {
  value = value.trim();
  if (value) localStorage.setItem(store, value);
  else localStorage.removeItem(store);
}


// ---------------------------------------------------------------------
// THE KEY WINDOW
// ---------------------------------------------------------------------
let afterKey = null;            // what to do once a key is saved (or null)

function openKeyDialog(then) {
  afterKey = then;
  document.getElementById("key-main").value = localStorage.getItem(KEY_STORE) || "";
  document.getElementById("key-backup").value = localStorage.getItem(BACKUP_KEY_STORE) || "";
  document.getElementById("key-dialog").showModal();
}

// saved = true: Save was clicked. Then do what was waiting for a key.
function closeKeyDialog(saved) {
  document.getElementById("key-dialog").close();
  renderScenePanel();
  if (saved && afterKey && claudeKeys().length > 0) afterKey();
  afterKey = null;
}


// ---------------------------------------------------------------------
// WHEN TO MAKE SCENES
// ---------------------------------------------------------------------
// Runs every time 02 Build opens (from openBuilder() in sketch.js).
// Makes a scene for every place that never had one made AND is still empty.
function autoGenerateScenes() {
  const todo = project.layers.filter(l => !l.generated && l.shapes.length === 0 && !sceneJobs[l.id]);
  renderScenePanel();
  for (const layer of todo) makeScene(layer);       // all started at once (each one takes a little while)
}

// The "Regenerate this layer" button
function regenerateScene() {
  const layer = getLayer(currentLayerId);
  if (!layer || isBackground(layer) || sceneJobs[layer.id] === "working") return;
  const sure = layer.shapes.length === 0 ||
    confirm("Make a new scene for " + layer.name + " from its photos? It replaces this layer's shapes and ground. (Ctrl+Z brings them back.)");
  if (sure) makeScene(layer);
}


// ---------------------------------------------------------------------
// MAKING ONE SCENE
// ---------------------------------------------------------------------
async function makeScene(layer) {
  sceneJobs[layer.id] = "working";
  renderScenePanel();
  try {
    // With a Claude key: Claude plans it. Without: the free model in this
    // browser spots the shapes, and Kept's rules lay them out (photoscene.js).
    // Both give back the same kind of plan.
    const plan = claudeKeys().length > 0 ? await askClaudeForScene(layer) : await planSceneInBrowser(layer);
    if (!getLayer(layer.id)) return;                 // the place was deleted while waiting
    buildScene(layer, plan);
    delete sceneJobs[layer.id];
  } catch (err) {
    console.warn("Kept: couldn't make the scene for " + layer.name, err);
    sceneJobs[layer.id] = { error: friendlyError(err) };
  }
  renderScenePanel();
}

// Sends the place to Claude and gives back its plan (an object, see sceneSchema)
async function askClaudeForScene(layer) {
  // The message: the photos first, then the words
  const content = [];
  const photos = layer.photos.map(id => project.photos.find(p => p.id === id)).filter(Boolean).slice(0, MAX_PHOTOS);
  for (const photo of photos) {
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: await photoAsJPEG(photo) } });
  }
  content.push({ type: "text", text: scenePrompt(layer, photos.length) });

  const response = await callClaude({
    model: AI_MODEL,
    max_tokens: 16000,
    system: SCENE_SYSTEM,
    messages: [{ role: "user", content: content }],
    // Structured output: Claude's answer must be JSON in exactly this shape
    output_config: { effort: "medium", format: { type: "json_schema", schema: sceneSchema() } },
    // If Claude's safety checks decline, let the API try a fallback model
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default"
  });

  // Check WHY it stopped before reading the answer
  if (response.stop_reason === "refusal") throw new Error("Claude declined to make this scene.");
  if (response.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off.");
  const text = response.content.find(block => block.type === "text");
  if (!text) throw new Error("Claude sent back no scene.");
  return JSON.parse(text.text);
}

// Calls Claude with the main key. If that key can't be used (over its usage
// limit, rejected, out of credit, no permission, or too many requests),
// tries the backup key.
async function callClaude(request) {
  if (!anthropicSDK) anthropicSDK = (await import(SDK_URL)).default;   // load the library once
  const keys = claudeKeys();
  for (let i = 0; i < keys.length; i++) {
    // dangerouslyAllowBrowser: the library refuses to run in a browser
    // unless told to, because a key in a web page can be seen by its
    // visitors. Here the key is the user's OWN, typed in on their own computer.
    const client = new anthropicSDK({ apiKey: keys[i], dangerouslyAllowBrowser: true });
    try {
      return await client.beta.messages.create(request);
    } catch (err) {
      // 400 = a usage limit was reached (or a bad request: then the backup
      // key fails the same way, so trying it does no harm), 401 = key rejected,
      // 402 = out of credit, 403 = not allowed, 429 = too many requests
      const keyProblem = err instanceof anthropicSDK.APIError && [400, 401, 402, 403, 429].includes(err.status);
      if (keyProblem && i < keys.length - 1) continue;   // try the next key
      throw err;
    }
  }
}

// What went wrong, in words for the giver
function friendlyError(err) {
  if (anthropicSDK && err instanceof anthropicSDK.APIError) {
    if (err.status === 401) return "the API key was rejected. Check it with the key button.";
    if (err.status === 402) return "the API key is out of credit.";
    if (err.status === 403) return "this API key isn't allowed to do that.";
    if (err.status === 429) return "too many requests at once. Wait a minute and press Regenerate.";
    if (!err.status) return "couldn't reach Claude. Are you online?";
    // Anything else: the API's own explanation (err.error is the error it sent back)
    if (err.error?.error?.message) return err.error.error.message;
  }
  return err.message || "something went wrong.";
}


// ---------------------------------------------------------------------
// WHAT CLAUDE IS ASKED
// ---------------------------------------------------------------------
// The details of one place: its words, where its layer sits, and the tools
function scenePrompt(layer, photoCount) {
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;
  const auto = autoGroundLevel(layer);

  // Each starter shape, with how tall it is at its normal size
  // (only the shapes for places: sky things go on the background, see shapes.js)
  const shapeList = placeShapes().map(type => {
    const b = SHAPES[type].bounds;
    return "- " + type + " (" + SHAPES[type].label + "): " + ((b.maxY - b.minY) / UNITS_PER_INCH).toFixed(1) +
           " in tall, " + ((b.maxX - b.minX) / UNITS_PER_INCH).toFixed(1) + " in wide at normal size";
  }).join("\n");

  return [
    "THE PLACE: " + layer.name,
    layer.meaning ? 'WHAT IT MEANS TO THE GIVER: "' + layer.meaning + '"' : "WHAT IT MEANS TO THE GIVER: (not written)",
    photoCount > 0 ? "The " + photoCount + " photo(s) above show this place." : "There are no photos: work from the name and what it means.",
    "",
    "THIS LAYER: L" + (index + 1) + " of " + count + " (L1 is at the back of the box, L" + count + " at the front).",
    "Back layers sit higher in the frame and peek out above the layers in front; front layers sit low, and tall shapes there hide the layers behind them.",
    "",
    "STARTER SHAPES (a shape can be any size; each is a solid silhouette):",
    shapeList,
    "",
    "GROUND SHAPES: " + GROUND_ORDER.join(", ") + ". (flat = level; hills = gentle random bumps; hill = one mound in the middle; valley = a dip; slope = rising to the right; steps = 3 terraces rising to the right; mountains = 3 sharp peaks; waves = water-like waves.) flip mirrors it left to right.",
    "",
    "YOUR TOOLS (the same ones the giver has in the editor):",
    "- Add any starter shape, as many times as you like: the same shape can appear again (like Duplicate), e.g. a row of fences, a few trees, two people. Each copy has its own position, size, flip and turn.",
    "- Size: any size, from tiny to big. Keep sizes true to each other (a person is smaller than a tree).",
    "- Flip: mirror a shape so it faces the other way (two benches facing each other, a dog looking at a person).",
    "- Turn: tilt a shape (a leaning tree, a tipped-over bike). Most things stay upright.",
    "- Order: shapes later in the list are drawn in front of earlier ones.",
    "- Stack: set a shape on top of another one (books on a table, a cat on a couch, a lamp on a desk).",
    "- Ground: its kind, mirrored or not, how tall its bumps are, and how high it sits in the frame.",
    "",
    "HOW TO ANSWER:",
    "- ground.type, ground.flip: the kind of ground this place has, and whether it's mirrored.",
    "- ground.level: how far down the frame the ground line sits, " + GROUND_TOP + " = near the top, " + GROUND_BOTTOM + " = at the bottom. This layer's usual (Auto) height is " + auto.toFixed(2) + ": use exactly that unless the place calls for a higher or lower ground. A back layer's ground much lower than usual gets hidden by the layers in front; a front layer's ground much higher hides the layers behind.",
    "- ground.size: how tall the ground's bumps are, 0 = flat, 1 = normal, 2 = twice as tall.",
    "- shapes: 2 to " + MAX_AI_SHAPES + " shapes, listed back to front (later ones are drawn in front).",
    "  - x: the shape's middle, from 0 = left edge to 1 = right edge. Keep between " + FRAME_SIDE + " and " + (1 - FRAME_SIDE) + ".",
    "  - height: how tall it is, as a part of the frame's height (0.25 = a quarter of 10 in = 2.5 in).",
    "  - flip: true to face the other way.",
    "  - turn: degrees, 0 = upright, positive = clockwise, from -" + MAX_TURN + " to " + MAX_TURN + ". Usually 0.",
    "  - sits_on: -1 = it stands on the ground. Otherwise, the number (counting from 0) of another shape in this list that it sits on top of; give it an x within that shape's width.",
    "- Every shape stands on the ground or on another shape: this layer is cut out of one sheet, and anything floating in the air would fall out.",
    "- Leave much of the top of the frame open, so the layers behind still show.",
    "- summary: one short, warm sentence telling the giver what you made and why."
  ].join("\n");
}

// The shape Claude's answer must have (a "JSON schema"). The numbers can't
// have limits here (structured outputs don't support them), so the limits
// are in the prompt and checked again in buildScene().
function sceneSchema() {
  return {
    type: "object",
    properties: {
      summary: { type: "string" },
      ground: {
        type: "object",
        properties: {
          type:  { type: "string", enum: GROUND_ORDER },
          flip:  { type: "boolean" },
          level: { type: "number" },
          size:  { type: "number" }
        },
        required: ["type", "flip", "level", "size"],
        additionalProperties: false
      },
      shapes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type:    { type: "string", enum: placeShapes() },
            x:       { type: "number" },
            height:  { type: "number" },
            flip:    { type: "boolean" },
            turn:    { type: "number" },       // degrees
            sits_on: { type: "integer" }       // -1 = on the ground
          },
          required: ["type", "x", "height", "flip", "turn", "sits_on"],
          additionalProperties: false
        }
      }
    },
    required: ["summary", "ground", "shapes"],
    additionalProperties: false
  };
}


// ---------------------------------------------------------------------
// BUILDING THE SCENE FROM CLAUDE'S PLAN
// ---------------------------------------------------------------------
function buildScene(layer, plan) {
  saveForUndo();                                     // so Ctrl+Z brings the old scene back

  // The ground (every number kept inside its limits)
  const g = plan.ground;
  layer.ground = GROUND_TYPES[g.type] ? g.type : "hills";
  layer.groundFlip = !!g.flip;
  const auto = autoGroundLevel(layer);
  const level = constrain(Number(g.level) || auto, GROUND_TOP, GROUND_BOTTOM);   // anywhere the Height slider goes
  if (Math.abs(level - auto) < 0.02) delete layer.groundLevel;   // about the same: stay on Auto
  else layer.groundLevel = level;
  layer.hills = constrain(Number(g.size) || 0, 0, 2);

  // The shapes, as normal Kept shapes (the same as clicking a shape button)
  const made = [];                                   // made[i] = the shape made from plan.shapes[i]
  layer.shapes = plan.shapes
    .map((s, i) => ({ ...s, planIndex: i }))         // remember each one's place in the plan
    .filter(s => SHAPES[s.type] && allowedOn(layer, s.type))   // only shapes Kept has, and no sky shapes
    .slice(0, MAX_AI_SHAPES)
    .map(s => {
      const b = SHAPES[s.type].bounds;
      const normalHeight = b.maxY - b.minY;          // its height at scale 1, in units
      const x = constrain(Number(s.x) || 0.5, FRAME_SIDE, 1 - FRAME_SIDE) * frameW();
      const shape = {
        id: nextShapeId++,
        type: s.type,
        x: x,
        y: 0,
        // (the same smallest and biggest sizes as resizing by hand)
        scale: constrain((Number(s.height) || 0.2) * frameH() / normalHeight, MIN_SCALE, MAX_SCALE),
        // turn: the plan says degrees; Kept keeps radians (plans from the browser have no turn)
        angle: radians(constrain(Number(s.turn) || 0, -MAX_TURN, MAX_TURN)),
        flip: !!s.flip,
        // Always on the ground: a floating shape would fall out of the cut layer
        onGround: true
      };
      // y: on the ground (a stacked shape's height comes from what it sits on, below)
      shape.y = groundY(layer, x);
      made[s.planIndex] = shape;
      return shape;
    });

  // Stacked shapes: sits_on = the plan number of the shape it sits on (a mug
  // on a table); -1 or missing = on the ground. Both Claude's plans and the
  // browser's (photoscene.js) can have these.
  plan.shapes.forEach((s, i) => {
    const support = made[s.sits_on];
    if (!made[i] || !support || support === made[i]) return;
    if (support.sitsOn === made[i].id) return;       // two shapes sitting on each other: skip
    made[i].sitsOn = support.id;
  });

  layer.generated = true;                            // so it's never made again by itself
  layer.aiNote = plan.summary || "";

  // Update what shows it
  if (layer.id === currentLayerId) selectedIds = [];
  renderGroundPanel();
  updateBuilderButtons();
  refreshPreview();
}

// A photo as a smaller JPEG, written as base64 text (how the API takes images)
function photoAsJPEG(photo) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const shrink = Math.min(1, PHOTO_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * shrink);
      canvas.height = Math.round(img.naturalHeight * shrink);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      // toDataURL gives "data:image/jpeg;base64,AAAA..."; the API wants just the AAAA... part
      resolve(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
    };
    img.onerror = () => reject(new Error("couldn't read the photo " + photo.name));
    img.src = photo.url;
  });
}


// ---------------------------------------------------------------------
// THE "SCENE FROM PHOTOS" PANEL (02 Build side panel) and the cover over
// the canvas while a scene is being made
// ---------------------------------------------------------------------
function renderScenePanel() {
  const layer = getLayer(currentLayerId);
  if (!layer) return;
  // The background isn't a place: no scene from photos (its panel is hidden)
  if (isBackground(layer)) { document.getElementById("ai-cover").hidden = true; return; }
  const job = sceneJobs[layer.id];
  const working = job === "working";
  const photoCount = layer.photos.length;

  const usingClaude = claudeKeys().length > 0;
  const fromWhat = (photoCount ? photoCount + " photo" + (photoCount > 1 ? "s" : "") + " and " : "") + "the place's words";

  let status;
  if (working && modelProgress !== null) status = "Downloading the image model (first time only): " + modelProgress + "%";
  else if (working) status = (usingClaude ? "Claude is making" : "Making") + " this scene from " + fromWhat + "…";
  else if (job && job.error) status = "Couldn't make this scene: " + job.error;
  else if (layer.aiNote) status = layer.aiNote + " Change anything you like, or make a new one.";
  else status = "Make a scene for this place from its photos and words.";
  document.getElementById("ai-status").textContent = status;
  document.getElementById("ai-cover-text").textContent = working ? status : "";

  const regen = document.getElementById("ai-regenerate");
  regen.disabled = working;
  regen.textContent = layer.generated || layer.shapes.length ? "Regenerate this layer" : "Make this scene";

  // The cover over the canvas (so nobody edits a scene that's about to be replaced)
  document.getElementById("ai-cover").hidden = !working;

  // A small mark on the tabs of layers that are still being made
  // (each tab knows its layer's id: renderLayerTabs in sketch.js)
  for (const tab of document.querySelectorAll("#layer-tabs .tab")) {
    tab.classList.toggle("making", sceneJobs[Number(tab.dataset.layerId)] === "working");
  }
}
