let handler = async(m, { sock, usedPrefix, command, text }) => {
  try {
    if (!text) return m.reply(`Masukkan text untuk membuat iphone quoted chat\n> ${usedPrefix+command} Jago bngt`);
    const start = Date.now()
    const data = await fetch(`https://aqul-iqc.hf.space/?text=${encodeURIComponent(text)}`);
    const bfr = Buffer.from(await data.arrayBuffer());
    
    await sock.sendMessage(m.chat, { image: bfr, caption: `Berhasil dalam waktu : ${(Date.now()) - start}` }, { quoted: m });
  } catch (_) {
    return await m.error(_, "gagal membuat iqc");
  }
}
handler.command = ["iqc", "iphonequotedchat"]
export default handler;