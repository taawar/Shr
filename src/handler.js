/**

   * WhatsApp bot base using baileys (@whiskeysockets/baileys)
   * Type 100% Plugins | Modules ESM
   * Creator t.me/jarroffc2 
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
   
   ** Copyright (©) Jarrxz 2026 **
   
**/

import { generateWAMessageFromContent } from '@whiskeysockets/baileys';
import * as fsSync from 'fs';
import chalk from 'chalk';
import { fileURLToPath, pathToFileURL } from 'url';

import { handleMessage, getPluginStats, getMenuData } from './plugins.js';
import {
  getGroup,
  updateData,
  getSettings,
  getMutedGroups,
} from '../lib/database.js';
import { attachErrorHelper, reportError } from '../lib/error.js';

const owners = JSON.parse(fsSync.readFileSync('./data/owner.json'));
const premium = JSON.parse(fsSync.readFileSync('./data/prem.json'));

let _thumbCache = null;
const _getThumb = async () => {
  if (_thumbCache !== null) return _thumbCache;
  if (global.fotoreplyBase64) {
    _thumbCache = global.fotoreplyBase64;
    return _thumbCache;
  }
  if (global.fotoreply) {
    try {
      const res = await fetch(global.fotoreply);
      const buffer = Buffer.from(await res.arrayBuffer());
      _thumbCache = buffer.toString('base64');
      global.fotoreplyBase64 = _thumbCache;
    } catch {
      _thumbCache = '';
    }
  } else {
    _thumbCache = '';
  }
  return _thumbCache;
};

