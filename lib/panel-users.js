// Bot side (Railway): per-user control. Yeh bot project ki lib/ mein copy karo.
// Bot ka code is zip mein nahi tha, isliye neeche ADAPTER mein apne bot ke 4 functions jodne hain.
const fs = require('fs'), path = require('path');
const FILE = path.join(process.cwd(), 'data', 'panel-users.json');
let DB = { banned: [], settings: {} };
try { DB = Object.assign(DB, JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch (_) {}
const save = () => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(DB)); } catch (_) {} };

const ADAPTER = {
  // [{ number:'923001234567', connected:true, uptimeSeconds:123 }]
  listSessions: () => { throw new Error('ADAPTER.listSessions jodo'); },
  disconnect:   async (number) => { throw new Error('ADAPTER.disconnect jodo'); },        // socket band, session rehne do
  remove:       async (number) => { throw new Error('ADAPTER.remove jodo'); },            // logout + session files delete
  sendText:     async (fromNumber, toNumber, text) => { throw new Error('ADAPTER.sendText jodo'); } // user ke apne number se, ya owner se
};

const clean = n => String(n || '').replace(/\D/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));

// Message handler mein lagao:  if (panelUsers.isBanned(senderNumber)) return;
//                             const mine = panelUsers.settingsFor(sessionNumber); // {PREFIX, WORK_TYPE, ANTI_CALL...} global par override
exports.isBanned = n => DB.banned.includes(clean(n));
exports.settingsFor = n => DB.settings[clean(n)] || {};
exports.setAdapter = a => Object.assign(ADAPTER, a);

// panel-api.js ke routes: GET /api/panel/users, POST /api/panel/user, POST /api/panel/broadcast (token check pehle se hota hai)
exports.handle = async (route, method, body = {}) => {
  if (route === 'users' && method === 'GET') {
    const users = ADAPTER.listSessions().map(s => ({ ...s, number: clean(s.number), banned: DB.banned.includes(clean(s.number)), settings: DB.settings[clean(s.number)] || {} }));
    DB.banned.filter(n => !users.some(u => u.number === n)).forEach(n => users.push({ number: n, connected: false, uptimeSeconds: 0, banned: true, settings: {} }));
    return { status: 200, json: { users } };
  }
  if (route === 'user' && method === 'POST') {
    const n = clean(body.number); if (n.length < 8) return { status: 400, json: { error: 'Number galat' } };
    switch (body.action) {
      case 'ban': if (!DB.banned.includes(n)) DB.banned.push(n); save(); await ADAPTER.disconnect(n).catch(() => {}); break;
      case 'unban': DB.banned = DB.banned.filter(x => x !== n); save(); break;
      case 'disconnect': await ADAPTER.disconnect(n); break;
      case 'remove': await ADAPTER.remove(n); delete DB.settings[n]; save(); break;
      case 'settings': DB.settings[n] = body.settings && typeof body.settings === 'object' ? body.settings : {}; save(); break;
      case 'message': { const t = String(body.text || '').slice(0, 2000); if (!t) return { status: 400, json: { error: 'Message khali hai' } }; await ADAPTER.sendText(n, n, t); break; }
      default: return { status: 400, json: { error: 'Unknown action' } };
    }
    return { status: 200, json: { ok: true } };
  }
  if (route === 'broadcast' && method === 'POST') {
    const t = String(body.text || '').slice(0, 2000); if (!t) return { status: 400, json: { error: 'Message khali hai' } };
    const to = ADAPTER.listSessions().map(s => ({ ...s, number: clean(s.number) })).filter(s => !DB.banned.includes(s.number) && (body.target === 'all' || s.connected));
    (async () => { for (const s of to) { try { await ADAPTER.sendText(s.number, s.number, t); } catch (_) {} await wait(2500 + Math.random() * 2000); } })(); // dheere dheere, ban se bachne ke liye
    return { status: 200, json: { queued: to.length } };
  }
  return { status: 404, json: { error: 'Not found' } };
};
