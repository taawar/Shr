import axios from 'axios';
import * as cheerio from 'cheerio';

let handler = async (m, { sock, text, usedPrefix, command }) => {
  try {
    if (!text) {
      return m.reply(
        `Download Media Dari Tiktok\n*Contoh:* ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`
      );
    }

    const tturl = extractorTiktokUrl(text);

    if (!tturl) {
      return m.reply(
        `Itu bukan url tiktok yang valid\n> ex: ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`
      );
    }

    await m.react('⏳');

    const data = await savetik(tturl);
console.log(data)
    if (data.type === 'slide') {
      for (let i = 0; i < data.image.length; i++) {
        await sock.sendMessage(
          m.chat,
          {
            image: { url: data.image[i] },
            caption:
              i === 0
                ? `${data.title || ''}\n\n> Total Slide: ${data.image.length}`
                : ''
          },
          { quoted: m }
        );
      }
    } else {
      await sock.sendMessage(
        m.chat,
        {
          video: { url: data.video },
          caption: data.title || ''
        },
        { quoted: m }
      );
    }

    if (data.music) {
      await sock.sendMessage(
        m.chat,
        {
          audio: { url: data.music },
          mimetype: 'audio/mpeg',
          ptt: false
        },
        { quoted: m }
      );
    }

    await m.react('✅');
  } catch (error) {
    await m.react('❌');
    return m.error(
      error,
      'Terjadi error, silahkan coba lagi nanti'
    );
  }
};

handler.command = /^(tt|ttdl|tiktok|tiktokdownloader)$/i;

export default handler;


async function savetik(url) {
  try {
    const headers = {
      accept: '*/*',
      'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      priority: 'u=1, i',
      'sec-ch-ua':
        '"Not=A?Brand";v="99", "Google Chrome";v="151", "Chromium";v="151"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'x-requested-with': 'XMLHttpRequest',
      Referer: 'https://savetik.io/en'
    };

    const body = new URLSearchParams({
      q: url,
      cursor: '0',
      page: '0',
      lang: 'en'
    });

    const { data } = await axios.post(
      'https://savetik.io/api/ajaxSearch',
      body,
      { headers }
    );

    const $ = cheerio.load(data?.data);

    const title =
      $('.thumbnail .content h3').first().text().trim() || null;

    const video =
  $('.dl-action a')
    .filter((_, el) =>
      $(el).text().trim().includes('Download MP4')
    )
    .first()
    .attr('href') || null;

    const music =
      $('.dl-action a')
        .filter((_, el) =>
          $(el).text().trim().includes('Download MP3')
        )
        .first()
        .attr('href') || null;

    const image = $('.photo-list a[title="Download Photo"]')
      .map((_, el) => $(el).attr('href'))
      .get();

    const type = image.length ? 'slide' : 'video';

    return {
      type,
      title,
      video,
      music,
      image: image.length ? image : null
    };
  } catch (error) {
    throw error;
  }
}


function extractorTiktokUrl(text) {
  const match = String(text || '').match(
    /(https?:\/\/)?(?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+/i
  );

  if (!match) return null;

  const cleaned = match[0].replace(
    /[.,!?)}\]'"]+$/,
    ''
  );

  return cleaned.startsWith('http')
    ? cleaned
    : `https://${cleaned}`;
}