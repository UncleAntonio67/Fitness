Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: "" },
    subtitle: { type: String, value: "" },
    showClose: { type: Boolean, value: true },
    safeBottom: { type: Boolean, value: true },

    // When a modal sheet is shown, the tab bar below is visual noise and
    // can overlap touch targets on some devices. Hide it by default.
    hideTabBar: { type: Boolean, value: true }
  },

  observers: {
    show(v) {
      if (!this.data.hideTabBar) return;
      this._setTabHidden(!!v);
    }
  },

  lifetimes: {
    detached() {
      if (!this.data.hideTabBar) return;
      // Defensive: if the sheet is destroyed while visible, restore tab bar.
      this._setTabHidden(false);
    }
  },

  methods: {
    _setTabHidden(hidden) {
      const h = !!hidden;
      if (this._tabHeld === h) return;
      this._tabHeld = h;

      try {
        const pages = getCurrentPages();
        const page = pages && pages.length ? pages[pages.length - 1] : null;
        const tab = page && page.getTabBar && page.getTabBar();
        if (tab && typeof tab.setHidden === "function") tab.setHidden(h);
      } catch (e) {
        // ignore
      }

      // Defensive: if this project ever runs with native tabBar, hide it too.
      try {
        if (h) wx.hideTabBar({ animation: false });
        else wx.showTabBar({ animation: false });
      } catch (e) {
        // ignore
      }
    },

    onMaskTap() {
      this.triggerEvent("close");
    },
    onClose() {
      this.triggerEvent("close");
    },
    stop() {}
  }
});