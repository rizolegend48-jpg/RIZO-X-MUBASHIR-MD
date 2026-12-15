// plugins/drama.js — DRAMAS category (list + live info + episodes)
//   .drama                 -> categories + saved dramas ki list
//   .drama <number>        -> saved drama ki detail
//   .drama <name>          -> saved list me search -> nahi mila to TVmaze > TMDB > OMDb > Wikipedia se live info
//   .episodes <name> [s2]  -> episodes ki list (TVmaze), s2 = sirf season 2
//   .downloaddrama <no>    -> saved drama ko document bana ke bhejo
//   .adddrama Title | Link | Quality | Detail   (owner only)
//   .deldrama <number>                          (owner only)
//   .pakdrama .koreandrama .turkishdrama ...    -> category folders (link lage to button, warna "jald add hoga");
//                                                  naam likho (.kdrama squid game) to seedha info card
// Data: data/dramas.json   (Railway par redeploy me mit sakta hai — volume ho to DRAMAS_FILE env se path do)
// Optional keys (env): TMDB_KEY (v3 key ya "ey..." v4 token), OMDB_KEY. Bina keys ke TVmaze + Wikipedia chalte hain.

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { cmd } = require('../rizoo');
const config = require('../config');

const FILE = process.env.DRAMAS_FILE || path.join(__dirname, '..', 'data', 'dramas.json');
const P = () => config.PREFIX || '.';
const TMDB_KEY = process.env.TMDB_KEY || '';
const OMDB_KEY = process.env.OMDB_KEY || '';
const MAX_TEXT = 3500;   // WhatsApp message ko lamba hone se bachane ke liye

// ───────────── local list (data/dramas.json) ─────────────
function load() {
    try {
        const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        return Array.isArray(data) ? data : [];
    } catch (_) { return []; }
}
function save(list) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(list, null, 2));
}
function dramaText(d, i) {
    let t = `*${i + 1}. ${d.title}*`;
    if (d.quality) t += ` (${d.quality})`;
    if (d.detail) t += `\n${d.detail}`;
    if (d.link) t += `\n📥 ${d.link}`;
    return t;
}
const validDramaLink = (link) => typeof link === 'string' && /^https?:\/\/\S+$/i.test(link.trim());

// ───────────── live info APIs ─────────────
const http = (url, opts = {}) => axios.get(url, { timeout: 15000, ...opts }).then(r => r.data);
const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const sxe = (s, e) => `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`;
const byNum = (a, b) => Number(a) - Number(b);

// 1) TVmaze (free, no key) — series info + episodes
async function fromTvmaze(query) {
    const d = await http('https://api.tvmaze.com/singlesearch/shows', { params: { q: query, embed: 'episodes' } });
    if (!d || !d.name) return null;
    const eps = d._embedded?.episodes || [];
    const today = new Date().toISOString().slice(0, 10);
    const aired = eps.filter(e => e.airdate && e.airdate <= today);
    const upcoming = eps.filter(e => e.airdate && e.airdate > today);
    const seasons = {};
    eps.forEach(e => { (seasons[e.season] = seasons[e.season] || []).push(e); });
    const seasonLines = Object.keys(seasons).sort(byNum).map(sn => `📀 *Season ${sn}:* ${seasons[sn].length} episodes`).join('\n');
    let extra = '';
    if (eps.length) extra += `📦 Total Episodes: ${eps.length}`;
    const latest = aired[aired.length - 1];
    const next = upcoming[0];
    if (latest) extra += `\n📺 *Latest:* ${sxe(latest.season, latest.number ?? 0)} ${latest.name} — ${latest.airdate}`;
    if (next) extra += `\n⏭️ *Next:* ${sxe(next.season, next.number ?? 0)} ${next.name} — ${next.airdate}`;
    if (seasonLines) extra += `\n\n${seasonLines}`;
    return {
        source: 'TVmaze', title: d.name, year: (d.premiered || '').slice(0, 4), status: d.status || '',
        network: d.network?.name || d.webChannel?.name || '', country: d.network?.country?.name || d.webChannel?.country?.name || '',
        runtime: d.averageRuntime ? `${d.averageRuntime} min/ep` : '', genre: (d.genres || []).join(', '),
        rating: d.rating?.average ? `${d.rating.average}/10` : '', plot: strip(d.summary),
        poster: d.image?.original || d.image?.medium || null, extra: extra.trim(), officialSite: d.officialSite || ''
    };
}

