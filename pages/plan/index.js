const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");
const cloudSync = require("../../utils/cloudSync");
const cloudVision = require("../../utils/cloudVision");

function normalizePlans(plans) {
  if (!Array.isArray(plans) || plans.length === 0) {
    return [
      { id: 1, title: "平板支撑", type: "rehab", detail: "3组x45秒" },
      { id: 2, title: "杠铃深蹲", type: "strength", detail: "3组x12次" }
    ];
  }
  return plans.map((p) => ({
    id: p && p.id ? p.id : Date.now() + Math.random(),
    title: (p && p.title) || "未命名计划",
    type: (p && p.type) || "strength",
    detail: (p && p.detail) || "",
    completed: false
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
    selectedExercise: null,

    showAiAdd: false,
    aiText: "",
    aiBusy: false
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

    if (!this._didPullThisShow) {
      this._didPullThisShow = true;
      cloudSync
        .pullAll()
        .then((r) => {
          if (r && r.ok && r.applied && r.applied.plans) {
            this.refresh();
          }
        })
        .catch(() => null);
    }

    this.refresh();

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 1 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  onHide() {
    this._didPullThisShow = false;
  },

  refresh() {
    const plans = normalizePlans(storage.safeGet("mygym_plans_v1")).map((p) => ({
      ...p,
      typeLabel: typeLabel(p.type)
    }));
    this.setData({ plans });
  },

  persistPlans(plans) {
    storage.safeSet(
      "mygym_plans_v1",
      (plans || []).map((p) => ({
        id: p.id,
        title: p.title,
        type: p.type,
        detail: p.detail,
        completed: false
      }))
    );
    cloudSync.pushPlans(storage.safeGet("mygym_plans_v1"));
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

    const exType = (data.EXERCISE_LIBRARY[name] && data.EXERCISE_LIBRARY[name].type) || this.data.newPlanType;
    const next = [
      ...this.data.plans,
      {
        id: Date.now(),
        title: name,
        type: exType,
        detail: detail || defaultRequirementFor(exType),
        completed: false,
        typeLabel: typeLabel(exType)
      }
    ];
    this.setData({ plans: next, showPlan: false });
    this.persistPlans(next);
  },

  removePlan(e) {
    const id = Number(e.currentTarget.dataset.id);
    wx.showModal({
      title: "删除这个计划？",
      content: "删除后不会影响历史打卡。",
      confirmText: "删除",
      confirmColor: "#DC2626",
      success: (res) => {
        if (!res || !res.confirm) return;
        const next = this.data.plans.filter((p) => Number(p.id) !== id);
        this.setData({ plans: next });
        this.persistPlans(next);
      }
    });
  },

  openExerciseByPlan(e) {
    const id = Number(e.currentTarget.dataset.id);
    const p = this.data.plans.find((x) => Number(x.id) === id);
    if (!p) return;
    const name = p.title;
    const requirement = p.detail;
    const detail = data.EXERCISE_LIBRARY[name];
    if (!detail) {
      wx.showToast({ title: "该动作不在动作库中", icon: "none" });
      return;
    }
    this.setData({
      selectedExercise: { name, requirement, ...detail, typeLabel: typeLabel(detail.type) },
      showExercise: true
    });
  },
  openAiAdd() {
    this.setData({ showAiAdd: true, aiText: "", aiBusy: false });
  },
  closeAiAdd() {
    this.setData({ showAiAdd: false, aiBusy: false });
  },
  onAiText(e) {
    this.setData({ aiText: e.detail.value });
  },
  async runAiAdd() {
    if (this.data.aiBusy) return;
    const text = String(this.data.aiText || "").trim();
    if (!text) {
      wx.showToast({ title: "请输入描述", icon: "none" });
      return;
    }

    this.setData({ aiBusy: true });
    try {
      const names = Object.keys(data.EXERCISE_LIBRARY);
      const picked = await cloudVision.recognizeExerciseFromText({
        hintText: text,
        exerciseNames: names
      });

      if (!picked || picked === "NONE" || !data.EXERCISE_LIBRARY[picked]) {
        wx.showToast({ title: "未识别到匹配动作", icon: "none" });
        return;
      }

      const exType = (data.EXERCISE_LIBRARY[picked] && data.EXERCISE_LIBRARY[picked].type) || "strength";
      const next = [
        ...this.data.plans,
        {
          id: Date.now(),
          title: picked,
          type: exType,
          detail: defaultRequirementFor(exType),
          completed: false,
          typeLabel: typeLabel(exType)
        }
      ];
      this.setData({ plans: next, showAiAdd: false });
      this.persistPlans(next);
      wx.showToast({ title: "已添加", icon: "success" });
    } catch (e) {
      const code = (e && e.code) || "";
      const msg = (e && e.message) || "";
      console.error("ai add plan failed", e);
      wx.showModal({
        title: "AI 识别失败",
        content: `${code || "ERROR"}：${String(msg || "未知错误").slice(0, 400)}`,
        showCancel: false
      });
    } finally {
      this.setData({ aiBusy: false });
    }
  },
  closeExercise() {
    this.setData({ showExercise: false, selectedExercise: null });
  }
});


