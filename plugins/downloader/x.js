const TW_URL_REGEX = /\b(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com\/\S+?\/status(?:es)?\/(\d{2,20})[^\s"')\]#]*/i;

export const twURL = text => {
    const match = String(text ?? '').match(TW_URL_REGEX);
    if (!match) return null;
    return /^https?:\/\//i.test(match[0]) ? match[0] : `https://${match[0]}`;
};

let handler = async (m, { sock, text, command, usedPrefix }) => {
    try {
        if (!text) return m.reply(`Masukkan link twitter/X!\nContoh: ${usedPrefix + command} https://x.com/user/status/1234567890`);
        const url = twURL(text);
        if (!url) return m.reply("Masukkan link twitter/X yang benar!");
        const res = await download(url, { probeSizes: false });
        const caption = `${res?.status?.text}\n${res?.status?.author?.handle}`;
        for (let i = 0; i < res?.items?.length; i++) {
            const type = res.items[i]?.type;
            const buffer = Buffer.from(await (await fetch(res.items[i]?.url)).arrayBuffer());
            await sock.sendMessage(m.chat, {
                [type]: buffer,
                caption: i === 0 ? caption : ""
            }, { quoted: m })
        }
    } catch (err) {
        console.error("[!] TWITTER ERROR:\n", err)
    }
}
handler.command = ["x", "twitter"];
export default handler;
/*

{
  "source": "fxtwitter",
  "sourceNote": "...",
  "status": {
    "id": "1234567890",
    "url": "https://x.com/user/status/1234567890",
    "text": "isi caption tweet",
    "lang": "id",
    "createdAt": "...",
    "createdTimestamp": 1700000000,
    "author": {
      "id": "...",
      "name": "Nama",
      "screenName": "username",
      "handle": "@username",
      "avatarUrl": "..."
    },
    "counts": {
      "replies": 0,
      "reposts": 0,
      "likes": 0,
      "quotes": 0,
      "bookmarks": 0,
      "views": 0
    },
    "media": [ ... ],
    "quote": null
  },
  "statusCount": 1,
  "mediaCount": 1,
  "downloadableCount": 1,
  "items": [
    {
      "id": "...",
      "type": "photo | video | gif | external",
      "typeName": "Photo | Video | GIF (MP4) | Card Image | Article Cover | External Video",
      "url": "https://pbs.twimg.com/... atau https://video.twimg.com/...mp4",
      "width": 1080,
      "height": 1920,
      "durationSeconds": 12.5,
      "thumbnailUrl": "...",
      "altText": null,
      "variants": [
        { "url": "...", "width": 1080, "height": 1920, "bitrate": 2176000, "label": "...", "sizeBytes": 123456, "contentType": "video/mp4" }
      ],
      "streamUrl": null,
      "source": "own | quoted | card | article-cover | article-embed",
      "statusId": "...",
      "statusUrl": "...",
      "author": { "name": "...", "screenName": "...", "id": "..." },
      "downloadable": true,
      "filename": "01-1234567890-987654.mp4",
      "sizeBytes": 123456,
      "contentType": "video/mp4"
    }
  ],
  "notes": []
}

*/



const FX = 'https://api.fxtwitter.com';
const VX = 'https://api.vxtwitter.com';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 x-scraper/1.0';
const HEADERS = {
    'user-agent': UA,
    accept: 'application/json'
};
const PROBE_HOSTS = new Set(['pbs.twimg.com', 'video.twimg.com']);

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

const num = value => value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value);

const str = value => value === null || value === undefined || value === '' ? null : String(value);

const clampCount = (value, fallback, min = 1, max = 100) => Math.min(max, Math.max(min, Number(value) || fallback));

const parseStatusId = input => {
    const text = String(input ?? '').trim();
    const match = text.match(TW_URL_REGEX) || text.match(/^(\d{2,20})$/);
    if (!match) fail('INVALID_STATUS', 'Input must be an X status URL or numeric status ID');
    return match[1];
};

const query = params => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== false && value !== '') {
            search.set(key, value === true ? '1' : String(value));
        }
    }
    const text = search.toString();
    return text ? `?${text}` : '';
};

