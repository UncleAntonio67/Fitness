const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const llm = require("../../utils/llm");
const history = require("../../utils/history");

function normalizeDiet(logs) {
  if (!Array.isArray(logs) || logs.length === 0) {
    const date = history.todayYmd();
    return [
      {
        id: 1,
        name: "牛肉沙拉",
        calories: 450,
        type: "Lunch",
        time: "12:30",
        date,
        nutrients: { p: 35, c: 15, f: 20 }
      },
      {
        id: 2,
        name: "美式咖啡",
        calories: 5,
        type: "Breakfast",
        time: "08:00",
        date,
        nutrients: { p: 0, c: 1, f: 0 }
      }
    ];
  }
  return logs.map((it) => ({
    ...it,
    id: it.id || Date.now() + Math.random(),
    calories: Number(it.calories) || 0,
    nutrients: it.nutrients || { p: 0, c: 0, f: 0 },
    date: it.date || history.todayYmd()
  }));
}

function typeShort(type) {
  if (type === "Breakfast") return "早";
  if (type === "Lunch") return "午";
  if (type === "Dinner") return "晚";
  return "餐";
}

Page({
  data: {
    themeVars: "",
    dietLogs: [],
    totalCalories: 0,
    targetCalories: 1800,
    macros: { p: 0, c: 0, f: 0 },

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
    this.setData({ dietLogs: enriched, totalCalories, macros });
    storage.safeSet("mygym_diet_v1", enriched);
    history.upsertDailyCalories({ date: history.todayYmd(), calories: totalCalories });

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 2 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  openDietScan() {
    this.setData({ showDietScan: true, isDietAnalyzing: false, dietText: "" });
    wx.getSystemInfo({
      success: () => this.setData({ cameraOk: true }),
      fail: () => this.setData({ cameraOk: false })
    });
  },
  closeDietScan() {
    this.setData({ showDietScan: false, isDietAnalyzing: false });
  },
  captureDiet() {
    this.simulateDiet();
  },
  onDietText(e) {
    this.setData({ dietText: e.detail.value });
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
          name: "低脂鸡胸南瓜沙拉",
          calories: 380,
          nutrients: { p: 42, c: 8, f: 18 },
          description: "高蛋白低碳水，适合减脂期作为一餐。"
        }
      });
    }, 1700);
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
      const r = await llm.estimateDietFromText({ description: text });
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
        isDietAnalyzing: false,
        showDietScan: false,
        showDietResult: true,
        dietScanResult: payload
      });
    } catch (err) {
      const code = err && err.code;
      if (code === "NO_API_KEY") {
        wx.showToast({ title: "请先在【我的】配置 API Key", icon: "none" });
      } else {
        wx.showToast({ title: "大模型请求失败", icon: "none" });
      }
      this.setData({ isDietAnalyzing: false });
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
        time: "19:45",
        date,
        typeShort: typeShort("Dinner")
      }
    ];
    const totalCalories = next.reduce((acc, it) => acc + (Number(it.calories) || 0), 0);
    const macros = next.reduce(
      (acc, it) => ({
        p: acc.p + (Number(it.nutrients && it.nutrients.p) || 0),
        c: acc.c + (Number(it.nutrients && it.nutrients.c) || 0),
        f: acc.f + (Number(it.nutrients && it.nutrients.f) || 0)
      }),
      { p: 0, c: 0, f: 0 }
    );
    this.setData({ dietLogs: next, totalCalories, macros, showDietResult: false });
    storage.safeSet("mygym_diet_v1", next);
    history.upsertDailyCalories({ date, calories: totalCalories });
  }
});
