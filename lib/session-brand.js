// lib/session-brand.js — "apna naam, apni image, apni settings" for every paired user.
// Flow: pair site -> /code?settings=JSON -> queueBrand() (memory, not applied yet)
//       -> user enters pair code -> connection 'open' -> applyPendingBrand() saves it for THAT number only.
// So nobody can change the look of a number they do not really own.
const dns = require('dns').promises;
const net = require('net');
const axios = require('axios');
const { sessionStore } = require('./session-ctx');

const MODES = ['public', 'private', 'groups', 'inbox'];
const FEATURE_KEYS = ['antibadword','antilink','antifake','antispam','autowelcome','autogoodbye','anticall','antidelete',
    'autoreact','autochreact','autoread','autoview','autolike','autosave','autoreply'];
// site switch -> existing per-number config key (these already work per session in main.js)
const FEATURE_TO_CFG = { anticall: 'ANTI_CALL', autoread: 'READ_MESSAGE', autoview: 'AUTO_VIEW_STATUS', autolike: 'AUTO_LIKE_STATUS', autoreply: 'AUTO_STATUS_REPLY' };

const pending = new Map();   // number -> { settings, at }
const PENDING_TTL = 15 * 60 * 1000;

const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[*_~`]/g, '').trim().slice(0, max);

// user ka apna WhatsApp channel link: sirf https://whatsapp.com/channel/<code> (kuch aur nahi)
function cleanChannel(v) {
    try {
        const u = new URL(String(v || '').trim());
        if (u.protocol !== 'https:' || !/^(www\.)?whatsapp\.com$/i.test(u.hostname)) return '';
        const m = u.pathname.match(/^\/channel\/([A-Za-z0-9_-]{10,60})\/?$/);
        return m ? `https://whatsapp.com/channel/${m[1]}` : '';
    } catch (_) { return ''; }
}

function sanitizeSettings(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const s = {
        name: clean(raw.name, 30),
        prefix: String(raw.prefix || '.').replace(/\s/g, '').slice(0, 3) || '.',
        mode: MODES.includes(String(raw.mode)) ? String(raw.mode) : 'public',
        emoji: clean(raw.emoji, 8) || '❤️',
        image: '',
        music: '',
        footer: clean(raw.footer, 60),
        channel: cleanChannel(raw.channel),
        features: {}
    };
    const okUrl = (v) => { try { const u = new URL(String(v || '')); return /^https?:$/.test(u.protocol) ? u.toString().slice(0, 500) : ''; } catch (_) { return ''; } };
    s.image = okUrl(raw.image); s.music = okUrl(raw.music);
    for (const k of FEATURE_KEYS) s.features[k] = !!(raw.features && raw.features[k]);
    return s;
}

function queueBrand(number, settings) {
    if (!settings) return;
    pending.set(String(number), { settings, at: Date.now() });
    if (pending.size > 500) for (const [k, v] of pending) if (Date.now() - v.at > PENDING_TTL) pending.delete(k);
}

// ---------- image download (SSRF-safe) ----------
function isPrivateIp(ip) {
    if (net.isIPv6(ip)) return /^(::1|fc|fd|fe80|::ffff:(10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168))/i.test(ip) || ip === '::';
    const p = ip.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
        (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
}
async function downloadMedia(url, kind, maxBytes) {
    const u = new URL(url);
    const addrs = await dns.lookup(u.hostname, { all: true });
    if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) throw new Error('blocked host');
    const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000, maxRedirects: 0, maxContentLength: maxBytes, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const ct = String(r.headers['content-type'] || '');
    const ok = kind === 'image' ? /^image\//i.test(ct) : (/^audio\/|ogg|mpeg/i.test(ct) || (/octet-stream/i.test(ct) && /\.(mp3|ogg|opus|wav|m4a)(\?|$)/i.test(url)));
    if (!ok) throw new Error('not ' + kind);
    return Buffer.from(r.data);
}

async function applyPendingBrand(number) {
    const n = String(number);
    const p = pending.get(n);
    if (!p) return false;
    pending.delete(n);
    if (Date.now() - p.at > PENDING_TTL) return false;
    const db = require('./database');
    const s = p.settings;
    let cur = {};
    try { const c = await db.getUserConfigFromMongoDB(n); cur = (c && c.toObject ? c.toObject() : { ...c }) || {}; } catch (_) {}
    const cfg = { ...cur, BRAND_SET: 'true', BRAND_NAME: s.name, BRAND_PREFIX: s.prefix, BRAND_MODE: s.mode, BRAND_IMAGE: s.image, BRAND_MUSIC: s.music, BRAND_FOOTER: s.footer, BRAND_CHANNEL: s.channel, FEATURES: s.features, AUTO_LIKE_EMOJI: [s.emoji] };
    for (const [k, key] of Object.entries(FEATURE_TO_CFG)) cfg[key] = s.features[k] ? 'true' : 'false';
    await db.updateUserConfigInMongoDB(n, cfg);
    if (s.image) {
        try { await require('./botpic').setBotPicForNumber(n, await downloadMedia(s.image, 'image', 8 * 1024 * 1024)); }
        catch (e) { console.log('[brand] image skipped for', n, '-', e.message); }
    }
    if (s.music) {
        try { await require('./menuvoice').setUserMenuVoice(n, await downloadMedia(s.music, 'audio', 10 * 1024 * 1024)); }
        catch (e) { console.log('[brand] music skipped for', n, '-', e.message); }
    }
    return true;
}

