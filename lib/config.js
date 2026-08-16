/**

   * WhatsApp bot base using baileys (@wishkeysocket/baileys)
   * Type plugins × case | Modules ESM
   * Creator t.me/jarroffc2 
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
   
   ** [ID] - Baca file README.md untuk melihat panduan!
   ** [ENG] -  Read the README.md file to see the guide!
   
   ** Copyright (©) Jarrxz 2026 **
   
**/

import * as baileys from '@whiskeysockets/baileys';
const {
  extractMessageContent,
  jidNormalizedUser,
  proto,
  getContentType,
  areJidsSameUser,
} = baileys;

import fs from 'fs';
import chalk from 'chalk';
import { fileURLToPath, pathToFileURL } from 'url';

export default (j, k) => {
  if (!k) return k;

  try {
    if (!k.key) {
      k.key = {};
    }

    k.id = k.key.id || '';

    k.isBaileys =
      k.id.startsWith('3EB0') ||
      k.id.startsWith('B1E') ||
      k.id.startsWith('BAE') ||
      k.id.startsWith('3F8');

    k.fromMe = k.key.fromMe || false;

    k.chat = j.getJid(
      k.key.remoteJidAlt?.endsWith('@s.whatsapp.net')
        ? k.key.remoteJidAlt
        : k.key.remoteJid || '',
    );

    k.isGroup = k.chat.endsWith('@g.us');

    k.sender = j.getJid(
      k.key.participantAlt ||
        k.key.participantPn ||
        k.key.participant ||
        k.chat,
    );

    if (k.message) {
      k.message = extractMessageContent(k.message) || k.message;

      k.mtype = getContentType(k.message) || Object.keys(k.message || {})[0];

      k.prefix = '.';

      const m = k.message?.[k.mtype];
      k.msg =
        k.mtype === 'viewOnceMessage'
          ? k.message?.viewOnceMessage?.message?.[
              getContentType(k.message?.viewOnceMessage?.message)
            ]
          : k.mtype === 'viewOnceMessageV2'
            ? k.message?.viewOnceMessageV2?.message?.[
                getContentType(k.message?.viewOnceMessageV2?.message)
              ]
            : k.mtype === 'viewOnceMessageV2Extension'
              ? k.message?.viewOnceMessageV2Extension?.message?.[
                  getContentType(k.message?.viewOnceMessageV2Extension?.message)
                ]
              : m;

      if (!k.msg) {
        k.msg = m || k.message;
      }

      k.body =
        k?.message?.conversation ||
        k?.msg?.text ||
        k?.msg?.caption ||
        k?.msg?.contentText ||
        k?.msg?.selectedDisplayText ||
        k?.msg?.title ||
        k?.msg?.description ||
        (k.mtype === 'extendedTextMessage' ? k.msg?.text : '') ||
        (k.mtype === 'imageMessage' ? k.msg?.caption : '') ||
        (k.mtype === 'videoMessage' ? k.msg?.caption : '') ||
        (k.mtype === 'buttonsResponseMessage' ? k.msg?.selectedButtonId : '') ||
        (k.mtype === 'listResponseMessage'
          ? k.msg?.singleSelectReply?.selectedRowId
          : '') ||
        (k.mtype === 'templateButtonReplyMessage' ? k.msg?.selectedId : '') ||
        (k.mtype === 'interactiveResponseMessage'
          ? (() => {
              try {
                return (
                  JSON.parse(
                    k.msg?.nativeFlowResponseMessage?.paramsJson || '{}',
                  )?.id || ''
                );
              } catch {
                return '';
              }
            })()
          : '') ||
        (k.mtype === 'conversation' ? k.message?.conversation : '') ||
        '';

      k.text = k.body;
      k.mentionedJid = k.msg?.contextInfo?.mentionedJid || [];
      let n = k.msg?.contextInfo?.quotedMessage || null;

      if (n) {
        n = extractMessageContent(n) || n;

        let o = getContentType(n) || Object.keys(n || {})[0];

        if (o && n[o]) {
          k.quoted = n[o];
          if (o === 'productMessage') {
            let productType = getContentType(k.quoted);

            if (productType && k.quoted?.[productType]) {
              o = productType;
              k.quoted = k.quoted[productType];
            }
          }

          if (typeof k.quoted === 'string') {
            k.quoted = {
              text: k.quoted,
            };
          }

          if (k.quoted && typeof k.quoted === 'object') {
            k.quoted.key = {
              remoteJid: k.msg?.contextInfo?.remoteJid || k.chat,

              participant: j.getJid(k.msg?.contextInfo?.participant || ''),

              fromMe: areJidsSameUser(
                j.getJid(k.msg?.contextInfo?.participant || ''),
                jidNormalizedUser(j.user.id),
              ),

              id: k.msg?.contextInfo?.stanzaId || '',
            };

            k.quoted.mtype = o;

            k.quoted.chat = k.quoted.key.remoteJid;

            k.quoted.id = k.quoted.key.id;

            k.quoted.from = /g\.us|status/.test(k.quoted.chat)
              ? k.quoted.key.participant
              : k.quoted.chat;

            k.quoted.isBaileys = k.quoted.id
              ? k.quoted.id.startsWith('3EB0') ||
                k.quoted.id.startsWith('B1E') ||
                k.quoted.id.startsWith('3F8') ||
                k.quoted.id.startsWith('BAE')
              : false;

            k.quoted.sender = j.getJid(k.quoted.key.participant);

            k.quoted.fromMe = k.quoted.sender === j.user.id;

            k.quoted.text =
              k.quoted.text ||
              k.quoted.caption ||
              k.quoted.conversation ||
              k.quoted.contentText ||
              k.quoted.selectedDisplayText ||
              k.quoted.title ||
              k.quoted.description ||
              '';

            k.quoted.mentionedJid = k.msg?.contextInfo?.mentionedJid || [];

            k.quoted.fakeObj = proto.WebMessageInfo.fromObject({
              key: k.quoted.key,
              message: n,
              ...(k.isGroup
                ? {
                    participant: k.quoted.sender,
                  }
                : {}),
            });

            k.quoted.download = (saveToFile = false) =>
              j.downloadM(
                k.quoted,
                k.quoted.mtype.replace(/message/i, ''),
                saveToFile,
              );
          }
        }
      }

      // =========================
      // DOWNLOAD
      // =========================

      if (k.msg?.url) {
        k.download = (saveToFile = false) =>
          j.downloadM(k.msg, k.mtype.replace(/message/i, ''), saveToFile);
      }
    }

    k.reply = async (text, options = {}) => {
      const chat = options.chat || k.chat;

      const quoted = options.quoted || k;

      const mentions = [...String(text || '').matchAll(/@(\d{0,16})/g)].map(
        (v) => v[1] + '@s.whatsapp.net',
      );

      return j.sendMessage(
        chat,
        {
          text: String(text),
          mentions,
          ...options,
        },
        {
          quoted,
        },
      );
    };
    k.react = async (emot) => {
      return await j.sendMessage(k.chat, {
        react: {
          text: emot,
          key: k.key,
        },
      });
    };

    return k;
  } catch (err) {
    console.log(chalk.redBright('[CONFIG ERROR]'), err);
    return k;
  }
};

const __filename = fileURLToPath(import.meta.url);

fs.watchFile(__filename, () => {
  fs.unwatchFile(__filename);

  console.log(
    chalk.white.bold('~> Update File:'),
    chalk.green.bold(__filename),
  );

  import(`${pathToFileURL(__filename).href}?update=${Date.now()}`);
});
