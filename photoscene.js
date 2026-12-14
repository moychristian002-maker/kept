// =====================================================================
// KEPT — Scenes from photos, made IN THE BROWSER (no API key)
// photoscene.js — used by generate.js when no Claude key is saved.
//
// How it works, in two steps:
//
// 1. LOOK. A free, open-source image model called CLIP runs inside the
//    browser (with the Transformers.js library). CLIP can't draw, but it
//    can answer "which of these words fits this photo best?". So for each
//    photo Kept asks it two questions:
//      - which of Kept's starter shapes are in it (trees? a hoop? a bridge?)
//      - what kind of ground it has (a street? a beach? hills? mountains?)
//    The place's name and note are read too: if the giver wrote "court",
//    a hoop and a ball are added. A place with no photos uses only its words.
//
// 2. LAY OUT. Plain code rules (below) turn "a hoop, a ball, flat ground"
//    into a scene: big things at the back, sensible sizes, spread out
//    across the frame, the ball in the air next to the hoop, and so on.
//    If only one or two things were found, it adds things that usually go
//    with them (a bookshelf gets books and a lamp), so the scene isn't empty.
//    The result is the same kind of PLAN Claude sends back, so generate.js
//    builds it the same way, and it's fully editable.
//
// The model is downloaded the FIRST time only (about 150 MB), then the
// browser keeps it. Nothing leaves the computer: the photos never get
// uploaded anywhere.
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const CLIP_MODEL = "Xenova/clip-vit-base-patch32";    // the image model (CLIP)
const SHAPE_FOUND = 0.12;      // a shape counts as "in the photo" above this score (0-1)
const MAX_KINDS = 5;           // at most 5 different kinds of shapes per scene
const WORD_SCORE = 0.5;        // how strongly the giver's own words count

// What CLIP is asked about the THINGS in a photo. Each starter shape has a
// few ways of saying it; their scores are added up for that shape.
// (CLIP reads each as "This is a photo of ___".)
const SHAPE_PROMPTS = {
  // Nature
  tree:      ["trees", "a leafy tree"],
  pine:      ["pine trees", "a forest"],
  palm:      ["palm trees"],
  bush:      ["bushes", "a garden"],
  flower:    ["flowers"],
  grass:     ["a grassy field"],
  cactus:    ["a cactus", "a desert"],
  rock:      ["rocks and boulders"],
  mountain:  ["mountains in the distance"],
  // Sky (only for the Background layer, so they never go in a scene. CLIP
  // is still asked about them, so a sky photo's guesses land here instead
  // of on a random shape.)
  sun:       ["the sun", "a sunset"],
  moon:      ["the moon", "a night sky"],
  cloud:     ["clouds"],
  bird:      ["birds"],
  airplane:  ["an airplane", "an airport"],
  balloon:   ["balloons", "a birthday party"],
  // Buildings
  building:  ["buildings", "a city street"],
  house:     ["a house"],
  skyline:   ["a city skyline"],
  tower:     ["a tall tower", "a church"],
  lighthouse: ["a lighthouse"],
  bridge:    ["a bridge"],
  // Street
  lamppost:  ["a street lamp"],
  sign:      ["a street sign"],
  mailbox:   ["a mailbox"],
  flag:      ["a flag"],
  fence:     ["a fence"],
  car:       ["a car", "a road"],
  bus:       ["a bus"],
  boat:      ["a boat", "a harbor"],
  // Outdoors
  bench:     ["a park bench"],
  picnic:    ["a picnic table", "a picnic"],
  tent:      ["a tent", "a campsite"],
  campfire:  ["a campfire"],
  umbrella:  ["a beach umbrella"],
  swing:     ["a playground", "a swing set"],
  snowman:   ["a snowman", "snow"],
  // Sports
  hoop:      ["a basketball hoop", "a basketball court"],
  ball:      ["a ball"],
  goal:      ["a soccer goal", "a soccer field"],
  // Inside
  bookshelf: ["bookshelves", "a library"],
  books:     ["books"],
  table:     ["a table"],
  chair:     ["chairs"],
  couch:     ["a couch", "a living room"],
  lamp:      ["a lamp"],
  mug:       ["a cup of coffee", "a cafe"],
  guitar:    ["a guitar", "a concert"],
  // People & pets
  person:    ["people", "friends together"],
  dog:       ["a dog"],
  cat:       ["a cat"],
  // Symbols
  heart:     ["a heart"],
  star:      ["stars"]
};