const fetchText = async (url, headers = HEADERS) => {
    let res;
    try {
        res = await fetch(url, { headers, signal: AbortSignal.timeout(25000), redirect: 'follow' });
    } catch (error) {
        fail('NETWORK_ERROR', `Request failed for ${new URL(url).hostname}: ${error.message}`);
    }
    return { res, text: await res.text() };
};

const fx = async path => {
    const { res, text } = await fetchText(FX + path);
    if (res.status === 429) fail('RATE_LIMITED', 'FxTwitter (third-party) returned HTTP 429; stop and back off before retrying');
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    const code = num(data?.code) ?? res.status;
    if (res.status === 204) return { code: 204, results: [] };
    if (code === 200 && data) return data;
    if (res.status === 404 || code === 404) fail('NOT_FOUND', data?.message || 'Not found on FxTwitter (third-party)');
    if (res.status === 401 || code === 401) fail('PROTECTED_OR_UNAUTHORIZED',
        data?.message || 'FxTwitter (third-party) returned HTTP 401; the post or account may be protected');
    if (res.status === 503 || code === 503) fail('UPSTREAM_UNAVAILABLE', data?.message || 'FxTwitter (third-party) returned HTTP 503');
    fail('API_ERROR', data?.message || `FxTwitter (third-party) HTTP ${res.status} for ${path}`);
};

const cleanAbout = about => about ? {
    basedIn: str(about.based_in),
    source: str(about.source),
    locationAccurate: about.location_accurate ?? null,
    createdCountryAccurate: about.created_country_accurate ?? null,
    usernameChanges: about.username_changes ? { count: num(about.username_changes.count), lastChangedAt: str(about.username_changes.last_changed_at) } : null
} : null;

const cleanUser = user => user ? {
    id: str(user.id),
    name: str(user.name),
    screenName: str(user.screen_name || user.screenName),
    handle: user.screen_name || user.screenName ? `@${user.screen_name || user.screenName}` : null,
    url: str(user.url) || (user.screen_name ? `https://x.com/${user.screen_name}` : null),
    bio: str(user.description),
    location: str(user.location),
    website: typeof user.website === 'object' ? str(user.website?.url) : str(user.website),
    websiteDisplay: typeof user.website === 'object' ? str(user.website?.display_url) : null,
    avatarUrl: str(user.avatar_url || user.avatarUrl),
    bannerUrl: str(user.banner_url || user.bannerUrl),
    joinedAt: str(user.joined),
    protected: user.protected ?? null,
    verified: user.verification ? {
        verified: user.verification.verified ?? null,
        verifiedAt: str(user.verification.verified_at),
        type: str(user.verification.type)
    } : null,
    counts: {
        followers: num(user.followers),
        following: num(user.following),
        statuses: num(user.statuses ?? user.tweets),
        likes: num(user.likes),
        media: num(user.media_count)
    },
    about: cleanAbout(user.about_account)
} : null;

