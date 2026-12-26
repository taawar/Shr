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
import chalk from 'chalk';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);

//setting default owner bot
global.owner = ['62895630140094'];

//setting info bot
global.namaOwner = 'Afrz';
global.namaBot = 'Sh Rain';
global.versi = '6.0.1';
global.typeSc = 'plugins manager';
global.module = 'ECMAScript Module (ESM)';
global.data = 'LocalJSON';
global.rtBot = 'NodeJS';
global.library = 'Baileys';
global.url = 'https://t.me/xzpanels_bot';

//id channel
global.idch = '120363420360528990@newsletter';

//setting foto bot
global.thumbnail = 'https://i.ibb.co.com/whyB6jSf/download-1-3.jpg';
global.fotoreply = 'https://athars.space/uploads/fcb4681b.jpeg';

global.limit = 10; //limit default 10, bebas di rubah (limit otomatis di reset dalam waktu 24 jam)

global.bot = true //jangan diubah 
global.mainSock = null // jangan di ubah 

global.ghTokens = ''; //token Github
global.userGh = ''; //username github

global.mess = {
	owner: '[Reject] - owners only',
	mainOwner: '[Reject] - main bot owner only',
	admin: '[Reject] - admins group only',
	botAdmin: '[Reject] - bot harus admin',
	group: '[Reject] - harus di dalam grup',
	sewa: '[Reject] - premium user only',
	vip: '[Reject] - owners & premium users only',
	private: '[Reject] - harus di chat pribadi',
};

fs.watchFile(__filename, () => {
	fs.unwatchFile(__filename);
	console.log(chalk.white.bold('~> Update File :'), chalk.green.bold(__filename));
	import(`${pathToFileURL(__filename).href}?update=${Date.now()}`);
});
