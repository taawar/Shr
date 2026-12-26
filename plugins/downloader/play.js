import yts from "yt-search";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const COOKIES_PATH = path.join(process.cwd(), "data", "cookies.txt");
const TRASH_DIR = path.join(process.cwd(), "data", "trash");
const YTDLP_BIN = fs.existsSync("/usr/local/bin/yt-dlp")
  ? "/usr/local/bin/yt-dlp"
  : "yt-dlp";

export async function downloadAudio(url) {
  if (!fs.existsSync(TRASH_DIR)) {
    fs.mkdirSync(TRASH_DIR, { recursive: true });
  }

  const fileId = crypto.randomUUID();
  const outputTemplate = path.join(TRASH_DIR, `${fileId}.%(ext)s`);
  const outputFile = path.join(TRASH_DIR, `${fileId}.mp3`);

  const args = [
    "--no-playlist",
    "--no-warnings",
    "--js-runtimes",
    `node:${process.execPath}`,
    "-x",
    "--audio-format",
    "mp3",
    "--audio-quality",
    "128K",
    "-o",
    outputTemplate,
  ];

  if (fs.existsSync(COOKIES_PATH)) {
    const tempCookies = path.join(TRASH_DIR, `${fileId}.cookies.txt`);
    fs.copyFileSync(COOKIES_PATH, tempCookies);
    args.push("--cookies", tempCookies);
  }

  args.push(url);

  try {
    await execFileAsync(YTDLP_BIN, args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 });
    if (!fs.existsSync(outputFile)) {
      throw new Error("File audio tidak ditemukan setelah proses download.");
    }
    return fs.readFileSync(outputFile);
  } finally {
    try {
      for (const file of fs.readdirSync(TRASH_DIR)) {
        if (file.startsWith(fileId)) {
          fs.unlinkSync(path.join(TRASH_DIR, file));
        }
      }
    } catch {}
  }
}

export async function sendYoutubeAudio(m, sock, data) {
  const buffer = await downloadAudio(data.url);

  await sock.sendMessage(
    m.chat,
    {
      image: {
        url: data.thumbnail || data.image,
      },
      caption:
        `\`${data.title}\`\n` +
        (data.videoId ? `* ID: ${data.videoId}\n` : "") +
        (data.timestamp ? `* Duration: ${data.timestamp} (${data.seconds})\n` : "") +
        (data.ago ? `* Release: ${data.ago}\n` : "") +
        (data.views ? `* Views: ${data.views.toLocaleString("id-ID")}\n` : "") +
        (data.author?.name ? `* Channel: ${data.author.name}\n` : "") +
        (data.url ? `* URL: ${data.url}\n` : "") +
        `_Audio Sedang dikirim Harap tunggu..._`,
    },
    {
      quoted: m,
    },
  );

  await sock.sendMessage(
    m.chat,
    {
      audio: buffer,
      mimetype: "audio/mpeg",
      ptt: false,
    },
    {
      quoted: m,
    },
  );
}

let handler = async (m, { sock, text, command, usedPrefix }) => {
  try {
    if (!text) {
      return m.reply(`*Download Lagu Dari Youtube*\nContoh: ${usedPrefix + command} Monolog`);
    }

    const search = await yts(text);
    const data = search?.videos?.[0];

    if (!data) {
      return m.reply(`Lagu *${text}* tidak ditemukan di YouTube.`);
    }

    await m.react("⏱️");
    await sendYoutubeAudio(m, sock, data);
    await m.react("✅");
  } catch (err) {
    await m.react("❌");
    const msg = err?.stderr || err?.message || String(err);
    await m.reply("Gagal mengunduh audio:\n" + msg);
  }
};

handler.command = ["play"];
export default handler;
