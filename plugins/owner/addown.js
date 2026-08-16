import fs from 'fs';

const handler = async (m, { sock, text, args, reply, owners, example }) => {
	if (m.isBaileys) return m.reply('ngapain 😂?');

	let nomor = args[0] ? args[0].replace(/[^0-9]/g, '') : m.quoted ? m.quoted.sender.replace(/[^0-9]/g, '') : m.mentionedJid && m.mentionedJid[0] ? m.mentionedJid[0].replace(/[^0-9]/g, '') : null;
	if (!nomor) return reply(example(`reply/tag`));
	nomor += '@s.whatsapp.net';
	let ceknya = await sock.onWhatsApp(nomor);
	if (ceknya.length == 0) return reply(`Masukkan nomor yang valid dan terdaftar di WhatsApp!`);
	if (owners.includes(nomor)) return reply('Nomor sudah ada di daftar owner.');
	owners.push(nomor);
	fs.writeFileSync('./data/owner.json', JSON.stringify(owners));
	reply(`Berhasil menambahkan ${nomor} ke daftar owner.`);
};

handler.command = ['addown', 'addowner'];
handler.owner = true;
handler.noJadiBot = true

export default handler;
