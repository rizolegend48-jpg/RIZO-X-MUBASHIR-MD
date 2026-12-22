// plugins/gcname.js
const { cmd } = require('../rizoo');
const { delay } = require('@whiskeysockets/baileys');
const chalk = require('chalk');

function getActiveSockets() {
    if (typeof global !== 'undefined' && global.activeSockets instanceof Map) {
        return global.activeSockets;
    }
    return new Map();
}

function getConnected() {
    const out = [];
    for (const [num, sock] of getActiveSockets().entries()) {
        if (sock && sock.user) out.push({ number: num, sock });
    }
    return out;
}

// group name change — bina admin try
async function tryChangeGroupName(sock, groupJid, newName) {
    const results = { success: false, method: null, error: null };

    // Method 1: standard Baileys method
    try {
        await sock.groupUpdateSubject(groupJid, newName);
        results.success = true;
        results.method = 'groupUpdateSubject';
        return results;
    } catch (e) {
        results.error = e.message;
    }

    // Method 2: raw IQ — w:g2 namespace pe subject query
    try {
        await sock.query({
            tag: 'iq',
            attrs: {
                type: 'set',
                xmlns: 'w:g2',
                to: groupJid,
            },
            content: [{
                tag: 'subject',
                attrs: {},
                content: Buffer.from(newName, 'utf8'),
            }],
        });
        results.success = true;
        results.method = 'raw_iq_subject';
        return results;
    } catch (e) {
        results.error = e.message;
    }

    // Method 3: relay message — group subject change as message
    try {
        await sock.relayMessage(groupJid, {
            protocolMessage: {
                type: 8, // SUBJECT_CHANGE
                key: {
                    remoteJid: groupJid,
                    fromMe: true,
                    id: '3EB0' + Math.random().toString(36).substring(2, 16).toUpperCase(),
                },
                groupSubject: {
                    subject: newName,
                },
            },
        }, { noSelfSync: true });
        results.success = true;
        results.method = 'relay_protocol_msg';
        return results;
    } catch (e) {
        results.error = e.message;
    }

    // Method 4: groupMetadata query ke saath subject update
    try {
        await sock.query({
            tag: 'iq',
            attrs: {
                type: 'set',
                xmlns: 'w:g2',
                to: '@g.us',
            },
            content: [{
                tag: 'group',
                attrs: { id: groupJid },
                content: [{
                    tag: 'subject',
                    attrs: { t: String(Date.now()) },
                    content: Buffer.from(newName, 'utf8'),
                }],
            }],
        });
        results.success = true;
        results.method = 'g2_group_subject';
        return results;
    } catch (e) {
        results.error = e.message;
    }

    return results;
}

// ===========================================================
// COMMAND: .gcname <new name>
// ===========================================================
cmd({
    pattern: 'gcname',
    alias: ['gname', 'gcsubject', 'groupname', 'renamegc'],
    desc: 'Group ka naam change karo — bina admin try, multiple methods',
    category: 'crash',
    react: '✏️',
    use: '.gcname <new name>',
    filename: __filename,
}, async (conn, mek, m, ctx) => {
    const { from, args, q, reply, isOwner, isGroup } = ctx;

    if (!isOwner) {
        return reply('⛔ Yeh command sirf owner ke liye hai.');
    }

    if (!isGroup) {
        return reply('❌ ☇ Yeh command sirf group mein chalta hai.');
    }

    const newName = q || args.join(' ');
    if (!newName || newName.length > 100) {
        return reply(
            `🪧 ☇ *Format galat hai*\n\n` +
            `*Use:* \`.gcname <new name>\`\n` +
            `*Example:* \`.gcname 𝗥𝗜𝗭𝗢 𝗫 𝗭𝗔𝗜𝗡𝗨 𝗕𝗨𝗚 𝗕𝗢𝗧\``
        );
    }

    const groupJid = from;
    const sessions = getConnected();

    if (sessions.length === 0) {
        return reply('❌ ☇ Koi bhi session connected nahi hai.');
    }

    const statusMsg = await conn.sendMessage(from, {
        text:
            `✏️ *GCNAME START*\n\n` +
            `╭┈───〔 ✏️ *GROUP RENAME* 〕┈───⊷\n` +
            `┋⋄ ➠ New Name: ${newName.slice(0, 40)}${newName.length > 40 ? '...' : ''}\n` +
            `┋⋄ ➠ Sessions: ${sessions.length}\n` +
            `┋⋄ ➠ Mode: Multi-method (no admin required)\n` +
            `╰─────────────────────⊷\n\n` +
            `⏳ Trying... please wait.`
    }, { quoted: mek });

    const results = [];

    // Har session se try karo — koi to kaam kar jaye
    await Promise.allSettled(sessions.map(async ({ sock, number }) => {
        // pehle check karo — is session ka group access valid hai
        try {
            await sock.groupMetadata(groupJid);
        } catch (_) {
            // session group ka member nahi — skip
            return;
        }

        const result = await tryChangeGroupName(sock, groupJid, newName);
        results.push({
            number,
            success: result.success,
            method: result.method,
            error: result.error
        });

        if (result.success) {
            console.log(chalk.green(`✅ ${number} changed name via ${result.method}`));
        } else {
            console.log(chalk.red(`❌ ${number} failed: ${result.error}`));
        }
    }));

    const successCount = results.filter(r => r.success).length;
    const failCount = results.filter(r => !r.success).length;

    // successful methods breakdown
    const methodCounts = {};
    for (const r of results) {
        if (r.success && r.method) {
            methodCounts[r.method] = (methodCounts[r.method] || 0) + 1;
        }
    }
    const methodSummary = Object.entries(methodCounts)
        .map(([m, c]) => `┋⋄ ➠ ${m}: ${c} session(s)`)
        .join('\n');

    const summary =
        `╭┈───〔 ${successCount > 0 ? '✅' : '❌'} *GCNAME DONE* 〕┈───⊷\n` +
        `┋⋄ ➠ New Name: ${newName.slice(0, 50)}${newName.length > 50 ? '...' : ''}\n` +
        `┋⋄ ➠ Total Sessions: ${sessions.length}\n` +
        `┋⋄ ➠ Success: ${successCount} ✓\n` +
        `┋⋄ ➠ Failed: ${failCount} ✗\n` +
        (methodSummary ? `${methodSummary}\n` : '') +
        `╰─────────────────────⊷` +
        (successCount === 0
            ? `\n\n⚠️ *Koi bhi session naam change nahi kar paya.*\nYeh likely WhatsApp server ne block kiya — bina admin group subject update allow nahi karta. Kisi bhi method pe bypass nahi mila is version pe.`
            : '');

    try {
        await conn.sendMessage(from, { text: summary, edit: statusMsg.key });
    } catch (_) {
        await conn.sendMessage(from, { text: summary });
    }
});