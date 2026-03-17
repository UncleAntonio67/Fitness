const http = require("http");
const https = require("https");
const { URL } = require("url");

const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

function normalizeBaseUrl(url) {
  const fallback = "https://api.openai.com/v1";
  if (typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

function requestJson({ url, method, headers, body, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const isHttps = u.protocol === "https:";
    const isHttp = u.protocol === "http:";
    if (!isHttps && !isHttp) {
      return reject(new Error(`Unsupported URL protocol: ${u.protocol}`));
    }

    // If you *must* use http (not recommended), set ALLOW_HTTP=1.
    if (isHttp && String(process.env.ALLOW_HTTP || "") !== "1") {
      const err = new Error("Refusing to call insecure http URL. Set ALLOW_HTTP=1 to override.");
      err.code = "INSECURE_HTTP";
      return reject(err);
    }

    const lib = isHttps ? https : http;
    const defaultPort = isHttps ? 443 : 80;
    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port ? Number(u.port) : defaultPort,
        path: `${u.pathname}${u.search}`,
        method: method || "POST",
        headers: {
          "content-type": "application/json",
          ...(headers || {})
        },
        timeout: timeoutMs || 30000
      },
      (res) => {
        const chunks = [];
        res.on("data", (d) => chunks.push(d));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch (e) {
            // keep null; caller can inspect raw
          }
          resolve({ statusCode: res.statusCode || 0, headers: res.headers || {}, raw, json });
        });
      }
    );
    req.on("error", (e) => reject(e));
    req.on("timeout", () => {
      req.destroy(new Error("HTTP timeout"));
    });
    if (body !== undefined) req.write(JSON.stringify(body));
    req.end();
  });
}

async function getTempImageUrlFromFileID(fileID) {
  const r = await cloud.getTempFileURL({ fileList: [fileID] });
  const item = r && r.fileList && r.fileList[0];
  const url = item && (item.tempFileURL || item.download_url);
  if (!url) {
    const err = new Error("Failed to get temp file URL.");
    err.code = "TEMP_URL_FAILED";
    throw err;
  }
  return url;
}

async function toBase64DataUrlFromFileID(fileID) {
  const r = await cloud.downloadFile({ fileID });
  const buf = r && r.fileContent;
  if (!buf) {
    const err = new Error("Failed to download file content.");
    err.code = "DOWNLOAD_FAILED";
    throw err;
  }
  // We don't reliably know mime here; most providers accept image/jpeg.
  return `data:image/jpeg;base64,${Buffer.from(buf).toString("base64")}`;
}

async function toRawBase64FromFileID(fileID) {
  const r = await cloud.downloadFile({ fileID });
  const buf = r && r.fileContent;
  if (!buf) {
    const err = new Error("Failed to download file content.");
    err.code = "DOWNLOAD_FAILED";
    throw err;
  }
  return Buffer.from(buf).toString("base64");
}

function safePick(arr, n) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, n);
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

async function callOpenAIChatCompletions({ baseUrl, apiKey, authorization, model, messages, maxTokens, temperature }) {
  const url = `${normalizeBaseUrl(baseUrl)}/chat/completions`;
  const headers = {};
  if (authorization) headers.Authorization = authorization;
  else if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await requestJson({
    url,
    headers,
    body: {
      model,
      messages,
      max_tokens: typeof maxTokens === "number" ? maxTokens : 512,
      temperature: typeof temperature === "number" ? temperature : 0.2
    },
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 45000
  });

  if (!res || typeof res.statusCode !== "number") {
    const err = new Error("Bad response from LLM request.");
    err.code = "BAD_RESPONSE";
    throw err;
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const msg =
      (res.json && res.json.error && res.json.error.message) ||
      (res.raw ? res.raw.slice(0, 500) : "HTTP error");
    const err = new Error(`LLM HTTP ${res.statusCode}: ${msg}`);
    err.code = "HTTP_ERROR";
    err.httpStatus = res.statusCode;
    throw err;
  }

  const content =
    res.json &&
    res.json.choices &&
    res.json.choices[0] &&
    res.json.choices[0].message &&
    res.json.choices[0].message.content;

  if (typeof content !== "string") {
    const err = new Error("LLM response missing content.");
    err.code = "NO_CONTENT";
    throw err;
  }
  return content.trim();
}

