const storage = require("./storage");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function nowTs() {
  return Date.now();
}

function parseYmd(ymd) {
  const s = String(ymd || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  // Local time (mini program uses local timezone).
  return new Date(y, mo - 1, d);
}

function ymdFromDate(date) {
  const d = date instanceof Date ? date : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDaysYmd(ymd, deltaDays) {
  const d = parseYmd(ymd);
  if (!d) return todayYmd();
  d.setDate(d.getDate() + (Number(deltaDays) || 0));
  return ymdFromDate(d);
}

function loadArray(key) {
  const v = storage.safeGet(key);
  return Array.isArray(v) ? v : [];
}

function recordMetrics({ weight, fat, at }) {
  const w = Number(weight);
  const f = Number(fat);
  if (!Number.isFinite(w) || w <= 0) return false;
  if (!Number.isFinite(f) || f < 0 || f > 80) return false;

  const key = "mygym_metrics_history_v1";
  const list = loadArray(key);
  const entry = {
    at: typeof at === "number" ? at : nowTs(),
    date: todayYmd(),
    weight: Number(w.toFixed(1)),
    fat: Number(f.toFixed(1))
  };

  // Avoid spamming: if last entry is within 2 minutes, replace it.
  const last = list.length ? list[list.length - 1] : null;
  if (last && typeof last.at === "number" && entry.at - last.at < 2 * 60 * 1000) {
    list[list.length - 1] = entry;
  } else {
    list.push(entry);
  }

  storage.safeSet(key, list.slice(-200));
  return true;
}

function getMetricsHistory() {
  const key = "mygym_metrics_history_v1";
  const list = loadArray(key);
  return list.slice().sort((a, b) => Number(a.at) - Number(b.at));
}

function upsertDailyCalories({ date, calories }) {
  const key = "mygym_calorie_history_v1";
  const d = (date || todayYmd()).trim();
  const c = Math.max(0, Math.round(Number(calories) || 0));
  const list = loadArray(key);
  const idx = list.findIndex((it) => it && it.date === d);
  const entry = { date: d, calories: c, at: nowTs() };
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  storage.safeSet(key, list.slice(-400));
}

function getDailyCaloriesHistory() {
  const key = "mygym_calorie_history_v1";
  const list = loadArray(key);
  return list
    .slice()
    .filter((it) => it && typeof it.date === "string")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// Workout check-ins (daily)
function normalizeDoneIds(ids) {
  if (!Array.isArray(ids)) return [];
  const next = [];
  const seen = new Set();
  for (const x of ids) {
    const n = Number(x);
    if (!Number.isFinite(n)) continue;
    const id = Math.floor(n);
    if (!id) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(id);
    if (next.length >= 200) break;
  }
  return next;
}

function upsertDailyWorkoutCheckin({ date, doneIds, at }) {
  const key = "mygym_workout_checkins_v1";
  const d = (date || todayYmd()).trim();
  const entry = { date: d, doneIds: normalizeDoneIds(doneIds), at: typeof at === "number" ? at : nowTs() };
  const list = loadArray(key);
  const idx = list.findIndex((it) => it && it.date === d);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  storage.safeSet(key, list.slice(-400));
  return entry;
}

function getDailyWorkoutCheckins() {
  const key = "mygym_workout_checkins_v1";
  const list = loadArray(key);
  return list
    .slice()
    .filter((it) => it && typeof it.date === "string")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function getWorkoutDoneIds(date) {
  const d = (date || todayYmd()).trim();
  const list = getDailyWorkoutCheckins();
  const it = list.find((x) => x && x.date === d);
  return normalizeDoneIds(it && it.doneIds);
}

function setWorkoutDoneIds(date, doneIds) {
  return upsertDailyWorkoutCheckin({ date, doneIds, at: nowTs() });
}

function toggleWorkoutDoneId({ date, id }) {
  const d = (date || todayYmd()).trim();
  const n = Math.floor(Number(id));
  if (!Number.isFinite(n) || !n) return getWorkoutDoneIds(d);
  const cur = getWorkoutDoneIds(d);
  const has = cur.includes(n);
  const next = has ? cur.filter((x) => x !== n) : [...cur, n];
  setWorkoutDoneIds(d, next);
  return normalizeDoneIds(next);
}

function getWorkoutStreakDays({ date } = {}) {
  const start = (date || todayYmd()).trim();
  const list = getDailyWorkoutCheckins();
  const map = new Map();
  for (const it of list) {
    if (!it || typeof it.date !== "string") continue;
    const ids = normalizeDoneIds(it.doneIds);
    map.set(it.date, ids);
  }

  let streak = 0;
  let cur = start;
  for (let i = 0; i < 366; i++) {
    const ids = map.get(cur) || [];
    if (!ids.length) break;
    streak += 1;
    cur = addDaysYmd(cur, -1);
  }
  return streak;
}

module.exports = {
  todayYmd,
  addDaysYmd,
  recordMetrics,
  getMetricsHistory,
  upsertDailyCalories,
  getDailyCaloriesHistory,
  upsertDailyWorkoutCheckin,
  getDailyWorkoutCheckins,
  getWorkoutDoneIds,
  setWorkoutDoneIds,
  toggleWorkoutDoneId,
  getWorkoutStreakDays
};