const mediaDims = url => {
    const match = String(url || '').match(/\/(\d+)x(\d+)\//);
    return match ? { width: Number(match[1]), height: Number(match[2]) } : { width: null, height: null };
};

const photoVariant = (url, name) => {
    try {
        const parsed = new URL(url);
        parsed.searchParams.set('name', name);
        return parsed.toString();
    } catch {
        return url;
    }
};

const cleanMediaItem = item => {
    if (!item) return null;
    const formats = Array.isArray(item.formats) ? item.formats : [];
    const mp4 = formats
        .filter(format => /\.mp4($|\?)/i.test(format.url || '') || format.container === 'mp4')
        .map(format => {
            const dims = mediaDims(format.url);
            return { url: str(format.url), width: dims.width, height: dims.height, bitrate: num(format.bitrate), codec: str(format.codec), container: 'mp4' };
        })
        .sort((a, b) => ((b.width || 0) * (b.height || 0)) - ((a.width || 0) * (a.height || 0)) || ((b.bitrate || 0) - (a.bitrate || 0)));
    const hls = formats.find(format => /\.m3u8($|\?)/i.test(format.url || '') || format.container === 'm3u8');
    return {
        id: str(item.id),
        type: item.type === 'photo' ? 'image' : item.type === 'gif' ? 'video' : str(item.type),
        typeName: item.type === 'photo' ? 'Photo' : item.type === 'video' ? 'Video' : item.type === 'gif' ? 'GIF (MP4)' : str(item.type),
        url: item.type === 'photo' ? photoVariant(item.url, 'orig') : str(item.url) || mp4[0]?.url || null,
        width: num(item.width),
        height: num(item.height),
        durationSeconds: item.type === 'gif' ? null : num(item.duration),
        thumbnailUrl: str(item.thumbnail_url),
        altText: str(item.altText || item.alt_text),
        variants: item.type === 'photo' ? [
            { label: 'Original', name: 'orig', url: photoVariant(item.url, 'orig') },
            { label: 'Large (long side max 2048)', name: 'large', url: photoVariant(item.url, 'large') }
        ] : mp4.map(variant => ({
            ...variant,
            label: variant.width && variant.height ? `${Math.min(variant.width, variant.height)}p · ${variant.width}×${variant.height} · MP4` : 'MP4'
        })),
        streamUrl: hls ? str(hls.url) : null,
        streamNote: hls ? 'HLS stream, bukan file download langsung' : null
    };
};

const articleEmbedIds = article => (article?.content?.entityMap || [])
    .filter(entity => entity?.value?.type === 'TWEET' || entity?.type === 'TWEET')
    .map(entity => str(entity.value?.data?.tweetId || entity.data?.tweetId))
    .filter(Boolean);

const cleanArticle = article => article ? {
    id: str(article.id),
    title: str(article.title),
    previewText: str(article.preview_text),
    createdAt: str(article.created_at),
    modifiedAt: str(article.modified_at),
    coverUrl: str(article.cover_media?.media_info?.original_img_url || article.cover_media?.media_info?.media_url_https || article.cover_media?.url),
    coverWidth: num(article.cover_media?.media_info?.width),
    coverHeight: num(article.cover_media?.media_info?.height),
    contentBlocks: Array.isArray(article.content?.blocks) ? article.content.blocks.length : 0,
    inlineMediaCount: Array.isArray(article.media_entities) ? article.media_entities.length : 0,
    embeddedTweetIds: articleEmbedIds(article)
} : null;

const cleanStatus = (status, depth = 0) => {
    if (!status) return null;
    if (status.type === 'tombstone' || status.tombstone) return {
        unavailable: true,
        reason: str(status.reason || status.message || status.text),
        id: str(status.id)
    };
    return {
        id: str(status.id),
        url: str(status.url) || (status.author?.screen_name && status.id ? `https://x.com/${status.author.screen_name}/status/${status.id}` : null),
        text: str(status.text) ?? '',
        lang: str(status.lang),
        createdAt: str(status.created_at),
        createdTimestamp: num(status.created_timestamp),
        author: cleanUser(status.author),
        counts: {
            replies: num(status.replies),
            reposts: num(status.reposts),
            likes: num(status.likes),
            quotes: num(status.quotes),
            bookmarks: num(status.bookmarks),
            views: num(status.views)
        },
        possiblySensitive: status.possibly_sensitive ?? null,
        isNoteTweet: status.is_note_tweet ?? null,
        replyingTo: status.replying_to ? {
            screenName: str(status.replying_to.screen_name),
            statusId: str(status.replying_to.status),
            url: str(status.replying_to.url)
        } : null,
        repostedBy: status.reposted_by ? {
            id: str(status.reposted_by.id),
            name: str(status.reposted_by.name),
            screenName: str(status.reposted_by.screen_name),
            url: str(status.reposted_by.url)
        } : null,
        media: (status.media?.all || []).map(cleanMediaItem).filter(Boolean),
        externalMedia: status.media?.external ? {
            type: str(status.media.external.type),
            url: str(status.media.external.url),
            width: num(status.media.external.width),
            height: num(status.media.external.height),
            thumbnailUrl: str(status.media.external.thumbnail_url),
            note: 'Media eksternal, bukan file X yang bisa didownload langsung'
        } : null,
        card: status.card ? {
            url: str(status.card.url),
            title: str(status.card.title),
            description: str(status.card.description),
            domain: str(status.card.domain),
            imageUrl: status.card.image?.url ? photoVariant(status.card.image.url, 'orig') : str(status.card.image?.url || status.card.image)
        } : null,
        article: cleanArticle(status.article),
        poll: status.poll ? {
            choices: (status.poll.choices || []).map(choice => ({
                label: str(choice.label),
                count: num(choice.count),
                percentage: num(choice.percentage)
            })),
            totalVotes: num(status.poll.total_votes),
            endsAt: str(status.poll.ends_at),
            timeLeft: str(status.poll.time_left)
        } : null,
        translation: status.translation ? {
            text: str(status.translation.text),
            sourceLang: str(status.translation.source_lang),
            targetLang: str(status.translation.target_lang),
            provider: str(status.translation.provider)
        } : null,
        captions: Array.isArray(status.captions) ? status.captions.map(caption => ({
            language: str(caption.language),
            label: str(caption.label),
            format: str(caption.format),
            url: str(caption.url),
            autoGenerated: caption.auto_generated ?? null
        })) : [],
        quote: depth < 3 && status.quote ? cleanStatus(status.quote, depth + 1) : null
    };
};

const vxUser = data => ({
    id: str(data.id || data.user_id),
    name: str(data.name || data.user_name),
    screenName: str(data.screen_name || data.user_screen_name || data.username),
    handle: data.screen_name || data.user_screen_name || data.username ? `@${data.screen_name || data.user_screen_name || data.username}` : null,
    url: str(data.url) || (data.screen_name || data.username ? `https://x.com/${data.screen_name || data.username}` : null),
    bio: str(data.description || data.bio),
    location: str(data.location),
    website: str(data.website || data.url),
    avatarUrl: str(data.profile_image_url || data.user_profile_image_url || data.avatar_url),
    bannerUrl: str(data.profile_banner_url || data.banner_url),
    joinedAt: str(data.created_at || data.joined),
    protected: data.protected ?? null,
    verified: data.verified === undefined ? null : { verified: data.verified, verifiedAt: null, type: null },
    counts: {
        followers: num(data.followers_count ?? data.followers),
        following: num(data.following_count ?? data.following),
        statuses: num(data.tweet_count ?? data.statuses_count ?? data.statuses),
        likes: num(data.likes_count ?? data.likes),
        media: num(data.media_count)
    },
    about: null
});

const detailVx = async id => {
    const { res, text } = await fetchText(`${VX}/Twitter/status/${id}`);
    let data = null;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!res.ok || !data || data.error || (!data.tweetID && !data.text)) fail('NOT_FOUND', 'VxTwitter (third-party) could not find this status');
    return {
        source: 'vxtwitter',
        sourceNote: 'Data pihak ketiga (VxTwitter), bisa basi/cache dan varian media lebih sedikit; bukan API resmi X',
        status: {
            id: str(data.tweetID || id),
            url: str(data.tweetURL) || `https://x.com/${data.user_screen_name}/status/${id}`,
            text: str(data.text) ?? '',
            lang: null,
            createdAt: str(data.date),
            createdTimestamp: num(data.date_epoch),
            author: vxUser({ name: data.user_name, screen_name: data.user_screen_name, profile_image_url: data.user_profile_image_url }),
            counts: { replies: num(data.replies), reposts: num(data.retweets), likes: num(data.likes), quotes: null, bookmarks: null, views: null },
            possiblySensitive: data.possibly_sensitive ?? null,
            media: (data.media_extended || []).map(item => cleanMediaItem({
                type: item.type === 'image' ? 'photo' : item.type,
                url: item.url,
                width: item.size?.width,
                height: item.size?.height,
                duration: item.duration_millis ? item.duration_millis / 1000 : null,
                thumbnail_url: item.thumbnail_url,
                altText: item.altText
            })).filter(Boolean),
            externalMedia: null,
            card: null,
            article: null,
            poll: null,
            translation: null,
            captions: [],
            quote: null
        }
    };
};