// 2) TMDB (key)
const tmdbGet = (p, params = {}) => {
    const bearer = TMDB_KEY.startsWith('ey');
    return http(`https://api.themoviedb.org/3${p}`, {
        params: bearer ? params : { ...params, api_key: TMDB_KEY },
        headers: bearer ? { Authorization: `Bearer ${TMDB_KEY}` } : undefined
    });
};
async function fromTmdb(query) {
    if (!TMDB_KEY) return null;
    const s = await tmdbGet('/search/tv', { query, include_adult: false, language: 'en-US', page: 1 });
    const item = s?.results?.[0];
    if (!item) return null;
    const d = await tmdbGet(`/tv/${item.id}`, { language: 'en-US' });
    if (!d) return null;
    let extra = d.number_of_episodes ? `📦 Total Episodes: ${d.number_of_episodes} (${d.number_of_seasons} seasons)` : '';
    if (d.last_episode_to_air) { const e = d.last_episode_to_air; extra += `\n📺 *Latest:* ${sxe(e.season_number, e.episode_number)} ${e.name} — ${e.air_date || ''}`; }
    if (d.next_episode_to_air) { const e = d.next_episode_to_air; extra += `\n⏭️ *Next:* ${sxe(e.season_number, e.episode_number)} ${e.name} — ${e.air_date || ''}`; }
    const seasonLines = (d.seasons || []).filter(sn => sn.season_number > 0).map(sn => `📀 *${sn.name}:* ${sn.episode_count} episodes`).join('\n');
    if (seasonLines) extra += `\n\n${seasonLines}`;
    return {
        source: 'TMDB', title: d.name, year: (d.first_air_date || '').slice(0, 4), status: d.status || '',
        network: (d.networks || []).map(n => n.name).join(', '), country: (d.origin_country || []).join(', '),
        runtime: d.episode_run_time?.[0] ? `${d.episode_run_time[0]} min/ep` : '', genre: (d.genres || []).map(g => g.name).join(', '),
        rating: d.vote_average ? `${Number(d.vote_average).toFixed(1)}/10` : '', votes: d.vote_count ? String(d.vote_count) : '',
        plot: d.overview || '', poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null, extra: extra.trim()
    };
}

// 3) OMDb (key)
async function fromOmdb(query) {
    if (!OMDB_KEY) return null;
    const d = await http('https://www.omdbapi.com/', { params: { t: query, type: 'series', apikey: OMDB_KEY, plot: 'full' } });
    if (!d || d.Response === 'False') return null;
    const ok = (v) => (v && v !== 'N/A' ? v : '');
    return {
        source: 'OMDb', title: d.Title, year: ok(d.Year), country: ok(d.Country), runtime: ok(d.Runtime), genre: ok(d.Genre),
        rating: ok(d.imdbRating) ? `${d.imdbRating}/10 (IMDb)` : '', votes: ok(d.imdbVotes), plot: ok(d.Plot), actors: ok(d.Actors),
        poster: ok(d.Poster) || null, extra: ok(d.totalSeasons) ? `📦 Seasons: ${d.totalSeasons}` : ''
    };
}

