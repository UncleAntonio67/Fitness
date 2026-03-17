Page({
  data: {
    src: "",
    mode: "none" // none | video | web
  },

  onLoad(query) {
    const raw = query && query.src ? decodeURIComponent(query.src) : "";
    const title = query && query.title ? decodeURIComponent(query.title) : "播放";
    const src = (raw || "").trim();
    const modeParam = query && query.mode ? String(query.mode).trim() : "";

    if (title) {
      wx.setNavigationBarTitle({ title });
    }

    if (!src) {
      this.setData({ src: "", mode: "none" });
      return;
    }

    // Prefer explicit mode, otherwise infer.
    if (modeParam === "web" || modeParam === "video") {
      this.setData({ src, mode: modeParam });
      return;
    }

    const lower = src.toLowerCase();
    const isVideo =
      lower.endsWith(".mp4") ||
      lower.endsWith(".mov") ||
      lower.endsWith(".m3u8") ||
      lower.includes(".mp4?") ||
      lower.includes(".m3u8?");
    this.setData({ src, mode: isVideo ? "video" : "web" });
  }
});

