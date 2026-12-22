// lib/scheduler.js — owner ke apne account se scheduled messages.
// Har job: session number, target JID, text, runAt. Due hone par wahi session sendMessage karta hai.
// Owner gate har send par dobara check hota hai (session number OWNER list mein ho). Message text log nahi hota.
// Jobs data/schedules.json mein save hote hain (atomic write), taake restart par pending jobs na jayein.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'schedules.json');
const MAX_PENDING = 200;
const KEEP_DONE = 100;
const MAX_AHEAD_MS = 30 * 24 * 3600 * 1000;
const TICK_MS = 15000;

let jobs = [];
let seq = 0;
let loaded = false;
let timer = null;
let deps = { getSocket: () => null, isOwner: () => false };

function load() {
    if (loaded) return;
    loaded = true;
    try {
        const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        jobs = Array.isArray(d.jobs) ? d.jobs.filter(j => j && j.id) : [];
        seq = Math.max(Number(d.seq) || 0, ...jobs.map(j => Number(j.id) || 0));
    } catch (_) { /* file nahi: khaali */ }
}
function persist() {
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        const tmp = FILE + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ seq, jobs }));
        fs.renameSync(tmp, FILE);
    } catch (_) { /* agla tick dobara try karega */ }
}
function trimDone() {
    const done = jobs.filter(j => j.status !== 'pending');
    if (done.length > KEEP_DONE) {
        const drop = new Set(done.sort((a, b) => a.id - b.id).slice(0, done.length - KEEP_DONE).map(j => j.id));
        jobs = jobs.filter(j => !drop.has(j.id));
    }
}

const clean = v => String(v || '').replace(/\D/g, '');

function add({ number, to, text, runAt }) {
    load();
    const sessionNum = clean(number);
    if (!deps.isOwner(sessionNum)) throw Object.assign(new Error('Ye number owner nahi hai'), { status: 403 });
    const t = String(text || '').trim().slice(0, 4000);
    if (!t) throw Object.assign(new Error('Message khali hai'), { status: 400 });
    const when = new Date(runAt).getTime();
    if (!Number.isFinite(when)) throw Object.assign(new Error('Time sahi nahi (ISO format)'), { status: 400 });
    const now = Date.now();
    if (when < now + 60000) throw Object.assign(new Error('Time abhi se kam se kam 1 minute aage hona chahiye'), { status: 400 });
    if (when > now + MAX_AHEAD_MS) throw Object.assign(new Error('30 din se zyada aage ka schedule nahi ho sakta'), { status: 400 });
    const jid = String(to || '').trim();
    if (!/^[0-9]{8,15}@s\.whatsapp\.net$|^[0-9-]{8,40}@g\.us$|^[0-9]{8,40}@newsletter$/.test(jid)) {
        throw Object.assign(new Error('Target sahi nahi (number/group/channel JID)'), { status: 400 });
    }
    if (jobs.filter(j => j.status === 'pending').length >= MAX_PENDING) {
        throw Object.assign(new Error(`Ek saath ${MAX_PENDING} se zyada pending jobs nahi ho sakte`), { status: 409 });
    }
    const job = { id: ++seq, number: sessionNum, to: jid, text: t, runAt: new Date(when).toISOString(), status: 'pending', createdAt: new Date().toISOString() };
    jobs.push(job);
    persist();
    return job;
}

function list() {
    load();
    return jobs.slice().sort((a, b) => (a.runAt < b.runAt ? -1 : 1)).map(j => ({ ...j, text: j.text }));
}

function cancel(id) {
    load();
    const j = jobs.find(x => x.id === Number(id));
    if (!j) return false;
    if (j.status !== 'pending') throw Object.assign(new Error('Ye job pehle hi ho chuka hai'), { status: 409 });
    jobs = jobs.filter(x => x.id !== Number(id));
    persist();
    return true;
}

// Ek tick: due jobs bhejo. sendFn injectable (tests ke liye).
async function tick(now = Date.now(), sendFn) {
    load();
    const due = jobs.filter(j => j.status === 'pending' && new Date(j.runAt).getTime() <= now);
    for (const j of due) {
        try {
            if (!deps.isOwner(j.number)) throw new Error('Session owner list mein nahi hai');
            const sock = deps.getSocket(j.number);
            if (!sock || !sock.user) throw new Error('Session connected nahi hai');
            const send = sendFn || ((jid, text) => sock.sendMessage(jid, { text }));
            await send(j.to, j.text, sock);
            j.status = 'sent';
            j.sentAt = new Date().toISOString();
        } catch (e) {
            j.status = 'failed';
            j.error = String((e && e.message) || e).slice(0, 160);
        }
        delete j.text;   // sent/failed job ka text disk par nahi rehta
    }
    if (due.length) { trimDone(); persist(); }
    return due.length;
}

function start(options) {
    deps = { ...deps, ...options };
    if (timer) return;
    timer = setInterval(() => { tick().catch(() => {}); }, TICK_MS);
    if (timer.unref) timer.unref();
}
function stop() { if (timer) clearInterval(timer); timer = null; }

module.exports = { add, list, cancel, tick, start, stop, FILE };
