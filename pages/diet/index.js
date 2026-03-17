const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const llm = require("../../utils/llm");
const history = require("../../utils/history");
const cloudVision = require("../../utils/cloudVision");
const cloudSync = require("../../utils/cloudSync");

function normalizeDiet(logs) {
  if (!Array.isArray(logs) || logs.length === 0) return [];
  return logs.map((it) => ({
    ...it,
    id: it && it.id ? it.id : Date.now() + Math.random(),
    calories: Math.max(0, Math.round(Number(it && it.calories) || 0)),
    nutrients: (it && it.nutrients) || { p: 0, c: 0, f: 0 },
    date: (it && it.date) || history.todayYmd(),
    time: (it && it.time) || ""
  }));
}

function typeShort(type) {
  if (type === "Breakfast") return "早";
  if (type === "Lunch") return "午";
  if (type === "Dinner") return "晚";
  if (type === "Snack") return "加";
  return "餐";
}

function nowTimeHm() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

Page({
  data: {
    themeVars: "",
    dietLogs: [],
    totalCalories: 0,
    targetCalories: 1800,
    remainingCalories: 0,
    macros: { p: 0, c: 0, f: 0 },

    // Scan
    showDietScan: false,
    cameraOk: true,
    isDietAnalyzing: false,
    dietText: "",

    showDietResult: false,
    dietScanResult: {
      name: "",
      calories: 0,
      nutrients: { p: 0, c: 0, f: 0 },
      description: ""
    },

    // Target
    showTargets: false,
    draftTargetCalories: 1800,

    // Manual edit/add
    showMealEditor: false,
    editorMode: "add", // add | edit
    editId: null,
    mealDraft: {
      name: "",
      calories: "",
      p: "",
      c: "",
      f: "",
      type: "Dinner",
      time: ""
    }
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
          if (r && r.ok && r.applied && (r.applied.diet || r.applied.state || r.applied.calories)) {
            this.loadDietFromStorage();
            const app2 = getApp();
            const key2 = (app2.globalData.userProfile && app2.globalData.userProfile.themeKey) || "emerald";
            this.setData({ themeVars: theme.themeVarsInline(key2) });
          }
        })
        .catch(() => null);
    }

    this.loadDietFromStorage();

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 2 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  onHide() {
    this._didPullThisShow = false;
  },

  loadDietFromStorage() {
    const app = getApp();
    const targets = app.globalData.nutritionTargets || { calories: 1800 };
    const targetCalories = Math.max(0, Math.round(Number(targets.calories) || 0)) || 1800;

    const diet = normalizeDiet(storage.safeGet("mygym_diet_v1"));
    const enriched = diet.map((it) => ({ ...it, typeShort: typeShort(it.type) }));
    const totalCalories = enriched.reduce((acc, it) => acc + (Number(it.calories) || 0), 0);
    const macros = enriched.reduce(
      (acc, it) => ({
        p: acc.p + (Number(it.nutrients && it.nutrients.p) || 0),
        c: acc.c + (Number(it.nutrients && it.nutrients.c) || 0),
        f: acc.f + (Number(it.nutrients && it.nutrients.f) || 0)
      }),
      { p: 0, c: 0, f: 0 }
    );

    const remainingCalories = Math.round(targetCalories - totalCalories);

    this.setData({
      dietLogs: enriched,
      totalCalories,
      macros,
      targetCalories,
      remainingCalories,
      draftTargetCalories: targetCalories
    });

    storage.safeSet("mygym_diet_v1", enriched);
    history.upsertDailyCalories({ date: history.todayYmd(), calories: totalCalories });
  },

  // ---- Target ----
  openTargets() {
    this.setData({ showTargets: true, draftTargetCalories: this.data.targetCalories });
  },
  closeTargets() {
    this.setData({ showTargets: false });
  },
  onDraftTargetCalories(e) {
    this.setData({ draftTargetCalories: e.detail.value });
  },
  saveTargets() {
    const v = Math.max(0, Math.round(Number(this.data.draftTargetCalories) || 0));
    const calories = v || 1800;
    const app = getApp();
    app.globalData.nutritionTargets = { ...(app.globalData.nutritionTargets || {}), calories };
    app.persistCoreState();

    this.setData({ showTargets: false });
    this.loadDietFromStorage();
    wx.showToast({ title: "目标已保存", icon: "success" });
  },

  // ---- Manual add/edit ----
  openAddMeal() {
    this.setData({
      showMealEditor: true,
      editorMode: "add",
      editId: null,
      mealDraft: { name: "", calories: "", p: "", c: "", f: "", type: "Dinner", time: nowTimeHm() }
    });
  },

  openEditMeal(e) {
    const id = Number(e.currentTarget.dataset.id);
    const it = this.data.dietLogs.find((x) => Number(x.id) === id);
    if (!it) return;
    const n = it.nutrients || { p: 0, c: 0, f: 0 };
    this.setData({
      showMealEditor: true,
      editorMode: "edit",
      editId: id,
      mealDraft: {
        name: it.name || "",
        calories: String(it.calories || ""),
        p: String(n.p || ""),
        c: String(n.c || ""),
        f: String(n.f || ""),
        type: it.type || "Dinner",
        time: it.time || nowTimeHm()
      }
    });
  },

  closeMealEditor() {
    this.setData({ showMealEditor: false });
  },

  onMealDraftField(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`mealDraft.${k}`]: v });
  },

  setMealType(e) {
    const t = e.currentTarget.dataset.t;
    this.setData({ "mealDraft.type": t });
  },

  saveMealDraft() {
    const d = this.data.mealDraft || {};
    const name = String(d.name || "").trim() || "餐食";
    const calories = Math.max(0, Math.round(Number(d.calories) || 0));
    const nutrients = {
      p: Math.max(0, Math.round(Number(d.p) || 0)),
      c: Math.max(0, Math.round(Number(d.c) || 0)),
      f: Math.max(0, Math.round(Number(d.f) || 0))
    };
    const type = d.type || "Dinner";
    const time = String(d.time || "").trim() || nowTimeHm();

    const date = history.todayYmd();
    let next = [];
    if (this.data.editorMode === "edit" && this.data.editId) {
      const id = Number(this.data.editId);
      next = this.data.dietLogs.map((it) =>
        Number(it.id) === id
          ? { ...it, name, calories, nutrients, type, time, date, typeShort: typeShort(type) }
          : it
      );
    } else {
      next = [
        ...this.data.dietLogs,
        { id: Date.now(), name, calories, nutrients, type, time, date, typeShort: typeShort(type) }
      ];
    }

    this.setData({ dietLogs: next, showMealEditor: false });
    storage.safeSet("mygym_diet_v1", next);
    this.loadDietFromStorage();
    cloudSync.pushDiet(storage.safeGet("mygym_diet_v1"));
    cloudSync.pushCalories(storage.safeGet("mygym_calorie_history_v1"));
  },

  removeDiet(e) {
    const id = Number(e.currentTarget.dataset.id);
    if (!Number.isFinite(id)) return;
    wx.showModal({
      title: "删除这条记录？",
      content: "删除后不可恢复。",
      confirmText: "删除",
      confirmColor: "#DC2626",
      success: (res) => {
        if (!res || !res.confirm) return;
        const next = this.data.dietLogs.filter((it) => Number(it.id) !== id);
        this.setData({ dietLogs: next });
        storage.safeSet("mygym_diet_v1", next);
        this.loadDietFromStorage();
        cloudSync.pushDiet(next);
        cloudSync.pushCalories(storage.safeGet("mygym_calorie_history_v1"));
      }
    });
  },

  // ---- Diet scan ----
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

  openDietScan() {
    this._setTabHidden(true);
    this.setData({ showDietScan: true, isDietAnalyzing: false, dietText: "" });
    wx.getSystemInfo({
      success: () => this.setData({ cameraOk: true }),
      fail: () => this.setData({ cameraOk: false })
    });
    setTimeout(() => {
      try {
        this._scanCamCtx = wx.createCameraContext();
      } catch (e) {
        this._scanCamCtx = null;
      }
    }, 60);
  },
  closeDietScan() {
    this._setTabHidden(false);
    this.setData({ showDietScan: false, isDietAnalyzing: false });
  },
  preventTouchMove() {},
  onDietText(e) {
    this.setData({ dietText: e.detail.value });
  },
  captureDiet() {
    this.visionDietFromCamera();
  },

  async visionDietFromCamera() {
    if (this.data.isDietAnalyzing) return;
    this.setData({ isDietAnalyzing: true });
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

      const r = filePath
        ? await cloudVision.recognizeDietFromFilePath({
            filePath,
            hintText: (this.data.dietText || "").trim()
          })
        : await cloudVision.recognizeDietFromImageWithOptions({
            hintText: (this.data.dietText || "").trim(),
            sourceType: ["camera", "album"]
          });

      const calories = Number(r && r.calories) || 0;
      const nutrients = (r && r.nutrients) || { p: 0, c: 0, f: 0 };
      const payload = {
        name: String((r && r.name) || "餐食"),
        calories: Math.max(0, Math.round(calories)),
        nutrients: {
          p: Math.max(0, Math.round(Number(nutrients.p) || 0)),
          c: Math.max(0, Math.round(Number(nutrients.c) || 0)),
          f: Math.max(0, Math.round(Number(nutrients.f) || 0))
        },
        description: String((r && r.description) || "仅供参考").slice(0, 40)
      };

      this.setData({
        showDietScan: false,
        showDietResult: true,
        dietScanResult: payload
      });
    } catch (err) {
      const code = (err && err.code) || "";
      const msg = (err && err.message) || "";
      if (code === "NO_CLOUD") {
        wx.showToast({ title: "请先开通云开发", icon: "none" });
      } else {
        console.error("vision diet failed", err);
        wx.showModal({
          title: "图片识别失败",
          content: `${code || "ERROR"}：${String(msg || "未知错误").slice(0, 400)}`,
          showCancel: false
        });
      }
    } finally {
      this.setData({ isDietAnalyzing: false });
      if (!this.data.showDietScan) this._setTabHidden(false);
    }
  },

  async visionDietFromAlbum() {
    if (this.data.isDietAnalyzing) return;
    this.setData({ isDietAnalyzing: true });
    try {
      const r = await cloudVision.recognizeDietFromImageWithOptions({
        hintText: (this.data.dietText || "").trim(),
        sourceType: ["album"]
      });
      const calories = Number(r && r.calories) || 0;
      const nutrients = (r && r.nutrients) || { p: 0, c: 0, f: 0 };
      const payload = {
        name: String((r && r.name) || "餐食"),
        calories: Math.max(0, Math.round(calories)),
        nutrients: {
          p: Math.max(0, Math.round(Number(nutrients.p) || 0)),
          c: Math.max(0, Math.round(Number(nutrients.c) || 0)),
          f: Math.max(0, Math.round(Number(nutrients.f) || 0))
        },
        description: String((r && r.description) || "仅供参考").slice(0, 40)
      };

      this.setData({
        showDietScan: false,
        showDietResult: true,
        dietScanResult: payload
      });
    } catch (err) {
      const code = (err && err.code) || "";
      const msg = (err && err.message) || "";
      if (code === "NO_CLOUD") {
        wx.showToast({ title: "请先开通云开发", icon: "none" });
      } else {
        console.error("vision diet failed", err);
        wx.showModal({
          title: "图片识别失败",
          content: `${code || "ERROR"}：${String(msg || "未知错误").slice(0, 400)}`,
          showCancel: false
        });
      }
    } finally {
      this.setData({ isDietAnalyzing: false });
      if (!this.data.showDietScan) this._setTabHidden(false);
    }
  },

  simulateDiet() {
    if (this.data.isDietAnalyzing) return;
    this.setData({ isDietAnalyzing: true });
    setTimeout(() => {
      this.setData({
        isDietAnalyzing: false,
        showDietScan: false,
        showDietResult: true,
        dietScanResult: {
          name: "低脂鸡胸沙拉",
          calories: 380,
          nutrients: { p: 42, c: 8, f: 18 },
          description: "高蛋白低碳水，适合减脂期"
        }
      });
      this._setTabHidden(false);
    }, 1300);
  },

  async llmDiet() {
    if (this.data.isDietAnalyzing) return;
    const text = (this.data.dietText || "").trim();
    if (!text) {
      wx.showToast({ title: "请输入餐食描述", icon: "none" });
      return;
    }
    this.setData({ isDietAnalyzing: true });
    try {
      // Prefer cloud-side LLM (Ollama/OpenAI-compatible) to avoid putting keys on-device.
      let r = null;
      try {
        r = await cloudVision.recognizeDietFromText({ hintText: text });
      } catch (e) {
        r = await llm.estimateDietFromText({ description: text });
      }
      const calories = Number(r.calories) || 0;
      const nutrients = r.nutrients || { p: 0, c: 0, f: 0 };
      const payload = {
        name: String(r.name || "餐食"),
        calories: Math.max(0, Math.round(calories)),
        nutrients: {
          p: Math.max(0, Math.round(Number(nutrients.p) || 0)),
          c: Math.max(0, Math.round(Number(nutrients.c) || 0)),
          f: Math.max(0, Math.round(Number(nutrients.f) || 0))
        },
        description: String(r.description || "仅供参考").slice(0, 40)
      };

      this.setData({
        showDietScan: false,
        showDietResult: true,
        dietScanResult: payload
      });
    } catch (err) {
      wx.showToast({ title: "文本估算失败", icon: "none" });
    } finally {
      this.setData({ isDietAnalyzing: false });
      if (!this.data.showDietScan) this._setTabHidden(false);
    }
  },

  closeDietResult() {
    this.setData({ showDietResult: false });
  },

  addDietFromScan() {
    const r = this.data.dietScanResult;
    const date = history.todayYmd();
    const next = [
      ...this.data.dietLogs,
      {
        id: Date.now(),
        name: r.name,
        calories: r.calories,
        nutrients: r.nutrients,
        type: "Dinner",
        time: nowTimeHm(),
        date,
        typeShort: typeShort("Dinner")
      }
    ];
    this.setData({ dietLogs: next, showDietResult: false });
    storage.safeSet("mygym_diet_v1", next);
    this.loadDietFromStorage();
    cloudSync.pushDiet(storage.safeGet("mygym_diet_v1"));
    cloudSync.pushCalories(storage.safeGet("mygym_calorie_history_v1"));
  }
});
