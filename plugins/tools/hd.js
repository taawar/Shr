import sharp from "sharp";
import axios from "axios";
import crypto from "node:crypto";

let handler = async (m, { sock, usedPrefix, command }) => {
  try {
    const q = m.quoted ? m.quoted : m;
    const mime = (q.msg || q).mimetype || "";

    if (!/image/i.test(mime)) {
      return m.reply(
        `Reply foto yang mau di HD in dengan ${usedPrefix + command}`
      );
    }

    await m.reply("Sebentar..., proses enhance agak lama ⏳");

    const media = await q.download();
    if (!media || !Buffer.isBuffer(media) || media.length === 0) {
      return m.reply("Gagal mengunduh gambar, coba kirim ulang fotonya.");
    }

    const normalizedMedia = await sharp(media).jpeg({ quality: 92 }).toBuffer();
    const start = Date.now();

    const url = await reminiHD(normalizedMedia, "image/jpeg");
    const res = await axios.get(url, { responseType: "arraybuffer" });
    const buffer = Buffer.from(res.data);

    const end = Date.now() - start;

    await sock.sendMessage(
      m.chat,
      {
        image: buffer,
        caption: `✅ HD selesai\nWaktu: ${end} ms`
      },
      { quoted: m }
    );

  } catch (e) {
    if (e?.response) {
      console.error("[HD API ERROR]", e.response.status, JSON.stringify(e.response.data));
    }
    await m.error(e, "terjadi kesalahan saat mengenchance, coba lagi nanti");
  }
};

handler.command = ["hd"];


export default handler;

async function reminiHD(buffer, mime = "image/jpeg") {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Invalid buffer");
  }

  const result = await reminiWeb(buffer, undefined, {
    inputMime: mime,
    outputMime: mime,
    download: false
  });

  return result.url;
}

const DEFAULT_BASE_URL = "https://app.remini.ai";
const URL_SETTINGS = "/api/v1/web/settings";
const URL_ME = "/api/v1/web/users/@me";
const URL_BULK_UPLOAD = "/api/v1/web/tasks/bulk-upload";

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_MAX_POLL_ATTEMPTS = 45;
const DEFAULT_MAX_RETRIES = 2;

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const TERMINAL_SUCCESS_STATUSES = new Set(["completed", "exported"]);
const TERMINAL_FAILURE_STATUSES = new Set(["failed", "error", "canceled", "cancelled"]);

const FORMAT_TO_MIME = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  tiff: "image/tiff",
  heif: "image/heic",
};

// Keys match remote_ai_pipeline_config from /api/v1/web/settings (enhance.v46).
export const AI_PRESETS = {
  faceEnhance: {
    base: { model: "remini" },
    v1: { model: "remini", pre_blur: 1.8 },
    v2: { model: "gfpgan" },
  },
  backgroundEnhance: {
    base: { model: "remini-tensorrt" },
    v1: { model: "rhino-tensorrt" },
  },
  faceLifting: {
    movie: "movie-style",
    glam: "glam-style",
    cute: "stylegan-v1",
    natural: "bendai-style",
    silk: "pinko-style",
    charm: "fa_charm_unet-style",
  },
  colorEnhance: {
    golden: "prism-expert-c",
    steady: "prism-blend",
    balanced: "prism-expert-a",
  },
};

export const DEFAULT_AI_PIPELINE = {
  face_enhance: { model: "remini" },
  background_enhance: { model: "rhino-tensorrt" },
  bokeh: {
    aperture_radius: "0.30",
    highlights: "0.25",
    vivid: "0.75",
    group_picture: "true",
    rescale_kernel_for_small_images: "true",
    apply_front_bokeh: "false",
  },
  jpeg_quality: 90,
};

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error("Aborted"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new Error("Aborted"));
      },
      { once: true }
    );
  });
}

function parseRetryAfterMs(value) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 60_000);
  }
  const dateMs = Date.parse(value);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, Math.min(dateMs - Date.now(), 60_000));
  }
  return null;
}

