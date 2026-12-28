import axios from 'axios';
import FormData from 'form-data';
import crypto from 'node:crypto';

const VT_BASE = 'https://www.virustotal.com/api/v3';
const MAX_BYTES = 32 * 1024 * 1024;
const POLL_INTERVAL_MS = 4000;
const MAX_POLLS = 15;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const formatStats = (title, stats = {}, sha256 = '', link = '') => {
  const malicious = stats.malicious ?? 0;
  const suspicious = stats.suspicious ?? 0;
  const undetected = stats.undetected ?? 0;
  const harmless = stats.harmless ?? 0;
  const total = malicious + suspicious + undetected + harmless;

  const lines = [
    `*${title}*`,
    '',
    `- Malicious  : *${malicious}*`,
    `- Suspicious : *${suspicious}*`,
    `- Harmless   : *${harmless}*`,
    `- Undetected : *${undetected}*`,
    `- Total      : *${total}* engine`,
  ];

  if (sha256) lines.push('', `SHA-256: \`${sha256}\``);
  if (link) lines.push(`Report: ${link}`);
  return lines.join('\n');
};

let handler = async (m, { usedPrefix, command }) => {
  try {
    const apiKey = process.env.VT_API_KEY;
    if (!apiKey) {
      return m.reply('`VT_API_KEY` belum diset di `.env`.\nTambahkan `VT_API_KEY=api_key_kamu` dari akun VirusTotal.');
    }

    const q = m.quoted ? m.quoted : m;
    const msgContent = q.message || q;
    const targetMedia =
      msgContent.documentMessage ||
      msgContent.imageMessage ||
      msgContent.videoMessage ||
      msgContent.audioMessage ||
      msgContent.stickerMessage ||
      null;
    const mime = targetMedia?.mimetype || (q.msg || q).mimetype || '';

    if (!mime) {
      return m.reply(`Reply file/media yang mau discan dengan *${usedPrefix + command}*`);
    }

    await m.reply('Mengecek file ke VirusTotal...');

    const buffer = await q.download();
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      return m.reply('Gagal mengunduh file.');
    }

    if (buffer.length > MAX_BYTES) {
      return m.reply('Ukuran file melebihi batas upload standar VirusTotal (32 MB).');
    }

    const headers = { 'x-apikey': apiKey };
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const fileName = targetMedia?.fileName || q.fileName || `scan_${Date.now()}.${mime.split('/')[1]?.split(';')[0] || 'bin'}`;
    const reportUrl = `https://www.virustotal.com/gui/file/${sha256}`;

    try {
      const existing = await axios.get(`${VT_BASE}/files/${sha256}`, { headers, timeout: 20000 });
      const stats = existing.data?.data?.attributes?.last_analysis_stats;
      if (stats) {
        return m.reply(formatStats(`Hasil Scan: ${fileName}`, stats, sha256, reportUrl));
      }
    } catch (err) {
      if (err?.response?.status !== 404) throw err;
    }

    const form = new FormData();
    form.append('file', buffer, { filename: fileName, contentType: mime });

    const upload = await axios.post(`${VT_BASE}/files`, form, {
      headers: { ...headers, ...form.getHeaders() },
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
      timeout: 60000,
    });

    const analysisId = upload.data?.data?.id;
    if (!analysisId) {
      return m.reply('Upload berhasil, tapi gagal mendapatkan ID analisis VirusTotal.');
    }

    for (let i = 0; i < MAX_POLLS; i++) {
      await sleep(POLL_INTERVAL_MS);
      const res = await axios.get(`${VT_BASE}/analyses/${analysisId}`, { headers, timeout: 20000 });
      const attrs = res.data?.data?.attributes;
      if (attrs?.status === 'completed') {
        return m.reply(formatStats(`Hasil Scan: ${fileName}`, attrs.stats, sha256, reportUrl));
      }
    }

    return m.reply(`File sudah diupload, tapi analisis belum selesai.\nCek langsung di: ${reportUrl}`);
  } catch (err) {
    const status = err?.response?.status;
    if (status === 401 || status === 403) {
      return m.reply('API key VirusTotal tidak valid atau tidak memiliki izin.');
    }
    if (status === 429) {
      return m.reply('Rate limit VirusTotal tercapai. Coba lagi sebentar.');
    }
    return m.error?.(err, 'Gagal melakukan scan VirusTotal.') || m.reply('Gagal melakukan scan VirusTotal.');
  }
};

handler.command = ['vt', 'virustotal', 'scanfile'];
export default handler;
