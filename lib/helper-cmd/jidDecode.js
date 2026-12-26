/*

  WhatsApp bot base || jxz based 
  WhatsApp bot dengan library Baileys & runtime di NodeJs
  
  * Creator : @jarroffc2
  * Follow : https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

 Jangan lupa baca README.md & EXAMPLE.js yaa

*/

import NodeCache from 'node-cache';
import { jidDecode } from '@whiskeysockets/baileys';

export const attachIdentityHelpers = (sock, groupCache) => {
	sock.decodeJid = (jid) => {
		if (!jid) return jid;
		if (/:\d+@/gi.test(jid)) {
			let decode = jidDecode(jid) || {};
			return (decode.user && decode.server && decode.user + '@' + decode.server) || jid;
		} else return jid;
	};

	sock.stripDevice = (jid) => {
		if (!jid) return jid;
		return jid.replace(/:\d+(?=@)/, '');
	};

	const lidCache = new NodeCache({ stdTTL: 60 * 60, useClones: false });
	const findParticipantInMeta = (meta, jid) => {
		if (!meta?.participants) return null;
		return meta.participants.find(p => p.lid === jid || p.id === jid) || null;
	};

	sock.lidToJid = async (jid, groupJid = null) => {
		if (!jid) return jid;
		jid = sock.stripDevice(sock.decodeJid(jid));
		if (!jid.endsWith('@lid')) return jid;

		const cached = lidCache.get(jid);
		if (cached) return cached;

		const save = (r) => { if (r && !r.endsWith('@lid')) lidCache.set(jid, r); return r; };

		const tryFromMeta = (meta) => {
			const found = findParticipantInMeta(meta, jid);
			if (!found) return null;
			if (found.username) return found.id || jid;
			return [found.phoneNumber, found.jid, found.id]
				.filter(v => v && !v.endsWith('@lid'))
				.map(v => sock.stripDevice(v))[0] || null;
		};

		if (groupJid) {
			const r = tryFromMeta(groupCache.get(groupJid));
			if (r) return save(r);
		}

		for (const k of groupCache.keys()) {
			const r = tryFromMeta(groupCache.get(k));
			if (r) return save(r);
		}

		try {
			const pn = await sock.signalRepository?.lidMapping?.getPNForLID(jid);
			if (pn) return save(sock.stripDevice(pn));
		} catch {}

		return jid;
	};

	sock.getMe = (jid, groupJid = null) => {
		if (!jid) return { lid: null, jid: null };
		const cleanJid = sock.stripDevice(sock.decodeJid(jid));

		if (!cleanJid.endsWith('@lid')) {
			return { lid: null, jid: cleanJid };
		}
		
		const tryFromMeta = (meta) => findParticipantInMeta(meta, cleanJid);

		let found = null;
		if (groupJid) {
			found = tryFromMeta(groupCache.get(groupJid));
		}

		if (!found) {
			for (const k of groupCache.keys()) {
				found = tryFromMeta(groupCache.get(k));
				if (found) break;
			}
		}

		if (!found) {
			return { lid: cleanJid, jid: null };
		}

		if (found.username) {
			return {
				lid: found.id || cleanJid,
				username: found.username
			};
		} else {
			const resolvedJid = [found.phoneNumber, found.jid, found.id]
				.filter(v => v && !v.endsWith('@lid'))
				.map(v => sock.stripDevice(v))[0] || null;
			return {
				lid: found.id || cleanJid,
				jid: resolvedJid
			};
		}
	};

	sock.resolveMJids = async (m) => {
		try {
			const groupJid = m.isGroup ? m.chat : null;
			const rawSender = m.sender;
			if (m.sender) m.sender = await sock.lidToJid(m.sender, groupJid);
			if (m.key?.participant) m.key.participant = await sock.lidToJid(m.key.participant, groupJid);
			if (m.key?.remoteJid && m.key.remoteJid.endsWith('@lid')) {
				m.key.remoteJid = await sock.lidToJid(m.key.remoteJid, groupJid);
			}
			if (m.chat && m.chat.endsWith('@lid')) m.chat = await sock.lidToJid(m.chat, groupJid);
			if (Array.isArray(m.mentionedJid) && m.mentionedJid.length) {
				m.mentionedJid = await Promise.all(m.mentionedJid.map(j => sock.lidToJid(j, groupJid)));
			}
			if (m.quoted?.sender) m.quoted.sender = await sock.lidToJid(m.quoted.sender, groupJid);
			if (m.quoted?.participant) m.quoted.participant = await sock.lidToJid(m.quoted.participant, groupJid);

			m.senderInfo = sock.getMe(rawSender, groupJid);
		} catch (e) {
			console.error('[resolveMJids] error:', e);
		}
		return m;
	};

	sock.insertAllGroup = async () => {
		const groups = (await sock.groupFetchAllParticipating().catch(() => null)) || {};
		for (const jid in groups) {
			groupCache.set(jid, groups[jid]);
		}
	};

	sock.getJid = (jid) => {
		if (!jid) return jid;
		return jid;
	};

	sock.normJid = (jid) => {
		if (!jid) return '';
		return jid.split('@')[0].split(':')[0];
	};

	sock.cleanNumList = (arr) => {
		if (!Array.isArray(arr)) return [];
		return arr.map(v => String(v).replace(/[^0-9]/g, ''));
	};
    
    sock.getRealUser = (jid, groupJid = null) => {
        if (!jid) return '';
        if (!jid.endsWith('@lid')) return jid.split('@')[0];
    
        const tryFromMeta = (meta) => {
            const found = meta?.participants?.find(p => p.lid === jid || p.id === jid);
            if (!found) return null;
            if (found.username) return found.username;
            return null;
        };
    
        if (groupJid) {
            const r = tryFromMeta(groupCache.get(groupJid));
            if (r) return r;
        }
    
        for (const k of groupCache.keys()) {
            const r = tryFromMeta(groupCache.get(k));
            if (r) return r;
        }
        return jid.split('@')[0];
    };

	sock.groupCache = groupCache;

	sock.getCachedGroupMetadata = async (jid) => {
		let metadata = groupCache.get(jid);

		if (!metadata) {
			metadata = await sock.groupMetadata(jid);
			groupCache.set(jid, metadata);
		}

		return metadata;
	};
};
