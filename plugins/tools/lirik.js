import axios from 'axios';
import * as cheerio from 'cheerio';
class Genius { 
  constructor() {
    this.url = {
      base: 'https://genius.com',
      api: {
        search: '/api/search/multi',
      },
    };
    this.headers = {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'en-US,en;q=0.9,id-ID;q=0.8,id;q=0.7',
      'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'x-requested-with': 'XMLHttpRequest',
    };
  }

  async search(q) {
    try {
      const { data } = await axios.get(
        `${this.url.base + this.url.api.search}?q=${q}`,
        {
          headers: this.headers,
        },
      );

      const hit = data?.response?.sections.find((a) => a.type === 'top_hit');
      const arrayHits = hit?.hits?.map((v, i) => ({
        title: v?.result?.full_title,
        thumbnail: v?.result?.cover_art_url,
        artist: v?.result?.primary_artist_names,
        release_date: v?.result?.release_date_for_display,
        url_lyrics: v?.result?.url,
      }));

      const songs = data?.response?.sections.find((a) => a.type === 'song');
      const songArray = songs?.hits?.map((v, i) => ({
        title: v?.result?.full_title,
        thumbnail: v?.result?.header_image_url,
        artist: v?.result?.primary_artist_names,
        release_date: v?.result?.release_date_for_display,
        url_lyrics: v?.result?.url,
      }));

      return {
        status: true,
        creator: 'Afrz',
        data: {
          hits: arrayHits,
          songs: songArray,
        },
      };
    } catch (_) {
      return {
        status: false,
        owner: 'Afrz',
        msg: _.message || _,
      };
    }
  }
  async lyrics(url) {
    try {
      const { data } = await axios.get(url, {
        headers: this.headers,
      });

      const $ = cheerio.load(data);

      const title =
        $('h1').first().text().trim() || $('h2').first().text().trim();

      const thumbnail =
        $('meta[property="og:image"]').attr('content') ||
        $('.SizedImage__Container-sc-d4d34081-0 img').attr('src');

      const contributor = $('[class*="ContributorsCreditSong"]')
        .first()
        .text()
        .trim();

      const views = $('[class*="LabelWithIcon__Label"]')
        .filter((i, el) => {
          return $(el).text().toLowerCase().includes('views');
        })
        .first()
        .text()
        .trim();

      let lyrics = '';

      $('[data-lyrics-container="true"]').each((i, el) => {
        const text = $(el)
          .html()
          ?.replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/?a[^>]*>/gi, '')
          .replace(/<[^>]+>/g, '')
          .trim();

        if (text) lyrics += text + '\n\n';
      });

      lyrics = lyrics
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      return {
        status: true,
        creator: 'Afrz',
        data: {
          title,
          thumbnail,
          views,
          contributor,
          lyrics,
        },
      };
    } catch (err) {
      return {
        status: false,
        creator: 'Afrz',
        msg: err.message || err,
      };
    }
  }
}
const G = new Genius();
let handler = async (m, { sock, text, command, usedPrefix }) => {
  try {
    if (!text) {
      return m.reply(
        `Masukkan judul lagu\n> Contoh: ${usedPrefix + command} pura pura lupa`,
      );
    }

    const result = await G.search(text);
    const songs = result?.data?.songs;

    if (!songs?.length) {
      return m.reply(`Lirik lagu ${text} tidak ditemukan`);
    }

    const song = songs[0];
    const lyric = await G.lyrics(song.url_lyrics);

    const lyrics = lyric?.data?.lyrics;

    await sock.sendMessage(m.chat, {
      image: { url: song.thumbnail },
      caption: `*${song.title}*\n\n${lyrics}`,
    });
  } catch (e) {
    console.error(e);
    m.reply('Error saat mencari lirik');
  }
};
handler.command = ["lirik"];
export default handler;
