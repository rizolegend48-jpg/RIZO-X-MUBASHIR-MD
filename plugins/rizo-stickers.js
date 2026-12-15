// plugins/rizo-stickers.js — RIZO MD STICKER PACK
//   .rizostickers          -> saari RIZO MD stickers ek ek karke bhejta hai
//   .rizologo              -> green circle "AM" logo sticker
//   .rizoneon              -> neon "RIZO·MD OFFICIAL" sticker
//   .rizoiam               -> "I AM RIZO MD" badge sticker
//   .rizolion              -> lion-mane emblem sticker
//   .rizoround             -> round green "RIZO MD" brand sticker
//
// Images: assets/stickers/rizo-md/*.png  (apni khud ki artwork daalni ho to
// isi folder mein wahi filenames ke saath apni PNG/WEBP daal do, kuch aur
// chhedne ki zaroorat nahi)

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { cmd } = require('../rizoo');
const config = require('../config');

const DIR = path.join(__dirname, '..', 'assets', 'stickers', 'rizo-md');
const PACK = config.BOT_NAME || 'RIZO MD';
const AUTHOR = 'RIZO MD';

const ITEMS = [
    { pattern: 'rizo',  file: 'rizo-logo.png',  title: 'RIZO MD — Logo' },
    { pattern: 'rizoneon',  file: 'rizo-neon.png',  title: 'rizo MD — Neon' },
    { pattern: 'rizoiam',   file: 'rizo-iam.png',   title: 'rizo MD — I AM' },
    { pattern: 'rizolion',  file: 'rizo-lion.png',  title: 'rizo MD — Lion' },
    { pattern: 'rizoround', file: 'rizo-round.png', title: 'rizo MD — Round' }
];

async function sendSticker(conn, from, mek, filename) {
    const full = path.join(DIR, filename);
    if (!fs.existsSync(full)) throw new Error(`Missing file: assets/stickers/rizo-md/${filename}`);
    const png = await sharp(full).png().toBuffer();
    const { Sticker, StickerTypes } = require('wa-sticker-formatter');
    const sticker = new Sticker(png, {
        pack: PACK,
        author: AUTHOR,
        type: StickerTypes.FULL,
        quality: 90
    });
    const buf = await sticker.toBuffer();
    await conn.sendMessage(from, { sticker: buf }, { quoted: mek });
}

for (const it of ITEMS) {
    cmd({
        pattern: it.pattern,
        desc: it.title,
        use: `.${it.pattern}`,
        category: 'toolkits',
        react: '🖼️',
        filename: __filename
    }, async (conn, mek, m, { from, reply }) => {
        try {
            await sendSticker(conn, from, mek, it.file);
        } catch (e) {
            console.log('RIZO-STICKER ERROR:', e && e.message);
            reply(`❌ Sticker nahi bheja ja saka: ${e.message}`);
        }
    });
}

cmd({
    pattern: 'rizostickers',
    alias: ['rizostickerpack', 'rizomdstickers'],
    desc: 'RIZO MD ki saari stickers ek ek karke bhejo',
    use: '.rizostickers',
    category: 'toolkits',
    react: '🖼️',
    filename: __filename
}, async (conn, mek, m, { from, reply }) => {
    let sent = 0;
    for (const it of ITEMS) {
        try {
            await sendSticker(conn, from, mek, it.file);
            sent++;
        } catch (e) {
            console.log('RIZO-STICKER ERROR:', it.file, e && e.message);
        }
    }
    if (!sent) return reply('❌ Koi sticker nahi bheja ja saka. `assets/stickers/rizo-md/` folder check karo.');
});
