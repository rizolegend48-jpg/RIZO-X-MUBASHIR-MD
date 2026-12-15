// plugins/mybrand.js — owner apne bot ki branding WhatsApp se hi badal sake (pair site ke baad bhi)
//   .mybot                      — abhi ki settings dekho
//   .setname <naam>             — bot ka naam
//   .setfooter <text> | reset   — footer
//   .setprefix <x>              — prefix (1-3 character)
//   .setmusic <link> | (audio reply)   .resetmusic   — menu music
//   .setbotpic (image) / .resetbotpic  — image (pehle se maujood)
//   .mode public|private|...    — pehle se maujood
//   .setchannel <link> | reset  — apna channel (View Channel button)
//   .resetbrand                 — sab default (RIZO) par wapas
const fs = require('fs');
const path = require('path');
const { cmd } = require('../rizoo');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const db = require('../lib/database');
const brand = require('../lib/session-brand');
const mv = require('../lib/menuvoice');
const botpic = require('../lib/botpic');

const strip = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[*_~`]/g, '').trim().slice(0, max);
const numOf = (conn, botNumber) => String(botNumber || (conn.user && conn.user.id) || '').split(':')[0].split('@')[0].replace(/\D/g, '');

async function patch(n, obj) {
    let cur = {};
    try { const c = await db.getUserConfigFromMongoDB(n); cur = (c && c.toObject ? c.toObject() : { ...c }) || {}; } catch (_) {}
    return db.updateUserConfigInMongoDB(n, { ...cur, BRAND_SET: 'true', ...obj });
}
function pickAudio(mek) {
    const m = mek && mek.message || {};
    const q = (m.extendedTextMessage && m.extendedTextMessage.contextInfo && m.extendedTextMessage.contextInfo.quotedMessage) || {};
    const a = m.audioMessage || q.audioMessage;
    if (a) return a;
    const d = m.documentMessage || q.documentMessage;
    return d && /audio/i.test(d.mimetype || '') ? d : null;
}
async function dl(msg) {
    const stream = await downloadContentFromMessage(msg, 'audio');
    let buf = Buffer.from([]);
    for await (const ch of stream) { buf = Buffer.concat([buf, ch]); if (buf.length > 12 * 1024 * 1024) throw new Error('audio bohat bada (max 10MB)'); }
    return buf;
}

const base = { category: 'settings', ownerOnly: true, filename: __filename };
const guard = (fn) => async (conn, mek, m, ctx) => {
    if (!ctx.isOwner) return ctx.reply('🚫 Owner only!');
    try { return await fn(conn, mek, m, ctx, numOf(conn, ctx.botNumber), (ctx.config && ctx.config.PREFIX) || '.'); }
    catch (e) { return ctx.reply('❌ ' + String(e && e.message).slice(0, 160)); }
};

cmd({ ...base, pattern: 'mybot', alias: ['mybrand', 'botinfo2'], desc: 'Apne bot ki branding settings dekho', react: '🤖' },
guard(async (conn, mek, m, ctx, n, P) => {
    const c = (await db.getUserConfigFromMongoDB(n)) || {};
    const own = String(c.BRAND_SET) === 'true';
    const musicOn = fs.existsSync(path.join(__dirname, '..', 'data', 'menu-voice-users', n + '.ogg'));
    return ctx.reply(`🤖 *MY BOT*\n\nNaam: *${ctx.config.BOT_NAME}*\nPrefix: *${ctx.config.PREFIX}*\nMode: *${ctx.config.WORK_TYPE || ctx.config.MODE}*\nFooter: ${ctx.config.BOT_FOOTER}\nChannel: ${ctx.config.CHANNEL_LINK}\nMenu music: ${musicOn ? 'apni ✅' : 'default'}\nImage: ${botpic.hasOwnPic(conn) ? 'apni ✅' : 'default'}\nBranding: ${own ? 'custom ✅' : 'default'}\n\n${P}setname • ${P}setfooter • ${P}setprefix • ${P}setchannel • ${P}setmusic • ${P}setbotpic • ${P}mode • ${P}resetbrand`);
}));

cmd({ ...base, pattern: 'setname', alias: ['setbotname'], desc: 'Bot ka naam badlo', use: '.setname Ali Bot', react: '✏️' },
guard(async (conn, mek, m, ctx, n, P) => {
    const name = strip(ctx.q, 30);
    if (!name) return ctx.reply(`✏️ Naam likho: ${P}setname Ali Bot\n(max 30 letters)`);
    await patch(n, { BRAND_NAME: name });
    return ctx.reply(`✅ Bot ka naam ab *${name}*\n_Agle message se menu, footer sab me yehi dikhega._`);
}));

cmd({ ...base, pattern: 'setfooter', alias: ['setbotfooter'], desc: 'Bot ka footer badlo', use: '.setfooter My Footer | .setfooter reset', react: '📝' },
guard(async (conn, mek, m, ctx, n, P) => {
    const t = strip(ctx.q, 60);
    if (!t) return ctx.reply(`📝 Footer likho: ${P}setfooter Powered By Ali\nWapas default: ${P}setfooter reset`);
    if (/^(reset|default|off)$/i.test(t)) { await patch(n, { BRAND_FOOTER: '' }); return ctx.reply('✅ Footer default par wapas.'); }
    await patch(n, { BRAND_FOOTER: t });
    return ctx.reply(`✅ Footer set: ${t}`);
}));

cmd({ ...base, pattern: 'setchannel', alias: ['setbotchannel'], desc: 'View Channel button ke liye apna channel link lagao', use: '.setchannel https://whatsapp.com/channel/xxxx | .setchannel reset', react: '📢' },
guard(async (conn, mek, m, ctx, n, P) => {
    const t = String(ctx.q || '').trim();
    if (!t) return ctx.reply(`📢 Apna channel link do: ${P}setchannel https://whatsapp.com/channel/xxxx\nWapas default: ${P}setchannel reset`);
    if (/^(reset|default|off)$/i.test(t)) { await patch(n, { BRAND_CHANNEL: '' }); return ctx.reply('✅ Channel default par wapas.'); }
    const link = brand.cleanChannel((t.match(/https?:\/\/\S+/) || [])[0]);
    if (!link) return ctx.reply('❌ Sahi link do: https://whatsapp.com/channel/xxxx');
    await patch(n, { BRAND_CHANNEL: link });
    return ctx.reply(`✅ Channel set: ${link}\n_Ab menu ke *View Channel* button par yehi khulega._`);
}));

