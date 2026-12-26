import { Sticker, StickerTypes } from 'stickers-formatter';
let handler = async(m, {
    sock, usedPrefix, command, text
}) => {
    try {
        if (!text) return m.reply(`Masukkan Text\n> ${usedPrefix+command} ohh gitu yh`);
        const data = await fetch("https://aqul-brat-v3.hf.space/?text=" + encodeURIComponent(text));
        const img = Buffer.from(await data.arrayBuffer());
        const sticker = await createSticker(img, "", "");

        await sock.sendMessage(m.chat, {
            sticker,
        }, { quoted: m })

    } catch (e) {
        return await m.error(e, "Gagal membuat sticker brat")
    }
}

handler.command = ["stext", "brat2"];
export default handler;


async function createSticker(image, pack, author) {
  const sticker = new Sticker(image, {
    pack,
    author,
    type: StickerTypes.FULL,
    categories: ['🤩', '🎉'],
    id: '12345',
    quality: 50,
    background: '#000000',
  });

  const buffer = await sticker.toBuffer();
  return buffer;
}
