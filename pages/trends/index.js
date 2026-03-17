const theme = require("../../utils/theme");
const history = require("../../utils/history");
const cloudSync = require("../../utils/cloudSync");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function timeHm(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

Page({
  data: {
    themeVars: "",
    tab: "metrics",
    metrics: [],
    metricsView: [],
    calories: [],
    caloriesView: [],
    workouts: [],
    workoutsView: [],
    workoutStreakDays: 0
  },

  onLoad(query) {
    const tab = query && query.tab ? String(query.tab) : "metrics";
    const normalized = tab === "calories" ? "calories" : tab === "workouts" ? "workouts" : "metrics";
    this.setData({ tab: normalized });
  },

  onShow() {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({ themeVars: theme.themeVarsInline(key) });
    this.refresh();

    cloudSync
      .pullAll()
      .then((r) => {
        if (!r || !r.ok || !r.applied) return;
        if (r.applied.metrics || r.applied.calories || r.applied.workouts) {
          this.refresh();
        }
      })
      .catch(() => null);
  },

  setTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ tab });
  },

  refresh() {
    const metrics = history.getMetricsHistory().slice(-60).reverse();
    const metricsView = metrics.map((it) => ({
      ...it,
      time: timeHm(it.at)
    }));

    const calories = history.getDailyCaloriesHistory().slice(-60).reverse();
    const max = calories.reduce((m, it) => Math.max(m, Number(it.calories) || 0), 1);
    const caloriesView = calories.map((it) => ({
      ...it,
      barW: Math.max(2, Math.round(((Number(it.calories) || 0) / max) * 100))
    }));

    const workouts = history.getDailyWorkoutCheckins().slice(-90).reverse();
    const wMax = workouts.reduce((m, it) => Math.max(m, (it && it.doneIds && it.doneIds.length) || 0), 1);
    const workoutsView = workouts.map((it) => {
      const done = (it && it.doneIds && it.doneIds.length) || 0;
      return {
        ...it,
        doneCount: done,
        barW: Math.max(2, Math.round((done / wMax) * 100))
      };
    });
    const workoutStreakDays = history.getWorkoutStreakDays({ date: history.todayYmd() });

    this.setData({ metrics, metricsView, calories, caloriesView, workouts, workoutsView, workoutStreakDays });
  }
});
