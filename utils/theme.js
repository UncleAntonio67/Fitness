const THEMES = {
  emerald: {
    key: "emerald",
    name: "绿宝石",
    primary: "#059669",
    primary2: "#10B981",
    gradientFrom: "#D1FAE5",
    gradientTo: "rgba(251, 253, 255, 0)"
  },
  ocean: {
    key: "ocean",
    name: "海洋蓝",
    primary: "#2563EB",
    primary2: "#3B82F6",
    gradientFrom: "#DBEAFE",
    gradientTo: "rgba(251, 253, 255, 0)"
  },
  night: {
    key: "night",
    name: "夜航黑",
    primary: "#0F172A",
    primary2: "#334155",
    gradientFrom: "#E2E8F0",
    gradientTo: "rgba(251, 253, 255, 0)"
  }
};

function normalizeThemeKey(key) {
  if (typeof key !== "string") return "emerald";
  if (THEMES[key]) return key;
  return "emerald";
}

function getTheme(key) {
  return THEMES[normalizeThemeKey(key)];
}

function themeVarsInline(themeKey) {
  const t = getTheme(themeKey);
  return `--primary:${t.primary};--primary-2:${t.primary2};`;
}

module.exports = {
  THEMES,
  normalizeThemeKey,
  getTheme,
  themeVarsInline
};

