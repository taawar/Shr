import axios from 'axios';
import { createSticker } from '../tools/sticker.js';

const TIKWM_BASE = 'https://www.tikwm.com';
const HTTP_TIMEOUT = 20000;
const TIKWM_MIN_INTERVAL_MS = 1150;
const STICKER_BATCH_SIZE = 10;
const SESSION_TTL_MS = 3 * 60 * 1000;
const CACHE_TTL_MS = 2 * 60 * 1000;
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 15; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

const ttStickerSessions = new Map();
const mediaCache = new Map();

let lastTikwmRequestAt = 0;
let tikwmQueue = Promise.resolve();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const scheduleTikwm = (fn) => {
  const run = async () => {
    const waitMs = Math.max(0, lastTikwmRequestAt + TIKWM_MIN_INTERVAL_MS - Date.now());
    if (waitMs > 0) await sleep(waitMs);
    lastTikwmRequestAt = Date.now();
    return fn();
  };
  const next = tikwmQueue.then(run, run);
  tikwmQueue = next.catch(() => {});
  return next;
};

async function requestWithRetry(fn, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = err?.response?.status;
      const isRetryable =
        status === 429 ||
        (status >= 500 && status < 600) ||
        ['ECONNRESET', 'ETIMEDOUT', 'ECONNABORTED'].includes(err?.code) ||
        err?.retryable === true;

      if (!isRetryable || attempt === retries) break;

      const retryAfterSec = Number(err?.response?.headers?.['retry-after']);
      const backoffMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : 1200 * 2 ** attempt + Math.floor(Math.random() * 250);
      await sleep(backoffMs);
    }
  }
  throw lastError;
}

