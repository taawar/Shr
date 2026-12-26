import yts from "yt-search";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const COOKIES_PATH = path.join(process.cwd(), "data", "cookies.txt");
const TRASH_DIR = path.join(process.cwd(), "data", "trash");
const ALLOWED_HEIGHTS = [144, 240, 360, 480, 720, 1080];
const YTDLP_BIN = fs.existsSync("/usr/local/bin/yt-dlp")
  ? "/usr/local/bin/yt-dlp"
  : "yt-dlp";

function createTempCookies(fileId) {
  if (!fs.existsSync(COOKIES_PATH)) return null;
  if (!fs.existsSync(TRASH_DIR)) {
    fs.mkdirSync(TRASH_DIR, { recursive: true });
  }
  const tempCookies = path.join(TRASH_DIR, `${fileId}.cookies.txt`);
  fs.copyFileSync(COOKIES_PATH, tempCookies);
  return tempCookies;
}

function cleanupTempFiles(fileId) {
  try {
    if (!fs.existsSync(TRASH_DIR)) return;
    for (const file of fs.readdirSync(TRASH_DIR)) {
      if (file.startsWith(fileId)) {
        fs.unlinkSync(path.join(TRASH_DIR, file));
      }
    }
  } catch {}
}

function baseArgs(tempCookies = null) {
  const args = [
    "--no-playlist",
    "--no-warnings",
    "--js-runtimes",
    `node:${process.execPath}`,
  ];

  if (tempCookies) {
    args.push("--cookies", tempCookies);
  }

  return args;
}

function extractInput(input) {
  const text = String(input || "").trim();

  const urlMatch = text.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i,
  );

  const url = urlMatch?.[0]?.replace(/[),.;]+$/, "") || null;
  const rest = (urlMatch ? text.replace(urlMatch[0], "") : text).trim();
  const idMatch = url
    ? url.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
      )
    : null;

  if (!rest) {
    return {
      url,
      videoId: idMatch?.[1] || null,
      requestedHeight: 720,
      requestedQuality: "720p",
      isExplicit: false,
    };
  }

  const token = rest.split(/\s+/)[0];
  const numMatch = token.match(/^(\d{2,4})p?$/i);
  const requestedHeight = numMatch ? Number(numMatch[1]) : null;
  const requestedQuality = numMatch ? `${numMatch[1]}p` : token;

  return {
    url,
    videoId: idMatch?.[1] || null,
    requestedHeight,
    requestedQuality,
    isExplicit: true,
  };
}

const safeFileName = (value) =>
  String(value || "youtube-video")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);

function formatQualityList(heights, requestedQuality, usedPrefix, command, url) {
  const lines = heights.map((h, i) => `${i + 1}. ${h}p`).join("\n");
  return [
    `Kualitas video (${requestedQuality}) tidak ditemukan, berikut kualitas yang tersedia:`,
    lines,
    "",
    `Contoh: ${usedPrefix + command} ${url} ${heights[heights.length - 1] || 720}p`,
  ].join("\n");
}

async function getAvailableQualities(url) {
  const fileId = crypto.randomUUID();
  const tempCookies = createTempCookies(fileId);
  const args = [...baseArgs(tempCookies), "--dump-single-json", "--no-download", url];
  let stdout;
  try {
    ({ stdout } = await execFileAsync(YTDLP_BIN, args, {
      timeout: 60000,
      maxBuffer: 25 * 1024 * 1024,
    }));
  } finally {
    cleanupTempFiles(fileId);
  }

  const info = JSON.parse(stdout);
  const rawHeights = (info.formats || [])
    .filter((f) => f.vcodec && f.vcodec !== "none" && typeof f.height === "number")
    .map((f) => {
      if (typeof f.width === "number" && f.width > 0 && f.width < f.height) {
        return f.width;
      }
      return f.height;
    })
    .filter((h) => h >= 144 && h <= 1080);

  const heights = [...new Set(rawHeights)].sort((a, b) => a - b);
  return {
    heights,
    title: info.title || null,
    author: info.channel || info.uploader || null,
  };
}

