import axios from 'axios';

function extractorTiktokUrl(text) {
  const match = String(text || '').match(/(https?:\/\/)?(?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+/i);
  if (!match) return null;
  const cleaned = match[0].replace(/[.,!?)\]}'"]+$/, '');
  return cleaned.startsWith('http') ? cleaned : `https://${cleaned}`;
}

let h = async (m, { sock, text, usedPrefix, command }) => {
  try {
    if (!text) {
      return m.reply(`Download Media Dari Tiktok\n*Contoh:* ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`);
    }
    const tturl = extractorTiktokUrl(text);
    if (!tturl) {
      return m.reply(`Itu bukan url tiktok yang valid\n> ex: ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`);
    }
    m.react('⏱️');
    const data = await tiktok(tturl);
    if (data.type === 'carousel' && data.slide?.length) {
      await sock.sendMessage(
        m.chat,
        {
          image: { url: data.slide[0] },
          caption: `${data.title ? `*${data.title}*` : ''}\n@${data.username}\n> Total Slide: ${data.slide.length}`
        },
        { quoted: m }
      );
      for (const img of data.slide.slice(1)) {
        await sock.sendMessage(
          m.chat,
          {
            image: { url: img }
          },
          { quoted: m }
        );
      }
      if (data.music?.playUrl) {
        await sock.sendMessage(
          m.chat,
          {
            audio: { url: data.music.playUrl },
            mimetype: 'audio/mpeg',
            ptt: false
          },
          { quoted: m }
        );
      }
    }
    else if (data.type === 'video' && data.video?.url) {
      await sock.sendMessage(
        m.chat,
        {
          video: { url: data.video.url },
          caption: `${data.title ? `*${data.title}*` : ''}\n@${data.username}`
        },
        { quoted: m }
      );
      if (data.music?.playUrl) {
        await sock.sendMessage(
          m.chat,
          {
            audio: { url: data.music.playUrl },
            mimetype: 'audio/mpeg',
            ptt: false
          },
          { quoted: m }
        );
      }
    }
    else {
      return m.reply('Media tidak ditemukan.');
    }
    m.react('✅');
  } catch (err) {
    console.error(err);
    m.reply('Terjadi Kesalahan...: ' + (err?.message || err));
  }
};
h.command = /^(tt|ttdl|tiktokdownloader|tiktok)$/i;
h.help = ['tiktok'];
h.tags = ['downloader'];
h.limit = 1;
h.register = true;
export default h;

async function tiktok(url) {
  const res = await tikwm(url);
  if (!res || res.code !== 0 || !res.data) {
    throw new Error(res?.msg || res?.data?.msg || 'Gagal ambil data tiktok');
  }
  const d = res.data;
  const fix = (u) => (u ? (u.startsWith('http') ? u : 'https://tikwm.com' + u) : null);
  const isSlide = Array.isArray(d.images) && d.images.length > 0;

  return {
    type: isSlide ? 'carousel' : 'video',
    title: d.title || '',
    username: d.author?.unique_id || d.author?.nickname || '',
    slide: isSlide ? d.images.map(fix) : [],
    video: isSlide ? null : { url: fix(d.hdplay || d.play || d.wmplay) },
    music: { playUrl: d.music || null },
  };
}

async function tikwm(url) {
  const body = new URLSearchParams({
    url,
    count: 12,
    cursor: 0,
    web: 1,
    hd: 1,
  });
  const headers = {
    accept: 'application/json, text/javascript, */*; q=0.01',
    'accept-language': 'en-GB,en;q=0.9,en-US;q=0.8',
    'cache-control': 'no-cache',
    'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
    pragma: 'no-cache',
    priority: 'u=1, i',
    'sec-ch-ua': '"Not;A=Brand";v="8", "Chromium";v="150", "Microsoft Edge";v="150"',
    'sec-ch-ua-arch': '"x86"',
    'sec-ch-ua-bitness': '"64"',
    'sec-ch-ua-full-version': '"150.0.4078.65"',
    'sec-ch-ua-full-version-list':
      '"Not;A=Brand";v="8.0.0.0", "Chromium";v="150.0.7871.115", "Microsoft Edge";v="150.0.4078.65"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-model': '""',
    'sec-ch-ua-platform': '"Windows"',
    'sec-ch-ua-platform-version': '"19.0.0"',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
    'x-requested-with': 'XMLHttpRequest',
    cookie:
      'current_language=en; _ga=GA1.1.1288289504.1783732828; _gcl_au=1.1.893989458.1783732829; cf_clearance=31p9L9R339LqTu15nkOB.bLZMuXVnspw.NneuqB6Lsk-1783833847-1.2.1.1-jYRDMwm5LQ2LrIMFBN9XHqX3jYbXVbpvHWYjx7herobHzwshc4YY.PgdvoLowxYCrh.ylMM866sxHtLkzh4NlyHf9KKPrQDUdbfzE5ItgBTcujwDtrFUDly4YSI0RnJgaQEEyMjmL81dve_S7gHpQdK9iEYxTOj36In_s02ftfvPkktf.kSNOhO.wukv9_pxOI.mRAh2ZU4q8.WOg7RT.96VfJiigrrF2WPvDJUTNM0TFSQ6nC23Zr6gCARZquN365Uyire4fErj4Ss_ItNE3dMrynfIfJkqgu6A.jiVdIiZFH_8UF3ekVhxwEjTbrWmmt1JZQx5542BA4zyQ2aYn71mIPBGvu4iccIx.TbL7pJhUXDOXYccw6lOw8bMNvbBa2BHBoO.vME4VM29WDeystci6D.4.3h1P58Bdtlc4yKXrew2v5p514.nddfRKBeAyXbv4u.oXDbgxWlXvBMXjUVSoZ1yJAvga0BZWA_PD_jFaPGV.07Fqbr4amx8D_p0; _ga_5370HT04Z3=GS2.1.s1783833848$o7$g0$t1783833848$j60$l0$h0',
    Referer: 'https://tikwm.com/',
  };
  const { data } = await axios.post('https://tikwm.com/api/', body, { headers });
  return data;
}