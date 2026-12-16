// =====================================================================
// KEPT — Prototype (Stage 1)
// sketch.js — all the app's code lives here.
//
// PIECE 1: the PLACES LIST (step 01 Collect)
//   - add, rename and delete places
//   - minimum 3, maximum 5 places
//   - each place = one layer of the shadowbox
//   - each place has a name + an optional "what it means" note
//   - photos from your computer can be attached to places
//
// PIECE 2: the SCENE BUILDER (step 02 Build), see "SCENE BUILDER" below
//   - one canvas per layer, with tabs to switch layers
//   - starter shapes (from shapes.js): add, move, resize, delete
//   - each layer has its own ground: hills, slope, steps... (see ground.js)
//   - "snap to ground" and "show other layers"
//   - 2b: undo/redo, select several, turn, flip, duplicate, bring forward /
//     send back, copy / cut / paste, arrow-key nudges, keyboard shortcuts,
//     the place's photos, reordering the layers (drag the tabs)
//
// PIECE 3: FIT (step 03 Fit) lives in its own file, fit.js
// PIECE 4: MAKE (step 04 Make, the laser files) lives in make.js
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------
// The rules for how many places (layers) a gift can have.
const MIN_PLACES = 3;
const MAX_PLACES = 5;


// ---------------------------------------------------------------------
// PROJECT DATA
// ---------------------------------------------------------------------
// Everything about the gift is stored in this ONE object, in memory.
// The screen is always drawn FROM this data, so if the data is right,
// the screen is right.
//
// - frame:  the size of the shadowbox frame, in inches
// - friend: who the gift is for (shown in the top bar)
// - layers: one entry per place. Order matters: L1 is first in the list
//           (later, in piece 3, the first layer will sit at the BACK of the box)
//   - id:      a unique number so we can find a layer even if it gets renamed
//   - name:    the place's name, e.g. "The park"
//   - meaning: the optional "what it means" note (for the key card; the
//     scene maker in photoscene.js also reads it for things to put in)
//   - shapes:  the shapes in this layer's scene (see SCENE BUILDER below)
//   - photos:  ids of the photos attached to this place, e.g. [1, 3]
// - background: the board at the very back of the box. Its shapes (sun,
//           moon, clouds, stars...) are ENGRAVED on it. It's edited in 02 Build
//           like a layer (its tab is "Background"), but it isn't a place: it has
//           no ground and no photos, and it's not in the layers list.
//   - id:     always BACKGROUND_ID, so getLayer() can find it
//   - shapes: its shapes (they always float: onGround = false)
// - photos: every photo you've added from your computer (see the PHOTOS section)
// - seed:   the "recipe number" for the hills. The same seed always makes
//           the same hills, so the project looks the same every time it opens.
//           (Piece 3b adds a "Generate more" button that tries new seeds.)
// - style:  the settings from 03 Fit (see fit.js)
//   - bumpiness: the "Minimal ↔ Bold" slider, 0 (flat) to 1 (bold). 0.5 = normal
//   - backColor: a color you picked for the background. Missing = off-white
// - sheet:  the laser's sheet (bed) size in inches, { w, h }, set in 04 Make.
//           Missing = 24 x 18 (see sheets.js)
//   Each layer can also have:
//   - ground, groundFlip, groundLevel: its ground's shape, mirrored or not,
//     and height in the frame (set in 02 Build; see ground.js)
//   - hills: the size of its ground, 0 (flat) to 2. Missing = 1 (02 Build or 03 Fit)
//   - color: a color you picked for it (03 Fit). Missing = its gray
//   - engrave: the text engraved on it (set in 04 Make). Missing = no text
//   - engraveAt: where that text was dragged to in 04 Make, {x: its middle,
//     y: its baseline} in units. Missing = Kept picks a spot where it shows
//
//   (Fit's code is in fit.js, Make's in make.js.)
// The background's id: not a number, so it can never be the same as a place's id
const BACKGROUND_ID = "background";

let project = {
  frame: { w: 8, h: 10 },
  friend: "",
  seed: 2024,
  style: { bumpiness: 0.5 },
  photos: [],
  background: { id: BACKGROUND_ID, name: "Background", shapes: [], photos: [] },
  layers: [
    // Two example places (same as the wireframe) so you can see the
    // "add at least 3" rule right away. You can delete them.
    { id: 1, name: "The park",  meaning: "We go to the park every day after school.", shapes: [], photos: [] },
    { id: 2, name: "The court", meaning: "Teammates on the basketball team.",         shapes: [], photos: [] }
  ]
};

// The id the NEXT new place will get. It only ever goes up, so ids never repeat,
// even after deleting places.
let nextId = 3;

// Same idea for photos: the id the next added photo will get.
let nextPhotoId = 1;

// The photo you've clicked ("picked up") in the photo strip, waiting to be
// attached to a place. null = no photo picked.
let pickedPhotoId = null;

// Which place the file picker should attach new photos to.
// null = just add them to the photo strip.
let pickerLayer = null;

// A label we put on dragged photos, so a drop knows "this is one of our photos"
// and not random text dragged from somewhere else.
const PHOTO_DRAG_PREFIX = "kept-photo:";


// ---------------------------------------------------------------------
// p5 SETUP
// ---------------------------------------------------------------------
// p5 calls setup() once when the page loads.
function setup() {
  // Make the scene builder's canvas and hook up its buttons (piece 2)
  setupBuilder();

  // Hook up the Fit step's controls and start its 3D preview (piece 3, fit.js)
  setupFit();

  // Hook up the Make step and load the engraving font (piece 4, make.js)
  setupMake();

  // "Gift for [friend's name]" box: save what's typed into the project data
  const friendInput = document.getElementById("friend-name");
  friendInput.addEventListener("input", () => {
    project.friend = friendInput.value;
    updateSummary();
  });

  // Step buttons in the top bar (01 Collect, 02 Build, ...)
  for (const btn of document.querySelectorAll(".step-btn")) {
    btn.addEventListener("click", () => showStep(btn.dataset.step));
  }

  // "Next: build scenes" button at the bottom of the places page
  document.getElementById("next-build").addEventListener("click", () => showStep("build"));

  // --- PHOTOS ---
  // When files are chosen in the (hidden) file picker, add them
  const photoInput = document.getElementById("photo-input");
  photoInput.addEventListener("change", () => {
    addPhotoFiles(photoInput.files, pickerLayer);
    pickerLayer = null;
  });

  // Let you drag image files from your computer straight onto the photo strip
  setUpDropZone(document.getElementById("photo-strip"), null);

  // Safety net: if you drop a file anywhere else on the page, the browser would
  // normally leave the app and open the image (losing your work). This stops that.
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  // Draw the photo strip and the place cards for the first time
  renderPhotos();
  renderPlaces();

  // The landing page's buttons and picture (landing.js)
  setupLanding();

  // Load your saved work (if there is any) and start saving every 2 seconds.
  // See storage.js.
  startAutosave();
}


// ---------------------------------------------------------------------
// ADD / DELETE PLACES
// ---------------------------------------------------------------------

// Add a new, empty place to the end of the list (if we're under the max).
function addPlace() {
  if (project.layers.length >= MAX_PLACES) return;    // already at 5: do nothing

  const number = project.layers.length + 1;           // e.g. 3rd place -> "Place 3"
  project.layers.push({
    id: nextId,
    name: "Place " + number,
    meaning: "",
    shapes: [],
    photos: []
  });
  nextId++;

  renderPlaces();

  // Put the cursor in the new place's name box and select the text,
  // so you can type the real name straight away.
  const inputs = document.querySelectorAll(".place-name");
  const newest = inputs[inputs.length - 1];
  newest.focus();
  newest.select();
}

// Delete a place by its id (asks first, because its scene would be lost too).
function deletePlace(id) {
  const layer = project.layers.find(l => l.id === id);
  if (!layer) return;

  const ok = confirm('Delete "' + layer.name + '"? Its layer and scene will be removed.');
  if (!ok) return;

  // Keep every layer EXCEPT the one with this id
  project.layers = project.layers.filter(l => l.id !== id);
  renderPlaces();
}


// ---------------------------------------------------------------------
// DRAW THE PLACE CARDS
// ---------------------------------------------------------------------
// Rebuilds all the place cards from project.layers.
// We only call this when the LIST changes (add / delete).
// Typing in a box does NOT rebuild the cards. It just updates the data,
// so the text box you're typing in doesn't lose focus.
function renderPlaces() {
  const grid = document.getElementById("places-grid");
  grid.innerHTML = "";                                 // clear the old cards

  // One card per place
  project.layers.forEach((layer, index) => {
    grid.appendChild(makePlaceCard(layer, index));
  });

  // The dashed "Add a place" card at the end
  grid.appendChild(makeAddCard());

  updateSummary();
}

// Builds ONE place card: layer tag (L1), name box, rename + delete buttons,
// and the "what it means" note.
function makePlaceCard(layer, index) {
  const card = makeEl("div", "place-card");

  // --- Top row of the card ---
  const head = makeEl("div", "place-head");

  // "L1", "L2"... the layer number is just the place's position in the list
  const tag = makeEl("span", "layer-tag mono", "L" + (index + 1));

  // The name is an <input>, so it can be renamed by clicking and typing
  const nameInput = document.createElement("input");
  nameInput.className = "place-name";
  nameInput.type = "text";
  nameInput.value = layer.name;
  nameInput.placeholder = "Place name";
  nameInput.maxLength = 40;
  nameInput.setAttribute("aria-label", "Name of place L" + (index + 1));

  // Every key you type saves straight into the project data
  nameInput.addEventListener("input", () => {
    layer.name = nameInput.value;
    updateSummary();
  });

  // If you leave the name empty, give it a default name instead
  nameInput.addEventListener("blur", () => {
    if (nameInput.value.trim() === "") {
      layer.name = "Place " + (index + 1);
      nameInput.value = layer.name;
      updateSummary();
    }
  });

  // Pressing Enter finishes renaming
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") nameInput.blur();
  });

  // Pencil button: jumps into the name box and selects the text, ready to rename
  const renameBtn = makeIconButton(ICON_PENCIL, "Rename " + layer.name, () => {
    nameInput.focus();
    nameInput.select();
  });

  // Trash button: deletes this place
  const deleteBtn = makeIconButton(ICON_TRASH, "Delete " + layer.name, () => {
    deletePlace(layer.id);
  });

  head.append(tag, nameInput, renameBtn, deleteBtn);

  // --- "What it means" note (optional) ---
  const noteLabel = makeEl("label", "note-label");
  // (wrapped in one <span> so it stays on one line above the text box)
  noteLabel.innerHTML = "<span><strong>What it means</strong> · for the key card and the scene</span>";

  const note = document.createElement("textarea");
  note.className = "place-meaning";
  note.rows = 3;
  // The scene maker (photoscene.js) reads this note too: things named in it
  // (a hoop, a bench, a dog...) are put in this place's first scene.
  note.placeholder = "Why it matters to you two, and what's there: the hoop, the bench under the big tree…";
  note.value = layer.meaning;
  note.addEventListener("input", () => {
    layer.meaning = note.value;
    updateSummary();
  });
  noteLabel.appendChild(note);

  // Photos attached to this place + the "drop" box (see makePlacePhotos below)
  card.append(head, makePlacePhotos(layer), noteLabel);

  // You can drop photos anywhere on the card to attach them to this place
  setUpDropZone(card, layer);
  return card;
}

