import fs from 'fs';

const handler = async (m, { sock, text, args, command, reply, premium, example }) => {
	switch (command) {
		case 'listprem':
		case 'listpremium':
			{
				if (m.isBaileys) return m.reply('ngapain 😂?');
				if (premium.length < 1) return m.reply('Tidak ada user premium');
				let teks = `*List Pengguna Premium*\n\n`;
				for (let i of premium) {
					teks += `* ${i.split('@')[0]} (@${i.split('@')[0]})\n`;
				}
				sock.sendMessage(m.chat, { text: teks, mentions: premium }, { quoted: m });
			}
			break;

		case 'addprem':
		case 'addpremium':
			{
				if (m.isBaileys) return m.reply('ngapain 😂?');
				let nomor = args[0]
					? args[0].replace(/[^0-9]/g, '')
					: m.quoted
						? m.quoted.sender.replace(/[^0-9]/g, '')
						: m.mentionedJid && m.mentionedJid[0]
							? m.mentionedJid[0].replace(/[^0-9]/g, '')
							: null;
				if (!nomor) return reply(example(`reply/tag`));
				nomor += '@s.whatsapp.net';
				let ceknya = await sock.onWhatsApp(nomor);
				if (ceknya.length == 0) return reply(`Masukkan nomor yang valid dan terdaftar di WhatsApp!`);
				if (premium.includes(nomor)) return reply('Nomor sudah ada di daftar premium');
				premium.push(nomor);
				fs.writeFileSync('./data/prem.json', JSON.stringify(premium));
				reply(`Berhasil menambahkan ${nomor} ke daftar premium`);
			}
			break;

		case 'delprem':
		case 'delpremium':
			{
				if (m.isBaileys) return m.reply('ngapain 😂?');
				let nomor = args[0]
					? args[0].replace(/[^0-9]/g, '')
					: m.quoted
						? m.quoted.sender.replace(/[^0-9]/g, '')
						: m.mentionedJid && m.mentionedJid[0]
							? m.mentionedJid[0].replace(/[^0-9]/g, '')
							: null;
				if (!nomor) return reply(example(`reply/tag`));
				nomor += '@s.whatsapp.net';
				if (!premium.includes(nomor)) return reply('Nomor tidak ditemukan di daftar premium');
				premium.splice(premium.indexOf(nomor), 1);
				fs.writeFileSync('./data/prem.json', JSON.stringify(premium));
				reply(`Berhasil menghapus ${nomor} dari daftar premium`);
			}
			break;
	}
};

handler.command = ['listpremium', 'listprem', 'addprem', 'addpremium', 'delpremium', 'delprem'];
handler.owner = true;
handler.noJadiBot = true

export default handler;
