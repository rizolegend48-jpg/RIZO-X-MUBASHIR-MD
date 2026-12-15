// TikTok + Pinterest downloader — koi API key nahi chahiye
// 1) yt-dlp (lib/media-dl.js) se local download  2) Pinterest ke liye page ke og:video / og:image se
const axios = require('axios');
const { cmd } = require('../rizoo');
const mediaDl = require('../lib/media-dl');

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

const pickUrl = (q, m) => {
    const raw = String(q || (m && m.quoted && (m.quoted.text || m.quoted.body)) || '');
    const hit = raw.match(/https?:\/\/[^\s]+/i);
    return hit ? hit[0].trim() : '';
};

const isTikTok = (u) => /^https?:\/\/([a-z0-9-]+\.)*(tiktok\.com|tiktokv\.com)\//i.test(u);
const isPinterest = (u) => /^https?:\/\/([a-z0-9-]+\.)*(pinterest\.[a-z.]+|pin\.it)\//i.test(u);

// ───────────────────────── TIKTOK ─────────────────────────
// Upgrade: 4 free APIs + 3 key wali APIs (key ho to hi chalti hain) -> sab fail ho to yt-dlp.
// Photo-slideshow posts bhi (TikWM se). Keys .env me: TT_RAPIDAPI_KEY, TIKAPI_KEY, TIKTOKAPI_KEY
const TT_KEYS = {
    RAPIDAPI: process.env.TT_RAPIDAPI_KEY || '',
    TIKAPI: process.env.TIKAPI_KEY || '',
    TIKTOKAPI: process.env.TIKTOKAPI_KEY || ''
};
const TT_MIN_VIDEO = 10 * 1024;   // isse chhota file = error page, video nahi

const httpUrl = (v, base) => {
    if (typeof v !== 'string' || !v) return '';
    if (/^https?:\/\//i.test(v)) return v;
    return base && v.startsWith('/') ? base + v : '';
};
const one = (video, extra) => (httpUrl(video) ? { video: httpUrl(video), ...(extra || {}) } : null);

const TT_APIS = [
    // 1) TikWM (free) — video + HD + slideshow images + title/author
    ['TikWM', async (u) => {
        const { data } = await axios.get('https://www.tikwm.com/api/', { params: { url: u, hd: 1 }, timeout: 15000 });
        const d = data && data.data;
        if (!d) return null;
        const images = (Array.isArray(d.images) ? d.images : []).map(i => httpUrl(i)).filter(Boolean);
        const video = httpUrl(d.hdplay, 'https://www.tikwm.com') || httpUrl(d.play, 'https://www.tikwm.com');
        if (!video && !images.length) return null;
        return { video, images, title: d.title || '', author: (d.author && (d.author.nickname || d.author.unique_id)) || '' };
    }],
    // 2) TiklyDown (free)
    ['TiklyDown', async (u) => {
        const { data } = await axios.get('https://api.tiklydown.eu.org/api/download', { params: { url: u }, timeout: 15000 });
        return one(data && data.video && data.video.noWatermark, { title: (data && data.title) || '' });
    }],
    // 3) TikMate (free)
    ['TikMate', async (u) => {
        const { data } = await axios.get('https://api.tikmate.app/api/lookup', { params: { url: u }, timeout: 15000 });
        return one(data && data.items && data.items[0] && data.items[0].url);
    }],
    // 4) TikSave (free)
    ['TikSave', async (u) => {
        const { data } = await axios.get('https://tiksave.io/api/download', { params: { url: u }, timeout: 15000 });
        return one(data && data.video_url);
    }],
    // 5) RapidAPI 🔑
    ['RapidAPI', async (u) => {
        if (!TT_KEYS.RAPIDAPI) return null;
        const { data } = await axios.get('https://tiktok-video-downloader-api.p.rapidapi.com/', {
            params: { url: u }, headers: { 'X-RapidAPI-Key': TT_KEYS.RAPIDAPI }, timeout: 15000
        });
        return one(data && data.video && data.video.noWatermark);
    }],
    // 6) TikAPI.io 🔑
    ['TikAPI', async (u) => {
        if (!TT_KEYS.TIKAPI) return null;
        const { data } = await axios.get('https://api.tikapi.io/video', {
            params: { url: u }, headers: { 'X-API-Key': TT_KEYS.TIKAPI }, timeout: 15000
        });
        return one(data && data.videoUrl);
    }],
    // 7) TikTokAPI.io 🔑
    ['TikTokAPI', async (u) => {
        if (!TT_KEYS.TIKTOKAPI) return null;
        const { data } = await axios.post('https://api.tiktokapi.io/v1/video/info', { video_url: u },
            { headers: { Authorization: `Bearer ${TT_KEYS.TIKTOKAPI}` }, timeout: 15000 });
        return one(data && data.data && data.data.video && data.data.video.play_addr);
    }]
];

async function ttFetch(url, minBytes) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer', timeout: 60000, headers: { 'User-Agent': UA },
        maxContentLength: mediaDl.MAX_BYTES, maxBodyLength: mediaDl.MAX_BYTES
    });
    const buf = Buffer.from(res.data);
    if (buf.length < (minBytes || 1)) throw new Error('file bohat chhoti / invalid');
    return buf;
}

// Pehli API jiska media sach me download ho jaye. { kind:'video'|'images', buffer|buffers, title, author, api }
async function downloadTikTok(url) {
    for (const [name, fn] of TT_APIS) {
        try {
            const r = await fn(url);
            if (!r) continue;
            if (r.images && r.images.length) {
                const buffers = [];
                for (const img of r.images.slice(0, 10)) { try { buffers.push(await ttFetch(img, 500)); } catch (_) {} }
                if (buffers.length) return { kind: 'images', buffers, title: r.title, author: r.author, api: name };
            }
            if (r.video) return { kind: 'video', buffer: await ttFetch(r.video, TT_MIN_VIDEO), title: r.title, author: r.author, api: name };
        } catch (e) {
            console.log(`[TIKTOK] ${name} fail:`, e.message);
        }
    }
    // aakhri raasta: local yt-dlp
    const local = await mediaDl.downloadAnyVideo(url);
    return { kind: 'video', buffer: local.buffer, title: '', author: '', api: 'yt-dlp' };
}

