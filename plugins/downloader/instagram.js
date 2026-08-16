import axios from 'axios';

function igurl(txt) {
  return (txt.match(
    /https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\/[^\s]+/i,
  ) || [null])[0];
}

let handler = async (m, { sock, usedPrefix, command, text }) => {
  try {
    if (!text)
      return m.reply(
        `Masukkan url Instagram yang mau di download\n> Ex: ${usedPrefix + command} https://www.instagram.com/reel/Daxb1T5vRA4/?utm_source=ig_web_copy_link&igsh=NTc4MTIwNjQ2YQ==`,
      );
    const url = igurl(text);
    if (!url) return m.reply('itu bukan url ig yang bener, coba pke url laen');

    const ig = new Instagram();
    const res = await ig.download(url);
    //for debug only// console.log(JSON.stringify(res, null, 2));
    const caption = `@${res?.username ? '@' + res?.username : ''}\n${res?.caption ? res?.caption : ''}`;
    const type = res?.type;
    const mediaUrl = res?.media;

    await m.react('⏳');
    for (let i = 0; i < mediaUrl?.length; i++) {
      const mime = mediaUrl[i].type.split(`/`)[0];

      await sock.sendMessage(m.chat, {
        [mime]: { url: mediaUrl[i]?.url },
        caption: i === 0 ? caption : '',
      });
    }

    m.react('✅');
  } catch (error) {
    await m.error(error, 'Gagal mendownload media ig');
  }
};
handler.command = ['instagram', 'ig'];

export default handler;

class Instagram {
  constructor({
    cookie = process.env.IG_COOKIE || '',
    userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
      'AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0',
    timeout = 15000,
  } = {}) {
    this.cookie = cookie;
    this.userAgent = userAgent;
    this.timeout = timeout;
  }

  readJson(raw, start) {
    const first = raw[start];

    if (first !== '{' && first !== '[') {
      return null;
    }

    const stack = [first === '{' ? '}' : ']'];
    let quoted = false;
    let escaped = false;

    for (let i = start + 1; i < raw.length; i++) {
      const char = raw[i];

      if (quoted) {
        if (escaped) {
          escaped = false;
        } else if (char === '\\') {
          escaped = true;
        } else if (char === '"') {
          quoted = false;
        }

        continue;
      }

      if (char === '"') {
        quoted = true;
      } else if (char === '{') {
        stack.push('}');
      } else if (char === '[') {
        stack.push(']');
      } else if (char === stack.at(-1)) {
        stack.pop();

        if (!stack.length) {
          return raw.slice(start, i + 1);
        }
      }
    }

    return null;
  }

  findJson(raw, key, select) {
    let position = 0;

    while ((position = raw.indexOf(key, position)) !== -1) {
      let start = position + key.length;

      while (/\s/.test(raw[start] || '')) {
        start++;
      }

      if (raw[start] !== '{' && raw[start] !== '[') {
        position += key.length;
        continue;
      }

      const json = this.readJson(raw, start);

      if (!json) {
        position = start + 1;
        continue;
      }

      try {
        const result = select(JSON.parse(json));
        if (result) {
          return result;
        }
      } catch {}

      position = start + 1;
    }

    return null;
  }

  scripts(raw) {
    const pattern =
      /<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;

    const result = [];
    let match;

    while ((match = pattern.exec(raw))) {
      try {
        result.push(JSON.parse(match[1]));
      } catch {}
    }

    return result;
  }

  walk(value, visit) {
    const stack = [value];

    while (stack.length) {
      const current = stack.pop();

      if (!current || typeof current !== 'object') {
        continue;
      }

      visit(current);

      if (Array.isArray(current)) {
        for (let i = current.length - 1; i >= 0; i--) {
          stack.push(current[i]);
        }
      } else {
        for (const item of Object.values(current)) {
          stack.push(item);
        }
      }
    }
  }

  isMedia(data) {
    return Boolean(
      data &&
      !Array.isArray(data) &&
      (data.media_type ||
        data.__isXIGPolarisMedia ||
        data.image_versions2 ||
        data.video_versions ||
        data.carousel_media ||
        data.display_uri),
    );
  }

