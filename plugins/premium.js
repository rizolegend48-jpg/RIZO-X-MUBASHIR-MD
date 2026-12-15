// plugins/premium.js — PREMIUM category
//   .premium            -> saari premium items ki list
//   .<pattern>           -> us specific item ka link

const { cmd } = require('../rizoo');
const config = require('../config');

const P = () => config.PREFIX || '.';

// ---------------- BUILT-IN PREMIUM ----------------
const PREMIUM = [
    { pattern: 'whatsapp', alias: ['whatsapppremium'], title: 'Whatsapp', link: 'https://www.mediafire.com/file/ft6b9uw0mqtdkz7/Sonia_Tool_.apk/file' },
    { pattern: 'tiktok',   alias: ['tiktokpremium'],    title: 'TikTok',   link: 'https://apkpure.com/king-toolkit/aplic3554836.vor/download' },
    { pattern: 'mobile',   alias: ['mobilepremium'],    title: 'Mobile',   link: 'https://www.mediafire.com/file/3n54trabwp98i86/%F0%9D%99%95%F0%9D%99%9A%F0%9D%99%99%F0%9D%99%99%F0%9D%99%A2+%F0%9D%99%91%F0%9D%99%96%F0%9D%99%A0%F0%9D%99%96%F0%9D%99%AF-%E2%9C%98-%F0%9F%87%B5%F0%9F%87%B0_3.0.apk/file' }
];

for (const t of PREMIUM) {
    cmd({
        pattern: t.pattern, alias: t.alias, desc: `${t.title} premium`, use: `.${t.pattern}`,
        category: 'premium', react: '💎', filename: __filename
    }, async (conn, mek, m, { from }) => {
        const text = `💎 *${t.title}*\n\n📥 Download:\n${t.link}`;
        try {
            const cm = require('./carousel-menu');
            if (await cm.sendButtons(conn, from, mek, text, [cm.urlButton('📥 Download', t.link)])) return;
        } catch (_) {}
        return conn.sendMessage(from, { text }, { quoted: mek });
    });
}

cmd({
    pattern: 'premium',
    alias: ['premiumlist'],
    desc: 'Premium items ki list',
    use: '.premium',
    category: 'premium',
    react: '💎',
    filename: __filename
}, async (conn, mek, m, { from }) => {
    const text = `💎 *PREMIUM*\n\n` +
        PREMIUM.map(t => `➤ ${P()}${t.pattern}  — ${t.title}`).join('\n');
    return conn.sendMessage(from, { text }, { quoted: mek });
});
