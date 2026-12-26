/*

  WhatsApp bot base || jxz based 
  WhatsApp bot dengan library Baileys & runtime di NodeJs
  
  * Creator : @jarroffc2
  * Follow : https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

 Jangan lupa baca README.md & EXAMPLE.js yaa

*/

import '../settings.js';
import './helper-cmd/quoted.js';
import './helper-cmd/function.js';

import { makeInMemoryStore } from './store/store.js';
import ConfigBaileys from './helper-cmd/config.js';
import { attachIdentityHelpers } from './helper-cmd/jidDecode.js';

import {
	mainDb,
	initDb,
	getUser,
	getGroup,
	updateData,
	incrementData,
	getSettings,
	getMutedGroups,
	getAllBypassGroups,
	isGroupBypassed,
	getNoPrefix,
	setNoPrefix,
	getMenuConfig,
	setMenuConfig,
	getPollCommands,
	getVoteKicks,
	saveDatabase,
} from '../data/database.js';

import {
	imageToWebp,
	videoToWebp,
	writeExif,
	writeExifImg,
	writeExifVid,
	exifAvatar,
	addExif,
} from './helper-cmd/webp.js'

import crmstore from './helper-cmd/crmstore.js';

import { handler_cmd } from '../src/handler.js';
import { loadPlugins, startWatcher, handleGroupUpdate } from '../src/plugins.js';

import { makeButtonsHelper } from './wraper-send/buttons-send.js';
import { makeA2UIHelper, A2UI, sendA2UIWidget } from './wraper-send/a2ui-send.js';
import { makeRichHelper, VERSION, Carousel, AIRich, Toolkit } from './wraper-send/rich-send.js';

global.makeInMemoryStore = makeInMemoryStore;
global.ConfigBaileys = ConfigBaileys;

global.attachIdentityHelpers = attachIdentityHelpers;

global.mainDb          = mainDb;

global.mainBotSet = mainDb.botSet;
for (const key of ['public', 'prefix', 'multiprefix', 'noPrefix']) {
	Object.defineProperty(global, key, {
		get: () => mainDb.botSet[key],
		set: (v) => { mainDb.botSet[key] = v; },
		configurable: true,
		enumerable: true,
	});
}

global.initDb          = initDb;
global.getUser         = getUser;
global.getGroup        = getGroup;
global.updateData      = updateData;
global.incrementData   = incrementData;
global.getSettings     = getSettings;
global.getMutedGroups  = getMutedGroups;
global.getAllBypassGroups = getAllBypassGroups;
global.isGroupBypassed = isGroupBypassed;
global.getNoPrefix     = getNoPrefix;
global.setNoPrefix     = setNoPrefix;
global.getMenuConfig   = getMenuConfig;
global.setMenuConfig   = setMenuConfig;
global.getPollCommands = getPollCommands;
global.getVoteKicks    = getVoteKicks;
global.saveDatabase    = saveDatabase;

global.imageToWebp  = imageToWebp;
global.videoToWebp  = videoToWebp;
global.writeExif    = writeExif;
global.writeExifImg = writeExifImg;
global.writeExifVid = writeExifVid;
global.exifAvatar   = exifAvatar;
global.addExif      = addExif;

global.crmstore = crmstore;

global.startWatcher = startWatcher;
global.handleGroupUpdate = handleGroupUpdate;
global.loadPlugins = loadPlugins;
global.handler_cmd = handler_cmd;

global.makeButtonsHelper = makeButtonsHelper;
global.makeA2UIHelper    = makeA2UIHelper;
global.A2UI              = A2UI;
global.sendA2UIWidget    = sendA2UIWidget;
global.makeRichHelper    = makeRichHelper;
global.VERSION           = VERSION;
global.Carousel          = Carousel;
global.AIRich            = AIRich;
global.Toolkit           = Toolkit;

export default ConfigBaileys;

export {
	mainDb,
	initDb,
	getUser,
	getGroup,
	updateData,
	incrementData,
	getSettings,
	getMutedGroups,
	getAllBypassGroups,
	isGroupBypassed,
	getNoPrefix,
	setNoPrefix,
	getMenuConfig,
	setMenuConfig,
	getPollCommands,
	getVoteKicks,
	saveDatabase,
};
