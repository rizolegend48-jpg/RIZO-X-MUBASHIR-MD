// plugins/vv-keywords.js
// VIEW ONCE KEYWORDS — view-once par sirf keyword se reply karo (bina prefix), media aapki DM mein save.
//   .vvkeywords                 -> saare keywords ki list        (alias: vvlist, viewkeywords)
//   .addkeyword <word>          -> naya keyword jodo             (alias: addvv, newkeyword)
//   .removekeyword <word>       -> apna jora hua keyword hatao   (alias: removevv, delvv, deletekeyword)
//   .vv keywords | .vv add <word> | .vv remove <word>            (same kaam, .vv ke andar se)
// Auto trigger: owner view-once par "vv" / "wah" / "nice" / "🌸" ... likh kar reply kare -> plugins/vv.js wala .vv chal jata hai.
//   Core words (vv, wah) galti par bata dete hain; baqi keywords chup rehte hain agar reply view-once nahi tha.
// Sab owner only. Keywords data/vvkeywords.json mein save hote hain (env VV_KEYWORDS_FILE se badal sakte ho).

const fs = require('fs');
const path = require('path');
const { cmd, findCommand } = require('../rizoo');
const config = require('../config');

const FILE = process.env.VV_KEYWORDS_FILE || path.join(__dirname, '..', 'data', 'vvkeywords.json');

const CORE = ['vv', 'wah'];
const DEFAULTS = [
    '🌸', '💖', '✨', '🎀', '💕', '💝', '🌺', '🦋', '👸', '💗',
    'nice', 'good', 'cute', 'beautiful', 'gorgeous', 'lovely',
    'wow', 'super', 'amazing', 'queen', 'princess', '😍', '🥰',
    '🌝', '🥵', '💋', '👍', '🌚', '😩',
    'ok', 'theek', 'acha', 'sahi', 'thanks'
];

const norm = (t) => String(t || '').trim().toLowerCase();

let extra = [];
try {
    if (fs.existsSync(FILE)) {
        const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        extra = (Array.isArray(j) ? j : j.extra || []).map(norm).filter(Boolean);
    }
} catch (_) {}
const saveExtra = () => {
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        fs.writeFileSync(FILE, JSON.stringify({ extra }));
    } catch (_) {}
};

const baseSet = new Set([...CORE, ...DEFAULTS.map(norm)]);
const getKeywords = () => Array.from(new Set([...baseSet, ...extra]));

// raw message se contextInfo (jis mein quotedMessage ho) nikalo
const getCtx = (mek) => {
    let msg = mek && mek.message;
    for (let i = 0; i < 4 && msg; i++) {
        for (const k of Object.keys(msg)) if (msg[k] && msg[k].contextInfo && msg[k].contextInfo.quotedMessage) return msg[k].contextInfo;
        msg = msg.ephemeralMessage && msg.ephemeralMessage.message;
    }
    return null;
};

// ── add / remove / list (commands aur ".vv add" dono yahin se) ──
function listText() {
    const all = getKeywords();
    const defaults = DEFAULTS.map(norm).filter(k => !CORE.includes(k));
    return `👁️ *VV KEYWORDS* [${all.length}]\n\n` +
        `🔑 *Core:* ${CORE.join(', ')}\n` +
        `🎀 *Default:* ${Array.from(new Set(defaults)).join(', ')}\n` +
        `➕ *Custom:* ${extra.length ? extra.join(', ') : '—'}\n\n` +
        `📌 Kisi view-once par in mein se koi ek word (bina prefix) reply karo, media aapki DM mein save ho jayegi.\n` +
        `➕ .addkeyword <word>   ➖ .removekeyword <word>`;
}
function addText(raw) {
    const kw = norm(raw);
    if (!kw) return '❌ Keyword do.\nMisaal: .addkeyword beautiful';
    if (kw.length > 30) return '❌ Keyword 30 characters se chhota rakho.';
    const prefix = String(config.PREFIX || '.');
    if (kw.startsWith(prefix)) return `❌ Keyword "${prefix}" se shuru nahi hona chahiye (wo to command ban jata).`;
    if (getKeywords().includes(kw)) return `⚠️ "${kw}" pehle se keyword hai.`;
    extra.push(kw);
    saveExtra();
    return `✅ "${kw}" add ho gaya. Total: ${getKeywords().length} keywords`;
}
function removeText(raw) {
    const kw = norm(raw);
    if (!kw) return '❌ Keyword do.\nMisaal: .removekeyword beautiful';
    if (baseSet.has(kw)) return `⚠️ "${kw}" default keyword hai, hata nahi sakte. Sirf apne jode hue hat sakte hain.`;
    if (!extra.includes(kw)) return `❌ "${kw}" nahi mila.`;
    extra = extra.filter(k => k !== kw);
    saveExtra();
    return `✅ "${kw}" hata diya. Total: ${getKeywords().length} keywords`;
}

