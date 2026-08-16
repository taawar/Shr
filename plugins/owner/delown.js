import fs from 'fs';

const handler = async (m, { sock, text, args, reply, owners, example }) => {
	if (m.isBaileys) return m.reply('ngapain 😂?');
	let nomor = args[0] ? args[0].replace(/[^0-9]/g, '') : m.quoted ? m.quoted.sender.replace(/[^0-9]/g, '') : m.mentionedJid && m.mentionedJid[0] ? m.mentionedJid[0].replace(/[^0-9]/g, '') : null;
	if (!nomor) return reply(example(`reply/tag`));
	nomor += '@s.whatsapp.net';
	if (!owners.includes(nomor)) return reply('Nomor tidak ditemukan di daftar owner.');
	owners.splice(owners.indexOf(nomor), 1);
	fs.writeFileSync('./data/owner.json', JSON.stringify(owners));
	reply(`Berhasil menghapus ${nomor} dari daftar owner.`);
};

handler.command = ['delown', 'delowner'];
handler.owner = true;
handler.noJadiBot = true

export default handler;
