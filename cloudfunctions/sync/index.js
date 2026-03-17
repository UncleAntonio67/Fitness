const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();

function capArray(arr, maxLen) {
  if (!Array.isArray(arr)) return [];
  if (arr.length <= maxLen) return arr;
  return arr.slice(arr.length - maxLen);
}

function asObject(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}

async function getDoc(collection, id) {
  try {
    const r = await db.collection(collection).doc(id).get();
    return r && r.data ? r.data : null;
  } catch (e) {
    // Not found throws in some cases; treat as null.
    return null;
  }
}

async function setDoc(collection, id, data) {
  const cleaned = {};
  const raw = data && typeof data === "object" ? data : {};
  for (const k of Object.keys(raw)) {
    if (raw[k] !== undefined) cleaned[k] = raw[k];
  }
  const payload = { ...cleaned, updatedAt: Date.now() };
  await db.collection(collection).doc(id).set({ data: payload });
  return payload;
}

exports.main = async (event) => {
  const ctx = cloud.getWXContext();
  const openid = ctx && ctx.OPENID;
  const action = String((event && event.action) || "pull").trim().toLowerCase();

  if (!openid) {
    return { ok: false, error: { code: "NO_OPENID", message: "Missing OPENID." } };
  }

  try {
    if (action === "pull") {
      const [state, plans, diet, workouts, metrics, calories, courseVideos] = await Promise.all([
        getDoc("mygym_state_v1", openid),
        getDoc("mygym_plans_v1", openid),
        getDoc("mygym_diet_v1", openid),
        getDoc("mygym_workout_checkins_v1", openid),
        getDoc("mygym_metrics_history_v1", openid),
        getDoc("mygym_calorie_history_v1", openid),
        getDoc("mygym_course_videos_v1", openid)
      ]);

      return {
        ok: true,
        data: {
          state,
          plans,
          diet,
          workouts,
          metrics,
          calories,
          courseVideos
        }
      };
    }

    if (action === "push") {
      const payload = asObject(event && event.data) || {};
      const out = {};

      if (payload.state) {
        const s = asObject(payload.state) || {};
        const userProfile = asObject(s.userProfile) || undefined;
        const bodyMetrics = asObject(s.bodyMetrics) || undefined;
        const settings = asObject(s.settings) || undefined;
        const nutritionTargets = asObject(s.nutritionTargets) || undefined;
        const fitnessGoals = asObject(s.fitnessGoals) || undefined;
        out.state = await setDoc("mygym_state_v1", openid, {
          userProfile,
          bodyMetrics,
          settings,
          nutritionTargets,
          fitnessGoals,
          version: 1
        });
      }

      if (payload.plans) {
        const list = capArray(payload.plans, 200);
        out.plans = await setDoc("mygym_plans_v1", openid, { plans: list, version: 1 });
      }

      if (payload.diet) {
        const list = capArray(payload.diet, 600);
        out.diet = await setDoc("mygym_diet_v1", openid, { logs: list, version: 1 });
      }

      if (payload.workouts) {
        const list = capArray(payload.workouts, 450);
        out.workouts = await setDoc("mygym_workout_checkins_v1", openid, { list, version: 1 });
      }

      if (payload.metrics) {
        const list = capArray(payload.metrics, 220);
        out.metrics = await setDoc("mygym_metrics_history_v1", openid, { list, version: 1 });
      }

      if (payload.calories) {
        const list = capArray(payload.calories, 450);
        out.calories = await setDoc("mygym_calorie_history_v1", openid, { list, version: 1 });
      }

      if (payload.courseVideos) {
        const map = asObject(payload.courseVideos) || {};
        out.courseVideos = await setDoc("mygym_course_videos_v1", openid, { map, version: 1 });
      }
      return { ok: true, data: out };
    }

    return { ok: false, error: { code: "BAD_ACTION", message: `Unknown action: ${action}` } };
  } catch (e) {
    return {
      ok: false,
      error: { code: (e && e.code) || "ERROR", message: (e && e.message) || String(e || "Error") }
    };
  }
};
