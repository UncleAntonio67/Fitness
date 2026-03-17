const theme = require("../utils/theme");

Component({
  data: {
    selected: 0,
    hidden: false,
    list: [
      { text: "首页", icon: "H", pagePath: "/pages/home/index" },
      { text: "计划", icon: "P", pagePath: "/pages/plan/index" },
      { text: "饮食", icon: "D", pagePath: "/pages/diet/index" },
      { text: "课程", icon: "C", pagePath: "/pages/rehab/index" },
      { text: "我的", icon: "Me", pagePath: "/pages/stats/index" }
    ],
    themeKey: "emerald",
    themeVars: ""
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const themeKey = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
      this.setData({
        themeKey,
        themeVars: theme.themeVarsInline(themeKey)
      });
    }
  },

  methods: {
    onSwitch(e) {
      const { index, path } = e.currentTarget.dataset;
      if (Number(index) === Number(this.data.selected)) return;
      wx.switchTab({ url: path });
    },
    syncTheme(themeKey) {
      const key = theme.normalizeThemeKey(themeKey);
      this.setData({ themeKey: key, themeVars: theme.themeVarsInline(key) });
    },
    setHidden(hidden) {
      this.setData({ hidden: !!hidden });
    }
  }
});
