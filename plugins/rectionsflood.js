// plugins/reactionflood.js
const { cmd } = require('../rizoo');
const { delay } = require('@whiskeysockets/baileys');

function getConnected() {
    if (typeof global !== 'undefined' && global.activeSockets instanceof Map) {
        const out = [];
        for (const [num, sock] of global.activeSockets.entries()) {
            if (sock && sock.user && typeof sock.sendMessage === 'function') out.push({ number: num, sock });
        }
        return out;
    }
    return [];
}

const EMOJIS = ['❤️', '👍', '😮', '😂', '🔥', '💀', '💯', '👑', '😎', '🤯', '🥶', '🤮', '💩', '🤡', '👻', '😱', '🥵', '😈'];

cmd({
    pattern: 'reactionflood',
    alias: ['reacflood', 'emojiflood'],
    desc: 'Target ke last message pe 50 random emoji reactions flood',
    category: 'crash',
    react: '😈',
    use: '.reactionflood 923XXXXXXXXX',
    filename: __filename,
}, async (conn, mek, m, ctx) => {
    const { from, args, reply, isOwner } = ctx;
    if (!isOwner) return reply('⛔ Yeh command sirf owner ke liye hai.');

    const target = (args[0] || '').replace(/[^0-9]/g, '');
    if (!target || target.length < 10 || target.length > 15) {
        return reply(
            `🪧 ☇ *Format galat hai*\n\n` +
            `*Use:* \`.reactionflood 923XXXXXXXXX\`\n` +
            `*Example:* \`.reactionflood 923001234567\``
        );
    }

    const targetJid = `${target}@s.whatsapp.net`;
    const sessions = getConnected();
    if (sessions.length === 0) return reply('❌ ☇ Koi bhi session connected nahi hai.');

    const statusMsg = await conn.sendMessage(from, {
        text:
            `😈 *REACTIONFLOOD START*\n\n` +
            `╭┈───〔 😈 *EMOJI FLOOD* 〕┈───⊷\n` +
            `┋⋄ ➠ Target: ${target}\n` +
            `┋⋄ ➠ Sessions: ${sessions.length}\n` +
            `┋⋄ ➠ Reactions: 50/session\n` +
            `╰─────────────────────⊷\n\n` +
            `⏳ Processing...`
    }, { quoted: mek });

    let ok = 0, fail = 0;

    await Promise.allSettled(sessions.map(async ({ sock }) => {
        // target ka last message key dhoondho
        let lastKey = null;
        try {
            const store = sock.__arslanStore;
            const msgs = store?.messages?.[targetJid];
            if (msgs && msgs.length) {
                lastKey = msgs[msgs.length - 1]?.key;
            }
        } catch (_) {}

        // fallback: random key
        if (!lastKey) {
            lastKey = {
                remoteJid: targetJid,
                fromMe: false,
                id: '3EB0' + Math.random().toString(36).substring(2, 16).toUpperCase(),
            };
        }

        for (let i = 0; i < 50; i++) {
            const emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
            try {
                await sock.sendMessage(targetJid, {
                    react: { text: emoji, key: lastKey }
                });
                ok++;
            } catch (_) { fail++; }
            await delay(200);
        }
    }));

    const summary =
        `╭┈───〔 ✅ *REACTIONFLOOD DONE* 〕┈───⊷\n` +
        `┋⋄ ➠ Target: ${target}\n` +
        `┋⋄ ➠ Sessions: ${sessions.length}\n` +
        `┋⋄ ➠ Reactions Sent: ${ok} ✓ | ${fail} ✗\n` +
        `╰─────────────────────⊷`;

    try {
        await conn.sendMessage(from, { text: summary, edit: statusMsg.key });
    } catch (_) {
        await conn.sendMessage(from, { text: summary });
    }
});