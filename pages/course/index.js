const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");
const cloudSync = require("../../utils/cloudSync");

function ensureCloudInited() {
  if (!wx.cloud || typeof wx.cloud.init !== "function") {
    const err = new Error("Cloud not available.");
    err.code = "NO_CLOUD";
    throw err;
  }
  if (!wx.cloud.__mygym_inited) {
    wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
    wx.cloud.__mygym_inited = true;
  }
}

function findCourseById(id) {
  const n = Number(id);
  const list = (data && data.REHAB_COURSES) || [];
  return list.find((c) => Number(c.id) === n) || null;
}

function formatMmss(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function getVideoMap() {
  const v = storage.safeGet("mygym_course_videos_v1");
  return v && typeof v === "object" ? v : {};
}

function setVideoMap(next) {
  storage.safeSet("mygym_course_videos_v1", next && typeof next === "object" ? next : {});
}

Page({
  data: {
    themeVars: "",
    course: null,

    videoFileID: "",
    videoUrl: "",

    timerRunning: false,
    timerSec: 0,
    timerText: "00:00",

    uploading: false
  },

  onLoad(query) {
    const app = getApp();
    const key = (app.globalData.userProfile && app.globalData.userProfile.themeKey) || "emerald";
    this.setData({ themeVars: theme.themeVarsInline(key) });

    const id = query && query.id ? query.id : "";
    const course = findCourseById(id);
    if (!course) {
      wx.showToast({ title: "课程不存在", icon: "none" });
      return;
    }
    wx.setNavigationBarTitle({ title: course.title || "课程" });

    const map = getVideoMap();
    const fileID = map[String(course.id)] || "";
    this.setData({ course, videoFileID: fileID });

    this.refreshVideoUrl();
  },

  onUnload() {
    this.stopTimer();
  },

  async refreshVideoUrl() {
    const course = this.data.course;
    if (!course) return;
    const fileID = String(this.data.videoFileID || "").trim();
    if (!fileID) {
      this.setData({ videoUrl: "" });
      return;
    }

    try {
      ensureCloudInited();
      const r = await wx.cloud.getTempFileURL({ fileList: [fileID] });
      const item = r && r.fileList && r.fileList[0];
      const url = item && (item.tempFileURL || item.download_url);
      this.setData({ videoUrl: url || "" });
    } catch (e) {
      this.setData({ videoUrl: "" });
    }
  },

  bindVideo() {
    const course = this.data.course;
    if (!course) return;

    if (this.data.uploading) return;

    try {
      ensureCloudInited();
    } catch (e) {
      wx.showToast({ title: "请先开通云开发", icon: "none" });
      return;
    }

    const choose = (typeof wx.chooseMedia === "function")
      ? (opt) => new Promise((resolve, reject) => wx.chooseMedia({ ...opt, success: resolve, fail: reject }))
      : null;

    if (!choose) {
      wx.showToast({ title: "当前版本不支持选择视频", icon: "none" });
      return;
    }

    this.setData({ uploading: true });
    choose({
      count: 1,
      mediaType: ["video"],
      sourceType: ["camera", "album"],
      maxDuration: 60
    })
      .then(async (res) => {
        const item = res && res.tempFiles && res.tempFiles[0];
        const filePath = item && item.tempFilePath;
        if (!filePath) throw new Error("Missing tempFilePath");

        const cloudPath = `courses/videos/${course.id}_${Date.now()}.mp4`;
        const up = await wx.cloud.uploadFile({ cloudPath, filePath });
        const fileID = up && up.fileID;
        if (!fileID) throw new Error("Upload failed");

        const map = getVideoMap();
        map[String(course.id)] = fileID;
        setVideoMap(map);
        cloudSync.pushCourseVideos(map);
        this.setData({ videoFileID: fileID });
        await this.refreshVideoUrl();
        wx.showToast({ title: "已绑定视频", icon: "success" });
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        this.setData({ uploading: false });
      });
  },

  // timer
  toggleTimer() {
    if (this.data.timerRunning) {
      this.stopTimer();
      return;
    }
    this.startTimer();
  },

  startTimer() {
    if (this._timer) return;
    this.setData({ timerRunning: true });
    this._timer = setInterval(() => {
      const next = (Number(this.data.timerSec) || 0) + 1;
      this.setData({ timerSec: next, timerText: formatMmss(next) });
    }, 1000);
  },

  stopTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    this.setData({ timerRunning: false });
  },

  resetTimer() {
    this.stopTimer();
    this.setData({ timerSec: 0, timerText: "00:00" });
  }
});
