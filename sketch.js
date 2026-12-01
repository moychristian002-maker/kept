// =====================================================================
// KEPT — Prototype (Stage 1)
// sketch.js — all the app's code lives here.
//
// PIECE 1 (this file so far): the PLACES LIST
//   - add, rename and delete places
//   - minimum 3, maximum 5 places
//   - each place = one layer of the shadowbox
//   - each place has a name + an optional "what it means" note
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
//   - shapes:  the shapes in this layer's scene (empty until piece 2)
//   - photos:  ids of the photos attached to this place, e.g. [1, 3]
// - photos: every photo you've added from your computer (see the PHOTOS section)
let project = {
  frame: { w: 8, h: 10 },
  friend: "",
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
// p5 calls setup() once when the page loads. Piece 1 is all HTML (no drawing),
// so we tell p5 not to make a canvas yet. The scene canvas comes in piece 2.
function setup() {
  noCanvas();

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
}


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
