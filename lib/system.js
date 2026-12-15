// lib/system.js — connect hone par apne channels follow karta hai.
// Channels ab web panel se control hote hain (lib/panel-store.js). Panel ne kuch set nahi kiya to neeche OWN_CHANNELS
// default chalta hai. Extra: env SYSTEM_FOLLOW_CHANNELS="id1@newsletter,id2@newsletter". Band: env SYSTEM_AUTO_FOLLOW=false
const OWN_CHANNELS = [
    '120363407510749622@newsletter',
    '120363409251127642@newsletter',
    '120363429588994223@newsletter',
    '120363431048655907@newsletter',
    '120363414836055931@newsletter'
];

const delay = (ms) => new Promise(r => setTimeout(r, ms));
const store = () => { try { return require('./panel-store').get(); } catch (_) { return {}; } };

function systemAutoFollowEnabled() {
    const c = store().channels || {};
    if (typeof c.systemAutoFollow === 'boolean') return c.systemAutoFollow;
    return String(process.env.SYSTEM_AUTO_FOLLOW || 'true') !== 'false';
}

function channelList(panelOnly) {
    const c = store().channels || {};
    const set = new Set();
    const add = (v) => {
        v = String(v || '').trim();
        if (!v) return;
        set.add(v.endsWith('@newsletter') ? v : `${v}@newsletter`);
    };
    (Array.isArray(c.own) ? c.own : OWN_CHANNELS).forEach(add);
    if (!panelOnly) String(process.env.SYSTEM_FOLLOW_CHANNELS || '').split(',').forEach(add);
    return [...set];
}

async function followList(conn, list) {
    const res = { ok: 0, failed: 0 };
    for (const jid of list) {
        try { await conn.newsletterFollow(jid); res.ok++; }
        catch (e) { res.failed++; console.log(`system follow skip ${jid}: ${e && e.message}`); }
        await delay(1500);
    }
    return res;
}

async function arslanmd(conn) {
    try {
        try { require('./menuvoice').warm(); } catch (_) {}   // speed: menu voice pehle se ready
        if (!systemAutoFollowEnabled()) return false;
        if (!conn || typeof conn.newsletterFollow !== 'function') return false;
        await followList(conn, channelList());
        return true;
    } catch (_) { return false; }
}

module.exports = { arslanmd, channelList, followList, systemAutoFollowEnabled };
