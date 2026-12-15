// plugins/movie.js — MOVIES category (local list + live info)
//   .movie                 -> categories + saved movies ki list
//   .movie <number>        -> saved movie ki detail
//   .movie <name>          -> saved list me search -> nahi mili to OMDb > TMDB > TVmaze > Kitsu > Wikipedia se live info
//   .movieinfo <name>      -> sirf info card (poster, rating, plot) — saved list nahi dekhta
//   .downloadmovie <no>    -> saved movie ko document bana ke bhejo
//   .addmovie Title | Link | Quality | Detail   (owner only)
//   .delmovie <number>                          (owner only)
//   .animesearch <name>    -> anime search (Kitsu, fail ho to Jikan)
//   .bollywood .hollywood .lollywood .south .animemovies .cartoonmovies .webseries .punjabimovies
//                          -> category folders (link lage to button, warna "jald add hoga");
//                             naam likho (.bollywood pathaan) to seedha info card
// Data: data/movies.json   (Railway par redeploy me mit sakta hai — volume ho to MOVIES_FILE env se path do)
// Optional keys (env): OMDB_KEY, TMDB_KEY (v3 key ya "ey..." v4 token). Bina keys ke TVmaze + Kitsu + Wikipedia chalte hain.
// Full movie YouTube se chahiye to .moviedl <naam> (plugins/moviedl.js) pehle se maujood hai.

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { cmd } = require('../rizoo');
const config = require('../config');

const FILE = process.env.MOVIES_FILE || path.join(__dirname, '..', 'data', 'movies.json');
const P = () => config.PREFIX || '.';
const OMDB_KEY = process.env.OMDB_KEY || '';
const TMDB_KEY = process.env.TMDB_KEY || '';
const MAX_TEXT = 3500;

// ───────────── local list (data/movies.json) ─────────────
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
function movieText(mv, i) {
    let t = `*${i + 1}. ${mv.title}*`;
    if (mv.quality) t += ` (${mv.quality})`;
    if (mv.detail) t += `\n${mv.detail}`;
    if (mv.link) t += `\n📥 ${mv.link}`;
    return t;
}
const validMovieLink = (link) => typeof link === 'string' && /^https?:\/\/\S+$/i.test(link.trim());

// ───────────── live info APIs ─────────────
const http = (url, opts = {}) => axios.get(url, { timeout: 15000, ...opts }).then(r => r.data);
const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const ok = (v) => (v && v !== 'N/A' ? String(v) : '');
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ').split(/\s+/).filter(w => w.length > 1);
// TVmaze / Kitsu fuzzy search kuch bhi wapas kar dete hain — sirf tab maano jab naam milta ho
const looksRight = (query, title) => {
    const q = words(query), t = words(title);
    if (!q.length || !t.length) return false;
    return q.every(w => t.includes(w)) || t.every(w => q.includes(w));
};

// 1) OMDb (key)
async function fromOmdb(query) {
    if (!OMDB_KEY) return null;
    const d = await http('https://www.omdbapi.com/', { params: { t: query, apikey: OMDB_KEY, plot: 'full' } });
    if (!d || d.Response === 'False') return null;
    return {
        source: 'OMDb', title: d.Title, year: ok(d.Year), rated: ok(d.Rated), runtime: ok(d.Runtime), genre: ok(d.Genre),
        director: ok(d.Director), actors: ok(d.Actors), rating: ok(d.imdbRating) ? `${d.imdbRating}/10 (IMDb)` : '',
        votes: ok(d.imdbVotes), plot: ok(d.Plot), poster: ok(d.Poster) || null, boxOffice: ok(d.BoxOffice)
    };
}

// 2) TMDB (key) — movie + series dono
const tmdbGet = (p, params = {}) => {
    const bearer = TMDB_KEY.startsWith('ey');
    return http(`https://api.themoviedb.org/3${p}`, {
        params: bearer ? params : { ...params, api_key: TMDB_KEY },
        headers: bearer ? { Authorization: `Bearer ${TMDB_KEY}` } : undefined
    });
};
async function fromTmdb(query) {
    if (!TMDB_KEY) return null;
    const s = await tmdbGet('/search/multi', { query, include_adult: false, language: 'en-US', page: 1 });
    const item = (s?.results || []).find(r => r.media_type === 'movie' || r.media_type === 'tv');
    if (!item) return null;
    const d = await tmdbGet(`/${item.media_type}/${item.id}`, { language: 'en-US' });
    if (!d) return null;
    return {
        source: 'TMDB', title: d.title || d.name, year: (d.release_date || d.first_air_date || '').slice(0, 4),
        runtime: d.runtime ? `${d.runtime} min` : (d.episode_run_time?.[0] ? `${d.episode_run_time[0]} min/ep` : ''),
        genre: (d.genres || []).map(g => g.name).join(', '), rating: d.vote_average ? `${Number(d.vote_average).toFixed(1)}/10 (TMDB)` : '',
        votes: d.vote_count ? String(d.vote_count) : '', plot: d.overview || '',
        poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null
    };
}