const detail = async (input, { lang, captions = false, fallback = true } = {}) => {
    const id = parseStatusId(input);
    try {
        const data = await fx(`/2/status/${id}${query({ lang, captions })}`);
        const status = cleanStatus(data.status || data.tweet || data);
        if (!status?.id) fail('INVALID_RESPONSE', 'FxTwitter (third-party) returned a status without an ID');
        return { source: 'fxtwitter', sourceNote: 'Data pihak ketiga (FxTwitter/FxEmbed), bukan API resmi X; URL media CDN adalah twimg resmi', status };
    } catch (error) {
        if (!fallback || error.code === 'RATE_LIMITED') throw error;
        return detailVx(id);
    }
};

const probeSize = async url => {
    let parsed;
    try {
        parsed = new URL(url);
    } catch {
        return { sizeBytes: null, contentType: null, httpStatus: null, probeSkipped: 'invalid-url' };
    }
    if (parsed.protocol !== 'https:' || !PROBE_HOSTS.has(parsed.hostname)) {
        return { sizeBytes: null, contentType: null, httpStatus: null, probeSkipped: 'host-not-allowlisted' };
    }
    try {
        const res = await fetch(parsed.toString(), { headers: { 'user-agent': UA, range: 'bytes=0-0' }, signal: AbortSignal.timeout(20000), redirect: 'manual' });
        const total = res.headers.get('content-range')?.match(/\/(\d+)$/)?.[1];
        await res.body?.cancel().catch(() => null);
        if (res.status >= 300 && res.status < 400) return { sizeBytes: null, contentType: null, httpStatus: res.status, probeSkipped: 'redirect-not-followed' };
        return { sizeBytes: total ? Number(total) : num(res.headers.get('content-length')), contentType: res.headers.get('content-type'), httpStatus: res.status };
    } catch {
        return { sizeBytes: null, contentType: null, httpStatus: null };
    }
};

