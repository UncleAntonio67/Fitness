const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");

function normalizePlans(plans) {
  if (!Array.isArray(plans) || plans.length === 0) {
    return [
      { id: 1, title: "腰椎稳定训练", type: "rehab", detail: "10分钟", completed: true },
      { id: 2, title: "自由泳训练", type: "swim", detail: "500米", completed: false }
    ];
  }
  return plans.map((p) => ({
    id: p.id || Date.now() + Math.random(),
    title: p.title || "未命名计划",
    type: p.type || "strength",
    detail: p.detail || "",
    completed: !!p.completed
  }));
}

function typeLabel(type) {
  if (type === "swim") return "泳";
  if (type === "rehab") return "康";
  return "力";
}

function exerciseOptionsFor(type, query) {
  const q = (query || "").trim();
  const keys = Object.keys(data.EXERCISE_LIBRARY);
  return keys
    .filter((k) => (data.EXERCISE_LIBRARY[k] && data.EXERCISE_LIBRARY[k].type === type))
    .filter((k) => (q ? k.includes(q) : true))
    .slice(0, 30);
}

function defaultRequirementFor(type) {
  if (type === "swim") return "500米";
  if (type === "rehab") return "10分钟";
  return "3组x12次";
}

Page({
  data: {
    themeVars: "",
    plans: [],

    showPlan: false,
    newPlanType: "strength",
    presets: data.PRESET_DATA.strength,
    newPlanName: "",
    newPlanDetail: "",
    exerciseQuery: "",
    exerciseOptions: [],

    showExercise: false,
    selectedExercise: null
  },

  onShow() {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({ themeVars: theme.themeVarsInline(key) });

    const auth = storage.safeGet("mygym_auth_v1");
    if (!auth || !auth.loggedIn) {
      wx.reLaunch({ url: "/pages/login/index" });
      return;
    }

    const plans = normalizePlans(storage.safeGet("mygym_plans_v1"));
    this.setData({ plans });

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 1 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  persistPlans(plans) {
    storage.safeSet(
      "mygym_plans_v1",
      plans.map((p) => ({
        id: p.id,
        title: p.title,
        type: p.type,
        detail: p.detail,
        completed: !!p.completed
      }))
    );
  },

  openPlanSheet() {
    this.setData({
      showPlan: true,
      newPlanType: "strength",
      presets: data.PRESET_DATA.strength,
      newPlanName: "",
      newPlanDetail: "",
      exerciseQuery: "",
      exerciseOptions: exerciseOptionsFor("strength", "")
    });
  },
  closePlanSheet() {
    this.setData({ showPlan: false });
  },
  setPlanType(e) {
    const t = e.currentTarget.dataset.type;
    const presets = data.PRESET_DATA[t] || [];
    this.setData({
      newPlanType: t,
      presets,
      exerciseOptions: exerciseOptionsFor(t, this.data.exerciseQuery || "")
    });
  },
  pickPreset(e) {
    const name = e.currentTarget.dataset.name;
    const detail = e.currentTarget.dataset.detail;
    const info = data.EXERCISE_LIBRARY[name];
    if (info && info.type) {
      const presets = data.PRESET_DATA[info.type] || [];
      this.setData({ newPlanType: info.type, presets, newPlanName: name, newPlanDetail: detail });
      return;
    }
    this.setData({ newPlanName: name, newPlanDetail: detail });
  },
  onPlanName(e) {
    this.setData({ newPlanName: e.detail.value });
  },
  onPlanDetail(e) {
    this.setData({ newPlanDetail: e.detail.value });
  },
  onExerciseQuery(e) {
    const v = e.detail.value;
    this.setData({
      exerciseQuery: v,
      exerciseOptions: exerciseOptionsFor(this.data.newPlanType, v)
    });
  },
  pickExercise(e) {
    const name = e.currentTarget.dataset.name;
    const info = data.EXERCISE_LIBRARY[name];
    if (!info) return;
    const nextType = info.type || this.data.newPlanType;
    const presets = data.PRESET_DATA[nextType] || [];
    this.setData({
      newPlanType: nextType,
      presets,
      newPlanName: name,
      newPlanDetail: this.data.newPlanDetail || defaultRequirementFor(nextType)
    });
  },
  savePlan() {
    const name = (this.data.newPlanName || "").trim();
    const detail = (this.data.newPlanDetail || "").trim();
    if (!name) {
      wx.showToast({ title: "请输入计划名称", icon: "none" });
      return;
    }
    if (!data.EXERCISE_LIBRARY[name]) {
      wx.showToast({ title: "请从动作库选择动作", icon: "none" });
      return;
    }
    const next = [
      ...this.data.plans,
      {
        id: Date.now(),
        title: name,
        type: data.EXERCISE_LIBRARY[name].type || this.data.newPlanType,
        detail: detail || defaultRequirementFor(this.data.newPlanType),
        completed: false,
        typeLabel: typeLabel(this.data.newPlanType)
      }
    ];
    this.setData({ plans: next, showPlan: false });
    this.persistPlans(next);
  },

  removePlan(e) {
    // Prevent parent tap from opening detail.
    if (e && e.stopPropagation) e.stopPropagation();
    const id = Number(e.currentTarget.dataset.id);
    const next = this.data.plans.filter((p) => p.id !== id);
    this.setData({ plans: next });
    this.persistPlans(next);
  },

  openExerciseByPlan(e) {
    const id = Number(e.currentTarget.dataset.id);
    const p = this.data.plans.find((x) => Number(x.id) === id);
    if (!p) return;
    const name = p.title;
    const requirement = p.detail;
    const detail = data.EXERCISE_LIBRARY[name];
    if (!detail) {
      this.setData({
        selectedExercise: {
          name,
          requirement,
          muscles: [],
          steps: ["暂无动作库信息，请在添加计划时从动作库选择对应动作"],
          tips: ["建议：优先使用预设/动作库，避免计划与动作库脱节"],
          type: p.type || "strength",
          typeLabel: typeLabel(p.type)
        },
        showExercise: true
      });
      return;
    }
    this.setData({
      selectedExercise: { name, requirement, ...detail, typeLabel: typeLabel(detail.type) },
      showExercise: true
    });
  },
  closeExercise() {
    this.setData({ showExercise: false, selectedExercise: null });
  }
});
