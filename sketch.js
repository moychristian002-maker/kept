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
let project = {
  frame: { w: 8, h: 10 },
  friend: "",
  layers: [
    // Two example places (same as the wireframe) so you can see the
    // "add at least 3" rule right away. You can delete them.
    { id: 1, name: "The park",  meaning: "We go to the park every day after school.", shapes: [] },
    { id: 2, name: "The court", meaning: "Teammates on the basketball team.",         shapes: [] }
  ]
};

// The id the NEXT new place will get. It only ever goes up, so ids never repeat,
// even after deleting places.
let nextId = 3;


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

  // Draw the place cards for the first time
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
    shapes: []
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

  card.append(head, noteLabel);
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
