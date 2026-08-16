import axios from 'axios';
function extractInput(input) {
  const text = String(input || "").trim();

  const urlMatch = text.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i
  );

  const url = urlMatch?.[0]
    .replace(/[),.;]+$/, "");

  const rest = urlMatch
    ? text.replace(urlMatch[0], "")
    : text;

  const qualityMatch = rest.match(
    /\b(144|360|480|720|1080)\s*p?\b/i
  );

  return {
    url: url || null,
    quality: qualityMatch
      ? `${qualityMatch[1]}p`
      : "360p"
  };
}
const handler = async (m, { sock, command, usedPrefix, text }) => {
  try {
    if (!text) {
      return m.reply(
        [
          'Download video dari YouTube.',
          '',
          'Contoh:',
          `${usedPrefix + command} https://youtu.be/kX1O93X77d4 720p`,
          '',
          'Kualitas:',
          '144p, 240p, 360p, 720p, 1080p',
          '',
          'kalau gada kualitasnya otomatis ke 720p',
        ].join('\n'),
      );
    }

    const { url, quality } = extractInput(text)

    if (!url) {
      return m.reply('Masukkan URL YouTube yang valid.');
    }
    await m.react('⏳');
    const result = await ytmp3gg(url, quality);

    console.log(result);
    const caption = `*${result?.embed?.title}* (${result?.conversion?.requestedQuality})\n@${result?.embed?.author_name}`;
    const buffer = result?.file?.buffer;

    if (buffer.length > 50 * 1024 * 1024) {
      await sock.sendMessage(
        m.chat,
        {
          document: buffer,
          fileName: result?.file?.filename,
          mimetype: result?.file?.mimetype,
          caption:
            `${caption}\n` + '> File di atas 50 MB dikirim sebagai dokumen.',
        },
        { quoted: m },
      );
    } else {
      await sock.sendMessage(
        m.chat,
        {
          video: buffer,
          mimetype: result?.file?.mimetype,
          caption,
        },
        { quoted: m },
      );
    }

    await m.react('✅');
  } catch (error) {
    console.error('[YTMP4]', error);

    await m.react('❌');
    return m.reply('Gagal mengunduh video YouTube.');
  }
};

handler.command = ['ytv', 'ytmp4'];

export default handler;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const safeFileName = (value) =>
  String(value || 'youtube-video')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);

async function waitForDownload(
  statusUrl,
  headers,
  interval = 3000,
  maxAttempts = 120,
) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { data } = await axios.get(statusUrl, {
      headers,
      timeout: 30000,
    });

    if (data.status === 'completed') {
      return data;
    }

    if (['failed', 'error', 'cancelled'].includes(data.status)) {
      throw new Error(
        data.message || data.error || `Conversion ${data.status}`,
      );
    }

    await sleep(interval);
  }

  throw new Error('Conversion timed out');
}

async function ytmp3gg(url, quality = '720p', options = {}) {
  const { pollInterval = 1500, maxAttempts = 120 } = options;

  const h1 = {
    accept: 'application/json',
    'accept-language': 'en-GB,en;q=0.9,en-US;q=0.8,zh-CN;q=0.7,zh;q=0.6',
    'cache-control': 'no-cache',
    'content-type': 'application/json',
    pragma: 'no-cache',
    priority: 'u=1, i',
    'sec-ch-ua':
      '"Not=A?Brand";v="99", "Microsoft Edge";v="151", "Chromium";v="151"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'cross-site',
    referer: 'https://media.ytmp3.gg/',
  };

  const h2 = {
    accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,' +
      'image/avif,image/webp,image/apng,*/*;q=0.8,' +
      'application/signed-exchange;v=b3;q=0.7',
    'accept-language': 'en-GB,en;q=0.9,en-US;q=0.8,zh-CN;q=0.7,zh;q=0.6',
    'cache-control': 'no-cache',
    pragma: 'no-cache',
    priority: 'u=0, i',
    'sec-ch-ua':
      '"Not=A?Brand";v="99", "Microsoft Edge";v="151", "Chromium";v="151"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'cross-site',
    'sec-fetch-user': '?1',
    'upgrade-insecure-requests': '1',
    referer: 'https://media.ytmp3.gg/',
  };

  const { data: check } = await axios.get('https://dmca.ytmp3.gg/api/check', {
    params: {
      url,
    },
    headers: h1,
    timeout: 30000,
  });

  if (check.blocked) {
    throw new Error(check.message || 'This video is blocked by a DMCA request');
  }

  const videoId = check.video_id;
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const body = {
    url: videoUrl,
    os: 'windows',
    output: {
      type: 'video',
      format: 'mp4',
      quality,
    },
    audio: {
      bitrate: '128k',
    },
  };

  const [embedResponse, conversionResponse] = await Promise.all([
    axios.get('https://www.youtube.com/oembed', {
      params: {
        url: videoUrl,
        format: 'json',
      },
      headers: h1,
      timeout: 30000,
    }),

    axios.post('https://hub.convert1s.com/api/download', body, {
      headers: h1,
      timeout: 30000,
    }),
  ]);

  const embed = embedResponse.data;
  const conversion = conversionResponse.data;

  const status = await waitForDownload(
    conversion.statusUrl,
    h1,
    pollInterval,
    maxAttempts,
  );

  const buper = await axios.get(status.downloadUrl, {
    headers: h2,
    responseType: 'arraybuffer',
    timeout: 0,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });

  const buffer = Buffer.from(buper.data);

  const mimetype = buper.headers['content-type'] || 'video/mp4';

  const filename = `${safeFileName(
    status.title || conversion.title || embed.title,
  )}.mp4`;

  return {
    embed: {
      ...embed,
      video_id: videoId,
      video_url: videoUrl,
    },

    conversion: {
      ...conversion,
      ...status,
      statusUrl: conversion.statusUrl,
      downloadUrl: status.downloadUrl,
    },

    file: {
      buffer,
      filename,
      mimetype,
      size: buffer.length,
      downloadUrl: status.downloadUrl,
    },
  };
}