// Builds the dashed "Add a place" card. When you're at the max (5),
// it turns off and says so.
function makeAddCard() {
  const left = MAX_PLACES - project.layers.length;     // how many more are allowed

  const btn = makeEl("button", "add-card");
  btn.type = "button";

  if (left > 0) {
    btn.innerHTML =
      '<span class="plus">+</span>' +
      '<span class="add-title">Add a place</span>' +
      '<span class="add-sub">' + left + ' more allowed</span>';
    btn.addEventListener("click", addPlace);
  } else {
    btn.disabled = true;
    btn.innerHTML =
      '<span class="add-title">That\'s the max</span>' +
      '<span class="add-sub">' + MAX_PLACES + ' places = ' + MAX_PLACES + ' layers</span>';
  }
  return btn;
}


// ---------------------------------------------------------------------
// PHOTOS: add photos from your computer and attach them to places
// ---------------------------------------------------------------------
// How photos are stored:
//  - project.photos holds every photo you've added: { id, name, url }
//    "url" is a temporary "blob:" link the browser makes for the file on
//    your computer (URL.createObjectURL). The photo is NEVER uploaded
//    anywhere. It stays on your computer, inside this browser tab.
//  - each place (layer) has a photos list of photo IDS, e.g. photos: [1, 3].
//    Storing ids (not copies) means one photo can go on more than one place,
//    and removing a photo takes it off every place at once.
//
// NOTE: blob: links only last while the tab is open. That's why storage.js
// saves each photo's FILE separately, and makes fresh links after a reload.

// Adds image files (from the file picker, or dragged in from your computer).
// If a layer is given, the new photos are also attached to that place.
function addPhotoFiles(files, layer) {
  const skipped = [];                                  // files we couldn't use

  for (const file of files) {
    // Only take images. iPhone HEIC photos are images too, but most browsers
    // can't display them, so we skip those and say why.
    const isHeic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);
    if (!file.type.startsWith("image/") || isHeic) {
      skipped.push(file.name);
      continue;
    }

    // Make a temporary link to the file so <img> tags can show it
    const photo = { id: nextPhotoId, name: file.name, url: URL.createObjectURL(file) };
    nextPhotoId++;
    project.photos.push(photo);
    savePhotoFile(photo.id, file);                     // keep the file for autosave (storage.js)

    if (layer) attachPhoto(layer, photo.id);
  }

  if (skipped.length > 0) {
    alert("These files were skipped. They aren't images this browser can show " +
          "(iPhone HEIC photos need to be saved as JPG first):\n\n" + skipped.join("\n"));
  }

  renderPhotos();
  renderPlaces();
}

// Attach a photo to a place (by id). Does nothing if it's already attached.
function attachPhoto(layer, photoId) {
  if (!layer.photos.includes(photoId)) layer.photos.push(photoId);
}

// Take a photo off ONE place (the photo stays in the photo strip).
function detachPhoto(layer, photoId) {
  layer.photos = layer.photos.filter(id => id !== photoId);
  renderPlaces();
}

// Remove a photo completely: from the strip AND from every place.
function removePhoto(photoId) {
  const photo = getPhoto(photoId);
  if (!photo) return;

  URL.revokeObjectURL(photo.url);                      // free the browser's memory
  deletePhotoFile(photoId);                            // and its saved copy (storage.js)
  project.photos = project.photos.filter(p => p.id !== photoId);
  for (const layer of project.layers) {
    layer.photos = layer.photos.filter(id => id !== photoId);
  }
  if (pickedPhotoId === photoId) pickedPhotoId = null;

  renderPhotos();
  renderPlaces();
}

// Click a photo to "pick it up"; click it again to put it down.
// While a photo is picked, each place's box says "put here".
// (This is the no-dragging way to attach photos. It also works on touch screens.)
function pickPhoto(photoId) {
  pickedPhotoId = (pickedPhotoId === photoId) ? null : photoId;
  renderPhotos();
  renderPlaces();
}

// Find a photo by its id
function getPhoto(photoId) {
  return project.photos.find(p => p.id === photoId);
}

// Opens your computer's file picker. If a layer is given, the chosen photos
// get attached to that place too.
function openPhotoPicker(layer) {
  pickerLayer = layer;
  const input = document.getElementById("photo-input");
  input.value = "";                                    // so picking the same file twice still works
  input.click();
}

// Rebuilds the photo strip from project.photos
function renderPhotos() {
  const strip = document.getElementById("photo-strip");
  strip.innerHTML = "";

  // "+ Add photos" tile: opens the file picker
  const addTile = makeEl("button", "add-photo-tile");
  addTile.type = "button";
  addTile.innerHTML = '<span class="plus">+</span><span>Add photos</span>';
  addTile.addEventListener("click", () => openPhotoPicker(null));
  strip.appendChild(addTile);

  // One thumbnail per photo
  for (const photo of project.photos) {
    strip.appendChild(makePhotoThumb(photo));
  }

  if (project.photos.length === 0) {
    strip.appendChild(makeEl("p", "strip-empty", "Or drag photos here from a folder on your computer."));
  }

  // The hint under the strip changes when a photo is picked up
  const picked = getPhoto(pickedPhotoId);
  document.getElementById("photo-hint").textContent = picked
    ? 'Picked "' + picked.name + '". Now click "put here" on a place, or click the photo again to cancel.'
    : "";
}

// Builds one thumbnail in the photo strip: the image, its file name, and an × to remove it
function makePhotoThumb(photo) {
  const fig = makeEl("figure", "photo-thumb");
  if (photo.id === pickedPhotoId) fig.classList.add("picked");

  // It can be dragged, clicked, or picked with the keyboard (Tab, then Enter)
  fig.draggable = true;
  fig.tabIndex = 0;
  fig.setAttribute("role", "button");
  fig.setAttribute("aria-label", photo.name + ". Drag onto a place, or press Enter to pick it up.");
  fig.title = "Drag onto a place, or click to pick it up";

  const img = document.createElement("img");
  img.src = photo.url;
  img.alt = "";                                        // the figure already has a label
  img.draggable = false;                               // drag the whole thumbnail, not just the image

  const caption = makeEl("figcaption", "mono", photo.name);

  const removeBtn = makeEl("button", "thumb-remove", "×");
  removeBtn.type = "button";
  removeBtn.title = "Remove " + photo.name;
  removeBtn.setAttribute("aria-label", "Remove " + photo.name);
  removeBtn.addEventListener("click", (e) => {
    e.stopPropagation();                               // don't also "pick up" the photo
    removePhoto(photo.id);
  });

  // Click (or Enter) = pick it up
  fig.addEventListener("click", () => pickPhoto(photo.id));
  fig.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickPhoto(photo.id); }
  });

  // Start of a drag: remember WHICH photo is being dragged
  fig.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", PHOTO_DRAG_PREFIX + photo.id);
    e.dataTransfer.effectAllowed = "copy";
  });

  fig.append(img, caption, removeBtn);
  return fig;
}

// Builds the row of photos inside a place card, plus the "drop" box
function makePlacePhotos(layer) {
  const row = makeEl("div", "place-photos");

  // Small thumbnails of the photos attached to this place
  for (const photoId of layer.photos) {
    const photo = getPhoto(photoId);
    if (!photo) continue;

    const mini = makeEl("div", "mini-thumb");
    const img = document.createElement("img");
    img.src = photo.url;
    img.alt = photo.name;
    img.title = photo.name;
    img.draggable = false;

    // × takes the photo off this place only
    const detachBtn = makeEl("button", "thumb-remove", "×");
    detachBtn.type = "button";
    detachBtn.title = "Take " + photo.name + " off " + layer.name;
    detachBtn.setAttribute("aria-label", detachBtn.title);
    detachBtn.addEventListener("click", () => detachPhoto(layer, photoId));

    mini.append(img, detachBtn);
    row.appendChild(mini);
  }

  // The dashed box: "drop" normally, "put here" when a photo is picked up.
  // Clicking it with no photo picked opens the file picker for this place.
  const slot = makeEl("button", "drop-slot", pickedPhotoId ? "put here" : "drop");
  slot.type = "button";
  if (pickedPhotoId) slot.classList.add("ready");
  slot.title = pickedPhotoId
    ? "Attach the picked photo to " + layer.name
    : "Drop a photo here, or click to add one from your computer";
  slot.addEventListener("click", () => {
    if (pickedPhotoId) {
      attachPhoto(layer, pickedPhotoId);
      pickedPhotoId = null;                            // put the photo down again
      renderPhotos();
      renderPlaces();
    } else {
      openPhotoPicker(layer);
    }
  });
  row.appendChild(slot);

  return row;
}

// Makes an element accept dropped photos.
// - Files dragged from your computer get added (and attached, if layer is given).
// - A photo dragged from the photo strip gets attached to the layer.
// layer = the place to attach to, or null for the photo strip itself.
function setUpDropZone(zone, layer) {
  // While something is dragged over: allow the drop and show an outline
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    zone.classList.add("drop-target");
  });

  // Only remove the outline when the drag really leaves the zone
  // (not just when it moves over a child element inside it)
  zone.addEventListener("dragleave", (e) => {
    if (!zone.contains(e.relatedTarget)) zone.classList.remove("drop-target");
  });

  zone.addEventListener("drop", (e) => {
    e.preventDefault();                                // stops the text being typed into a text box
    zone.classList.remove("drop-target");

    // Case 1: real files from your computer
    if (e.dataTransfer.files.length > 0) {
      addPhotoFiles(e.dataTransfer.files, layer);
      return;
    }

    // Case 2: one of our photos, dragged from the photo strip
    const data = e.dataTransfer.getData("text/plain");
    if (layer && data.startsWith(PHOTO_DRAG_PREFIX)) {
      attachPhoto(layer, Number(data.slice(PHOTO_DRAG_PREFIX.length)));
      renderPlaces();
    }
  });
}


