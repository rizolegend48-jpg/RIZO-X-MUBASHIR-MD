// lib/menubox.js — ".menu" ka upar wala info box (RIZO MINI BOT style)
const fs = require('fs');
const path = require('path');

const DEFAULT_TITLE = '𝐑𝐈𝐙𝐎 𝐌𝐈𝐍𝐈 𝐁𝐎𝐓';

// digits -> 𝟎-𝟗 (bold), letters -> 𝗔-𝗭 / 𝗮-𝘇 (sans bold)
const bold = (t) => String(t).replace(/[A-Za-z0-9]/g, (c) => {
    const k = c.charCodeAt(0);
    if (k >= 65 && k <= 90) return String.fromCodePoint(0x1D5D4 + k - 65);
    if (k >= 97 && k <= 122) return String.fromCodePoint(0x1D5EE + k - 97);
    return String.fromCodePoint(0x1D7CE + k - 48);
});

function version() {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version || ''; } catch (_) { return ''; }
}

function uptime() {
    const s = Math.floor(process.uptime());
    return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m ${s % 60}s`;
}

// Pakistan live time (Asia/Karachi), jaise 06:17:30 AM
function pkTime() {
    try { return new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Karachi', hour12: true }); }
    catch (_) { return new Date().toLocaleTimeString('en-US', { hour12: true }); }
}

// Design rizo.js ke MENU.HEADER mein hai (wahin se badlein)
function buildMenuBox({ title, owner, totalCommands, mode, prefix }) {
    const MENU = require('../rizo').MENU;
    const vars = {
        BOT: title || DEFAULT_TITLE, OWNER: owner || '𝗥𝗜𝗭𝗢 𝗨𝗟𝗟𝗔𝗛', PLATFORM: 'WHATSAPP',
        COUNT: bold(totalCommands), MODE: bold(String(mode || 'public').toUpperCase()),
        PREFIX: prefix || '.', TIME: pkTime(), UPTIME: uptime(), VERSION: bold(version())
    };
    return String(MENU.HEADER).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
}

module.exports = { buildMenuBox, DEFAULT_TITLE, pkTime };
