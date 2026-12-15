// lib/instance-lock.js
// Ek waqt mein sirf EK bot instance WhatsApp sessions chalaye.
// Redeploy par Railway naya container chalu karta hai jabke purana abhi chal raha hota hai: agar dono ek hi
// session (creds) se jud jayein to WhatsApp 440/401 deta hai aur session "unlink" ho jati hai.
// Yahan MongoDB mein ek chhota "lease" hai: naya instance tab tak sessions start nahi karta jab tak purana
// instance band hokar lease chhod na de (SIGTERM par foran release, crash par 30s mein khud expire).
// MongoDB na ho / na chale to ye kuch nahi roakta (fail-open), bot pehle jaisa chalta hai.
const crypto = require('crypto');
let mongoose = null;
try { mongoose = require('mongoose'); } catch (_) {}

const ID = process.env.RAILWAY_DEPLOYMENT_ID || crypto.randomBytes(6).toString('hex');
const LEASE_MS = Math.max(10000, Number(process.env.INSTANCE_LEASE_MS) || 30000);   // beat (8s) se bada hona zaroori
const BEAT_MS = 8000;
const DOC = 'sessions';

let leader = false, beat = null, lostCb = null, released = false;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function col(override) {
    if (override) return override;
    try {
        const c = mongoose && mongoose.connection;
        return c && c.readyState === 1 && c.db ? c.db.collection('bot_lock') : null;
    } catch (_) { return null; }
}

// true = lease mili | false = kisi aur ke paas hai | null = MongoDB tayyar nahi
async function tryAcquire(c) {
    const k = col(c);
    if (!k) return null;
    const now = Date.now();
    try {
        await k.findOneAndUpdate(
            { _id: DOC, $or: [{ until: { $lt: now } }, { owner: ID }] },
            { $set: { owner: ID, until: now + LEASE_MS, at: new Date() } },
            { upsert: true }
        );
        return true;
    } catch (e) {
        if (e && (e.code === 11000 || /E11000|duplicate key/i.test(String(e.message)))) return false;   // doosre ke paas hai
        return null;
    }
}

function startBeat(c, log) {
    if (beat) return;
    beat = setInterval(async () => {
        const k = col(c);
        if (!k || released) return;
        try {
            const r = await k.updateOne({ _id: DOC, owner: ID }, { $set: { until: Date.now() + LEASE_MS } });
            const matched = r && (r.matchedCount !== undefined ? r.matchedCount : r.n);
            if (matched === 0) {                       // lease kisi aur instance ne le li
                leader = false;
                if (log) log('Lease doosri instance ke paas gayi — sessions band kar raha hoon', 'warning');
                if (lostCb) { try { lostCb(); } catch (_) {} }
            }
        } catch (_) { /* MongoDB hiccup: leader hi rehte hain, agli beat par dobara */ }
    }, BEAT_MS);
    if (beat.unref) beat.unref();
}

// Lease milne tak intezar. Mongo 20s tak na mile (ya na ho) to fail-open.
async function waitForLease({ log, collection } = {}) {
    const t0 = Date.now();
    let warned = 0;
    for (;;) {
        const r = await tryAcquire(collection);
        if (r === true) {
            leader = true; startBeat(collection, log);
            if (log && Date.now() - t0 > 1500) log(`Purani instance band hui — lease mil gayi (${Math.round((Date.now() - t0) / 1000)}s)`, 'success');
            return 'acquired';
        }
        if (r === null) {
            if (Date.now() - t0 > 20000) { leader = true; if (log) log('MongoDB lease check nahi ho saka — bina lock ke chal raha hoon', 'warning'); return 'no-db'; }
        } else if (log && Date.now() - warned > 30000) {
            warned = Date.now();
            log('Purani instance abhi sessions chala rahi hai — uske band hone ka intezar (naye deploy ke liye normal hai)', 'info');
        }
        await sleep(2000);
    }
}

async function release(collection) {
    released = true;
    leader = false;
    if (beat) { clearInterval(beat); beat = null; }
    const k = col(collection);
    if (!k) return false;
    try { await k.deleteOne({ _id: DOC, owner: ID }); return true; } catch (_) { return false; }
}

module.exports = {
    waitForLease, release, tryAcquire,
    isLeader: () => leader,
    onLost: (fn) => { lostCb = fn; },
    id: ID
};