// 3) TVmaze (free) — series
async function fromTvmaze(query) {
    const d = await http('https://api.tvmaze.com/singlesearch/shows', { params: { q: query } });
    if (!d || !d.name || !looksRight(query, d.name)) return null;
    return {
        source: 'TVmaze', title: d.name, year: (d.premiered || '').slice(0, 4), runtime: d.averageRuntime ? `${d.averageRuntime} min/ep` : '',
        genre: (d.genres || []).join(', '), rating: d.rating?.average ? `${d.rating.average}/10` : '', plot: strip(d.summary),
        poster: d.image?.original || d.image?.medium || null, status: d.status || '', network: d.network?.name || d.webChannel?.name || ''
    };
}

// 4) Kitsu (free) — anime movies / series
async function fromKitsu(query) {
    const d = await http('https://kitsu.io/api/edge/anime', { params: { 'filter[text]': query, 'page[limit]': 1 } });
    const a = d?.data?.[0]?.attributes;
    if (!a) return null;
    const title = a.canonicalTitle || a.titles?.en || '';
    if (!looksRight(query, title) && !looksRight(query, a.titles?.en || '')) return null;
    return {
        source: 'Kitsu', title, year: (a.startDate || '').slice(0, 4), genre: 'Anime',
        rating: a.averageRating ? `${(a.averageRating / 10).toFixed(1)}/10` : '',
        runtime: a.episodeCount ? `${a.episodeCount} episodes` : '', status: a.status || '',
        plot: a.synopsis ? a.synopsis.slice(0, 700) : '', poster: a.posterImage?.original || null
    };
}

