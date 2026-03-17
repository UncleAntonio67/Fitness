const storage = require("../../utils/storage");
const theme = require("../../utils/theme");
const data = require("../../utils/data");

function filterCourses(courses, category, query) {
  const q = (query || "").trim().toLowerCase();
  return (courses || []).filter((c) => {
    const catOk = category === "全部" ? true : c.category === category;
    const titleOk = q ? String(c.title || "").toLowerCase().includes(q) : true;
    return catOk && titleOk;
  });
}

function keywordFor(category, query) {
  const q = (query || "").trim();
  if (q) return q;
  if (category && category !== "全部") return `${category} 康复 拉伸`;
  return "康复 拉伸";
}

function getVideoMap() {
  const v = storage.safeGet("mygym_course_videos_v1");
  return v && typeof v === "object" ? v : {};
}

function withVideoFlags(list) {
  const map = getVideoMap();
  return Array.isArray(list) ? list.map((c) => ({ ...c, hasVideo: !!map[String(c.id)] })) : [];
}

Page({
  data: {
    themeVars: "",
    query: "",
    categories: ["全部", "腰背", "核心", "颈肩"],
    selectedCategory: "全部",
    courses: data.REHAB_COURSES,
    filtered: [],

    // External sources are removed by default because WebView/video domains
    // require platform configuration and are fragile. Keep this page self-contained.
    sourceMode: "local"
  },

  onLoad() {
    this.setData({
      filtered: withVideoFlags(filterCourses(this.data.courses, this.data.selectedCategory, this.data.query)),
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

    this.setData({ filtered: withVideoFlags(filterCourses(this.data.courses, this.data.selectedCategory, this.data.query)) });

    const tab = this.getTabBar && this.getTabBar();
    if (tab) {
      tab.setData({ selected: 3 });
      if (typeof tab.syncTheme === "function") tab.syncTheme(key);
    }
  },

  onQuery(e) {
    const query = e.detail.value;
    this.setData({ query });
    this.setData({ filtered: withVideoFlags(filterCourses(this.data.courses, this.data.selectedCategory, query)) });
  },

  setCat(e) {
    const cat = e.currentTarget.dataset.cat;
    this.setData({ selectedCategory: cat });
    this.setData({ filtered: withVideoFlags(filterCourses(this.data.courses, cat, this.data.query)) });
  },

  openCourse(e) {
    const id = Number(e.currentTarget.dataset.id);
    const pool = this.data.courses || [];
    const course = pool.find((c) => Number(c.id) === id);
    if (!course) return;
    wx.navigateTo({ url: `/pages/course/index?id=${encodeURIComponent(String(course.id))}` });
  }
});
