const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");
const llm = require("../../utils/llm");
const cloudSync = require("../../utils/cloudSync");

function makeMonthData() {
  const arr = [];
  for (let i = 0; i < 31; i++) arr.push(Math.floor(Math.random() * 5));
  return arr;
}

Page({
  data: {
    themeVars: "",
    heroStyle: "",

    userProfile: { name: "Anton", avatar: "A", themeKey: "emerald" },
    settings: { reminderTime: "20:00", method: "通知+震动" },
    draftName: "",

    draftTargetCalories: "",
    draftWeeklyWorkouts: "",

    llmCfg: { baseUrl: "", model: "", apiKey: "" },
    showLlm: false,
    draftLlm: { baseUrl: "", model: "", apiKey: "" },

    statsView: "year",
    intensityColors: ["bg0", "bg1", "bg2", "bg3", "bg4"],
    yearData: [],
    monthData: [],
    weekLabels: ["M", "T", "W", "T", "F", "S", "S"],
    weekHeights: [120, 190, 90, 240, 160, 130, 252]
  },

  onShow() {
    const app = getApp();
    const auth = storage.safeGet("mygym_auth_v1");
    if (!auth || !auth.loggedIn) {
      wx.reLaunch({ url: "/pages/login/index" });
      return;
    }

    if (!this._didPullThisShow) {
      this._didPullThisShow = true;
      cloudSync
        .pullAll()
        .then((r) => {
          if (r && r.ok && r.applied && r.applied.state) {
            this.renderFromGlobal();
          }
        })
        .catch(() => null);
    }

    this.renderFromGlobal();

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 4 });
      const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  onHide() {
    this._didPullThisShow = false;
  },

  renderFromGlobal() {
    const app = getApp();
    const profile = app.globalData.userProfile || {};
    const key = profile.themeKey || "emerald";
    const t = theme.getTheme(key);
    const cfg = llm.getConfig();

    const targetCalories = String(((app.globalData.nutritionTargets || {}).calories) || 1800);
    const weeklyWorkouts = String(((app.globalData.fitnessGoals || {}).weeklyWorkouts) || 4);

    this.setData({
      userProfile: profile,
      settings: app.globalData.settings || this.data.settings,
      draftName: profile.name || "",
      draftTargetCalories: targetCalories,
      draftWeeklyWorkouts: weeklyWorkouts,
      llmCfg: { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey ? "******" : "" },
      draftLlm: { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey },
      themeVars: theme.themeVarsInline(key),
      heroStyle: `background: linear-gradient(135deg, ${t.primary}, ${t.primary2});`
    });

    if (!this.data.yearData || this.data.yearData.length === 0) {
      this.setData({ yearData: data.makeFakeYearData(), monthData: makeMonthData() });
    }
  },

  setView(e) {
    const v = e.currentTarget.dataset.v;
    this.setData({ statsView: v });
  },

  setTheme(e) {
    const key = theme.normalizeThemeKey(e.currentTarget.dataset.key);
    const app = getApp();
    app.globalData.userProfile = { ...app.globalData.userProfile, themeKey: key };
    app.persistCoreState();

    const t = theme.getTheme(key);
    this.setData({
      userProfile: app.globalData.userProfile,
      themeVars: theme.themeVarsInline(key),
      heroStyle: `background: linear-gradient(135deg, ${t.primary}, ${t.primary2});`
    });

    const tab = this.getTabBar && this.getTabBar();
    if (tab && typeof tab.syncTheme === "function") tab.syncTheme(key);
  },

  onTimePick(e) {
    const time = e.detail.value;
    const app = getApp();
    app.globalData.settings = { ...app.globalData.settings, reminderTime: time };
    app.persistCoreState();
    this.setData({ settings: app.globalData.settings });
  },

  onDraftName(e) {
    this.setData({ draftName: e.detail.value });
  },
  saveName() {
    const name = (this.data.draftName || "").trim();
    if (!name) {
      wx.showToast({ title: "昵称不能为空", icon: "none" });
      return;
    }
    const app = getApp();
    app.globalData.userProfile = { ...app.globalData.userProfile, name };
    app.persistCoreState();
    this.setData({ userProfile: app.globalData.userProfile });
  },

  onDraftTargetCalories(e) {
    this.setData({ draftTargetCalories: e.detail.value });
  },
  saveTargetCalories() {
    const calories = Math.max(0, Math.round(Number(this.data.draftTargetCalories) || 0)) || 1800;
    const app = getApp();
    app.globalData.nutritionTargets = { ...(app.globalData.nutritionTargets || {}), calories };
    app.persistCoreState();
    wx.showToast({ title: "已保存", icon: "success" });
  },

  onDraftWeeklyWorkouts(e) {
    this.setData({ draftWeeklyWorkouts: e.detail.value });
  },
  saveWeeklyWorkouts() {
    const n = Math.max(1, Math.min(7, Math.round(Number(this.data.draftWeeklyWorkouts) || 0))) || 4;
    const app = getApp();
    app.globalData.fitnessGoals = { ...(app.globalData.fitnessGoals || {}), weeklyWorkouts: n };
    app.persistCoreState();
    wx.showToast({ title: "已保存", icon: "success" });
  },

  cycleAvatar() {
    const pool = ["A", "B", "C", "D", "E", "F"];
    const cur = this.data.userProfile.avatar || "A";
    const idx = Math.max(0, pool.indexOf(cur));
    const next = pool[(idx + 1) % pool.length];
    const app = getApp();
    app.globalData.userProfile = { ...app.globalData.userProfile, avatar: next };
    app.persistCoreState();
    this.setData({ userProfile: app.globalData.userProfile });
  },

  openLlmSheet() {
    const cfg = llm.getConfig();
    this.setData({
      showLlm: true,
      draftLlm: { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey }
    });
  },
  closeLlmSheet() {
    this.setData({ showLlm: false });
  },
  onLlmBase(e) {
    this.setData({ "draftLlm.baseUrl": e.detail.value });
  },
  onLlmModel(e) {
    this.setData({ "draftLlm.model": e.detail.value });
  },
  onLlmKey(e) {
    this.setData({ "draftLlm.apiKey": e.detail.value });
  },
  saveLlm() {
    const next = llm.setConfig(this.data.draftLlm);
    this.setData({
      showLlm: false,
      llmCfg: { baseUrl: next.baseUrl, model: next.model, apiKey: next.apiKey ? "******" : "" }
    });
    wx.showToast({ title: "已保存", icon: "success" });
  },

  logout() {
    storage.safeRemove("mygym_auth_v1");
    wx.reLaunch({ url: "/pages/login/index" });
  }
});

