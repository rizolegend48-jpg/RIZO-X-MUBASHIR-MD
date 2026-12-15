// lib/panel-api.js — web admin panel ke control endpoints (sab x-panel-token se protected)
const store = require('./panel-store');
const system = require('./system');
const panelUsers = require('./panel-users');

module.exports = function mountPanelApi(router, auth) {
    router.get('/api/panel/settings', auth, (req, res) => {
        res.set('Cache-Control', 'no-store');
        res.json(store.current());
    });

    router.post('/api/panel/settings', auth, async (req, res) => {
        try {
            const saved = await store.save(req.body || {});
            res.json({ ok: true, saved, settings: store.current() });
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    router.post('/api/panel/reset', auth, async (req, res) => {
        try { const saved = await store.reset(); res.json({ ok: true, saved, settings: store.current() }); }
        catch (e) { res.status(500).json({ error: e.message }); }
    });

    // Abhi saare connected sessions se channels follow karao
    router.post('/api/panel/follow-now', auth, async (req, res) => {
        const socks = Array.from((global.activeSockets || new Map()).values()).filter(s => s && typeof s.newsletterFollow === 'function');
        const list = system.channelList();
        res.json({ ok: true, sessions: socks.length, channels: list.length, note: 'Background mein follow ho raha hai' });
        for (const s of socks) { await system.followList(s, list).catch(() => {}); }
    });

    // Users tab (WhatsApp users): list / ban / unban / disconnect / remove / settings / message / broadcast
    const usersRoute = (route, method) => async (req, res) => {
        try { const r = await panelUsers.handle(route, method, req.body || {}); res.status(r.status).json(r.json); }
        catch (e) { res.status(500).json({ error: e.message }); }
    };
    router.get('/api/panel/users', auth, usersRoute('users', 'GET'));
    router.post('/api/panel/user', auth, usersRoute('user', 'POST'));
    router.post('/api/panel/broadcast', auth, usersRoute('broadcast', 'POST'));
};