// Things Kept has NO shape for. CLIP always has to pick SOMETHING, so on a
// photo of, say, the sea, it would spread its guesses over the shapes above
// and random ones would get through. With these to choose too, those
// guesses land here instead (and are ignored).
const NOTHING_PROMPTS = ["the sea", "sand", "an empty sky", "a wild animal", "food", "an empty room", "a sports stadium", "a screen"];

// What CLIP is asked about the GROUND in a photo, and which ground shape
// each answer means (see ground.js)
const GROUND_PROMPTS = {
  "a flat city street": "flat",
  "a sports court": "flat",
  "a sports field": "flat",
  "the inside of a room": "flat",
  "a beach by the water": "waves",
  "a lake or river": "waves",
  "a grassy park": "hills",
  "rolling hills": "hills",
  "a sandy desert": "hills",
  "snowy ground": "hills",
  "one big hill": "hill",
  "a valley": "valley",
  "a mountain range": "mountains",
  "a steep hillside": "slope",
  "stairs or terraces": "steps"
};

// Words the giver might write in a place's name or note, and what they add
const WORD_HINTS = [
  { words: ["court", "basketball", "hoop"],                   shapes: ["hoop", "ball"],           ground: "flat" },
  { words: ["park"],                                          shapes: ["tree", "bench", "bush"],  ground: "hills" },
  { words: ["playground", "swing"],                           shapes: ["swing", "tree"] },
  { words: ["beach", "ocean", "sea", "shore", "coast"],       shapes: ["umbrella"],               ground: "waves" },
  { words: ["lake", "pier", "harbor", "bay", "marina", "sail", "boat"], shapes: ["boat"],         ground: "waves" },
  { words: ["bridge", "river", "canal"],                      shapes: ["bridge"] },
  { words: ["mountain", "hike", "trail", "summit", "peak", "climb"], shapes: ["mountain", "pine"], ground: "mountains" },
  { words: ["city", "downtown", "skyline"],                   shapes: ["skyline", "building"],    ground: "flat" },
  { words: ["street", "road", "sidewalk"],                    shapes: ["lamppost", "car"],        ground: "flat" },
  { words: ["cafe", "coffee", "tea", "diner"],                shapes: ["mug", "table", "chair"],  ground: "flat" },
  { words: ["campus", "university", "college"],               shapes: ["building", "flag"],       ground: "flat" },
  { words: ["home", "house"],                                 shapes: ["house"] },
  { words: ["apartment", "dorm", "room", "bedroom"],          shapes: ["couch", "lamp"],          ground: "flat" },
  { words: ["library", "bookstore", "book", "reading"],       shapes: ["bookshelf", "books", "lamp"], ground: "flat" },
  { words: ["store", "shop", "restaurant", "building"],       shapes: ["building"],               ground: "flat" },
  { words: ["field", "lawn", "meadow", "farm"],               shapes: ["grass", "fence"] },
  { words: ["soccer"],                                        shapes: ["goal", "ball"],           ground: "flat" },
  { words: ["football", "baseball", "tennis"],                shapes: ["ball", "grass"],          ground: "flat" },
  { words: ["garden", "yard", "backyard", "flower"],          shapes: ["flower", "bush", "fence"] },
  { words: ["forest", "woods"],                               shapes: ["pine", "tree"],           ground: "hills" },
  { words: ["tree"],                                          shapes: ["tree"] },
  { words: ["camp", "camping", "campfire", "tent"],           shapes: ["tent", "campfire", "pine"], ground: "hills" },
  { words: ["bench"],                                         shapes: ["bench"] },
  { words: ["dog", "puppy"],                                  shapes: ["dog"] },
  { words: ["cat", "kitten"],                                 shapes: ["cat"] },
  { words: ["car", "drive", "roadtrip"],                      shapes: ["car"] },
  { words: ["bus"],                                           shapes: ["bus"] },
  { words: ["concert", "music", "guitar"],                    shapes: ["guitar"] },
  { words: ["snow", "winter", "ski"],                         shapes: ["snowman", "pine"],        ground: "hills" },
  { words: ["desert"],                                        shapes: ["cactus"],                 ground: "hills" },
  { words: ["picnic"],                                        shapes: ["picnic"] },
  { words: ["lighthouse"],                                    shapes: ["lighthouse"],             ground: "waves" },
  { words: ["church", "tower"],                               shapes: ["tower"] },
  { words: ["love"],                                          shapes: ["heart"] },
  { words: ["hill"],                                          shapes: [],                         ground: "hill" },
  { words: ["valley"],                                        shapes: [],                         ground: "valley" },
  { words: ["stairs", "steps"],                               shapes: [],                         ground: "steps" }
];

