// lib/pic-upload.js — pairing site se "Upload bot pic" (Firebase Storage / Vercel api ke bina)
//   POST /api/pic   Authorization: Bearer <Firebase ID token>, body = JPEG bytes (max 700 KB)  -> { id, url }
//   GET  /api/pic?id=<id>                                                                       -> image
// Login Firebase ID token se verify hota hai (Google ki public keys, koi service account nahi chahiye).
// Image MongoDB mein rehti hai (collection botpics). Env: FIREBASE_PROJECT_ID (default rizo-md), PUBLIC_URL (optional)
const crypto = require('crypto');
const axios = require('axios');
const express = require('express');
const mongoose = require('mongoose');

const PROJECT = process.env.FIREBASE_PROJECT_ID || 'rizo-md';
const MAX = 700 * 1024;
const KEEP = 5;             // har user ki akhri 5 pics
const PER_HOUR = 20;        // har user ke liye ek ghante mein max uploads
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certs = { exp: 0, map: {} };
const b64 = (s) => Buffer.from(String(s), 'base64url');

async function getCerts() {
    if (Date.now() < certs.exp && Object.keys(certs.map).length) return certs.map;
    const r = await axios.get(CERT_URL, { timeout: 10000 });
    const m = /max-age=(\d+)/.exec(String((r.headers && r.headers['cache-control']) || ''));
    certs = { map: r.data || {}, exp: Date.now() + (m ? Number(m[1]) : 3600) * 1000 };
    return certs.map;
}

// Firebase ID token: RS256 signature + aud + iss + exp check. User id (uid) lauta deta hai.
async function verifyIdToken(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw new Error('bad token');
    const header = JSON.parse(b64(parts[0]).toString('utf8'));
    const pay = JSON.parse(b64(parts[1]).toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) throw new Error('bad alg');
    const cert = (await getCerts())[header.kid];
    if (!cert) throw new Error('unknown key');
    const ok = crypto.createVerify('RSA-SHA256').update(parts[0] + '.' + parts[1]).verify(cert, b64(parts[2]));
    if (!ok) throw new Error('bad signature');
    const now = Math.floor(Date.now() / 1000);
    if (pay.aud !== PROJECT || pay.iss !== 'https://securetoken.google.com/' + PROJECT) throw new Error('wrong project');
    if (!pay.exp || pay.exp < now) throw new Error('expired');
    if (pay.iat && pay.iat > now + 300) throw new Error('bad iat');
    const uid = pay.user_id || pay.sub;
    if (!uid || typeof uid !== 'string') throw new Error('no uid');
    return uid;
}

let Pic = null;
const model = () => Pic || (Pic = mongoose.models.BotPic || mongoose.model('BotPic',
    new mongoose.Schema({ _id: String, uid: { type: String, index: true }, data: Buffer, at: Number }, { versionKey: false })));

const hits = new Map();   // uid -> [timestamps]
const limited = (uid) => {
    const now = Date.now();
    const arr = (hits.get(uid) || []).filter(t => now - t < 3600000);
    if (arr.length >= PER_HOUR) { hits.set(uid, arr); return true; }
    arr.push(now); hits.set(uid, arr); return false;
};

const publicBase = (req) => {
    const env = String(process.env.PUBLIC_URL || process.env.SITE_BOT_URL || '').replace(/\/$/, '');
    if (env) return env;
    if (process.env.RAILWAY_PUBLIC_DOMAIN) return 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN;
    const host = req.headers['x-forwarded-host'] || req.headers.host || '';
    return 'https://' + host;
};

module.exports = function mount(router) {
    router.post('/api/pic', express.raw({ type: () => true, limit: '800kb' }), async (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
            if (!m) return res.status(401).json({ error: 'Login karo (token nahi mila).' });
            let uid;
            try { uid = await verifyIdToken(m[1]); }
            catch (_) { return res.status(401).json({ error: 'Login expire ho gaya. Dobara login karo.' }); }
            if (limited(uid)) return res.status(429).json({ error: 'Bahut uploads. Thodi der baad try karo.' });
            if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'Database abhi tayyar nahi. Thodi der baad try karo.' });

            const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
            if (!buf.length) return res.status(400).json({ error: 'Image nahi mili.' });
            if (buf.length > MAX) return res.status(413).json({ error: 'Image 700 KB se badi hai.' });
            if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return res.status(400).json({ error: 'Sirf JPEG image chalegi.' });

            const id = crypto.randomBytes(12).toString('hex');
            const P = model();
            await P.create({ _id: id, uid, data: buf, at: Date.now() });
            try {                                                   // purani pics saaf
                const mine = await P.find({ uid }).select('_id at').lean();
                const old = mine.sort((a, b) => b.at - a.at).slice(KEEP).map(x => x._id);
                if (old.length) await P.deleteMany({ _id: { $in: old } });
            } catch (_) {}
            return res.json({ id, url: `${publicBase(req)}/api/pic?id=${id}` });
        } catch (e) {
            return res.status(500).json({ error: 'Upload fail: ' + (e && e.message ? e.message : 'unknown') });
        }
    });

    router.get('/api/pic', async (req, res) => {
        try {
            if (req.query && req.query.ping) return res.json({ ok: true, via: 'bot', mongo: mongoose.connection.readyState === 1 });
            const id = String((req.query && req.query.id) || '');
            if (!/^[a-f0-9]{24}$/.test(id) || mongoose.connection.readyState !== 1) return res.status(404).end();
            const d = await model().findById(id).lean();
            if (!d || !d.data) return res.status(404).end();
            const buf = Buffer.isBuffer(d.data) ? d.data : Buffer.from(d.data.buffer || d.data);
            res.set({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(buf.length) });
            return res.status(200).end(buf);
        } catch (_) { return res.status(404).end(); }
    });
};
module.exports.verifyIdToken = verifyIdToken;
module.exports._setCerts = (map) => { certs = { map, exp: Date.now() + 3600000 }; };
