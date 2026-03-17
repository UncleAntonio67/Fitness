const storage = require("./storage");

function ensureCloudInited() {
  if (!wx.cloud || typeof wx.cloud.init !== "function") {
    const err = new Error("Cloud not available.");
    err.code = "NO_CLOUD";
    throw err;
  }
  if (!wx.cloud.__mygym_inited) {
    wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
    wx.cloud.__mygym_inited = true;
  }
}

function getMeta() {
  const meta = storage.safeGet("mygym_sync_meta_v1");
  return meta && typeof meta === "object" ? meta : {};
}

function setMeta(next) {
  storage.safeSet("mygym_sync_meta_v1", next && typeof next === "object" ? next : {});
}

function applyStateToApp() {
  try {
    const app = getApp();
    if (!app || !app.globalData) return;
    const persisted = storage.safeGet("mygym_state_v1");
    if (!persisted || typeof persisted !== "object") return;
    if (persisted.userProfile) app.globalData.userProfile = persisted.userProfile;
    if (persisted.bodyMetrics) app.globalData.bodyMetrics = persisted.bodyMetrics;
    if (persisted.settings) app.globalData.settings = persisted.settings;
    if (persisted.nutritionTargets) app.globalData.nutritionTargets = persisted.nutritionTargets;
    if (persisted.fitnessGoals) app.globalData.fitnessGoals = persisted.fitnessGoals;
  } catch (e) {
    // ignore
  }
}

function isNewer(remoteUpdatedAt, localUpdatedAt) {
  const r = Number(remoteUpdatedAt) || 0;
  const l = Number(localUpdatedAt) || 0;
  return r > l;
}

let inflightPull = null;

async function pullAll({ force } = {}) {
  try {
    ensureCloudInited();
  } catch (e) {
    return { ok: false, error: e, applied: {} };
  }

  const now = Date.now();
  if (!force && wx.cloud.__mygym_last_pull && now - wx.cloud.__mygym_last_pull < 12 * 1000) {
    return { ok: true, skipped: true, applied: {} };
  }

  if (inflightPull) return inflightPull;
  inflightPull = (async () => {
    try {
      const res = await wx.cloud.callFunction({ name: "sync", data: { action: "pull" } });
      const result = res && res.result;
      if (!result || !result.ok) {
        const err = new Error((result && result.error && result.error.message) || "Sync pull failed.");
        err.code = (result && result.error && result.error.code) || "SYNC_PULL_FAILED";
        throw err;
      }

      wx.cloud.__mygym_last_pull = now;

      const meta = getMeta();
      const data = (result && result.data) || {};
      const applied = {};

      // state
      if (data.state && isNewer(data.state.updatedAt, meta.stateUpdatedAt)) {
        const s = data.state;
        storage.safeSet("mygym_state_v1", {
          userProfile: s.userProfile,
          bodyMetrics: s.bodyMetrics,
          settings: s.settings,
          nutritionTargets: s.nutritionTargets,
          fitnessGoals: s.fitnessGoals
        });
        meta.stateUpdatedAt = s.updatedAt || now;
        applied.state = true;
        applyStateToApp();
      }

      // plans
      if (data.plans && isNewer(data.plans.updatedAt, meta.plansUpdatedAt)) {
        const p = data.plans;
        storage.safeSet("mygym_plans_v1", Array.isArray(p.plans) ? p.plans : []);
        meta.plansUpdatedAt = p.updatedAt || now;
        applied.plans = true;
      }

      // diet
      if (data.diet && isNewer(data.diet.updatedAt, meta.dietUpdatedAt)) {
        const d = data.diet;
        storage.safeSet("mygym_diet_v1", Array.isArray(d.logs) ? d.logs : []);
        meta.dietUpdatedAt = d.updatedAt || now;
        applied.diet = true;
      }

      // workouts
      if (data.workouts && isNewer(data.workouts.updatedAt, meta.workoutsUpdatedAt)) {
        const w = data.workouts;
        storage.safeSet("mygym_workout_checkins_v1", Array.isArray(w.list) ? w.list : []);
        meta.workoutsUpdatedAt = w.updatedAt || now;
        applied.workouts = true;
      }

      // metrics
      if (data.metrics && isNewer(data.metrics.updatedAt, meta.metricsUpdatedAt)) {
        const m = data.metrics;
        storage.safeSet("mygym_metrics_history_v1", Array.isArray(m.list) ? m.list : []);
        meta.metricsUpdatedAt = m.updatedAt || now;
        applied.metrics = true;
      }

      // calories
      if (data.calories && isNewer(data.calories.updatedAt, meta.caloriesUpdatedAt)) {
        const c = data.calories;
        storage.safeSet("mygym_calorie_history_v1", Array.isArray(c.list) ? c.list : []);
        meta.caloriesUpdatedAt = c.updatedAt || now;
        applied.calories = true;
      }

      // course videos
      if (data.courseVideos && isNewer(data.courseVideos.updatedAt, meta.courseVideosUpdatedAt)) {
        const cv = data.courseVideos;
        const map = (cv && cv.map && typeof cv.map === "object") ? cv.map : {};
        storage.safeSet("mygym_course_videos_v1", map);
        meta.courseVideosUpdatedAt = cv.updatedAt || now;
        applied.courseVideos = true;
      }
      setMeta(meta);
      return { ok: true, applied };
    } finally {
      inflightPull = null;
    }
  })();

  return inflightPull;
}

