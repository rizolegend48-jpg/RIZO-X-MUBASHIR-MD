// plugins/video.js
// VIDEO SEARCH + DOWNLOAD — 6 API download chain
// Search: yt-search → Invidious | Download: 6 APIs auto-fallback

const { cmd } = require('../rizoo');
const yts = require('yt-search');
const fetch = require('node-fetch');
const mediaDl = require('../lib/media-dl');

// ═══════════════════ SEARCH (2 methods) ═══════════════════

async function searchVideo(query) {
    try {
        const r = await yts(query);
        const v = r.videos?.[0];
        if (v?.url) return { title: v.title, url: v.url, thumb: v.thumbnail, dur: v.timestamp, views: v.views, channel: v.author?.name, ago: v.ago };
    } catch {}
    try {
        const r = await fetch(`https://inv.nadeko.net/api/v1/search?q=${encodeURIComponent(query)}&type=video`);
        const j = await r.json();
        const v = Array.isArray(j) ? j[0] : null;
        if (v?.videoId) {
            return {
                title: v.title,
                url: `https://youtu.be/${v.videoId}`,
                thumb: v.videoThumbnails?.[0]?.url,
                dur: v.lengthSeconds ? `${Math.floor(v.lengthSeconds / 60)}:${String(v.lengthSeconds % 60).padStart(2, '0')}` : '?',
                views: v.viewCount, channel: v.author, ago: v.publishedText
            };
        }
    } catch {}
    throw new Error('Video nahi mila. Spelling check karein ya doosra naam try karein.');
}

// ═══════════════════ 6 DOWNLOAD APIs ═══════════════════

const DL_APIS = {
    // 1️⃣ cobalt.tools (primary)
    async cobalt1(url) {
        const r = await fetch('https://api.cobalt.tools/api/json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ url, vQuality: '720', isNoWater: true })
        });
        const j = await r.json();
        if (j.status !== 'stream' && j.status !== 'redirect') throw new Error(j.text || 'fail');
        return j.url;
    },

    // 2️⃣ cobalt-api.me (cobalt mirror)
    async cobalt2(url) {
        const r = await fetch('https://cobalt-api.me/api/json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ url, vQuality: '720', isNoWater: true })
        });
        const j = await r.json();
        if (j.status !== 'stream' && j.status !== 'redirect') throw new Error(j.text || 'fail');
        return j.url;
    },

    // 3️⃣ y2mate (analyze → extract link)
    async y2mate(url) {
        const r = await fetch('https://www.y2mate.com/mates/analyzeV2/ajax', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `k_query=${encodeURIComponent(url)}&k_page=home&hl=en&q_auto=0`
        });
        const j = await r.json();
        const links = j.links?.mp4 || j.links?.mp3;
        if (!links) throw new Error('no links');
        // best quality pick (m4_1080 → m4_720 → m4_360)
        const keys = Object.keys(links);
        if (!keys.length) throw new Error('no keys');
        const best = links['m4_1080'] || links['m4_720'] || links['m4_360'] || links[keys[0]];
        const r2 = await fetch('https://www.y2mate.com/mates/convertV2/index', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `vid=${j.vid}&k=${encodeURIComponent(best.k)}`
        });
        const j2 = await r2.json();
        if (!j2.dlink) throw new Error('convert fail');
        return j2.dlink;
    },

    // 4️⃣ convert2mp3s (single API)
    async convert2mp3s(url) {
        const r = await fetch(`https://convert2mp3s.com/api/single/mp4?url=${encodeURIComponent(url)}`);
        const j = await r.json();
        if (!j.download_url) throw new Error('fail');
        return j.download_url;
    },

    // 5️⃣ loader.to
    async loader(url) {
        const r = await fetch(`https://loader.to/ajax/download.php?start=1&end=1&format=720&url=${encodeURIComponent(url)}`);
        const j = await r.json();
        if (!j.success || !j.url) throw new Error('fail');
        return j.url;
    },

    // 6️⃣ loader2.to (loader mirror)
    async loader2(url) {
        const r = await fetch(`https://loader2.to/ajax/download.php?start=1&end=1&format=720&url=${encodeURIComponent(url)}`);
        const j = await r.json();
        if (!j.success || !j.url) throw new Error('fail');
        return j.url;
    }
};

async function downloadVideo(url) {
    const order = ['cobalt1', 'cobalt2', 'y2mate', 'convert2mp3s', 'loader', 'loader2'];
    const errors = [];
    for (let i = 0; i < order.length; i++) {
        try {
            const v = await DL_APIS[order[i]](url);
            if (!v) throw new Error('empty');
            return { video: v, via: order[i], tried: i + 1 };
        } catch (e) {
            errors.push(`${i + 1}.${order[i]} ❌`);
        }
    }
    throw new Error('Saari 6 APIs fail:\n' + errors.join('  '));
}

// ═══════════════════ COMMAND ═══════════════════

cmd({
    pattern: 'video',
    alias: ['vsong', 'vs', 'playvideo', 'vid'],
    desc: 'Search & download video by name (6 APIs)',
    category: 'download',
    react: '🎬',
    filename: __filename
},
async (conn, mek, m, { args, reply }) => {
    try {
        const query = args.join(' ').trim();

        if (!query) {
            return reply(
`🎬 *VIDEO SEARCH + DOWNLOAD (6 APIs)*

📌 *Usage:* .video <song ya video ka naam>

📖 *Examples:*
.video Tera Ban Jaunga
.video Bella Ciao
.video Pasoori Shae Gill

⚡ Download chain:
1. cobalt.tools   2. cobalt-api.me   3. y2mate
4. convert2mp3s   5. loader.to      6. loader2.to`
            );
        }

        await reply(`🔍 *Searching:* "${query}"...`);

        const v = await searchVideo(query);

        const card =
`🎬 *VIDEO FOUND*
📌 ${v.title}
👤 ${v.channel || 'Unknown'}
⏱️ ${v.dur}   👁️ ${v.views ? Number(v.views).toLocaleString() : '?'}   📅 ${v.ago || ''}
🔗 ${v.url}

⬇️ *Downloading...*`;
        await conn.sendMessage(m.chat, {
            image: { url: v.thumb },
            caption: card
        }, { quoted: mek });

        // 1) LOCAL yt-dlp (same engine as .fb / .dltest) — sabse reliable
        let localWhy = '';
        try {
            const local = await mediaDl.downloadVideo(v.url, 720);
            return await conn.sendMessage(m.chat, {
                video: local.buffer,
                caption: `✅ *${v.title}*\n👤 ${v.channel}\n🔧 yt-dlp (local)`,
                mimetype: 'video/mp4'
            }, { quoted: mek });
        } catch (localErr) {
            localWhy = mediaDl.explainError(localErr);
            console.warn('[VIDEO] local failed:', localErr.message, localErr.details || '');
        }

        // 2) Purani 6 public APIs (backup)
        try {
            const d = await downloadVideo(v.url);
            return await conn.sendMessage(m.chat, {
                video: { url: d.video },
                caption: `✅ *${v.title}*\n👤 ${v.channel}\n🔧 API: ${d.via} (${d.tried}/6)`,
                mimetype: 'video/mp4'
            }, { quoted: mek });
        } catch (apiErr) {
            throw new Error(`${localWhy}\n\n${apiErr.message}`);
        }

    } catch (err) {
        return reply(`❌ *Failed!*\n${err.message}\n\n💡 Song name + artist likhein, ya baad mein try karein.`);
    }
});
