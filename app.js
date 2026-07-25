"use strict";

/* ---------- Utilities ---------- */
const todayStr = () => new Date().toISOString().slice(0, 10);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

/* ---------- Theme ---------- */
(function initTheme() {
  const saved = localStorage.getItem("ff-theme") ||
    (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = saved;
  updateThemeIcon();
})();

function updateThemeIcon() {
  const btn = $("#themeToggle");
  btn.textContent = document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙";
}

$("#themeToggle").addEventListener("click", () => {
  const cur = document.documentElement.dataset.theme;
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("ff-theme", next);
  updateThemeIcon();
});

/* ---------- Motivational quotes ---------- */
const QUOTES = [
  "Ich habe nicht aufgehört zu trainieren, ich mache nur eine sehr lange Pause zwischen den Sätzen. Wie seit gestern.",
  "Mein Body ist noch nicht \"Summer Ready\", aber definitiv \"Couch Ready\".",
  "Muskelkater ist nur meine Art zu sagen: \"Ich war wirklich da.\"",
  "Beine trainieren? Ich dachte, Treppensteigen zählt als Cardio.",
  "Ich bin keine Sportskanone – höchstens eine Sport-Wasserpistole.",
  "Squats, weil \"ich hab einfach dicke Klamotten an\" auf Dauer nicht überzeugt.",
  "Heute schon geatmet? Dann kannst du auch Box Breathing.",
  "Rom wurde nicht an einem Tag erbaut, aber dein Rücken kann heute schon mal anfangen.",
  "Ich trainiere nicht für den Sommer, ich trainiere gegen die Treppe im vierten Stock.",
  "Cardio ist mein zweiter Vorname. Mein erster ist \"Bitte-nicht\".",
  "Ich habe einen Trainingsplan. Ob ich ihm folge, steht auf einem anderen Blatt.",
  "Personal Record heute: im Ausreden-Erfinden. Aber okay, auch bei den Kniebeugen.",
  "Mein Puls sagt Marathon, meine Beine sagen Taxi.",
  "Ich renne nicht vor Problemen weg, ich mach nur mein Lauftraining.",
  "Matte ausgerollt = 80 % der Arbeit erledigt. Wissenschaftlich fundiert. Von mir.",
  "Gains kommen und gehen, Muskelkater bleibt für immer. Also mindestens drei Tage.",
  "Ich hab nicht aufgegeben, ich mache nur strategische Pausen. Ganz viele.",
  "Sixpack? Ich hab ein Keg. Aber ein trainiertes.",
  "Wer rastet, der rostet. Wer joggt, der hustet. Ich mach trotzdem beides.",
];

function newQuote() {
  $("#quoteText").textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
}
newQuote();
$("#quoteShuffle").addEventListener("click", newQuote);

/* ---------- Main tab switching ---------- */
$$(".tabbtn").forEach(btn => {
  btn.addEventListener("click", () => {
    $$(".tabbtn").forEach(b => b.classList.remove("active"));
    $$(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    $(`#tab-${btn.dataset.tab}`).classList.add("active");
  });
});

/* ---------- Custom exercise names (user can rename any exercise) ---------- */
const CUSTOM_KEY = "ff-custom-exercises";
const customNames = loadJSON(CUSTOM_KEY, {});
function saveCustomNames() { saveJSON(CUSTOM_KEY, customNames); }
function getCustomName(key, fallback) { return customNames[key]?.name || fallback; }
function getCustomTerm(key, fallback) { return customNames[key]?.term || fallback; }

/* ---------- Image fetching (Wikimedia Commons, cached offline as dataURL) ---------- */
const IMAGE_CACHE_KEY = "ff-images";
const imageCache = loadJSON(IMAGE_CACHE_KEY, {});

function promptRename(key, imageCacheId, currentName, onDone) {
  const input = prompt("Übung umbenennen:", currentName);
  if (input === null) return;
  const trimmed = input.trim();
  if (!trimmed || trimmed === currentName) return;
  customNames[key] = { name: trimmed, term: trimmed };
  saveCustomNames();
  delete imageCache[imageCacheId];
  saveJSON(IMAGE_CACHE_KEY, imageCache);
  onDone();
}

function buildNameRow(name, onEdit) {
  const row = document.createElement("div");
  row.className = "ex-name-row";
  const p = document.createElement("p");
  p.className = "ex-name";
  p.textContent = name;
  const btn = document.createElement("button");
  btn.className = "edit-btn";
  btn.type = "button";
  btn.setAttribute("aria-label", "Übung umbenennen");
  btn.textContent = "✏️";
  btn.addEventListener("click", onEdit);
  row.append(p, btn);
  return row;
}

function svgPlaceholder(emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><rect width="56" height="56" rx="14" fill="var(--surface-2, #EFE3D3)"/><text x="28" y="35" font-size="24" text-anchor="middle">${emoji}</text></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

async function fetchCommonsImage(term) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=1&gsrsearch=${encodeURIComponent("filetype:bitmap " + term)}&prop=imageinfo&iiprop=url&iiurlwidth=200&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("commons http " + res.status);
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages) throw new Error("no pages");
  const page = Object.values(pages)[0];
  const thumb = page?.imageinfo?.[0]?.thumburl;
  if (!thumb) throw new Error("no thumb");
  return thumb;
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function getExerciseImage(id, term, emojiFallback, imgEl) {
  if (imageCache[id]) {
    imgEl.src = imageCache[id];
    return;
  }
  imgEl.src = svgPlaceholder(emojiFallback);
  try {
    const thumbUrl = await fetchCommonsImage(term);
    let finalSrc = thumbUrl;
    try {
      const blob = await fetch(thumbUrl).then(r => r.blob());
      finalSrc = await blobToDataURL(blob);
    } catch {
      /* CORS blocked the blob fetch — fall back to hotlinking the thumb URL directly */
    }
    imageCache[id] = finalSrc;
    saveJSON(IMAGE_CACHE_KEY, imageCache);
    imgEl.src = finalSrc;
  } catch {
    /* offline or no match — keep emoji placeholder */
  }
}

/* ---------- Daily reset helper ---------- */
function isNewDay(stateObj) {
  return stateObj.date !== todayStr();
}

/* =====================================================================
   TAB 1 — MORGENROUTINE
   ===================================================================== */
const MORNING_EXERCISES = [
  { id: "breathe", name: "Atemübung", sub: "Box Breathing · 5 Min", emoji: "🌬️", term: "meditation breathing", isBreathing: true },
  { id: "catcow", name: "Cat-Cow", sub: "Mobilisation", emoji: "🐈", term: "cat cow yoga pose" },
  { id: "downdog", name: "Downward Dog", sub: "Dehnung", emoji: "🧘", term: "downward dog yoga pose" },
  { id: "hipflexor", name: "Hip Flexor Stretch", sub: "Dehnung", emoji: "🤸", term: "hip flexor stretch" },
  { id: "pigeon", name: "Pigeon Pose", sub: "Dehnung", emoji: "🕊️", term: "pigeon pose yoga" },
  { id: "quadstretch", name: "Quad Stretch", sub: "Dehnung", emoji: "🦵", term: "quadriceps stretch standing" },
  { id: "glutebridge", name: "Glute Bridges", sub: "Aktivierung", emoji: "🍑", term: "glute bridge exercise" },
  { id: "monsterwalk", name: "Monster Walks", sub: "Aktivierung", emoji: "🚶", term: "resistance band lateral walk exercise" },
  { id: "clamshell", name: "Clamshells", sub: "Aktivierung", emoji: "🐚", term: "clamshell exercise glute" },
  { id: "balance", name: "Balance", sub: "Stabilisation", emoji: "⚖️", term: "single leg balance exercise" },
];

let morningState = loadJSON("ff-morning", { date: todayStr(), items: {} });
if (isNewDay(morningState)) morningState = { date: todayStr(), items: {} };
function saveMorning() { saveJSON("ff-morning", morningState); }

function getMorningItem(id) {
  if (!morningState.items[id]) morningState.items[id] = { checked: false, seconds: 0, running: false, startedAt: null };
  return morningState.items[id];
}

const morningTimers = {}; // id -> interval handle (for running stopwatch UI refresh)

function fmtMMSS(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function renderMorning() {
  const list = $("#morning-list");
  list.innerHTML = "";

  MORNING_EXERCISES.forEach(ex => {
    if (ex.isBreathing) {
      list.appendChild(renderBreathingCard(ex));
      return;
    }
    const item = getMorningItem(ex.id);
    const nameKey = `m-${ex.id}`;
    const name = getCustomName(nameKey, ex.name);
    const term = getCustomTerm(nameKey, ex.term);

    const card = document.createElement("div");
    card.className = "card ex-card" + (item.checked ? " done" : "");

    const img = document.createElement("img");
    img.className = "ex-img";
    img.alt = name;
    getExerciseImage(ex.id, term, ex.emoji, img);

    const body = document.createElement("div");
    body.className = "ex-body";
    body.appendChild(buildNameRow(name, () => promptRename(nameKey, ex.id, name, renderMorning)));
    const sub = document.createElement("p");
    sub.className = "ex-sub";
    sub.textContent = ex.sub;
    body.appendChild(sub);

    const actions = document.createElement("div");
    actions.className = "ex-actions";

    const stopwatch = document.createElement("span");
    stopwatch.className = "stopwatch";
    stopwatch.textContent = fmtMMSS(item.seconds);

    const startBtn = document.createElement("button");
    startBtn.className = "mini-btn" + (item.running ? " active" : "");
    startBtn.textContent = item.running ? "⏸" : "▶";
    startBtn.addEventListener("click", () => toggleStopwatch(ex.id));

    const checkbox = document.createElement("div");
    checkbox.className = "checkbox" + (item.checked ? " checked" : "");
    checkbox.textContent = "✓";
    checkbox.addEventListener("click", () => {
      item.checked = !item.checked;
      saveMorning();
      renderMorning();
    });

    actions.append(stopwatch, startBtn, checkbox);
    card.append(img, body, actions);
    list.appendChild(card);
  });
}

function toggleStopwatch(id) {
  const item = getMorningItem(id);
  if (item.running) {
    // stop
    const elapsed = (Date.now() - item.startedAt) / 1000;
    item.seconds += elapsed;
    item.running = false;
    item.startedAt = null;
    item.checked = true;
    clearInterval(morningTimers[id]);
    delete morningTimers[id];
    saveMorning();
    renderMorning();
  } else {
    item.running = true;
    item.startedAt = Date.now();
    saveMorning();
    renderMorning();
    morningTimers[id] = setInterval(() => {
      const swEls = $$(".ex-card .stopwatch", $("#morning-list"));
      const idx = MORNING_EXERCISES.filter(e => !e.isBreathing).findIndex(e => e.id === id);
      if (idx >= 0 && swEls[idx]) {
        const liveElapsed = item.seconds + (Date.now() - item.startedAt) / 1000;
        swEls[idx].textContent = fmtMMSS(liveElapsed);
      }
    }, 1000);
  }
}

/* Breathing exercise: 5 min box breathing (4-4-4-4) */
const BREATH_TOTAL = 5 * 60;
const PHASES = [
  { label: "Einatmen", dur: 4, scale: 1.15 },
  { label: "Halten", dur: 4, scale: 1.15 },
  { label: "Ausatmen", dur: 4, scale: 0.85 },
  { label: "Halten", dur: 4, scale: 0.85 },
];
let breathTimer = null;
let breathRemaining = BREATH_TOTAL;
let breathPhaseIdx = 0;
let breathPhaseElapsed = 0;
let breathRunning = false;

function renderBreathingCard(ex) {
  const item = getMorningItem(ex.id);
  const card = document.createElement("div");
  card.className = "card breathe-card";
  if (item.checked && !breathRunning) breathRemaining = 0;

  card.innerHTML = `
    <div class="breathe-ring" id="breatheRing">
      <span class="breathe-phase" id="breathePhase">${item.checked ? "Fertig ✓" : "Bereit"}</span>
      <span class="breathe-timer" id="breatheTimer">${fmtMMSS(item.checked ? 0 : breathRemaining)}</span>
    </div>
    <div class="breathe-controls">
      <button class="primary-btn" id="breatheToggle">${breathRunning ? "Pause" : (item.checked ? "Neu starten" : "Start")}</button>
      <button class="ghost-btn" id="breatheReset">Reset</button>
    </div>
  `;

  card.querySelector("#breatheToggle").addEventListener("click", () => {
    if (item.checked && !breathRunning) {
      item.checked = false;
      breathRemaining = BREATH_TOTAL;
      breathPhaseIdx = 0;
      breathPhaseElapsed = 0;
      saveMorning();
    }
    breathRunning ? pauseBreathing() : startBreathing(ex.id);
  });
  card.querySelector("#breatheReset").addEventListener("click", () => {
    pauseBreathing();
    breathRemaining = BREATH_TOTAL;
    breathPhaseIdx = 0;
    breathPhaseElapsed = 0;
    item.checked = false;
    saveMorning();
    renderMorning();
  });

  return card;
}

function startBreathing(id) {
  breathRunning = true;
  updateBreathUI();
  breathTimer = setInterval(() => {
    breathRemaining -= 1;
    breathPhaseElapsed += 1;
    if (breathPhaseElapsed >= PHASES[breathPhaseIdx].dur) {
      breathPhaseIdx = (breathPhaseIdx + 1) % PHASES.length;
      breathPhaseElapsed = 0;
    }
    if (breathRemaining <= 0) {
      clearInterval(breathTimer);
      breathRunning = false;
      const item = getMorningItem(id);
      item.checked = true;
      item.seconds = BREATH_TOTAL;
      saveMorning();
      renderMorning();
      return;
    }
    updateBreathUI();
  }, 1000);
}

function pauseBreathing() {
  breathRunning = false;
  clearInterval(breathTimer);
  updateBreathUI();
  renderMorning();
}

function updateBreathUI() {
  const ring = $("#breatheRing");
  const phaseEl = $("#breathePhase");
  const timerEl = $("#breatheTimer");
  if (!ring) return;
  const phase = PHASES[breathPhaseIdx];
  phaseEl.textContent = phase.label;
  timerEl.textContent = fmtMMSS(breathRemaining);
  ring.style.transform = breathRunning ? `scale(${phase.scale})` : "scale(1)";
  const toggleBtn = $("#breatheToggle");
  if (toggleBtn) toggleBtn.textContent = breathRunning ? "Pause" : "Start";
}

/* =====================================================================
   TAB 2 — GYM
   ===================================================================== */
const GYM_DAYS = {
  mi: {
    label: "Oberkörper — Mittwoch",
    exercises: [
      { id: "bench", name: "Bankdrücken", emoji: "🏋️", term: "barbell bench press" },
      { id: "shoulderpress", name: "Schulterdrücken", emoji: "🏋️", term: "dumbbell shoulder press" },
      { id: "latpulldown", name: "Latzug", emoji: "💪", term: "lat pulldown machine" },
      { id: "lateralraise", name: "Seitheben", emoji: "💪", term: "dumbbell lateral raise" },
      { id: "tricepspushdown", name: "Trizeps Pushdown", emoji: "💪", term: "triceps pushdown cable" },
      { id: "bicepcurl", name: "Bizeps Curls", emoji: "💪", term: "dumbbell bicep curl" },
    ],
  },
  sa: {
    label: "Oberkörper — Samstag",
    exercises: [
      { id: "pullup", name: "Klimmzüge", emoji: "🧗", term: "pull up exercise bar" },
      { id: "row", name: "Rudern", emoji: "🚣", term: "seated cable row" },
      { id: "facepull", name: "Face Pulls", emoji: "💪", term: "face pull cable exercise" },
      { id: "incline", name: "Schrägbankdrücken", emoji: "🏋️", term: "incline bench press" },
      { id: "hammercurl", name: "Hammer Curls", emoji: "💪", term: "hammer curl dumbbell" },
      { id: "dips", name: "Trizeps Dips", emoji: "💪", term: "triceps dip exercise" },
    ],
  },
  so: {
    label: "Beine — Sonntag",
    exercises: [
      { id: "squat", name: "Kniebeugen", emoji: "🦵", term: "barbell back squat" },
      { id: "legpress", name: "Beinpresse", emoji: "🦵", term: "leg press machine" },
      { id: "lunge", name: "Ausfallschritte", emoji: "🦵", term: "walking lunge exercise" },
      { id: "legextension", name: "Beinstrecker", emoji: "🦵", term: "leg extension machine" },
      { id: "legcurl", name: "Beinbeuger", emoji: "🦵", term: "leg curl machine" },
      { id: "calfraise", name: "Wadenheben", emoji: "🦵", term: "calf raise exercise" },
    ],
  },
};

let gymState = loadJSON("ff-gym", { date: todayStr(), days: {} });
if (isNewDay(gymState)) gymState = { date: todayStr(), days: {} };
function saveGym() { saveJSON("ff-gym", gymState); }

function getGymExerciseState(dayKey, exId) {
  if (!gymState.days[dayKey]) gymState.days[dayKey] = {};
  if (!gymState.days[dayKey][exId]) {
    gymState.days[dayKey][exId] = { sets: [{ weight: "", reps: "" }, { weight: "", reps: "" }, { weight: "", reps: "" }] };
  }
  return gymState.days[dayKey][exId];
}

function isGymExerciseDone(state) {
  return state.sets.every(s => Number(s.weight) > 0 && Number(s.reps) > 0);
}

let activeGymDay = "mi";

$$(".subtab").forEach(btn => {
  btn.addEventListener("click", () => {
    $$(".subtab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeGymDay = btn.dataset.day;
    renderGym();
  });
});

function renderGym() {
  const list = $("#gym-list");
  list.innerHTML = "";
  const day = GYM_DAYS[activeGymDay];

  day.exercises.forEach(ex => {
    const state = getGymExerciseState(activeGymDay, ex.id);
    const done = isGymExerciseDone(state);

    const nameKey = `g-${activeGymDay}-${ex.id}`;
    const name = getCustomName(nameKey, ex.name);
    const term = getCustomTerm(nameKey, ex.term);

    const card = document.createElement("div");
    card.className = "card gym-ex";

    const head = document.createElement("div");
    head.className = "gym-ex-head";

    const img = document.createElement("img");
    img.className = "ex-img";
    img.alt = name;
    getExerciseImage(`gym-${ex.id}`, term, ex.emoji, img);

    const body = document.createElement("div");
    body.className = "ex-body";
    body.appendChild(buildNameRow(name, () => promptRename(nameKey, `gym-${ex.id}`, name, renderGym)));

    const checkbox = document.createElement("div");
    checkbox.className = "checkbox auto" + (done ? " checked" : "");
    checkbox.textContent = "✓";

    head.append(img, body, checkbox);

    const sets = document.createElement("div");
    sets.className = "sets";
    state.sets.forEach((set, i) => {
      const col = document.createElement("div");
      col.className = "set-col";
      col.innerHTML = `
        <span class="set-label">Satz ${i + 1}</span>
        <div class="set-inputs">
          <input type="number" inputmode="decimal" placeholder="kg" value="${set.weight}">
          <input type="number" inputmode="numeric" placeholder="Wdh" value="${set.reps}">
        </div>
      `;
      const [weightInput, repsInput] = col.querySelectorAll("input");
      weightInput.addEventListener("input", () => {
        set.weight = weightInput.value;
        saveGym();
        const nowDone = isGymExerciseDone(state);
        checkbox.classList.toggle("checked", nowDone);
      });
      repsInput.addEventListener("input", () => {
        set.reps = repsInput.value;
        saveGym();
        const nowDone = isGymExerciseDone(state);
        checkbox.classList.toggle("checked", nowDone);
      });
      sets.appendChild(col);
    });

    card.append(head, sets);
    list.appendChild(card);
  });
}

/* =====================================================================
   TAB 3 — LAUFEN
   ===================================================================== */
let runs = loadJSON("ff-runs", []);
function saveRuns() { saveJSON("ff-runs", runs); }

function computePace(distanceKm, durationMin) {
  if (!distanceKm || distanceKm <= 0 || !durationMin || durationMin <= 0) return null;
  const paceMin = durationMin / distanceKm;
  const min = Math.floor(paceMin);
  const sec = Math.round((paceMin - min) * 60);
  return `${min}:${String(sec).padStart(2, "0")} /km`;
}

function updatePaceDisplay() {
  const d = parseFloat($("#run-distance").value);
  const t = parseFloat($("#run-duration").value);
  const pace = computePace(d, t);
  $("#run-pace").textContent = pace || "–:–– /km";
}
$("#run-distance").addEventListener("input", updatePaceDisplay);
$("#run-duration").addEventListener("input", updatePaceDisplay);

$("#run-form").addEventListener("submit", e => {
  e.preventDefault();
  const distance = parseFloat($("#run-distance").value);
  const duration = parseFloat($("#run-duration").value);
  const hr = parseFloat($("#run-hr").value);
  if (!distance || !duration) return;
  runs.unshift({
    id: Date.now(),
    date: todayStr(),
    distance,
    duration,
    hr: hr || null,
    pace: computePace(distance, duration),
    checked: true,
  });
  saveRuns();
  e.target.reset();
  updatePaceDisplay();
  renderRuns();
});

function renderRuns() {
  const list = $("#run-list");
  list.innerHTML = "";
  if (runs.length === 0) {
    list.innerHTML = `<p class="empty-hint">Noch keine Läufe erfasst.</p>`;
    return;
  }
  runs.forEach(run => {
    const card = document.createElement("div");
    card.className = "card run-entry";

    const checkbox = document.createElement("div");
    checkbox.className = "checkbox" + (run.checked ? " checked" : "");
    checkbox.textContent = "✓";
    checkbox.addEventListener("click", () => {
      run.checked = !run.checked;
      saveRuns();
      renderRuns();
    });

    const body = document.createElement("div");
    body.className = "ex-body";
    const hrText = run.hr ? ` · ${run.hr} bpm` : "";
    body.innerHTML = `
      <span class="run-date">${formatDate(run.date)}</span>
      <span class="run-stats">${run.distance} km · ${run.duration} min · ${run.pace}${hrText}</span>
    `;

    const del = document.createElement("button");
    del.className = "run-del";
    del.textContent = "✕";
    del.addEventListener("click", () => {
      runs = runs.filter(r => r.id !== run.id);
      saveRuns();
      renderRuns();
    });

    card.append(checkbox, body, del);
    list.appendChild(card);
  });
}

function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
}

/* ---------- Init ---------- */
renderMorning();
renderGym();
renderRuns();
updatePaceDisplay();
