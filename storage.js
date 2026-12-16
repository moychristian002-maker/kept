// =====================================================================
// KEPT — Autosave
// storage.js — keeps your work safe when the page reloads.
//
// WHY: everything you make lives in the page's memory. Reloading the page
// (or Live Server reloading it after a code change) would wipe it.
//
// WHERE IT'S KEPT: IndexedDB, a small database built into every browser.
// - It stays on YOUR computer, in THIS browser. Nothing is uploaded.
// - We use IndexedDB instead of localStorage because photos are big:
//   localStorage only holds about 5 MB, IndexedDB has room for photos.
// - Each browser keeps its own copy. Work saved in Chrome won't show up in
//   VS Code's Simple Browser, and Live Server (127.0.0.1) and GitHub Pages
//   count as two different websites, so they don't share either.
//
// WHAT'S KEPT, in two "stores" (like two tables):
// - "project": the project data (places, notes, shapes, settings), the id
//   counters, and which step and layer were open. Saved as text (JSON).
// - "photos": each photo FILE, under its id. The blob: links in
//   project.photos stop working after a reload, so when the page loads we
//   make fresh links from these saved files.
//
// HOW: every 2 seconds autosave() checks whether anything changed since the
// last save, and saves if it did. Checking on a timer means the rest of the
// code doesn't need a "save" line inside every single function.
//
// BACKUP FILES: "Download backup" saves the whole gift (photos included) as
// one .json file on your computer. "Open backup" loads one back in. Use it
// to keep a safe copy, or to move a gift to another browser.
// =====================================================================


// ---------------------------------------------------------------------
// SETTINGS AND STATE
// ---------------------------------------------------------------------
const DB_NAME = "kept";          // the database's name in this browser
const DB_VERSION = 1;            // bump this if the stores ever change
const AUTOSAVE_MS = 2000;        // check for changes every 2 seconds

let db = null;                   // the open database. null = couldn't open it
                                 // (the app still works, it just can't save)
let lastSaved = "";              // the data as text from the last save, to spot changes
let restored = false;            // true once saved work has been loaded back in.
                                 // We never save before that, or the example places
                                 // would overwrite your real saved work.
let giftIsSaved = false;         // true once there's a gift saved in this browser
                                 // (the landing page's buttons change with it, landing.js)


// ---------------------------------------------------------------------
// START (called once, at the end of setup() in sketch.js)
// ---------------------------------------------------------------------
async function startAutosave() {
  // The buttons in the top bar
  document.getElementById("start-over").addEventListener("click", startOver);
  document.getElementById("download-backup").addEventListener("click", downloadBackup);

  // "Open backup" clicks a hidden file picker; picking a file loads it
  const backupInput = document.getElementById("backup-input");
  document.getElementById("open-backup").addEventListener("click", () => {
    backupInput.value = "";                             // so picking the same file twice still works
    backupInput.click();
  });
  backupInput.addEventListener("change", () => {
    if (backupInput.files.length > 0) openBackupFile(backupInput.files[0]);
  });

  try {
    db = await openDatabase();
    const saved = await dbGet("project", "current");   // your last save, if there is one
    if (saved) await restoreSaved(saved);
    giftIsSaved = !!saved;
  } catch (err) {
    // For example in a private window, or if the browser blocks storage
    console.warn("Kept: couldn't use the browser's storage, so work won't be saved.", err);
    db = null;
  }

  restored = true;
  lastSaved = saveData();        // what's on screen now counts as "already saved"
  showSaveStatus(db ? "Saved in this browser" : "Not saving (browser storage is off)");
  renderLanding();               // "Continue your gift" if one was found (landing.js)

  setInterval(autosave, AUTOSAVE_MS);
}


// ---------------------------------------------------------------------
// SAVING
// ---------------------------------------------------------------------
// Everything we save, as one piece of text.
// Photos are saved WITHOUT their blob: link (it won't work after a reload).
function saveData() {
  const projectCopy = {
    ...project,                                         // every property of the project...
    photos: project.photos.map(p => ({ id: p.id, name: p.name }))   // ...but photos without links
  };
  return JSON.stringify({
    project: projectCopy,
    nextId: nextId,
    nextPhotoId: nextPhotoId,
    nextShapeId: nextShapeId,
    step: currentStep(),                                // which step was open
    layerId: currentLayerId                             // which layer tab was open
  });
}

