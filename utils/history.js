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

module.exports = {
  todayYmd,
  recordMetrics,
  getMetricsHistory,
  upsertDailyCalories,
  getDailyCaloriesHistory
};