  mediaScore(data) {
    const carousel = Array.isArray(data.carousel_media)
      ? data.carousel_media
      : [];

    return (
      (data.taken_at ? 100 : 0) +
      (data.caption?.text ? 40 : 0) +
      (data.user?.username || data.owner?.username ? 30 : 0) +
      (data.media_type ? 20 : 0) +
      (data.image_versions2?.candidates?.length ? 20 : 0) +
      (data.video_versions?.length ? 50 : 0) +
      (carousel.length ? 60 + carousel.length : 0) +
      (carousel.some((item) => item.video_versions?.length) ? 50 : 0) +
      (data.like_count != null ? 10 : 0) +
      (data.comment_count != null ? 10 : 0)
    );
  }

  findLegacyPost(raw, shortcode) {
    return this.findJson(raw, '"xig_polaris_media":', (root) => {
      const data = [
        root?.if_not_gated_logged_out,
        root?.if_is_crawler,
        root?.data?.if_not_gated_logged_out,
        root?.data?.if_is_crawler,
        root?.data?.xig_polaris_media,
        root?.data,
        root,
      ]
        .filter(Boolean)
        .find((item) => (item.code || item.shortcode) === shortcode);

      return data
        ? {
            root,
            data,
          }
        : null;
    });
  }

  findPost(raw, shortcode) {
    const legacy = this.findLegacyPost(raw, shortcode);

    if (legacy) {
      return legacy;
    }

    let data = null;
    let score = -1;

    for (const script of this.scripts(raw)) {
      this.walk(script, (item) => {
        if (
          !this.isMedia(item) ||
          (item.code || item.shortcode) !== shortcode
        ) {
          return;
        }

        const current = this.mediaScore(item);

        if (current > score) {
          data = item;
          score = current;
        }
      });
    }

    return data
      ? {
          root: data,
          data,
        }
      : null;
  }

  getReels(data) {
    return (
      [
        data?.reels_media,
        data?.data?.reels_media,
        data?.xdt_api__v1__feed__reels_media?.reels_media,
        data?.data?.xdt_api__v1__feed__reels_media?.reels_media,
        Array.isArray(data) ? data : null,
      ].find(Array.isArray) || []
    );
  }

  findStory(raw, username) {
    const name = String(username).toLowerCase();

    return this.findJson(raw, '"xdt_api__v1__feed__reels_media":', (data) => {
      const reels = this.getReels(data);

      return (
        reels.find((reel) => reel.user?.username?.toLowerCase() === name) ||
        reels[0] ||
        null
      );
    });
  }

  findHighlight(raw, id) {
    const target = String(id);

    const matches = (reel) =>
      String(reel?.id || '').replace(/^highlight:/, '') === target;

    return (
      this.findJson(
        raw,
        '"xdt_api__v1__feed__reels_media__connection":',
        (data) => {
          const reels = (data?.edges || [])
            .map((item) => item?.node)
            .filter(Boolean);

          return reels.find(matches) || reels[0] || null;
        },
      ) ||
      this.findJson(raw, '"xdt_api__v1__feed__reels_media":', (data) => {
        const reels = this.getReels(data);

        return (
          reels.find(matches) ||
          reels.find((reel) => reel.reel_type === 'highlight_reel') ||
          null
        );
      })
    );
  }

  findProfile(raw, username) {
    const name = String(username).toLowerCase();

    return this.findJson(raw, '"xig_user_by_username":', (data) => {
      const image = data?.profile_pic_url_hd || data?.profile_pic_url;

      return image && (!data.username || data.username.toLowerCase() === name)
        ? data
        : null;
    });
  }