// ---------------------------------------------------------------------
// SUMMARY: the counter, the hint, and turning the Next button on/off
// ---------------------------------------------------------------------
// Runs after any change, so the numbers on screen always match the data.
function updateSummary() {
  const count = project.layers.length;
  const enough = count >= MIN_PLACES;

  // "3 / 5 layers"
  document.getElementById("layer-count-label").textContent = count + " / " + MAX_PLACES + " layers";

  // The little row of 5 boxes: filled = a place you've added
  const boxes = document.getElementById("layer-count-boxes");
  boxes.innerHTML = "";
  for (let i = 0; i < MAX_PLACES; i++) {
    boxes.appendChild(makeEl("span", i < count ? "box filled" : "box"));
  }

  // The hint next to the Next button
  const hint = document.getElementById("collect-hint");
  if (enough) {
    hint.textContent = count + " places = " + count + " layers. Ready to build scenes.";
  } else {
    const need = MIN_PLACES - count;
    hint.textContent = "Add at least " + MIN_PLACES + " places to continue (" + need + " more).";
  }

  // You can only move on to the other steps with at least 3 places
  document.getElementById("next-build").disabled = !enough;
  for (const btn of document.querySelectorAll(".step-btn")) {
    if (btn.dataset.step !== "collect") btn.disabled = !enough;
  }

  // Show the live project data at the bottom of the page (for checking)
  document.getElementById("project-json").textContent = JSON.stringify(project, null, 2);
}


// ---------------------------------------------------------------------
// SWITCHING STEPS (01 Collect, 02 Build, 03 Fit, 04 Make)
// ---------------------------------------------------------------------
// Shows one <section> and hides the others, and highlights its step button.
function showStep(step) {
  for (const section of document.querySelectorAll(".step")) {
    section.hidden = (section.id !== "step-" + step);
  }
  for (const btn of document.querySelectorAll(".step-btn")) {
    btn.classList.toggle("active", btn.dataset.step === step);
  }
  window.scrollTo(0, 0);

  // Opening the Build step: refresh the layer tabs (places may have been
  // renamed, added or deleted) and size the canvas to fit the screen
  if (step === "build") openBuilder();

  // Opening the Fit step: rebuild its layer list and the 3D preview (fit.js)
  if (step === "fit") openFit();

  // Opening the Make step: rebuild the list of pieces and the file preview (make.js)
  if (step === "make") openMake();
}


// =====================================================================
// SCENE BUILDER (piece 2)
// =====================================================================
// How it works, in short:
//  - The canvas shows ONE layer at a time (the tab you've clicked).
//  - Everything is stored in UNITS, not screen pixels: 100 units = 1 inch.
//    An 8 x 10 in frame is 800 x 1000 units. The screen just shows it
//    smaller or bigger (viewScale). This way the numbers we save are real
//    sizes, ready for the laser file in piece 4.
//  - Each shape in a layer is saved like this:
//      { id, type: "tree", x, y, scale, angle, flip, onGround, sitsOn }
//    x, y     = the shape's PIVOT: the middle of its bottom edge. Moving,
//               turning, flipping and resizing all happen around this point.
//    scale    = 1 is normal size, 2 is twice as big
//    angle    = how far it's turned, in radians (0 = upright)
//    flip     = true if it's mirrored (facing the other way)
//    onGround = true means "stick to the hills": its y is worked out from
//               the ground line every time, so it always sits on the hills,
//               even if the hills change later (piece 3's "Regenerate").
//    sitsOn   = (only if it's stacked) the id of the shape it sits on, like
//               books on a table. See STACKING below.
//
// 2a: layer tabs, add, move, resize, delete, snap to ground, hills, ghosts
// 2b: undo/redo, select several (Shift+click or a box), turn (rotate),
//     flip, duplicate, bring forward / send back, arrow-key nudges,
//     keyboard shortcuts, outlines between shapes, the place's photos


// ---------------------------------------------------------------------
// SCENE BUILDER: settings
// ---------------------------------------------------------------------
const UNITS_PER_INCH = 100;   // 100 units = 1 inch (the SVG export uses the same)
const OVERLAP = 6;            // shapes sink 6 units (0.06 in) into the ground,
                              // so when the layer is cut they stay attached to it
const MIN_SCALE = 0.25;       // smallest a shape can be resized to (1/4 size)
const MAX_SCALE = 5;          // biggest (5x)
const HANDLE_PX = 10;         // size of the square resize handles, in screen pixels
const ROTATE_ZONE_PX = 24;    // how far outside a corner you can grab to turn a shape (screen pixels)
const NUDGE = 5;              // arrow keys move shapes 5 units (0.05 in)...
const BIG_NUDGE = 25;         // ...or 25 units (0.25 in) while holding Shift
const DUPLICATE_OFFSET = 30;  // a copy lands 30 units (0.3 in) to the right of the original
const MAX_UNDO = 100;         // how many steps back Undo remembers
const STACK_REACH = 50;       // dragging a shape within 50 units (0.5 in) of the top of another
                              // shape stacks it there (see pickSupport)
const MAX_STACK = 10;         // things can be stacked at most 10 high

// The mouse pointer for turning a shape: a small curved arrow, drawn as an
// SVG picture right here (white underneath so it shows on black shapes too).
const ROTATE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M17 7A7 7 0 1 0 19 13M17 2V7H12" stroke="white" stroke-width="4"/>' +
  '<path d="M17 7A7 7 0 1 0 19 13M17 2V7H12" stroke="black" stroke-width="2"/></svg>';
const ROTATE_CURSOR = 'url("data:image/svg+xml,' + encodeURIComponent(ROTATE_ICON) + '") 12 12, crosshair';


// ---------------------------------------------------------------------
// SCENE BUILDER: what's happening right now
// ---------------------------------------------------------------------
let currentLayerId = null;    // the id of the layer whose tab is open
let selectedIds = [];         // ids of the selected shapes (several with Shift+click). [] = nothing
let nextShapeId = 1;          // the id the next new shape gets (only goes up, like nextId)
let viewScale = 0.5;          // how many screen pixels one unit takes up (changes with window size)
let drag = null;              // what the mouse is dragging: null, or { mode: "move" / "resize" / "rotate" / "box", ... }
let undoStack = [];           // snapshots of the scenes from BEFORE each change (newest at the end)
let redoStack = [];           // snapshots we stepped back from with Undo, so Redo can bring them back
let lastNudgeTime = 0;        // when the last arrow-key nudge happened (to group quick nudges)
let canvasEl = null;          // the canvas as a plain HTML element (to change its mouse pointer)


// ---------------------------------------------------------------------
// SCENE BUILDER: setting up (runs once, from setup())
// ---------------------------------------------------------------------
function setupBuilder() {
  // Make the p5 canvas and put it inside <div id="canvas-holder"> on the Build page.
  // (Its real size gets set by fitCanvas() when you open the Build step.)
  const cnv = createCanvas(400, 500);
  cnv.parent("canvas-holder");
  canvasEl = cnv.elt;

  // Only clicks ON the canvas start selecting / moving / resizing / turning.
  // (p5's normal mousePressed() would also fire for clicks on buttons.)
  cnv.mousePressed(canvasPressed);

  // Use our saved seed, so the hills come out the same every time
  noiseSeed(project.seed);

  // One button per starter shape in the side panel
  buildShapeButtons();

  // The Ground controls in the side panel (ground.js)
  setupGround();

  // Scenes made from the places' photos with Claude (generate.js)
  setupGenerate();

  // Buttons under the canvas: each one runs one of the functions below
  onClick("undo-btn", undo);
  onClick("redo-btn", redo);
  onClick("flip-shape", flipSelected);
  onClick("duplicate-shape", duplicateSelected);
  onClick("forward-shape", bringForward);
  onClick("backward-shape", sendBackward);
  onClick("delete-shape", deleteSelected);
  onClick("next-fit", () => showStep("fit"));

  // Ticking "Snap to ground" drops the selected shapes onto the hills
  document.getElementById("snap-ground").addEventListener("change", (e) => {
    const floating = getSelectedShapes().filter(s => !s.onGround);
    if (e.target.checked && floating.length > 0) {
      saveForUndo();
      for (const s of floating) s.onGround = true;
    }
  });

  // Keyboard shortcuts (see onKeyDown below)
  document.addEventListener("keydown", onKeyDown);

  // The big photo viewer closes when you click it (Esc closes it too)
  const viewer = document.getElementById("photo-viewer");
  viewer.addEventListener("click", () => viewer.close());
}

// Makes the shape buttons (Tree, Bench, Hoop...) in the side panel, in
// their groups (Nature, Sky... from SHAPE_GROUPS in shapes.js). Each group
// is a <details> box: click its name to fold it away or open it again.
// Each button's little picture is drawn from the shape's own points (shapeIconSVG in shapes.js).
function buildShapeButtons() {
  const holder = document.getElementById("shape-groups");
  for (const group of SHAPE_GROUPS) {
    const box = makeEl("details", "shape-group");
    box.open = true;
    const name = makeEl("summary", "label");
    name.textContent = group.name;
    const grid = makeEl("div", "shape-grid");
    box.append(name, grid);
    holder.appendChild(box);

    for (const type of group.types) {
      const btn = makeEl("button", "shape-btn");
      btn.type = "button";
      btn.dataset.type = type;                         // (so updatePanelsForLayer can show or hide it)
      btn.innerHTML = shapeIconSVG(type) + "<span>" + SHAPES[type].label + "</span>";
      btn.title = "Add a " + SHAPES[type].label.toLowerCase();
      btn.addEventListener("click", () => addShape(type));
      grid.appendChild(btn);
    }
  }
}

// Runs every time you open the Build step (called from showStep()).
function openBuilder() {
  // If no layer is open yet, or the open one was deleted, open the first layer
  if (!getLayer(currentLayerId)) {
    currentLayerId = project.layers[0].id;
    selectedIds = [];
  }
  // If a text box on the Collect page still has the keyboard (like a place's
  // name box), let go of it, or the shortcuts would think you're typing
  if (document.activeElement) document.activeElement.blur();

  renderLayerTabs();
  updateCanvasTitle();
  updatePanelsForLayer();
  renderReferencePhotos();
  renderGroundPanel();
  updateBuilderButtons();
  fitCanvas();

  // Places that never had a scene made (and are still empty) get one now,
  // from their photos and words in 01 Collect (generate.js)
  autoGenerateScenes();
}