// How each shape is laid out:
//   height = how tall, as a part of the frame's height (0.3 = 3 of the 10 in)
//   count  = how many of it to place
//   depth  = back-to-front order (lower = further back, drawn first)
// (No sky shapes here: the sun, clouds, birds... only go on the Background
// layer, which the giver decorates themselves.)
const SHAPE_LOOK = {
  // Big things at the back
  mountain:   { height: 0.34, count: 1, depth: 0 },
  skyline:    { height: 0.40, count: 1, depth: 1 },
  tower:      { height: 0.42, count: 1, depth: 2 },
  lighthouse: { height: 0.38, count: 1, depth: 2 },
  building:   { height: 0.36, count: 1, depth: 3 },
  house:      { height: 0.20, count: 1, depth: 4 },
  bridge:     { height: 0.15, count: 1, depth: 5 },
  // Tall things
  tree:       { height: 0.28, count: 2, depth: 6 },
  pine:       { height: 0.30, count: 3, depth: 6 },
  palm:       { height: 0.32, count: 2, depth: 6 },
  cactus:     { height: 0.20, count: 2, depth: 7 },
  hoop:       { height: 0.30, count: 1, depth: 8 },
  goal:       { height: 0.12, count: 1, depth: 8 },
  swing:      { height: 0.18, count: 1, depth: 8 },
  bookshelf:  { height: 0.26, count: 1, depth: 8 },
  lamppost:   { height: 0.22, count: 1, depth: 9 },
  sign:       { height: 0.15, count: 1, depth: 9 },
  flag:       { height: 0.25, count: 1, depth: 9 },
  umbrella:   { height: 0.17, count: 1, depth: 9 },
  tent:       { height: 0.12, count: 1, depth: 9 },
  boat:       { height: 0.18, count: 1, depth: 9 },
  // Middle
  bus:        { height: 0.13, count: 1, depth: 10 },
  car:        { height: 0.08, count: 1, depth: 10 },
  couch:      { height: 0.10, count: 1, depth: 10 },
  fence:      { height: 0.07, count: 1, depth: 11 },
  bush:       { height: 0.08, count: 2, depth: 11 },
  picnic:     { height: 0.07, count: 1, depth: 12 },
  bench:      { height: 0.07, count: 1, depth: 12 },
  table:      { height: 0.09, count: 1, depth: 12 },
  lamp:       { height: 0.17, count: 1, depth: 12 },
  chair:      { height: 0.10, count: 1, depth: 13 },
  snowman:    { height: 0.15, count: 1, depth: 13 },
  mailbox:    { height: 0.10, count: 1, depth: 13 },
  guitar:     { height: 0.14, count: 1, depth: 13 },
  // Front
  person:     { height: 0.15, count: 2, depth: 14 },   // two people: the two friends
  dog:        { height: 0.07, count: 1, depth: 15 },
  cat:        { height: 0.06, count: 1, depth: 15 },
  campfire:   { height: 0.07, count: 1, depth: 15 },
  rock:       { height: 0.05, count: 2, depth: 15 },
  flower:     { height: 0.06, count: 3, depth: 16 },
  heart:      { height: 0.07, count: 1, depth: 16 },
  grass:      { height: 0.05, count: 3, depth: 16 },
  books:      { height: 0.05, count: 1, depth: 17 },
  mug:        { height: 0.05, count: 1, depth: 17 },
  ball:       { height: 0.04, count: 1, depth: 18 }
};

