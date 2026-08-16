/**

   * WhatsApp bot base using baileys (@wishkeysocket/baileys)
   * Type plugins × case | Modules ESM
   * Creator t.me/jarroffc2 
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
   
   ** [ID] - Baca file README.md untuk melihat panduan!
   ** [ENG] -  Read the README.md file to see the guide!
   
   ** Copyright (©) Jarrxz 2026 **
   
**/

import './settings.js';
import './lib/function.js';
import "dotenv/config";
import { makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, downloadContentFromMessage, jidDecode, Browsers, delay, generateWAMessageFromContent, prepareWAMessageMedia } from '@whiskeysockets/baileys';
import { makeInMemoryStore } from './lib/store.js';
import { handleGroupUpdate } from './src/plugins.js'

import fs from 'fs';
import chalk from 'chalk';
import { fileURLToPath, pathToFileURL } from 'url';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import path from 'path';
import readline from 'readline';
import qrcode from 'qrcode-terminal';
import { fileTypeFromBuffer } from 'file-type';
import NodeCache from 'node-cache';
import os from 'os';
import nou from 'node-os-utils';
import speed from 'performance-now';

const timestamp = speed();
const latensi = speed() - timestamp;
const tio = nou.os.oos();
const tot = await nou.drive.info();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { handler_cmd } from './src/handler.js';
import { loadPlugins, startWatcher } from './src/plugins.js';
import { imageToWebp, videoToWebp, writeExifImg, writeExifVid } from './lib/webp.js';
import ConfigBaileys from './lib/config.js';
import { initDb, getSettings } from './lib/database.js';
import makeHelper from './lib/helper-bails.js'
import { reportError, setupGlobalErrorHandlers } from './lib/error.js';

async function InputNumber(promptText) {
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	return new Promise((resolve) => {
		rl.question(promptText, (answer) => {
			rl.close();
			resolve(answer);
		});
	});
}

const store = makeInMemoryStore();

const groupCache = new NodeCache({
	stdTTL: 5 * 60,
	useClones: false,
});

setupGlobalErrorHandlers();

// ** sistem database ** //
await initDb();

const botSet = await getSettings();
global.public = botSet.public === 1;
global.prefix = botSet.prefix;
global.multiprefix = botSet.multiprefix === 1;
global.db = { users: {}, groups: {}, settings: {} };