// Runs every 2 seconds: save, but only if something changed
async function autosave() {
  if (!db || !restored) return;
  const data = saveData();
  if (data === lastSaved) return;                       // nothing new to save
  lastSaved = data;

  try {
    await dbPut("project", "current", data);
    giftIsSaved = true;
    showSaveStatus("Saved in this browser");
  } catch (err) {
    console.warn("Kept: autosave failed.", err);
    showSaveStatus("Couldn't save!");
  }
}

// Photo files are saved the moment they're added (called from addPhotoFiles in sketch.js)
function savePhotoFile(id, file) {
  if (!db) return;
  dbPut("photos", id, file).catch(err => console.warn("Kept: couldn't save photo " + file.name, err));
}

// ...and deleted when a photo is removed (called from removePhoto in sketch.js)
function deletePhotoFile(id) {
  if (!db) return;
  dbDelete("photos", id).catch(err => console.warn("Kept: couldn't delete a saved photo", err));
}

// The little "Saved in this browser" text in the top bar
function showSaveStatus(text) {
  document.getElementById("save-status").textContent = text;
}

// Which step is showing: "collect", "build", "fit" or "make"
function currentStep() {
  const open = document.querySelector(".step:not([hidden])");
  return open ? open.id.replace("step-", "") : "collect";
}


// ---------------------------------------------------------------------
// LOADING YOUR WORK BACK
// ---------------------------------------------------------------------
// Loads the autosaved work (text from the "project" store) back in,
// with each photo's file from the "photos" store
async function restoreSaved(text) {
  const saved = JSON.parse(text);
  const files = {};
  for (const p of saved.project.photos) {
    files[p.id] = await dbGet("photos", p.id);
  }
  loadIntoApp(saved, files);
}

// Puts saved data into the app, replacing whatever is open.
// Used by both autosave (above) and "Open backup" (below).
// files = { photoId: the photo's file }. Photos without a file are left out.
function loadIntoApp(saved, files) {
  // Photos: make a fresh link for each photo file
  const photos = [];
  for (const p of saved.project.photos || []) {
    if (files[p.id]) photos.push({ id: p.id, name: p.name, url: URL.createObjectURL(files[p.id]) });
  }

  // Put the saved project in place of the current one
  project = { ...saved.project, photos: photos };

  // Older save files have no background: give them an empty one
  project.background = { id: BACKGROUND_ID, name: "Background", photos: [], ...(project.background || {}) };
  project.background.shapes = project.background.shapes || [];

  // Take any missing photos off the places too
  const photoIds = photos.map(p => p.id);
  for (const layer of project.layers) {
    layer.photos = (layer.photos || []).filter(id => photoIds.includes(id));
  }

  // The id counters, so new places / photos / shapes never reuse an old id.
  // (If a file doesn't have them, work them out: one more than the biggest id used.)
  const biggest = (ids) => Math.max(0, ...ids);
  nextId      = saved.nextId      || biggest(project.layers.map(l => l.id)) + 1;
  nextPhotoId = saved.nextPhotoId || biggest(photos.map(p => p.id)) + 1;
  nextShapeId = saved.nextShapeId || biggest(project.layers.concat(project.background).flatMap(l => l.shapes.map(s => s.id))) + 1;

  // Same hills as before
  noiseSeed(project.seed);

  // Start fresh: nothing selected, no undo steps from the old gift
  selectedIds = [];
  undoStack = [];
  redoStack = [];

  // Redraw the Collect page with the loaded data
  document.getElementById("friend-name").value = project.friend || "";
  renderPhotos();
  renderPlaces();

  // Go to the step and layer that were open (or stay on Collect)
  currentLayerId = saved.layerId || null;
  const step = (saved.step && project.layers.length >= MIN_PLACES) ? saved.step : "collect";
  showStep(step);
}