// What usually goes WITH each shape. When a photo shows only one or two
// things (a library photo: just bookshelves), Kept adds some of these so
// the scene isn't empty, until there are MIN_KINDS kinds.
const MIN_KINDS = 3;
const GOES_WITH = {
  tree: ["bench", "bush"],         pine: ["tent", "rock"],          palm: ["umbrella", "person"],
  bush: ["flower", "fence"],       flower: ["bush", "fence"],       grass: ["flower", "fence"],
  cactus: ["rock", "mountain"],    rock: ["grass", "pine"],         mountain: ["pine", "rock"],
  building: ["lamppost", "tree"],  house: ["tree", "fence"],        skyline: ["lamppost", "car"],
  tower: ["building", "tree"],     lighthouse: ["boat", "rock"],    bridge: ["boat", "tree"],
  lamppost: ["bench", "building"], sign: ["car", "lamppost"],       mailbox: ["house", "fence"],
  flag: ["building", "tree"],      fence: ["house", "tree"],        car: ["lamppost", "building"],
  bus: ["sign", "building"],       boat: ["lighthouse", "person"],           bench: ["tree", "lamppost"],
  picnic: ["tree", "person"],      tent: ["campfire", "pine"],      campfire: ["tent", "pine"],
  umbrella: ["person", "picnic"],     swing: ["tree", "person"],       snowman: ["pine", "person"],
  hoop: ["ball", "person"],        ball: ["person", "grass"],       goal: ["ball", "person"],
  bookshelf: ["books", "lamp"],    books: ["bookshelf", "lamp"],    table: ["chair", "mug"],
  chair: ["table", "lamp"],        couch: ["lamp", "cat"],          lamp: ["couch", "books"],
  mug: ["table", "chair"],         guitar: ["person", "lamp"],      person: ["tree", "bench"],
  dog: ["person", "tree"],         cat: ["couch", "lamp"],          heart: ["person", "tree"]
};

// Other words people use for a shape. (Each shape's own name and label,
// like "lamppost" and "Street lamp", count without being listed here.)
const SHAPE_WORDS = {
  tree:      ["oak", "maple"],
  pine:      ["evergreen"],
  palm:      ["palm"],
  bush:      ["shrub", "hedge"],
  flower:    ["rose", "tulip", "daisy", "daisies"],
  cactus:    ["cacti"],
  rock:      ["boulder", "stone"],
  tower:     ["steeple", "clock tower"],
  lamppost:  ["streetlight", "street light", "lamp post"],
  sign:      ["stop sign"],
  boat:      ["sailboat", "canoe", "kayak"],
  picnic:    ["picnic table"],
  campfire:  ["bonfire", "fire pit", "fire"],
  swing:     ["swing"],
  hoop:      ["basket"],
  ball:      ["basketball", "soccer ball"],
  goal:      ["net"],
  bookshelf: ["shelf", "shelves", "bookcase"],
  books:     ["book"],
  table:     ["desk"],
  chair:     ["seat"],
  couch:     ["sofa"],
  mug:       ["cup", "coffee", "latte"],
  person:    ["people", "friend"],
  dog:       ["puppy", "puppies"],
  cat:       ["kitten"],
  heart:     ["love"]
};

// Shapes whose name needs different words in a sentence ("some grass", not "a grass")
const SENTENCE_NAMES = { books: "a stack of books", grass: "some grass" };

// Shapes that sit on top of another shape when both are in a scene, and on
// what (the first one found counts): a mug on the table, books on the table
// or the bookshelf, a cat on the couch.
const SITS_ON = { mug: ["table"], books: ["table", "bookshelf"], cat: ["couch"] };


// ---------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------
let clipModel = null;          // the loaded model (a Transformers.js "pipeline"), once ready
let clipLoading = null;        // the download in progress, so it only happens once
let modelProgress = null;      // download progress 0-100 while downloading, else null
let browserQueue = Promise.resolve();   // scenes are made one at a time (one model, one computer)


// ---------------------------------------------------------------------
// MAKING ONE PLAN (called by makeScene in generate.js)
// ---------------------------------------------------------------------
// Waits its turn, then looks at the place and lays out a plan.
function planSceneInBrowser(layer) {
  const turn = browserQueue.then(() => lookAndLayOut(layer));
  browserQueue = turn.catch(() => {});    // one failed scene doesn't stop the next
  return turn;
}