  decodeHtml(value = '') {
    return value
      .replace(/&amp;/g, '&')
      .replace(/&#x2F;/gi, '/')
      .replace(/&#x3A;/gi, ':')
      .replace(/&#x3D;/gi, '=')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/gi, "'");
  }

  attribute(raw, tag, name, value, target) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const patterns = [
      new RegExp(
        `<${tag}[^>]+${name}=["']${escaped}["'][^>]+${target}=["']([^"']+)["']`,
        'i',
      ),
      new RegExp(
        `<${tag}[^>]+${target}=["']([^"']+)["'][^>]+${name}=["']${escaped}["']`,
        'i',
      ),
    ];

    for (const pattern of patterns) {
      const match = raw.match(pattern);

      if (match) {
        return this.decodeHtml(match[1]);
      }
    }

    return null;
  }

  meta(raw, property) {
    return this.attribute(raw, 'meta', 'property', property, 'content');
  }

  canonical(raw) {
    return this.attribute(raw, 'link', 'rel', 'canonical', 'href');
  }

  mime(url) {
    try {
      const path = new URL(url).pathname.toLowerCase();

      if (path.endsWith('.webp')) {
        return 'image/webp';
      }
      if (path.endsWith('.png')) {
        return 'image/png';
      }
      if (path.endsWith('.gif')) {
        return 'image/gif';
      }
    } catch {}

    return 'image/jpeg';
  }

  itemMedia(item) {
    if (!item) {
      return null;
    }

    const video = item.video_versions?.[0]?.url || item.video_url;

    if (video) {
      return {
        url: video,
        type: 'video/mp4',
      };
    }

    const image =
      item.display_uri ||
      item.display_url ||
      item.image_versions2?.candidates?.[0]?.url ||
      item.thumbnail_url;

    return image
      ? {
          url: image,
          type: this.mime(image),
        }
      : null;
  }

  mediaList(items) {
    const seen = new Set();
    return (items || [])
      .map((item) => this.itemMedia(item))
      .filter((item) => item && !seen.has(item.url) && seen.add(item.url));
  }

  postMedia(data) {
    const children =
      data?.carousel_media ||
      data?.edge_sidecar_to_children?.edges?.map((item) => item?.node) ||
      [];

    const carousel =
      data?.__typename === 'XIGPolarisCarouselMedia' ||
      data?.media_type === 8 ||
      children.length > 0;

    if (carousel) {
      return {
        type: 'carousel',
        media: this.mediaList(children),
      };
    }

    const media = this.itemMedia(data);

    return {
      type: media?.type.startsWith('video/')
        ? 'video'
        : media
          ? 'image'
          : 'unknown',
      media: media ? [media] : [],
    };
  }

  formatDate(time) {
    const value = Number(time);

    if (!Number.isFinite(value) || !value) {
      return null;
    }

    const date = new Date(value > 1e12 ? value : value * 1000);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(date);
    } catch {
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      return `${day}/${month}/${date.getFullYear()}`;
    }
  }

  comments(root, data) {
    const list =
      data?.preview_comments ||
      root?.preview_comments ||
      root?.comments_connection?.edges ||
      data?.comments_connection?.edges ||
      data?.edge_media_to_parent_comment?.edges ||
      [];

    return list
      .map((item) => item?.node || item)
      .filter(Boolean)
      .map((comment) => ({
        username: comment.user?.username || comment.owner?.username || null,
        profilePicture:
          comment.user?.profile_pic_url ||
          comment.owner?.profile_pic_url ||
          null,
        text: comment.text ?? '',
        isVerified: Boolean(
          comment.user?.is_verified || comment.owner?.is_verified,
        ),
        commentAt: this.formatDate(
          comment.created_at || comment.created_at_utc,
        ),
      }));
  }

  headers() {
    return {
      accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      'accept-language': 'en-GB,en;q=0.9,en-US;q=0.8',
      'cache-control': 'no-cache',
      dpr: '1.35',
      pragma: 'no-cache',
      priority: 'u=0, i',
      'sec-ch-prefers-color-scheme': 'dark',
      'sec-ch-ua':
        '"Not;A=Brand";v="8", "Chromium";v="150", "Microsoft Edge";v="150"',
      'sec-ch-ua-full-version-list':
        '"Not;A=Brand";v="8.0.0.0", "Chromium";v="150.0.7871.187", "Microsoft Edge";v="150.0.4078.99"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-model': '""',
      'sec-ch-ua-platform': '"Windows"',
      'sec-ch-ua-platform-version': '"19.0.0"',
      'sec-fetch-dest': 'document',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-site': 'same-origin',
      'sec-fetch-user': '?1',
      'upgrade-insecure-requests': '1',
      'viewport-width': '678',
      'user-agent': this.userAgent,
      ...(this.cookie
        ? {
            cookie: this.cookie,
          }
        : {}),
    };
  }

  async getPage(url) {
    const response = await axios.get(url, {
      timeout: this.timeout,
      maxRedirects: 5,
      responseType: 'text',
      decompress: true,
      headers: this.headers(),
    });

    const html = String(response.data || '');

    return {
      html,

      url:
        this.canonical(html) ||
        response.request?.res?.responseUrl ||
        response.config?.url ||
        url,
    };
  }

  parse(input, page) {
    const requestUrl = String(input || '').trim();

    const path = decodeURIComponent(new URL(page.url).pathname)
      .replace(/\/{2,}/g, '/')
      .replace(/\/+$/, '');

    const highlight = path.match(/^\/stories\/highlights\/(\d+)$/i);
    const story = path.match(/^\/stories\/([^/]+)(?:\/\d+)?$/i);
    const post = path.match(/^\/(?:p|reel|reels|tv)\/([^/]+)$/i);
    const profile = path.match(/^\/([^/]+)$/);

    if (highlight) {
      const reel = this.findHighlight(page.html, highlight[1]);
      const media = this.mediaList(reel?.items);

      return reel && media.length
        ? {
            type: 'highlight',
            url: requestUrl,
            id: String(reel.id || highlight[1]).replace(/^highlight:/, ''),
            title: reel.title || null,
            username: reel.user?.username || null,
            uploadedAt: this.formatDate(
              reel.latest_reel_media || reel.items?.at(-1)?.taken_at,
            ),
            media,
          }
        : null;
    }

    if (story) {
      const reel = this.findStory(page.html, story[1]);
      const media = this.mediaList(reel?.items);
      return reel && media.length
        ? {
            type: 'story',
            url: requestUrl,
            username: reel.user?.username || story[1],
            uploadedAt: this.formatDate(
              reel.items?.at(-1)?.taken_at || reel.latest_reel_media,
            ),
            media,
          }
        : null;
    }

    if (post) {
      const result = this.findPost(page.html, post[1]);

      const data = result?.data;

      const output = this.postMedia(data);

      return data && output.media.length
        ? {
            type: output.type,
            url: requestUrl,
            username: data.user?.username || data.owner?.username || null,
            caption:
              data.caption?.text ||
              data.edge_media_to_caption?.edges?.[0]?.node?.text ||
              null,

            uploadedAt: this.formatDate(
              data.taken_at || data.taken_at_timestamp,
            ),

            stats: {
              likes:
                Number(
                  data.like_count ||
                    data.edge_media_preview_like?.count ||
                    data.edge_liked_by?.count,
                ) || 0,

              comments:
                Number(
                  data.comment_count ||
                    data.edge_media_to_parent_comment?.count ||
                    data.edge_media_preview_comment?.count,
                ) || 0,
            },

            media: output.media,

            comments: this.comments(result.root, data),
          }
        : null;
    }

    if (profile) {
      const data = this.findProfile(page.html, profile[1]);

      const image =
        data?.profile_pic_url_hd ||
        data?.profile_pic_url ||
        this.meta(page.html, 'og:image');

      return image
        ? {
            type: 'profile_photo',
            url: requestUrl,
            username: data?.username || profile[1],
            fullName: data?.full_name || null,
            isVerified: Boolean(data?.is_verified),
            media: [
              {
                url: image,

                type: this.mime(image),
              },
            ],
          }
        : null;
    }

    return null;
  }

  async download(input) {
    const url = String(input || '').trim();

    const page = await this.getPage(url);

    return this.parse(url, page);
  }
}