const pairingCode = true;
async function startBot() {
	const { state, saveCreds } = await useMultiFileAuthState('Auth');
	const { version: v } = await fetchLatestBaileysVersion();
	
	const sock = makeWASocket({
		printQRInTerminal: !pairingCode,
		auth: state,
		version: v,
		browser: Browsers.macOS('Safari'),
		syncFullHistory: false,

		cachedGroupMetadata: async (jid) => {
			return groupCache.get(jid);
		},

		getMessage: async (key) => {
			if (store) {
				const msg = store.loadMessage(key.remoteJid, key.id);
				return msg?.message || undefined;
			}
			return undefined;
		},

		logger: pino({ level: 'silent' }),
	});

	makeHelper(sock)
	
	store.bind(sock.ev)
	global.store = store
	
	console.clear();
	
	if (pairingCode && !sock.authState.creds.registered) {
		let phoneNumber = await InputNumber(chalk.cyan.bold('[!] -  Enter your number, Example 628:\n'));
		phoneNumber = phoneNumber.replace(/[^0-9]/g, '');
		setTimeout(async () => {
			const code = await sock.requestPairingCode(phoneNumber);
			const pair = code.slice(0, 4) + '-' + code.slice(4, 8);
			console.clear();
			await console.log(`${chalk.white.bold('[✓] - Your code')} : ${chalk.green.bold(pair)}`);
		}, 5000);
	}

	sock.ev.on('creds.update', saveCreds);

	sock.ev.on('groups.update', async ([event]) => {
		try {
			const metadata = await sock.groupMetadata(event.id);
			groupCache.set(event.id, metadata);
		} catch {}
	});
	
	sock.ev.on('group-participants.update', async (event) => {
	  try {
		const metadata = await sock.groupMetadata(event.id); 
		groupCache.set(event.id, metadata);
		await handleGroupUpdate(event, sock)
	  } catch {}
	})

	sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
		if (qr && !pairingCode) {
			console.log('Scan QR ini di WhatsApp:');
			qrcode.generate(qr, { small: true });
		}
 
		if (!connection) return;
 
		if (connection === 'close') {
			const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;
			console.error(lastDisconnect.error);
 
			switch (reason) {
				case DisconnectReason.badSession:
					console.log('Bad Session File, Please Delete Session and Scan Again');
					process.exit();
				case DisconnectReason.connectionClosed:
					console.log('[SYSTEM] Connection closed, reconnecting...');
					await startBot();
					break;
				case DisconnectReason.connectionLost:
					console.log('[SYSTEM] Connection lost, trying to reconnect...');
					await startBot();
					break;
				case DisconnectReason.connectionReplaced:
					console.log('Connection Replaced, Another New Session Opened. Please Close Current Session First.');
					await sock.logout();
					break;
				case DisconnectReason.restartRequired:
					console.log('Restart Required...');
					await startBot();
					break;
				case DisconnectReason.loggedOut:
					console.log('Device Logged Out, Please Scan Again And Run.');
					await sock.logout();
					break;
				case DisconnectReason.timedOut:
					console.log('Connection TimedOut, Reconnecting...');
					await startBot();
					break;
 
				default:
					const errorMsg = lastDisconnect.error?.message;
 
					if (errorMsg === 'Error: Stream Errored (unknown)' || errorMsg === 'Stream Errored (unknown)') {
						console.log('[SYSTEM] Stream Errored (unknown) detected. Reconnecting...');
						await startBot();
					} else {
						console.error(`[SYSTEM] Disconnect Reason (Unhandled): ${reason} - ${lastDisconnect.error}`);
						await startBot();
					}
			}
		} else if (connection === 'open') {
			console.clear();
			sock.insertAllGroup();
			global.mainSock = sock;
			
			console.log(chalk.bgRed.white('  Memuat database . . .'));
			delay(2000);
			console.log(chalk.bgBlue.white(`  Succes database berhasil dimuat\n`));
			console.log(chalk.bgRed.white('  Memuat plugins . . .'));
			const loaded = await loadPlugins();
			console.log(chalk.bgBlue.white(`  ${loaded.length} file plugin berhasil dimuat`));
			delay(1000);

			console.log(chalk.green.bold(`\n[✓] - This script has been connected to your WhatsApp!\n`));

			const botNumber = sock?.user?.id?.split(':')[0] || sock?.user?.jid?.replace('@s.whatsapp.net', '') || 'Unknown';
			const botName = sock?.user?.name || 'Unknown';

			console.log(
				chalk.white(`\n┌───────────────────────`) +
					chalk.white(`\n├──[ `) +
					chalk.magenta.bold(`INFO PENGGUNA 👤`) +
					chalk.white(` ]──`) +
					chalk.white.bold(`
│ [+] - Number : ${botNumber}
│ [+] - Name   : ${botName}`)
			);

			console.log(
				chalk.white(`\n├───────────────────────`) +
					chalk.white(`\n├──[ `) +
					chalk.magenta.bold(`INFO SCRIPT 🤖`) +
					chalk.white(` ]──`) +
					chalk.white.bold(`
│ [+] - Name       : ${global.namaBot}
│ [+] - Developer  : ${global.namaOwner}
│ [+] - Type       : Plugins (ESM)
│ [+] - Mode       : ${global.public ? 'Public mode' : 'Self mode'}
│ [+] - Prefix     : ${global.multiprefix ? `${global.prefix || '.'}` : 'Multi prefix'}`)
			);

			console.log(
				chalk.white(`\n├───────────────────────`) +
					chalk.white(`\n├──[ `) +
					chalk.magenta.bold(`SERVER INFO 🌐`) +
					chalk.white(` ]──`) +
					chalk.white.bold(`
│ [+] - Runtime VPS   : ${runtime(os.uptime())}
│ [+] - Platform      : ${nou.os.type()}
│ [+] - Total RAM     : ${formatp(os.totalmem())}
│ [+] - Total DISK    : ${tot.totalGb} GB
│ [+] - Total CPU     : ${os.cpus().length} Core`)
			);

			console.log(chalk.white(`\n└───────────────────────\n`));
			startWatcher();
			console.log(chalk.bgRed.white(`\nHarap tuggu beberapa detik agar command terdeteksi!\n`));
		}
	});

	sock.ev.on('messages.upsert', async (chatUpdate) => {
		let m = null;

		try {
			if (chatUpdate.type !== 'notify') return;

			const msg = chatUpdate.messages[0];
			if (!msg?.message) return;
			if (msg.key.fromMe && !global.bot) return;

			m = await ConfigBaileys(sock, msg);
			await handler_cmd(sock, m, chatUpdate);
		} catch (err) {
			await reportError({
				sock,
				m,
				error: err,
				type: 'MESSAGE_UPSERT',
				source: 'index.js',
				command: m?.text || '-',
			});
		}
	});

	sock.decodeJid = (jid) => {
		if (!jid) return jid;
		if (/:\d+@/gi.test(jid)) {
			let decode = jidDecode(jid) || {};
			return (decode.user && decode.server && decode.user + '@' + decode.server) || jid;
		} else return jid;
	};

	sock.insertAllGroup = async () => {
		const groups = (await sock.groupFetchAllParticipating().catch(() => null)) || {};
		for (const jid in groups) {
			groupCache.set(jid, groups[jid]);
		}
	};

	sock.getJid = (jid) => {
	if (!jid?.endsWith('@lid')) return jid;

	for (const key of groupCache.keys()) {
		const group = groupCache.get(key);

		const user = group?.participants?.find(
			(p) => p.lid === jid || p.id === jid
		);

		if (user) {
			return user.phoneNumber || user.jid || user.id;
		}
	}

	return jid;
};

	sock.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
		try {
			const quoted = message.msg ? message.msg : message;
			const mime = (message.msg || message).mimetype || '';
			const messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];

			const Randoms = Date.now();
			const fil = Randoms;

			// pastikan folder ./data/trash ada
			if (!fs.existsSync('./data/trash')) {
				fs.mkdirSync('./data/trash', { recursive: true });
			}

			const stream = await downloadContentFromMessage(quoted, messageType);
			let buffer = Buffer.from([]);

			for await (const chunk of stream) {
				buffer = Buffer.concat([buffer, chunk]);
			}

			const type = (await fileTypeFromBuffer(buffer)) || { ext: 'bin', mime: 'application/octet-stream' };
			const trueFileName = attachExtension ? `./data/trash/${fil}.${type.ext}` : filename || `./data/trash/${fil}.${type.ext}`;

			fs.writeFileSync(trueFileName, buffer);

			return trueFileName;
		} catch (err) {
			console.error('Error saat download media:', err);
			return null;
		}
	};

	sock.downloadM = async (m, type, filename = '') => {
		if (!m || !(m.url || m.directPath)) return Buffer.alloc(0);
		const stream = await downloadContentFromMessage(m, type);
		let buffer = Buffer.from([]);
		for await (const chunk of stream) {
			buffer = Buffer.concat([buffer, chunk]);
		}
		if (filename) await fs.promises.writeFile(filename, buffer);
		return filename && fs.existsSync(filename) ? filename : buffer;
	};

	sock.sendImageAsSticker = async (jid, path, quoted, options = {}) => {
		let buff = Buffer.isBuffer(path)
			? path
			: /^data:.*?\/.*?;base64,/i.test(path)
				? Buffer.from(path.split`, `[1], 'base64')
				: /^https?:\/\//.test(path)
					? await await getBuffer(path)
					: fs.existsSync(path)
						? fs.readFileSync(path)
						: Buffer.alloc(0);

		let buffer;
		if (options && (options.packname || options.author)) {
			buffer = await writeExifImg(buff, options);
		} else {
			buffer = await imageToWebp(buff);
		}

		await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
		return buffer;
	};

	sock.sendVideoAsSticker = async (jid, path, quoted, options = {}) => {
		let buff = Buffer.isBuffer(path)
			? path
			: /^data:.*?\/.*?;base64,/i.test(path)
				? Buffer.from(path.split`, `[1], 'base64')
				: /^https?:\/\//.test(path)
					? await await getBuffer(path)
					: fs.existsSync(path)
						? fs.readFileSync(path)
						: Buffer.alloc(0);

		let buffer;
		if (options && (options.packname || options.author)) {
			buffer = await writeExifVid(buff, options);
		} else {
			buffer = await videoToWebp(buff);
		}

		await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
		return buffer;
	};

	sock.getFile = async (PATH, save) => {
		let res;
		let data = Buffer.isBuffer(PATH)
			? PATH
			: /^data:.*?\/.*?;base64,/i.test(PATH)
				? Buffer.from(PATH.split`,`[1], 'base64')
				: /^https?:\/\//.test(PATH)
					? await (res = await getBuffer(PATH))
					: fs.existsSync(PATH)
						? ((filename = PATH), fs.readFileSync(PATH))
						: typeof PATH === 'string'
							? PATH
							: Buffer.alloc(0);

		let type = (await fileTypeFromBuffer(data)) || {
			mime: 'application/octet-stream',
			ext: 'bin',
		};

		filename = path.join(__filename, './data/trash/' + new Date() * 1 + '.' + type.ext);
		if (data && save) fs.promises.writeFile(filename, data);
		return {
			res,
			filename,
			size: await getSizeMedia(data),
			...type,
			data,
		};
	};

	sock.sendFile = async (jid, path, filename = '', caption = '', quoted, ptt = false, options = {}) => {
		let type = await sock.getFile(path, true);
		let { res, data: file, filename: pathFile } = type;

		if ((res && res.status !== 200) || file.length <= 65536) {
			try {
				throw {
					json: JSON.parse(file.toString()),
				};
			} catch (e) {
				if (e.json) throw e.json;
			}
		}

		let opt = {
			filename,
		};

		if (quoted) opt.quoted = quoted;
		if (!type) options.asDocument = true;

		let mtype = '',
			mimetype = type.mime,
			convert;

		if (/webp/.test(type.mime) || (/image/.test(type.mime) && options.asSticker)) mtype = 'sticker';
		else if (/image/.test(type.mime) || (/webp/.test(type.mime) && options.asImage)) mtype = 'image';
		else if (/video/.test(type.mime)) mtype = 'video';
		else if (/audio/.test(type.mime)) {
			convert = await (ptt ? toPTT : toAudio)(file, type.ext);
			file = convert.data;
			pathFile = convert.filename;
			mtype = 'audio';
			mimetype = 'audio/ogg; codecs=opus';
		} else mtype = 'document';

		if (options.asDocument) mtype = 'document';

		delete options.asSticker;
		delete options.asLocation;
		delete options.asVideo;
		delete options.asDocument;
		delete options.asImage;

		let message = { ...options, caption, ptt, [mtype]: { url: pathFile }, mimetype };
		let m;

		try {
			m = await sock.sendMessage(jid, message, { ...opt, ...options });
		} catch (e) {
			//console.error(e)
			m = null;
		} finally {
			if (!m) m = await sock.sendMessage(jid, { ...message, [mtype]: file }, { ...opt, ...options });
			file = null;
			return m;
		}
	};

	sock.getCachedGroupMetadata = async (jid) => {
		let metadata = groupCache.get(jid);

		if (!metadata) {
			metadata = await sock.groupMetadata(jid);
			groupCache.set(jid, metadata);
		}

		return metadata;
	};

	sock.sendContact = async (jid, kon = [], name, desk = 'Developer Bot', quoted = '', opts = {}) => {
		const list = kon.map((i) => ({
			displayName: typeof name !== 'undefined' ? name : 'Unknown',
			vcard:
				'BEGIN:VCARD\n' +
				'VERSION:3.0\n' +
				`N:;${name || 'Unknown'};;;\n` +
				`FN:${name || 'Unknown'}\n` +
				'ORG:Unknown\n' +
				'TITLE:\n' +
				`item1.TEL;waid=${i}:${i}\n` +
				'item1.X-ABLabel:Ponsel\n' +
				`X-WA-BIZ-DESCRIPTION:${desk}\n` +
				`X-WA-BIZ-NAME:${name || 'Unknown'}\n` +
				'END:VCARD',
		}));

		await sock.sendMessage(jid, { contacts: { displayName: `${list.length} Kontak`, contacts: list }, ...opts }, { quoted });
	};
}

startBot();

fs.watchFile(__filename, () => {
	fs.unwatchFile(__filename);
	console.log(chalk.white.bold('~> Update File :'), chalk.green.bold(__filename));
	import(`${pathToFileURL(__filename).href}?update=${Date.now()}`);
});