// ---------------------------------------------------------------------
// SCENE BUILDER: layer tabs (L1 The park, L2 The court...)
// ---------------------------------------------------------------------
function renderLayerTabs() {
  const tabs = document.getElementById("layer-tabs");
  tabs.innerHTML = "";

  // First: the BACKGROUND (the board at the very back). It isn't a place,
  // so it can't be dragged: it always stays at the back.
  const bgTab = makeEl("button", "tab bg-tab");
  bgTab.type = "button";
  bgTab.innerHTML = '<span class="mono">BG</span> Background';
  if (currentLayerId === BACKGROUND_ID) bgTab.classList.add("active");
  bgTab.title = "The board at the very back: sky shapes, engraved";
  bgTab.addEventListener("click", () => selectLayer(BACKGROUND_ID));
  tabs.appendChild(bgTab);

  project.layers.forEach((layer, index) => {
    const tab = makeEl("button", "tab");
    tab.type = "button";
    tab.innerHTML = '<span class="mono">L' + (index + 1) + "</span> ";
    tab.appendChild(document.createTextNode(layer.name));   // as text, so any name is safe
    if (layer.id === currentLayerId) tab.classList.add("active");
    tab.dataset.layerId = layer.id;                       // (so generate.js can find a layer's tab)
    if (sceneJobs[layer.id] === "working") tab.classList.add("making");   // its scene is being made
    tab.title = "Click to open. Drag left or right to move it back or forward.";
    tab.addEventListener("click", () => {
      // After a drag, the browser still sends a "click" when the button comes
      // up. That one doesn't count (the drag already opened the layer).
      if (tab.dataset.justDragged) return;
      selectLayer(layer.id);
    });
    makeReorderable(tab, index, TAB_LIST);                // drag tabs to reorder (see "layer order" below)
    tabs.appendChild(tab);
  });
}

// Switch the canvas to another layer
function selectLayer(id) {
  currentLayerId = id;
  selectedIds = [];           // selected shapes belong to the old layer, so let go of them
  drag = null;
  renderLayerTabs();
  updateCanvasTitle();
  updatePanelsForLayer();     // background or place: which panels and shapes show
  renderReferencePhotos();
  renderGroundPanel();        // this layer's ground settings (ground.js)
  renderScenePanel();         // "Scene from photos" (generate.js)
  updateBuilderButtons();
}

// The heading above the canvas: "L1 · The park" (or "Background") and "8 × 10 in"
function updateCanvasTitle() {
  const layer = getLayer(currentLayerId);
  const index = project.layers.indexOf(layer);
  document.getElementById("canvas-title").textContent =
    isBackground(layer) ? "Background · engraved" : "L" + (index + 1) + " · " + layer.name;
  document.getElementById("canvas-size").textContent = project.frame.w + " × " + project.frame.h + " in";
}

// The background and the places use the side panel differently:
// - the background has no ground, photos or "Scene from photos"
//   (those are marked place-only), and has its own note (bg-only)
// - each shows only the shapes that belong on it (allowedOn in shapes.js):
//   sky things on the background, everything else on the places
// - "Snap to ground" doesn't apply on the background (there's no ground)
function updatePanelsForLayer() {
  const bg = isBackground(getLayer(currentLayerId));
  for (const el of document.querySelectorAll(".place-only")) el.hidden = bg;
  for (const el of document.querySelectorAll(".bg-only")) el.hidden = !bg;
  // On the background the shapes get the whole side panel (style.css)
  document.querySelector(".tool-panel").classList.toggle("on-background", bg);

  const layer = getLayer(currentLayerId);
  for (const btn of document.querySelectorAll("#shape-groups .shape-btn")) {
    btn.hidden = !allowedOn(layer, btn.dataset.type);
  }
  // A group with no buttons left showing (like Sky, on a place) hides too
  for (const group of document.querySelectorAll("#shape-groups .shape-group")) {
    group.hidden = !group.querySelector(".shape-btn:not([hidden])");
  }

  document.getElementById("snap-ground").disabled = bg;
  document.getElementById("snap-label").classList.toggle("off", bg);
  document.getElementById("snap-label").title = bg ? "The background has no ground: its shapes go anywhere" : "";
}


// ---------------------------------------------------------------------
// SCENE BUILDER: the place's photos, as a reference while you build
// ---------------------------------------------------------------------
// Shows the photos attached to this place (in 01 Collect) in the side panel.
function renderReferencePhotos() {
  const box = document.getElementById("reference-photos");
  box.innerHTML = "";

  const layer = getLayer(currentLayerId);
  const photos = layer.photos.map(getPhoto).filter(Boolean);   // ids -> photos (skip any removed ones)

  if (photos.length === 0) {
    box.appendChild(makeEl("p", "hint", "No photos on this place yet. You can add them in 01 Collect."));
    return;
  }

  for (const photo of photos) {
    const btn = makeEl("button", "ref-photo");
    btn.type = "button";
    btn.title = "See " + photo.name + " bigger";
    const img = document.createElement("img");
    img.src = photo.url;
    img.alt = photo.name;
    btn.appendChild(img);
    btn.addEventListener("click", () => openPhotoViewer(photo));
    box.appendChild(btn);
  }
}

// Shows one photo big, on top of the page (an HTML <dialog>)
function openPhotoViewer(photo) {
  document.getElementById("photo-viewer-img").src = photo.url;
  document.getElementById("photo-viewer-name").textContent = photo.name;
  document.getElementById("photo-viewer").showModal();
}


// ---------------------------------------------------------------------
// SCENE BUILDER: sizes
// ---------------------------------------------------------------------
// The frame's size in units (8 in -> 800 units)
function frameW() { return project.frame.w * UNITS_PER_INCH; }
function frameH() { return project.frame.h * UNITS_PER_INCH; }

// Makes the canvas as big as fits on screen, keeping the frame's shape (8 x 10).
function fitCanvas() {
  const holder = document.getElementById("canvas-holder");
  const roomW = holder.clientWidth;
  if (roomW === 0) return;                             // Build page is hidden: nothing to fit

  // Leave room for the top bar and the controls under the canvas
  const roomH = Math.max(360, Math.min(window.innerHeight - 230, 760));

  viewScale = Math.min(roomW / frameW(), roomH / frameH());
  resizeCanvas(Math.floor(frameW() * viewScale), Math.floor(frameH() * viewScale));
}

// p5 calls this whenever the browser window changes size
function windowResized() {
  fitCanvas();
}

// Where the mouse is, in units instead of screen pixels
function mouseInUnits() {
  return { x: mouseX / viewScale, y: mouseY / viewScale };
}


// ---------------------------------------------------------------------
// SCENE BUILDER: the ground
// ---------------------------------------------------------------------
// The ground of each layer (Hills, Slope, Steps...) and its controls in
// the side panel live in their own file, ground.js. groundY(layer, x)
// there says where the ground is.


// ---------------------------------------------------------------------
// SCENE BUILDER: where a shape is
// ---------------------------------------------------------------------
// Takes one corner point from a shape's drawing in shapes.js and works out
// where it ends up, measured from the shape's pivot: mirror it (flip),
// make it bigger or smaller (scale), then turn it (angle).
// This is the same math p5 does for us when we draw with scale() and rotate().
// (scaleToUse lets the resize code ask "how big would it be at scale 1?")
function placePoint(s, x, y, scaleToUse = s.scale) {
  const px = x * scaleToUse * (s.flip ? -1 : 1);
  const py = y * scaleToUse;
  const a = s.angle || 0;
  return [px * Math.cos(a) - py * Math.sin(a),       // turning a point around (0, 0)
          px * Math.sin(a) + py * Math.cos(a)];
}

// How far a shape reaches from its pivot: left (minX), right (maxX),
// up (minY) and down (maxY). For a turned shape, we turn every corner point
// and see how far they go.
function shapeReach(s, scaleToUse = s.scale) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const poly of SHAPES[s.type].polys) {
    for (const [x, y] of poly) {
      const [px, py] = placePoint(s, x, y, scaleToUse);
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
  }
  return { minX, maxX, minY, maxY };
}

// The y of a shape's pivot.
// - Shapes STACKED on another shape (books on a table): s.sitsOn is that
//   shape's id. Find the top of that shape under this one, and put this
//   shape's lowest point there, sunk in by OVERLAP, so the two are joined
//   when they're cut (like shapes on the ground).
// - Shapes on the ground: find the LOWEST point of the ground under the
//   shape's whole width, and put the shape's lowest point there (sunk in
//   by OVERLAP). Using the lowest ground means no corner of the shape floats
//   above a dip in the hills: its whole bottom is buried a little.
// - Shapes NOT on the ground: just use the y we saved.
// (depth counts how many stacks deep we are: a cup on books on a table is 2.
//  It's a safety stop, so a mistake can never make it go round in circles.)
function shapePivotY(layer, s, depth = 0) {
  const r = shapeReach(s);
  const left  = s.x + r.minX;
  const right = s.x + r.maxX;

  const support = shapeSupport(layer, s);
  if (support && depth < MAX_STACK) {
    const top = surfaceTop(layer, support, left, right, depth + 1);
    if (top !== null) return top - r.maxY + OVERLAP;
    // (if it's slid off the side of its support, it falls to the ground below)
  }

  if (!s.onGround) return s.y;
  return groundUnder(layer, left, right) - r.maxY + OVERLAP;
}

// The lowest point of the ground between left and right
function groundUnder(layer, left, right) {
  let lowest = groundY(layer, right);
  for (let x = left; x < right; x += 5) {              // check every 5 units across
    lowest = Math.max(lowest, groundY(layer, x));      // bigger y = lower on the screen
  }
  return lowest;
}


// ---------------------------------------------------------------------
// STACKING (books on a table, a cat on a couch...)
// ---------------------------------------------------------------------
// A stacked shape remembers what it sits on: s.sitsOn = the other shape's
// id. It also keeps onGround = true, so if what it sits on is deleted,
// it simply falls to the ground.

// The shape s sits on, or null (also null if that shape is gone)
function shapeSupport(layer, s) {
  if (s.sitsOn === undefined) return null;
  return layer.shapes.find(o => o.id === s.sitsOn && o !== s) || null;
}

// A shape's polygons where they really are on the canvas (in units)
function placedShape(layer, s, depth = 0) {
  const pivotY = shapePivotY(layer, s, depth);
  return SHAPES[s.type].polys.map(poly => poly.map(([x, y]) => {
    const [px, py] = placePoint(s, x, y);
    return [s.x + px, pivotY + py];
  }));
}

