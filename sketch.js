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
//   - each layer has its own hills, made with Perlin noise()
//   - "snap to ground" and "show other layers"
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
//   - meaning: the optional "what it means" note (for the key card)
//   - shapes:  the shapes in this layer's scene (see SCENE BUILDER below)
//   - photos:  ids of the photos attached to this place, e.g. [1, 3]
// - photos: every photo you've added from your computer (see the PHOTOS section)
// - seed:   the "recipe number" for the hills. The same seed always makes
//           the same hills, so the project looks the same every time it opens.
//           (Piece 3 adds a "Regenerate" button that picks a new seed.)
let project = {
  frame: { w: 8, h: 10 },
  friend: "",
  seed: 2024,
  photos: [],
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
  noteLabel.innerHTML = "<span><strong>What it means</strong> · for the key card</span>";

  const note = document.createElement("textarea");
  note.className = "place-meaning";
  note.rows = 3;
  note.placeholder = "Optional. Why does this place matter to you two?";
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
// NOTE for later: blob: links only last while the tab is open. A future
// "Save project" button would need to turn each photo into data first
// (a "data URL"), or the photos would be missing when the project is loaded.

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
//      { id, type: "tree", x, y, scale, onGround }
//    x = the middle of its bottom edge, y = where its bottom edge is,
//    scale = 1 is normal size, 2 is twice as big.
//    onGround = true means "stick to the hills": its y is worked out from
//    the ground line every time, so it always sits on the hills, even if
//    the hills change later (piece 3's "Regenerate" button).

// ---------------------------------------------------------------------
// SCENE BUILDER: settings
// ---------------------------------------------------------------------
const UNITS_PER_INCH = 100;   // 100 units = 1 inch (the SVG export uses the same)
const OVERLAP = 6;            // shapes sink 6 units (0.06 in) into the ground,
                              // so when the layer is cut they stay attached to it
const MIN_SCALE = 0.25;       // smallest a shape can be resized to (1/4 size)
const MAX_SCALE = 5;          // biggest (5x)
const HANDLE_PX = 10;         // size of the square resize handles, in screen pixels

// ---------------------------------------------------------------------
// SCENE BUILDER: what's happening right now
// ---------------------------------------------------------------------
let currentLayerId = null;    // the id of the layer whose tab is open
let selectedShapeId = null;   // the id of the selected shape (null = nothing selected)
let nextShapeId = 1;          // the id the next new shape gets (only goes up, like nextId)
let viewScale = 0.5;          // how many screen pixels one unit takes up (changes with window size)
let drag = null;              // what the mouse is dragging: null, or { mode: "move" or "resize", ... }


// ---------------------------------------------------------------------
// SCENE BUILDER: setting up (runs once, from setup())
// ---------------------------------------------------------------------
function setupBuilder() {
  // Make the p5 canvas and put it inside <div id="canvas-holder"> on the Build page.
  // (Its real size gets set by fitCanvas() when you open the Build step.)
  const cnv = createCanvas(400, 500);
  cnv.parent("canvas-holder");

  // Only clicks ON the canvas start selecting / moving / resizing.
  // (p5's normal mousePressed() would also fire for clicks on buttons.)
  cnv.mousePressed(canvasPressed);

  // Use our saved seed, so the hills come out the same every time
  noiseSeed(project.seed);

  // One button per starter shape in the side panel
  buildShapeButtons();

  // Buttons and checkboxes under the canvas
  document.getElementById("delete-shape").addEventListener("click", deleteSelectedShape);
  document.getElementById("next-fit").addEventListener("click", () => showStep("fit"));

  // Ticking "Snap to ground" drops the selected shape onto the hills
  document.getElementById("snap-ground").addEventListener("change", (e) => {
    const s = getSelectedShape();
    if (s && e.target.checked) s.onGround = true;
  });
}

// Makes the shape buttons (Tree, Bench, Hoop...) in the side panel.
// Each button's little picture is drawn from the shape's own points (shapeIconSVG in shapes.js).
function buildShapeButtons() {
  const grid = document.getElementById("shape-grid");
  for (const type of SHAPE_ORDER) {
    const btn = makeEl("button", "shape-btn");
    btn.type = "button";
    btn.innerHTML = shapeIconSVG(type) + "<span>" + SHAPES[type].label + "</span>";
    btn.title = "Add a " + SHAPES[type].label.toLowerCase();
    btn.addEventListener("click", () => addShape(type));
    grid.appendChild(btn);
  }
}

// Runs every time you open the Build step (called from showStep()).
function openBuilder() {
  // If no layer is open yet, or the open one was deleted, open the first layer
  if (!getLayer(currentLayerId)) {
    currentLayerId = project.layers[0].id;
    selectedShapeId = null;
  }
  renderLayerTabs();
  updateCanvasTitle();
  updateSelectedInfo();
  fitCanvas();
}


// ---------------------------------------------------------------------
// SCENE BUILDER: layer tabs (L1 The park, L2 The court...)
// ---------------------------------------------------------------------
function renderLayerTabs() {
  const tabs = document.getElementById("layer-tabs");
  tabs.innerHTML = "";

  project.layers.forEach((layer, index) => {
    const tab = makeEl("button", "tab");
    tab.type = "button";
    tab.innerHTML = '<span class="mono">L' + (index + 1) + "</span> ";
    tab.appendChild(document.createTextNode(layer.name));   // as text, so any name is safe
    if (layer.id === currentLayerId) tab.classList.add("active");
    tab.addEventListener("click", () => selectLayer(layer.id));
    tabs.appendChild(tab);
  });
}

// Switch the canvas to another layer
function selectLayer(id) {
  currentLayerId = id;
  selectedShapeId = null;     // a selected shape belongs to the old layer, so let go of it
  drag = null;
  renderLayerTabs();
  updateCanvasTitle();
  updateSelectedInfo();
}

// The heading above the canvas: "L1 · The park" and "8 × 10 in"
function updateCanvasTitle() {
  const layer = getLayer(currentLayerId);
  const index = project.layers.indexOf(layer);
  document.getElementById("canvas-title").textContent = "L" + (index + 1) + " · " + layer.name;
  document.getElementById("canvas-size").textContent = project.frame.w + " × " + project.frame.h + " in";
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
// SCENE BUILDER: the ground (hills made with Perlin noise)
// ---------------------------------------------------------------------
// Gives the height of the ground (its y, in units) at position x on a layer.
//
// noise() is p5's Perlin noise: it gives a random number between 0 and 1,
// but SMOOTH random. Numbers next to each other are close together, so as
// x moves along, the value rises and falls gently, like hills.
//
// Layers further back sit higher in the frame and get taller hills. Layers
// in front sit lower with gentler hills. That way each layer peeks out
// above the one in front of it, like the proposal's shadowbox.
function groundY(layer, x) {
  const index = project.layers.indexOf(layer);
  const count = project.layers.length;

  // depth: 0 = the back layer (L1), 1 = the front layer (the last one)
  const depth = count > 1 ? index / (count - 1) : 1;

  // lerp(a, b, t) blends from a to b: t = 0 gives a, t = 1 gives b
  const baseY      = frameH() * lerp(0.55, 0.85, depth);  // how far down the frame the ground sits
  const hillHeight = frameH() * lerp(0.10, 0.03, depth);  // how tall the hills are

  // x * 0.004 = how stretched the hills are (smaller number = wider, smoother hills).
  // layer.id * 100 = each layer reads a different "row" of noise, so every
  // layer gets its own hills, and they don't change when layers are renamed.
  const n = noise(x * 0.004, layer.id * 100);

  // n is 0..1, so (n - 0.5) * 2 is -1..1: the ground goes above and below baseY
  return baseY + (n - 0.5) * 2 * hillHeight;
}


// ---------------------------------------------------------------------
// SCENE BUILDER: where a shape is
// ---------------------------------------------------------------------
// The y of a shape's bottom edge.
// - Shapes on the ground: find the LOWEST point of the ground under the
//   shape's whole width, and put the bottom there (plus OVERLAP).
//   Using the lowest point means no corner of the shape floats above a dip
//   in the hills. Every part of its bottom is buried a little in the ground.
// - Shapes NOT on the ground: just use the y we saved.
function shapeBottom(layer, s) {
  if (!s.onGround) return s.y;

  const b = SHAPES[s.type].bounds;
  const left  = s.x + b.minX * s.scale;
  const right = s.x + b.maxX * s.scale;

  let lowest = groundY(layer, right);
  for (let x = left; x < right; x += 5) {              // check every 5 units across
    lowest = Math.max(lowest, groundY(layer, x));      // bigger y = lower on the screen
  }
  return lowest + OVERLAP;
}

// The box around a shape on the canvas (in units): left, right, top, bottom.
// Used for clicking on shapes and drawing the dashed selection box.
function shapeBox(layer, s) {
  const b = SHAPES[s.type].bounds;
  const bottom = shapeBottom(layer, s);
  return {
    left:   s.x + b.minX * s.scale,
    right:  s.x + b.maxX * s.scale,
    top:    bottom + b.minY * s.scale,                 // minY is negative, so this is above the bottom
    bottom: bottom + b.maxY * s.scale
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

  background(255);

  // From here on, draw in UNITS. scale() turns units into screen pixels.
  push();
  scale(viewScale);

  // "Show other layers": the other layers are drawn faintly ("ghosts"),
  // so you can see how this layer lines up with them
  const showOthers = document.getElementById("show-others").checked;
  const ghost = Number(document.getElementById("ghost-amount").value);    // 0..60 (%)
  const ghostColor = color(0, (ghost / 100) * 255);                      // black, see-through
  const here = project.layers.indexOf(layer);

  // 1. Ghosts of the layers BEHIND this one (lower L numbers), drawn first
  if (showOthers) {
    for (let i = 0; i < here; i++) drawLayer(project.layers[i], ghostColor);
  }

  // 2. This layer, solid black
  drawLayer(layer, color(17));

  // 3. Ghosts of the layers IN FRONT of this one, drawn on top, the way
  //    they'll sit in front of it in the real shadowbox
  if (showOthers) {
    for (let i = here + 1; i < project.layers.length; i++) drawLayer(project.layers[i], ghostColor);
  }

  // 4. The dashed box + resize handles around the selected shape
  drawSelection(layer);

  pop();

  // 5. The frame's edge (in screen pixels, so it's always a thin line)
  noFill();
  stroke(17);
  strokeWeight(1);
  rect(0.5, 0.5, width - 1, height - 1);

  updateCursor(layer);
}

// Draws one layer: its ground (hills) and all its shapes, in one color.
function drawLayer(layer, fillColor) {
  noStroke();
  fill(fillColor);

  // The ground: walk along the hills from left to right, then close the
  // shape along the bottom of the frame
  beginShape();
  vertex(0, frameH());
  for (let x = 0; x <= frameW(); x += 10) {
    vertex(x, groundY(layer, x));
  }
  vertex(frameW(), groundY(layer, frameW()));
  vertex(frameW(), frameH());
  endShape(CLOSE);

  // The shapes, in the order they were added (later ones on top)
  for (const s of layer.shapes) {
    drawShape(layer, s);
  }
}

// Draws one shape: move to its bottom-middle point, scale it, then draw
// each of its polygons (from shapes.js)
function drawShape(layer, s) {
  push();
  translate(s.x, shapeBottom(layer, s));
  scale(s.scale);
  for (const poly of SHAPES[s.type].polys) {
    beginShape();
    for (const [x, y] of poly) vertex(x, y);
    endShape(CLOSE);
  }
  pop();
}

// The dashed selection box, plus a square resize handle on each top corner
function drawSelection(layer) {
  const s = getSelectedShape();
  if (!s) return;
  const box = shapeBox(layer, s);

  noFill();
  stroke(0);
  strokeWeight(1 / viewScale);                         // 1 screen pixel wide, at any zoom
  drawingContext.setLineDash([5 / viewScale, 4 / viewScale]);   // dashes (plain canvas feature)
  rect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  drawingContext.setLineDash([]);                      // back to solid lines

  // The two handles you drag to resize
  const h = HANDLE_PX / viewScale;
  fill(255);
  rectMode(CENTER);
  rect(box.left, box.top, h, h);
  rect(box.right, box.top, h, h);
  rectMode(CORNER);
}

// Changes the mouse pointer to show what a click would do
function updateCursor(layer) {
  const overCanvas = mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
  if (!overCanvas) return;

  const p = mouseInUnits();
  const s = getSelectedShape();
  if ((drag && drag.mode === "resize") || (s && onHandle(layer, s, p))) cursor("nesw-resize");
  else if (drag || shapeAt(layer, p)) cursor(MOVE);
  else cursor(ARROW);
}


// ---------------------------------------------------------------------
// SCENE BUILDER: mouse (select, move, resize)
// ---------------------------------------------------------------------
// Is point p (in units) on one of the selected shape's resize handles?
function onHandle(layer, s, p) {
  const box = shapeBox(layer, s);
  const r = HANDLE_PX / viewScale;                     // a little bigger than the drawn square: easier to grab
  const nearTop = Math.abs(p.y - box.top) <= r;
  return nearTop && (Math.abs(p.x - box.left) <= r || Math.abs(p.x - box.right) <= r);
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
  const selected = getSelectedShape();

  // 1. On a resize handle? Start resizing
  if (selected && onHandle(layer, selected, p)) {
    // Remember where the bottom is right now: resizing grows the shape UP from there
    drag = { mode: "resize", shape: selected, bottom: shapeBottom(layer, selected) };
    return;
  }

  // 2. On a shape? Select it and start moving it
  const hit = shapeAt(layer, p);
  if (hit) {
    selectedShapeId = hit.id;
    hit.y = shapeBottom(layer, hit);                   // save where it is now, in case it leaves the ground
    // dx, dy = where on the shape you grabbed it, so it doesn't jump to the mouse
    drag = { mode: "move", shape: hit, dx: p.x - hit.x, dy: p.y - hit.y };
  } else {
    // 3. On empty space: let go of the selected shape
    selectedShapeId = null;
  }
  updateSelectedInfo();
}

// p5 calls this while the mouse moves with the button held down
function mouseDragged() {
  if (!drag) return;                                   // not dragging anything of ours
  const layer = getLayer(currentLayerId);
  const p = mouseInUnits();
  const s = drag.shape;

  if (drag.mode === "move") {
    // Left/right always follows the mouse (but stays inside the frame)
    s.x = constrain(p.x - drag.dx, 0, frameW());

    if (document.getElementById("snap-ground").checked) {
      s.onGround = true;                               // up/down comes from the hills
    } else {
      s.onGround = false;                              // up/down follows the mouse
      s.y = constrain(p.y - drag.dy, 0, frameH());
    }
  } else {
    // RESIZE, keeping proportions. Work out how big the shape must be for
    // its corner to reach the mouse, by width and by height, and use the
    // bigger one. The bottom-middle point stays put.
    const b = SHAPES[s.type].bounds;
    const halfWidth = Math.max(-b.minX, b.maxX);       // middle to the widest side
    const height = -b.minY;                            // bottom to top

    const byWidth  = Math.abs(p.x - s.x) / halfWidth;
    const byHeight = (drag.bottom - p.y) / height;
    s.scale = constrain(Math.max(byWidth, byHeight), MIN_SCALE, MAX_SCALE);
  }
}

// p5 calls this when the mouse button comes up: stop dragging
function mouseReleased() {
  drag = null;
}

// p5 calls this when a key is pressed. Delete or Backspace removes the
// selected shape (but not while you're typing in a text box).
function keyPressed() {
  if (document.getElementById("step-build").hidden) return;
  const typing = document.activeElement.matches("input[type=text], textarea");
  if (!typing && selectedShapeId && (keyCode === DELETE || keyCode === BACKSPACE)) {
    deleteSelectedShape();
    return false;                                      // stop Backspace doing anything else
  }
}


// ---------------------------------------------------------------------
// SCENE BUILDER: add and delete shapes
// ---------------------------------------------------------------------
// Adds a shape to the current layer, near the middle, and selects it.
function addShape(type) {
  const layer = getLayer(currentLayerId);
  if (!layer) return;

  // Spread new shapes out a little so they don't land exactly on top of each other
  const x = frameW() / 2 + ((layer.shapes.length % 5) - 2) * 40;
  const onGround = document.getElementById("snap-ground").checked;

  layer.shapes.push({
    id: nextShapeId,
    type: type,
    x: x,
    y: groundY(layer, x),                              // used only if it's not on the ground
    scale: 1,
    onGround: onGround
  });
  selectedShapeId = nextShapeId;
  nextShapeId++;
  updateSelectedInfo();
}

// Deletes the selected shape from the current layer
function deleteSelectedShape() {
  const layer = getLayer(currentLayerId);
  if (!layer || !selectedShapeId) return;
  layer.shapes = layer.shapes.filter(s => s.id !== selectedShapeId);
  selectedShapeId = null;
  updateSelectedInfo();
}

// "Selected: Bench" under the canvas, and the Delete button on/off
function updateSelectedInfo() {
  const s = getSelectedShape();
  document.getElementById("selected-name").textContent = s ? SHAPES[s.type].label : "nothing";
  document.getElementById("delete-shape").disabled = !s;
}


// ---------------------------------------------------------------------
// SCENE BUILDER: finding things
// ---------------------------------------------------------------------
// Find a layer by its id
function getLayer(id) {
  return project.layers.find(l => l.id === id);
}

// The selected shape (in the current layer), or null
function getSelectedShape() {
  const layer = getLayer(currentLayerId);
  if (!layer || !selectedShapeId) return null;
  return layer.shapes.find(s => s.id === selectedShapeId) || null;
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
