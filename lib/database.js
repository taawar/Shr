/**

   * WhatsApp bot base using baileys (@wishkeysocket/baileys)
   * Type plugins × case | Modules ESM
   * Creator t.me/jarroffc2 
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
   
   ** [ID] - Baca file README.md untuk melihat panduan!
   ** [ENG] -  Read the README.md file to see the guide!
   
   ** Copyright (©) Jarrxz 2026 **
   
**/

import fs from 'fs';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'database.json');

const DEFAULT_DB = {
	users: {},
	groups: {},
	settings: {
		bot: {
			id: 'bot',
			prefix: '.',
			multiprefix: 0,
			public: 1,
		},
	},
};

let _db = null;
let _saveTimer = null;

const loadDb = () => {
	if (_db) return _db;

	if (!fs.existsSync(path.dirname(DB_PATH))) {
		fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
	}

	if (!fs.existsSync(DB_PATH)) {
		_db = structuredClone(DEFAULT_DB);
		fs.writeFileSync(DB_PATH, JSON.stringify(_db, null, 2));
	} else {
		try {
			_db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
			if (!_db.users) _db.users = {};
			if (!_db.groups) _db.groups = {};
			if (!_db.settings) _db.settings = {};
			if (!_db.settings.bot) _db.settings.bot = structuredClone(DEFAULT_DB.settings.bot);
		} catch (e) {
			console.error('[DB] Gagal parse database.json, reset ke default:', e.message);
			_db = structuredClone(DEFAULT_DB);
		}
	}
	return _db;
};

const saveDb = () => {
	if (_saveTimer) clearTimeout(_saveTimer);
	_saveTimer = setTimeout(() => {
		try {
			fs.writeFileSync(DB_PATH, JSON.stringify(_db, null, 2));
		} catch (e) {
			console.error('[DB] Gagal save database.json:', e.message);
		}
	}, 1500);
};

const DEFAULT_USER = (jid, name) => ({
	id: jid,
	name: name || '',
	limit_val: 20,
	balance: 1000,
	premium: 0,
	health: 100,
	stamina: 100,
	level: 1,
	exp: 0,
	role: 'Warga',
	potion: 0,
	iron: 0,
	gold: 0,
	diamond: 0,
	common_crate: 0,
	sword: 0,
});

const DEFAULT_GROUP = (jid) => ({
	id: jid,
	mute: 0,
	welcome: 0,
	goodbye: 0,
	antilink: 0,
	antidelete: 0,
	antiviewonce: 0,
	antitoxic: 0,
	antibot: 0,
	antisticker: 0,
	rpg_mode: 1,
});

const initDb = () => {
	loadDb();
	console.log('[DB] database.json loaded');
	return Promise.resolve();
};

const getUser = (jid, name) => {
	const db = loadDb();
	if (!db.users[jid]) {
		db.users[jid] = DEFAULT_USER(jid, name);
		saveDb();
	}
	return Promise.resolve(db.users[jid]);
};

const getGroup = (jid) => {
	const db = loadDb();
	if (!db.groups[jid]) {
		db.groups[jid] = DEFAULT_GROUP(jid);
		saveDb();
	}
	return Promise.resolve(db.groups[jid]);
};

const updateData = (table, id, column, value) => {
	if (!['users', 'groups', 'settings'].includes(table)) {
		return Promise.reject(new Error('Invalid table: ' + table));
	}
	const db = loadDb();
	if (!db[table][id]) {
		if (table === 'users') db[table][id] = DEFAULT_USER(id, '');
		else if (table === 'groups') db[table][id] = DEFAULT_GROUP(id);
		else db[table][id] = { id };
	}
	db[table][id][column] = value;
	saveDb();
	return Promise.resolve(1);
};

const incrementData = (table, id, column, value) => {
	if (!['users', 'groups'].includes(table)) {
		return Promise.reject(new Error('Invalid table: ' + table));
	}
	const db = loadDb();
	if (!db[table][id]) {
		if (table === 'users') db[table][id] = DEFAULT_USER(id, '');
		else db[table][id] = DEFAULT_GROUP(id);
	}
	db[table][id][column] = (db[table][id][column] || 0) + value;
	saveDb();
	return Promise.resolve(1);
};

const getSettings = () => {
	const db = loadDb();
	const s = db.settings?.bot || DEFAULT_DB.settings.bot;
	return Promise.resolve(s);
};

const getMutedGroups = () => {
	const db = loadDb();
	return Promise.resolve(
		Object.values(db.groups)
			.filter((v) => v.mute === 1)
			.map((v) => ({ id: v.id }))
	);
};

export { initDb, getUser, getGroup, updateData, incrementData, getSettings, getMutedGroups };
