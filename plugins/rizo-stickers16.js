// plugins/rizo-stickers16.js — RIZO MINI BOT 16 STICKER PACK
//   .mstickers            -> saari 16 stickers ek ek karke bhejta hai
//   .msticker             -> list dikhata hai
//   .msticker <1-16>      -> number se sticker   (e.g. .msticker 4)
//   .msticker <naam>      -> naam se sticker     (e.g. .msticker love, .msticker boss)
//
// Images: assets/stickers/rizo-16/*.png (512x512, transparent corners)

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { cmd } = require('../rizoo');
const config = require('../config');

const DIR = path.join(__dirname, '..', 'assets', 'stickers', 'rizo-16');
const PACK = config.BOT_NAME || 'RIZO MINI BOT';
const AUTHOR = 'RIZO MINI BOT';

const ITEMS = [
    { n: 1,  file: '01_RIZO_MINI_BOT.png',     title: 'Rizo Mini Bot',    keys: ['bot', 'rizo', 'mini', 'logo'] },
    { n: 2,  file: '02_GOOD_EVENING.png',      title: 'Good Evening',     keys: ['evening', 'goodevening', 'shaam'] },
    { n: 3,  file: '03_WORKING.png',           title: 'Working',          keys: ['working', 'work', 'busy'] },
    { n: 4,  file: '04_LOVE_YOU.png',          title: 'Love You',         keys: ['love', 'loveyou', 'pyar'] },
    { n: 5,  file: '05_SWEET_DREAMS.png',      title: 'Sweet Dreams',     keys: ['dreams', 'sweet', 'sweetdreams'] },
    { n: 6,  file: '06_BOSS_MODE.png',         title: 'Boss Mode',        keys: ['boss', 'bossmode'] },
    { n: 7,  file: '07_GOOD_NIGHT.png',        title: 'Good Night',       keys: ['night', 'goodnight', 'raat'] },
    { n: 8,  file: '08_YOU_ROCK.png',          title: 'You Rock',         keys: ['rock', 'yourock'] },
    { n: 9,  file: '09_PERFECT.png',           title: 'Perfect',          keys: ['perfect'] },
    { n: 10, file: '10_LISTENING_MUSIC.png',   title: 'Listening Music',  keys: ['music', 'listening', 'song'] },
    { n: 11, file: '11_ONLINE.png',            title: 'Online',           keys: ['online'] },
    { n: 12, file: '12_QUIET.png',             title: 'Quiet',            keys: ['quiet', 'shh', 'chup'] },
    { n: 13, file: '13_NO_PROBLEM.png',        title: 'No Problem',       keys: ['noproblem', 'problem', 'np'] },
    { n: 14, file: '14_THANK_YOU.png',         title: 'Thank You',        keys: ['thank', 'thanks', 'thankyou', 'shukriya'] },
    { n: 15, file: '15_DONT_DISTURB.png',      title: "Don't Disturb",    keys: ['disturb', 'dnd', 'dontdisturb'] },
    { n: 16, file: '16_BYE_BYE.png',           title: 'Bye Bye',          keys: ['bye', 'byebye', 'alvida'] }
];

function find(q) {
    const s = String(q || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!s) return null;
    if (/^\d+$/.test(s)) return ITEMS.find(i => i.n === Number(s)) || null;
    return ITEMS.find(i => i.keys.includes(s)) || ITEMS.find(i => i.keys.some(k => k.startsWith(s) || s.startsWith(k))) || null;
}

const bufCache = new Map(); // webp ek baar banao, baar baar use karo
async function getStickerBuffer(item) {
    if (bufCache.has(item.file)) return bufCache.get(item.file);
    const full = path.join(DIR, item.file);
    if (!fs.existsSync(full)) throw new Error(`Missing file: assets/stickers/rizo-16/${item.file}`);
    const png = await sharp(full).png().toBuffer();
    const { Sticker, StickerTypes } = require('wa-sticker-formatter');
    const sticker = new Sticker(png, {
        pack: PACK,
        author: AUTHOR,
        type: StickerTypes.FULL,
        quality: 80
    });
    const buf = await sticker.toBuffer();
    bufCache.set(item.file, buf);
    return buf;
}

async function sendSticker(conn, from, mek, item) {
    const buf = await getStickerBuffer(item);
    await conn.sendMessage(from, { sticker: buf }, { quoted: mek });
}

function listText() {
    return `🖼️ *RIZO MINI BOT — 16 STICKERS*\n\n` +
        ITEMS.map(i => `*${i.n}.* ${i.title}`).join('\n') +
        `\n\n📌 Ek sticker: *.msticker 4* ya *.msticker love*\n📦 Saari 16: *.mstickers*`;
}

cmd({
    pattern: 'msticker',
    alias: ['ministicker', 'aministicker'],
    desc: 'RIZO MINI BOT sticker (number ya naam se)',
    use: '.msticker <1-16 | naam>',
    category: 'toolkits',
    react: '🖼️',
    filename: __filename
}, async (conn, mek, m, { from, reply, args }) => {
    try {
        if (!args.length) return reply(listText());
        const item = find(args.join(' '));
        if (!item) return reply('❌ Ye sticker nahi mila.\n\n' + listText());
        await sendSticker(conn, from, mek, item);
    } catch (e) {
        console.log('RIZO-STICKER16 ERROR:', e && e.message);
        reply(`❌ Sticker nahi bheja ja saka: ${e.message}`);
    }
});

cmd({
    pattern: 'mstickers',
    alias: ['ministickers', 'stickerpack16', 'rizo16'],
    desc: 'RIZO MINI BOT ki saari 16 stickers',
    use: '.mstickers',
    category: 'toolkits',
    react: '📦',
    filename: __filename
}, async (conn, mek, m, { from, reply }) => {
    let sent = 0;
    for (const item of ITEMS) {
        try {
            await sendSticker(conn, from, mek, item);
            sent++;
            await new Promise(r => setTimeout(r, 800));
        } catch (e) {
            console.log('RIZO-STICKER16 ERROR:', item.file, e && e.message);
        }
    }
    if (!sent) return reply('❌ Koi sticker nahi bheja ja saka. `assets/stickers/rizo-16/` folder check karo.');
});

module.exports = { ITEMS, getStickerBuffer };