async function callOllamaChat({ baseUrl, model, messages, authorization, timeoutMs }) {
  const url = `${normalizeBaseUrl(baseUrl).replace(/\/v1$/i, "")}/api/chat`;
  const headers = {};
  if (authorization) headers.Authorization = authorization;
  const res = await requestJson({
    url,
    headers,
    body: {
      model,
      messages,
      stream: false
    },
    timeoutMs: timeoutMs || (Number(process.env.LLM_TIMEOUT_MS) || 45000)
  });

  if (!res || typeof res.statusCode !== "number") {
    const err = new Error("Bad response from Ollama request.");
    err.code = "BAD_RESPONSE";
    throw err;
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const msg = (res.json && res.json.error) || (res.raw ? res.raw.slice(0, 500) : "HTTP error");
    const err = new Error(`Ollama HTTP ${res.statusCode}: ${msg}`);
    err.code = "HTTP_ERROR";
    err.httpStatus = res.statusCode;
    throw err;
  }

  const content = res.json && res.json.message && res.json.message.content;
  if (typeof content !== "string") {
    const err = new Error("Ollama response missing content.");
    err.code = "NO_CONTENT";
    throw err;
  }
  return content.trim();
}

function envConfig() {
  const provider = String(process.env.LLM_PROVIDER || "openai").trim().toLowerCase();

  const defaultBaseUrl =
    provider === "hunyuan"
      ? "https://api.hunyuan.cloud.tencent.com/v1"
      : provider === "modelscope"
        ? "https://api-inference.modelscope.cn/v1"
        : "https://api.openai.com/v1";

  const defaultModel =
    provider === "hunyuan"
      ? "hunyuan-turbos-latest"
      : provider === "modelscope"
        ? "Qwen/Qwen2.5-VL-7B-Instruct"
        : "gpt-4o-mini";

  const baseUrl = process.env.LLM_BASE_URL || defaultBaseUrl;
  const apiKey =
    process.env.LLM_API_KEY || process.env.HUNYUAN_API_KEY || process.env.MODELSCOPE_TOKEN || "";
  const model = process.env.LLM_MODEL || defaultModel;

  const authHeader = String(process.env.LLM_AUTH_HEADER || "").trim();
  // If authHeader is not explicitly set, fall back to Bearer token when apiKey exists.
  const authorization = authHeader ? authHeader : apiKey ? `Bearer ${apiKey}` : "";

  return { baseUrl, apiKey, model, provider, authorization };
}