// The top of shape o between left and right: its highest point there
// (smallest y), or null if o isn't under there at all.
// How: every 4 units across, look at every edge of o's polygons that
// crosses that spot, and work out how high the edge is there.
function surfaceTop(layer, o, left, right, depth = 0) {
  const polys = placedShape(layer, o, depth);
  let top = null;
  for (let x = left; x <= right + 0.01; x += Math.min(4, Math.max(right - left, 0.5))) {
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];    // the next corner (the last one joins the first)
        if (x < Math.min(x1, x2) || x > Math.max(x1, x2)) continue;   // this edge isn't above/below x
        // how high the edge is at x (a straight line between its two ends)
        const y = x1 === x2 ? Math.min(y1, y2) : y1 + (y2 - y1) * (x - x1) / (x2 - x1);
        if (top === null || y < top) top = y;
      }
    }
  }
  return top;
}

// Every shape stacked on any of these shapes, and on those, and so on
// (the books on the table, and the cup on the books)
function shapesStackedOn(layer, shapes) {
  const ids = shapes.map(s => s.id);
  const found = [];
  let added = true;
  while (added) {                                      // keep going until nothing new turns up
    added = false;
    for (const o of layer.shapes) {
      if (ids.includes(o.id)) continue;
      if (o.sitsOn !== undefined && ids.includes(o.sitsOn)) {
        ids.push(o.id);
        found.push(o);
        added = true;
      }
    }
  }
  return found;
}

// Does s sit on one of these shapes, directly or further down its stack?
// (the cup on the books on the table rests on the table)
function restsOn(layer, s, shapes) {
  let support = shapeSupport(layer, s);
  for (let i = 0; support && i < MAX_STACK; i++) {
    if (shapes.includes(support)) return true;
    support = shapeSupport(layer, support);
  }
  return false;
}

// While a shape is dragged with "Snap to ground" on: what should it sit on?
// It lands on whichever surface its bottom is closest to: the ground, or
// the top of another shape. Another shape only counts if the mouse brings
// the shape within STACK_REACH of its top.
// wantPivotY = where the mouse is holding the shape's pivot.
// moving = ids of every shape being dragged (it can't sit on those).
// Gives back the other shape's id, or undefined (= the ground).
function pickSupport(layer, s, wantPivotY, moving) {
  const r = shapeReach(s);
  const left = s.x + r.minX, right = s.x + r.maxX;
  const wantBottom = wantPivotY + r.maxY;              // where its lowest point would be
  let bestId, bestGap = Math.min(STACK_REACH, Math.abs(wantBottom - groundUnder(layer, left, right)));
  for (const o of layer.shapes) {
    if (moving.includes(o.id)) continue;
    const top = surfaceTop(layer, o, left, right);
    if (top === null) continue;
    const gap = Math.abs(wantBottom - top);
    if (gap < bestGap) { bestId = o.id; bestGap = gap; }
  }
  return bestId;
}

// The box around a shape on the canvas (in units): left, right, top, bottom.
// Used for clicking on shapes and drawing the dashed selection box.
function shapeBox(layer, s) {
  const r = shapeReach(s);
  const pivotY = shapePivotY(layer, s);
  return {
    left:   s.x + r.minX,
    right:  s.x + r.maxX,
    top:    pivotY + r.minY,
    bottom: pivotY + r.maxY
  };
}


// ---------------------------------------------------------------------
// SCENE BUILDER: drawing (p5 calls draw() about 60 times a second)
// ---------------------------------------------------------------------
function draw() {
  // Only draw when the Build page is showing
  if (document.getElementById("step-build").hidden) return;
  const layer = getLayer(currentLayerId);
  if (!layer) return;

  // Where the mouse is, and which shape it's over (to highlight it)
  const p = mouseInUnits();
  const overCanvas = mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
  const hovered = (overCanvas && !drag) ? shapeAt(layer, p) : null;

  background(255);

  // From here on, draw in UNITS. scale() turns units into screen pixels.
  push();
  scale(viewScale);

  // "Show other layers": the other layers are drawn faintly ("ghosts"),
  // so you can see how this layer lines up with them
  const showOthers = document.getElementById("show-others").checked;
  const ghost = Number(document.getElementById("ghost-amount").value);    // 0..60 (%)
  const ghostColor = color(0, (ghost / 100) * 255);                      // black, see-through
  // here = this layer's place in the box (the background is -1: behind L1)
  const here = project.layers.indexOf(layer);

  // 1. Ghosts of what's BEHIND this one, drawn first: the background, then
  //    the layers with lower L numbers
  if (showOthers && !isBackground(layer)) {
    drawLayer(project.background, ghostColor, false);
    for (let i = 0; i < here; i++) drawLayer(project.layers[i], ghostColor, false);
  }

  // 2. This layer, solid black, with thin white outlines between its shapes
  drawLayer(layer, color(17), true);

  // 3. Ghosts of the layers IN FRONT of this one, drawn on top, the way
  //    they'll sit in front of it in the real shadowbox
  if (showOthers) {
    for (let i = here + 1; i < project.layers.length; i++) drawLayer(project.layers[i], ghostColor, false);
  }

  // 4. Highlights: the shape under the mouse, the selected shapes, and the
  //    selection box while you drag one out
  drawHover(layer, hovered);
  drawSelection(layer);
  drawSelectBox();

  pop();

  // 5. The frame's edge (in screen pixels, so it's always a thin line)
  noFill();
  stroke(17);
  strokeWeight(1);
  rect(0.5, 0.5, width - 1, height - 1);

  updateCursor(layer, p, overCanvas, hovered);
}

// Draws one layer: its shapes, then its ground (hills), in one color.
// outlines = true gives each shape a thin white edge, so you can tell
// overlapping shapes apart (only on screen: the cut is still one piece).
function drawLayer(layer, fillColor, outlines) {
  // The shapes, in their order: later ones are on top
  for (const s of layer.shapes) {
    drawShape(layer, s, fillColor, outlines);
  }

  // The background has no ground: just its shapes
  if (isBackground(layer)) return;

  // The ground goes on top of the shapes' bottoms. The part of each shape
  // that's sunk into the ground gets covered, so outlines stop at the surface.
  noStroke();
  fill(fillColor);
  beginShape();
  vertex(0, frameH());
  for (let x = 0; x <= frameW(); x += 10) {
    vertex(x, groundY(layer, x));
  }
  vertex(frameW(), groundY(layer, frameW()));
  vertex(frameW(), frameH());
  endShape(CLOSE);
}

// Draws one shape: move to its pivot, turn it, flip and scale it, then draw
// each of its polygons (from shapes.js)
function drawShape(layer, s, fillColor, outline) {
  push();
  translate(s.x, shapePivotY(layer, s));
  rotate(s.angle || 0);
  scale(s.flip ? -s.scale : s.scale, s.scale);        // a negative width = mirrored
  const polys = SHAPES[s.type].polys;

  // Outline trick, in two passes:
  // Pass 1: draw the shape with a thick white edge.
  if (outline) {
    stroke(255);
    strokeWeight(3 / (viewScale * s.scale));           // 3 screen pixels, at any zoom or size
    strokeJoin(ROUND);
    fill(fillColor);
    drawPolys(polys);
  }
  // Pass 2: fill it again with no edge. This covers the inside half of the
  // white edge (and the lines where the shape's own parts overlap), so only
  // a thin white line is left around the outside of the shape.
  noStroke();
  fill(fillColor);
  drawPolys(polys);
  pop();
}

// Draws a list of polygons, each as one closed shape
function drawPolys(polys) {
  for (const poly of polys) {
    beginShape();
    for (const [x, y] of poly) vertex(x, y);
    endShape(CLOSE);
  }
}

// A thin gray box around the shape the mouse is over (if it isn't selected already)
function drawHover(layer, hovered) {
  if (!hovered || selectedIds.includes(hovered.id)) return;
  const box = shapeBox(layer, hovered);
  noFill();
  stroke(140);
  strokeWeight(1 / viewScale);                         // 1 screen pixel wide, at any zoom
  rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
}

// Dashed boxes around the selected shapes. With ONE shape selected, it also
// gets the square resize handles on its top corners.
function drawSelection(layer) {
  const shapes = getSelectedShapes();
  if (shapes.length === 0) return;

  noFill();
  for (const s of shapes) {
    const box = shapeBox(layer, s);
    // a white line under black dashes, so the box shows on black AND white
    stroke(255);
    strokeWeight(3 / viewScale);
    rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    stroke(0);
    strokeWeight(1 / viewScale);
    drawingContext.setLineDash([5 / viewScale, 4 / viewScale]);   // dashes (plain canvas feature)
    rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    drawingContext.setLineDash([]);                    // back to solid lines
  }

  if (shapes.length === 1) {
    const box = shapeBox(layer, shapes[0]);
    const h = HANDLE_PX / viewScale;
    fill(255);
    stroke(0);
    strokeWeight(1 / viewScale);
    rectMode(CENTER);
    rect(box.left, box.top, h, h);
    rect(box.right, box.top, h, h);
    rectMode(CORNER);
  }
}

// The box you drag out on empty space to select several shapes
function drawSelectBox() {
  if (!drag || drag.mode !== "box") return;
  fill(0, 15);                                         // very light gray inside
  stroke(0);
  strokeWeight(1 / viewScale);
  drawingContext.setLineDash([4 / viewScale, 3 / viewScale]);
  rect(Math.min(drag.x1, drag.x2), Math.min(drag.y1, drag.y2),
       Math.abs(drag.x2 - drag.x1), Math.abs(drag.y2 - drag.y1));
  drawingContext.setLineDash([]);
}

// Changes the mouse pointer to show what a click would do
function updateCursor(layer, p, overCanvas, hovered) {
  if (!overCanvas && !drag) return;
  const single = getSelectedShape();
  let pointer = "default";

  if (drag) {
    if (drag.mode === "resize") pointer = drag.corner === "left" ? "nwse-resize" : "nesw-resize";
    else if (drag.mode === "rotate") pointer = ROTATE_CURSOR;
    else if (drag.mode === "move") pointer = "move";
    else pointer = "crosshair";                        // dragging a selection box
  } else if (single && onHandle(layer, single, p)) {
    pointer = onHandle(layer, single, p) === "left" ? "nwse-resize" : "nesw-resize";
  } else if (single && inRotateZone(layer, single, p)) {
    pointer = ROTATE_CURSOR;
  } else if (hovered) {
    pointer = "move";
  }
  canvasEl.style.cursor = pointer;
}