// 4) Wikipedia (free) — last resort
async function fromWiki(query) {
    const d = await http(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`);
    if (!d || !d.title || !d.extract || d.type === 'disambiguation') return null;
    return { source: 'Wikipedia', title: d.title, plot: d.extract, poster: d.thumbnail?.source || null, extra: '' };
}

async function fetchDramaInfo(query) {
    const chain = [['TVmaze', fromTvmaze], ['TMDB', fromTmdb], ['OMDb', fromOmdb], ['Wikipedia', fromWiki]];
    for (const [name, fn] of chain) {
        try {
            const r = await fn(query);
            if (r) return r;
        } catch (e) { console.log(`[drama] ${name} fail:`, e.message); }
    }
    return null;
}

function formatCard(d) {
    const plot = d.plot ? (d.plot.length > 800 ? d.plot.slice(0, 800) + '...' : d.plot) : '';
    const lines = [
        `📺 *${d.title}*${d.year ? ` (${d.year})` : ''}`,
        '',
        d.status ? `📡 Status: ${d.status}` : '',
        d.network ? `📺 Network: ${d.network}` : '',
        d.country ? `🌍 Country: ${d.country}` : '',
        d.runtime ? `⏱️ Runtime: ${d.runtime}` : '',
        d.genre ? `🎭 Genre: ${d.genre}` : '',
        d.rating ? `⭐ Rating: ${d.rating}${d.votes ? ` (${d.votes} votes)` : ''}` : '',
        d.actors ? `🎬 Cast: ${d.actors}` : '',
        plot ? `\n📝 *Story:*\n${plot}` : '',
        d.extra ? `\n${d.extra}` : '',
        d.officialSite ? `\n🔗 ${d.officialSite}` : ''
    ].filter(x => x !== '');
    let text = lines.join('\n') + `\n\n🔌 _Source: ${d.source}_`;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + '...';
    return text;
}

// info search + send (poster ke saath)
async function sendInfo(conn, mek, from, name, reply, note) {
    const wait = await conn.sendMessage(from, { text: `🔎 *"${name}"* ${note || 'search ho raha hai'}...\n⏳ Please wait` }, { quoted: mek }).catch(() => null);
    const del = () => (wait?.key ? conn.sendMessage(from, { delete: wait.key }).catch(() => {}) : null);
    const r = await fetchDramaInfo(name);
    if (!r) {
        await del();
        return reply(`❌ "${name}" nahi mila.\n\n💡 English/official spelling try karo.\n✍️ Owner ${P()}adddrama se khud bhi add kar sakta hai.`);
    }
    const text = formatCard(r) + `\n\n💡 Episodes: ${P()}episodes ${r.title}`;
    if (r.poster) {
        try {
            const img = await axios.get(r.poster, { responseType: 'arraybuffer', timeout: 30000 });
            await conn.sendMessage(from, { image: Buffer.from(img.data), caption: text }, { quoted: mek });
            return del();
        } catch (_) { /* poster fail -> text bhej do */ }
    }
    await del();
    return conn.sendMessage(from, { text }, { quoted: mek });
}

async function sendDramaFile(conn, from, mek, drama, reply) {
    const link = String(drama.link || '').trim();
    if (!validDramaLink(link)) return reply('❌ Is drama ka valid direct download link available nahi hai.');
    try {
        await conn.sendMessage(from, {
            document: { url: link },
            fileName: `${String(drama.title || 'drama').replace(/[\\/:*?"<>|]/g, '_')}.mp4`,
            mimetype: 'video/mp4',
            caption: `📺 *${drama.title || 'Drama'}*${drama.quality ? `\nQuality: ${drama.quality}` : ''}`
        }, { quoted: mek });
    } catch (e) {
        return reply(`⚠️ Download send nahi ho saka. Link direct/public hona chahiye.\n${e.message}`);
    }
}

// ───────────── built-in category commands ─────────────
const PLACEHOLDER = 'DRAMA_LINK_YAHAN';
const BUILTIN = [
    { pattern: 'pakdrama',      alias: ['pakistani', 'pakidrama', 'humtv', 'ary'],             title: 'Pakistani Dramas',   link: PLACEHOLDER },
    { pattern: 'koreandrama',   alias: ['kdrama', 'kdramas', 'korean'],                        title: 'Korean Dramas',      link: PLACEHOLDER },
    { pattern: 'turkishdrama',  alias: ['tdrama', 'turkish', 'turkdizi'],                      title: 'Turkish Dramas',     link: PLACEHOLDER },
    { pattern: 'indiandrama',   alias: ['hindiserial', 'indianserial', 'serial'],              title: 'Indian Serials',     link: PLACEHOLDER },
    { pattern: 'chinesedrama',  alias: ['cdrama', 'chineseseries'],                            title: 'Chinese Dramas',     link: PLACEHOLDER },
    { pattern: 'thaidrama',     alias: ['thaiseries', 'lakorn'],                               title: 'Thai Dramas',        link: PLACEHOLDER },
    { pattern: 'urdudubbed',    alias: ['urdudub', 'dubbed'],                                  title: 'Urdu Dubbed Series', link: PLACEHOLDER },
    { pattern: 'englishseries', alias: ['usseries', 'webseries2', 'americanseries'],           title: 'English Series',     link: PLACEHOLDER }
];
const hasLink = (c) => c.link && c.link !== PLACEHOLDER && /^https?:\/\//i.test(c.link);

for (const c of BUILTIN) {
    cmd({
        pattern: c.pattern, alias: c.alias, desc: `${c.title} folder (naam likho to info)`, use: `.${c.pattern} [naam]`,
        category: 'drama', react: '📺', filename: __filename
    }, async (conn, mek, m, { from, q, reply }) => {
        const name = String(q || '').trim();
        if (name) return sendInfo(conn, mek, from, name, reply);   // purana behaviour: .kdrama <naam> = info card
        if (!hasLink(c)) return reply(`📺 *${c.title}*\n\n⏳ Link jald add hoga.\n\n💡 Kisi drama ki info: ${P()}${c.pattern} <naam>`);
        const text = `📺 *${c.title}*\n\n📥 Download:\n${c.link}`;
        try {
            const cm = require('./carousel-menu');
            if (await cm.sendButtons(conn, from, mek, text, [cm.urlButton('📥 Download', c.link)])) return;
        } catch (_) {}
        return conn.sendMessage(from, { text }, { quoted: mek });
    });
}

// ───────────── .drama ─────────────
cmd({
    pattern: 'drama',
    alias: ['dramas', 'dramalist', 'series', 'show'],
    desc: 'Dramas ki list / search / live info (TVmaze, TMDB, OMDb, Wikipedia)',
    use: '.drama  |  .drama 1  |  .drama money heist',
    category: 'drama',
    react: '📺',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    const list = load();
    const raw = String(q || '').trim();

    // .drama <number> -> saved drama ki detail
    if (/^\d+$/.test(raw)) {
        const n = parseInt(raw, 10);
        if (n >= 1 && n <= list.length) {
            return conn.sendMessage(from, { text: `📺 *DRAMA*\n\n${dramaText(list[n - 1], n - 1)}\n\n📥 Download ke liye: ${P()}downloaddrama ${n}` }, { quoted: mek });
        }
        return reply(`❌ Drama #${n} nahi mili.\n${P()}drama se list dekho.`);
    }

    // .drama <name> -> pehle saved list, phir live APIs
    if (raw) {
        const query = raw.toLowerCase();
        const matches = list.map((dr, i) => ({ dr, i })).filter(({ dr }) =>
            String(dr.title || '').toLowerCase().includes(query) ||
            String(dr.detail || '').toLowerCase().includes(query) ||
            String(dr.quality || '').toLowerCase().includes(query));
        if (matches.length === 1) return sendDramaFile(conn, from, mek, matches[0].dr, reply);
        if (matches.length > 1) {
            const rows = matches.map(({ dr, i }) => `*${i + 1}.* ${dr.title || 'Untitled'}${dr.quality ? ` (${dr.quality})` : ''}`).join('\n');
            return conn.sendMessage(from, { text: `🔎 *Multiple dramas found: "${raw}"*\n\n${rows}\n\n_Download ke liye:_ ${P()}drama <number> ya exact naam likho.` }, { quoted: mek });
        }
        return sendInfo(conn, mek, from, raw, reply, 'saved list me nahi mila, APIs se live search');
    }

    // .drama -> poori list
    let text = `📺 *DRAMAS*\n\n` + BUILTIN.map(c => `➤ ${P()}${c.pattern}  — ${c.title}`).join('\n');
    if (list.length) {
        const rows = list.map((dr, i) => `*${i + 1}.* ${dr.title || 'Untitled'}${dr.quality ? ` (${dr.quality})` : ''}${dr.link ? `\n   📥 ${dr.link}` : ''}`).join('\n\n');
        text += `\n\n➕ *Saved Dramas* (${list.length})\n\n${rows}`;
    }
    text += `\n\n_Detail:_ ${P()}drama <number>  |  _Info/Search:_ ${P()}drama <name>  |  _Episodes:_ ${P()}episodes <name>`;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + '\n...';
    return conn.sendMessage(from, { text }, { quoted: mek });
});

// ───────────── .episodes ─────────────
cmd({
    pattern: 'episodes',
    alias: ['eps', 'seasons', 'episodelist'],
    desc: 'Drama ke episodes ki list (TVmaze) — season ke liye s2 likho',
    use: '.episodes breaking bad  |  .episodes money heist s2',
    category: 'drama',
    react: '📀',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    let name = String(q || '').trim();
    if (!name) return reply(`❌ Naam do: ${P()}episodes <drama name>\nSirf ek season: ${P()}episodes <naam> s2`);
    let onlySeason = null;
    const sm = name.match(/\s+s(\d{1,2})$/i);
    if (sm) { onlySeason = sm[1].replace(/^0+(?=\d)/, ''); name = name.slice(0, sm.index).trim(); }
    try {
        const s = await http('https://api.tvmaze.com/singlesearch/shows', { params: { q: name, embed: 'episodes' } }).catch(() => null);
        if (!s || !s.name) return reply(`❌ "${name}" se koi drama nahi mila.`);
        const eps = s._embedded?.episodes || [];
        if (!eps.length) return reply(`❌ "${s.name}" ke episodes nahi mile.`);
        const seasons = {};
        eps.forEach(e => { (seasons[e.season] = seasons[e.season] || []).push(e); });
        const keys = Object.keys(seasons).sort(byNum);
        if (onlySeason && !seasons[onlySeason]) return reply(`❌ "${s.name}" ka season ${onlySeason} nahi mila. Available: ${keys.join(', ')}`);
        let text = `📀 *${s.name} — Episodes* (${eps.length} total, ${keys.length} seasons)\n\n`;
        const cap = onlySeason ? Infinity : 15;
        for (const sn of onlySeason ? [onlySeason] : keys) {
            text += `*Season ${sn}:*\n`;
            seasons[sn].slice(0, cap).forEach(e => { text += `  E${e.number != null ? String(e.number).padStart(2, '0') : 'SP'} — ${e.name}\n`; });
            if (seasons[sn].length > cap) text += `  ...aur ${seasons[sn].length - cap} episodes (${P()}episodes ${name} s${sn})\n`;
            text += '\n';
            if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT) + '\n...\n'; break; }
        }
        text += '📡 Source: TVmaze';
        return conn.sendMessage(from, { text }, { quoted: mek });
    } catch (e) {
        return reply(`❌ Error: ${e.message}`);
    }
});

