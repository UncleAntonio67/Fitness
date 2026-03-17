const storage = require("./storage");

const DEFAULT_CFG = {
  // OpenAI-compatible API base. You can change it in-app (Profile page).
  // Examples:
  // - https://api.openai.com/v1
  // - https://api.deepseek.com/v1
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  apiKey: ""
};

function normalizeBaseUrl(url) {
  if (typeof url !== "string") return DEFAULT_CFG.baseUrl;
  const trimmed = url.trim();
  if (!trimmed) return DEFAULT_CFG.baseUrl;
  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

function getConfig() {
  const cfg = storage.safeGet("mygym_llm_config_v1");
  if (!cfg || typeof cfg !== "object") {
    return { ...DEFAULT_CFG };
  }
  return {
    baseUrl: normalizeBaseUrl(cfg.baseUrl || DEFAULT_CFG.baseUrl),
    model: String(cfg.model || DEFAULT_CFG.model).trim(),
    apiKey: String(cfg.apiKey || "").trim()
  };
}

function setConfig(nextCfg) {
  const merged = {
    ...DEFAULT_CFG,
    ...(nextCfg || {})
  };
  const normalized = {
    baseUrl: normalizeBaseUrl(merged.baseUrl),
    model: String(merged.model || DEFAULT_CFG.model).trim(),
    apiKey: String(merged.apiKey || "").trim()
  };
  storage.safeSet("mygym_llm_config_v1", normalized);
  return normalized;
}

function requestJson({ url, method, header, data, timeoutMs }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: method || "POST",
      header: {
        "content-type": "application/json",
        ...(header || {})
      },
      data,
      timeout: timeoutMs || 20000,
      success: (res) => resolve(res),
      fail: (err) => reject(err)
    });
  });
}

async function chatCompletions({ messages, temperature, maxTokens }) {
  const cfg = getConfig();

  // Allow self-hosted endpoints (e.g. local proxies) without API keys.
  // Keep a friendly error for common hosted providers when key is missing.
  if (!cfg.apiKey && /(^|\/\/)(api\.)?openai\.com\b|deepseek\.com\b/i.test(cfg.baseUrl)) {
    const err = new Error("缺少 API Key，请在【我的】页配置。");
    err.code = "NO_API_KEY";
    throw err;
  }

  const url = `${cfg.baseUrl}/chat/completions`;
  const authHeader = cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {};
  const res = await requestJson({
    url,
    data: {
      model: cfg.model,
      messages,
      temperature: typeof temperature === "number" ? temperature : 0.2,
      max_tokens: typeof maxTokens === "number" ? maxTokens : 256
    },
    header: {
      ...authHeader
    }
  });

  if (!res || typeof res.statusCode !== "number") {
    throw new Error("大模型返回异常。");
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const msg = (res.data && (res.data.error && res.data.error.message)) || JSON.stringify(res.data || {});
    const err = new Error(`LLM HTTP ${res.statusCode}: ${msg}`);
    err.code = "HTTP_ERROR";
    err.httpStatus = res.statusCode;
    throw err;
  }

  const content =
    res.data &&
    res.data.choices &&
    res.data.choices[0] &&
    res.data.choices[0].message &&
    res.data.choices[0].message.content;

  if (typeof content !== "string") {
    throw new Error("大模型响应缺少 content。");
  }
  return content.trim();
}

function extractJsonObject(text) {
  if (typeof text !== "string") return null;
  const t = text.trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = t.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch (e) {
    return null;
  }
}

async function pickExerciseFromText({ description, exerciseNames }) {
  const safeNames = Array.isArray(exerciseNames) ? exerciseNames.slice(0, 50) : [];
  const prompt = [
    "你是健身动作识别助手。",
    "从候选列表中选择一个最匹配用户描述的动作名称。",
    "只能输出一个动作名称，必须完全等于候选列表中的某一项。",
    "如果无法匹配，输出 NONE。",
    "",
    `候选：${safeNames.join("、")}`,
    `用户描述：${description || ""}`
  ].join("\n");

  const content = await chatCompletions({
    messages: [
      { role: "system", content: "You output only a single line with the answer." },
      { role: "user", content: prompt }
    ],
    temperature: 0,
    maxTokens: 32
  });

  return content.split("\n")[0].trim();
}

async function estimateDietFromText({ description }) {
  const prompt = [
    "你是营养师助手，需要根据用户描述估算一份餐食的热量与三大营养素。",
    "严格输出 JSON（不要代码块），字段如下：",
    "{",
    '  \"name\": \"菜品名称\",',
    "  \"calories\": 380,",
    "  \"nutrients\": { \"p\": 42, \"c\": 8, \"f\": 18 },",
    '  \"description\": \"一句简短建议\"',
    "}",
    "要求：",
    "- calories 为整数",
    "- p/c/f 为整数（单位 g）",
    "- description 20 字以内",
    "",
    `用户描述：${description || ""}`
  ].join("\n");

  const content = await chatCompletions({
    messages: [
      { role: "system", content: "Return JSON only." },
      { role: "user", content: prompt }
    ],
    temperature: 0.2,
    maxTokens: 240
  });

  const obj = extractJsonObject(content);
  if (!obj) {
    const err = new Error("大模型没有返回有效 JSON。");
    err.code = "BAD_JSON";
    throw err;
  }
  return obj;
}

module.exports = {
  getConfig,
  setConfig,
  chatCompletions,
  pickExerciseFromText,
  estimateDietFromText
};

