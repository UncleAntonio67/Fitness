const storage = require("./utils/storage");
const theme = require("./utils/theme");
const cloudSync = require("./utils/cloudSync");

App({
  globalData: {
    userProfile: {
      name: "Anton",
      avatar: "A",
      themeKey: "emerald"
    },
    bodyMetrics: {
      weight: 70.8,
      fat: 20.2
    },
    nutritionTargets: {
      calories: 1800
    },
    fitnessGoals: {
      weeklyWorkouts: 4
    },
    settings: {
      reminderTime: "20:00",
      method: "通知+震动"
    }
  },

  onLaunch() {
    // Cloud capability is required for image recognition (upload + callFunction).
    // Use dynamic env so the same build works in DevTools + production without hardcoding envId.
    if (wx.cloud && typeof wx.cloud.init === "function") {
      try {
        wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
        wx.cloud.__mygym_inited = true;
      } catch (e) {
        // ignore; app can still run without cloud
      }
    }

    const persisted = storage.safeGet("mygym_state_v1");
    if (persisted && typeof persisted === "object") {
      if (persisted.userProfile) this.globalData.userProfile = persisted.userProfile;
      if (persisted.bodyMetrics) this.globalData.bodyMetrics = persisted.bodyMetrics;
      if (persisted.settings) this.globalData.settings = persisted.settings;
      if (persisted.nutritionTargets) this.globalData.nutritionTargets = persisted.nutritionTargets;
      if (persisted.fitnessGoals) this.globalData.fitnessGoals = persisted.fitnessGoals;
    }

    // Best-effort pull (cross-device sync) after local bootstrap.
    const auth = storage.safeGet("mygym_auth_v1");
    if (auth && auth.loggedIn) {
      cloudSync.pullAll({ force: true }).catch(() => null);
    }

    // Ensure theme is normalized even if storage is corrupted.
    this.globalData.userProfile.themeKey = theme.normalizeThemeKey(
      this.globalData.userProfile.themeKey
    );
  },

  persistCoreState() {
    const payload = {
      userProfile: this.globalData.userProfile,
      bodyMetrics: this.globalData.bodyMetrics,
      settings: this.globalData.settings,
      nutritionTargets: this.globalData.nutritionTargets,
      fitnessGoals: this.globalData.fitnessGoals
    };

    storage.safeSet("mygym_state_v1", payload);
    cloudSync.pushState(payload);
  }
});