// ───────────── download / add / delete ─────────────
cmd({
    pattern: 'downloaddrama',
    alias: ['dldrama', 'getdrama'],
    desc: 'Saved drama ko WhatsApp document ke taur par bhejo',
    use: '.downloaddrama <number>',
    category: 'drama',
    react: '📥',
    filename: __filename
}, async (conn, mek, m, { q, reply, from }) => {
    const list = load();
    const n = parseInt(String(q || '').trim(), 10);
    if (!Number.isInteger(n) || n < 1 || n > list.length) return reply(`❌ Number do: ${P()}downloaddrama <number>\n${P()}drama se number dekho.`);
    return sendDramaFile(conn, from, mek, list[n - 1], reply);
});

cmd({
    pattern: 'adddrama',
    alias: ['dramaadd', 'newdrama'],
    desc: 'Nayi drama add karo (owner only)',
    use: '.adddrama Title | Link | Quality | Detail',
    category: 'drama',
    ownerOnly: true,
    react: '➕',
    filename: __filename
}, async (conn, mek, m, { q, reply }) => {
    const parts = String(q || '').split('|').map(s => s.trim());
    const title = parts[0];
    if (!title) return reply(`❌ Format: ${P()}adddrama Title | Link | Quality | Detail\nLink, Quality aur Detail optional hain.\nMisal: ${P()}adddrama Ertugrul Ghazi | https://example.com/ep1.mp4 | 720p | Turkish historical drama`);
    const link = parts[1] || '';
    if (link && !validDramaLink(link)) return reply('❌ Link http:// ya https:// se shuru hona chahiye (ya khali chhodo).');
    const list = load();
    list.push({ title, link, quality: parts[2] || '', detail: parts.slice(3).join(' | '), addedAt: Date.now() });
    try { save(list); } catch (e) { return reply(`⚠️ Save nahi hua: ${e.message}`); }
    return reply(`✅ Drama add ho gayi (#${list.length}): *${title}*`);
});

cmd({
    pattern: 'deldrama',
    alias: ['removedrama', 'dramadel'],
    desc: 'Drama delete karo (owner only)',
    use: '.deldrama <number>',
    category: 'drama',
    ownerOnly: true,
    react: '🗑️',
    filename: __filename
}, async (conn, mek, m, { q, reply }) => {
    const list = load();
    const n = parseInt(String(q || '').trim(), 10);
    if (!Number.isInteger(n) || n < 1 || n > list.length) return reply(`❌ Number do: ${P()}deldrama <number>\n${P()}drama se number dekh lo.`);
    const [gone] = list.splice(n - 1, 1);
    try { save(list); } catch (e) { return reply(`⚠️ Save nahi hua: ${e.message}`); }
    return reply(`🗑️ Delete ho gayi: *${gone.title}*`);
});