// ---------------------------------------------------------------------
// SCENE BUILDER: mouse (select, move, resize, turn, select with a box)
// ---------------------------------------------------------------------
// Is point p (in units) on one of the selected shape's resize handles?
// Gives back "left", "right", or null (not on a handle).
function onHandle(layer, s, p) {
  const box = shapeBox(layer, s);
  const r = HANDLE_PX / viewScale;                     // a little bigger than the drawn square: easier to grab
  if (Math.abs(p.y - box.top) > r) return null;
  if (Math.abs(p.x - box.left) <= r) return "left";
  if (Math.abs(p.x - box.right) <= r) return "right";
  return null;
}

// Is point p just OUTSIDE one of the shape's 4 corners? That's where you
// grab to turn it (like in Figma and Illustrator).
function inRotateZone(layer, s, p) {
  const box = shapeBox(layer, s);
  const inside = p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
  if (inside) return false;

  const reach = ROTATE_ZONE_PX / viewScale;
  const corners = [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]];
  return corners.some(([cx, cy]) => dist(p.x, p.y, cx, cy) <= reach);
}

// Which shape is under point p? Checks from the top-most shape down,
// so you get the one you can see.
function shapeAt(layer, p) {
  for (let i = layer.shapes.length - 1; i >= 0; i--) {
    const box = shapeBox(layer, layer.shapes[i]);
    if (p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom) {
      return layer.shapes[i];
    }
  }
  return null;
}

// A click on the canvas. "event" is the browser's info about the click.
function canvasPressed(event) {
  const layer = getLayer(currentLayerId);
  if (!layer) return;

  // Where the click was, in units. We read it from the click itself
  // (offsetX/offsetY = pixels from the canvas's top-left corner), because
  // p5's mouseX can be one step behind at the exact moment of the click.
  const p = { x: event.offsetX / viewScale, y: event.offsetY / viewScale };
  const single = getSelectedShape();

  if (single) {
    // 1. On a resize handle? Start resizing.
    const corner = onHandle(layer, single, p);
    if (corner) {
      drag = { mode: "resize", shape: single, corner: corner,
               pivotY: shapePivotY(layer, single),     // resizing grows the shape from its pivot
               before: takeSnapshot() };               // how things were, for Undo
      return;
    }

    // 2. Just outside a corner? Start turning.
    if (inRotateZone(layer, single, p)) {
      const pivotY = shapePivotY(layer, single);
      drag = { mode: "rotate", shape: single, pivotY: pivotY,
               startAngle: single.angle || 0,
               // the mouse's angle around the pivot when you started
               startMouse: Math.atan2(p.y - pivotY, p.x - single.x),
               before: takeSnapshot() };
      return;
    }
  }

  const hit = shapeAt(layer, p);
  if (hit) {
    // 3. On a shape.
    if (event.shiftKey) {
      // Shift+click: add it to the selection, or take it out if it's already in
      if (selectedIds.includes(hit.id)) {
        selectedIds = selectedIds.filter(id => id !== hit.id);
        updateBuilderButtons();
        return;
      }
      selectedIds.push(hit.id);
    } else if (!selectedIds.includes(hit.id)) {
      selectedIds = [hit.id];                          // a plain click picks just this one
    }
    // (A plain click on a shape that's already in a group keeps the group,
    //  so you can drag all of them together.)

    // Start moving every selected shape. Each one remembers where it was grabbed,
    // so it doesn't jump to the mouse.
    // Shapes stacked on them come along as "followers" (the books on a moving
    // table): they only slide left/right and stay sitting where they are.
    const selected = getSelectedShapes();
    const followers = shapesStackedOn(layer, selected)
      .concat(selected.filter(s => restsOn(layer, s, selected)));   // (a selected book on a selected table just follows too)
    const leaders = selected.filter(s => !followers.includes(s));
    const grabs = leaders.concat(followers).map(s => {
      s.y = shapePivotY(layer, s);                     // save its height now, in case it leaves the ground
      return { shape: s, dx: p.x - s.x, dy: p.y - s.y, follower: followers.includes(s) };
    });
    drag = { mode: "move", grabs: grabs, moving: grabs.map(g => g.shape.id), before: takeSnapshot() };
  } else {
    // 4. On empty space: start a selection box.
    //    Without Shift, let go of everything first. With Shift, keep it and add to it.
    if (!event.shiftKey) selectedIds = [];
    drag = { mode: "box", x1: p.x, y1: p.y, x2: p.x, y2: p.y, keep: [...selectedIds] };
  }
  updateBuilderButtons();
}

// p5 calls this while the mouse moves with the button held down
function mouseDragged() {
  if (!drag) return;                                   // not dragging anything of ours
  const layer = getLayer(currentLayerId);
  const p = mouseInUnits();

  if (drag.mode === "move") {
    // (On the background there's no ground to snap to: its shapes always go where you drag them)
    const snap = document.getElementById("snap-ground").checked && !isBackground(layer);
    for (const g of drag.grabs) {
      // Left/right always follows the mouse (but stays inside the frame)
      g.shape.x = constrain(p.x - g.dx, 0, frameW());
      if (g.follower) continue;                        // stacked on a moving shape: it just rides along
      if (snap) {
        g.shape.onGround = true;                       // up/down comes from the hills...
        // ...or from the top of another shape, if the mouse brings it close (stacking)
        const support = pickSupport(layer, g.shape, p.y - g.dy, drag.moving);
        if (support !== undefined) g.shape.sitsOn = support;
        else delete g.shape.sitsOn;
      } else {
        g.shape.onGround = false;                      // up/down follows the mouse
        delete g.shape.sitsOn;
        g.shape.y = constrain(p.y - g.dy, 0, frameH());
      }
    }

  } else if (drag.mode === "resize") {
    // RESIZE, keeping proportions. How big must the shape be for its corner
    // to reach the mouse, going by width and by height? Use the bigger one.
    const s = drag.shape;
    const r = shapeReach(s, 1);                        // how far it reaches at normal size (scale 1)
    const byWidth = Math.abs(p.x - s.x) / Math.max(-r.minX, r.maxX);
    const up = -r.minY;                                // how far it reaches UP from the pivot
    const byHeight = up > 1 ? (drag.pivotY - p.y) / up : 0;   // (a shape turned upside down doesn't reach up)
    s.scale = constrain(Math.max(byWidth, byHeight), MIN_SCALE, MAX_SCALE);

  } else if (drag.mode === "rotate") {
    // TURN: the shape turns by as much as the mouse has gone around the pivot
    const s = drag.shape;
    const mouseAngle = Math.atan2(p.y - drag.pivotY, p.x - s.x);
    let angle = drag.startAngle + (mouseAngle - drag.startMouse);
    if (keyIsDown(SHIFT)) {
      const step = Math.PI / 12;                       // holding Shift = 15° steps
      angle = Math.round(angle / step) * step;
    }
    s.angle = angle;

  } else if (drag.mode === "box") {
    // SELECTION BOX: select every shape whose box touches it
    drag.x2 = p.x;
    drag.y2 = p.y;
    const left = Math.min(drag.x1, drag.x2), right = Math.max(drag.x1, drag.x2);
    const top = Math.min(drag.y1, drag.y2), bottom = Math.max(drag.y1, drag.y2);
    const touching = layer.shapes.filter(s => {
      const b = shapeBox(layer, s);
      return b.right >= left && b.left <= right && b.bottom >= top && b.top <= bottom;
    }).map(s => s.id);
    // new Set(...) removes any id that's in the list twice
    selectedIds = [...new Set([...drag.keep, ...touching])];
    updateBuilderButtons();
  }
}

// p5 calls this when the mouse button comes up: stop dragging.
// If the drag really changed something, save the "before" for Undo.
function mouseReleased() {
  if (drag && drag.before && drag.before.scenes !== takeSnapshot().scenes) {
    pushUndo(drag.before);
  }
  drag = null;
}


// ---------------------------------------------------------------------
// SCENE BUILDER: keyboard shortcuts
// ---------------------------------------------------------------------
// The usual creative-tool shortcuts. "mod" = Ctrl on Windows, ⌘ Command on a Mac.
function onKeyDown(e) {
  if (document.getElementById("step-build").hidden) return;   // only on the Build page
  if (document.getElementById("photo-viewer").open) return;   // not while a photo is open
  // The element that has the keyboard right now (a text box, a slider, or the page)
  const focused = document.activeElement || document.body;
  if (focused.matches("input[type=text], textarea")) return; // not while typing

  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  if (mod && k === "z" && !e.shiftKey)                      undo();
  else if ((mod && k === "z" && e.shiftKey) || (mod && k === "y")) redo();
  else if (mod && k === "d")                                duplicateSelected();
  // Copy / cut / paste. (With nothing selected, Ctrl+C is left to the browser,
  // so you can still copy text on the page.)
  else if (mod && k === "c" && selectedIds.length > 0)      copySelected();
  else if (mod && k === "x" && selectedIds.length > 0)      cutSelected();
  else if (mod && k === "v" && clipboard.length > 0)        pasteShapes();
  else if (mod && k === "a")                                selectAllShapes();
  else if (mod && e.key === "]")                            bringForward();
  else if (mod && e.key === "[")                            sendBackward();
  else if (e.shiftKey && k === "h")                         flipSelected();
  else if (k === "delete" || k === "backspace")             deleteSelected();
  else if (k === "escape")                                  { selectedIds = []; updateBuilderButtons(); }
  else if (arrows[e.key] && !focused.matches("input[type=range]")) {   // (arrows on the Ghost slider move the slider)
    nudge(arrows[e.key][0], arrows[e.key][1], e.shiftKey);
  }
  else return;              // not one of ours: let the browser do its normal thing

  e.preventDefault();       // it WAS one of ours: stop the browser's own action
                            // (for example Ctrl+D would otherwise make a bookmark)
}


// ---------------------------------------------------------------------
// SCENE BUILDER: undo and redo
// ---------------------------------------------------------------------
// How it works: before every change, we save a SNAPSHOT, a copy of every
// layer's shapes and ground settings, written as text with JSON.stringify,
// plus the order of the layers. Undo puts the last snapshot back. Simple, and it works the
// same for every kind of change.

// Takes a snapshot of all the scenes (and the layer order) right now
function takeSnapshot() {
  const scenes = {};
  for (const layer of project.layers) scenes[layer.id] = layer.shapes;
  scenes[BACKGROUND_ID] = project.background.shapes;   // the background's shapes too
  return {
    layerId: currentLayerId,
    scenes: JSON.stringify(scenes),
    grounds: JSON.stringify(project.layers.map(groundSettings)),   // (see below)
    order: project.layers.map(l => l.id)       // the layers' ids, back to front
  };
}

