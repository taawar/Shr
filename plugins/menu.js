import fs from 'fs';
import path from 'path';
import { getUser } from '../data/database.js';

const IMAGES_DIR = path.join(process.cwd(), 'src', 'images');

const loadThumbnails = () => {
  if (!fs.existsSync(IMAGES_DIR)) return [];
  return fs
    .readdirSync(IMAGES_DIR)
    .filter((file) => /^menu.*\.(jpe?g|png|webp)$/i.test(file))
    .sort()
    .map((file) => fs.readFileSync(path.join(IMAGES_DIR, file)));
};

const cachedThumbnails = loadThumbnails();

const handler = async (
  m,
  { sock, getMenuData, usedPrefix, isOwner, isPremium, text },
) => {
  try {
    const menu = getMenuData();
    const categories = Object.keys(menu).sort();
    const sub = (text || '').trim().toLowerCase();

    const user = await getUser(m.sender, m.pushName);

    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      }).format(new Date()),
    );

    const greeting =
      hour >= 4 && hour < 10
        ? 'Selamat pagi 🌤️'
        : hour >= 10 && hour < 15
          ? 'Selamat siang ☀️'
          : hour >= 15 && hour < 18
            ? 'Selamat sore 🌥️'
            : hour >= 18 && hour < 24
              ? 'Selamat malam 🌙'
              : 'Selamat tengah malam 🌌';

    const status = isOwner
      ? 'Owner 👑'
      : isPremium
        ? 'Premium ✨'
        : 'Free User';

    const prefix = global.multiprefix ? global.prefix || '.' : 'Multi Prefix';

    const formatCategory = (category, commands) => {
      if (!commands?.length) return '';

      const list = commands.map((cmd) => `│  ◦ ${usedPrefix}${typeof cmd === 'string' ? cmd : cmd.cmd}`).join('\n');

      return [
        `╭─「 ✦ ${category.toUpperCase()} ✦ 」`,
        list,
        '╰──────────────',
      ].join('\n');
    };

    const header = [
      `╭─「 ${global.namaBot} 」`,
      `│  ${greeting} @${m.sender.split('@')[0]}`,
      `│  ♡ Nama   : ${user.name || m.pushName || 'Unknown'}`,
      `│  ♡ Status : ${status}`,
      `│  ♡ Limit  : ${user.limit_val ?? 0}`,
      '╰──────────────',
    ].join('\n');

    const botInfo = [
      '╭─「 BOT INFO 」',
      `│  ◦ Bot      : ${global.namaBot}`,
      `│  ◦ Creator  : ${global.namaOwner}`,
      `│  ◦ Version  : ${global.versi || '-'}`,
      `│  ◦ Prefix   : ${prefix}`,
      `│  ◦ Mode     : ${global.public ? 'Public' : 'Self'}`,
      '╰──────────────',
    ].join('\n');

    const footer = [
      '──────────────',
      `♡ ${global.namaBot} • Made with love`,
      `  by ${global.namaOwner} ✦`,
    ].join('\n');

    const categoryAliases = {
      download: 'downloader',
      downloads: 'downloader',
      dl: 'downloader',
      group: 'grup',
      groups: 'grup',
      gc: 'grup',
      tool: 'tools',
      own: 'owner',
      others: 'other',
      makers: 'maker',
    };

    const resolveCategory = (input) => {
      if (!input) return null;
      const normalized = input.toLowerCase();

      // 1. Exact match (case-insensitive)
      const exact = categories.find((c) => c.toLowerCase() === normalized);
      if (exact) return exact;

      // 2. Alias match
      const aliased = categoryAliases[normalized];
      if (aliased) {
        const matchAlias = categories.find((c) => c.toLowerCase() === aliased);
        if (matchAlias) return matchAlias;
      }

      // 3. Partial / prefix match (misal: "down" -> "downloader", "downloads" -> "downloader")
      const partial = categories.find((c) => {
        const lower = c.toLowerCase();
        return (
          lower.startsWith(normalized) ||
          normalized.startsWith(lower) ||
          lower.includes(normalized)
        );
      });
      if (partial) return partial;

      return null;
    };

    const matchedCategory = resolveCategory(sub);
    let content = '';

    if (sub === 'all') {
      content = categories
        .map((category) => formatCategory(category, menu[category]))
        .filter(Boolean)
        .join('\n\n');
    } else if (matchedCategory) {
      content = formatCategory(matchedCategory, menu[matchedCategory]);
    } else if (sub) {
      content = [
        `૮₍ ˶•⤙•˶ ₎ა Kategori *${sub}* tidak ditemukan.`,
        '',
        '✦ Kategori yang tersedia:',
        categories.map((category) => `  ◦ ${category}`).join('\n'),
        '',
        `Ketik *${usedPrefix}menu all* untuk melihat semua fitur.`,
      ].join('\n');
    } else {
      const categoryList = categories
        .map((category) => `│  ◦ ${category}`)
        .join('\n');

      content = [
        '╭─「 📖 MENU LIST 」',
        categoryList,
        '╰──────────────',
        '',
        '୨୧ Cara penggunaan',
        `  ◦ ${usedPrefix}menu all`,
        `  ◦ ${usedPrefix}menu ${categories[0] || 'downloader'}`,
        'Pilih kategori di atas untuk melihat fiturnya ♡',
      ].join('\n');
    }

    const caption = [header, '', botInfo, '', content, '', footer].join('\n');

    const thumbnail = cachedThumbnails.length
      ? cachedThumbnails[Math.floor(Math.random() * cachedThumbnails.length)]
      : undefined;

    await sock.sendLinkPreview(
      m.chat,
      {
        text: `https://instagram.com/dtya.css\n${caption}`,
        url: 'https://instagram.com/dtya.css',
        title: global.namaBot || 'Sh - Rain',
        description: 'Beautiful Memos',
        ...(thumbnail && { thumbnail }),
        thumbnailWidth: 768,
        thumbnailHeight: 1280,
        contextInfo: {
          mentionedJid: [m.sender],
        },
      },
      {
        quoted: m,
      },
    );
  } catch (error) {
    return m.error(error, 'Gagal menampilkan menu');
  }
};

handler.command = ['menu'];

export default handler;
