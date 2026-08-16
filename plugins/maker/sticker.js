import { Sticker, StickerTypes } from 'stickers-formatter';

let handler = async (m, { sock, usedPrefix, command, text }) => {
  try {
    const q = m ? m : m.quoted;
    const mime = (q?.msg || q)?.mimetype;

    if (!/image|video/i.test(mime))
      return m.reply(
        `Reply gambar/video (maksimal 8 detik) yg mau dijadikan sticker \n> ${usedPrefix + command}\n> ${usedPrefix + command} text|text`,
      );
    const media = await q?.download();

    let [a, b] = text ? text.split(`|`) : '';
    const stk = await createSticker(media, a, b);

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
handler.command = ['sticker', 's'];
export default handler;

async function createSticker(image, pack, author) {
  const sticker = new Sticker(image, {
    pack,
    author,
    type: StickerTypes.FULL,
    categories: ['🤩', '🎉'],
    id: '12345',
    quality: 80,
    background: '#000000',
  });

  const buffer = await sticker.toBuffer();
  return buffer;
}