function backoffMs(attempt, baseMs = 1_000, maxMs = 15_000) {
  const exp = Math.min(maxMs, baseMs * 2 ** attempt);
  const jitter = crypto.randomInt(0, Math.max(1, Math.floor(exp * 0.25)));
  return Math.min(maxMs, exp + jitter);
}

function ensureHttpsUrl(rawUrl, label = "URL") {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid ${label}: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`${label} must use HTTPS.`);
  }
  return parsed;
}

function getAuthorizedContext(options = {}) {
  const accessToken = process.env.REMINI_WEB_ACCESS_TOKEN || "";

  const baseOrigin = ensureHttpsUrl(
    options.baseUrl ?? process.env.REMINI_WEB_BASE_URL ?? DEFAULT_BASE_URL,
    "baseUrl"
  ).origin;

  return {
    baseOrigin,
    apiHeaders: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
    },
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    pollIntervalMs: options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS,
    maxPollAttempts: options.maxPollAttempts ?? DEFAULT_MAX_POLL_ATTEMPTS,
    maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
    signal: options.signal,
  };
}

// Merge case-insensitively because server headers (Content-Type, x-goog-custom-time) are signed.
function mergeUploadHeaders(defaultHeaders, serverHeaders) {
  const merged = new Headers();
  for (const [k, v] of Object.entries(defaultHeaders || {})) {
    if (v !== undefined && v !== null && v !== "") merged.set(k, String(v));
  }
  if (serverHeaders && typeof serverHeaders === "object") {
    for (const [k, v] of Object.entries(serverHeaders)) {
      if (v !== undefined && v !== null && v !== "") merged.set(k, String(v));
    }
  }
  return merged;
}

async function readErrorSummary(res) {
  try {
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const json = await res.json();
      return json?.error_description || json?.message || json?.error || null;
    }
    const text = await res.text();
    return text ? text.slice(0, 300) : null;
  } catch {
    return null;
  }
}

