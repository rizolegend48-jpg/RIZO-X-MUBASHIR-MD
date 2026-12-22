// lib/my-messages.js — owner ke apne bheje hue text messages ka log (opt-in, default OFF).
// Sirf fromMe messages save hote hain (owner ke paired account se bheje gaye). Dusron ke bheje hue messages kabhi store nahi hote.
// Purane messages WhatsApp se nahi laaye jate: enable hone ke baad ke messages hi save hote hain.
// Data data/my-messages.json mein save hota hai. MAX entries ke baad purane automatically hat jate hain.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'my-messages.json');
const MAX = 5000;
const TEXT_MAX = 4000;
let state = { enabled: false, items: [], seq: 0 };
let loaded = false;
let saveTimer = null;

function load() {
    if (loaded) return;
    loaded = true;
    try {
        const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        const items = Array.isArray(d.items) ? d.items.filter(x => x && typeof x.text === 'string').slice(-MAX) : [];
        state = {
            enabled: !!d.enabled,
            items: items.map(x => ({ ...x, chatKey: x.chatKey || x.chatName || 'unknown' })),
            seq: Math.max(Number(d.seq) || 0, ...items.map(x => Number(x.id) || 0))
        };
    } catch (_) { /* file nahi hai ya kharab hai: khaali state se shuru */ }
}

function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 1000);
}
function writeNow() {
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        const tmp = FILE + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(state));
        fs.renameSync(tmp, FILE);   // atomic replace: adhoora file nahi banti
    } catch (_) { /* agla save dobara try karega */ }
}
// Process band hone se pehle pending save likh do
function flush() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; writeNow(); } }

const int = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(n) : d; };
const dayStart = (ymd) => { const d = new Date(ymd + 'T00:00:00'); return isNaN(d) ? null : d.getTime(); };

function isEnabled() { load(); return state.enabled; }
function setEnabled(v) { load(); state.enabled = !!v; save(); return state.enabled; }

function record({ time, chatKey, chatType, chatName, text }) {
    load();
    if (!state.enabled) return false;
    const t = String(text || '').slice(0, TEXT_MAX);
    if (!t.trim()) return false;
    state.items.push({
        id: ++state.seq,
        time: time || new Date().toISOString(),
        chatKey: String(chatKey || chatName || 'unknown').slice(0, 120),
        chatType: chatType === 'group' ? 'group' : 'private',
        chatName: String(chatName || '').slice(0, 100),
        text: t
    });
    if (state.items.length > MAX) state.items.splice(0, state.items.length - MAX);
    save();
    return true;
}

// Filter: chat (chatKey), q (text ya chat naam mein), from / to (YYYY-MM-DD, local date).
function filtered({ chat, q, from, to } = {}) {
    load();
    const needle = String(q || '').trim().toLowerCase();
    const f = dayStart(from || ''), tEnd = dayStart(to || '');
    const toMs = tEnd == null ? null : tEnd + 86400000;   // "to" din ka aakhri ms tak
    return state.items.filter(x => {
        if (chat && x.chatKey !== chat) return false;
        if (needle && !(x.text.toLowerCase().includes(needle) || (x.chatName || '').toLowerCase().includes(needle))) return false;
        const ts = new Date(x.time).getTime();
        if (f != null && ts < f) return false;
        if (toMs != null && ts >= toMs) return false;
        return true;
    });
}

// Newest pehle. before = is id se pehle wale (older page). Limit 1..100.
function list({ before = 0, limit = 50, chat = '', q = '', from = '', to = '' } = {}) {
    load();
    const lim = Math.min(100, Math.max(1, int(limit, 50)));
    let arr = filtered({ chat, q, from, to });
    const total = arr.length;
    if (int(before)) arr = arr.filter(x => x.id < int(before));
    const page = arr.slice(-lim).reverse();
    return {
        enabled: state.enabled,
        total,
        all: state.items.length,
        hasMore: arr.length > page.length,
        items: page
    };
}

// Har chat ka naam, type, message count aur aakhri message ka time. Sabse naye pehle.
function chats() {
    load();
    const m = new Map();
    for (const x of state.items) {
        const c = m.get(x.chatKey) || { chatKey: x.chatKey, chatName: x.chatName, chatType: x.chatType, count: 0, last: '' };
        c.count++;
        if (!c.last || x.time > c.last) { c.last = x.time; c.chatName = x.chatName; }
        m.set(x.chatKey, c);
    }
    return [...m.values()].sort((a, b) => (a.last < b.last ? 1 : -1));
}

// Aaj, pichle 7 din ka breakdown, top 5 chats.
function stats() {
    load();
    const now = new Date();
    const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const perDay = {};
    for (const x of state.items) { const k = dayKey(x.time); perDay[k] = (perDay[k] || 0) + 1; }
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const k = dayKey(d);
        days.push({ day: k, count: perDay[k] || 0 });
    }
    const today = dayKey(now);
    return {
        total: state.items.length,
        today: perDay[today] || 0,
        last7: days.reduce((s, d) => s + d.count, 0),
        days,
        topChats: chats().slice().sort((a, b) => b.count - a.count).slice(0, 5)
    };
}

function remove(id) {
    load();
    const before = state.items.length;
    state.items = state.items.filter(x => x.id !== int(id));
    if (state.items.length !== before) { save(); return true; }
    return false;
}

function clear() { load(); state.items = []; save(); }

// CSV ke liye: quotes escape, formula injection se bachne ke liye = + - @ se shuru hone wali cell ko ' se prefix
function toCsv(items) {
    const cell = v => {
        let s = String(v == null ? '' : v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
    };
    const head = ['id', 'time', 'chat_type', 'chat', 'text'].join(',');
    const rows = items.map(x => [x.id, x.time, x.chatType, x.chatName, x.text].map(cell).join(','));
    return [head, ...rows].join('\r\n');
}

module.exports = { record, list, chats, stats, remove, setEnabled, clear, isEnabled, filtered, toCsv, flush, FILE };
