// lib/panel-store.js — web panel ki settings (channels, bot settings, menu style) save + apply karta hai.
// Save: MongoDB (restart/redeploy ke baad bhi rehta hai) + data/panel-settings.json (backup).
// Apply: config / rizo objects runtime par badal deta hai — zyada tar changes bina restart ke chalte hain.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'panel-settings.json');

const BOT_BOOL = ['ANTI_CALL', 'AUTO_VIEW_STATUS', 'AUTO_LIKE_STATUS', 'AUTO_STATUS_REPLY', 'READ_MESSAGE', 'AUTO_TYPING', 'AUTO_RECORDING', 'WELCOME_ENABLE', 'GOODBYE_ENABLE', 'AUTO_FOLLOW_CHANNEL'];
const BOT_TEXT = { BOT_NAME: 60, OWNER_NAME: 60, BOT_FOOTER: 120, PREFIX: 3, REJECT_MSG: 300, AUTO_STATUS_MSG: 100, IMAGE_PATH: 500, CONNECT_VIDEO: 500, CHANNEL_LINK: 300, GROUP_INVITE_LINK: 300, DEFAULT_COUNTRY_CODE: 5 };
const WORK_TYPES = ['public', 'private', 'groups', 'inbox'];
const MENU_TEXT = ['HEADER', 'ALL_TITLE', 'ALL_TITLE_TEXT', 'CATEGORY_TOP', 'CATEGORY_TITLE', 'COMMAND_FIRST', 'COMMAND_ONLY', 'COMMAND', 'COMMAND_LAST', 'CATEGORY_BOTTOM', 'LIST_TOP', 'LIST_TITLE', 'LIST_ITEM', 'LIST_BOTTOM', 'FOOTER'];
const MENU_BOOL = ['USE_STATIC_MENU', 'SORT_COMMANDS', 'SHOW_HIDDEN', 'VIDEO_AS_GIF'];
const MENU_NUM = { LIST_PER_ROW: [1, 6], MAX_CHARS: [500, 6000] };
const FRAME_KEYS = ['TOP', 'HEAD', 'TITLE_PREFIX', 'TITLE_SUFFIX', 'LINE_PREFIX', 'LINE_EMPTY', 'FOOT', 'BOTTOM', 'DEFAULT_TITLE'];
const RESTART = ['UPDATE_CHANNEL_JID'];

let data = {};            // saved overrides
let defaults = null;      // original values (reset ke liye)
let dbLoaded = false;
let autoReactTouched = false;

const str = (v, max) => String(v == null ? '' : v).replace(/\u0000/g, '').slice(0, max);
const jidOf = (v) => { v = String(v || '').trim(); if (!v) return ''; if (!v.endsWith('@newsletter')) v += '@newsletter'; return /^\d{8,25}@newsletter$/.test(v) ? v : ''; };
const linkOf = (v) => { v = String(v || '').trim(); return /^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9_-]{10,60}\/?$/.test(v) ? v : ''; };
const uniq = (a) => [...new Set(a.filter(Boolean))];

function snapshotDefaults() {
    if (defaults) return;
    const config = require('../config'), rizo = require('../rizo');
    defaults = {
        bot: Object.fromEntries([...BOT_BOOL, ...Object.keys(BOT_TEXT)].map(k => [k, config[k]])),
        followChannels: (config.AUTO_FOLLOW_CHANNELS || []).slice(),
        force1: config.FORCE_CHANNEL_1, force2: config.FORCE_CHANNEL_2,
        updateJid: rizo.UPDATE_CHANNEL_JID,
        menu: Object.fromEntries([...MENU_TEXT, ...MENU_BOOL, ...Object.keys(MENU_NUM)].map(k => [k, rizo.MENU[k]])),
        frame: { ...rizo.FRAME },
        connectedLines: rizo.CONNECTED.LINES.slice()
    };
}

