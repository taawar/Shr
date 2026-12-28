import axios from 'axios';

const BASE_URL = 'https://www.threads.com';
const UA = 'Googlebot/2.1 (+http://www.google.com/bot.html)';

function threadsUrl(txt) {
  const match = String(txt || '').match(/https?:\/\/(?:www\.)?threads\.(?:com|net)\/[^\s]+/i);
  return match?.[0] || null;
}

function threadsUser(txt) {
  const match = String(txt || '').trim().match(/^@?([a-zA-Z0-9._]{1,30})$/);
  return match?.[1] || null;
}

let handler = async (m, { sock, command, usedPrefix, text }) => {
  try {
    const raw = (text || m.quoted?.text || '').trim();
    if (!raw) {
      return m.reply(
        `Stalk / download Threads\n*Contoh Username:* ${usedPrefix + command} @username\n*Contoh URL:* ${usedPrefix + command} https://www.threads.com/@user/post/CODE`,
      );
    }

    const url = threadsUrl(raw);
    const username = url ? null : threadsUser(raw);
    if (!url && !username) {
      return m.reply(
        `Itu bukan username / url threads yang valid\n> ex: ${usedPrefix + command} @username`,
      );
    }

    await m.react('⏳');

    const threads = new Threads();

    if (url) {
      const post = await threads.post(url);
      if (post) {
        await sendPost(m, sock, post);
        return await m.react('✅');
      }
    }

    const profile = await threads.stalk(username || threads.handle(url));
    await sendProfile(m, sock, profile);
    await m.react('✅');
  } catch (err) {
    await m.react('❌');
    await m.error(err, 'gagal mengambil data threads, silahkan coba lagi nanti');
  }
};

handler.command = ["threads", "thread", "thdl", "thstalk"];
export default handler;

class Threads {
  constructor({ userAgent = UA, timeout = 20000 } = {}) {
    this.userAgent = userAgent;
    this.timeout = timeout;
  }

  page = async (path) => {
    const { data } = await axios.get(`${BASE_URL}${path}`, {
      timeout: this.timeout,
      headers: {
        'user-agent': this.userAgent,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    return data;
  };

  scripts = (html) =>
    [...html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
      ([, body]) => {
        try {
          return [JSON.parse(body)];
        } catch {
          return [];
        }
      },
    );

  walk = (value, visit) => {
    if (Array.isArray(value)) return value.forEach((item) => this.walk(item, visit));
    if (!value || typeof value !== 'object') return;
    visit(value);
    Object.values(value).forEach((child) => this.walk(child, visit));
  };

  largest = (candidates = []) =>
    [...candidates].sort(
      (a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0),
    )[0]?.url ?? null;

  image = (media) => this.largest(media?.image_versions2?.candidates);

  videos = (media) => [...new Set((media?.video_versions ?? []).map((v) => v.url).filter(Boolean))];

  normalize = (post) => ({
    id: post.pk ?? null,
    code: post.code ?? null,
    url: post.permalink
      ? post.permalink.startsWith('http')
        ? post.permalink
        : `${BASE_URL}${post.permalink}`
      : null,
    type: post.media_type === 2 ? 'video' : post.media_type === 8 ? 'carousel' : 'image',
    likeCount: post.like_count ?? null,
    caption: post.caption?.text ?? null,
    user: {
      username: post.user?.username ?? null,
      fullName: post.user?.full_name ?? null,
      avatar: post.user?.profile_pic_url ?? null,
      verified: post.user?.is_verified ?? false,
      private: post.user?.text_post_app_is_private ?? false,
    },
    image: this.image(post),
    videos: this.videos(post),
    carousel: (post.carousel_media ?? []).map((media, index) => ({
      index,
      image: this.image(media),
      videos: this.videos(media),
    })),
  });

  posts = (documents) => {
    const posts = new Map();
    documents.forEach((document) =>
      this.walk(document, (node) => {
        if (!Array.isArray(node.thread_items)) return;
        node.thread_items.forEach((item) => {
          if (item?.post?.pk) posts.set(item.post.pk, item.post);
        });
      }),
    );
    return [...posts.values()];
  };

  users = (documents) => {
    const users = new Map();
    documents.forEach((document) =>
      this.walk(document, (node) => {
        if (typeof node.username === 'string' && typeof node.follower_count === 'number') {
          users.set(node.username.toLowerCase(), node);
        }
      }),
    );
    return users;
  };

  handle = (url) => {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts[0]?.startsWith('@') ? parts[0].slice(1) : null;
  };

  code = (url) => {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts[0] === 't' ? parts[1] : parts[2];
  };

  stalk = async (username) => {
    const handle = String(username).replace(/^@/, '').toLowerCase();
    const documents = this.scripts(await this.page(`/@${encodeURIComponent(handle)}/`));
    const user = this.users(documents).get(handle);
    if (!user) throw new Error(`Threads profile not found: @${handle}`);

    return {
      user: {
        username: user.username,
        fullName: user.full_name ?? null,
        bio: user.biography ?? null,
        followers: user.follower_count ?? null,
        avatar: this.largest(user.hd_profile_pic_versions) ?? user.profile_pic_url ?? null,
        verified: user.is_verified ?? false,
        private: user.text_post_app_is_private ?? false,
      },
      count: this.posts(documents).length,
    };
  };

  post = async (url) => {
    const code = this.code(url);
    const documents = this.scripts(await this.page(`/t/${encodeURIComponent(code)}/`));
    return this.posts(documents).map(this.normalize).find((post) => post.code === code) ?? null;
  };
}

const fmt = (value) =>
  value == null
    ? '-'
    : new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

const sendProfile = async (m, sock, { user, count }) => {
  const caption = `Ｔｈｒｅａｄｓ ｐｒｏｆｉｌｅ\n* Nama: ${user.fullName || '-'}\n* Username: @${user.username}\n* Followers: ${fmt(user.followers)}\n* Verified: ${user.verified ? 'Ya' : 'Tidak'}\n* Private: ${user.private ? 'Ya' : 'Tidak'}\n* Threads: ${fmt(count)}${user.bio ? `\n\n${user.bio}` : ''}`;

  if (!user.avatar) return m.reply(caption);

  await sock.sendMessage(m.chat, { image: { url: user.avatar }, caption }, { quoted: m });
};

const sendPost = async (m, sock, post) => {
  const items = post.carousel.length
    ? post.carousel
    : [{ index: 0, image: post.image, videos: post.videos }];

  const caption = `Ｔｈｒｅａｄｓ ｄｏｗｎｌｏａｄｅｒ\n* Author: @${post.user.username}\n* Likes: ${fmt(post.likeCount)}\n* Type: ${post.type}${post.caption ? `\n\n${post.caption}` : ''}`;

  for (let i = 0; i < items.length; i++) {
    const video = items[i].videos?.[0];
    const url = video || items[i].image;
    if (!url) continue;

    await sock.sendMessage(
      m.chat,
      {
        [video ? 'video' : 'image']: { url },
        caption: i === 0 ? caption : '',
      },
      { quoted: m },
    );
  }
};
