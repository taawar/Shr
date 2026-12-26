import yts from "yt-search";
import { sendYoutubeAudio } from "./play.js";

function extractYoutubeInfo(text) {
  const urlMatch = String(text || "").match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i,
  );
  if (!urlMatch) return null;

  const url = urlMatch[0].replace(/[),.;]+$/, "");
  const idMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );

  return {
    url,
    videoId: idMatch?.[1] || null,
  };
}

let handler = async (m, { sock, text, command, usedPrefix }) => {
  try {
    if (!text) {
      return m.reply(
        `*Download Audio Dari URL Youtube*\nContoh: ${usedPrefix + command} https://youtu.be/EZzZU2JNgJ8`,
      );
    }

    const info = extractYoutubeInfo(text);
    if (!info?.videoId) {
      return m.reply("Masukkan URL YouTube yang valid.");
    }

    await m.react("⏱️");

    let data = null;
    try {
      data = await yts({ videoId: info.videoId });
    } catch {}

    if (!data) {
      data = {
        title: "YouTube Audio",
        videoId: info.videoId,
        url: info.url,
        thumbnail: `https://i.ytimg.com/vi/${info.videoId}/hqdefault.jpg`,
      };
    }

    await sendYoutubeAudio(m, sock, data);
    await m.react("✅");
  } catch (err) {
    await m.react("❌");
    const msg = err?.stderr || err?.message || String(err);
    await m.reply("Gagal mengunduh audio:\n" + msg);
  }
};

handler.command = ["ytmp3", "yta"];
export default handler;
