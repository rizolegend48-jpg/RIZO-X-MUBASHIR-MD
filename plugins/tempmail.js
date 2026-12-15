// plugins/tempmail.js
// TEMP MAIL — free mail.tm API (no API key). Commands:
// .tempmail  → naya temp email   | .tminbox → inbox   | .tmread <no> → mail parho   | .tmdel → email delete
const { cmd } = require('../rizoo');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const API = 'https://api.mail.tm';
const FILE = path.join(__dirname, '..', 'data', 'tempmail.json');
const http = axios.create({ baseURL: API, timeout: 20000, headers: { Accept: 'application/json' } });

// ───────── per-user storage (memory + data/tempmail.json) ─────────
let store = {};
try { store = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (_) { store = {}; }
function save() { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(store)); } catch (_) {} }
const key = (sender) => String(sender || '').split('@')[0].split(':')[0];

// ───────── mail.tm helpers ─────────
const rnd = (n) => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

async function createAccount() {
    const d = await http.get('/domains');
    const list = d.data?.['hydra:member'] || d.data || [];
    const domain = list.find(x => x.isActive !== false)?.domain;
    if (!domain) throw new Error('Koi domain available nahi');
    const address = `rizo${rnd(8)}@${domain}`;
    const password = rnd(14);
    await http.post('/accounts', { address, password });
    const t = await http.post('/token', { address, password });
    return { address, password, token: t.data.token, id: t.data.id, created: Date.now() };
}

async function relogin(acc) {
    const t = await http.post('/token', { address: acc.address, password: acc.password });
    acc.token = t.data.token;
    save();
}

// token expire ho to ek baar dobara login karke retry
async function authed(acc, fn) {
    try { return await fn({ Authorization: `Bearer ${acc.token}` }); }
    catch (e) {
        if (e.response?.status === 401) { await relogin(acc); return await fn({ Authorization: `Bearer ${acc.token}` }); }
        throw e;
    }
}

function errText(e) {
    if (e.response?.status === 429) return 'Server busy hai (rate limit). Thori der baad try karein.';
    return e.response?.data?.['hydra:description'] || e.response?.data?.message || e.message || 'unknown';
}

function ago(iso) {
    const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return `${s}s pehle`;
    if (s < 3600) return `${Math.floor(s / 60)}m pehle`;
    return `${Math.floor(s / 3600)}h pehle`;
}

// ───────── .tempmail ─────────
cmd({
    pattern: 'tempmail',
    alias: ['tmail', 'tempemail', 'newmail'],
    desc: 'Free temporary email banayein (mail.tm)',
    category: 'tools',
    react: '📧',
    filename: __filename
}, async (conn, mek, m, { reply, sender }) => {
    try {
        const k = key(sender);
        if (store[k]) {
            return reply(
`📧 *Aapki Temp Mail pehle se active hai*

✉️ \`${store[k].address}\`

📥 Inbox: *.tminbox*
📖 Parhna: *.tmread <no>*
🗑️ Naya banane ke liye pehle *.tmdel* karein`);
        }
        await reply('⏳ Temp mail ban rahi hai...');
        const acc = await createAccount();
        store[k] = acc;
        save();
        return reply(
`📧 *TEMP MAIL READY*

✉️ \`${acc.address}\`

📥 Inbox dekhne ke liye: *.tminbox*
📖 Mail parhne ke liye: *.tmread 1*
🗑️ Delete: *.tmdel*

⚠️ Sirf OTP/signup ke liye use karein. Bank, password-reset ya zaroori accounts ke liye kabhi nahi — ye mail public service par hoti hai.`);
    } catch (e) {
        return reply(`❌ *Temp mail nahi ban saki*\n${errText(e)}`);
    }
});

// ───────── .tminbox ─────────
cmd({
    pattern: 'tminbox',
    alias: ['tmcheck', 'checkmail', 'tempinbox'],
    desc: 'Temp mail ka inbox dekhein',
    category: 'tools',
    react: '📥',
    filename: __filename
}, async (conn, mek, m, { reply, sender }) => {
    try {
        const acc = store[key(sender)];
        if (!acc) return reply('❌ Pehle *.tempmail* se email banayein.');
        const r = await authed(acc, (h) => http.get('/messages', { headers: h }));
        const msgs = r.data?.['hydra:member'] || r.data || [];
        if (!msgs.length) return reply(`📭 *Inbox khali hai*\n\n✉️ \`${acc.address}\`\n\nMail bhejne ke baad 10-20 second ruk kar dobara *.tminbox* karein.`);
        const lines = msgs.slice(0, 15).map((x, i) =>
            `*${i + 1}.* ${x.subject || '(no subject)'}\n    👤 ${x.from?.address || '?'}  •  🕐 ${ago(x.createdAt)}`);
        return reply(`📥 *INBOX* (${msgs.length})\n✉️ \`${acc.address}\`\n\n${lines.join('\n\n')}\n\n📖 Parhne ke liye: *.tmread <no>*`);
    } catch (e) {
        return reply(`❌ *Inbox nahi khul saka*\n${errText(e)}`);
    }
});

// ───────── .tmread ─────────
cmd({
    pattern: 'tmread',
    alias: ['readmail', 'tmopen'],
    desc: 'Temp mail ka message parhein: .tmread <no>',
    category: 'tools',
    react: '📖',
    filename: __filename
}, async (conn, mek, m, { reply, sender, args }) => {
    try {
        const acc = store[key(sender)];
        if (!acc) return reply('❌ Pehle *.tempmail* se email banayein.');
        const n = parseInt(args[0], 10) || 1;
        const list = await authed(acc, (h) => http.get('/messages', { headers: h }));
        const msgs = list.data?.['hydra:member'] || list.data || [];
        const item = msgs[n - 1];
        if (!item) return reply(`❌ Mail #${n} nahi mili. Pehle *.tminbox* dekhein.`);
        const full = await authed(acc, (h) => http.get(`/messages/${item.id}`, { headers: h }));
        const d = full.data;
        let body = String(d.text || '').trim();
        if (!body && d.html) body = String(Array.isArray(d.html) ? d.html.join('\n') : d.html).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (body.length > 1500) body = body.slice(0, 1500) + '\n...(baqi kaat diya)';
        const otp = body.match(/\b\d{4,8}\b/);
        return reply(
`📖 *MAIL #${n}*

📌 *Subject:* ${d.subject || '(no subject)'}
👤 *From:* ${d.from?.address || '?'}
🕐 ${ago(d.createdAt)}
${otp ? `\n🔑 *Code mila:* \`${otp[0]}\`\n` : ''}
${body || '(khali)'}`);
    } catch (e) {
        return reply(`❌ *Mail nahi khul saki*\n${errText(e)}`);
    }
});

// ───────── .tmdel ─────────
cmd({
    pattern: 'tmdel',
    alias: ['delmail', 'deltempmail'],
    desc: 'Temp mail delete karein',
    category: 'tools',
    react: '🗑️',
    filename: __filename
}, async (conn, mek, m, { reply, sender }) => {
    try {
        const k = key(sender);
        const acc = store[k];
        if (!acc) return reply('❌ Aapki koi temp mail active nahi.');
        try { await authed(acc, (h) => http.delete(`/accounts/${acc.id}`, { headers: h })); } catch (_) {}
        delete store[k];
        save();
        return reply('🗑️ Temp mail delete ho gayi. Nayi ke liye *.tempmail* likhein.');
    } catch (e) {
        return reply(`❌ ${errText(e)}`);
    }
});