export async function handler_cmd(sock, m, chatUpdate) {
  const body =
    (m.mtype === 'conversation'
      ? m.message.conversation
      : m.mtype === 'imageMessage'
        ? m.message.imageMessage.caption
        : m.mtype === 'videoMessage'
          ? m.message.videoMessage.caption
          : m.mtype === 'extendedTextMessage'
            ? m.message.extendedTextMessage.text
            : m.mtype === 'buttonsResponseMessage'
              ? m.message.buttonsResponseMessage.selectedButtonId
              : m.mtype === 'listResponseMessage'
                ? m.message.listResponseMessage.singleSelectReply.selectedRowId
                : m.mtype === 'templateButtonReplyMessage'
                  ? m.message.templateButtonReplyMessage.selectedId
                  : m.mtype === 'interactiveResponseMessage'
                    ? JSON.parse(m.msg.nativeFlowResponseMessage.paramsJson).id
                    : '') || '';

  try {
    const botNumber = sock.decodeJid(sock.user.id);
    const globalOwners = (global.owner || []).map(
      (v) => v.replace(/[^0-9]/g, '') + '@s.whatsapp.net',
    );
    const ownerList = [
      sock.decodeJid(sock.user.id),
      ...globalOwners,
      ...owners,
    ].map((v) => v.replace(/[^0-9]/g, '') + '@s.whatsapp.net');
    const isOwner = ownerList.includes(m.sender) || m.fromMe;
    const premiumList = premium.map(
      (v) => v.replace(/[^0-9]/g, '') + '@s.whatsapp.net',
    );
    const isPremium = premiumList.includes(m.sender) || m.isDeveloper;

    const globalPrefix = global.prefix || '.';
    const prefixRegex = /^[°•π÷×¶∆£¢€¥®™+✓_=|~!?@#%^&.©^]/gi;
    const isStrictMode = global.multiprefix === true;

    let prefix = '';
    let isCmd = false;

    if (isStrictMode) {
      if (body.startsWith(globalPrefix)) {
        prefix = globalPrefix;
        isCmd = true;
      }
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

    const command = isCmd
      ? body.slice(prefix.length).trim().split(' ').shift().toLowerCase()
      : '';
    const args = isCmd
      ? body.slice(prefix.length).trim().split(/ +/).slice(1)
      : [];
    const text = args.join(' ');
    const quoted = m.quoted ? m.quoted : m;
    const mime = quoted?.msg?.mimetype || quoted?.mimetype || null;
    const qmsg = m.quoted || m;

    const groupMetadata = m.isGroup
      ? await sock.getCachedGroupMetadata(m.chat).catch(() => ({}))
      : {};
    const participants = m.isGroup
      ? groupMetadata.participants?.map((p) => {
          let admin = null;
          if (p.admin === 'superadmin') admin = 'superadmin';
          else if (p.admin === 'admin') admin = 'admin';
          const rawJid = p.id || p.jid || '';
          const normalJid = sock.getJid
            ? sock.getJid(rawJid)
            : rawJid.endsWith('@lid')
              ? rawJid.replace('@lid', '@s.whatsapp.net')
              : rawJid;
          return { jid: normalJid, admin };
        }) || []
      : [];

    const groupAdmins = m.isGroup
      ? participants
          .filter((p) => p.admin === 'admin' || p.admin === 'superadmin')
          .map((p) => p.jid)
      : [];
    const normalizeNum = (j) => j?.split('@')[0]?.split(':')[0] || '';
    const isBotAdmin = m.isGroup
      ? groupAdmins.some((j) => normalizeNum(j) === normalizeNum(botNumber))
      : false;
    const isAdmin = m.isGroup
      ? groupAdmins.some((j) => normalizeNum(j) === normalizeNum(m.sender))
      : false;

    const chatDb = m.isGroup ? await getGroup(m.chat) : null;
    if (m.isGroup && isCmd && chatDb?.mute === 1 && !isOwner) return;

    if (body.startsWith(prefix + command)) {
      if (global.pconly && m.isGroup)
        return m.reply('only pc *(private chat)*');
      if (global.gconly && !m.isGroup && !isOwner)
        return await sock.sendMessage(m.chat, {
          react: { text: '🔒', key: m.key },
        });
    }

    const reply = (m.reply = async (teks) => {
      //const thumb = await _getThumb();
      /*const msg = generateWAMessageFromContent(m.chat, {
				extendedTextMessage: {
					text: `https://wa.me/6285700158613\n\n${teks}`,
					matchedText: 'https://wa.me/6285700158613',
					title: `${global.namaBot}`,
					description: '© jarrxz',
					previewType: 0,
					jpegThumbnail: Buffer.from(thumb, 'base64'),
					mediaType: 1,
					contextInfo: {
						mentionedJid: [],
						forwardingScore: 999,
						isForwarded: false,
						stanzaId: m.key.id,
						participant: m.sender,
						remoteJid: m.chat,
						quotedMessage: m.message
					}
				}
			}, { userJid: sock.user.id, quoted: m });*/
      const msg = generateWAMessageFromContent(
        m.chat,
        {
          extendedTextMessage: {
            text: teks,
          },
        },
        { userJid: sock.user.id, quoted: m },
      );
      await sock.relayMessage(m.chat, msg.message, { messageId: msg.key.id });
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
   // attachErrorHelper(m, sock);

    const example = (teks) => `Cara pengguna:\n*${prefix + command}* ${teks}`;

    const handleData = {
      text,
      args,
      isCmd,
      mime,
      qmsg,
      isOwner,
      command,
      reply,
      example,
      prefix,
      isBotAdmin,
      isAdmin,
      owners,
      premium,
      isPremium,
      getPluginStats,
      getMenuData,
      getGroup,
      updateData,
      getSettings,
      getMutedGroups,
      isJadiBot: !!(m.isJadiBot || sock.isJadiBot),
      participants,
      groupMetadata,
      chatUpdate,
    };

    if (isCmd && !global.public && !isOwner) return;

    await handleMessage(
      m,
      sock,
      isCmd ? handleData.command.toLowerCase() : '',
      handleData,
    );

    if (isCmd) {
      const from = m.key.remoteJid;
      const chatType = from.endsWith('@g.us') ? 'GROUP' : 'PRIVATE';
      console.log(
        chalk.green.bold(`\n COMMAND DETECTED`) +
          chalk.white(`\n • 💬 Message:   `) +
          chalk.yellow.bold(`${prefix}${command}`) +
          chalk.white(`\n • 📢 Chat In:   `) +
          chalk.magenta(chatType) +
          chalk.white(`\n • 👤 Name:      `) +
          chalk.cyan(m.pushName || 'N/A') +
          chalk.white(`\n • 📞 Sender ID: `) +
          chalk.blue(m.sender) +
          '\n',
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
    } catch {}
  }
}

const __filename = fileURLToPath(import.meta.url);
fsSync.watchFile(__filename, () => {
  fsSync.unwatchFile(__filename);
  console.log(
    chalk.white.bold('~> Update File :'),
    chalk.green.bold(__filename),
  );
  import(`${pathToFileURL(__filename).href}?update=${Date.now()}`);
});
