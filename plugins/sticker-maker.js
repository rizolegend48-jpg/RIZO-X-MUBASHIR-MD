const { cmd } = require('../rizoo');
const config = require('../config');
const sharp = require('sharp');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// =================================================================
// 🎨 .sticker  — image / video / gif ko sticker banao
//      (image ya video pe reply karo, ya media ke caption mein .sticker likho)
//      .sticker                -> default pack naam
//      .sticker Pack | Author  -> apna pack aur author naam
//      .sticker crop           -> square crop (default: poori image)
// 🖼️ .toimg  — sticker pe reply karo, wapas image ban jayegi
// =================================================================

const MAX_VIDEO_SEC = 10;

function unwrap(msg) {
    let m = msg || {};
    for (let i = 0; i < 4; i++) {
        const inner = m.ephemeralMessage?.message || m.documentWithCaptionMessage?.message;
        if (!inner) break;
        m = inner;
    }
    return m;
}

// Is message mein (ya reply kiye gaye message mein) kaunsa media hai
function pickMedia(mek) {
    const own = unwrap(mek.message);
    const ctxInfo = own.extendedTextMessage?.contextInfo || own.imageMessage?.contextInfo || own.videoMessage?.contextInfo;
    const quoted = unwrap(ctxInfo?.quotedMessage);
    for (const holder of [own, quoted]) {
        if (holder.imageMessage) return { kind: 'image', node: holder.imageMessage };
        if (holder.videoMessage) return { kind: 'video', node: holder.videoMessage };
        if (holder.stickerMessage) return { kind: 'sticker', node: holder.stickerMessage };
    }
    return null;
}

async function download(node, kind) {
    const stream = await downloadContentFromMessage(node, kind);
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    return Buffer.concat(chunks);
}

cmd({
    pattern: 'sticker',
    alias: ['s', 'stiker', 'stk', 'tosticker'],
    desc: 'Image / video / gif ko sticker banao',
    category: 'image',
    react: '🎨',
    use: '.sticker (image/video pe reply) | .sticker Pack | Author',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const { reply, from } = ctx;
    const media = pickMedia(mek);
    if (!media || media.kind === 'sticker') {
        return reply('❌ Kisi *image* ya *video* pe reply karke `.sticker` likho.\n\n*Misaal:*\n`.sticker`\n`.sticker RIZO | Mera Pack`\n`.sticker crop`');
    }
    if (media.kind === 'video' && Number(media.node.seconds || 0) > MAX_VIDEO_SEC) {
        return reply(`❌ Video bohat lambi hai. Sticker ke liye max *${MAX_VIDEO_SEC} second* ki video bhejo.`);
    }

    const raw = String(ctx.q || '').trim();
    const crop = /^crop$/i.test(raw);
    const [packIn, authorIn] = crop ? [] : raw.split('|').map(s => s.trim());
    const pack = (packIn || config.BOT_NAME || 'RIZO-MD').slice(0, 40);
    const author = (authorIn || 'RIZO HACKER').slice(0, 40);

    try {
        const buf = await download(media.node, media.kind);
        let input = buf;
        if (media.kind === 'image') {
            // Pehle sharp se saaf PNG banao taake koi bhi format (webp/jpg/png) chal jaye
            input = await sharp(buf).png().toBuffer();
        }
        const { Sticker, StickerTypes } = require('wa-sticker-formatter');
        const sticker = new Sticker(input, {
            pack,
            author,
            type: crop ? StickerTypes.CROPPED : StickerTypes.FULL,
            quality: media.kind === 'video' ? 50 : 80
        });
        const out = await sticker.toBuffer();
        await conn.sendMessage(from, { sticker: out }, { quoted: mek });
    } catch (e) {
        console.log('STICKER ERROR:', e && e.message);
        reply('❌ Sticker nahi ban saka. Dobara try karo ya koi aur image/video bhejo.');
    }
});

cmd({
    pattern: 'toimg',
    alias: ['toimage', 'stickertoimg', 'sticker2img'],
    desc: 'Sticker ko image banao',
    category: 'image',
    react: '🖼️',
    use: '.toimg (sticker pe reply)',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    const { reply, from } = ctx;
    const media = pickMedia(mek);
    if (!media || media.kind !== 'sticker') {
        return reply('❌ Kisi *sticker* pe reply karke `.toimg` likho.');
    }
    if (media.node.isAnimated) {
        return reply('❌ Ye animated sticker hai. `.toimg` sirf normal (static) sticker ke liye hai.');
    }
    try {
        const buf = await download(media.node, 'sticker');
        const png = await sharp(buf).png().toBuffer();
        await conn.sendMessage(from, { image: png, caption: '🖼️ Sticker → Image' }, { quoted: mek });
    } catch (e) {
        console.log('TOIMG ERROR:', e && e.message);
        reply('❌ Image nahi ban saki. Dobara try karo.');
    }
});