cmd({
    pattern: 'tiktok',
    alias: ['tt', 'tik', 'tiktokdl', 'ttdl'],
    desc: 'Download TikTok video / photo post (no watermark, 7 APIs + yt-dlp fallback)',
    category: 'download',
    use: '.tiktok <TikTok link>',
    react: '🎵',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    try {
        const url = pickUrl(q, m);
        if (!url || !isTikTok(url)) {
            return reply('*TIKTOK VIDEO DOWNLOAD KARNI HAI? 🎵*\n\nLink copy karo aur likho:\n*.tiktok <TikTok link>*\n\nYa kisi link wale message par reply karke *.tiktok* likho.');
        }
        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } }).catch(() => {});
        const r = await downloadTikTok(url);
        const info = (r.author ? `\n👤 ${r.author}` : '') + (r.title ? `\n📝 ${String(r.title).slice(0, 150)}` : '');
        if (r.kind === 'images') {
            for (let i = 0; i < r.buffers.length; i++) {
                await conn.sendMessage(from, {
                    image: r.buffers[i],
                    caption: i === 0 ? `*🎵 TIKTOK PHOTOS (${r.buffers.length}) 🎵*${info}\n*👑 BY :❯ RIZO-𝐌𝐃 👑*` : ''
                }, { quoted: mek });
            }
        } else {
            await conn.sendMessage(from, {
                video: r.buffer,
                mimetype: 'video/mp4',
                caption: `*🎵 TIKTOK VIDEO 🎵*${info}\n*👑 BY :❯ RIZO-𝐌𝐃 👑*`
            }, { quoted: mek });
        }
        await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
    } catch (e) {
        console.warn('[TIKTOK]', e.message, e.details || '');
        const tooBig = /TOO_BIG|max-filesize|maxContentLength/i.test(String(e.message) + JSON.stringify(e.details || ''));
        const why = mediaDl.explainError(e);
        await reply(tooBig
            ? '❌ Video bohat bari hai, WhatsApp par nahi bheji ja sakti.'
            : '❌ TikTok video download nahi ho saki.\nLink public hona chahiye (private post nahi chalta).' + (why ? '\n\n💡 ' + why : ' Thori der baad dobara try karo.'));
    }
});

// ───────────────────────── PINTEREST ─────────────────────────
function metaContent(html, prop) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
    const hit = html.match(re1) || html.match(re2);
    return hit ? hit[1].replace(/&amp;/g, '&') : '';
}

async function pinterestPage(url) {
    const res = await axios.get(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
        maxRedirects: 8, timeout: 20000, responseType: 'text',
        validateStatus: s => s >= 200 && s < 400
    });
    const html = String(res.data || '');
    const video = metaContent(html, 'og:video') || metaContent(html, 'og:video:url') || metaContent(html, 'twitter:player:stream');
    let image = metaContent(html, 'og:image') || metaContent(html, 'twitter:image');
    if (image) image = image.replace(/\/(?:\d+x\d*|\d+x)\//, '/originals/');
    const title = metaContent(html, 'og:title');
    return { video, image, title };
}

cmd({
    pattern: 'pinterest',
    alias: ['pin', 'pindl', 'pinterestdl'],
    desc: 'Download Pinterest video or image from a pin link',
    category: 'download',
    use: '.pinterest <Pinterest link>',
    react: '📌',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    try {
        const url = pickUrl(q, m);
        if (!url || !isPinterest(url)) {
            return reply('*PINTEREST VIDEO / PHOTO DOWNLOAD KARNI HAI? 📌*\n\nPin ka link copy karo aur likho:\n*.pinterest <Pinterest link>*\n\nYa kisi link wale message par reply karke *.pinterest* likho.');
        }
        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } }).catch(() => {});

        // 1) video pin -> yt-dlp
        try {
            const local = await mediaDl.downloadAnyVideo(url);
            await conn.sendMessage(from, {
                video: local.buffer,
                mimetype: 'video/mp4',
                caption: '*📌 PINTEREST VIDEO 📌*\n*👑 BY :❯ 𝗥𝗜𝗭𝗢-𝐌𝐃 👑*'
            }, { quoted: mek });
            return await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
        } catch (e) {
            console.warn('[PINTEREST] yt-dlp failed, trying page meta:', e.message);
        }

        // 2) page ke og:video / og:image se (image pins bhi yahin se)
        const page = await pinterestPage(url);
        const caption = `*📌 PINTEREST ${page.video && /\.mp4/i.test(page.video) ? 'VIDEO' : 'PHOTO'} 📌*${page.title ? `\n*${page.title}*` : ''}\n*👑 BY :❯ RIZO-𝐌𝐃 👑*`;
        if (page.video && /\.mp4/i.test(page.video)) {
            await conn.sendMessage(from, { video: { url: page.video }, mimetype: 'video/mp4', caption }, { quoted: mek });
        } else if (page.image) {
            await conn.sendMessage(from, { image: { url: page.image }, caption }, { quoted: mek });
        } else {
            return reply('❌ Is pin se video ya photo nahi mili. Link sahi aur public hona chahiye.');
        }
        await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
    } catch (e) {
        console.warn('[PINTEREST]', e.message);
        await reply('❌ Pinterest se download nahi ho saka. Link check karo aur dobara try karo.');
    }
});
