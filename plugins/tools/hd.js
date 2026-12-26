import crypto from "crypto";
import sharp from "sharp";
import axios from "axios";

let handler = async (m, { sock, usedPrefix, command }) => {
  try {
    const q = m.quoted ? m.quoted : m;
    const mime = (q.msg || q).mimetype || "";

    if (!/image/i.test(mime)) {
      return m.reply(
        `Reply foto yang mau di HD in dengan ${usedPrefix + command}`
      );
    }

    m.reply("Sebentar..., proses enhance agak lama ⏳");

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
handler.help = ["hd"];
handler.tags = ["tools"];
handler.limit = 2;

export default handler;

const API = "https://a.android.api.remini.ai/v1/mobile";
const ORACLE = "https://api.remini.ai/v1/mobile/oracle";

function genId() {
  const a = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  return {
    android_id: a,
    aaid: crypto.randomUUID(),
    backup_persistent_id: a + "_com.bigwinepot.nwdn.international",
    non_backup_persistent_id: crypto.randomUUID()
  };
}

let dev = genId();
let token = null;

function bh(extra) {
  return {
    "bsp-id": "com.bigwinepot.nwdn.international.android",
    "build-number": "202514479",
    "build-version": "3.7.1020",
    country: "US",
    "device-manufacturer": "Samsung",
    "device-model": "SM-G998B",
    "device-type": "6.8",
    language: "en",
    locale: "en_US",
    "os-version": "33",
    platform: "Android",
    timezone: "America/New_York",
    "android-id": dev.android_id,
    aaid: dev.aaid,
    "accept-encoding": "gzip",
    "user-agent": "okhttp/4.12.0",
    ...(extra || {})
  };
}
function ah(extra) {
  const h = bh(extra);
  if (token) h["identity-token"] = token;
  return h;
}
async function auth() {
  dev = genId();

  const r = await axios.get(ORACLE + "/setup", {
    headers: bh({
      "first-install-timestamp": Math.floor(Date.now() / 1000) + "E9",
      "backup-persistent-id": dev.backup_persistent_id,
      "non-backup-persistent-id": dev.non_backup_persistent_id,
      environment: "Production",
      "settings-response-version": "v2",
      "is-app-running-in-background": "false",
      "is-old-user": "true",
      "app-set-id": "d44bd45a-a45d-4470-9674-7348a8e3fb71"
    })
  });

  const d = r.data;
  token = d?.settings?.__identity__?.token;

  if (!token) throw new Error("No token");

  await axios.get(API + "/users/@me", {
    headers: ah()
  });
}
async function reminiHD(buffer, mime = "image/jpeg") {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error("Invalid buffer");
  }

  await auth();

  const md5 = crypto.createHash("md5").update(buffer).digest("base64");

  let meta = {
    size: buffer.length
  };

  try {
    const m = await sharp(buffer).metadata();
    meta.width = m.width;
    meta.height = m.height;
  } catch {}

  const taskR = await axios.post(
    API + "/tasks",
    {
      image_content_type: mime,
      image_md5: md5,
      feature: {
        type: "enhance",
        models: []
      },
      metadata: meta,
      options: {
        high_quality_output: false,
        save_input: true
      }
    },
    {
      headers: ah({
        "content-type": "application/json; charset=UTF-8"
      })
    }
  );

  const taskD = taskR.data;

  if (!taskD.task_id || !taskD.upload_url) {
    throw new Error("Failed create task");
  }

  await axios.put(taskD.upload_url, buffer, {
    headers: {
      ...taskD.upload_headers,
      "Content-Length": String(buffer.length),
      "User-Agent": "okhttp/4.12.0"
    }
  });

  await axios.post(API + "/tasks/" + taskD.task_id + "/process", null, {
    headers: ah({
      "content-length": "0"
    })
  });

  let url = null;

  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 5000));

    const pr = await axios.get(API + "/tasks/" + taskD.task_id, {
      headers: ah()
    });

    const pd = pr.data;

    if (pd.status === "completed") {
      const out = pd?.result?.outputs?.[0]?.url;
      if (out) {
        url = out;
        break;
      }
    }

    if (["failed", "error"].includes(pd.status)) {
      throw new Error("Task failed");
    }
  }

  if (!url) {
    throw new Error("No output URL");
  }

  return url;
}