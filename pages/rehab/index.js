const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");

function filterCourses(courses, category, query) {
  const q = (query || "").trim().toLowerCase();
  return courses.filter((c) => {
    const catOk = category === "全部" ? true : c.category === category;
    const titleOk = q ? (c.title || "").toLowerCase().includes(q) : true;
    return catOk && titleOk;
  });
}

function keywordFor(category, query) {
  const q = (query || "").trim();
  if (q) return q;
  if (category && category !== "全部") return `${category} 康复 拉伸`;
  return "康复 拉伸";
}

Page({
  data: {
    themeVars: "",
    query: "",
    categories: ["全部", "腰椎", "颈椎", "肩颈", "全身"],
    selectedCategory: "全部",
    courses: data.REHAB_COURSES,
    filtered: [],

    sourceMode: "bili", // local | bili
    // B站 Top100 在小程序端用 request 拉取会触发“合法域名”限制。
    // 这里改为纯 web-view：打开 B站搜索页（order=click）自行浏览与播放。
    remoteKeyword: "康复 拉伸"
  },

  onLoad() {
    // Initialize once to avoid occasional blank state before first onShow render.
    this.setData({
      filtered: filterCourses(this.data.courses, this.data.selectedCategory, this.data.query),
      remoteKeyword: keywordFor(this.data.selectedCategory, this.data.query)
    });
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

    if (this.data.sourceMode === "local") {
      this.setData({ filtered: filterCourses(this.data.courses, this.data.selectedCategory, this.data.query) });
    } else {
      this.setData({
        filtered: [],
        remoteKeyword: keywordFor(this.data.selectedCategory, this.data.query)
      });
    }

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 3 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  setSourceMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode === this.data.sourceMode) return;
    this.setData({ sourceMode: mode });
    if (mode === "local") {
      this.setData({ filtered: filterCourses(this.data.courses, this.data.selectedCategory, this.data.query) });
    } else {
      this.setData({
        filtered: [],
        remoteKeyword: keywordFor(this.data.selectedCategory, this.data.query)
      });
    }
  },

  onQuery(e) {
    const query = e.detail.value;
    this.setData({ query });
    if (this.data.sourceMode === "local") {
      this.setData({ filtered: filterCourses(this.data.courses, this.data.selectedCategory, query) });
      return;
    }
    this.setData({ remoteKeyword: keywordFor(this.data.selectedCategory, query) });
  },

  setCat(e) {
    const cat = e.currentTarget.dataset.cat;
    this.setData({ selectedCategory: cat });
    if (this.data.sourceMode === "local") {
      this.setData({ filtered: filterCourses(this.data.courses, cat, this.data.query) });
      return;
    }
    this.setData({ remoteKeyword: keywordFor(cat, this.data.query) });
  },

  openBiliSearchWeb() {
    const kw = keywordFor(this.data.selectedCategory, this.data.query);
    const url = `https://search.bilibili.com/all?keyword=${encodeURIComponent(kw)}&order=click`;
    wx.navigateTo({
      url: `/pages/player/index?mode=web&title=${encodeURIComponent("B站搜索")}&src=${encodeURIComponent(url)}`
    });
  },

  switchToLocal() {
    this.setData({ sourceMode: "local" });
    this.setData({ filtered: filterCourses(this.data.courses, this.data.selectedCategory, this.data.query) });
  },

  openCourse(e) {
    const id = Number(e.currentTarget.dataset.id);
    const pool = this.data.courses;
    const course = pool.find((c) => Number(c.id) === id);
    if (!course) return;
    const url = course.webUrl || course.url;
    if (url) {
      wx.navigateTo({
        url: `/pages/player/index?mode=web&title=${encodeURIComponent(course.title)}&src=${encodeURIComponent(url)}`
      });
      return;
    }
    wx.showToast({ title: "该课程暂未配置播放地址", icon: "none" });
  }
});
