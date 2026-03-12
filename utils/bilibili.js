function stripHtml(s) {
  if (typeof s !== "string") return "";
  return s.replace(/<[^>]+>/g, "");
}

function normalizeCoverUrl(pic) {
  if (typeof pic !== "string") return "";
  const p = pic.trim();
  if (!p) return "";
  if (p.startsWith("//")) return "https:" + p;
  if (p.startsWith("http://") || p.startsWith("https://")) return p;
  return p;
}

function toWebUrl(bvid, arcurl) {
  // Prefer the mobile page; works better inside web-view.
  if (typeof bvid === "string" && bvid.trim()) {
    return `https://m.bilibili.com/video/${bvid.trim()}`;
  }
  if (typeof arcurl === "string" && arcurl.trim()) return arcurl.trim();
  return "";
}

function safeNumber(n, fallback) {
  const x = Number(n);
  return Number.isFinite(x) ? x : fallback;
}

function requestJson({ url, data, timeoutMs }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: "GET",
      data,
      timeout: timeoutMs || 15000,
      header: {
        "content-type": "application/json"
      },
      success: (res) => resolve(res),
      fail: (err) => reject(err)
    });
  });
}

async function searchVideos({ keyword, page, pageSize, order }) {
  const url = "https://api.bilibili.com/x/web-interface/search/type";
  const res = await requestJson({
    url,
    data: {
      search_type: "video",
      keyword: keyword || "",
      order: order || "click",
      page: page || 1,
      page_size: pageSize || 20
    }
  });

  if (!res || res.statusCode !== 200) {
    const err = new Error(`Bilibili HTTP ${res ? res.statusCode : "?"}`);
    err.code = "HTTP_ERROR";
    throw err;
  }

  const payload = res.data;
  if (!payload || payload.code !== 0 || !payload.data) {
    const err = new Error((payload && payload.message) || "Bilibili API error");
    err.code = "API_ERROR";
    throw err;
  }

  const result = Array.isArray(payload.data.result) ? payload.data.result : [];
  const items = result.map((it) => {
    const bvid = it.bvid || "";
    const title = stripHtml(it.title || "");
    const duration = it.duration || "";
    const views = typeof it.play === "string" ? it.play : String(it.play || "");
    const cover = normalizeCoverUrl(it.pic || "");
    const author = it.author || "";
    const webUrl = toWebUrl(bvid, it.arcurl);

    return {
      id: safeNumber(it.aid, Date.now() + Math.random()),
      bvid,
      category: "B站",
      title,
      duration,
      source: "Bilibili",
      views,
      author,
      cover,
      webUrl
    };
  });

  const total = safeNumber(payload.data.numResults, items.length);
  return { items, total };
}

async function topByPlay({ keyword, limit }) {
  const kw = (keyword || "").trim() || "康复";
  const pageSize = 20;
  const max = typeof limit === "number" ? Math.max(1, Math.min(200, limit)) : 100;
  const pages = Math.ceil(max / pageSize);

  const all = [];
  for (let p = 1; p <= pages; p++) {
    // eslint-disable-next-line no-await-in-loop
    const { items } = await searchVideos({ keyword: kw, page: p, pageSize, order: "click" });
    all.push(...items);
    if (all.length >= max) break;
  }
  return all.slice(0, max);
}

module.exports = {
  searchVideos,
  topByPlay
};

