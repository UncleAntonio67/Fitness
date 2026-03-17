# Cloud Functions

This project uses WeChat Cloud Development to keep model keys off the client.

## vision

`cloudfunctions/vision` accepts an uploaded image `fileID` and calls an OpenAI-compatible LLM (multimodal) to return:

- `task=exercise`: pick one exercise name from candidates (or `NONE`)
- `task=diet`: return JSON with calories and macros
- `task=exercise_text`: same as `exercise`, but based on `hintText` only (no image)
- `task=diet_text`: same as `diet`, but based on `hintText` only (no image)

### Required env vars (set in Cloud console)

- `LLM_PROVIDER`: `openai` (default) / `modelscope` (ModelScope API-Inference) / `hunyuan` (Tencent Hunyuan) / `ollama` (self-host, open-source)

- `LLM_BASE_URL`: e.g. `https://api.openai.com/v1` (OpenAI-compatible) or `http://<host>:11434` (Ollama)
- `LLM_MODEL`: e.g. `gpt-4o-mini` (OpenAI-compatible) or `llama3.2-vision` (Ollama multimodal)

If you use an OpenAI-compatible hosted API, set:

- `LLM_API_KEY`: provider API key (OpenAI-compatible)
- `MODELSCOPE_TOKEN`: alias for ModelScope SDK Token (optional, can use LLM_API_KEY instead)
- `HUNYUAN_API_KEY`: alias for Tencent Hunyuan API key (optional, can use LLM_API_KEY instead)

### ModelScope (魔塔) Quick Setup

ModelScope provides an OpenAI-compatible API called API-Inference.

- In the cloud function console, set:
  - `LLM_PROVIDER=modelscope`
  - `LLM_BASE_URL=https://api-inference.modelscope.cn/v1`
  - `LLM_MODEL=Qwen/Qwen2.5-VL-7B-Instruct` (or `Qwen/Qwen2.5-VL-72B-Instruct`)
  - `MODELSCOPE_TOKEN=<your ModelScope SDK Token>` (or set `LLM_API_KEY`)

Notes:
- Image tasks (`exercise` / `diet`) require a vision-capable model.
- If the provider cannot fetch WeChat temp URLs, set `LLM_IMAGE_MODE=base64`.
### Tencent Hunyuan Quick Setup

This cloud function supports Hunyuan via its OpenAI-compatible API.

- In the cloud function console, set:
  - `LLM_PROVIDER=hunyuan`
  - `LLM_BASE_URL=https://api.hunyuan.cloud.tencent.com/v1`
  - `LLM_MODEL=hunyuan-turbos-latest` (text) or a Hunyuan vision-capable model for image tasks
  - `HUNYUAN_API_KEY=<your key>` (or set `LLM_API_KEY`)

Notes:
- If the provider cannot fetch WeChat temp URLs, set `LLM_IMAGE_MODE=base64`.
### Ollama Quick Setup

If you want a fully open-source, keyless setup:

- Run Ollama on a server you control.
- In the cloud function console, set:
  - `LLM_PROVIDER=ollama`
  - `LLM_BASE_URL=http://<your-ollama-host>:11434`
  - `LLM_MODEL=llama3.2-vision` (image tasks) or any text-only model for `*_text` tasks
  - `ALLOW_HTTP=1` if you are using `http://` (recommended to use HTTPS in production)

Notes:
- For image tasks (`exercise` / `diet`), you must use a multimodal model.
- Ollama expects images as raw base64 strings. The cloud function already sends the correct format.
### Optional env vars

- `LLM_TIMEOUT_MS`: request timeout, default `45000`
- `LLM_IMAGE_MODE`: `url` (default) or `base64` (if provider can't fetch temp URLs)
- `LLM_AUTH_HEADER`: overrides `Authorization` header value for both providers (e.g. `Basic ...` or `Bearer ...`)
- `ALLOW_HTTP`: set to `1` to allow calling `http://...` endpoints (not recommended)
- `DELETE_UPLOADS`: set to `0` to keep uploaded images (default deletes after each call)

## sync

`cloudfunctions/sync` stores and retrieves user data in Cloud Database collections. It is used for cross-device sync.

### Collections (per OPENID doc id)

- `mygym_state_v1`: `userProfile`, `bodyMetrics`, `settings`, `nutritionTargets`, `fitnessGoals`
- `mygym_plans_v1`: `plans`
- `mygym_diet_v1`: `logs`
- `mygym_workout_checkins_v1`: `list`
- `mygym_metrics_history_v1`: `list`
- `mygym_calorie_history_v1`: `list`
- `mygym_course_videos_v1`: `map` (courseId -> cloud fileID)
