import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const handler = async (m, { sock, text, command, reply, usedPrefix }) => {
	try {
		const baseDir = path.join(__dirname, '../../plugins');

		if (!text) {
			return reply(`Contoh: *${usedPrefix + command}* menu`);
		}

		const fileName = text.trim().endsWith('.js')
			? text.trim()
			: text.trim() + '.js';

		let targetPath = null;

		// cari file di semua folder plugins
		const searchFile = (dir) => {
			const files = fs.readdirSync(dir);

			for (const file of files) {
				const fullPath = path.join(dir, file);
				const stat = fs.statSync(fullPath);

				if (stat.isDirectory()) {
					searchFile(fullPath);
				} else if (file === fileName) {
					targetPath = fullPath;
				}
			}
		};

		searchFile(baseDir);

		if (!targetPath) {
			return reply(`Plugin *${fileName}* tidak ditemukan.`);
		}

		const fileContent = fs.readFileSync(targetPath, 'utf8');

		return await sock.sendMessage(
			m.chat,
			{
				rich: {
					text: `📁 *${fileName}*`,
					code: ['javascript', fileContent]
				}
			},
			{ quoted: m }
		);

	} catch (err) {
		console.error(err);
		return reply('Terjadi kesalahan saat membaca plugin.');
	}
};

handler.command = ['getp', 'gp', 'getplugin', 'getplugins'];
handler.owner = true;
handler.noJadiBot = true;

export default handler;