// The ground settings of a layer that Undo remembers (see ground.js)
const GROUND_KEYS = ["ground", "groundFlip", "groundLevel", "hills"];
function groundSettings(layer) {
  const saved = { id: layer.id };
  for (const key of GROUND_KEYS) saved[key] = layer[key];
  return saved;
}

// Call this BEFORE changing anything, so Undo can bring it back
function saveForUndo() {
  pushUndo(takeSnapshot());
}

function pushUndo(snapshot) {
  undoStack.push(snapshot);
  if (undoStack.length > MAX_UNDO) undoStack.shift();   // forget the oldest step
  redoStack = [];             // after a new change, the old Redo steps don't make sense anymore
  updateBuilderButtons();
}

function undo() {
  if (undoStack.length === 0) return;
  const snapshot = undoStack.pop();
  redoStack.push({ ...takeSnapshot(), layerId: snapshot.layerId });   // so Redo can come back
  restoreSnapshot(snapshot);
}

function redo() {
  if (redoStack.length === 0) return;
  const snapshot = redoStack.pop();
  undoStack.push({ ...takeSnapshot(), layerId: snapshot.layerId });
  restoreSnapshot(snapshot);
}

// Puts a snapshot back
function restoreSnapshot(snapshot) {
  const scenes = JSON.parse(snapshot.scenes);
  for (const layer of project.layers.concat(project.background)) {
    if (scenes[layer.id]) layer.shapes = scenes[layer.id];
  }

  // Put each layer's ground settings back (older snapshots don't have them)
  for (const saved of JSON.parse(snapshot.grounds || "[]")) {
    const layer = getLayer(saved.id);
    if (!layer) continue;
    for (const key of GROUND_KEYS) {
      // (JSON drops "undefined", so a missing key = it was on the normal value)
      if (saved[key] === undefined) delete layer[key];
      else layer[key] = saved[key];
    }
  }
  renderGroundPanel();
  refreshPreview();

  // Put the layers back in the snapshot's order, if it's different.
  // (Only if it's the same layers: if a place was added or deleted in
  // 01 Collect since then, we leave the order alone.)
  const nowOrder = project.layers.map(l => l.id);
  const sameLayers = snapshot.order && snapshot.order.length === nowOrder.length &&
                     snapshot.order.every(id => nowOrder.includes(id));
  if (sameLayers && snapshot.order.join() !== nowOrder.join()) {
    project.layers = snapshot.order.map(id => getLayer(id));
    layersReordered();
  }

  // Jump to the layer where that change happened, so you can see what changed
  if (snapshot.layerId !== currentLayerId && getLayer(snapshot.layerId)) {
    selectLayer(snapshot.layerId);
  }
  // Forget any selected shape that doesn't exist anymore
  const layer = getLayer(currentLayerId);
  selectedIds = selectedIds.filter(id => layer.shapes.some(s => s.id === id));
  drag = null;
  updateBuilderButtons();
}


// ---------------------------------------------------------------------
// SCENE BUILDER: layer order (drag the tabs here, or the layers in 04 Make)
// ---------------------------------------------------------------------
// The order of project.layers IS the order in the box: first (L1) = back.
// Moving a layer changes where it sits, so it also changes:
// - its hills (back layers sit higher with taller hills; see groundY()),
//   and shapes on the ground ride along
// - its gray in 03 Fit (back = light, front = dark), unless you picked its own color
// - its L number everywhere. Its id never changes, so its scene, photos
//   and notes all go with it.
// Undo (Ctrl+Z) can undo a move, because snapshots remember the order.
//
// The dragging works like browser tabs: the tab (or row) you grab follows the
// mouse, and the others slide out of its way. We do this ourselves with
// "pointer" events (pointerdown / pointermove / pointerup), instead of the
// browser's own drag-and-drop, which shows a see-through copy of the tab.
const DRAG_START_PX = 4;      // the mouse has to move 4 px before it counts as a drag
                              // (less than that = a normal click)
const SLIDE_MS = 150;         // how long things take to slide into place
let orderDrag = null;         // the tab or row being dragged right now (null = none)

// The layer tabs in 02 Build: dragged side to side.
// After a drag, the dragged layer opens, like a browser tab does.
const TAB_LIST = {
  holder: "layer-tabs",
  items: "#layer-tabs .tab:not(.bg-tab)",            // (the Background tab can't be dragged)
  axis: "x",
  done: (layerId) => {
    if (layerId !== currentLayerId) selectLayer(layerId);
    else renderLayerTabs();                         // (clears the slide positions)
  }
};

// Moves the layer at position "from" to position "to" (0 = the back)
function moveLayer(from, to) {
  if (from === to || to < 0 || to >= project.layers.length) return;
  saveForUndo();
  const [layer] = project.layers.splice(from, 1);   // take it out...
  project.layers.splice(to, 0, layer);              // ...and put it back in its new spot
  layersReordered();
}

// After the order changes: redraw everything that shows it
function layersReordered() {
  renderLayerTabs();
  updateCanvasTitle();          // "L2 · The park"
  renderGroundPanel();          // (on Auto, a layer's ground height follows its new spot)
  renderPlaces();              // the place cards in 01 Collect
  refreshPreview();             // the 3D pictures in 03 Fit and 04 Make (fit.js)
  if (makeIsOpen()) renderMake();   // the piece list in 04 Make (make.js)
}

// Makes one item in a list draggable, to reorder the layers. Used for the
// layer tabs in 02 Build (side to side) and the layer rows in 04 Make (up and down).
//   item  = the tab or row
//   index = its layer's position (0 = the back)
//   list  = which list it's in, and how that list works:
//           { holder: the list's id,
//             items:  how to find every draggable item in it (a CSS selector),
//             axis:   "x" = side to side, "y" = up and down,
//             done:   what to do after a drag (given the moved layer's id) }
function makeReorderable(item, index, list) {
  item.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || orderDrag) return;        // left button only, one drag at a time
    const items = [...document.querySelectorAll(list.items)];
    orderDrag = {
      item: item,
      items: items,
      list: list,
      from: index,                                  // where it started
      to: index,                                    // where it would land right now
      start: list.axis === "x" ? e.clientX : e.clientY,   // where the mouse started
      moved: false,                                 // has it moved enough to be a drag?
      boxes: items.map(el => el.getBoundingClientRect())  // every item's box when the drag started
    };
    // Keep getting the mouse's moves even when it leaves the item.
    // (try: in rare cases the browser refuses; dragging still works over the item)
    try { item.setPointerCapture(e.pointerId); } catch (err) {}
  });

  item.addEventListener("pointermove", (e) => {
    const d = orderDrag;
    if (!d || d.item !== item) return;
    const moved = (list.axis === "x" ? e.clientX : e.clientY) - d.start;   // how far the mouse has moved
    if (!d.moved) {
      if (Math.abs(moved) < DRAG_START_PX) return;  // not yet: maybe it's just a click
      d.moved = true;
      item.classList.add("lifted");                 // the grabbed item sits on top
      document.getElementById(list.holder).classList.add("sorting");   // the others can slide
    }
    dragItemTo(moved);
  });

  item.addEventListener("pointerup", () => endOrderDrag(item));
  item.addEventListener("pointercancel", () => endOrderDrag(item));
}

// A box's start (its left, or its top) and its size (width, or height),
// along the direction we're dragging in
function boxStart(box, axis) { return axis === "x" ? box.left : box.top; }
function boxSize(box, axis)  { return axis === "x" ? box.width : box.height; }

// The space between two items in the list
function listGap(boxes, axis) {
  return boxes.length > 1 ? boxStart(boxes[1], axis) - (boxStart(boxes[0], axis) + boxSize(boxes[0], axis)) : 0;
}

// While dragging: move the grabbed item with the mouse ("moved" pixels from
// where it started), and slide the items it has passed to fill its old spot.
function dragItemTo(moved) {
  const d = orderDrag, axis = d.list.axis;
  const box = d.boxes[d.from];
  const first = d.boxes[0], last = d.boxes[d.boxes.length - 1];
  const slide = axis === "x" ? "translateX" : "translateY";

  // Keep it inside the list (in 04 Make that means it can't pass the
  // background or the frame front, because they aren't in the list)
  moved = constrain(moved,
                    boxStart(first, axis) - boxStart(box, axis),
                    boxStart(last, axis) + boxSize(last, axis) - boxStart(box, axis) - boxSize(box, axis));
  d.item.style.transform = slide + "(" + moved + "px)";

  // Where would it land? Count the other items whose middle it has passed.
  const middle = boxStart(box, axis) + boxSize(box, axis) / 2 + moved;
  let to = 0;
  d.boxes.forEach((b, i) => {
    if (i !== d.from && boxStart(b, axis) + boxSize(b, axis) / 2 < middle) to++;
  });
  d.to = to;

  // Slide the items in between by the grabbed item's size (+ the gap),
  // toward the spot it left. Everything else stays put.
  const shift = boxSize(box, axis) + listGap(d.boxes, axis);
  d.items.forEach((el, i) => {
    if (i === d.from) return;
    let x = 0;
    if (d.from < to && i > d.from && i <= to) x = -shift;   // dragged right / down: they move left / up
    if (to < d.from && i >= to && i < d.from) x = shift;    // dragged left / up: they move right / down
    el.style.transform = x ? slide + "(" + x + "px)" : "";
  });
}

// Mouse button up: glide the item into its new spot, then really move the layer
function endOrderDrag(item) {
  const d = orderDrag;
  if (!d || d.item !== item) return;
  if (!d.moved) { orderDrag = null; return; }       // it was just a click: it works as usual
  item.dataset.justDragged = "yes";                 // (so the click that follows is ignored)

  // How far the new spot is from where it started: the sizes of the items it passed
  const axis = d.list.axis, gap = listGap(d.boxes, axis);
  let offset = 0;
  d.boxes.forEach((b, i) => {
    if (d.from < d.to && i > d.from && i <= d.to) offset += boxSize(b, axis) + gap;
    if (d.to < d.from && i >= d.to && i < d.from) offset -= boxSize(b, axis) + gap;
  });
  item.classList.remove("lifted");                  // let it glide (it has a transition again)
  item.style.transform = (axis === "x" ? "translateX" : "translateY") + "(" + offset + "px)";

  // When the glide is done, change the real order, then let the list redraw itself
  setTimeout(() => {
    const layerId = project.layers[d.from].id;
    document.getElementById(d.list.holder).classList.remove("sorting");
    orderDrag = null;
    moveLayer(d.from, d.to);                        // (does nothing if it landed where it started)
    d.list.done(layerId);
  }, SLIDE_MS);
}

