/**

   * WhatsApp bot base using baileys (@wishkeysocket/baileys)
   * Type plugins × case | Modules ESM
   * Creator t.me/jarroffc2 
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
   
   ** [ID] - Baca file README.md untuk melihat panduan!
   ** [ENG] -  Read the README.md file to see the guide!
   
   ** Copyright (©) Jarrxz 2026 **
   
**/

export function makeInMemoryStore() {

	const store = new Map()

	const MAX_STORE = 5000

	const MSG_TTL = 30 * 60 * 1000

	const makeKey = (jid, id) =>
		`${jid}:${id}`

	const loadMessage = (jid, id) => {
		return store.get(makeKey(jid, id))
	}

	const saveMessage = (msg) => {

		try {

			if (
				!msg?.key?.remoteJid ||
				!msg?.key?.id
			) return

			const key = makeKey(
				msg.key.remoteJid,
				msg.key.id
			)

			// simpan FULL object
			store.set(key, {
				...msg
			})

			// auto delete
			setTimeout(() => {
				store.delete(key)
			}, MSG_TTL)

			// prune
			if (store.size > MAX_STORE) {

				const first =
					store.keys().next().value

				if (first) {
					store.delete(first)
				}
			}

		} catch (e) {
			console.log(e)
		}
	}

	const bind = (ev) => {

		ev.on(
			'messages.upsert',
			({ messages }) => {

				for (const msg of messages) {
					saveMessage(msg)
				}
			}
		)

		ev.on(
			'messages.update',
			(updates) => {

				for (const item of updates) {

					try {

						const key =
							makeKey(
								item.key.remoteJid,
								item.key.id
							)

						const old =
							store.get(key)

						if (!old) continue

						// merge aman
						store.set(key, {
							...old,
							update: {
								...(old.update || {}),
								...(item.update || {})
							},
							message:
								item.update?.message ||
								old.message
						})

					} catch {}
				}
			}
		)

		ev.on(
			'messages.delete',
			(item) => {

				if (!('keys' in item))
					return

				for (const key of item.keys) {

					store.delete(
						makeKey(
							key.remoteJid,
							key.id
						)
					)
				}
			}
		)

		ev.on(
			'chats.delete',
			(deletions) => {

				for (const jid of deletions) {

					for (const key of store.keys()) {

						if (
							key.startsWith(jid + ':')
						) {
							store.delete(key)
						}
					}
				}
			}
		)
	}

	return {
		bind,
		loadMessage
	}
}