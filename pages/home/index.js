const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");
const llm = require("../../utils/llm");
const history = require("../../utils/history");
const cloudVision = require("../../utils/cloudVision");
const cloudSync = require("../../utils/cloudSync");

function normalizePlans(plans) {
  if (!Array.isArray(plans) || plans.length === 0) {
    return [
      { id: 1, title: "平板支撑", type: "rehab", detail: "3组x45秒" },
      { id: 2, title: "坐姿划船", type: "strength", detail: "4组x10次" }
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

function computeWeeklyWorkoutDays() {
  // Count distinct days with any check-in within the last 7 days (including today).
  const today = history.todayYmd();
  const list = history.getDailyWorkoutCheckins();
  const set = new Set();
  for (let i = 0; i < 7; i++) {
    const d = history.addDaysYmd(today, -i);
    const it = list.find((x) => x && x.date === d);
    const ids = (it && it.doneIds) || [];
    if (Array.isArray(ids) && ids.length) set.add(d);
  }
  return set.size;
}

Page({
  data: {
    themeVars: "",
    userProfile: { name: "Anton", avatar: "A", themeKey: "emerald" },
    bodyMetrics: { weight: 70.8, fat: 20.2 },

    totalCalories: 0,
    weeklyWorkoutDays: 0,
    weeklyGoalDays: 4,

    plans: [],
    doneCount: 0,
    streakDays: 0,
    markAllLabel: "全部完成",

    // Metrics sheet
    showMetrics: false,
    draftMetrics: { weight: 70.8, fat: 20.2 },

    // Plan sheet
    showPlan: false,
    newPlanType: "strength",
    presets: data.PRESET_DATA.strength,
    newPlanName: "",
    newPlanDetail: "",
    exerciseQuery: "",
    exerciseOptions: [],

    // Exercise detail sheet
    showExercise: false,
    selectedExercise: null,
    canAddSelected: false,

    // Scan overlay
    showScan: false,
    cameraOk: true,
    isAnalyzing: false,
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

    // Avoid infinite loops: pull once per show, then refresh view-model.
    if (!this._didPullThisShow) {
      this._didPullThisShow = true;
      cloudSync
        .pullAll()
        .then((r) => {
          if (!r || !r.ok || !r.applied) return;
          if (r.applied.state || r.applied.plans || r.applied.diet || r.applied.workouts) {
            this.refreshFromStorage();
            // Refresh global theme if it changed remotely.
            const app2 = getApp();
            const key2 = (app2.globalData.userProfile && app2.globalData.userProfile.themeKey) || "emerald";
            this.setData({ themeVars: theme.themeVarsInline(key2) });
          }
        })
        .catch(() => null);
    }

    this.refreshFromStorage();

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 0 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }

    wx.getSystemInfo({
      success: () => this.setData({ cameraOk: true }),
      fail: () => this.setData({ cameraOk: false })
    });
  },

  onHide() {
    this._didPullThisShow = false;
  },

  refreshFromStorage() {
    const plans = normalizePlans(storage.safeGet("mygym_plans_v1"));
    const diet = storage.safeGet("mygym_diet_v1");
    const dietLogs = Array.isArray(diet) ? diet : [];
    const totalCalories = dietLogs.reduce((acc, it) => acc + (Number(it && it.calories) || 0), 0);
    history.upsertDailyCalories({ date: history.todayYmd(), calories: totalCalories });

    const today = history.todayYmd();
    let doneIds = history.getWorkoutDoneIds(today);

    // Migrate legacy per-plan completion flags into today's check-in once.
    if ((!doneIds || doneIds.length === 0) && plans.some((p) => p && p.completed)) {
      doneIds = plans.filter((p) => p && p.completed).map((p) => p.id);
      history.setWorkoutDoneIds(today, doneIds);
      this.persistPlans(plans.map((p) => ({ ...p, completed: false })));
    }

    const enriched = plans
      .map(enrichPlanItem)
      .map((p) => ({ ...p, completed: doneIds.includes(Number(p.id)) }));
    const doneCount = enriched.filter((p) => p.completed).length;
    const streakDays = history.getWorkoutStreakDays({ date: today });
    const markAllLabel = enriched.length > 0 && doneCount === enriched.length ? "清空今日" : "全部完成";
    const weeklyWorkoutDays = computeWeeklyWorkoutDays();

    const app = getApp();
    const weeklyGoalDays =
      (app.globalData.fitnessGoals && Number(app.globalData.fitnessGoals.weeklyWorkouts)) || 4;

    this.setData({
      plans: enriched,
      doneCount,
      totalCalories,
      streakDays,
      markAllLabel,
      weeklyWorkoutDays,
      weeklyGoalDays
    });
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
  },

  // ---- Daily check-in ----
  toggleDone(e) {
    const id = Number(e.currentTarget.dataset.id);
    const today = history.todayYmd();
    const doneIds = history.toggleWorkoutDoneId({ date: today, id });
    const next = this.data.plans.map((p) =>
      Number(p.id) === id ? { ...p, completed: doneIds.includes(Number(id)) } : p
    );
    const doneCount = next.filter((p) => p.completed).length;
    const streakDays = history.getWorkoutStreakDays({ date: today });
    const markAllLabel = next.length > 0 && doneCount === next.length ? "清空今日" : "全部完成";

    this.setData({
      plans: next,
      doneCount,
      streakDays,
      markAllLabel,
      weeklyWorkoutDays: computeWeeklyWorkoutDays()
    });

    if (next.length > 0 && doneCount === next.length) {
      wx.showToast({ title: "今日已打卡", icon: "success" });
    }

    if (typeof wx.vibrateShort === "function") {
      try {
        wx.vibrateShort({ type: "light" });
      } catch (e) {
        // ignore
      }
    }

    cloudSync.pushWorkouts(storage.safeGet("mygym_workout_checkins_v1"));
  },

  markAllToday() {
    const today = history.todayYmd();
    const total = this.data.plans.length;
    if (!total) return;
    const doneCount = this.data.doneCount;

    if (doneCount === total) {
      history.setWorkoutDoneIds(today, []);
      cloudSync.pushWorkouts(storage.safeGet("mygym_workout_checkins_v1"));
      const next = this.data.plans.map((p) => ({ ...p, completed: false }));
      this.setData({
        plans: next,
        doneCount: 0,
        streakDays: history.getWorkoutStreakDays({ date: today }),
        markAllLabel: "全部完成",
        weeklyWorkoutDays: computeWeeklyWorkoutDays()
      });
      return;
    }

    const ids = this.data.plans.map((p) => p.id);
    history.setWorkoutDoneIds(today, ids);
    cloudSync.pushWorkouts(storage.safeGet("mygym_workout_checkins_v1"));
    const next = this.data.plans.map((p) => ({ ...p, completed: true }));
    this.setData({
      plans: next,
      doneCount: total,
      streakDays: history.getWorkoutStreakDays({ date: today }),
      markAllLabel: "清空今日",
      weeklyWorkoutDays: computeWeeklyWorkoutDays()
    });
    wx.showToast({ title: "今日已打卡", icon: "success" });
  },

  // ---- Exercise detail ----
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
      showExercise: true,
      canAddSelected: false
    });
  },

  closeExercise() {
    this.setData({ showExercise: false, selectedExercise: null, canAddSelected: false });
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
    cloudSync.pushPlans(storage.safeGet("mygym_plans_v1"));
  },

  // ---- Metrics ----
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
    cloudSync.pushMetrics(storage.safeGet("mygym_metrics_history_v1"));
  },

  openTrendsMetrics() {
    wx.navigateTo({ url: "/pages/trends/index?tab=metrics" });
  },
  openTrendsCalories() {
    wx.navigateTo({ url: "/pages/trends/index?tab=calories" });
  },

  // ---- Plan quick add ----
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
    this.setData({
      plans: next,
      doneCount: next.filter((p) => p.completed).length,
      showPlan: false
    });
    this.persistPlans(next);
    cloudSync.pushPlans(storage.safeGet("mygym_plans_v1"));
  },

  // ---- Scan (image + optional text) ----
  _setTabHidden(hidden) {
    const h = !!hidden;
    const tab = this.getTabBar && this.getTabBar();
    if (tab && typeof tab.setHidden === "function") tab.setHidden(h);

    // Defensive: if this project ever runs with native tabBar, hide it too.
    try {
      if (h) wx.hideTabBar({ animation: false });
      else wx.showTabBar({ animation: false });
    } catch (e) {
      // ignore
    }
  },

  openScan() {
    this._setTabHidden(true);
    this.setData({ showScan: true, isAnalyzing: false, scanText: "" });
    setTimeout(() => {
      try {
        this._scanCamCtx = wx.createCameraContext();
      } catch (e) {
        this._scanCamCtx = null;
      }
    }, 60);
  },
  closeScan() {
    this._setTabHidden(false);
    this.setData({ showScan: false, isAnalyzing: false });
  },
  preventTouchMove() {
    // prevent underlying scroll while overlay is visible
  },
  onScanText(e) {
    this.setData({ scanText: e.detail.value });
  },
  captureExercise() {
    this.visionExerciseFromCamera();
  },

  async visionExerciseFromCamera() {
    if (this.data.isAnalyzing) return;
    this.setData({ isAnalyzing: true });
    try {
      const cam = this._scanCamCtx;
      let filePath = "";
      if (cam && typeof cam.takePhoto === "function") {
        filePath = await new Promise((resolve, reject) => {
          cam.takePhoto({
            quality: "normal",
            success: (res) => resolve(res && res.tempImagePath),
            fail: (e) => reject(e)
          });
        });
      }

      const names = Object.keys(data.EXERCISE_LIBRARY);
      const picked = filePath
        ? await cloudVision.recognizeExerciseFromFilePath({
            filePath,
            hintText: (this.data.scanText || "").trim(),
            exerciseNames: names
          })
        : await cloudVision.recognizeExerciseFromImageWithOptions({
            hintText: (this.data.scanText || "").trim(),
            exerciseNames: names,
            sourceType: ["camera", "album"]
          });

      if (!picked || picked === "NONE" || !data.EXERCISE_LIBRARY[picked]) {
        wx.showToast({ title: "未识别到匹配动作", icon: "none" });
        return;
      }

      const detail = data.EXERCISE_LIBRARY[picked];
      this.setData({
        selectedExercise: { name: picked, ...detail, typeLabel: typeLabel(detail.type) },
        showExercise: true,
        canAddSelected: true
      });
      this.setData({ showScan: false });
    } catch (err) {
      const code = (err && err.code) || "";
      const msg = (err && err.message) || "";
      if (code === "NO_CLOUD") {
        wx.showToast({ title: "请先开通云开发", icon: "none" });
      } else {
        console.error("vision exercise failed", err);
        wx.showModal({
          title: "图片识别失败",
          content: `${code || "ERROR"}：${String(msg || "未知错误").slice(0, 400)}`,
          showCancel: false
        });
      }
    } finally {
      this.setData({ isAnalyzing: false });
      // Ensure tab bar is restored when scan overlay is dismissed by success/failure.
      if (!this.data.showScan) this._setTabHidden(false);
    }
  },

  async visionExerciseFromAlbum() {
    if (this.data.isAnalyzing) return;
    this.setData({ isAnalyzing: true });
    try {
      const names = Object.keys(data.EXERCISE_LIBRARY);
      const picked = await cloudVision.recognizeExerciseFromImageWithOptions({
        hintText: (this.data.scanText || "").trim(),
        exerciseNames: names,
        sourceType: ["album"]
      });

      if (!picked || picked === "NONE" || !data.EXERCISE_LIBRARY[picked]) {
        wx.showToast({ title: "未识别到匹配动作", icon: "none" });
        return;
      }

      const detail = data.EXERCISE_LIBRARY[picked];
      this.setData({
        selectedExercise: { name: picked, ...detail, typeLabel: typeLabel(detail.type) },
        showExercise: true,
        canAddSelected: true
      });
      this.setData({ showScan: false });
    } catch (err) {
      const code = (err && err.code) || "";
      const msg = (err && err.message) || "";
      if (code === "NO_CLOUD") {
        wx.showToast({ title: "请先开通云开发", icon: "none" });
      } else {
        console.error("vision exercise failed", err);
        wx.showModal({
          title: "图片识别失败",
          content: `${code || "ERROR"}：${String(msg || "未知错误").slice(0, 400)}`,
          showCancel: false
        });
      }
    } finally {
      this.setData({ isAnalyzing: false });
      if (!this.data.showScan) this._setTabHidden(false);
    }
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
      this._setTabHidden(false);
    }, 1200);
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
      // Prefer cloud-side LLM (Ollama/OpenAI-compatible) to avoid putting keys on-device.
      let picked = "";
      try {
        picked = await cloudVision.recognizeExerciseFromText({
          hintText: text,
          exerciseNames: names
        });
      } catch (e) {
        // Fallback to client-side OpenAI-compatible API if user configured it.
        picked = await llm.pickExerciseFromText({ description: text, exerciseNames: names });
      }
      if (!picked || picked === "NONE" || !data.EXERCISE_LIBRARY[picked]) {
        wx.showToast({ title: "未识别到匹配动作", icon: "none" });
        return;
      }
      const detail = data.EXERCISE_LIBRARY[picked];
      this.setData({
        selectedExercise: { name: picked, ...detail, typeLabel: typeLabel(detail.type) },
        showExercise: true,
        canAddSelected: true,
        showScan: false
      });
    } catch (err) {
      wx.showToast({ title: "文本识别失败", icon: "none" });
    } finally {
      this.setData({ isAnalyzing: false });
      if (!this.data.showScan) this._setTabHidden(false);
    }
  }
});