async function lookAndLayOut(layer) {
  const found = {};             // shape type -> how sure (adds up the photos and the words)
  const groundVotes = {};       // ground type -> votes

  // 1a. The photos
  const photos = layer.photos.map(id => project.photos.find(p => p.id === id)).filter(Boolean).slice(0, MAX_PHOTOS);
  if (photos.length > 0) {
    const model = await loadClipModel();
    for (const photo of photos) {
      const image = await (await fetch(photo.url)).blob();   // the photo's file, from its link
      // Things in it
      const things = await model(image, Object.values(SHAPE_PROMPTS).flat().concat(NOTHING_PROMPTS));
      for (const type in SHAPE_PROMPTS) {
        // this shape's score = its prompts' scores added up
        const score = things.filter(t => SHAPE_PROMPTS[type].includes(t.label)).reduce((sum, t) => sum + t.score, 0);
        found[type] = Math.max(found[type] || 0, score);    // the photo that shows it best counts
      }
      // Its ground
      const grounds = await model(image, Object.keys(GROUND_PROMPTS));
      for (const g of grounds) {
        const type = GROUND_PROMPTS[g.label];
        groundVotes[type] = (groundVotes[type] || 0) + g.score / photos.length;
      }
    }
  }

  // 1b. The giver's words
  const words = wordHints(layer.name + " " + (layer.meaning || ""));
  for (const type of words.shapes) found[type] = (found[type] || 0) + WORD_SCORE;
  for (const type of words.grounds) groundVotes[type] = (groundVotes[type] || 0) + WORD_SCORE;

  // Sky shapes are out: they only go on the Background layer (allowedOn, in shapes.js)
  for (const type in found) if (!allowedOn(layer, type)) delete found[type];

  // Which shapes made it: the surest ones, at most MAX_KINDS kinds
  let kinds = Object.keys(found).filter(t => found[t] >= SHAPE_FOUND).sort((a, b) => found[b] - found[a]).slice(0, MAX_KINDS);
  const guessed = kinds.length === 0;              // nothing was sure enough
  if (guessed) {
    const best = Object.keys(found).sort((a, b) => found[b] - found[a])[0];
    kinds = [best || "tree"];                     // nothing sure: the best guess (or a tree)
  }

  // Too few to make a scene: add things that usually go with what was found
  // (a bookshelf gets books and a lamp). They're listed apart, so the
  // summary can say which were found and which were added.
  const added = [];
  for (const type of kinds.slice()) {
    for (const friend of GOES_WITH[type] || []) {
      if (kinds.length + added.length >= MIN_KINDS) break;
      if (!kinds.includes(friend) && !added.includes(friend)) added.push(friend);
    }
  }

  // Which ground won (hills if nobody voted)
  const ground = Object.keys(groundVotes).sort((a, b) => groundVotes[b] - groundVotes[a])[0] || "hills";

  // (where the shapes came from, for the summary: the photos, the words, or both)
  const from = photos.length > 0 && words.shapes.length > 0 ? "in the photos and words" :
               photos.length > 0 ? "in the photos" : "in the place's words";
  return layOutScene(layer, kinds, added, ground, from, guessed);
}

// The model, downloaded the first time it's needed (later: from the browser's cache)
function loadClipModel() {
  if (clipModel) return Promise.resolve(clipModel);
  if (!clipLoading) {
    clipLoading = (async () => {
      const { pipeline } = await import(TRANSFORMERS_URL);
      clipModel = await pipeline("zero-shot-image-classification", CLIP_MODEL, {
        // Called again and again while the files download
        progress_callback: info => {
          if (info.status === "progress_total") { modelProgress = Math.round(info.progress); renderScenePanel(); }
        }
      });
      modelProgress = null;
      return clipModel;
    })();
    clipLoading.catch(() => { clipLoading = null; modelProgress = null; });   // failed: try again next time
  }
  return clipLoading;
}

// The shapes and grounds a piece of writing mentions
function wordHints(text) {
  const result = { shapes: [], grounds: [] };

  // 1. Place words ("park", "library"...): what each one adds
  for (const hint of WORD_HINTS) {
    if (!hint.words.some(word => saysWord(text, word))) continue;
    for (const type of hint.shapes) if (!result.shapes.includes(type)) result.shapes.push(type);
    if (hint.ground) result.grounds.push(hint.ground);
  }

  // 2. Shape names: any shape named in the text ("a bench", "the swings",
  //    "a sofa") goes in. Each shape's own name and label count, plus the
  //    other words for it in SHAPE_WORDS.
  for (const type of placeShapes()) {
    const words = [type, SHAPES[type].label].concat(SHAPE_WORDS[type] || []);
    if (words.some(word => saysWord(text, word)) && !result.shapes.includes(type)) result.shapes.push(type);
  }
  return result;
}

// Does the text say this word? Whole words only, also with "s" or "es" on
// the end: "bench" finds "bench" and "benches", but "tree" doesn't find "street".
// ("i" = upper or lower case both count)
function saysWord(text, word) {
  return new RegExp("\\b" + word + "(s|es)?\\b", "i").test(text);
}