// patch ko saaf karke (validate) return karta hai — sirf allowed keys
function sanitize(p) {
    const o = {};
    if (p.channels && typeof p.channels === 'object') {
        const c = p.channels, r = {};
        if (Array.isArray(c.own)) r.own = uniq(c.own.map(jidOf)).slice(0, 50);
        if (Array.isArray(c.followIds)) r.followIds = uniq(c.followIds.map(jidOf)).slice(0, 50);
        if (typeof c.systemAutoFollow === 'boolean') r.systemAutoFollow = c.systemAutoFollow;
        if (typeof c.autoFollow === 'boolean') r.autoFollow = c.autoFollow;
        if (c.force1 !== undefined) r.force1 = c.force1 === '' ? '' : linkOf(c.force1);
        if (c.force2 !== undefined) r.force2 = c.force2 === '' ? '' : linkOf(c.force2);
        if (c.updateJid !== undefined) r.updateJid = jidOf(c.updateJid);
        o.channels = r;
    }
    if (p.bot && typeof p.bot === 'object') {
        const r = {};
        for (const k of BOT_BOOL) if (p.bot[k] !== undefined) r[k] = String(p.bot[k]) === 'true' ? 'true' : 'false';
        for (const [k, max] of Object.entries(BOT_TEXT)) if (typeof p.bot[k] === 'string') r[k] = str(p.bot[k], max);
        if (p.bot.WORK_TYPE !== undefined && WORK_TYPES.includes(p.bot.WORK_TYPE)) r.WORK_TYPE = p.bot.WORK_TYPE;
        o.bot = r;
    }
    if (p.menu && typeof p.menu === 'object') {
        const r = {};
        for (const k of MENU_TEXT) if (typeof p.menu[k] === 'string') r[k] = str(p.menu[k], 1500);
        for (const k of MENU_BOOL) if (typeof p.menu[k] === 'boolean') r[k] = p.menu[k];
        for (const [k, [lo, hi]] of Object.entries(MENU_NUM)) if (p.menu[k] !== undefined) r[k] = Math.min(hi, Math.max(lo, parseInt(p.menu[k], 10) || lo));
        o.menu = r;
    }
    if (p.frame && typeof p.frame === 'object') {
        const r = {};
        for (const k of FRAME_KEYS) if (typeof p.frame[k] === 'string') r[k] = str(p.frame[k], 120);
        o.frame = r;
    }
    if (p.autoReact && typeof p.autoReact === 'object') {
        const c = p.autoReact, r = {};
        if (typeof c.enabled === 'boolean') r.enabled = c.enabled;
        if (Array.isArray(c.channels)) r.channels = uniq(c.channels.map(jidOf)).slice(0, 100);
        if (Array.isArray(c.emojis)) r.emojis = uniq(c.emojis.map(e => String(e || '').trim()).filter(e => e && e.length <= 10 && !/\s/.test(e))).slice(0, 40);
        o.autoReact = r;
    }
    if (Array.isArray(p.connectedLines)) o.connectedLines = p.connectedLines.slice(0, 40).map(l => str(l, 200));
    return o;
}

function apply() {
    snapshotDefaults();
    const config = require('../config'), rizo = require('../rizo');
    const d = data, c = d.channels || {};
    // channels
    config.AUTO_FOLLOW_CHANNELS = c.followIds ? c.followIds.slice() : defaults.followChannels.slice();
    if (c.autoFollow !== undefined) config.AUTO_FOLLOW_CHANNEL = c.autoFollow ? 'true' : 'false';
    config.FORCE_CHANNEL_1 = c.force1 !== undefined ? c.force1 : defaults.force1;
    config.FORCE_CHANNEL_2 = c.force2 !== undefined ? c.force2 : defaults.force2;
    rizo.UPDATE_CHANNEL_JID = c.updateJid || defaults.updateJid;
    // bot settings
    for (const k of Object.keys(defaults.bot)) {
        const v = d.bot && d.bot[k] !== undefined ? d.bot[k] : defaults.bot[k];
        config[k] = v;
        if (k === 'IMAGE_PATH') rizo.IMAGE_PATH = v;
        if (k === 'BOT_NAME') rizo.BOT_NAME = v;
        if (k === 'OWNER_NAME') rizo.OWNER_NAME = v;
    }
    if (d.bot && d.bot.WORK_TYPE) config.WORK_TYPE = d.bot.WORK_TYPE;
    // auto-react channels (lib/auto-chreact.js)
    try {
        const ar = require('./auto-chreact'), st = ar.get(), rizo2 = rizo;
        if (d.autoReact) {
            if (d.autoReact.channels) st.channels = d.autoReact.channels.slice();
            if (d.autoReact.emojis && d.autoReact.emojis.length) st.emojis = d.autoReact.emojis.slice();
            ar.setEnabled(d.autoReact.enabled !== undefined ? d.autoReact.enabled : st.enabled);   // yeh file bhi save kar deta hai
            autoReactTouched = true;
        } else if (autoReactTouched) {   // panel reset: default wapas
            st.channels = rizo2.AUTO_REACT_CHANNELS.slice(); st.emojis = ar.DEFAULT_EMOJIS.slice(); ar.setEnabled(true);
            autoReactTouched = false;
        }
    } catch (e) { console.log('[panel-store] auto-react apply:', e.message); }
    // menu / frame / connected (objects mutate hote hain — baqi files wahi reference padhti hain)
    for (const k of Object.keys(defaults.menu)) rizo.MENU[k] = d.menu && d.menu[k] !== undefined ? d.menu[k] : defaults.menu[k];
    for (const k of Object.keys(defaults.frame)) rizo.FRAME[k] = d.frame && d.frame[k] !== undefined ? d.frame[k] : defaults.frame[k];
    rizo.CONNECTED.LINES = (d.connectedLines || defaults.connectedLines).slice();
}