async function request(url, init = {}, { timeoutMs = DEFAULT_TIMEOUT_MS, maxRetries = DEFAULT_MAX_RETRIES, label = url, signal } = {}) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Timeout after ${timeoutMs} ms`)), timeoutMs);
    const onAbort = () => controller.abort(signal.reason ?? new Error("Aborted"));
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.ok) return res;

      const detail = await readErrorSummary(res);
      if (res.status === 401 || res.status === 403) {
        const err = new Error(`Authorization failed (${res.status}) at ${label}${detail ? `: ${detail}` : ""}`);
        err.status = res.status;
        throw err;
      }

      if (RETRYABLE_STATUSES.has(res.status) && attempt < maxRetries) {
        const waitMs = res.status === 429
          ? (parseRetryAfterMs(res.headers.get("retry-after")) ?? backoffMs(attempt))
          : backoffMs(attempt);
        await sleep(waitMs, signal);
        continue;
      }

      const err = new Error(`HTTP ${res.status} at ${label}${detail ? `: ${detail}` : ""}`);
      err.status = res.status;
      throw err;
    } catch (err) {
      if (signal?.aborted) throw err;
      if (typeof err?.status === "number") throw err;
      if (attempt < maxRetries) {
        await sleep(backoffMs(attempt), signal);
        continue;
      }
      throw new Error(`Request failed at ${label}: ${err?.message || "unknown error"}`);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
  throw new Error(`Exhausted retries at ${label}`);
}

async function resolveInputBuffer(input, { timeoutMs, maxRetries, signal }) {
  if (Buffer.isBuffer(input)) {
    if (input.length === 0) throw new TypeError("Image buffer is empty.");
    return input;
  }
  if (typeof input === "string") {
    const parsed = ensureHttpsUrl(input, "input image URL");
    const res = await request(parsed.toString(), { method: "GET" }, { timeoutMs, maxRetries, label: "GET <input_image>", signal });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) throw new Error("Downloaded input image is empty.");
    return buf;
  }
  throw new TypeError("input must be a non-empty Buffer or HTTPS URL string.");
}

async function pollBulkTask(ctx, bulkUploadId, targetTaskId, { download = false, inputInfo = null } = {}) {
  const encodedId = encodeURIComponent(bulkUploadId);
  const { baseOrigin, apiHeaders, timeoutMs, pollIntervalMs, maxPollAttempts, maxRetries, signal } = ctx;

  for (let attempt = 0; attempt < maxPollAttempts; attempt++) {
    await sleep(pollIntervalMs, signal);

    const statusRes = await request(
      `${baseOrigin}${URL_BULK_UPLOAD}/${encodedId}`,
      { method: "GET", headers: apiHeaders },
      { timeoutMs, maxRetries, label: `GET ${URL_BULK_UPLOAD}/{id}`, signal }
    );

    const data = await statusRes.json();
    const list = Array.isArray(data?.task_list) ? data.task_list : [];
    const task = targetTaskId
      ? list.find((item) => item?.task_id === targetTaskId) ?? list[0]
      : list[0];
    const status = String(task?.status || "").toLowerCase();

    if (TERMINAL_SUCCESS_STATUSES.has(status)) {
      const output = task?.result?.outputs?.[0];
      if (!output?.url) {
        throw new Error(`Task completed without an output URL (status: ${status}).`);
      }

      const result = {
        bulkUploadId,
        taskId: task?.task_id ?? targetTaskId ?? null,
        status,
        url: output.url,
        contentType: output.content_type ?? null,
        hasWatermark: Boolean(output.has_watermark),
        aiModel: output.ai_model ?? null,
        aiPipeline: output.ai_pipeline ?? null,
        inputUrl: task?.result?.input_url ?? null,
        ...(inputInfo ? { inputInfo } : {}),
      };

      if (download) {
        const dlRes = await request(
          ensureHttpsUrl(output.url, "output URL").toString(),
          { method: "GET" },
          { timeoutMs, maxRetries, label: "GET <output_url>", signal }
        );
        const outBuffer = Buffer.from(await dlRes.arrayBuffer());
        const outMeta = await sharp(outBuffer).metadata();
        result.outputBuffer = outBuffer;
        result.outputInfo = {
          width: outMeta.width ?? null,
          height: outMeta.height ?? null,
          format: outMeta.format ?? null,
          size: outBuffer.length,
        };
      }

      return result;
    }

    if (TERMINAL_FAILURE_STATUSES.has(status)) {
      throw new Error(`Remini task failed with status "${status}".`);
    }
  }

  throw new Error(`Timed out waiting for Remini task "${bulkUploadId}" after ${maxPollAttempts} attempts.`);
}

export async function getReminiWebMe(options = {}) {
  const ctx = getAuthorizedContext(options);
  const res = await request(
    `${ctx.baseOrigin}${URL_ME}`,
    { method: "GET", headers: ctx.apiHeaders },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: `GET ${URL_ME}`, signal: ctx.signal }
  );
  return await res.json();
}

export async function getReminiWebSettings(options = {}) {
  const ctx = getAuthorizedContext(options);
  const res = await request(
    `${ctx.baseOrigin}${URL_SETTINGS}`,
    {
      method: "POST",
      headers: { ...ctx.apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        local_storage_id: options.localStorageId ?? crypto.randomUUID(),
        device_type: options.deviceType ?? "desktop",
        language: options.language ?? "id",
      }),
    },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: `POST ${URL_SETTINGS}`, signal: ctx.signal }
  );
  return await res.json();
}

// Requires an authorized token; never spoofs fingerprints or strips watermarks.
export async function reminiWeb(image, aiPipeline = DEFAULT_AI_PIPELINE, options = {}) {
  const ctx = getAuthorizedContext(options);
  const buffer = await resolveInputBuffer(image, ctx);

  let inputMime = options.inputMime || null;
  let inputInfo = null;
  if (!inputMime || options.includeInputInfo) {
    const meta = await sharp(buffer).metadata();
    inputMime = inputMime || FORMAT_TO_MIME[meta.format] || "image/jpeg";
    inputInfo = {
      width: meta.width ?? null,
      height: meta.height ?? null,
      format: meta.format ?? null,
      size: buffer.length,
    };
  }

  const outputMime = options.outputMime || "image/jpeg";
  const payload = {
    input_task_list: [
      {
        image_content_type: inputMime,
        output_content_type: outputMime,
        ai_pipeline: aiPipeline,
      },
    ],
  };

  const createRes = await request(
    `${ctx.baseOrigin}${URL_BULK_UPLOAD}`,
    {
      method: "POST",
      headers: { ...ctx.apiHeaders, "content-type": "application/json" },
      body: JSON.stringify(payload),
    },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: `POST ${URL_BULK_UPLOAD}`, signal: ctx.signal }
  );

  const created = await createRes.json();
  const bulkUploadId = created?.bulk_upload_id;
  const taskInfo = created?.task_list?.[0];
  if (!bulkUploadId || !taskInfo?.upload_url) {
    throw new Error("Bulk upload response missing bulk_upload_id or upload_url.");
  }

  // Omit Authorization on the signed GCS upload so bearer tokens never leave app.remini.ai.
  const uploadUrl = ensureHttpsUrl(taskInfo.upload_url, "upload_url").toString();
  const uploadHeaders = mergeUploadHeaders(
    {
      "content-type": inputMime,
      "content-length": String(buffer.length),
    },
    taskInfo.upload_headers
  );

  await request(
    uploadUrl,
    { method: "PUT", headers: uploadHeaders, body: buffer },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: "PUT <upload_url>", signal: ctx.signal }
  );

  // /process expects an empty body with content-length: 0.
  const encodedId = encodeURIComponent(bulkUploadId);
  await request(
    `${ctx.baseOrigin}${URL_BULK_UPLOAD}/${encodedId}/process`,
    {
      method: "POST",
      headers: {
        ...ctx.apiHeaders,
        "content-type": "application/json",
        "content-length": "0",
      },
    },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: `POST ${URL_BULK_UPLOAD}/{id}/process`, signal: ctx.signal }
  );

  return await pollBulkTask(ctx, bulkUploadId, taskInfo.task_id ?? null, {
    download: Boolean(options.download),
    inputInfo: inputInfo ?? { format: inputMime.split("/")[1] ?? null, size: buffer.length },
  });
}

// Re-runs format conversion or pipeline changes on an existing upload without re-uploading.
export async function reprocessReminiWeb(bulkUploadId, clientTaskId, options = {}) {
  if (!bulkUploadId || !clientTaskId) {
    throw new TypeError("bulkUploadId and clientTaskId are required.");
  }
  const ctx = getAuthorizedContext(options);
  const encodedId = encodeURIComponent(bulkUploadId);

  const body = {
    input_reprocess_list: [
      {
        ai_pipeline: options.aiPipeline ?? DEFAULT_AI_PIPELINE,
        client_task_id: clientTaskId,
        output_content_type: options.outputMime ?? "image/png",
      },
    ],
  };

  const res = await request(
    `${ctx.baseOrigin}${URL_BULK_UPLOAD}/${encodedId}/reprocess`,
    {
      method: "POST",
      headers: { ...ctx.apiHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    { timeoutMs: ctx.timeoutMs, maxRetries: ctx.maxRetries, label: `POST ${URL_BULK_UPLOAD}/{id}/reprocess`, signal: ctx.signal }
  );

  const data = await res.json();
  const newTaskId = data?.task_list?.[0]?.task_id;
  if (!newTaskId) {
    throw new Error("Reprocess response missing new task_id.");
  }

  return await pollBulkTask(ctx, bulkUploadId, newTaskId, {
    download: Boolean(options.download),
  });
}
