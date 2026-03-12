const theme = require("../utils/theme");

Component({
  data: {
    selected: 0,
    list: [
      { text: "日", icon: "☀", pagePath: "/pages/home/index" },
      { text: "计划", icon: "📅", pagePath: "/pages/plan/index" },
      { text: "饮食", icon: "🍽", pagePath: "/pages/diet/index" },
      { text: "课程", icon: "▶", pagePath: "/pages/rehab/index" },
      { text: "我的", icon: "👤", pagePath: "/pages/stats/index" }
    ],
    themeKey: "emerald",
    themeVars: ""
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const themeKey = app.globalData.userProfile.themeKey || "emerald";
      this.setData({
        themeKey,
        themeVars: theme.themeVarsInline(themeKey)
      });
    }
  },

  methods: {
    onSwitch(e) {
      const { index, path } = e.currentTarget.dataset;
      if (index === this.data.selected) return;
      wx.switchTab({ url: path });
    },
    syncTheme(themeKey) {
      const key = theme.normalizeThemeKey(themeKey);
      this.setData({ themeKey: key, themeVars: theme.themeVarsInline(key) });
    }
  }
});