async function runExerciseTask({ fileID, hintText, exerciseNames }) {
  const cfg = envConfig();
  if (cfg.provider !== "ollama" && !cfg.authorization) {
    const err = new Error("Missing LLM_API_KEY / MODELSCOPE_TOKEN / HUNYUAN_API_KEY (or LLM_AUTH_HEADER) in cloud function env.");
    err.code = "NO_API_KEY";
    throw err;
  }

  const candidates = safePick(exerciseNames, 50).filter((x) => typeof x === "string" && x.trim());
  if (candidates.length === 0) {
    const err = new Error("Missing exercise candidates.");
    err.code = "NO_CANDIDATES";
    throw err;
  }
  const hint = String(hintText || "").trim();

  const isOllama = cfg.provider === "ollama";
  const imageMode = (process.env.LLM_IMAGE_MODE || (cfg.provider === "modelscope" ? "base64" : "url")).toLowerCase();
  const imageUrl = isOllama
    ? ""
    : imageMode === "base64"
      ? await toBase64DataUrlFromFileID(fileID)
      : await getTempImageUrlFromFileID(fileID);
  const rawBase64 = isOllama ? await toRawBase64FromFileID(fileID) : null;

  const userText = [
    "你是健身动作识别助手。",
    "请根据图片判断用户在做的动作，并从候选列表中选择一个最匹配的动作名称。",
    "只能输出一个动作名称，必须完全等于候选列表中的某一项。",
    "如果无法判断或不匹配，输出 NONE。",
    hint ? `补充描述（可选）：${hint}` : "",
    "",
    `候选：${candidates.join("、")}`
  ]
    .filter(Boolean)
    .join("\n");

  let content = "";
  if (cfg.provider === "ollama") {
    // Ollama expects images as raw base64 strings (no data: prefix).
    // If LLM_IMAGE_MODE=url is set, we still download and send base64 to keep compatibility.
    const img = rawBase64;
    content = await callOllamaChat({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      authorization: cfg.authorization,
      messages: [
        { role: "system", content: "You output only one line: the picked candidate, or NONE." },
        { role: "user", content: userText, images: [img] }
      ]
    });
  } else {
    content = await callOpenAIChatCompletions({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      authorization: cfg.authorization,
      model: cfg.model,
      maxTokens: 32,
      temperature: 0,
      messages: [
        { role: "system", content: "You output only one line: the picked candidate, or NONE." },
        {
          role: "user",
          content: [
            { type: "text", text: userText },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }
      ]
    });
  }

  const oneLine = content.split("\n")[0].trim();
  return { picked: oneLine };
}

async function runExerciseTextTask({ hintText, exerciseNames }) {
  const cfg = envConfig();
  if (cfg.provider !== "ollama" && !cfg.authorization) {
    const err = new Error("Missing LLM_API_KEY / MODELSCOPE_TOKEN / HUNYUAN_API_KEY (or LLM_AUTH_HEADER) in cloud function env.");
    err.code = "NO_API_KEY";
    throw err;
  }

  const candidates = safePick(exerciseNames, 50).filter((x) => typeof x === "string" && x.trim());
  if (candidates.length === 0) {
    const err = new Error("Missing exercise candidates.");
    err.code = "NO_CANDIDATES";
    throw err;
  }
  const hint = String(hintText || "").trim();
  if (!hint) {
    const err = new Error("Missing hintText.");
    err.code = "NO_TEXT";
    throw err;
  }

  const userText = [
    "You are a fitness exercise name matcher.",
    "Pick exactly ONE item from the candidate list.",
    "Output only the picked name (single line). If no match, output NONE.",
    "",
    `Candidates: ${candidates.join(" | ")}`,
    `User description: ${hint}`
  ].join("\n");

  let content = "";
  if (cfg.provider === "ollama") {
    content = await callOllamaChat({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      authorization: cfg.authorization,
      messages: [
        { role: "system", content: "Output only one line: the picked candidate, or NONE." },
        { role: "user", content: userText }
      ]
    });
  } else {
    content = await callOpenAIChatCompletions({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      authorization: cfg.authorization,
      model: cfg.model,
      maxTokens: 32,
      temperature: 0,
      messages: [
        { role: "system", content: "Output only one line: the picked candidate, or NONE." },
        { role: "user", content: userText }
      ]
    });
  }

  const oneLine = content.split("\n")[0].trim();
  return { picked: oneLine };
}

async function runDietTask({ fileID, hintText }) {
  const cfg = envConfig();
  if (cfg.provider !== "ollama" && !cfg.authorization) {
    const err = new Error("Missing LLM_API_KEY / MODELSCOPE_TOKEN / HUNYUAN_API_KEY (or LLM_AUTH_HEADER) in cloud function env.");
    err.code = "NO_API_KEY";
    throw err;
  }

  const hint = String(hintText || "").trim();

  const isOllama = cfg.provider === "ollama";
  const imageMode = (process.env.LLM_IMAGE_MODE || (cfg.provider === "modelscope" ? "base64" : "url")).toLowerCase();
  const imageUrl = isOllama
    ? ""
    : imageMode === "base64"
      ? await toBase64DataUrlFromFileID(fileID)
      : await getTempImageUrlFromFileID(fileID);
  const rawBase64 = isOllama ? await toRawBase64FromFileID(fileID) : null;

  const userText = [
    "你是营养师助手，需要根据图片估算一份餐食的热量与三大营养素。",
    "请严格输出 JSON（不要加代码块），字段如下：",
    "{",
    '  "name": "菜品名称",',
    '  "calories": 380,',
    '  "nutrients": { "p": 42, "c": 8, "f": 18 },',
    '  "description": "一句简短建议"',
    "}",
    "要求：",
    "- calories 为整数",
    "- p/c/f 为整数（单位 g）",
    "- description 20 字以内",
    hint ? `补充说明（可选）：${hint}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  let content = "";
  if (cfg.provider === "ollama") {
    const img = rawBase64;
    content = await callOllamaChat({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      authorization: cfg.authorization,
      messages: [
        { role: "system", content: "Return JSON only." },
        { role: "user", content: userText, images: [img] }
      ]
    });
  } else {
    content = await callOpenAIChatCompletions({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      authorization: cfg.authorization,
      model: cfg.model,
      maxTokens: 240,
      temperature: 0.2,
      messages: [
        { role: "system", content: "Return JSON only." },
        {
          role: "user",
          content: [
            { type: "text", text: userText },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }
      ]
    });
  }

  const obj = extractJsonObject(content);
  if (!obj) {
    const err = new Error("LLM did not return valid JSON.");
    err.code = "BAD_JSON";
    err.sample = content.slice(0, 500);
    throw err;
  }
  return obj;
}

async function runDietTextTask({ hintText }) {
  const cfg = envConfig();
  if (cfg.provider !== "ollama" && !cfg.authorization) {
    const err = new Error("Missing LLM_API_KEY / MODELSCOPE_TOKEN / HUNYUAN_API_KEY (or LLM_AUTH_HEADER) in cloud function env.");
    err.code = "NO_API_KEY";
    throw err;
  }

  const hint = String(hintText || "").trim();
  if (!hint) {
    const err = new Error("Missing hintText.");
    err.code = "NO_TEXT";
    throw err;
  }

  const userText = [
    "You are a nutrition assistant.",
    "Estimate calories and macros from the user's text description.",
    "Return JSON only (no markdown).",
    "{",
    '  \"name\": \"Dish name\",',
    "  \"calories\": 380,",
    "  \"nutrients\": { \"p\": 42, \"c\": 8, \"f\": 18 },",
    '  \"description\": \"Short hint\"',
    "}",
    "Requirements:",
    "- calories is integer",
    "- p/c/f are integers (grams)",
    "- description within 20 chars",
    "",
    `User description: ${hint}`
  ].join("\n");

  let content = "";
  if (cfg.provider === "ollama") {
    content = await callOllamaChat({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      authorization: cfg.authorization,
      messages: [
        { role: "system", content: "Return JSON only." },
        { role: "user", content: userText }
      ]
    });
  } else {
    content = await callOpenAIChatCompletions({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      authorization: cfg.authorization,
      model: cfg.model,
      maxTokens: 240,
      temperature: 0.2,
      messages: [
        { role: "system", content: "Return JSON only." },
        { role: "user", content: userText }
      ]
    });
  }

  const obj = extractJsonObject(content);
  if (!obj) {
    const err = new Error("LLM did not return valid JSON.");
    err.code = "BAD_JSON";
    err.sample = content.slice(0, 500);
    throw err;
  }
  return obj;
}

exports.main = async (event) => {
  const ctx = cloud.getWXContext();
  const task = String((event && event.task) || "").trim();
  const fileID = String((event && event.fileID) || "").trim();

  let response = null;
  try {
    if (!task) {
      response = { ok: false, error: { code: "BAD_TASK", message: "Missing task." } };
      return response;
    }

    if (task === "exercise") {
      if (!fileID) {
        response = { ok: false, error: { code: "NO_FILE", message: "Missing fileID." } };
        return response;
      }
      const r = await runExerciseTask({
        fileID,
        hintText: event && event.hintText,
        exerciseNames: event && event.exerciseNames
      });
      response = { ok: true, task, data: r, meta: { openid: ctx.OPENID } };
      return response;
    }

    if (task === "exercise_text") {
      const r = await runExerciseTextTask({
        hintText: event && event.hintText,
        exerciseNames: event && event.exerciseNames
      });
      response = { ok: true, task, data: r, meta: { openid: ctx.OPENID } };
      return response;
    }

    if (task === "diet") {
      if (!fileID) {
        response = { ok: false, error: { code: "NO_FILE", message: "Missing fileID." } };
        return response;
      }
      const r = await runDietTask({
        fileID,
        hintText: event && event.hintText
      });
      response = { ok: true, task, data: r, meta: { openid: ctx.OPENID } };
      return response;
    }

    if (task === "diet_text") {
      const r = await runDietTextTask({
        hintText: event && event.hintText
      });
      response = { ok: true, task, data: r, meta: { openid: ctx.OPENID } };
      return response;
    }

    response = { ok: false, error: { code: "BAD_TASK", message: `Unknown task: ${task}` } };
    return response;
  } catch (e) {
    response = {
      ok: false,
      error: {
        code: (e && e.code) || "ERROR",
        message: (e && e.message) || String(e || "Error")
      },
      meta: { openid: ctx.OPENID }
    };
    return response;
  } finally {
    // Privacy-by-default: remove uploaded images after recognition.
    // Set DELETE_UPLOADS=0 to keep files for debugging.
    if (fileID && String(process.env.DELETE_UPLOADS || "1") !== "0") {
      try {
        await cloud.deleteFile({ fileList: [fileID] });
      } catch (e) {
        // ignore
      }
    }
  }
};