// ---------------------------------------------------------------------
// SCENE BUILDER: changing shapes (add, delete, flip, duplicate, order, nudge)
// ---------------------------------------------------------------------
// Adds a shape to the current layer, near the middle, and selects it.
function addShape(type) {
  const layer = getLayer(currentLayerId);
  if (!layer || !allowedOn(layer, type)) return;   // (sky things only on the background, see shapes.js)
  saveForUndo();

  // Spread new shapes out a little so they don't land exactly on top of each other.
  // On the background they float up in the sky (there's no ground).
  const x = frameW() / 2 + ((layer.shapes.length % 5) - 2) * 40;

  layer.shapes.push({
    id: nextShapeId,
    type: type,
    x: x,
    y: isBackground(layer) ? frameH() * 0.3 : groundY(layer, x),   // used only if it's not on the ground
    scale: 1,
    angle: 0,
    flip: false,
    onGround: document.getElementById("snap-ground").checked && !isBackground(layer)
  });
  selectedIds = [nextShapeId];
  nextShapeId++;
  updateBuilderButtons();
}

// Deletes the selected shapes
function deleteSelected() {
  const layer = getLayer(currentLayerId);
  if (!layer || selectedIds.length === 0) return;
  saveForUndo();
  layer.shapes = layer.shapes.filter(s => !selectedIds.includes(s.id));
  // Anything that was stacked on a deleted shape falls to the ground
  for (const s of layer.shapes) {
    if (s.sitsOn !== undefined && !shapeSupport(layer, s)) delete s.sitsOn;
  }
  selectedIds = [];
  updateBuilderButtons();
}

// After copying shapes (duplicate or paste): a copy that sat on a shape that
// was copied TOO now sits on that shape's copy (copy a table with its books,
// and the copied books sit on the copied table).
// newIdFor = { old id: new id }. A copy whose support isn't on this layer
// (pasted onto another layer) stands on the ground instead.
function restackCopies(layer, copies, newIdFor) {
  for (const copy of copies) {
    if (copy.sitsOn === undefined) continue;
    if (newIdFor[copy.sitsOn] !== undefined) copy.sitsOn = newIdFor[copy.sitsOn];
    else if (!shapeSupport(layer, copy)) delete copy.sitsOn;
  }
}

// Mirrors the selected shapes, so they face the other way.
// The angle flips too, so a shape leaning right now leans left.
function flipSelected() {
  const shapes = getSelectedShapes();
  if (shapes.length === 0) return;
  saveForUndo();
  for (const s of shapes) {
    s.flip = !s.flip;
    s.angle = -(s.angle || 0);
  }
}

// Copies the selected shapes. The copies land a little to the right and
// become the new selection (so Ctrl+D again makes a row of them).
function duplicateSelected() {
  const layer = getLayer(currentLayerId);
  const shapes = getSelectedShapes();
  if (shapes.length === 0) return;
  saveForUndo();

  const copies = [];
  const newIdFor = {};
  for (const s of shapes) {
    // { ...s } copies every property of s; then we change the id and x
    const copy = { ...s, id: nextShapeId, x: constrain(s.x + DUPLICATE_OFFSET, 0, frameW()) };
    nextShapeId++;
    layer.shapes.push(copy);
    copies.push(copy);
    newIdFor[s.id] = copy.id;
  }
  restackCopies(layer, copies, newIdFor);
  selectedIds = copies.map(c => c.id);
  updateBuilderButtons();
}

// COPY / CUT / PASTE
// The "clipboard" here is our own list inside the page, not your computer's
// clipboard (that one only holds text and pictures, not Kept shapes).
// Because it's ours, you can copy on one layer and paste on another.
let clipboard = [];         // copies of the shapes you copied
let pasteCount = 0;         // how many times you've pasted since copying

// Ctrl+C: remember copies of the selected shapes
function copySelected() {
  const shapes = getSelectedShapes();
  if (shapes.length === 0) return;
  clipboard = shapes.map(s => ({ ...s }));   // { ...s } = a separate copy, so later edits don't change it
  pasteCount = 0;
}

// Ctrl+X: copy, then delete (Undo brings them back)
function cutSelected() {
  copySelected();
  deleteSelected();
  pasteCount = -1;          // so the first paste lands right where they were cut from
}

// Ctrl+V: add the copied shapes to the CURRENT layer.
// Each paste moves 30 units further right, so pastes don't hide on top of each other.
// Only shapes that belong on this layer are pasted (no sky things on a place,
// see allowedOn in shapes.js).
function pasteShapes() {
  const layer = getLayer(currentLayerId);
  if (!layer) return;
  const toPaste = clipboard.filter(s => allowedOn(layer, s.type));
  if (toPaste.length === 0) return;
  saveForUndo();
  pasteCount++;

  const copies = [];
  const newIdFor = {};
  for (const s of toPaste) {
    const copy = { ...s, id: nextShapeId, x: constrain(s.x + DUPLICATE_OFFSET * pasteCount, 0, frameW()) };
    // On the background, nothing stands on the ground or on other shapes
    if (isBackground(layer)) {
      copy.onGround = false;
      delete copy.sitsOn;
    }
    nextShapeId++;
    layer.shapes.push(copy);
    copies.push(copy);
    newIdFor[s.id] = copy.id;
  }
  restackCopies(layer, copies, newIdFor);
  selectedIds = copies.map(c => c.id);   // the pasted shapes become the selection
  updateBuilderButtons();
}

// Bring forward: each selected shape swaps places with the shape just above it.
// (The shapes list is in drawing order, so later in the list = on top.)
function bringForward() {
  const layer = getLayer(currentLayerId);
  if (selectedIds.length === 0) return;
  saveForUndo();
  const list = layer.shapes;
  for (let i = list.length - 2; i >= 0; i--) {         // walk from the top down
    if (selectedIds.includes(list[i].id) && !selectedIds.includes(list[i + 1].id)) {
      [list[i], list[i + 1]] = [list[i + 1], list[i]];  // swap the two
    }
  }
}

// Send back: each selected shape swaps places with the shape just below it
function sendBackward() {
  const layer = getLayer(currentLayerId);
  if (selectedIds.length === 0) return;
  saveForUndo();
  const list = layer.shapes;
  for (let i = 1; i < list.length; i++) {              // walk from the bottom up
    if (selectedIds.includes(list[i].id) && !selectedIds.includes(list[i - 1].id)) {
      [list[i], list[i - 1]] = [list[i - 1], list[i]];
    }
  }
}

// Arrow keys: move the selected shapes a little. dx, dy = -1, 0 or 1.
// Moving up or down takes a shape off the ground (tick "Snap to ground" to put it back).
function nudge(dx, dy, big) {
  const layer = getLayer(currentLayerId);
  const shapes = getSelectedShapes();
  if (shapes.length === 0) return;

  // Holding an arrow key repeats it many times a second. Count a quick run
  // of nudges as ONE step for Undo, instead of 40 tiny ones.
  if (millis() - lastNudgeTime > 600) saveForUndo();
  lastNudgeTime = millis();

  const step = big ? BIG_NUDGE : NUDGE;
  const followers = shapesStackedOn(layer, shapes);    // stacked shapes ride along left/right
  for (const s of shapes.concat(followers)) {
    s.x = constrain(s.x + dx * step, 0, frameW());
    if (dy !== 0 && !followers.includes(s)) {
      s.y = constrain(shapePivotY(layer, s) + dy * step, 0, frameH());
      s.onGround = false;
      delete s.sitsOn;                                 // moving up or down takes it off its stack too
    }
  }
}

// Selects every shape on this layer.
// (Named selectAllShapes, not selectAll, because p5 already has its own selectAll().)
function selectAllShapes() {
  selectedIds = getLayer(currentLayerId).shapes.map(s => s.id);
  updateBuilderButtons();
}

// Updates everything under the canvas: "Selected: Bench" (or "3 shapes"),
// and turns buttons on or off (no point in Delete when nothing is selected)
function updateBuilderButtons() {
  const shapes = getSelectedShapes();
  let label = "nothing";
  if (shapes.length === 1) label = SHAPES[shapes[0].type].label;
  if (shapes.length > 1) label = shapes.length + " shapes";
  document.getElementById("selected-name").textContent = label;

  for (const id of ["flip-shape", "duplicate-shape", "forward-shape", "backward-shape", "delete-shape"]) {
    document.getElementById(id).disabled = shapes.length === 0;
  }
  document.getElementById("undo-btn").disabled = undoStack.length === 0;
  document.getElementById("redo-btn").disabled = redoStack.length === 0;
}


// ---------------------------------------------------------------------
// SCENE BUILDER: finding things
// ---------------------------------------------------------------------
// Find a layer by its id. BACKGROUND_ID finds the background (it's edited
// like a layer in 02 Build, but it isn't in project.layers).
function getLayer(id) {
  if (id === BACKGROUND_ID) return project.background;
  return project.layers.find(l => l.id === id);
}

// Is this the background (not a place)?
function isBackground(layer) {
  return layer === project.background;
}

// All the selected shapes (in the current layer), in drawing order
function getSelectedShapes() {
  const layer = getLayer(currentLayerId);
  if (!layer) return [];
  return layer.shapes.filter(s => selectedIds.includes(s.id));
}

// The selected shape if exactly ONE is selected, otherwise null.
// (Resizing and turning only work on one shape at a time.)
function getSelectedShape() {
  const shapes = getSelectedShapes();
  return shapes.length === 1 ? shapes[0] : null;
}

// Short way to say "when this button is clicked, run this function"
function onClick(id, fn) {
  document.getElementById(id).addEventListener("click", fn);
}

// NOTE for piece 4 (SVG export): right now a shape's parts (like a tree's
// trunk and leaves) are separate polygons that overlap, and shapes overlap
// the ground. A laser cuts every line, so in a later stage those outlines
// should be MERGED into one outline per layer. That merging step goes in
// the export code, between "collect this layer's polygons" and "write the SVG".


// ---------------------------------------------------------------------
// SMALL HELPERS
// ---------------------------------------------------------------------

// Makes an HTML element with a class and (optionally) some text.
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// Makes a small square icon button (used for rename and delete).
function makeIconButton(svgIcon, label, onClick) {
  const btn = makeEl("button", "icon-btn");
  btn.type = "button";
  btn.innerHTML = svgIcon;
  btn.title = label;                                   // tooltip on hover
  btn.setAttribute("aria-label", label);               // read out by screen readers
  btn.addEventListener("click", onClick);
  return btn;
}

// Simple black line icons, drawn as tiny SVGs (so they stay black and white)
const ICON_PENCIL =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">' +
  '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';

const ICON_TRASH =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
  '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>';