function current() {
    snapshotDefaults();
    const config = require('../config'), rizo = require('../rizo');
    const sys = require('./system');
    return {
        channels: {
            own: sys.channelList(true), followIds: (config.AUTO_FOLLOW_CHANNELS || []).slice(),
            systemAutoFollow: sys.systemAutoFollowEnabled(), autoFollow: String(config.AUTO_FOLLOW_CHANNEL) === 'true',
            force1: config.FORCE_CHANNEL_1 || '', force2: config.FORCE_CHANNEL_2 || '', updateJid: rizo.UPDATE_CHANNEL_JID
        },
        bot: Object.fromEntries(Object.keys(defaults.bot).map(k => [k, config[k]]).concat([['WORK_TYPE', config.WORK_TYPE]])),
        menu: Object.fromEntries(Object.keys(defaults.menu).map(k => [k, rizo.MENU[k]])),
        frame: { ...rizo.FRAME },
        autoReact: (() => { try { const st = require('./auto-chreact').get(); return { enabled: !!st.enabled, channels: st.channels.slice(), emojis: st.emojis.slice() }; } catch (_) { return { enabled: false, channels: [], emojis: [] }; } })(),
        connectedLines: rizo.CONNECTED.LINES.slice(),
        restartNeeded: RESTART, workTypes: WORK_TYPES
    };
}

function mongoCol() {
    try { const m = require('mongoose'); return m.connection.readyState === 1 ? m.connection.collection('panel_settings') : null; } catch (_) { return null; }
}
async function persist() {
    try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(data, null, 2)); } catch (_) {}
    const col = mongoCol();
    if (col) { try { await col.updateOne({ _id: 'global' }, { $set: { data, at: new Date() } }, { upsert: true }); return 'mongo+file'; } catch (e) { console.log('[panel-store] mongo save failed:', e.message); } }
    return 'file-only';
}
async function loadMongo() {
    const col = mongoCol(); if (!col || dbLoaded) return;
    try { const doc = await col.findOne({ _id: 'global' }); dbLoaded = true; if (doc && doc.data) { data = doc.data; apply(); console.log('[panel-store] settings MongoDB se load hui'); } } catch (_) {}
}

function init() {
    try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { data = {}; }
    try { apply(); } catch (e) { console.log('[panel-store] apply error:', e.message); }
    let tries = 0; const t = setInterval(() => { loadMongo(); if (dbLoaded || ++tries > 40) clearInterval(t); }, 5000); t.unref && t.unref();
}
async function save(patch) {
    const clean = sanitize(patch || {});
    for (const sec of Object.keys(clean)) data[sec] = Array.isArray(clean[sec]) ? clean[sec] : { ...(data[sec] || {}), ...clean[sec] };
    apply();
    return persist();
}
async function reset() { data = {}; apply(); return persist(); }
const get = () => data;

module.exports = { init, save, reset, get, current };
