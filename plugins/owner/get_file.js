import fs from 'fs';
import path from 'path';

const handler = async (m, { sock, text, command, reply, usedPrefix }) => {
	const botNumber = sock.user.id;
	if (!text)
		return reply(`*Cara penggunan:* 
- ${usedPrefix + command} ./nama_filenya.js
- ${usedPrefix + command} ./nama_foldernya/nama_filenya.js`);

	let filePath = text.trim();

	if (!fs.existsSync(filePath)) {
		return reply(`File tidak ditemukan: *${filePath}*`);
	}

	if (!fs.statSync(filePath).isFile()) {
		return reply(`Path tersebut folder tidak bisa\n*${usedPrefix}listfile* untuk melihat detail`);
	}

	try {
		let buffer = fs.readFileSync(filePath);
		let fileName = path.basename(filePath);

		await sock.sendMessage(botNumber, {
			document: buffer,
			fileName,
			mimetype: 'application/octet-stream',
			caption: `*Success get file*\n- Target: *${filePath}*`,
		});

		await reply(`📬 *File berhasil diambil!*\nFile telah dikirim ke *private chat bot*.`);
	} catch (err) {
		console.log(err);
		return reply('❌ Gagal mengirim file.');
	}
};

handler.command = ['getfile', 'ambilfile', 'file', 'dlfile'];
handler.owner = true;
handler.noJadiBot = true

export default handler;