// ---------------------------------------------------------------------
// BACKUP FILES
// ---------------------------------------------------------------------
// "Download backup": the whole gift as one .json file, photos included.
// Each photo goes INSIDE the file as text (a "data URL"), so the file is
// complete on its own. (That's also why it can be a few MB with photos.)
async function downloadBackup() {
  const data = JSON.parse(saveData());
  data.kept = 1;                                        // a label: "this is a Kept backup"

  for (const p of data.project.photos) {
    const photo = getPhoto(p.id);
    const blob = await (await fetch(photo.url)).blob(); // the photo's file, from its link
    p.data = await fileToDataURL(blob);
  }

  // Make the file and "click" a download link for it
  const file = new Blob([JSON.stringify(data)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  const who = (project.friend || "gift").replace(/[^a-z0-9]+/gi, "-");   // safe for a file name
  link.download = "kept-" + who + "-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// "Open backup": loads a backup file, replacing the gift that's open now
async function openBackupFile(file) {
  let saved;
  try {
    saved = JSON.parse(await file.text());
  } catch (err) {
    alert("That file couldn't be read. Is it a Kept backup (.json)?");
    return;
  }
  if (!saved.project || !Array.isArray(saved.project.layers)) {
    alert("That file isn't a Kept backup.");
    return;
  }
  const ok = confirm("Open this backup? It replaces the gift that's open now.");
  if (!ok) return;

  // Turn the photos inside the file back into files, and save them for autosave
  if (db) await dbClear("photos");
  const files = {};
  for (const p of saved.project.photos || []) {
    if (!p.data) continue;                              // a backup without this photo inside
    files[p.id] = await (await fetch(p.data)).blob();
    if (db) await dbPut("photos", p.id, files[p.id]);
  }
  for (const p of project.photos) URL.revokeObjectURL(p.url);   // free the old photos' links

  loadIntoApp(saved, files);
  lastSaved = "";                                       // force a save right now
  await autosave();

  const missing = (saved.project.photos || []).filter(p => !p.data).map(p => p.name);
  if (missing.length > 0) {
    alert("Backup opened. These photos weren't inside the backup, so add them again in 01 Collect:\n\n" + missing.join("\n"));
  }
  // Opened from the landing page ("Open a saved gift"): go into the app
  if (landingIsOpen()) leaveLanding();
}

// Reads a file as a data URL (the file's bytes written out as text)
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}


// ---------------------------------------------------------------------
// START OVER
// ---------------------------------------------------------------------
// Deletes everything saved in this browser and reloads the page fresh.
async function startOver() {
  const ok = confirm("Start a new gift? This deletes all the places, shapes and photos saved in this browser. It can't be undone.");
  if (!ok) return;
  sessionStorage.removeItem(IN_APP_KEY);                // after the reload: the landing page (landing.js)
  eraseGift();
}

// Deletes the gift saved in this browser and reloads the page fresh.
// (Also used by "Start a new gift" on the landing page.)
async function eraseGift() {
  restored = false;                                     // stop autosave from saving again
  if (db) {
    await dbClear("project");
    await dbClear("photos");
  }
  location.reload();
}


// ---------------------------------------------------------------------
// INDEXEDDB HELPERS
// ---------------------------------------------------------------------
// IndexedDB is old and reports results through "onsuccess" callbacks.
// These helpers wrap each job in a Promise, so the code above can just
// say "await dbGet(...)" and read like normal step-by-step code.

// Opens (or, the first time, creates) the database with its two stores
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {                   // first time only: make the stores
      request.result.createObjectStore("project");
      request.result.createObjectStore("photos");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Runs one job on a store. mode = "readonly" (just reading) or "readwrite".
function dbJob(storeName, mode, job) {
  return new Promise((resolve, reject) => {
    const store = db.transaction(storeName, mode).objectStore(storeName);
    const request = job(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function dbGet(storeName, key)        { return dbJob(storeName, "readonly",  s => s.get(key)); }
function dbPut(storeName, key, value) { return dbJob(storeName, "readwrite", s => s.put(value, key)); }
function dbDelete(storeName, key)     { return dbJob(storeName, "readwrite", s => s.delete(key)); }
function dbClear(storeName)           { return dbJob(storeName, "readwrite", s => s.clear()); }
