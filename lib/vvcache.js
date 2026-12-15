// lib/vvcache.js — view-once media ko AATE HI download karke temp mein rakhta hai.
// Kyun: view-once par reply karne se WhatsApp media key / url hata deta hai, to .vv baad mein download nahi kar pata.
// Ab message aate hi (main.js se capture() chalta hai) media save ho jata hai, aur .vv usi se utha leta hai.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');

const DIR = path.join(process.env.VV_CACHE_DIR || os.tmpdir(), 'rizo-vv-cache');
const TTL_MS = (parseInt(process.env.VV_CACHE_HOURS, 10) || 6) * 3600 * 1000;   // kitni der rakhna
const MAX_ITEMS = parseInt(process.env.VV_CACHE_MAX, 10) || 40;                  // zyada se zyada kitne
const MAX_BYTES = (parseInt(process.env.VV_CACHE_MAX_MB, 10) || 40) * 1024 * 1024; // is se bada media skip

const VO_WRAPPERS = ['viewOnceMessageV2', 'viewOnceMessageV2Extension', 'viewOnceMessage'];
const store = new Map();   // key -> meta
const pending = new Map(); // key -> Promise (download chal raha ho to .vv intezar kare)
let downloader = null;     // test ke liye badla ja sakta hai

try { fs.mkdirSync(DIR, { recursive: true }); } catch (_) {}

const toBuf = (v) => {
    if (!v) return v;
    if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v);
    if (typeof v === 'string') return Buffer.from(v, 'base64');
    if (v.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data);
    if (typeof v === 'object') {
        const vals = Object.values(v);
        if (vals.length && vals.every(n => typeof n === 'number')) return Buffer.from(vals);
    }
    return v;
};
const fixMedia = (media) => {
    const out = { ...media };
    for (const k of ['mediaKey', 'fileSha256', 'fileEncSha256']) if (out[k]) out[k] = toBuf(out[k]);
    if (!out.url && out.directPath) out.url = 'https://mmg.whatsapp.net' + out.directPath;
    return out;
};

// raw message ko kholo: (inner, viewOnce) wapas
function unwrap(message) {
    let msg = message, viewOnce = false;
    for (let i = 0; i < 6 && msg; i++) {
        let inner = null;
        for (const k of VO_WRAPPERS) if (msg[k]?.message) { inner = msg[k].message; viewOnce = true; break; }
        if (!inner && msg.ephemeralMessage?.message) inner = msg.ephemeralMessage.message;
        if (!inner && msg.documentWithCaptionMessage?.message) inner = msg.documentWithCaptionMessage.message;
        if (!inner) break;
        msg = inner;
    }
    return { msg, viewOnce };
}

const botNum = (conn) => String((conn && conn.user && conn.user.id) || '').split('@')[0].split(':')[0];
const keyOf = (bot, id) => `${bot}:${id}`;

function drop(key) {
    const e = store.get(key);
    store.delete(key);
    if (e && e.file) fs.unlink(e.file, () => {});
}
function cleanup() {
    const now = Date.now();
    for (const [k, e] of store) if (now - e.ts > TTL_MS) drop(k);
    while (store.size > MAX_ITEMS) drop(store.keys().next().value);   // sab se purana pehle
}

async function fetchBuffer(conn, mek, type, media) {
    if (downloader) return downloader(conn, mek, type, media);
    const kind = type.replace('Message', '');
    let buffer;
    try {
        const stream = await downloadContentFromMessage(fixMedia(media), kind);
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        buffer = Buffer.concat(chunks);
    } catch (_) {}
    if (!buffer || !buffer.length) {
        const fake = { key: mek.key, message: { [type]: fixMedia(media) } };
        buffer = await downloadMediaMessage(fake, 'buffer', {}, { logger: console, reuploadRequest: conn.updateMediaMessage });
    }
    return buffer;
}

// main.js se har aane wale message par chalta hai. rawMessage = unwrap hone se PEHLE ka message.
function capture(conn, mek, rawMessage) {
    try {
        if (!mek || !mek.key || !rawMessage || mek.key.fromMe) return;
        if (String(mek.key.remoteJid || '').includes('status@broadcast')) return;
        const { msg, viewOnce } = unwrap(rawMessage);
        const type = msg && Object.keys(msg).find(k => /^(image|video|audio)Message$/.test(k));
        if (!type) return;
        const media = msg[type];
        if (!(viewOnce || media.viewOnce === true)) return;
        if (!media.mediaKey && !media.directPath && !media.url) return;
        const len = Number(media.fileLength && media.fileLength.low !== undefined ? media.fileLength.low : media.fileLength) || 0;
        if (len && len > MAX_BYTES) return;

        const bot = botNum(conn);
        const id = mek.key.id;
        const key = keyOf(bot, id);
        if (store.has(key) || pending.has(key)) return;

        const job = (async () => {
            const buffer = await fetchBuffer(conn, mek, type, media);
            if (!buffer || !buffer.length) throw new Error('empty');
            if (buffer.length > MAX_BYTES) return;
            const file = path.join(DIR, `${bot}_${String(id).replace(/[^\w-]/g, '')}.bin`);
            await fs.promises.mkdir(DIR, { recursive: true });
            await fs.promises.writeFile(file, buffer);
            store.set(key, {
                file, kind: type.replace('Message', ''), mimetype: media.mimetype || '',
                caption: media.caption || '', ptt: !!media.ptt, seconds: media.seconds || 0,
                chat: mek.key.remoteJid, sender: mek.key.participant || mek.key.remoteJid,
                pushName: mek.pushName || '', ts: Date.now()
            });
            cleanup();
            console.log('VV CACHE saved:', type, id);
        })().catch((e) => { console.log('VV CACHE fail:', e && e.message); })
            .finally(() => pending.delete(key));
        pending.set(key, job);
    } catch (e) { console.log('VV CACHE error:', e && e.message); }
}

// .vv yahan se uthata hai. Agar download abhi chal raha ho to poora hone tak ruk jata hai.
async function get(conn, id) {
    if (!id) return null;
    const key = keyOf(botNum(conn), id);
    if (pending.has(key)) await pending.get(key);
    const e = store.get(key);
    if (!e) return null;
    try {
        const buffer = await fs.promises.readFile(e.file);
        return { ...e, buffer };
    } catch (_) { drop(key); return null; }
}

function stats() { return { items: store.size, pending: pending.size, dir: DIR }; }
function _setDownloader(fn) { downloader = fn; }   // sirf test ke liye

setInterval(cleanup, 15 * 60 * 1000).unref();
module.exports = { capture, get, stats, unwrap, _setDownloader };
