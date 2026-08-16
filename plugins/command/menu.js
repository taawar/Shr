import { getUser } from "../../lib/database.js";

const handler = async (
  m,
  { sock, getMenuData, usedPrefix, isOwner, isPremium, text },
) => {
  try {
    const menu = getMenuData();
    const categories = Object.keys(menu).sort();
    const sub = (text || "").trim().toLowerCase();

    const user = await getUser(m.sender, m.pushName);

    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      }).format(new Date()),
    );

    const greeting =
      hour >= 4 && hour < 10
        ? "Selamat pagi 🌤️"
        : hour >= 10 && hour < 15
          ? "Selamat siang ☀️"
          : hour >= 15 && hour < 18
            ? "Selamat sore 🌥️"
            : hour >= 18 && hour < 24
              ? "Selamat malam 🌙"
              : "Selamat tengah malam 🌌";

    const status = isOwner
      ? "Owner 👑"
      : isPremium
        ? "Premium ✨"
        : "Free User";

    const prefix = global.multiprefix ? global.prefix || "." : "Multi Prefix";

    const formatCategory = (category, commands) => {
      if (!commands?.length) return "";

      const list = commands.map((cmd) => `│  ◦ ${usedPrefix}${cmd}`).join("\n");

      return [
        `╭─「 ✦ ${category.toUpperCase()} ✦ 」`,
        list,
        "╰──────────────",
      ].join("\n");
    };

    const header = [
      `╭─「 ${global.namaBot} 」`,
      `│  ${greeting} @${m.sender.split("@")[0]}`,
      "│",
      `│  ♡ Nama   : ${user.name || m.pushName || "Unknown"}`,
      `│  ♡ Status : ${status}`,
      `│  ♡ Limit  : ${user.limit_val ?? 0}`,
      "╰──────────────",
    ].join("\n");

    const botInfo = [
      "╭─「 BOT INFO 」",
      `│  ◦ Bot      : ${global.namaBot}`,
      `│  ◦ Creator  : ${global.namaOwner}`,
      `│  ◦ Version  : ${global.versi || "-"}`,
      `│  ◦ Prefix   : ${prefix}`,
      `│  ◦ Mode     : ${global.public ? "Public" : "Self"}`,
      "╰──────────────",
    ].join("\n");

    const footer = [
      "──────────────",
      `♡ ${global.namaBot} • Made with love`,
      `  by ${global.namaOwner} ✦`,
    ].join("\n");

    let content = "";

    if (sub === "all") {
      content = categories
        .map((category) => formatCategory(category, menu[category]))
        .filter(Boolean)
        .join("\n\n");
    } else if (sub && categories.includes(sub)) {
      content = formatCategory(sub, menu[sub]);
    } else if (sub) {
      content = [
        `૮₍ ˶•⤙•˶ ₎ა Kategori *${sub}* tidak ditemukan.`,
        "",
        "✦ Kategori yang tersedia:",
        categories.map((category) => `  ◦ ${category}`).join("\n"),
        "",
        `Ketik *${usedPrefix}menu all* untuk melihat semua fitur.`,
      ].join("\n");
    } else {
      const categoryList = categories
        .map((category) => `│  ◦ ${category}`)
        .join("\n");

      content = [
        "╭─「 📖 MENU LIST 」",
        categoryList,
        "╰──────────────",
        "",
        "୨୧ Cara penggunaan",
        `  ◦ ${usedPrefix}menu all`,
        `  ◦ ${usedPrefix}menu ${categories[0] || "downloader"}`,
        "",
        "Pilih kategori di atas untuk melihat fiturnya ♡",
      ].join("\n");
    }

    const caption = [header, "", botInfo, "", content, "", footer].join("\n");

    const thumbnails = [
  'https://iili.io/Cvu63LF.md.jpg',
  'https://iili.io/CvurUAB.md.jpg',
  'https://iili.io/Cvu4pdx.md.jpg',
  'https://iili.io/Cvu4lx1.md.webp'
];
    const thumbnail = thumbnails[Math.floor(Math.random() * thumbnails.length)];

    await sock.sendLinkPreview(
      m.chat,
      {
        text: `https://github.com\n${caption}`,
        url: "https://github.com",
        title: global.namaBot || "Sh - Rain",
        description: "Beautiful Memos",
        thumbnail,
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
    return m.error(error, "Gagal menampilkan menu");
  }
};

handler.command = ["menu"];

export default handler;
