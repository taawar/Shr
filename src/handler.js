/*

  WhatsApp bot base || jxz based 
  WhatsApp bot dengan library Baileys & runtime di NodeJs
  
  * Creator : @jarroffc2
  * Follow : https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

 Jangan lupa baca README.md & EXAMPLE.js yaa

*/

import '../lib/import.js';
import { reportError } from '../lib/error.js';

import sharp from 'sharp'
import * as fsSync from 'fs';
import chalk from 'chalk';
import { pathToFileURL } from 'url';

import { handleMessage, getPluginStats, getMenuData } from './plugins.js';

const owners = JSON.parse(fsSync.readFileSync('./data/owner.json'));
const premium = JSON.parse(fsSync.readFileSync('./data/prem.json'));

let _replyMediaCache = { url: null, rawBuffer: null, thumbnailBuffer: null, failedAt: 0 };
const REPLY_MEDIA_RETRY_MS = 5 * 60 * 1000;
const _getReplyMedia = async () => {
	if (!global.fotoreply) return null;
	if (_replyMediaCache.url === global.fotoreply) {
		if (_replyMediaCache.rawBuffer && _replyMediaCache.thumbnailBuffer) return _replyMediaCache;
		if (Date.now() - _replyMediaCache.failedAt < REPLY_MEDIA_RETRY_MS) return null;
	}
	try {
		const rawBuffer = await global.getBuffer(global.fotoreply, { timeout: 3000 });
		if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) throw new Error('Empty fotoreply buffer');
		const thumbnailBuffer = await sharp(rawBuffer).resize(200, 200).jpeg({ quality: 60 }).toBuffer();
		_replyMediaCache = { url: global.fotoreply, rawBuffer, thumbnailBuffer, failedAt: 0 };
		return _replyMediaCache;
	} catch {
		_replyMediaCache = { url: global.fotoreply, rawBuffer: null, thumbnailBuffer: null, failedAt: Date.now() };
		return null;
	}
};

