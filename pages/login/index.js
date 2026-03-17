const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const cloudSync = require("../../utils/cloudSync");

Page({
  data: {
    mobile: "",
    passcode: "",
    themeVars: ""
  },

  onLoad() {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({ themeVars: theme.themeVarsInline(key) });

    const auth = storage.safeGet("mygym_auth_v1");
    if (auth && auth.loggedIn) {
      wx.switchTab({ url: "/pages/home/index" });
    }
  },

  onMobile(e) {
    this.setData({ mobile: e.detail.value });
  },

  onPasscode(e) {
    this.setData({ passcode: e.detail.value });
  },

  onLogin() {
    storage.safeSet("mygym_auth_v1", { loggedIn: true, at: Date.now() });
    // Pull cloud data before entering the app (best-effort).
    cloudSync.pullAll({ force: true }).catch(() => null);
    wx.switchTab({ url: "/pages/home/index" });
  }
});
