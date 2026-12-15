// lib/botpic.js — per-session bot picture (menu / alive / connected message)
// Stored in data/botpics/<session-number>.jpg, falls back to config.IMAGE_PATH.

const fs = require('fs');
const path = require('path');
const config = require('../config');

const DIR = path.join(__dirname, '..', 'data', 'botpics');
const numberOf = conn => String(conn?.user?.id || '').split(':')[0].split('@')[0];
const fileFor = conn => path.join(DIR, numberOf(conn) + '.jpg');

// ---- SPEED FIX: remote image (postimg) har baar download hoti thi -> ab ek baar download karke memory me cache ----
const remoteCache = new Map();
const pending = new Set();
function getCachedImage(url) {
    if (!/^https?:\/\//i.test(String(url || ''))) return null;
    if (remoteCache.has(url)) return remoteCache.get(url);
    if (!pending.has(url)) {
        pending.add(url);
        require('axios').get(url, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: 15 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' } })
            .then(r => { if (/^image\//i.test(String(r.headers['content-type'] || ''))) remoteCache.set(url, Buffer.from(r.data)); })
            .catch(() => {})
            .finally(() => pending.delete(url));
    }
    return null;   // pehli baar: abhi download ho rahi hai, is baar purana tareeqa (url) chalega
}

// use as: { image: getBotPic(conn), caption }  -> hamesha Buffer (WhatsApp par camera icon nahi aata)
const LOCAL_DEFAULT = path.join(__dirname, '..', 'assets', 'rizo-md.jpg');
function readBuf(p) { try { return fs.readFileSync(p); } catch (_) { return null; } }
function getBotPic(conn) {
    try {
        const f = fileFor(conn);
        if (numberOf(conn) && fs.existsSync(f)) { const b = readBuf(f); if (b) return b; }
    } catch (_) {}
    const remote = getCachedImage(config.IMAGE_PATH);          // sirf valid image cache hoti hai
    if (remote) return remote;
    if (!/^https?:\/\//i.test(String(config.IMAGE_PATH || ''))) { const b = readBuf(config.IMAGE_PATH); if (b) return b; }
    return readBuf(LOCAL_DEFAULT) || { url: config.IMAGE_PATH };
}

// ---- MENU IMAGE: ab menu par sirf ek image aati hai (allmenu.js wali wahi) ----
// Env MENU_IMAGES (comma se alag links) se badal sakte ho. Khali list = purani bot picture.
const MENU_IMAGES = String(process.env.MENU_IMAGES || '').split(',').map(x => x.trim()).filter(Boolean);
if (!MENU_IMAGES.length) MENU_IMAGES.push(
    path.join(__dirname, '..', 'assets', 'rizo-md.jpg')
);
let lastMenuIdx = -1;
// -> { pic, key }   pic = { image: pic } me use karo; key = cache ke liye pehchan
function hasOwnPic(conn) { try { return !!numberOf(conn) && fs.existsSync(fileFor(conn)); } catch (_) { return false; } }
function getMenuPic(conn) {
    if (hasOwnPic(conn)) return { pic: { url: fileFor(conn) }, key: 'own:' + numberOf(conn) };   // user ki apni image menu par
    if (!MENU_IMAGES.length) return { pic: getBotPic(conn), key: 'botpic' };
    let i = Math.floor(Math.random() * MENU_IMAGES.length);
    if (MENU_IMAGES.length > 1 && i === lastMenuIdx) i = (i + 1) % MENU_IMAGES.length;   // lagatar ek hi image na aaye
    lastMenuIdx = i;
    const url = MENU_IMAGES[i];
    if (!/^https?:\/\//i.test(url)) { const b = readBuf(url); if (b) return { pic: b, key: url }; }
    return { pic: getCachedImage(url) || { url }, key: url };
}
MENU_IMAGES.forEach(u => { try { getCachedImage(u); } catch (_) {} });   // pehle se download shuru (speed)

async function setBotPicFromBuffer(conn, buffer) {
    fs.mkdirSync(DIR, { recursive: true });
    let out = buffer;
    try {
        out = await require('sharp')(buffer).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    } catch (_) { /* keep original bytes */ }
    fs.writeFileSync(fileFor(conn), out);
    return fileFor(conn);
}

async function setBotPicForNumber(number, buffer) {
    return setBotPicFromBuffer({ user: { id: String(number) + '@s.whatsapp.net' } }, buffer);
}

async function setBotPicFromUrl(conn, url) {
    const axios = require('axios');
    const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000, maxContentLength: 15 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' } });
    const ct = String(r.headers['content-type'] || '');
    if (!/^image\//i.test(ct)) throw new Error('link image nahi hai');
    return setBotPicFromBuffer(conn, Buffer.from(r.data));
}

function resetBotPic(conn) {
    try { fs.rmSync(fileFor(conn), { force: true }); } catch (_) {}
}

getCachedImage(config.IMAGE_PATH);   // startup par hi warm

module.exports = { hasOwnPic, getBotPic, getMenuPic, getCachedImage, setBotPicFromBuffer, setBotPicForNumber, setBotPicFromUrl, resetBotPic };
