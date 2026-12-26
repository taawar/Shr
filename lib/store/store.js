/*

  WhatsApp bot base || jxz based 
  WhatsApp bot dengan library Baileys & runtime di NodeJs
  
  * Creator : @jarroffc2
  * Follow : https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

 Jangan lupa baca README.md & EXAMPLE.js yaa

*/

export function makeInMemoryStore() {

	const store = new Map()

	const MAX_STORE = 5000

	const MSG_TTL = 30 * 60 * 1000

	let _onDeleteCallback = null
	const onDelete = (fn) => { _onDeleteCallback = fn }

	const makeKey = (jid, id) =>
		`${jid}:${id}`

	const loadMessage = (jid, id) => {
		return store.get(makeKey(jid, id))
	}

	const saveMessage = (msg) => {
		try {
			if (!msg?.key?.remoteJid || !msg?.key?.id) return

			const key = makeKey(msg.key.remoteJid, msg.key.id)
			store.set(key, { ...msg })

			setTimeout(() => { store.delete(key) }, MSG_TTL)

			if (store.size > MAX_STORE) {
				const first = store.keys().next().value
				if (first) store.delete(first)
			}
		} catch (e) {
			console.log(e)
		}
	}

	const bind = (ev) => {

		ev.on('messages.upsert', ({ messages }) => {
			for (const msg of messages) {
				saveMessage(msg)
			}
		})

		ev.on('messages.update', (updates) => {
			for (const item of updates) {
				try {
					const key = makeKey(item.key.remoteJid, item.key.id)
					const old = store.get(key)

					const stubType = item.update?.messageStubType
					if (stubType === 1) {
						console.log('[ANTIDEL] Delete detected via messages.update:', JSON.stringify(item.key))
						if (old && _onDeleteCallback) {
							try { _onDeleteCallback(item.key, old) } catch (e) {
								console.error('[ANTIDEL] callback error:', e)
							}
						}
						store.delete(key)
						continue
					}
				
					if (!old) continue

					store.set(key, {
						...old,
						update: {
							...(old.update || {}),
							...(item.update || {})
						},
						message: item.update?.message || old.message
					})

				} catch {}
			}
		})

		ev.on('messages.delete', (item) => {
			if (!('keys' in item)) return
			for (const key of item.keys) {
				const cached = store.get(makeKey(key.remoteJid, key.id))
				if (cached && _onDeleteCallback) {
					try { _onDeleteCallback(key, cached) } catch {}
				}
				store.delete(makeKey(key.remoteJid, key.id))
			}
		})

		ev.on('chats.delete', (deletions) => {
			for (const jid of deletions) {
				for (const key of store.keys()) {
					if (key.startsWith(jid + ':')) {
						store.delete(key)
					}
				}
			}
		})
	}

	return {
		bind,
		loadMessage,
		saveMessage,
		onDelete
	}
}