const mapLimit = async (items, limit, worker) => {
    const results = new Array(items.length);
    let index = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (index < items.length) {
            const current = index++;
            results[current] = await worker(items[current], current);
        }
    }));
    return results;
};

const collectMedia = (status, source, depth, out, notes) => {
    if (!status || depth > 3) return;
    if (status.unavailable) {
        notes.push({ type: 'unavailable', source, reason: status.reason || null });
        return;
    }
    const author = status.author ? { name: status.author.name, screenName: status.author.screenName, id: status.author.id } : null;
    for (const item of status.media || []) out.push({ ...item, source, statusId: status.id, statusUrl: status.url, author });
    if (status.externalMedia) out.push({
        id: null, type: 'external', typeName: 'External Video', url: status.externalMedia.url,
        width: status.externalMedia.width, height: status.externalMedia.height, thumbnailUrl: status.externalMedia.thumbnailUrl, variants: [],
        streamUrl: null, downloadable: false, note: status.externalMedia.note, source, statusId: status.id, statusUrl: status.url, author
    });
    if (status.card?.imageUrl) out.push({
        id: null, type: 'image', typeName: 'Card Image', url: status.card.imageUrl, width: null, height: null,
        thumbnailUrl: null, altText: status.card.title, variants: [{ label: 'Original', name: 'orig', url: status.card.imageUrl }], streamUrl: null,
        card: status.card, source: source === 'own' ? 'card' : `${source}-card`, statusId: status.id, statusUrl: status.url, author
    });
    if (status.article?.coverUrl) out.push({
        id: status.article.id, type: 'image', typeName: 'Article Cover',
        url: photoVariant(status.article.coverUrl, 'orig'), width: status.article.coverWidth, height: status.article.coverHeight, thumbnailUrl: null,
        altText: status.article.title, variants: [{ label: 'Original', name: 'orig', url: photoVariant(status.article.coverUrl, 'orig') }],
        streamUrl: null, article: { id: status.article.id, title: status.article.title },
        source: source === 'own' ? 'article-cover' : `${source}-article-cover`, statusId: status.id, statusUrl: status.url, author
    });
    if (status.quote) collectMedia(status.quote, source === 'own' ? 'quoted' : `${source}-quoted`, depth + 1, out, notes);
};

