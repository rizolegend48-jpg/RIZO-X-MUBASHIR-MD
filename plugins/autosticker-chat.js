// plugins/autosticker-chat.js
// Aap jo bhi (normal) message likhte ho us par RIZO MINI BOT ki 16 stickers me se ek sticker auto lag jata hai.
//   .autosticker on      -> har message par saari 16 stickers peeche peeche
//   .autosticker single  -> har message par sirf 1 sticker (keyword ke hisaab se, warna random)
//   .autosticker off     -> band
//   .autosticker         -> abhi ki setting
// Alias: .autostickers  .astick   (sirf owner)
//
// Smart: "good night" likho to Good Night sticker, "thanks" par Thank You, "bye" par Bye Bye...
// Koi keyword na mile to random sticker. Sirf aapke apne text messages par (commands par nahi).
// Setting data/autosticker.json mein save hoti hai.

const fs = require('fs');
const path = require('path');
const { cmd } = require('../rizoo');

const FILE = path.join(__dirname, '..', 'data', 'autosticker.json');
const COOLDOWN_MS = 4000;   // 'single' mode: ek chat me do stickers ke beech kam az kam itna gap (0 = har message par)
const PACK_GAP_MS = 700;    // 'pack' mode: do stickers ke beech gap (bohat kam karoge to WhatsApp spam samajh sakta hai)

function loadAll() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (_) { return {}; } }
function saveAll(all) {
    try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(all, null, 2)); return true; }
    catch (e) { console.error('[AUTOSTICKER] save failed:', e.message); return false; }
}
const botKey = (conn) => String((conn.user && conn.user.id) || 'default').split(':')[0].split('@')[0];
// mode: 'pack' (16 stickers) | 'single' (1 sticker) | 'off'
function getMode(conn) {
    const v = loadAll()[botKey(conn)];
    if (v === true || v === 'pack') return 'pack';
    if (v === 'single') return 'single';
    return 'off';
}
function setMode(conn, mode) { const all = loadAll(); all[botKey(conn)] = mode; return saveAll(all); }