// .vv keywords | .vv add x | .vv remove x  (plugins/vv.js se bulaya jata hai)
async function handleSub(conn, mek, m, { q, reply }) {
    const parts = String(q || '').trim().split(/\s+/);
    const sub = (parts[0] || '').toLowerCase();
    const arg = parts.slice(1).join(' ');
    if (['keywords', 'list', 'vvkeywords'].includes(sub)) { await reply(listText()); return true; }
    if (sub === 'add') { await reply(addText(arg)); return true; }
    if (['remove', 'del', 'delete'].includes(sub)) { await reply(removeText(arg)); return true; }
    return false;
}

// ── bina prefix wala trigger: main.js owner ke apne message par bulata hai ──
async function maybeTrigger(conn, mek, body) {
    try {
        const word = norm(body);
        if (!word || word.length > 40) return false;
        if (!getKeywords().includes(word)) return false;
        const ctx = getCtx(mek);
        if (!ctx || !ctx.quotedMessage) return false;          // reply hona zaroori hai
        const vv = findCommand('vv');
        if (!vv || typeof vv.function !== 'function') return false;
        const from = mek.key.remoteJid;
        let m = mek;
        try { m = require('../lib/msg').sms(conn, mek); } catch (_) {}
        const reply = (text) => conn.sendMessage(from, { text }, { quoted: mek });
        // 'ok' = chup mode (view-once na ho to kuch nahi bolta), 'vv' = galti par bata deta hai
        const command = CORE.includes(word) ? 'vv' : 'ok';
        await vv.function(conn, mek, m, { from, q: '', args: [], isCreator: true, isOwner: true, reply, command });
        return true;
    } catch (e) {
        console.log('VV keyword trigger error:', e && e.message);
        return false;
    }
}

const ownerOnly = (isOwner, isCreator, reply) => {
    if (isOwner || isCreator) return true;
    reply('❌ Sirf owner use kar sakta hai.');
    return false;
};

cmd({
    pattern: 'vvkeywords',
    alias: ['vvlist', 'viewkeywords'],
    desc: 'View-once trigger keywords ki list (Owner only)',
    use: '.vvkeywords',
    category: 'owner',
    filename: __filename
}, async (conn, mek, m, { reply, isOwner, isCreator }) => {
    if (!ownerOnly(isOwner, isCreator, reply)) return;
    return reply(listText());
});

cmd({
    pattern: 'addkeyword',
    alias: ['addvv', 'newkeyword'],
    desc: 'View-once trigger keyword jodo (Owner only)',
    use: '.addkeyword beautiful',
    category: 'owner',
    filename: __filename
}, async (conn, mek, m, { q, reply, isOwner, isCreator }) => {
    if (!ownerOnly(isOwner, isCreator, reply)) return;
    return reply(addText(q));
});

cmd({
    pattern: 'removekeyword',
    alias: ['removevv', 'delvv', 'deletekeyword'],
    desc: 'Apna jora hua view-once keyword hatao (Owner only)',
    use: '.removekeyword beautiful',
    category: 'owner',
    filename: __filename
}, async (conn, mek, m, { q, reply, isOwner, isCreator }) => {
    if (!ownerOnly(isOwner, isCreator, reply)) return;
    return reply(removeText(q));
});

module.exports = { maybeTrigger, handleSub, getKeywords };