export async function handler_cmd(sock, m, chatUpdate) {
	if (sock.resolveMJids) await sock.resolveMJids(m);

	const body = (
		m.mtype === 'conversation' ? m.message.conversation
		: m.mtype === 'imageMessage' ? m.message.imageMessage.caption
		: m.mtype === 'videoMessage' ? m.message.videoMessage.caption
		: m.mtype === 'extendedTextMessage' ? m.message.extendedTextMessage.text
		: m.mtype === 'buttonsResponseMessage' ? m.message.buttonsResponseMessage.selectedButtonId
		: m.mtype === 'listResponseMessage' ? m.message.listResponseMessage.singleSelectReply.selectedRowId
		: m.mtype === 'templateButtonReplyMessage' ? m.message.templateButtonReplyMessage.selectedId
		: m.mtype === 'interactiveResponseMessage' ? JSON.parse(m.msg.nativeFlowResponseMessage.paramsJson).id
		: ''
	) || '';

	try {
		const isJadiBot = !!(m.isJadiBot || sock.isJadiBot);
		const db = sock.db || global.mainDb;
		const botSet = sock.botSet || db.botSet;

		const botNumber = sock.decodeJid(sock.user.id);
		
		const normNum = (v) => String(v || '').replace(/[^0-9]/g, '');
		const senderNum = sock.normJid ? sock.normJid(m.sender) : normNum(m.sender);

		const globalOwners = (global.owner || []).map(normNum);
		const ownerNums = [normNum(botNumber), ...globalOwners, ...owners.map(normNum)];
		const isOwner = ownerNums.includes(senderNum) || m.fromMe;

		const mainBotNum = global.mainSock?.user?.id ? normNum(global.mainSock.decodeJid(global.mainSock.user.id)) : '';
		const mainOwnerNums = [mainBotNum, ...globalOwners, ...owners.map(normNum)].filter(Boolean);
		const isMainOwner = isJadiBot ? mainOwnerNums.includes(senderNum) : isOwner;

		const premiumNums = premium.map(normNum);
		const isPremium = premiumNums.includes(senderNum) || m.isDeveloper;

		const globalPrefix = botSet.prefix || '.';
        const prefixRegex = /^[°•π÷×¶∆£¢€¥®™+✓_=|~!?@#%^&.©^]/gi;
        const isStrictMode = botSet.multiprefix === true;

        let prefix = '';
        let isCmd = false;

        if (!body) {
            isCmd = false;
        } else if (botSet.noPrefix && isOwner) {
            const matchPrefix = body.match(prefixRegex);
            if (matchPrefix) {
                prefix = matchPrefix[0];
                isCmd = true;
            } else {
                prefix = '';
                isCmd = true;
            }
        } else if (isStrictMode) {
            if (body.startsWith(globalPrefix)) { prefix = globalPrefix; isCmd = true; }
        } else {
            const match = body.match(prefixRegex);
            if (match) {
                prefix = match[0];
                isCmd = true;
            } else {
                prefix = '';
                isCmd = true;
            }
        }
        
		const command = isCmd ? body.slice(prefix.length).trim().split(' ').shift().toLowerCase() : '';
		const args = isCmd ? body.slice(prefix.length).trim().split(/ +/).slice(1) : [];
		const text = args.join(' ');
		const quoted = m.quoted ? m.quoted : m;
		const mime = quoted?.msg?.mimetype || quoted?.mimetype || null;
		const qmsg = m.quoted || m;

		const groupMetadata = m.isGroup ? await sock.getCachedGroupMetadata(m.chat).catch(() => ({})) : {};
		const normalizeNum = (j) => sock.normJid ? sock.normJid(j) : (j?.split('@')[0]?.split(':')[0] || '');

		const participants = m.isGroup ? (groupMetadata.participants?.map((p) => {
			let admin = null;
			if (p.admin === 'superadmin') admin = 'superadmin';
			else if (p.admin === 'admin') admin = 'admin';
			const idJid = p.id || '';
			const identities = [idJid, p.jid, p.lid, p.phoneNumber]
				.filter(Boolean)
				.map(normalizeNum);
			return { jid: idJid, identities: [...new Set(identities)], admin };
		}) || []) : [];

		const groupAdminsData = m.isGroup ? participants.filter(p => p.admin === 'admin' || p.admin === 'superadmin') : [];
		const groupAdmins = groupAdminsData.map(p => p.jid);
		const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(normalizeNum);
        const isBotAdmin = m.isGroup ? groupAdminsData.some(p => p.identities.some(i => botIds.includes(i))) : false;
		const isAdmin = m.isGroup ? groupAdminsData.some(p => p.identities.includes(normalizeNum(m.sender))) : false;

		const chatDb = m.isGroup ? await db.getGroup(m.chat) : null;
		if (m.isGroup && isCmd && chatDb?.mute === 1 && !isOwner) return;

		const reply = (m.reply = async (teks) => {
			const media = await _getReplyMedia();
			if (!media) {
				return sock.sendMessage(m.chat, {
					text: String(teks),
					contextInfo: {
						mentionedJid: [m.sender]
					}
				}, { quoted: m });
			}
			return sock.sendMessage(m.chat, {
				document: media.rawBuffer,
				fileName: global.namaBot || "Sh Rain",
				mimetype: "image/png",
				fileLength: 1,
				jpegThumbnail: media.thumbnailBuffer,
				caption: teks,
				contextInfo: {
					mentionedJid: [m.sender]
				}
			}, { quoted: m });
		});

		m.error = async (
			error,
			userMessage = '❌ Terjadi kesalahan saat menjalankan perintah.',
		) => {
			await reportError({
				sock,
				m,
				error,
				type: 'PLUGIN',
				source: m.__pluginFile || 'Unknown Plugin',
				command: m.__pluginCommand || command || '-',
			});
			if (userMessage) {
				return await m.reply(userMessage);
			}
		};

		const example = (teks) => `Cara pengguna:\n*${prefix + command}* ${teks}`;

		const isGcBypassed = m.isGroup && chatDb?.gcbypass === 1;

		const handleData = {
			text, args, isCmd, mime, qmsg,
			isOwner, isMainOwner, command, reply, example, prefix,
			isBotAdmin, isAdmin, owners, premium, isPremium,
			getPluginStats,
			getMenuData: () => getMenuData({ jadibot: isJadiBot }),
			db, botSet,
			setSetting: db.setSetting,
			getUser: db.getUser,
			getGroup: db.getGroup,
			updateData: db.updateData,
			incrementData: db.incrementData,
			getSettings: db.getSettings,
			getMutedGroups: db.getMutedGroups,
			getAllBypassGroups: db.getAllBypassGroups,
			isGroupBypassed: db.isGroupBypassed,
			getNoPrefix: db.getNoPrefix,
			setNoPrefix: db.setNoPrefix,
			getMenuConfig: db.getMenuConfig,
			setMenuConfig: db.setMenuConfig,
			getPollCommands: db.getPollCommands,
			getVoteKicks: db.getVoteKicks,
			saveDatabase: db.saveDatabase,
			isGcBypassed,
			isJadiBot,
		};

		if (isCmd && !botSet.public && !isOwner && !isGcBypassed) return;

		await handleMessage(m, sock, isCmd ? handleData.command.toLowerCase() : '', handleData);

		if (isCmd) {
			const from = m.key.remoteJid;
			const chatType = from.endsWith('@g.us') ? 'GROUP' : 'PRIVATE';
			console.log(
				chalk.green.bold(`\n [ bot ] - cmd actived`) +
				chalk.white.bold(`\n  ├ message:   `) + chalk.yellow.bold(`${prefix}${command}`) +
				chalk.white.bold(`\n  ├ chat In:   `) + chalk.magenta(chatType) +
				chalk.white.bold(`\n  ├ name:      `) + chalk.cyan(m.pushName || 'N/A') +
				chalk.white.bold(`\n  └ sender ID: `) + chalk.blue(m.sender) + '\n'
			);
		}

	} catch (err) {
		await reportError({
			sock,
			m,
			error: err,
			type: 'HANDLER',
			source: 'src/handler.js',
			command: body || '-',
		});
		try {
			await m?.reply?.('❌ Terjadi kesalahan saat memproses pesan.');
		} catch (_) {}
	}
}

fsSync.watchFile(__filename, () => {
	fsSync.unwatchFile(__filename);
	console.log(chalk.white.bold('~> Update File :'), chalk.green.bold(__filename));
	import(`${pathToFileURL(__filename).href}?update=${Date.now()}`);
});
