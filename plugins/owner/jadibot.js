import fs from 'fs'
import path from 'path'
import pino from 'pino'
import { Boom } from '@hapi/boom'
import NodeCache from 'node-cache';
import chalk from 'chalk';
import {
	makeWASocket,
	useMultiFileAuthState,
	fetchLatestBaileysVersion,
	DisconnectReason,
	makeCacheableSignalKeyStore,
	Browsers,
	jidDecode
} from '@whiskeysockets/baileys'

import ConfigBaileys from '../../lib/config.js'
import { handler_cmd } from '../../src/handler.js'
import makeHelper from '../../lib/helper-bails.js'

const bots = new Map()
const sessionsDir = path.join(process.cwd(), 'sessions_jadibot')

const pairingInProgress = new Set()

if (!fs.existsSync(sessionsDir)) {
	fs.mkdirSync(sessionsDir, { recursive: true })
}

const groupCache = new NodeCache({
	stdTTL: 5 * 60,
	useClones: false,
});

const normalizeNumber = (num = '') => num.replace(/[^0-9]/g, '')

async function startJadiBot(number, m, isStart = false) {
	const cleanNumber = normalizeNumber(number)
	const sessionName = `${cleanNumber}`
	const sessionPath = path.join(sessionsDir, sessionName)

	const { state, saveCreds } = await useMultiFileAuthState(sessionPath)
	const { version: v } = await fetchLatestBaileysVersion();

	const clients = makeWASocket({
		printQRInTerminal: false,
		logger: pino({ level: 'silent' }),
		version: v,
		browser: Browsers.macOS('Safari'),
		auth: {
			creds: state.creds,
			keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' }))
		}
	})

	makeHelper(clients)
	clients.isJadiBot = true

	clients.ev.on('creds.update', saveCreds)

	clients.getJid = (jid) => {
		if (!jid?.endsWith('@lid')) return jid;
		for (const key of groupCache.keys()) {
			const group = groupCache.get(key);
			const user = group?.participants?.find(
				(p) => p.lid === jid || p.id === jid
			);
			if (user) return user.phoneNumber || user.jid || user.id;
		}
		return jid;
	};

	clients.decodeJid = (jid) => {
		if (!jid) return jid;
		if (/:\d+@/gi.test(jid)) {
			let decode = jidDecode(jid) || {};
			return (decode.user && decode.server && decode.user + '@' + decode.server) || jid;
		}
		return jid;
	};

	clients.getCachedGroupMetadata = async (jid) => {
		let metadata = groupCache.get(jid);
		if (!metadata) {
			metadata = await clients.groupMetadata(jid);
			groupCache.set(jid, metadata);
		}
		return metadata;
	};

	clients.ev.on('connection.update', async (update) => {
		const { connection, lastDisconnect } = update

		if (connection === 'connecting') {
			console.log(chalk.yellow(`Connecting jadibot ${cleanNumber}`))
		}

		if (connection === 'open') {
			console.log(chalk.green(`Connected jadibot ${cleanNumber}`))

			bots.set(cleanNumber, {
				socket: clients,
				session: sessionPath
			})

			if (m?.chat && !isStart) {
				try {
					await global.mainSock.sendMessage(m.chat, {
						text: `*Jadibot* connected!\n\nBot number: *${cleanNumber}*\nStatus: *active*\n\n> © by jarrxz`
					}, { quoted: m })
				} catch {}
			}
		}

		if (connection === 'close') {
			const reason = new Boom(lastDisconnect?.error)?.output?.statusCode

			console.log(chalk.red(`Jadibot close ${cleanNumber}: ${reason}`))

			if (reason === DisconnectReason.loggedOut) {
				console.log(chalk.red(`Jadibot logout ${cleanNumber}`))

				bots.delete(cleanNumber)

				if (fs.existsSync(sessionPath)) {
					fs.rmSync(sessionPath, { recursive: true, force: true })
				}

				return
			}

			if (
				clients?.ws?.readyState === 1 ||
				clients?.ws?.readyState === 0
			) return

			console.log(chalk.yellow(`Reconnect jadibot ${cleanNumber}...`))

			setTimeout(async () => {
				try {
					await startJadiBot(cleanNumber, m, true)
				} catch (e) {
					console.log('Reconnect error:', e)
				}
			}, 5000)
		}
	})

	// pairing
	if (!state.creds.registered && !pairingInProgress.has(cleanNumber)) {
		pairingInProgress.add(cleanNumber)

		await new Promise(resolve => setTimeout(resolve, 2000))

		try {
			const code = await clients.requestPairingCode(cleanNumber)
			const format = code.match(/.{1,4}/g)?.join('-')

			await global.mainSock.sendButtons(m.chat, {
				text: `Your pairing code: *${format}*\n\nMasukan kode di WhatsApp:\n> Settings › perangkat tertaut › tautkan dengan nomor`,
				footer: `© powered by jarrxz`,
				buttons: [
					{ copy: format, text: 'Copy code' }
				]
			}, { quoted: m })

		} catch (e) {
			console.log('Pairing Error:', e)

			try { await clients.logout() } catch {}

			bots.delete(cleanNumber)

			if (fs.existsSync(sessionPath)) {
				fs.rmSync(sessionPath, { recursive: true, force: true })
			}

			try {
				await m.reply(`*Gagal generate pairing code:*\n\n${e.message}`)
			} catch {}

		} finally {
			pairingInProgress.delete(cleanNumber)
		}
	}

	clients.ev.on('messages.upsert', async (chatUpdate) => {
		try {
			if (chatUpdate.type !== 'notify') return
			const msg = chatUpdate.messages?.[0]
			if (!msg.message) return;
			if (msg.key.fromMe && !global.bot) return;
			const m2 = await ConfigBaileys(clients, msg)
			m2.isJadiBot = true
			await handler_cmd(clients, m2, chatUpdate)
		} catch (e) {
			console.log('Jadibot message error:', e)
		}
	})

	return clients
}

const handler = async (m, { command, args, usedPrefix }) => {

	switch (command) {

		case "jadibot": {
			const number = normalizeNumber(args[0] || '')

			if (!number) return m.reply(`Masukkan nomor terdaftar di WhatsApp!\n\nExample: ${usedPrefix}jadibot 628xxxx`)
			if (bots.has(number)) return m.reply('Bot sudah aktif')

			await m.reply('Load pairing code. . .')
			await startJadiBot(number, m)
		}
		break

		case "listjadibot":
		case "listbot": {
			if (bots.size === 0) return m.reply('Tidak ada jadibot aktif')

			let text = '*List jadibot:*\n\n'
			for (const [num] of bots) {
				text += `- ${num}\n`
			}

			return m.reply(text)
		}
		break

		case "stopjadibot":
		case "stopbot": {
			const number = normalizeNumber(args[0] || '')

			if (!number) return m.reply(`Example: ${usedPrefix}stopjadibot 62xxx\n\n${usedPrefix}listjadibot untuk melihat nomor`)

			const bot = bots.get(number)
			if (!bot) return m.reply('Nomor tidak ditemukan sebagai jadibot')

			bots.delete(number)

			try {
				await bot.socket.logout()
			} catch {}

			if (bot.session && fs.existsSync(bot.session)) {
				fs.rmSync(bot.session, { recursive: true, force: true })
			}

			m.reply('*Jadibot* berhasil dimatikan!')
		}
		break
	}
}

handler.command = [
	'jadibot',
	'listjadibot',
	'listbot',
	'stopbot',
	'stopjadibot',
]

handler.premium = true
handler.noJadiBot = true

export default handler