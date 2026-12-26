import axios from "axios";
import FormData from "form-data";

let handler = async (m, { sock, command, usedPrefix }) => {
  let q = m.quoted ? m.quoted : m;
  
  let msgContent = q.message || q;
  if (msgContent.documentWithCaptionMessage) msgContent = msgContent.documentWithCaptionMessage.message;
  if (msgContent.viewOnceMessageV2) msgContent = msgContent.viewOnceMessageV2.message;
  
  let targetMedia = msgContent.imageMessage || msgContent.videoMessage || msgContent.audioMessage || msgContent.stickerMessage || msgContent.documentMessage || null;
  let mime = targetMedia ? targetMedia.mimetype : (q.msg || q).mimetype || "";
  
  if (!mime) return m.reply(`*Example:* ${usedPrefix + command} *[send/reply media]*`);
  
  await m.reply("Uploading. . .");
  
  try {
    if (q.mediaType === null && targetMedia) {
      q.mediaType = Object.keys(msgContent).find(k => k.endsWith('Message'));
    }

    let mediaBuffer = await q.download();
    if (!mediaBuffer) return m.reply(`❌ Gagal mendownload media`);

    let extension = mime.split("/")[1] || "bin";
    let fileName = `upload_${Date.now()}.${extension}`;

    let link = await atharsUpload(mediaBuffer, fileName);

    let caption = `*Succes Upload*\n\n`;
    caption += `- Link : ${link}\n`;
    caption += `- Size : ${(mediaBuffer.length / 1024).toFixed(2)} KB\n`;
    caption += `- Expired : No Expired`;
    
    await m.reply(caption);

  } catch (e) {
    console.error(e);
    m.reply(`❌ Terjadi error saat upload: ${e.message}`);
  }
};

handler.command = ["upload", "tr", "athars"]

export default handler;

async function atharsUpload(buffer, fileName) {
  const form = new FormData();
  form.append("file", buffer, fileName);

  const res = await axios.post("https://athars.space/upload.php", form, {
    headers: {
      ...form.getHeaders(),
      "User-Agent": "Mozilla/5.0",
      Accept: "*/*"
    },
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    timeout: 30000
  });

  const output = res.data;
  if (typeof output === "string" && output.trim().startsWith("http")) {
    return output.trim();
  }
  if (typeof output === "string") {
    return `https://athars.space/${output.trim()}`;
  }
  throw new Error("Failed to generate valid URL");
}