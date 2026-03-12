const theme = require("../../utils/theme");
const history = require("../../utils/history");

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
    caloriesView: []
  },

  onLoad(query) {
    const tab = query && query.tab ? String(query.tab) : "metrics";
    this.setData({ tab: tab === "calories" ? "calories" : "metrics" });
  },

  onShow() {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({ themeVars: theme.themeVarsInline(key) });
    this.refresh();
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

    this.setData({ metrics, metricsView, calories, caloriesView });
  }
});