// ---------------------------------------------------------------------
// LAYING OUT THE SCENE (the rules)
// ---------------------------------------------------------------------
// Turns "these kinds of shapes (found + added), this ground" into a plan for buildScene()
function layOutScene(layer, kinds, added, ground, from, guessed) {
  // Every shape to place: each kind as many times as its count, back to front.
  // With 4 or more kinds, at most 2 of each, so the scene isn't too crowded
  // (and stays under the 12-shape limit in generate.js).
  const all = kinds.concat(added);
  const items = [];
  for (const type of all.sort((a, b) => SHAPE_LOOK[a].depth - SHAPE_LOOK[b].depth)) {
    const count = all.length >= 4 ? Math.min(SHAPE_LOOK[type].count, 2) : SHAPE_LOOK[type].count;
    for (let i = 0; i < count; i++) items.push(type);
  }

  // Spread them across the frame: each one gets a slot (a spot from left to right)
  const slots = spreadAcross(items.length);

  let hoopX = null;                                 // where the hoop went (if there is one)
  const shapes = items.map(type => {
    const look = SHAPE_LOOK[type];
    const slot = slots.shift();                     // the next free slot
    const shape = {
      type: type,
      x: slot + random(-0.03, 0.03),                // a little wobble, so it looks less like a grid
      height: look.height * random(0.85, 1.15),     // a little size variety
      on_ground: true,                              // always: nothing floats (it would fall out when cut)
      bottom_y: 0,
      flip: random() < 0.5
    };
    // A hoop faces the middle of the frame
    if (type === "hoop") { shape.flip = shape.x > 0.5; hoopX = shape.x; }
    // A ball next to a hoop sits on the ground just in front of it
    // (the hoop comes first: it's further back)
    if (type === "ball" && hoopX !== null) shape.x = hoopX + random([-0.08, 0.08]);
    return shape;
  });

  // Some things sit ON other things when both are in the scene (SITS_ON):
  // a mug goes on the table, a cat on the couch. sits_on = the plan number
  // of the shape it sits on (generate.js stacks it there).
  shapes.forEach(shape => {
    for (const supportType of SITS_ON[shape.type] || []) {
      const j = shapes.findIndex(o => o.type === supportType);
      if (j < 0) continue;                         // that support isn't in this scene
      shape.sits_on = j;
      shape.x = shapes[j].x + random(-0.04, 0.04); // on top of it, a little off-center
      shape.on_ground = true;
      break;
    }
  });

  return {
    summary: sceneSummary(kinds, added, ground, from, guessed),
    ground: { type: ground, flip: random() < 0.5, level: autoGroundLevel(layer), size: ground === "flat" ? 0 : 1 },
    shapes: shapes
  };
}

// Spots for this many shapes, evenly from left to right, in a shuffled
// order (so the same kinds don't all bunch up on one side).
// shuffle() is p5's: it gives back a mixed-up copy of the list.
function spreadAcross(count) {
  const left = FRAME_SIDE + 0.06, right = 1 - FRAME_SIDE - 0.06;
  const slots = [];
  for (let i = 0; i < count; i++) slots.push(left + (right - left) * (i + 0.5) / count);
  return shuffle(slots);
}

// One sentence for the giver: what Kept saw and made
// e.g. "Kept found a bookshelf in the photos, on flat ground, and added books and a lamp to go with it."
const GROUND_WORDS = {
  flat: "on flat ground", hills: "on rolling hills", hill: "on a hill", valley: "in a valley",
  slope: "on a slope", steps: "on steps", mountains: "in the mountains", waves: "by the water"
};

function sceneSummary(kinds, added, ground, from, guessed) {
  // Nothing was found: say so, instead of pretending
  if (guessed) {
    return "Kept couldn't tell what's here from the photos or words, so it started you off with " +
           listOfShapes(kinds.concat(added)) + ". Name what's there in 01 Collect, or build it yourself.";
  }
  let text = "Kept found " + listOfShapes(kinds) + " " + from + ", " + GROUND_WORDS[ground];
  if (added.length > 0) text += ", and added " + listOfShapes(added) + " to go with " + (kinds.length > 1 ? "them" : "it");
  return text + ".";
}

// "a tree", "a tree and a bench", "a tree, a bench and an airplane"
function listOfShapes(types) {
  const names = types.map(type => {
    if (SENTENCE_NAMES[type]) return SENTENCE_NAMES[type];
    const name = SHAPES[type].label.toLowerCase();
    return (/^[aeiou]/.test(name) ? "an " : "a ") + name;    // "an airplane", "a tree"
  });
  return names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
}
