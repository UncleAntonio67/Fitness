const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");
const llm = require("../../utils/llm");
const history = require("../../utils/history");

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

function enrichPlanItem(p) {
  return { ...p, typeLabel: typeLabel(p.type) };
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
    userProfile: { name: "Anton", avatar: "🤖", themeKey: "emerald" },
    bodyMetrics: { weight: 70.8, fat: 20.2 },
    totalCalories: 0,
    plans: [],
    doneCount: 0,

    showMetrics: false,
    draftMetrics: { weight: 70.8, fat: 20.2 },

    showPlan: false,
    newPlanType: "strength",
    presets: data.PRESET_DATA.strength,
    newPlanName: "",
    newPlanDetail: "",
    exerciseQuery: "",
    exerciseOptions: [],

    showExercise: false,
    selectedExercise: null,
    canAddSelected: false,

    showScan: false,
    cameraOk: true,
    isAnalyzing: false
    ,
    scanText: ""
  },

  onShow() {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({
      userProfile: app.globalData.userProfile,
      bodyMetrics: app.globalData.bodyMetrics,
      themeVars: theme.themeVarsInline(key),
      draftMetrics: { ...app.globalData.bodyMetrics }
    });

    const auth = storage.safeGet("mygym_auth_v1");
    if (!auth || !auth.loggedIn) {
      wx.reLaunch({ url: "/pages/login/index" });
      return;
    }

    const plans = normalizePlans(storage.safeGet("mygym_plans_v1"));
    const diet = storage.safeGet("mygym_diet_v1");
    const dietLogs = Array.isArray(diet) ? diet : [];
    const totalCalories = dietLogs.reduce((acc, it) => acc + (Number(it.calories) || 0), 0);
    history.upsertDailyCalories({ date: history.todayYmd(), calories: totalCalories });

    const enriched = plans.map(enrichPlanItem);
    const doneCount = enriched.filter((p) => p.completed).length;
    this.setData({ plans: enriched, doneCount, totalCalories });

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 0 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }

    // best-effort check camera availability
    wx.getSystemInfo({
      success: (res) => {
        const ok = res && res.platform !== "devtools" ? true : true;
        this.setData({ cameraOk: ok });
      },
      fail: () => this.setData({ cameraOk: false })
    });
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

  toggleDone(e) {
    const id = Number(e.currentTarget.dataset.id);
    const next = this.data.plans.map((p) => (p.id === id ? { ...p, completed: !p.completed } : p));
    const enriched = next.map(enrichPlanItem);
    this.setData({ plans: enriched, doneCount: enriched.filter((p) => p.completed).length });
    this.persistPlans(enriched);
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
        showExercise: true,
        canAddSelected: false
      });
      return;
    }
    this.setData({
      selectedExercise: { name, requirement, ...detail, typeLabel: typeLabel(detail.type) },
      showExercise: true,
      canAddSelected: false
    });
  },

  closeExercise() {
    this.setData({ showExercise: false, selectedExercise: null, canAddSelected: false });
  },

  openMetrics() {
    this.setData({ showMetrics: true, draftMetrics: { ...this.data.bodyMetrics } });
  },
  closeMetrics() {
    this.setData({ showMetrics: false });
  },
  onDraftWeight(e) {
    this.setData({ "draftMetrics.weight": e.detail.value });
  },
  onDraftFat(e) {
    this.setData({ "draftMetrics.fat": e.detail.value });
  },
  saveMetrics() {
    const app = getApp();
    const weight = Number(this.data.draftMetrics.weight);
    const fat = Number(this.data.draftMetrics.fat);
    if (!Number.isFinite(weight) || weight <= 0) {
      wx.showToast({ title: "体重不合法", icon: "none" });
      return;
    }
    if (!Number.isFinite(fat) || fat < 0 || fat > 60) {
      wx.showToast({ title: "体脂不合法", icon: "none" });
      return;
    }
    app.globalData.bodyMetrics = { weight: Number(weight.toFixed(1)), fat: Number(fat.toFixed(1)) };
    app.persistCoreState();
    history.recordMetrics({ weight: app.globalData.bodyMetrics.weight, fat: app.globalData.bodyMetrics.fat });
    this.setData({ bodyMetrics: app.globalData.bodyMetrics, showMetrics: false });
  },

  openTrendsMetrics() {
    wx.navigateTo({ url: "/pages/trends/index?tab=metrics" });
  },

  openTrendsCalories() {
    wx.navigateTo({ url: "/pages/trends/index?tab=calories" });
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
      enrichPlanItem({
        id: Date.now(),
        title: name,
        type: data.EXERCISE_LIBRARY[name].type || this.data.newPlanType,
        detail: detail || defaultRequirementFor(this.data.newPlanType),
        completed: false
      })
    ];
    this.setData({ plans: next, doneCount: next.filter((p) => p.completed).length, showPlan: false });
    this.persistPlans(next);
  },

  openScan() {
    this.setData({ showScan: true, isAnalyzing: false, scanText: "" });
  },
  closeScan() {
    this.setData({ showScan: false, isAnalyzing: false });
  },
  onScanText(e) {
    this.setData({ scanText: e.detail.value });
  },
  captureExercise() {
    this.simulateExercise();
  },
  simulateExercise() {
    if (this.data.isAnalyzing) return;
    this.setData({ isAnalyzing: true });
    setTimeout(() => {
      const name = "坐姿划船";
      const detail = data.EXERCISE_LIBRARY[name];
      this.setData({
        isAnalyzing: false,
        showScan: false,
        selectedExercise: { name, ...detail, typeLabel: typeLabel(detail.type) },
        showExercise: true,
        canAddSelected: true
      });
    }, 1500);
  },
  async llmExercise() {
    if (this.data.isAnalyzing) return;
    const text = (this.data.scanText || "").trim();
    if (!text) {
      wx.showToast({ title: "请输入动作描述", icon: "none" });
      return;
    }

    this.setData({ isAnalyzing: true });
    try {
      const names = Object.keys(data.EXERCISE_LIBRARY);
      const picked = await llm.pickExerciseFromText({
        description: text,
        exerciseNames: names
      });

      if (!picked || picked === "NONE" || !data.EXERCISE_LIBRARY[picked]) {
        wx.showToast({ title: "未识别到匹配动作", icon: "none" });
        this.setData({ isAnalyzing: false });
        return;
      }

      const detail = data.EXERCISE_LIBRARY[picked];
      this.setData({
        isAnalyzing: false,
        showScan: false,
        selectedExercise: { name: picked, ...detail, typeLabel: typeLabel(detail.type) },
        showExercise: true,
        canAddSelected: true
      });
    } catch (err) {
      const code = err && err.code;
      if (code === "NO_API_KEY") {
        wx.showToast({ title: "请先在【我的】配置 API Key", icon: "none" });
      } else {
        wx.showToast({ title: "大模型请求失败", icon: "none" });
      }
      this.setData({ isAnalyzing: false });
    }
  },
  addSelectedToPlan(e) {
    const ex = e.detail && e.detail.exercise;
    if (!ex || !ex.name) return;
    const next = [
      ...this.data.plans,
      enrichPlanItem({
        id: Date.now(),
        title: ex.name,
        type: ex.type || "strength",
        detail: ex.type === "swim" ? "500米" : "3组x12次",
        completed: false
      })
    ];
    this.setData({
      plans: next,
      doneCount: next.filter((p) => p.completed).length,
      showExercise: false,
      selectedExercise: null,
      canAddSelected: false
    });
    this.persistPlans(next);
  }
});
