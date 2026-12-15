const { cmd } = require('../rizoo');
const axios = require('axios');
const config = require('../config');
const { getUserConfigFromMongoDB } = require('../lib/database');
const { fakevCard } = require('../lib/fakevCard');

// Multi-user cache: key = "botNumber_field"
const dbCache = new Map();

// 🔥 FIX: Safe DB loader with retry + default fallback
async function loadConfig(botNumber) {
    const cacheKey = `${botNumber}_config`;

    // Default fallback values
    let currentBotName = config.BOT_NAME || "RIZO-𝐌𝐈𝐍𝐈-𝐁𝐎𝐓";
    let globalBotFooter = config.BOT_FOOTER || "POWERED BY RIZO HACKER";
    let menuChannelJid = '120363429588994223@newsletter';
    let menuChannelName = 'RIZO HACKER';

    // ============ CACHE PATH ============
    if (dbCache.has(cacheKey)) {
        const cached = dbCache.get(cacheKey);
        if (cached.USER_BOT_NAME) currentBotName = cached.USER_BOT_NAME;
        if (cached.USER_BOT_FOOTER) globalBotFooter = cached.USER_BOT_FOOTER;
        if (cached.MENU_CHANNEL_JID) menuChannelJid = cached.MENU_CHANNEL_JID;
        if (cached.MENU_CHANNEL_NAME) menuChannelName = cached.MENU_CHANNEL_NAME;

        // Background refresh (safe)
        getUserConfigFromMongoDB(botNumber).then(fresh => {
            if (fresh) dbCache.set(cacheKey, fresh);
        }).catch(() => {});

        return { currentBotName, globalBotFooter, menuChannelJid, menuChannelName };
    }

    // ============ DB PATH (Safe with try/catch) ============
    try {
        const dbConfig = await getUserConfigFromMongoDB(botNumber);
        if (dbConfig) {
            dbCache.set(cacheKey, dbConfig);
            if (dbConfig.USER_BOT_NAME) currentBotName = dbConfig.USER_BOT_NAME;
            if (dbConfig.USER_BOT_FOOTER) globalBotFooter = dbConfig.USER_BOT_FOOTER;
            if (dbConfig.MENU_CHANNEL_JID) menuChannelJid = dbConfig.MENU_CHANNEL_JID;
            if (dbConfig.MENU_CHANNEL_NAME) menuChannelName = dbConfig.MENU_CHANNEL_NAME;
        }
    } catch (e) {
        // 🔥 SILENT FAIL: If DB not ready, use defaults
        console.error("DB load error (using defaults):", e.message);
    }

    return { currentBotName, globalBotFooter, menuChannelJid, menuChannelName };
}

function getChannelContext(jid, name, sender) {
    return {
        contextInfo: {
            forwardingScore: 999,
            isForwarded: true,
            mentionedJid: [sender],
            forwardedNewsletterMessageInfo: {
                newsletterJid: jid,
                newsletterName: name,
                serverMessageId: 2
            }
        }
    };
}

// ============ COMMAND 1: SIM DATABASE ============
cmd({
    pattern: "simdatabase",
    alias: ["simdata", "pkdata", "numberinfo"],
    desc: "Search Pakistan database by phone number",
    category: "tools",
    react: "🔍",
    filename: __filename
}, async (conn, mek, m, { from, q, reply, botNumber }) => {
    try {
        if (!q) return await reply("Please provide a phone number!\n\nExample: .simdata 0301XXXXXXX");

        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } });

        const number = q.replace(/[^0-9]/g, '');
        if (number.length < 10) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply("Please provide a valid phone number!\n\nMinimum 10 digits required.");
        }

        const { currentBotName, globalBotFooter, menuChannelJid, menuChannelName } = await loadConfig(botNumber);

        // ✅ API CALL
        const apiUrl = `https://sim-db-api.faizankhichi.me/?search=${number}`;

        let json;
        try {
            const res = await axios.get(apiUrl, {
                timeout: 20000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            });
            json = res.data;
        } catch (apiErr) {
            console.error("API Request Error:", apiErr.message);
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply(`❌ API Error: ${apiErr.message}`);
        }

        console.log("API Response:", JSON.stringify(json, null, 2));

        if (!json || !json.ok || !json.data || !Array.isArray(json.data) || json.data.length === 0) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply("❌ No records found for this number!");
        }

        const records = json.data;
        const record = records[0];

        // 🔥 Purana Box Design
        const message = `╭┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥
┋✯╭━────────────━⊷
┋✯┣═━𓊈🔍 ${currentBotName}
┋✯┋
┋✯┋📊 *DATABASE SEARCH*
┋✯┋📱 Number: ${record.nbr || number}
┋✯┋📊 Records: ${records.length}
┋✯╰━────────────━⊷
╰┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥

╭┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥
┋✯╭━────────────━⊷
┋✯┣═━𓊈👤 𝐑𝐄𝐂𝐎𝐑𝐃
┋✯┋👤 Name: ${record.nam || 'N/A'}
┋✯┋📞 Phone: ${record.nbr || 'N/A'}
┋✯┋🆔 CNIC: ${record.cni || 'N/A'}
┋✯┋📍 Address: ${record.adr || 'N/A'}
┋✯╰━────────────━⊷
╰┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥

> _${globalBotFooter}_`;

        const channelContext = getChannelContext(menuChannelJid, menuChannelName, m.sender);

        await conn.sendMessage(from, {
            text: message,
            ...channelContext
        }, { quoted: fakevCard });

        await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });

    } catch (e) {
        console.error("simdata Error:", e);
        await reply(`❌ Error: ${e.message}`);
        await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
    }
});