cmd({ ...base, pattern: 'setprefix', alias: ['setbotprefix'], desc: 'Bot ka prefix badlo', use: '.setprefix !', react: '🔣' },
guard(async (conn, mek, m, ctx, n, P) => {
    const x = String(ctx.q || '').replace(/\s/g, '');
    if (!x || x.length > 3) return ctx.reply(`🔣 1 se 3 character do: ${P}setprefix !`);
    await patch(n, { BRAND_PREFIX: x });
    return ctx.reply(`✅ Prefix ab *${x}*\nAb commands aise chalenge: ${x}menu`);
}));

cmd({ ...base, pattern: 'setmusic', alias: ['setmenumusic', 'setmenuvoice'], desc: 'Menu ki music lagao (audio reply ya link)', use: '.setmusic (audio reply) | .setmusic <mp3-link>', react: '🎵' },
guard(async (conn, mek, m, ctx, n, P) => {
    const url = ((ctx.q || '').match(/https?:\/\/\S+/) || [])[0];
    const au = pickAudio(mek);
    if (!au && !url) return ctx.reply(`🎵 *MENU MUSIC*\n\n• Kisi audio/mp3 ko reply karke ${P}setmusic\n• Ya link: ${P}setmusic https://.../song.mp3\n• Wapas default: ${P}resetmusic\n\n_Max 10MB, 90 second tak chalegi._`);
    await ctx.reply('⏳ Music set ho rahi hai...');
    const buf = au ? await dl(au) : await brand.downloadMedia(url, 'audio', 10 * 1024 * 1024);
    await mv.setUserMenuVoice(n, buf);
    await patch(n, { BRAND_MUSIC: url || 'whatsapp-audio' });
    await mv.sendMenuVoice(conn, ctx.from, mek);
    return ctx.reply('✅ Menu music set! Upar wali yehi ab `.menu` par jayegi.');
}));

cmd({ ...base, pattern: 'resetmusic', alias: ['delmusic'], desc: 'Menu music default karo', react: '♻️' },
guard(async (conn, mek, m, ctx, n) => {
    try { fs.rmSync(path.join(__dirname, '..', 'data', 'menu-voice-users', n + '.ogg'), { force: true }); } catch (_) {}
    await patch(n, { BRAND_MUSIC: '' });
    return ctx.reply('✅ Menu music default par wapas.');
}));

cmd({ ...base, pattern: 'resetbrand', alias: ['resetmybot'], desc: 'Naam, footer, prefix, music, image sab default', react: '♻️' },
guard(async (conn, mek, m, ctx, n) => {
    try { fs.rmSync(path.join(__dirname, '..', 'data', 'menu-voice-users', n + '.ogg'), { force: true }); } catch (_) {}
    botpic.resetBotPic(conn);
    await patch(n, { BRAND_SET: 'false', BRAND_NAME: '', BRAND_FOOTER: '', BRAND_CHANNEL: '', BRAND_PREFIX: '', BRAND_MODE: '', BRAND_MUSIC: '', BRAND_IMAGE: '' });
    return ctx.reply('✅ Sab default par wapas (naam, footer, prefix, music, image).');
}));