// ---------- overrides used by config.js (Proxy) ----------
const FANCY = (t) => String(t);
function overridesFrom(userConfig, conn) {
    const c = userConfig || {};
    if (String(c.BRAND_SET) !== 'true') return {};
    const o = { __BRANDED: true };
    const name = clean(c.BRAND_NAME, 30);
    if (name) {
        const owner = clean(conn && conn.user && conn.user.name, 30) || name;
        Object.assign(o, { BOT_NAME: name, OWNER_NAME: owner, BOT_FOOTER: `𝐏𝐨𝐰𝐞𝐫𝐝 𝐁𝐲 ${name}`,
            FOOTER_POWERED_S: `𝐏𝐨𝐰𝐞𝐫𝐝 𝐁𝐲 ${name}`, FOOTER_DOWNLOADED_S: `𝐃𝐨𝐰𝐧𝐥𝐨𝐚𝐝𝐞𝐝 𝐁𝐲 ${name}`, __OWNER_TXT: owner, __NAME_TXT: name });
    }
    const foot = clean(c.BRAND_FOOTER, 60);   // user ka apna footer: naam wale footer se upar
    if (foot) Object.assign(o, { BOT_FOOTER: foot, FOOTER_POWERED_S: foot, FOOTER_DOWNLOADED_S: foot });
    const ch = cleanChannel(c.BRAND_CHANNEL);   // "View Channel" button isi user ke channel par jayega
    if (ch) o.CHANNEL_LINK = ch;
    if (c.BRAND_PREFIX) o.PREFIX = String(c.BRAND_PREFIX);
    if (MODES.includes(String(c.BRAND_MODE))) { o.WORK_TYPE = c.BRAND_MODE; o.MODE = c.BRAND_MODE; }
    return o;
}

// Replace the default RIZO names in outgoing text with this user's name.
let DEFAULTS = null;
function defaults() {
    if (DEFAULTS) return DEFAULTS;
    const A = require('../rizo');
    const brand = [A.SERVICE_NAME, A.BOT_NAME, A.STICKER_AUTHOR, A.FAKE_CONTACT.OFFICIAL_NAME, A.FAKE_CONTACT.DISPLAY_NAME, A.FRAME.DEFAULT_TITLE,
        '𝗥𝗜𝗭𝗢 𝗧𝗘𝗖𝗛 𝗠𝗗', '𝗥𝗜𝗭𝗢-𝐓𝐄𝐂𝐇', '𝐑𝐈𝐙𝐎-𝐓𝐄𝐂𝐇', '𝗥𝗜𝗭𝗢-𝗠𝗗', 'RIZO-MD', 'RIZO Mini Bot', 'RIZO-TECH'];
    const owner = [A.OWNER_NAME, A.CONNECTED.OWNER_FALLBACK, A.FAKE_CONTACT.VCARD_NAME];
    DEFAULTS = { brand: [...new Set(brand)].sort((a, b) => b.length - a.length), owner: [...new Set(owner)].sort((a, b) => b.length - a.length) };
    return DEFAULTS;
}
function rebrand(text, o) {
    if (typeof text !== 'string' || !o || !o.__NAME_TXT) return text;
    const d = defaults();
    for (const t of d.owner) if (t) text = text.split(t).join(o.__OWNER_TXT);
    for (const t of d.brand) if (t) text = text.split(t).join(o.__NAME_TXT);
    return text;
}
function rebrandContent(content, o) {
    if (!content || typeof content !== 'object' || !o || !o.__NAME_TXT) return content;
    const out = { ...content };
    for (const k of ['text', 'caption', 'footer', 'title']) if (typeof out[k] === 'string') out[k] = rebrand(out[k], o);
    return out;
}

async function brandOverrides(number, conn) {
    const db = require('./database');
    let uc = {};
    try { uc = await db.getUserConfigFromMongoDB(String(number)); } catch (_) {}
    const o = overridesFrom(uc, conn);
    // owner uses ".mode" / prefix change commands -> persist into this number's config
    o.__persist = (key, val) => {
        const map = { WORK_TYPE: 'BRAND_MODE', MODE: 'BRAND_MODE', PREFIX: 'BRAND_PREFIX' };
        if (!map[key]) return;
        (async () => { const c = await db.getUserConfigFromMongoDB(String(number)); const cur = c && c.toObject ? c.toObject() : { ...c }; await db.updateUserConfigInMongoDB(String(number), { ...cur, BRAND_SET: 'true', [map[key]]: String(val) }); })().catch(() => {});
    };
    return o;
}
async function withBrand(number, conn, fn) {
    const o = await brandOverrides(number, conn);
    return sessionStore.run(o, fn);
}

module.exports = { cleanChannel, downloadMedia, sanitizeSettings, queueBrand, applyPendingBrand, brandOverrides, withBrand, rebrand, rebrandContent, FEATURE_KEYS };