const filenameFor = (item, index) => {
    const ext = item.type === 'image' ? (item.url?.match(/\.(jpe?g|png|webp)(?:\?|$)/i)?.[1]?.toLowerCase() || 'jpg') : 'mp4';
    const prefix = item.source === 'quoted' ? 'quote-' : '';
    return `${prefix}${String(index + 1).padStart(2, '0')}-${item.statusId || 'x'}-${item.id || item.type}.${ext === 'jpeg' ? 'jpg' : ext}`;
};

export async function download(input, { articleEmbeds = false, articleEmbedLimit = 10, probeSizes = true, lang, captions = false } = {}) {
    const id = parseStatusId(input);
    const notes = [];
    const data = await detail(id, { lang, captions });
    const source = data.source;
    const sourceNote = source === 'vxtwitter'
        ? 'Discovery media pihak ketiga (VxTwitter fallback, bisa basi/cache, varian lebih sedikit); file di pbs.twimg.com/video.twimg.com resmi dan bisa diunduh tanpa login'
        : 'Discovery media pihak ketiga (FxTwitter/FxEmbed); file di pbs.twimg.com/video.twimg.com resmi dan bisa diunduh tanpa login';
    const root = data.status;
    const statuses = [root];

    const rawItems = [];
    collectMedia(root, 'own', 0, rawItems, notes);

    const embeddedIds = [...new Set(root?.article?.embeddedTweetIds || [])];
    if (embeddedIds.length && !articleEmbeds) notes.push({
        type: 'article-embeds-not-expanded',
        count: embeddedIds.length,
        embeddedTweetIds: embeddedIds,
        note: 'Set articleEmbeds:true untuk mengambil media tweet yang tertanam di artikel'
    });
    if (embeddedIds.length && articleEmbeds) {
        const limited = embeddedIds.slice(0, clampCount(articleEmbedLimit, 10, 1, 50));
        if (embeddedIds.length > limited.length) notes.push({ type: 'article-embeds-capped', total: embeddedIds.length, fetched: limited.length });
        for (const embedId of limited) {
            try {
                const embedData = await detail(embedId, { lang, fallback: false });
                collectMedia(embedData.status, 'article-embed', 0, rawItems, notes);
            } catch (error) {
                notes.push({ type: 'article-embed-unavailable', statusId: embedId, reason: error.message });
            }
        }
    }

    const seen = new Set();
    const items = rawItems.filter(item => {
        const key = item.id || item.url;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    }).map((item, index) => ({ ...item, downloadable: item.downloadable !== false && Boolean(item.url), filename: filenameFor(item, index) }))
        .filter(item => item.downloadable && item.type !== 'external');

    if (probeSizes) {
        const targets = [];
        for (const item of items) {
            if (!item.downloadable) continue;
            if (item.variants?.length) for (const variant of item.variants) targets.push(variant);
            else if (item.url) targets.push(item);
        }
        await mapLimit(targets, 6, async target => Object.assign(target, await probeSize(target.url)));
        for (const item of items) {
            const best = item.variants?.[0];
            item.sizeBytes = best?.sizeBytes ?? item.sizeBytes ?? null;
            item.contentType = best?.contentType ?? item.contentType ?? null;
        }
    }

    return {
        source,
        sourceNote,
        status: root,
        statusCount: statuses.length,
        mediaCount: items.length,
        downloadableCount: items.filter(item => item.downloadable).length,
        items,
        notes
    };
}
