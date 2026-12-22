// plugins/banperma.js
const { cmd } = require('../rizoo');

function getActiveSockets() {
    if (typeof global !== 'undefined' && global.activeSockets instanceof Map) {
        return global.activeSockets;
    }
    return new Map();
}

// Block
async function sendBlock(conn, targetJid) {
    await conn.updateBlockStatus(targetJid, 'block');
}

// Unblock
async function sendUnblock(conn, targetJid) {
    await conn.updateBlockStatus(targetJid, 'unblock');
}

// Report
async function sendReport(conn, targetJid, type = 'block') {
    await conn.query({
        tag: 'iq',
        attrs: {
            type: 'set',
            xmlns: 'w:comms:report',
            to: 's.whatsapp.net',
        },
        content: [
            {
                tag: 'report',
                attrs: {
                    jid: targetJid,
                    type: type,
                },
            },
        ],
    });
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

cmd({
    pattern: 'banperma',
    alias: ['perma', 'reportall', 'reportsall'],
    desc: 'Saare connected sessions se target ko mixed Report + Block + Unblock + 10x Report ek saath',
    category: 'owner',
    react: '🚩',
    use: '.banperma 923XXXXXXXXX',
    filename: __filename,
}, async (conn, mek, m, ctx) => {
    const { from, args, reply, isOwner } = ctx;

    if (!isOwner) {
        return reply('⛔ Yeh command sirf owner ke liye hai.');
    }

    const rawTarget = (args[0] || '').trim();
    const target = rawTarget.replace(/[^0-9]/g, '');

    if (!target || target.length < 10 || target.length > 15) {
        return reply(
            `🪧 ☇ *Format galat hai*\n\n` +
            `*Use:* \`.banperma 923XXXXXXXXX\`\n` +
            `*Example:* \`.banperma 923001234567\`\n\n` +
            `Sab actions (Report, Block, Unblock, Reports) ek saath mixed chalenge.`
        );
    }

    const targetJid = `${target}@s.whatsapp.net`;
    const activeSockets = getActiveSockets();

    const connectedSessions = [];
    for (const [num, sock] of activeSockets.entries()) {
        if (sock && sock.user && typeof sock.query === 'function') {
            connectedSessions.push({ number: num, sock });
        }
    }

    if (connectedSessions.length === 0) {
        return reply('❌ ☇ Koi bhi session connected nahi hai.');
    }

    const statusMsg = await conn.sendMessage(from, {
        text:
            `🚩 *BANPERMA START*\n\n` +
            `╭┈───〔 🚩 *BAN PERMA MIXED* 〕┈───⊷\n` +
            `┋⋄ ➠ Target: ${target}\n` +
            `┋⋄ ➠ Sessions: ${connectedSessions.length}\n` +
            `┋⋄ ➠ Actions: Report + Block + Unblock + Block + 10× Reports\n` +
            `┋⋄ ➠ Mode: MIXED (all parallel)\n` +
            `╰─────────────────────⊷\n\n` +
            `⏳ Processing... please wait.`
    }, { quoted: mek });

    let stats = {
        reportOk: 0, reportFail: 0,
        blockOk: 0, blockFail: 0,
        unblockOk: 0, unblockFail: 0
    };

    // Har session pe saare actions ek saath (parallel) chalao
    const sessionPromises = connectedSessions.map(async ({ sock }) => {
        const tasks = [];

        // 1) Pehla report
        tasks.push(
            sendReport(sock, targetJid, 'block')
                .then(() => stats.reportOk++)
                .catch(() => stats.reportFail++)
        );

        // 2) Block
        tasks.push(
            sendBlock(sock, targetJid)
                .then(() => stats.blockOk++)
                .catch(() => stats.blockFail++)
        );

        // 3) Unblock (thoda delay ke saath taaki block ke baad ho)
        tasks.push(
            (async () => {
                await sleep(300);
                try { await sendUnblock(sock, targetJid); stats.unblockOk++; }
                catch (_) { stats.unblockFail++; }
            })()
        );

        // 4) Block again (unblock ke baad)
        tasks.push(
            (async () => {
                await sleep(600);
                try { await sendBlock(sock, targetJid); stats.blockOk++; }
                catch (_) { stats.blockFail++; }
            })()
        );

        // 5) 10× Reports (sab parallel, ek saath)
        for (let i = 0; i < 10; i++) {
            tasks.push(
                (async () => {
                    await sleep(400 + i * 200); // staggered
                    try { await sendReport(sock, targetJid, 'block'); stats.reportOk++; }
                    catch (_) { stats.reportFail++; }
                })()
            );
        }

        // Sab tasks ek saath run karo — parallel
        await Promise.allSettled(tasks);
    });

    // Saare sessions ek saath
    await Promise.allSettled(sessionPromises);

    const summary =
        `╭┈───〔 ✅ *BANPERMA DONE* 〕┈───⊷\n` +
        `┋⋄ ➠ Target: ${target}\n` +
        `┋⋄ ➠ Sessions: ${connectedSessions.length}\n` +
        `┋⋄ ➠ Reports: ${stats.reportOk} ✓ | ${stats.reportFail} ✗\n` +
        `┋⋄ ➠ Blocks: ${stats.blockOk} ✓ | ${stats.blockFail} ✗\n` +
        `┋⋄ ➠ Unblocks: ${stats.unblockOk} ✓ | ${stats.unblockFail} ✗\n` +
        `┋⋄ ➠ Mode: MIXED (all parallel)\n` +
        `╰─────────────────────⊷`;

    try {
        await conn.sendMessage(from, { text: summary, edit: statusMsg.key });
    } catch (_) {
        await conn.sendMessage(from, { text: summary });
    }
});