import axios from 'axios';
import * as cheerio from 'cheerio';

const HTTP_TIMEOUT = 10000;
const SESSION_TTL_MS = 3 * 60 * 1000;

// Menyimpan sesi pemilihan lagu per (chat + sender) dengan auto-expire agar hemat memori
const lirikSessions = new Map();

const setSession = (sessionKey, payload) => {
  const existing = lirikSessions.get(sessionKey);
  if (existing?.timer) clearTimeout(existing.timer);

  const timer = setTimeout(() => {
    lirikSessions.delete(sessionKey);
  }, SESSION_TTL_MS);

  if (typeof timer.unref === 'function') timer.unref();
  lirikSessions.set(sessionKey, { ...payload, timer });
};

class Genius {
  constructor() {
    this.baseUrl = 'https://genius.com';
    this.headers = {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'en-US,en;q=0.9,id-ID;q=0.8,id;q=0.7',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36',
    };
  }

  async search(q) {
    const { data } = await axios.get(
      `${this.baseUrl}/api/search/multi?q=${encodeURIComponent(q)}`,
      { headers: this.headers, timeout: HTTP_TIMEOUT },
    );

    const sections = data?.response?.sections || [];
    const mapHit = (v) => ({
      source: 'genius',
      title: v?.result?.title || v?.result?.full_title || '',
      artist: v?.result?.primary_artist_names || 'Unknown Artist',
      album: '',
      thumbnail:
        v?.result?.song_art_image_url ||
        v?.result?.header_image_url ||
        v?.result?.cover_art_url ||
        '',
      url: v?.result?.url || '',
    });

    const songHits = sections.find((a) => a.type === 'song')?.hits || [];
    const topHits = sections.find((a) => a.type === 'top_hit')?.hits || [];

    return [...songHits, ...topHits]
      .map(mapHit)
      .filter((item) => item.url)
      .slice(0, 10);
  }

