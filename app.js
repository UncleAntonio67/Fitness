const storage = require("./utils/storage");
const theme = require("./utils/theme");

App({
  globalData: {
    userProfile: {
      name: "Anton",
      avatar: "🤖",
      themeKey: "emerald"
    },
    bodyMetrics: {
      weight: 70.8,
      fat: 20.2
    },
    settings: {
      reminderTime: "20:00",
      method: "通知+震动"
    }
  },

  onLaunch() {
    const persisted = storage.safeGet("mygym_state_v1");
    if (persisted && typeof persisted === "object") {
      if (persisted.userProfile) this.globalData.userProfile = persisted.userProfile;
      if (persisted.bodyMetrics) this.globalData.bodyMetrics = persisted.bodyMetrics;
      if (persisted.settings) this.globalData.settings = persisted.settings;
    }

    // Ensure theme is normalized even if storage is corrupted.
    this.globalData.userProfile.themeKey = theme.normalizeThemeKey(
      this.globalData.userProfile.themeKey
    );
  },

  persistCoreState() {
    storage.safeSet("mygym_state_v1", {
      userProfile: this.globalData.userProfile,
      bodyMetrics: this.globalData.bodyMetrics,
      settings: this.globalData.settings
    });
  }
});

