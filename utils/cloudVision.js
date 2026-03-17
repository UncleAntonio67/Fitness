function ensureCloudInited() {
  if (!wx.cloud || typeof wx.cloud.init !== "function") {
    const err = new Error("Cloud not available. Enable Cloud Development in DevTools.");
    err.code = "NO_CLOUD";
    throw err;
  }
  // Guard against repeated init in page lifecycle.
  if (!wx.cloud.__mygym_inited) {
    wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
    wx.cloud.__mygym_inited = true;
  }
}

async function chooseOneImage({ sourceType } = {}) {
  return new Promise((resolve, reject) => {
    const st = Array.isArray(sourceType) && sourceType.length ? sourceType : ["camera", "album"];
    // Prefer chooseMedia (newer); fall back to chooseImage if needed.
    if (typeof wx.chooseMedia === "function") {
      wx.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: st,
        success: (res) => {
          const item = res && res.tempFiles && res.tempFiles[0];
          const filePath = item && item.tempFilePath;
          if (!filePath) return reject(new Error("Missing tempFilePath from chooseMedia."));
          resolve(filePath);
        },
        fail: (e) => reject(e)
      });
      return;
    }

    wx.chooseImage({
      count: 1,
      sourceType: st,
      success: (res) => {
        const filePath = res && res.tempFilePaths && res.tempFilePaths[0];
        if (!filePath) return reject(new Error("Missing tempFilePath from chooseImage."));
        resolve(filePath);
      },
      fail: (e) => reject(e)
    });
  });
}

async function compressImageIfPossible(filePath) {
  if (!filePath) return filePath;
  if (typeof wx.compressImage !== "function") return filePath;
  return new Promise((resolve) => {
    wx.compressImage({
      src: filePath,
      quality: 70,
      success: (res) => resolve((res && res.tempFilePath) || filePath),
      fail: () => resolve(filePath)
    });
  });
}

async function uploadImageToCloud(filePath, { folder }) {
  ensureCloudInited();
  const compressedPath = await compressImageIfPossible(filePath);
  const ext = (String(compressedPath).match(/\.(jpg|jpeg|png|webp|heic|heif)$/i) || [])[0] || ".jpg";
  const cloudPath = `${folder || "scan"}/${Date.now()}_${Math.floor(Math.random() * 1e6)}${ext}`;
  const up = await wx.cloud.uploadFile({ cloudPath, filePath: compressedPath });
  if (!up || !up.fileID) {
    const err = new Error("Upload failed: missing fileID.");
    err.code = "UPLOAD_FAILED";
    throw err;
  }
  return up.fileID;
}

async function callVisionFunction(data) {
  ensureCloudInited();

  let res = null;
  try {
    res = await wx.cloud.callFunction({
      name: "vision",
      data
    });
  } catch (e) {
    const raw = (e && (e.errMsg || e.message)) || "";
    const msg = String(raw || "");

    // The most common failure in DevTools is that the cloud function isn't deployed
    // to the currently-selected env (or env isn't bound). Make this actionable.
    if (/FUNCTION_NOT_FOUND/i.test(msg) || /FunctionName parameter could not be found/i.test(msg)) {
      const err = new Error(
        "云函数 vision 未部署或未绑定当前云环境。请在微信开发者工具 -> 云开发 中上传并部署 cloudfunctions/vision，并确认当前选择的云环境正确，然后重试。"
      );
      err.code = "FUNCTION_NOT_FOUND";
      throw err;
    }

    const err = new Error(msg || "cloud.callFunction failed.");
    err.code = (e && (e.errCode || e.code)) || "CALLFUNCTION_FAILED";
    throw err;
  }

  const result = res && res.result;
  if (result && result.ok) return result;
  const err = new Error((result && result.error && result.error.message) || "Vision function failed.");
  err.code = (result && result.error && result.error.code) || "VISION_FAILED";
  throw err;
}

async function recognizeExerciseFromImage({ hintText, exerciseNames }) {
  return recognizeExerciseFromImageWithOptions({ hintText, exerciseNames });
}

async function recognizeDietFromImage({ hintText }) {
  return recognizeDietFromImageWithOptions({ hintText });
}

async function recognizeExerciseFromImageWithOptions({ hintText, exerciseNames, sourceType }) {
  const filePath = await chooseOneImage({ sourceType });
  return recognizeExerciseFromFilePath({ filePath, hintText, exerciseNames });
}

async function recognizeDietFromImageWithOptions({ hintText, sourceType }) {
  const filePath = await chooseOneImage({ sourceType });
  return recognizeDietFromFilePath({ filePath, hintText });
}

async function recognizeExerciseFromFilePath({ filePath, hintText, exerciseNames }) {
  const fileID = await uploadImageToCloud(filePath, { folder: "scan/exercise" });
  const r = await callVisionFunction({
    task: "exercise",
    fileID,
    hintText: String(hintText || ""),
    exerciseNames: Array.isArray(exerciseNames) ? exerciseNames : []
  });
  return r && r.data && r.data.picked;
}

async function recognizeDietFromFilePath({ filePath, hintText }) {
  const fileID = await uploadImageToCloud(filePath, { folder: "scan/diet" });
  const r = await callVisionFunction({
    task: "diet",
    fileID,
    hintText: String(hintText || "")
  });
  return r && r.data;
}

async function recognizeExerciseFromText({ hintText, exerciseNames }) {
  const r = await callVisionFunction({
    task: "exercise_text",
    hintText: String(hintText || ""),
    exerciseNames: Array.isArray(exerciseNames) ? exerciseNames : []
  });
  return r && r.data && r.data.picked;
}

async function recognizeDietFromText({ hintText }) {
  const r = await callVisionFunction({
    task: "diet_text",
    hintText: String(hintText || "")
  });
  return r && r.data;
}

module.exports = {
  recognizeExerciseFromImage,
  recognizeExerciseFromImageWithOptions,
  recognizeExerciseFromFilePath,
  recognizeDietFromImage,
  recognizeDietFromImageWithOptions,
  recognizeDietFromFilePath,
  recognizeExerciseFromText,
  recognizeDietFromText
};