// sticker number -> keywords (English + Roman Urdu). Upar wale pehle check hote hain.
const RULES = [
    [5,  ['sweet dreams', 'sweetdreams', 'dreams']],
    [7,  ['good night', 'goodnight', 'gn', 'shab bakhair', 'shabbakhair', 'night']],
    [2,  ['good evening', 'goodevening', 'evening', 'shaam']],
    [4,  ['love you', 'love u', 'luv u', 'i love', 'pyar', 'love']],
    [14, ['thank you', 'thanks', 'thank', 'thx', 'shukriya', 'shukria', 'jazakallah']],
    [16, ['bye', 'allah hafiz', 'khuda hafiz', 'alvida', 'take care', 'tc']],
    [15, ['dont disturb', "don't disturb", 'disturb', 'dnd']],
    [12, ['chup', 'shh', 'shhh', 'quiet', 'silent']],
    [13, ['no problem', 'koi masla nahi', 'koi baat nahi', 'np']],
    [10, ['music', 'song', 'gana', 'gaana', 'listening']],
    [3,  ['working', 'busy', 'kaam kar', 'work']],
    [11, ['online', 'aa gaya', 'aa gya', 'here']],
    [9,  ['perfect', 'great', 'zabardast', 'mast']],
    [8,  ['well done', 'shabash', 'shabaash', 'you rock', 'rock']],
    [6,  ['boss']],
    [1,  ['rizo', 'bot']]
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = RULES.map(([n, ks]) => [n, new RegExp('(^|[^a-z0-9])(' + ks.map(esc).join('|') + ')($|[^a-z0-9])', 'i')]);

// text se sticker number chuno (keyword na mile to null)
function pickNumber(text) {
    const t = String(text || '').toLowerCase();
    for (const [n, re] of COMPILED) if (re.test(t)) return n;
    return null;
}

const last = new Map();
const busy = new Set();   // jis chat me 16-sticker burst chal raha ho wahan naya burst shuru nahi hota
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// main.js aapke apne normal (non-command) text message par ise bulata hai
async function maybeAutoSticker(conn, mek, info = {}) {
    try {
        const mode = getMode(conn);
        if (mode === 'off') return;
        const from = mek.key.remoteJid || '';
        if (!from || from === 'status@broadcast' || from.endsWith('@newsletter') || from.endsWith('@broadcast')) return;
        // bot ke apne bheje hue messages (3EB0… / BAE5… ID) par nahi — warna loop ban sakta hai
        if (/^(3EB0|BAE5)/i.test(String(mek.key.id || ''))) return;
        // sirf text messages (sticker/image/reaction wagaira par nahi)
        if (info.type !== 'conversation' && info.type !== 'extendedTextMessage') return;
        const text = String(info.text || '').trim();
        if (!text) return;

        const { ITEMS, getStickerBuffer } = require('./rizo-stickers16');

        if (mode === 'pack') {
            if (busy.has(from)) return;           // pichla burst abhi chal raha hai
            busy.add(from);
            try {
                await sleep(400);
                for (const item of ITEMS) {
                    const buf = await getStickerBuffer(item);
                    await conn.sendMessage(from, { sticker: buf });
                    await sleep(PACK_GAP_MS);
                }
            } finally { busy.delete(from); }
            return;
        }

        // single mode
        if (COOLDOWN_MS > 0) {
            const now = Date.now();
            if (now - (last.get(from) || 0) < COOLDOWN_MS) return;
            last.set(from, now);
            if (last.size > 500) last.delete(last.keys().next().value);
        }
        const n = pickNumber(text);
        const item = (n && ITEMS.find(i => i.n === n)) || ITEMS[Math.floor(Math.random() * ITEMS.length)];
        const buf = await getStickerBuffer(item);
        await sleep(400 + Math.floor(Math.random() * 600));
        await conn.sendMessage(from, { sticker: buf }, { quoted: mek });
    } catch (e) {
        console.warn('[AUTOSTICKER]', e && e.message);
    }
}

cmd({
    pattern: 'autosticker',
    alias: ['autostickers', 'astick'],
    desc: 'Aapke har message par RIZO MINI BOT sticker auto lagna on/off',
    category: 'settings',
    use: '.autosticker on | off',
    filename: __filename
}, async (conn, mek, m, { args, isCreator, reply }) => {
    if (!isCreator) return reply('*YEH COMMAND SIRF BOT OWNER KE LIYE HAI 😎*');
    const a0 = String(args[0] || '').toLowerCase();
    if (a0 === 'on' || a0 === 'true' || a0 === 'pack') {
        return setMode(conn, 'pack')
            ? reply('✅ *AutoSticker ON*\nAb aapke har message par saari 16 stickers peeche peeche aayengi.\n\nSirf 1 sticker chahiye to: *.autosticker single*')
            : reply('❌ Setting save nahi hui.');
    }
    if (a0 === 'single' || a0 === 'one') {
        return setMode(conn, 'single')
            ? reply('✅ *AutoSticker: SINGLE*\nHar message par 1 sticker (good night, thanks, bye... par uske hisaab se, baaqi par random).')
            : reply('❌ Setting save nahi hui.');
    }
    if (a0 === 'off' || a0 === 'false') {
        return setMode(conn, 'off') ? reply('✅ *AutoSticker OFF*') : reply('❌ Setting save nahi hui.');
    }
    const mode = getMode(conn);
    const label = mode === 'pack' ? 'ON ✅ (16 stickers)' : mode === 'single' ? 'ON ✅ (1 sticker)' : 'OFF ❌';
    return reply(`*AUTOSTICKER:* ${label}\n\n\`.autosticker on\` — 16 stickers\n\`.autosticker single\` — 1 sticker\n\`.autosticker off\` — band`);
});

module.exports = { maybeAutoSticker, pickNumber };