  async lyrics(url) {
    const { data } = await axios.get(url, {
      headers: {
        ...this.headers,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      timeout: HTTP_TIMEOUT,
    });

    const $ = cheerio.load(data);
    const title = $('h1').first().text().trim() || $('h2').first().text().trim();
    const thumbnail = $('meta[property="og:image"]').attr('content') || '';

    let lyrics = '';
    $('[data-lyrics-container="true"]').each((_, el) => {
      const html = $(el).html();
      if (!html) return;
      const text = cheerio
        .load(html.replace(/<br\s*\/?>/gi, '\n'))
        .text()
        .trim();
      if (text) lyrics += text + '\n\n';
    });

    return {
      title,
      thumbnail,
      lyrics: lyrics.replace(/\n{3,}/g, '\n\n').trim(),
    };
  }
}

const genius = new Genius();

const stripSyncedTimestamps = (synced = '') =>
  synced
    .replace(/\[\d{2}:\d{2}(?:\.\d{2,3})?\]\s*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

async function fetchCoverFromItunes(query) {
  try {
    const { data } = await axios.get(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=3`,
      { timeout: HTTP_TIMEOUT },
    );
    const hit = data?.results?.[0];
    if (!hit?.artworkUrl100) return '';
    return hit.artworkUrl100.replace('100x100bb', '600x600bb');
  } catch {
    return '';
  }
}

async function searchLrclib(query) {
  const { data } = await axios.get(
    `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
    { timeout: HTTP_TIMEOUT },
  );

  if (!Array.isArray(data) || data.length === 0) return [];

  return data
    .map((track) => {
      const lyrics =
        track.plainLyrics?.trim() || stripSyncedTimestamps(track.syncedLyrics);
      if (!lyrics) return null;

      return {
        source: 'lrclib',
        title: track.trackName || track.name || query,
        artist: track.artistName || 'Unknown Artist',
        album: track.albumName || '',
        lyrics,
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

async function resolveTrackDetails(track) {
  let lyrics = track.lyrics || '';
  let thumbnail = track.thumbnail || '';

  if (track.source === 'genius' && !lyrics) {
    const detail = await genius.lyrics(track.url);
    lyrics = detail?.lyrics || '';
    thumbnail = thumbnail || detail?.thumbnail || '';
  } else if (!thumbnail) {
    thumbnail = await fetchCoverFromItunes(`${track.title} ${track.artist}`);
  }

  return {
    ...track,
    lyrics,
    thumbnail,
  };
}

async function sendTrackResult(m, sock, track, otherResults = []) {
  const detail = await resolveTrackDetails(track);
  if (!detail.lyrics) return null;

  const sections = [
    `*${detail.title}*`,
    `👤 Artist: ${detail.artist}`,
    detail.album ? `💿 Album: ${detail.album}` : null,
    '',
    detail.lyrics,
  ].filter((v) => v !== null);

  if (otherResults.length > 0) {
    const listText = otherResults
      .map((item, idx) => `*${idx + 1}.* ${item.title} — _${item.artist}_`)
      .join('\n');
    sections.push('', '──────────────', '*Pencarian lain* _(balas pesan ini dengan nomor)_:', listText);
  }

  const caption = sections.join('\n');
  const payload = detail.thumbnail
    ? { image: { url: detail.thumbnail }, caption }
    : { text: caption };

  return await sock.sendMessage(m.chat, payload, { quoted: m });
}

const handler = async (m, { sock, text, command, usedPrefix }) => {
  try {
    if (!text) {
      return m.reply(
        `Ketikkan judul lagu yang ingin dicari.\nContoh: ${usedPrefix + command} lathi`,
      );
    }

    let results = [];
    try {
      results = await searchLrclib(text);
    } catch {}

    if (!results.length) {
      try {
        results = await genius.search(text);
      } catch {}
    }

    if (!results.length) {
      return m.reply(
        `Lirik tidak ditemukan untuk lagu "${text}".\nCoba periksa kembali judul lagu atau gunakan kata kunci lain.`,
      );
    }

    const [topResult, ...otherResults] = results;
    const sent = await sendTrackResult(m, sock, topResult, otherResults);

    if (!sent) {
      return m.reply(`Gagal mendapatkan lirik untuk lagu "${topResult.title}".`);
    }

    if (otherResults.length > 0 && sent?.key?.id) {
      setSession(`${m.chat}:${m.sender}`, {
        results: otherResults,
        messageId: sent.key.id,
      });
    }
  } catch (e) {
    return (
      m.error?.(e, 'Terjadi kesalahan saat mencoba mendapatkan lirik.') ||
      m.reply('Terjadi kesalahan saat mencoba mendapatkan lirik.')
    );
  }
};

handler.before = async (m, { sock }) => {
  const sessionKey = `${m.chat}:${m.sender}`;
  const session = lirikSessions.get(sessionKey);
  if (!session) return;
  if (!m.quoted || m.quoted.id !== session.messageId || !m.text) return;

  const inputNumber = Number(m.text.trim());
  if (
    !Number.isInteger(inputNumber) ||
    inputNumber < 1 ||
    inputNumber > session.results.length
  ) {
    await m.reply(
      `Silakan pilih nomor antara 1 hingga ${session.results.length}.`,
    );
    return true;
  }

  const selected = session.results[inputNumber - 1];

  try {
    const sent = await sendTrackResult(m, sock, selected);
    if (!sent) {
      await m.reply(`Gagal mendapatkan lirik untuk lagu "${selected.title}".`);
    }
  } catch (error) {
    console.error(error);
    await m.reply('Terjadi kesalahan saat mengambil lirik.\nSilakan coba lagi nanti.');
  }

  return true;
};

handler.command = ['lyrics', 'lirik', 'lyric'];
handler.tags = ['tools'];
handler.help = ['lirik'];

export default handler;