async function downloadVideo(url, height, isExplicit) {
  if (!fs.existsSync(TRASH_DIR)) {
    fs.mkdirSync(TRASH_DIR, { recursive: true });
  }

  const fileId = crypto.randomUUID();
  const outputTemplate = path.join(TRASH_DIR, `${fileId}.%(ext)s`);
  const outputFile = path.join(TRASH_DIR, `${fileId}.mp4`);

  const formatSelector = isExplicit
    ? `bestvideo[height=${height}][ext=mp4]+bestaudio[ext=m4a]/` +
      `best[height=${height}][ext=mp4]/` +
      `bestvideo[height=${height}]+bestaudio/` +
      `best[height=${height}]/` +
      `bestvideo[width=${height}][ext=mp4]+bestaudio[ext=m4a]/` +
      `bestvideo[width=${height}]+bestaudio/` +
      `best[width=${height}]`
    : `bestvideo[height<=${height}][ext=mp4]+bestaudio[ext=m4a]/` +
      `best[height<=${height}][ext=mp4]/` +
      `bestvideo[height<=${height}]+bestaudio/` +
      `best[height<=${height}]/best`;

  const tempCookies = createTempCookies(fileId);
  const args = [
    ...baseArgs(tempCookies),
    "-f",
    formatSelector,
    "--merge-output-format",
    "mp4",
    "-o",
    outputTemplate,
    url,
  ];

  try {
    await execFileAsync(YTDLP_BIN, args, {
      timeout: 180000,
      maxBuffer: 10 * 1024 * 1024,
    });
    if (!fs.existsSync(outputFile)) {
      throw new Error("File video tidak ditemukan setelah proses download.");
    }
    return fs.readFileSync(outputFile);
  } finally {
    cleanupTempFiles(fileId);
  }
}

const handler = async (m, { sock, command, usedPrefix, text }) => {
  try {
    if (!text) {
      return m.reply(
        [
          "Download video dari YouTube.",
          "",
          "Contoh:",
          `${usedPrefix + command} https://youtu.be/kX1O93X77d4 720p`,
          `${usedPrefix + command} https://youtu.be/kX1O93X77d4 720`,
          "",
          "Kualitas:",
          "144p, 240p, 360p, 480p, 720p, 1080p",
          "",
          "kalau gada kualitasnya otomatis ke 720p",
        ].join("\n"),
      );
    }

    const { url, videoId, requestedHeight, requestedQuality, isExplicit } =
      extractInput(text);

    if (!url || !videoId) {
      return m.reply("Masukkan URL YouTube yang valid.");
    }

    await m.react("⏳");

    if (isExplicit && !ALLOWED_HEIGHTS.includes(requestedHeight)) {
      const info = await getAvailableQualities(url);
      await m.react("✅");
      if (!info.heights.length) {
        return m.reply(`Kualitas video (${requestedQuality}) tidak ditemukan.`);
      }
      return m.reply(
        formatQualityList(info.heights, requestedQuality, usedPrefix, command, url),
      );
    }

    let meta = null;
    try {
      meta = await yts({ videoId });
    } catch {}

    let buffer;
    try {
      buffer = await downloadVideo(url, requestedHeight, isExplicit);
    } catch (err) {
      const detail = `${err?.stderr || ""} ${err?.message || ""}`;
      if (isExplicit && /Requested format is not available/i.test(detail)) {
        const info = await getAvailableQualities(url);
        await m.react("✅");
        if (!info.heights.length) {
          return m.reply(`Kualitas video (${requestedQuality}) tidak ditemukan.`);
        }
        return m.reply(
          formatQualityList(info.heights, requestedQuality, usedPrefix, command, url),
        );
      }
      throw err;
    }

    const title = meta?.title || "YouTube Video";
    const author = meta?.author?.name || "YouTube";
    const caption = `*${title}* (${requestedQuality})\n@${author}`;
    const filename = `${safeFileName(title)}.mp4`;

    if (buffer.length > 50 * 1024 * 1024) {
      await sock.sendMessage(
        m.chat,
        {
          document: buffer,
          fileName: filename,
          mimetype: "video/mp4",
          caption: `${caption}\n> File di atas 50 MB dikirim sebagai dokumen.`,
        },
        { quoted: m },
      );
    } else {
      await sock.sendMessage(
        m.chat,
        {
          video: buffer,
          mimetype: "video/mp4",
          caption,
        },
        { quoted: m },
      );
    }

    await m.react("✅");
  } catch (error) {
    console.error("[YTMP4]", error);
    await m.react("❌");
    return m.reply("Gagal mengunduh video YouTube.");
  }
};

handler.command = ["ytv", "ytmp4"];

export default handler;