const getCached = (key) => {
  const entry = mediaCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    mediaCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCached = (key, value) => {
  mediaCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  if (mediaCache.size > 100) {
    const oldestKey = mediaCache.keys().next().value;
    mediaCache.delete(oldestKey);
  }
};

const setStickerSession = (sessionKey, payload) => {
  const existing = ttStickerSessions.get(sessionKey);
  if (existing?.timer) clearTimeout(existing.timer);

  const timer = setTimeout(() => {
    ttStickerSessions.delete(sessionKey);
  }, SESSION_TTL_MS);

  if (typeof timer.unref === 'function') timer.unref();
  ttStickerSessions.set(sessionKey, { ...payload, timer });
};

const clearStickerSession = (sessionKey) => {
  const existing = ttStickerSessions.get(sessionKey);
  if (existing?.timer) clearTimeout(existing.timer);
  ttStickerSessions.delete(sessionKey);
};

const createBotError = (technicalMessage, userMessage, meta = null, extra = {}) => {
  const detail =
    meta && typeof meta === 'object'
      ? ` | ${Object.entries(meta)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')}`
      : '';
  const err = new Error(`${technicalMessage}${detail}`);
  err.userMessage = userMessage;
  if (extra.retryable) err.retryable = true;
  return err;
};

const fixUrl = (u) => {
  if (!u || typeof u !== 'string') return null;
  const trimmed = u.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `${TIKWM_BASE}${trimmed}`;
};

const isVideoUrl = (u) =>
  Boolean(u) &&
  !/mime_type=audio/i.test(u) &&
  (/mime_type=video/i.test(u) || /\.mp4(\?|$)/i.test(u) || u.includes('/video/media/'));

const mapTikwmUserMessage = (msg = '') => {
  const lower = String(msg || '').toLowerCase();
  if (/free api limit|rate limit|too many/i.test(lower)) {
    return 'Server sedang sibuk, silakan coba lagi beberapa detik lagi.';
  }
  if (/private|deleted|not found|not exist|parsing failed|expired|status/i.test(lower)) {
    return 'Video/story TikTok ini tidak ditemukan, sudah dihapus, atau bersifat privat.';
  }
  return 'Gagal memproses link TikTok. Pastikan link valid, publik, dan coba lagi nanti.';
};

export class TikTok {
  static extractUrl(text) {
    const match = String(text || '').match(
      /(https?:\/\/)?(?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+/i,
    );

    if (!match) return null;

    const cleaned = match[0].replace(/[.,!?)}\]'"]+$/, '');
    return cleaned.startsWith('http') ? cleaned : `https://${cleaned}`;
  }

  static extractUsername(text) {
    const clean = String(text || '').trim();
    if (!clean || /tiktok\.com/i.test(clean) || /\s/.test(clean)) return null;
    const match = clean.match(/^@?([A-Za-z0-9._]{2,32})$/);
    return match ? match[1] : null;
  }

  async tikwmGet(endpoint, params = {}) {
    return requestWithRetry(async () => {
      const res = await scheduleTikwm(() =>
        axios.get(`${TIKWM_BASE}${endpoint}`, {
          params,
          headers: {
            'user-agent': USER_AGENT,
            accept: 'application/json',
          },
          timeout: HTTP_TIMEOUT,
        }),
      );

      const payload = res.data;
      if (!payload || payload.code !== 0) {
        const msg = String(payload?.msg || 'Unknown tikwm error');
        const isLimit = /free api limit|rate limit|too many/i.test(msg);
        throw createBotError(
          `tikwm ${endpoint} failed: ${msg}`,
          mapTikwmUserMessage(msg),
          { code: payload?.code, msg, target: params.url || params.unique_id },
          { retryable: isLimit },
        );
      }

      return payload.data;
    });
  }

  async fetchBinary(url, timeout = 25000) {
    const res = await requestWithRetry(() =>
      axios.get(url, {
        headers: { 'user-agent': USER_AGENT },
        responseType: 'arraybuffer',
        timeout,
      }),
    );
    const buffer = Buffer.from(res.data);
    if (!buffer.length) {
      throw createBotError('Empty media buffer from tikwm CDN', 'Gagal mengunduh media TikTok.', {
        url,
      });
    }
    return buffer;
  }

  normalizeItem(data, fallbackAuthor = '') {
    const images = Array.isArray(data?.images) ? data.images.map(fixUrl).filter(Boolean) : [];
    const hdPlay = fixUrl(data?.hdplay);
    const sdPlay = fixUrl(data?.play);
    const candidates = [hdPlay, sdPlay].filter((u) => isVideoUrl(u));
    const videoUrl = candidates[0] || hdPlay || sdPlay || null;

    return {
      id: String(data?.id || ''),
      type: images.length ? 'slide' : 'video',
      title: data?.title || null,
      author: data?.author?.unique_id || fallbackAuthor,
      nickname: data?.author?.nickname || '',
      duration: Number(data?.duration || 0),
      stats: {
        plays: Number(data?.play_count || 0),
        likes: Number(data?.digg_count || 0),
        comments: Number(data?.comment_count || 0),
        shares: Number(data?.share_count || 0),
      },
      video: images.length ? null : videoUrl,
      videoFallback: !images.length && sdPlay && sdPlay !== videoUrl ? sdPlay : null,
      music: fixUrl(data?.music),
      audioTitle: data?.music_info?.title || null,
      image: images.length ? images : null,
      cover: fixUrl(data?.origin_cover || data?.cover),
    };
  }

  async download(url) {
    const cacheKey = `url:${url}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const data = await this.tikwmGet('/api/', { url, hd: 1 });
    if (!data || (!data.play && !data.hdplay && !(data.images || []).length)) {
      throw createBotError(
        'tikwm /api/ returned empty media payload',
        'Video/slide TikTok tidak ditemukan atau sudah tidak tersedia.',
        { url },
      );
    }

    const result = this.normalizeItem(data);
    setCached(cacheKey, result);
    return result;
  }

  async getStoriesByUsername(username) {
    const cleanUser = String(username || '').replace(/^@/, '').trim();
    if (!cleanUser) return [];

    const cacheKey = `story:${cleanUser.toLowerCase()}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const data = await this.tikwmGet('/api/user/story', {
      unique_id: cleanUser,
      count: 30,
      cursor: 0,
    });

    const list = Array.isArray(data?.videos) ? data.videos : [];
    const stories = list.map((item) => this.normalizeItem(item, cleanUser));
    setCached(cacheKey, stories);
    return stories;
  }

  normalizeComment(item) {
    const rawImages = Array.isArray(item?.images) ? item.images : [];
    return {
      cid: String(item?.id || item?.cid || ''),
      text: String(item?.text || '').trim(),
      likes: Number(item?.digg_count || 0),
      repliesCount: Number(item?.reply_total || item?.reply_comment_total || 0),
      createdAt: Number(item?.create_time || 0),
      images: rawImages.map((img) => (typeof img === 'string' ? fixUrl(img) : null)).filter(Boolean),
      user: {
        uid: String(item?.user?.id || item?.user?.uid || ''),
        username: item?.user?.unique_id || '',
        nickname: item?.user?.nickname || 'Unknown',
        avatar: fixUrl(item?.user?.avatar),
      },
    };
  }

  filterComments(comments = [], filter = {}) {
    const keyword = String(filter.keyword || filter.query || '').trim().toLowerCase();
    const username = String(filter.username || '').replace(/^@/, '').trim().toLowerCase();
    const minLikes = Number(filter.minLikes || 0);

    let list = comments.filter((c) => {
      if (keyword && !c.text.toLowerCase().includes(keyword)) return false;
      if (username && c.user.username.toLowerCase() !== username) return false;
      if (minLikes > 0 && c.likes < minLikes) return false;
      if (filter.hasReplies && c.repliesCount <= 0) return false;
      return true;
    });

    if (filter.sortBy === 'likes') {
      list = [...list].sort((a, b) => b.likes - a.likes);
    } else if (filter.sortBy === 'newest') {
      list = [...list].sort((a, b) => b.createdAt - a.createdAt);
    } else if (filter.sortBy === 'replies') {
      list = [...list].sort((a, b) => b.repliesCount - a.repliesCount);
    }

    return list;
  }

  async getComments(url, options = {}) {
    const count = Math.min(Math.max(Number(options.count || 20), 1), 50);
    const cursor = Number(options.cursor || 0);

    const data = await this.tikwmGet('/api/comment/list', {
      url,
      count,
      cursor,
    });

    const rawComments = Array.isArray(data?.comments) ? data.comments : [];
    const total = Number(data?.total || rawComments.length);
    const hasMore = Boolean(data?.hasMore ?? data?.has_more);
    const nextCursor = Number(data?.cursor ?? cursor + rawComments.length);

    const normalized = rawComments.map((item) => this.normalizeComment(item));
    const filtered = options.filter
      ? this.filterComments(normalized, options.filter)
      : normalized;

    return {
      total,
      hasMore,
      cursor: nextCursor,
      comments: filtered,
    };
  }

  async getCommentImages(url, options = {}) {
    const maxPages = Number(options.maxPages || 10);
    const perPage = Number(options.perPage || 50);
    const seen = new Set();
    const images = [];

    let cursor = 0;
    for (let page = 0; page < maxPages; page++) {
      const res = await this.getComments(url, { count: perPage, cursor });
      for (const comment of res.comments) {
        for (const imgUrl of comment.images) {
          if (!seen.has(imgUrl)) {
            seen.add(imgUrl);
            images.push(imgUrl);
          }
        }
      }

      if (!res.hasMore || res.comments.length === 0 || res.cursor === cursor) {
        break;
      }
      cursor = res.cursor;
    }

    return images;
  }
}

const tiktok = new TikTok();

async function sendMediaItem(m, sock, data, prefixHeader = '') {
  const caption = [prefixHeader, data.author ? `@${data.author}` : '', data.title || '']
    .filter(Boolean)
    .join('\n');

  if (data.type === 'slide' && data.image?.length) {
    for (let i = 0; i < data.image.length; i++) {
      let imagePayload = { url: data.image[i] };
      try {
        imagePayload = await tiktok.fetchBinary(data.image[i], 20000);
      } catch {}

      await sock.sendMessage(
        m.chat,
        {
          image: imagePayload,
          caption:
            i === 0
              ? `${caption}${caption ? '\n\n' : ''}> Total Slide: ${data.image.length}`
              : '',
        },
        { quoted: m },
      );
    }
  } else if (data.video) {
    let videoPayload;
    try {
      videoPayload = await tiktok.fetchBinary(data.video, 30000);
    } catch (err) {
      if (data.videoFallback) {
        videoPayload = await tiktok.fetchBinary(data.videoFallback, 30000);
      } else {
        throw err;
      }
    }

    await sock.sendMessage(
      m.chat,
      {
        video: videoPayload,
        caption,
      },
      { quoted: m },
    );
  }

  if (data.music) {
    let audioPayload = { url: data.music };
    try {
      audioPayload = await tiktok.fetchBinary(data.music, 20000);
    } catch {}

    await sock.sendMessage(
      m.chat,
      {
        audio: audioPayload,
        mimetype: 'audio/mpeg',
        ptt: false,
      },
      { quoted: m },
    );
  }
}

async function sendStickerBatch(m, sock, images, offset = 0) {
  const sessionKey = `${m.chat}:${m.sender}`;
  const batch = images.slice(offset, offset + STICKER_BATCH_SIZE);

  for (const imgUrl of batch) {
    try {
      const buffer = await tiktok.fetchBinary(imgUrl, 15000);
      if (buffer.length === 0) continue;

      const stk = await createSticker(buffer, global.namaBot, global.namaOwner);
      await sock.sendMessage(m.chat, { sticker: stk }, { quoted: m });
    } catch {}
  }

  const sentTotal = Math.min(offset + batch.length, images.length);
  const remaining = images.length - sentTotal;

  if (remaining > 0) {
    setStickerSession(sessionKey, {
      images,
      offset: sentTotal,
    });
    await m.reply(
      `✅ Terkirim *${sentTotal}/${images.length}* sticker komentar.\n` +
        `Masih ada *${remaining}* sticker lagi.\n\n` +
        `Apakah ingin lanjut? Ketik *next* untuk mengirim ${Math.min(STICKER_BATCH_SIZE, remaining)} sticker berikutnya.`,
    );
  } else {
    clearStickerSession(sessionKey);
    await m.reply(
      `✅ Selesai! Semua *${images.length}/${images.length}* sticker komentar sudah terkirim.`,
    );
  }
}

let handler = async (m, { sock, text, usedPrefix, command, isPremium, isOwner }) => {
  try {
    const isStickerMode = /ttsticker/i.test(command);

    if (isStickerMode && !isPremium && !isOwner) {
      return m.reply(global.mess.vip);
    }

    if (!text) {
      return m.reply(
        isStickerMode
          ? `Ambil semua sticker/gambar dari komentar TikTok\n*Contoh:* ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`
          : `Download Video / Slide / Story TikTok\n*Contoh URL:* ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/\n*Contoh Story Username:* ${usedPrefix + command} @username`,
      );
    }

    const tturl = TikTok.extractUrl(text);
    const username = !tturl ? TikTok.extractUsername(text) : null;

    if (!tturl && (!username || isStickerMode)) {
      return m.reply(
        `Itu bukan url${isStickerMode ? '' : ' / username'} tiktok yang valid\n> ex: ${usedPrefix + command} https://vt.tiktok.com/ZSQKJUYcy/`,
      );
    }

    await m.react('⏳');

    if (isStickerMode) {
      const images = await tiktok.getCommentImages(tturl);

      if (!images.length) {
        await m.react('✅');
        return m.reply('Tidak ada sticker/gambar ditemukan di komentar video ini.');
      }

      await sendStickerBatch(m, sock, images, 0);
      await m.react('✅');
      return;
    }

    if (username) {
      const stories = await tiktok.getStoriesByUsername(username);
      if (!stories.length) {
        await m.react('✅');
        return m.reply(`Story TikTok *@${username}* tidak ditemukan atau sudah kedaluwarsa.`);
      }

      for (let i = 0; i < stories.length; i++) {
        const header = stories.length > 1 ? `📌 *Story ${i + 1}/${stories.length}*` : '';
        await sendMediaItem(m, sock, stories[i], header);
      }

      await m.react('✅');
      return;
    }

    const data = await tiktok.download(tturl);
    await sendMediaItem(m, sock, data);

    await m.react('✅');
  } catch (error) {
    await m.react('❌');
    const userMsg =
      error?.userMessage ||
      '❌ Gagal memproses link TikTok. Silakan coba lagi nanti.';
    return m.error(error, userMsg);
  }
};

handler.before = async (m, { sock, isPremium, isOwner }) => {
  const sessionKey = `${m.chat}:${m.sender}`;
  const session = ttStickerSessions.get(sessionKey);
  if (!session) return;
  if (m.text?.trim().toLowerCase() !== 'next') return;

  if (!isPremium && !isOwner) return;

  await m.react('⏳');
  try {
    await sendStickerBatch(m, sock, session.images, session.offset);
    await m.react('✅');
  } catch (error) {
    await m.react('❌');
    await m.error(
      error,
      error?.userMessage || '❌ Gagal melanjutkan pengiriman sticker komentar.',
    );
  }

  return true;
};

handler.command = ['tt', 'ttdl', 'tiktok', 'tiktokdownloader', 'ttsticker'];

export default handler;