// ============ COMMAND 2: CNIC DATABASE ============
cmd({
    pattern: "cnicdata",
    alias: ["cnicinfo", "cnicsearch", "idcard"],
    desc: "Search all SIMs by CNIC number",
    category: "tools",
    react: "🆔",
    filename: __filename
}, async (conn, mek, m, { from, q, reply, botNumber }) => {
    try {
        if (!q) return await reply("Please provide a CNIC number!\n\nExample: .cnicdata 3550108063691");

        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } });

        let cnic = q.replace(/[^0-9]/g, '');
        if (cnic.length !== 13) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply("Invalid CNIC!\n\nCNIC must be 13 digits.");
        }

        const { currentBotName, globalBotFooter, menuChannelJid, menuChannelName } = await loadConfig(botNumber);

        // ✅ API CALL
        const apiUrl = `https://sim-db-api.faizankhichi.me/?search=${cnic}`;

        let json;
        try {
            const res = await axios.get(apiUrl, {
                timeout: 20000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            });
            json = res.data;
        } catch (apiErr) {
            console.error("API Request Error:", apiErr.message);
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply(`❌ API Error: ${apiErr.message}`);
        }

        console.log("API Response:", JSON.stringify(json, null, 2));

        if (!json || !json.ok || !json.data || !Array.isArray(json.data) || json.data.length === 0) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply("❌ No records found for this CNIC!");
        }

        let allRecords = json.data.filter(rec => {
            const recCnic = (rec.cni || '').replace(/[^0-9]/g, '');
            return recCnic === cnic;
        });

        const seen = new Set();
        allRecords = allRecords.filter(rec => {
            const key = (rec.cni || '') + (rec.nbr || '');
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });

        if (allRecords.length === 0) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
            return await reply("❌ No detailed records found for this CNIC!");
        }

        // 🔥 Purana Box Design
        let message = `╭┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥
┋✯╭━────────────━⊷
┋✯┣═━𓊈🆔 ${currentBotName}
┋✯┋
┋✯┋📊 *CNIC DATABASE SEARCH*
┋✯┋🆔 CNIC: ${cnic}
┋✯┋📊 Total SIMs: ${allRecords.length}
┋✯╰━────────────━⊷
╰┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥\n\n`;

        for (let i = 0; i < allRecords.length; i++) {
            const rec = allRecords[i];
            message += `╭┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥
┋✯╭━────────────━⊷
┋✯┣═━𓊈📱 𝐒𝐈𝐌 ${i + 1}
┋✯┋👤 Name: ${rec.nam || 'N/A'}
┋✯┋📞 Phone: ${rec.nbr || 'N/A'}
┋✯┋🆔 CNIC: ${rec.cni || 'N/A'}
┋✯┋📍 Address: ${rec.adr || 'N/A'}
┋✯╰━────────────━⊷
╰┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉┉❥\n\n`;
        }

        message += `> _${globalBotFooter}_`;

        const channelContext = getChannelContext(menuChannelJid, menuChannelName, m.sender);

        await conn.sendMessage(from, {
            text: message,
            ...channelContext
        }, { quoted: fakevCard });

        await conn.sendMessage(from, { react: { text: '✅', key: mek.key } });

    } catch (e) {
        console.error("cnicdata Error:", e);
        await reply(`❌ Error: ${e.message}`);
        await conn.sendMessage(from, { react: { text: '❌', key: mek.key } });
    }
});