async function pushPartial(data, { metaKey, metaField } = {}) {
  try {
    ensureCloudInited();
  } catch (e) {
    return { ok: false, error: e };
  }

  const payload = data && typeof data === "object" ? data : {};
  if (!Object.keys(payload).length) return { ok: true, skipped: true };

  const res = await wx.cloud.callFunction({ name: "sync", data: { action: "push", data: payload } });
  const result = res && res.result;
  if (!result || !result.ok) {
    const err = new Error((result && result.error && result.error.message) || "Sync push failed.");
    err.code = (result && result.error && result.error.code) || "SYNC_PUSH_FAILED";
    throw err;
  }

  // optimistic meta bump (client-side)
  if (metaField) {
    const meta = getMeta();
    meta[metaField] = Date.now();
    setMeta(meta);
  }

  return { ok: true, result: result.data || {} };
}

function pushState({ userProfile, bodyMetrics, settings, nutritionTargets, fitnessGoals }) {
  return pushPartial(
    { state: { userProfile, bodyMetrics, settings, nutritionTargets, fitnessGoals } },
    { metaField: "stateUpdatedAt" }
  ).catch(() => null);
}

function pushPlans(plans) {
  return pushPartial({ plans: Array.isArray(plans) ? plans : [] }, { metaField: "plansUpdatedAt" }).catch(() => null);
}

function pushDiet(logs) {
  return pushPartial({ diet: Array.isArray(logs) ? logs : [] }, { metaField: "dietUpdatedAt" }).catch(() => null);
}

function pushWorkouts(list) {
  return pushPartial(
    { workouts: Array.isArray(list) ? list : [] },
    { metaField: "workoutsUpdatedAt" }
  ).catch(() => null);
}

function pushMetrics(list) {
  return pushPartial(
    { metrics: Array.isArray(list) ? list : [] },
    { metaField: "metricsUpdatedAt" }
  ).catch(() => null);
}

function pushCalories(list) {
  return pushPartial(
    { calories: Array.isArray(list) ? list : [] },
    { metaField: "caloriesUpdatedAt" }
  ).catch(() => null);
}


function pushCourseVideos(map) {
  const obj = map && typeof map === "object" ? map : {};
  return pushPartial({ courseVideos: obj }, { metaField: "courseVideosUpdatedAt" }).catch(() => null);
}
module.exports = {
  pullAll,
  pushState,
  pushPlans,
  pushDiet,
  pushWorkouts,
  pushMetrics,
  pushCalories,
  pushCourseVideos
};