// 5) Wikipedia (free) — aakhri raasta
async function wikiPage(title) {
    const d = await http(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`).catch(() => null);
    if (!d || !d.title || !d.extract || d.type === 'disambiguation') return null;
    return { source: 'Wikipedia', title: d.title, plot: d.extract, poster: d.thumbnail?.source || null };
}
async function fromWiki(query) {
    for (const t of [query, `${query} (film)`, `${query} (TV series)`]) {
        const r = await wikiPage(t);
        if (r) return r;
    }
    return null;
}

async function fetchMovieInfo(query) {
    const chain = [['OMDb', fromOmdb], ['TMDB', fromTmdb], ['TVmaze', fromTvmaze], ['Kitsu', fromKitsu], ['Wikipedia', fromWiki]];
    for (const [name, fn] of chain) {
        try {
            const r = await fn(query);
            if (r) return r;
        } catch (e) { console.log(`[movie] ${name} fail:`, e.message); }
    }
    return null;
}

function formatCard(d) {
    const plot = d.plot ? (d.plot.length > 900 ? d.plot.slice(0, 900) + '...' : d.plot) : '';
    const lines = [
        `🎬 *${d.title}*${d.year ? ` (${d.year})` : ''}`,
        '',
        d.rated ? `🔞 Rated: ${d.rated}` : '',
        d.runtime ? `⏱️ Runtime: ${d.runtime}` : '',
        d.status ? `📡 Status: ${d.status}` : '',
        d.network ? `📺 Network: ${d.network}` : '',
        d.genre ? `🎭 Genre: ${d.genre}` : '',
        d.rating ? `⭐ Rating: ${d.rating}${d.votes ? ` (${d.votes} votes)` : ''}` : '',
        d.director ? `🎬 Director: ${d.director}` : '',
        d.actors ? `🎭 Cast: ${d.actors}` : '',
        d.boxOffice ? `💰 Box Office: ${d.boxOffice}` : '',
        plot ? `\n📝 *Plot:*\n${plot}` : ''
    ].filter(x => x !== '');
    let text = lines.join('\n') + `\n\n🔌 _Source: ${d.source}_`;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + '...';
    return text;
}

// info search + send (poster ke saath)
async function sendInfo(conn, mek, from, name, reply, note) {
    const wait = await conn.sendMessage(from, { text: `🔎 *"${name}"* ${note || 'search ho rahi hai'}...\n⏳ Please wait` }, { quoted: mek }).catch(() => null);
    const del = () => (wait?.key ? conn.sendMessage(from, { delete: wait.key }).catch(() => {}) : null);
    const r = await fetchMovieInfo(name);
    if (!r) {
        await del();
        return reply(`❌ "${name}" nahi mili.\n\n💡 Poora / English naam try karo.\n✍️ Owner ${P()}addmovie se khud bhi add kar sakta hai.`);
    }
    const text = formatCard(r);
    if (r.poster) {
        try {
            const img = await axios.get(r.poster, { responseType: 'arraybuffer', timeout: 30000 });
            await conn.sendMessage(from, { image: Buffer.from(img.data), caption: text }, { quoted: mek });
            return del();
        } catch (_) { /* poster fail -> text */ }
    }
    await del();
    return conn.sendMessage(from, { text }, { quoted: mek });
}

async function sendMovieFile(conn, from, mek, movie, reply) {
    const link = String(movie.link || '').trim();
    if (!validMovieLink(link)) return reply('❌ Is movie ka valid direct download link available nahi hai.');
    try {
        await conn.sendMessage(from, {
            document: { url: link },
            fileName: `${String(movie.title || 'movie').replace(/[\\/:*?"<>|]/g, '_')}.mp4`,
            mimetype: 'video/mp4',
            caption: `🎬 *${movie.title || 'Movie'}*${movie.quality ? `\nQuality: ${movie.quality}` : ''}`
        }, { quoted: mek });
    } catch (e) {
        return reply(`⚠️ Download send nahi ho saka. Link direct/public hona chahiye.\n${e.message}`);
    }
}

// ───────────── built-in category commands ─────────────
// Note: purani commands (.anime, .cartoon, .punjabi, .series) se na takrayen isliye in folders ke naam alag hain.
const PLACEHOLDER = 'MOVIE_LINK_YAHAN';
const BUILTIN = [
    { pattern: 'bollywood',     alias: ['bolly', 'hindi'],                    title: 'Bollywood Movies',      link: PLACEHOLDER },
    { pattern: 'hollywood',     alias: ['holly', 'english'],                  title: 'Hollywood Movies',      link: PLACEHOLDER },
    { pattern: 'lollywood',     alias: ['pakistanimovies', 'paki'],           title: 'Pakistani Movies',      link: PLACEHOLDER },
    { pattern: 'south',         alias: ['southmovies', 'tollywood'],          title: 'South Indian Movies',   link: PLACEHOLDER },
    { pattern: 'animemovies',   alias: ['animemovie'],                        title: 'Anime Movies',          link: PLACEHOLDER },
    { pattern: 'cartoonmovies', alias: ['kidsmovies', 'kids'],                title: 'Cartoon / Kids Movies', link: PLACEHOLDER },
    { pattern: 'webseries',     alias: ['webshow'],                           title: 'Web Series',            link: PLACEHOLDER },
    { pattern: 'punjabimovies', alias: ['punjabimovie'],                      title: 'Punjabi Movies',        link: PLACEHOLDER }
];
const hasLink = (c) => c.link && c.link !== PLACEHOLDER && /^https?:\/\//i.test(c.link);

for (const c of BUILTIN) {
    cmd({
        pattern: c.pattern, alias: c.alias, desc: `${c.title} folder (naam likho to info)`, use: `.${c.pattern} [naam]`,
        category: 'movies', react: '🎬', filename: __filename
    }, async (conn, mek, m, { from, q, reply }) => {
        const name = String(q || '').trim();
        if (name) return sendInfo(conn, mek, from, name, reply);
        if (!hasLink(c)) return reply(`🎬 *${c.title}*\n\n⏳ Link jald add hoga.\n\n💡 Kisi movie ki info: ${P()}${c.pattern} <naam>`);
        const text = `🎬 *${c.title}*\n\n📥 Download:\n${c.link}`;
        try {
            const cm = require('./carousel-menu');
            if (await cm.sendButtons(conn, from, mek, text, [cm.urlButton('📥 Download', c.link)])) return;
        } catch (_) {}
        return conn.sendMessage(from, { text }, { quoted: mek });
    });
}

// ───────────── .movie ─────────────
cmd({
    pattern: 'movie',
    alias: ['movies', 'movielist', 'film', 'imdb', 'movinfo'],
    desc: 'Movies ki list / search / live info (OMDb, TMDB, TVmaze, Kitsu, Wikipedia)',
    use: '.movie  |  .movie 1  |  .movie inception',
    category: 'movies',
    react: '🎬',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    const list = load();
    const raw = String(q || '').trim();

    // .movie <number> -> saved movie ki detail
    if (/^\d+$/.test(raw)) {
        const n = parseInt(raw, 10);
        if (n >= 1 && n <= list.length) {
            return conn.sendMessage(from, { text: `🎬 *MOVIE*\n\n${movieText(list[n - 1], n - 1)}\n\n📥 Download ke liye: ${P()}downloadmovie ${n}` }, { quoted: mek });
        }
        return reply(`❌ Movie #${n} nahi mili.\n${P()}movie se list dekho.`);
    }

    // .movie <name> -> pehle saved list, phir live APIs
    if (raw) {
        const query = raw.toLowerCase();
        const matches = list.map((mv, i) => ({ mv, i })).filter(({ mv }) =>
            String(mv.title || '').toLowerCase().includes(query) ||
            String(mv.detail || '').toLowerCase().includes(query) ||
            String(mv.quality || '').toLowerCase().includes(query));
        if (matches.length === 1) return sendMovieFile(conn, from, mek, matches[0].mv, reply);
        if (matches.length > 1) {
            const rows = matches.map(({ mv, i }) => `*${i + 1}.* ${mv.title || 'Untitled'}${mv.quality ? ` (${mv.quality})` : ''}`).join('\n');
            return conn.sendMessage(from, { text: `🔎 *Multiple movies found: "${raw}"*\n\n${rows}\n\n_Download ke liye:_ ${P()}movie <number> ya exact naam likho.` }, { quoted: mek });
        }
        return sendInfo(conn, mek, from, raw, reply, 'saved list me nahi mili, APIs se live search');
    }

    // .movie -> poori list
    let text = `🎬 *MOVIES*\n\n` + BUILTIN.map(c => `➤ ${P()}${c.pattern}  — ${c.title}`).join('\n');
    if (list.length) {
        const rows = list.map((mv, i) => `*${i + 1}.* ${mv.title || 'Untitled'}${mv.quality ? ` (${mv.quality})` : ''}${mv.link ? `\n   📥 ${mv.link}` : ''}`).join('\n\n');
        text += `\n\n➕ *Saved Movies* (${list.length})\n\n${rows}`;
    }
    text += `\n\n_Detail:_ ${P()}movie <number>  |  _Info/Search:_ ${P()}movie <name>  |  _Anime:_ ${P()}animesearch <name>  |  _Full movie:_ ${P()}moviedl <name>`;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + '\n...';
    return conn.sendMessage(from, { text }, { quoted: mek });
});

cmd({
    pattern: 'movieinfo',
    alias: ['filminfo'],
    desc: 'Movie / series ki info (poster, rating, plot)',
    use: '.movieinfo inception',
    category: 'movies',
    react: '🎞️',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    const name = String(q || '').trim();
    if (!name) return reply(`❌ Naam do: ${P()}movieinfo <movie ya series>`);
    return sendInfo(conn, mek, from, name, reply);
});

// ───────────── .animesearch (Kitsu, fail ho to Jikan) ─────────────
cmd({
    pattern: 'animesearch',
    alias: ['anisearch', 'animeinfo', 'animestatus'],
    desc: 'Anime search karo (Kitsu + Jikan)',
    use: '.animesearch naruto',
    category: 'anime',
    react: '🍥',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    const name = String(q || '').trim();
    if (!name) return reply(`❌ Naam do: ${P()}animesearch <anime name>`);
    let card = null, poster = null;
    try {
        const d = await http('https://kitsu.io/api/edge/anime', { params: { 'filter[text]': name, 'page[limit]': 3 } });
        const a = d?.data?.[0]?.attributes;
        if (a) {
            let t = `🍥 *${a.canonicalTitle}*\n\n`;
            if (a.averageRating) t += `⭐ Rating: ${(a.averageRating / 10).toFixed(1)}/10\n`;
            if (a.startDate) t += `📅 Start: ${a.startDate}\n`;
            if (a.episodeCount) t += `📺 Episodes: ${a.episodeCount}\n`;
            if (a.status) t += `📶 Status: ${a.status}\n`;
            t += `\n📝 ${a.synopsis ? a.synopsis.slice(0, 600) + '…' : 'N/A'}\n\n🔌 _Source: Kitsu_`;
            card = t; poster = a.posterImage?.original || null;
        }
    } catch (e) { console.log('[animesearch] Kitsu fail:', e.message); }
    if (!card) {
        try {
            const r = await http('https://api.jikan.moe/v4/anime', { params: { q: name, limit: 3 } });
            const rows = (r?.data || []).map((a, i) => `${i + 1}. *${a.title}*\n   ⭐ ${a.score || 'N/A'} | 📺 ${a.episodes || '?'} eps | 📅 ${a.year || '?'}`);
            if (rows.length) card = `🍥 *ANIME SEARCH: ${name}*\n\n${rows.join('\n\n')}\n\n🔌 _Source: Jikan_`;
        } catch (e) { console.log('[animesearch] Jikan fail:', e.message); }
    }
    if (!card) return reply(`❌ "${name}" se koi anime nahi mila.`);
    if (poster) {
        try {
            const img = await axios.get(poster, { responseType: 'arraybuffer', timeout: 30000 });
            return conn.sendMessage(from, { image: Buffer.from(img.data), caption: card }, { quoted: mek });
        } catch (_) {}
    }
    return conn.sendMessage(from, { text: card }, { quoted: mek });
});

// ───────────── download / add / delete ─────────────
cmd({
    pattern: 'downloadmovie',
    alias: ['dlmovie', 'getmovie'],
    desc: 'Saved movie ko WhatsApp document ke taur par bhejo',
    use: '.downloadmovie <number>',
    category: 'movies',
    react: '📥',
    filename: __filename
}, async (conn, mek, m, { q, reply, from }) => {
    const list = load();
    const n = parseInt(String(q || '').trim(), 10);
    if (!Number.isInteger(n) || n < 1 || n > list.length) return reply(`❌ Number do: ${P()}downloadmovie <number>\n${P()}movie se number dekho.`);
    return sendMovieFile(conn, from, mek, list[n - 1], reply);
});

cmd({
    pattern: 'addmovie',
    alias: ['movieadd', 'newmovie'],
    desc: 'Nayi movie add karo (owner only)',
    use: '.addmovie Title | Link | Quality | Detail',
    category: 'movies',
    ownerOnly: true,
    react: '➕',
    filename: __filename
}, async (conn, mek, m, { q, reply }) => {
    const parts = String(q || '').split('|').map(s => s.trim());
    const title = parts[0];
    if (!title) return reply(`❌ Format: ${P()}addmovie Title | Link | Quality | Detail\nLink, Quality aur Detail optional hain.\nMisal: ${P()}addmovie Avengers Endgame | https://example.com/movie.mp4 | 1080p | Marvel Studios, 2019`);
    const link = parts[1] || '';
    if (link && !validMovieLink(link)) return reply('❌ Link http:// ya https:// se shuru hona chahiye (ya khali chhodo).');
    const list = load();
    list.push({ title, link, quality: parts[2] || '', detail: parts.slice(3).join(' | '), addedAt: Date.now() });
    try { save(list); } catch (e) { return reply(`⚠️ Save nahi hua: ${e.message}`); }
    return reply(`✅ Movie add ho gayi (#${list.length}): *${title}*`);
});

cmd({
    pattern: 'delmovie',
    alias: ['removemovie', 'moviedel'],
    desc: 'Movie delete karo (owner only)',
    use: '.delmovie <number>',
    category: 'movies',
    ownerOnly: true,
    react: '🗑️',
    filename: __filename
}, async (conn, mek, m, { q, reply }) => {
    const list = load();
    const n = parseInt(String(q || '').trim(), 10);
    if (!Number.isInteger(n) || n < 1 || n > list.length) return reply(`❌ Number do: ${P()}delmovie <number>\n${P()}movie se number dekh lo.`);
    const [gone] = list.splice(n - 1, 1);
    try { save(list); } catch (e) { return reply(`⚠️ Save nahi hua: ${e.message}`); }
    return reply(`🗑️ Delete ho gayi: *${gone.title}*`);
});
