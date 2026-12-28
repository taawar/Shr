import axios from 'axios';
import { Sticker, StickerTypes } from 'stickers-formatter';

const URL_REGEX = /https?:\/\/[^\s]+/i;

export async function createSticker(image, pack, author) {
  const sticker = new Sticker(image, {
    pack,
    author,
    type: StickerTypes.DEFAULT,
    categories: ['🤩', '🎉'],
    id: '12345',
    quality: 80,
    background: '#000000',
  });

  return await sticker.toBuffer();
}

let handler = async (m, { sock, usedPrefix, command, text }) => {
  try {
    const q = m.quoted ? m.quoted : m;
    const mime = (q?.msg || q)?.mimetype || '';
    const rawText = (text || '').trim();
    const urlMatch = rawText.match(URL_REGEX) || (m.quoted?.text || '').match(URL_REGEX);

    let media = null;
    let packText = rawText;

    if (/image|video/i.test(mime)) {
      media = await q?.download();
    } else if (urlMatch) {
      const targetUrl = urlMatch[0].replace(/[.,!?)}\]'"]+$/, '');
      const res = await axios.get(targetUrl, {
        responseType: 'arraybuffer',
        timeout: 15000,
      });
      media = Buffer.from(res.data);
      packText = rawText.replace(urlMatch[0], '').trim();
    } else {
      return m.reply(
        `Reply gambar/video (maksimal 8 detik) atau kirim URL gambar yg mau dijadikan sticker\n> ${usedPrefix + command}\n> ${usedPrefix + command} text|text\n> ${usedPrefix + command} https://contoh.com/gambar.jpg`,
      );
    }

    if (!media || !Buffer.isBuffer(media) || media.length === 0) {
      return m.reply('Gagal mengambil media untuk dijadikan sticker.');
    }

    const [pack, author] = packText ? packText.split('|') : [];
    const stk = await createSticker(media, pack || m?.pushName, author || "Miraa AI");

    await sock.sendMessage(
      m.chat,
      {
        sticker: stk,
      },
      { quoted: m },
    );
  } catch (e) {
    await m.error(e, 'gagal membuat sticker silahkan media yg lain');
  }
};

handler.command = ['sticker', 'stiker', 'sgif', 's'];
export default handler;
