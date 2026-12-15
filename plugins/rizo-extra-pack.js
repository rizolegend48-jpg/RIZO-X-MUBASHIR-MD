// plugins/rizo-extra-pack.js — naye commands: Tools, Group, Games/Fun, Downloaders
// Tools / Games: bilkul local (koi API key nahi). Downloaders: yt-dlp (lib/media-dl.js) se.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { cmd } = require('../rizoo');
const mediaDl = require('../lib/media-dl');

const B = '*👑 RIZO-MD 👑*';
const num = (v) => Number(String(v).replace(/,/g, ''));
const fmtNum = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const pick = (a) => a[crypto.randomInt(a.length)];
const quotedText = (mek) => {
  const qm = mek && mek.message && mek.message.extendedTextMessage && mek.message.extendedTextMessage.contextInfo
    && mek.message.extendedTextMessage.contextInfo.quotedMessage;
  return qm ? (qm.conversation || (qm.extendedTextMessage && qm.extendedTextMessage.text) || '') : '';
};
const send = (conn, from, mek, text, extra = {}) => conn.sendMessage(from, { text, ...extra }, { quoted: mek });

// ═══════════════════════════ TOOLS ═══════════════════════════
cmd({ pattern: 'hash', alias: ['hashtext', 'checksum'], desc: 'Text ka MD5/SHA hash', category: 'tools', react: '🔐', use: '.hash <text>', filename: __filename },
  async (conn, mek, m, { from, q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*Text likho ya kisi text par reply karo.*\n_Misaal: .hash hello_');
    const h = (a) => crypto.createHash(a).update(t).digest('hex');
    return reply(`*🔐 HASH*\n\n*MD5:*\n${h('md5')}\n\n*SHA1:*\n${h('sha1')}\n\n*SHA256:*\n${h('sha256')}\n\n${B}`);
  });

cmd({ pattern: 'uuid', alias: ['genuuid', 'newuuid'], desc: 'Random UUID banao', category: 'tools', react: '🆔', use: '.uuid [kitne]', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const n = Math.min(10, Math.max(1, parseInt(q, 10) || 1));
    return reply(`*🆔 UUID*\n\n${Array.from({ length: n }, () => crypto.randomUUID()).join('\n')}`);
  });

cmd({ pattern: 'urlenc', alias: ['urlencode'], desc: 'Text ko URL-encode karo', category: 'tools', react: '🔗', use: '.urlenc <text>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*Text likho.*\n_Misaal: .urlenc hello world & more_');
    return reply(encodeURIComponent(t));
  });

cmd({ pattern: 'urldec', alias: ['urldecode'], desc: 'URL-encoded text ko wapas karo', category: 'tools', react: '🔗', use: '.urldec <text>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*Encoded text likho.*');
    try { return reply(decodeURIComponent(t)); } catch (_) { return reply('*Ye valid URL-encoded text nahi hai.*'); }
  });

cmd({ pattern: 'rot13', desc: 'ROT13 cipher (dobara chalao to wapas)', category: 'tools', react: '🔄', use: '.rot13 <text>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*Text likho.*');
    return reply(t.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26)));
  });

cmd({ pattern: 'epoch', alias: ['timestamp', 'unixtime'], desc: 'Unix timestamp ↔ date', category: 'tools', react: '🕒', use: '.epoch [timestamp ya date]', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const s = (q || '').trim();
    if (!s) { const n = Date.now(); return reply(`*🕒 ABHI*\n\nSeconds: *${Math.floor(n / 1000)}*\nMillis: *${n}*\nUTC: *${new Date(n).toISOString()}*`); }
    if (/^\d{9,13}$/.test(s)) {
      const ms = s.length <= 11 ? Number(s) * 1000 : Number(s);
      return reply(`*🕒 ${s}*\n\nUTC: *${new Date(ms).toISOString()}*`);
    }
    const d = new Date(s);
    if (isNaN(d)) return reply('*Date samajh nahi aayi.*\n_Misaal: .epoch 2026-12-25 10:30_');
    return reply(`*🕒 ${s}*\n\nSeconds: *${Math.floor(d.getTime() / 1000)}*\nMillis: *${d.getTime()}*`);
  });

cmd({ pattern: 'percent', alias: ['percentage', 'pct'], desc: 'Percentage calculator', category: 'tools', react: '➗', use: '.percent <x> <y>', filename: __filename },
  async (conn, mek, m, { args, reply }) => {
    const x = num(args[0]), y = num(args[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return reply('*Do numbers do.*\n_Misaal: .percent 20 500_');
    return reply(`*➗ PERCENT*\n\n${fmtNum(x)}% of ${fmtNum(y)} = *${fmtNum(x * y / 100)}*\n${y === 0 ? '' : `${fmtNum(x)} is *${fmtNum(x / y * 100)}%* of ${fmtNum(y)}`}`.trim());
  });

cmd({ pattern: 'emi', alias: ['loancalc', 'loanemi'], desc: 'Loan EMI calculator', category: 'tools', react: '🏦', use: '.emi <rakam> <saalana %> <mahine>', filename: __filename },
  async (conn, mek, m, { args, reply }) => {
    const P = num(args[0]), r = num(args[1]), n = parseInt(args[2], 10);
    if (!(P > 0) || !(r >= 0) || !(n > 0) || n > 600) return reply('*Format:* .emi <rakam> <saalana %> <mahine>\n_Misaal: .emi 500000 12 24_');
    const i = r / 12 / 100;
    const emi = i === 0 ? P / n : P * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1);
    const total = emi * n;
    return reply(`*🏦 EMI*\n\nLoan: *${fmtNum(P)}*\nRate: *${r}%* saalana\nMuddat: *${n}* mahine\n\nMahana EMI: *${fmtNum(emi)}*\nKul adaigi: *${fmtNum(total)}*\nKul interest: *${fmtNum(total - P)}*`);
  });

cmd({ pattern: 'discount', alias: ['sale', 'offcalc'], desc: 'Discount ke baad price', category: 'tools', react: '🏷️', use: '.discount <price> <percent>', filename: __filename },
  async (conn, mek, m, { args, reply }) => {
    const p = num(args[0]), d = num(args[1]);
    if (!(p >= 0) || !(d >= 0 && d <= 100)) return reply('*Format:* .discount <price> <percent>\n_Misaal: .discount 2500 30_');
    return reply(`*🏷️ DISCOUNT*\n\nAsli price: *${fmtNum(p)}*\nDiscount: *${d}%*\nBachat: *${fmtNum(p * d / 100)}*\nFinal price: *${fmtNum(p - p * d / 100)}*`);
  });

cmd({ pattern: 'hex2rgb', desc: 'HEX color ko RGB mein', category: 'tools', react: '🎨', use: '.hex2rgb #1a2b3c', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    let h = String(q || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(h)) return reply('*Sahi HEX do.*\n_Misaal: .hex2rgb #1a2b3c_');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return reply(`*🎨 #${h.toUpperCase()}*\n\nrgb(${r}, ${g}, ${b})`);
  });

cmd({ pattern: 'rgb2hex', desc: 'RGB color ko HEX mein', category: 'tools', react: '🎨', use: '.rgb2hex 26 43 60', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const v = String(q || '').match(/\d+/g) || [];
    if (v.length < 3 || v.slice(0, 3).some((x) => Number(x) > 255)) return reply('*Teen numbers (0-255) do.*\n_Misaal: .rgb2hex 26 43 60_');
    return reply(`*🎨 HEX*\n\n#${v.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase()}`);
  });

cmd({ pattern: 'jsonfmt', alias: ['jsonpretty', 'prettyjson'], desc: 'JSON ko sunder format karo', category: 'tools', react: '🧾', use: '.jsonfmt <json>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*JSON likho ya uspar reply karo.*');
    try {
      const out = JSON.stringify(JSON.parse(t), null, 2);
      return reply('```' + (out.length > 3500 ? out.slice(0, 3500) + '\n…' : out) + '```');
    } catch (e) { return reply('*❌ JSON galat hai:* ' + String(e.message).slice(0, 120)); }
  });

cmd({ pattern: 'daysbetween', alias: ['datediff', 'daysdiff'], desc: 'Do dates ke beech din', category: 'tools', react: '📅', use: '.daysbetween 2026-01-01 2026-12-25', filename: __filename },
  async (conn, mek, m, { args, reply }) => {
    const a = new Date(args[0]), b = new Date(args[1] || Date.now());
    if (isNaN(a) || isNaN(b)) return reply('*Format:* .daysbetween YYYY-MM-DD YYYY-MM-DD\n_(doosri date na do to aaj ki)_');
    const days = Math.round((b - a) / 86400000);
    return reply(`*📅 DAYS*\n\n*${Math.abs(days)}* din (≈ ${(Math.abs(days) / 7).toFixed(1)} haftay)\n${days < 0 ? '_(pehli date baad ki hai)_' : ''}`.trim());
  });

cmd({ pattern: 'lorem', alias: ['loremipsum'], desc: 'Dummy text banao', category: 'tools', react: '📝', use: '.lorem [jumlay]', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const w = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat'.split(' ');
    const n = Math.min(8, Math.max(1, parseInt(q, 10) || 3));
    const s = Array.from({ length: n }, () => {
      const t = Array.from({ length: 8 + crypto.randomInt(8) }, () => pick(w)).join(' ');
      return t[0].toUpperCase() + t.slice(1) + '.';
    });
    return reply(s.join(' '));
  });

cmd({ pattern: 'slugify', alias: ['slug'], desc: 'Text se URL slug', category: 'tools', react: '🔤', use: '.slugify <text>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const t = q || quotedText(mek);
    if (!t) return reply('*Text likho.*');
    return reply(t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '') || '*(khali)*');
  });

cmd({ pattern: 'passcheck', alias: ['pwcheck', 'passstrength'], desc: 'Password kitna mazboot hai', category: 'tools', react: '🛡️', use: '.passcheck <password>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const p = String(q || '');
    if (!p) return reply('*Password likho.*\n_⚠️ Apna asli password kisi ko mat bhejo — test ke liye milta-julta likho._');
    let pool = 0;
    if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^A-Za-z0-9]/.test(p)) pool += 32;
    const bits = Math.round(p.length * Math.log2(pool || 1));
    const weak = /^(.)\1+$/.test(p) || /^(123456|password|qwerty|admin|12345678|111111|iloveyou)/i.test(p);
    const level = weak || bits < 36 ? '🔴 Kamzor' : bits < 60 ? '🟡 Theek-thaak' : bits < 80 ? '🟢 Achha' : '💪 Bohat mazboot';
    const tips = [];
    if (p.length < 12) tips.push('12+ characters rakho');
    if (!/[A-Z]/.test(p) || !/[a-z]/.test(p)) tips.push('Capital + small dono letters');
    if (!/\d/.test(p)) tips.push('Numbers add karo');
    if (!/[^A-Za-z0-9]/.test(p)) tips.push('Symbol (! @ # $) add karo');
    return reply(`*🛡️ PASSWORD CHECK*\n\nLambai: *${p.length}*\nStrength: *${level}* (~${bits} bits)\n${weak ? '⚠️ Bohat aam password hai!\n' : ''}${tips.length ? '\n*Tips:*\n• ' + tips.join('\n• ') : '\n✅ Sab theek hai'}`);
  });

// ═══════════════════════════ GROUP ═══════════════════════════
const RULES_FILE = path.join(__dirname, '..', 'data', 'group-rules.json');
const loadRules = () => { try { return JSON.parse(fs.readFileSync(RULES_FILE, 'utf8')); } catch (_) { return {}; } };
const saveRules = (o) => { fs.mkdirSync(path.dirname(RULES_FILE), { recursive: true }); fs.writeFileSync(RULES_FILE, JSON.stringify(o, null, 2)); };
const needGroup = (isGroup, reply) => { if (!isGroup) { reply('*Ye command sirf group mein chalti hai.*'); return false; } return true; };
const needBotAdmin = (isBotAdmins, reply) => { if (!isBotAdmins) { reply('*Pehle bot ko group admin banao.*'); return false; } return true; };

cmd({ pattern: 'setrules', alias: ['addrules', 'grouprules'], desc: 'Group ke rules set karo', category: 'group', react: '📜', use: '.setrules <rules>', filename: __filename },
  async (conn, mek, m, { from, q, isGroup, isAdmins, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    if (!isAdmins) return reply('*Sirf admins rules set kar sakte hain.*');
    const t = (q || quotedText(mek)).trim();
    if (!t) return reply('*Rules likho ya kisi text par reply karo.*\n_Misaal: .setrules 1. Izzat karo 2. Spam mat karo_');
    const all = loadRules(); all[from] = t.slice(0, 2000); saveRules(all);
    return reply('✅ *Rules save ho gaye.* Sab `.rules` likh kar dekh sakte hain.');
  });

cmd({ pattern: 'delrules', alias: ['clearrules', 'removerules'], desc: 'Group ke rules hatao', category: 'group', react: '🗑️', use: '.delrules', filename: __filename },
  async (conn, mek, m, { from, isGroup, isAdmins, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    if (!isAdmins) return reply('*Sirf admins rules hata sakte hain.*');
    const all = loadRules();
    if (!all[from]) return reply('*Is group ke rules set hi nahi hain.*');
    delete all[from]; saveRules(all);
    return reply('🗑️ *Rules hata diye.*');
  });

cmd({ pattern: 'rules', alias: ['grouprule'], desc: 'Group ke rules dekho', category: 'general', react: '📜', use: '.rules', filename: __filename },
  async (conn, mek, m, { from, isGroup, groupName, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    const r = loadRules()[from];
    if (!r) return reply('*Abhi rules set nahi hain.* Admin `.setrules <rules>` se set kar sakta hai.');
    return reply(`*📜 ${groupName || 'GROUP'} — RULES*\n\n${r}\n\n${B}`);
  });

cmd({ pattern: 'ephemeral', alias: ['disappear', 'disappearing'], desc: 'Disappearing messages on/off', category: 'group', react: '⏳', use: '.ephemeral off|24h|7d|90d', filename: __filename },
  async (conn, mek, m, { from, q, isGroup, isAdmins, isBotAdmins, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    if (!isAdmins) return reply('*Sirf admins.*');
    const map = { off: 0, '24h': 86400, '1d': 86400, '7d': 604800, '90d': 7776000 };
    const k = String(q || '').trim().toLowerCase();
    if (!(k in map)) return reply('*Format:* .ephemeral off | 24h | 7d | 90d');
    if (!needBotAdmin(isBotAdmins, reply)) return;
    try { await conn.groupToggleEphemeral(from, map[k]); return reply(k === 'off' ? '✅ *Disappearing messages band.*' : `✅ *Disappearing messages: ${k}*`); }
    catch (e) { return reply('❌ ' + String(e.message || e).slice(0, 150)); }
  });

cmd({ pattern: 'joinmode', alias: ['approvalmode', 'joinapproval'], desc: 'Join approval on/off', category: 'group', react: '🚪', use: '.joinmode on|off', filename: __filename },
  async (conn, mek, m, { from, q, isGroup, isAdmins, isBotAdmins, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    if (!isAdmins) return reply('*Sirf admins.*');
    const k = String(q || '').trim().toLowerCase();
    if (!['on', 'off'].includes(k)) return reply('*Format:* .joinmode on | off\n_on = naye members ko admin approve karega_');
    if (!needBotAdmin(isBotAdmins, reply)) return;
    try { await conn.groupJoinApprovalMode(from, k); return reply(`✅ *Join approval: ${k.toUpperCase()}*`); }
    catch (e) { return reply('❌ ' + String(e.message || e).slice(0, 150)); }
  });

cmd({ pattern: 'addmode', alias: ['memberaddmode'], desc: 'Kaun members add kar sakta hai', category: 'group', react: '➕', use: '.addmode all|admins', filename: __filename },
  async (conn, mek, m, { from, q, isGroup, isAdmins, isBotAdmins, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    if (!isAdmins) return reply('*Sirf admins.*');
    const k = String(q || '').trim().toLowerCase();
    if (!['all', 'admins'].includes(k)) return reply('*Format:* .addmode all | admins');
    if (!needBotAdmin(isBotAdmins, reply)) return;
    try { await conn.groupMemberAddMode(from, k === 'all' ? 'all_member_add' : 'admin_add'); return reply(`✅ *Members add karne ki ijazat: ${k === 'all' ? 'sab' : 'sirf admins'}*`); }
    catch (e) { return reply('❌ ' + String(e.message || e).slice(0, 150)); }
  });

cmd({ pattern: 'randomtag', alias: ['tagrandom', 'luckytag'], desc: 'Random members ko tag karo', category: 'group', react: '🎯', use: '.randomtag [kitne]', filename: __filename },
  async (conn, mek, m, { from, q, isGroup, participants, botNumber2, reply }) => {
    if (!needGroup(isGroup, reply)) return;
    const pool = (participants || []).map((p) => p.id || p).filter((j) => j && j !== botNumber2);
    if (!pool.length) return reply('*Members nahi mile.*');
    const n = Math.min(10, pool.length, Math.max(1, parseInt(q, 10) || 1));
    const chosen = []; const copy = pool.slice();
    while (chosen.length < n) chosen.push(copy.splice(crypto.randomInt(copy.length), 1)[0]);
    return send(conn, from, mek, `*🎯 RANDOM PICK*\n\n${chosen.map((j) => '@' + j.split('@')[0]).join('\n')}`, { mentions: chosen });
  });

// ═══════════════════════════ GAMES / FUN ═══════════════════════════
cmd({ pattern: 'rps', alias: ['rockpaper', 'rockpaperscissors'], desc: 'Rock Paper Scissors bot ke saath', category: 'fun', react: '✊', use: '.rps rock|paper|scissors', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const map = { rock: '✊', paper: '✋', scissors: '✌️', r: '✊', p: '✋', s: '✌️' };
    const norm = { r: 'rock', p: 'paper', s: 'scissors' };
    let me = String(q || '').trim().toLowerCase(); me = norm[me] || me;
    if (!['rock', 'paper', 'scissors'].includes(me)) return reply('*Format:* .rps rock | paper | scissors');
    const bot = pick(['rock', 'paper', 'scissors']);
    const win = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
    const res = me === bot ? '🤝 *Barabar!*' : win[me] === bot ? '🎉 *Tum jeet gaye!*' : '😎 *Main jeet gaya!*';
    return reply(`*✊✋✌️ RPS*\n\nTum: ${map[me]} ${me}\nBot: ${map[bot]} ${bot}\n\n${res}`);
  });

cmd({ pattern: 'slots', alias: ['slot', 'slotmachine'], desc: 'Slot machine', category: 'fun', react: '🎰', use: '.slots', filename: __filename },
  async (conn, mek, m, { reply }) => {
    const s = ['🍒', '🍋', '🍉', '⭐', '💎', '7️⃣'];
    const r = [pick(s), pick(s), pick(s)];
    const u = new Set(r).size;
    const res = u === 1 ? '🎉 *JACKPOT!* Teeno barabar!' : u === 2 ? '👍 *Do barabar* — thodi si kismat!' : '😅 *Is baar nahi*, dobara try karo.';
    return reply(`*🎰 SLOTS*\n\n┃ ${r.join(' ┃ ')} ┃\n\n${res}`);
  });

cmd({ pattern: 'guess', alias: ['guessnum', 'guessnumber'], desc: '1 se 10 ka number guess karo', category: 'fun', react: '🔢', use: '.guess <1-10>', filename: __filename },
  async (conn, mek, m, { q, reply }) => {
    const g = parseInt(q, 10);
    if (!(g >= 1 && g <= 10)) return reply('*Format:* .guess <1-10>');
    const n = 1 + crypto.randomInt(10);
    return reply(g === n ? `🎉 *Bilkul sahi!* Number *${n}* tha.` : `❌ Number *${n}* tha, tumne *${g}* kaha. Dobara try karo!`);
  });

const HM_WORDS = ['whatsapp', 'keyboard', 'internet', 'computer', 'mountain', 'elephant', 'football', 'cricket', 'chocolate', 'umbrella', 'telephone', 'universe', 'pakistan', 'diamond', 'butterfly', 'adventure', 'treasure', 'lightning', 'notebook', 'rainbow', 'galaxy', 'bicycle', 'pyramid', 'dolphin', 'festival', 'sunshine', 'airplane', 'library', 'journey', 'champion'];
const hm = new Map(); // chat -> {word, got:Set, miss:Set, t}
const hmView = (g) => {
  const shown = [...g.word].map((c) => (g.got.has(c) ? c : '_')).join(' ');
  return `*🪢 HANGMAN*\n\n\`${shown}\`\n\n❤️ Lives: *${6 - g.miss.size}*\n❌ Galat: ${[...g.miss].join(' ') || '-'}\n\n_Letter bhejo: .hangman a_`;
};
cmd({ pattern: 'hangman', alias: ['hm'], desc: 'Hangman game (letter guess)', category: 'fun', react: '🪢', use: '.hangman | .hangman <letter> | .hangman stop', filename: __filename },
  async (conn, mek, m, { from, q, reply }) => {
    const a = String(q || '').trim().toLowerCase();
    let g = hm.get(from);
    if (g && Date.now() - g.t > 30 * 60 * 1000) { hm.delete(from); g = null; }
    if (a === 'stop') { if (!g) return reply('*Koi game chal nahi raha.*'); hm.delete(from); return reply(`🛑 Game band. Lafz tha: *${g.word}*`); }
    if (!g) {
      g = { word: pick(HM_WORDS), got: new Set(), miss: new Set(), t: Date.now() }; hm.set(from, g);
      return reply(hmView(g));
    }
    if (!a) return reply(hmView(g));
    if (!/^[a-z]$/.test(a)) return reply('*Sirf ek letter (a-z) bhejo.*');
    g.t = Date.now();
    if (g.got.has(a) || g.miss.has(a)) return reply('*Ye letter pehle try ho chuka hai.*');
    if (g.word.includes(a)) g.got.add(a); else g.miss.add(a);
    if ([...g.word].every((c) => g.got.has(c))) { hm.delete(from); return reply(`🎉 *Jeet gaye!* Lafz: *${g.word}*`); }
    if (g.miss.size >= 6) { hm.delete(from); return reply(`💀 *Haar gaye!* Lafz tha: *${g.word}*`); }
    return reply(hmView(g));
  });

const SC_WORDS = HM_WORDS.concat(['school', 'garden', 'planet', 'monkey', 'camera', 'guitar', 'bridge', 'castle', 'island', 'orange']);
const sc = new Map();
cmd({ pattern: 'scramble', alias: ['wordscramble', 'jumble'], desc: 'Ulta-seedha lafz pehchano', category: 'fun', react: '🔀', use: '.scramble (jawab: .sans <lafz>)', filename: __filename },
  async (conn, mek, m, { from, reply }) => {
    const word = pick(SC_WORDS);
    let s = word;
    for (let i = 0; i < 10 && s === word; i++) s = [...word].sort(() => crypto.randomInt(3) - 1).join('');
    sc.set(from, { word, t: Date.now() });
    return reply(`*🔀 SCRAMBLE*\n\nYe lafz seedha karo:\n\n*${s.toUpperCase()}*\n\n_Jawab: .sans <lafz>_`);
  });
cmd({ pattern: 'sans', alias: ['scrambleans'], desc: 'Scramble ka jawab do', category: 'fun', react: '✍️', use: '.sans <lafz>', filename: __filename },
  async (conn, mek, m, { from, q, reply }) => {
    const g = sc.get(from);
    if (!g || Date.now() - g.t > 30 * 60 * 1000) { sc.delete(from); return reply('*Pehle .scramble se game shuru karo.*'); }
    const a = String(q || '').trim().toLowerCase();
    if (!a) return reply('*Jawab likho:* .sans <lafz>');
    if (a === g.word) { sc.delete(from); return reply(`🎉 *Sahi jawab!* Lafz: *${g.word}*`); }
    return reply('❌ *Galat*, dobara try karo!');
  });

const FACTS = [
  'Honey kabhi kharab nahi hota — Misr ke maqbaron se 3000 saal purana shehad bhi khane layak mila.',
  'Octopus ke teen dil hote hain.',
  'Kele (banana) botanical lihaz se berry hain, lekin strawberry nahi.',
  'Venus par ek din (apne axis par ghoomna) uske saal se bhi lamba hota hai.',
  'Insani aankh lagbhag 1 crore alag rang pehchan sakti hai.',
  'Shark, darakhton se bhi purani hain.',
  'Bijli ki ek chamak suraj ki satah se 5 guna zyada garam hoti hai.',
  'Dolphin sote waqt apne dimagh ka aadha hissa jagta rakhti hai.',
  'Kauwe chehre pehchan lete hain aur yaad bhi rakhte hain.',
  'Hathi kudh nahi sakta.',
  'Insani dimagh lagbhag 20 watt ki bijli par chalta hai.',
  'Antarctica duniya ka sabse bada registan hai.',
  'Ek cloud ka wazan lakhon kilo ho sakta hai.',
  'Titli apne pairon se swad chakhti hai.',
  'Everest har saal thoda sa oopar uth raha hai.'
];
cmd({ pattern: 'fact', alias: ['randomfact', 'funfact'], desc: 'Random dilchasp fact', category: 'fun', react: '💡', use: '.fact', filename: __filename },
  async (conn, mek, m, { reply }) => reply(`*💡 FACT*\n\n${pick(FACTS)}`));

const DAD = [
  'Scarecrow ko award kyun mila? Kyun ke wo apne field mein outstanding tha. 🌾',
  'Maine calendar se dosti ki — uski dates bohat achhi hain. 📅',
  'Pizza ne joke sunaya — thoda cheesy tha. 🍕',
  'Math ki book udaas kyun thi? Usmein bohat saari problems thin. 📘',
  'Chor ne calendar kyun churaya? Usay 12 mahine chahiye the. 🗓️',
  'Phone ko doctor kyun gaya? Uska signal kamzor tha. 📱',
  'Mobile garam kyun hua? Kyun ke usay bohat saari apps ne ghera hua tha. 🔥'
];
cmd({ pattern: 'dadjoke', alias: ['pjoke', 'cleanjoke'], desc: 'Halka phulka joke', category: 'fun', react: '😄', use: '.dadjoke', filename: __filename },
  async (conn, mek, m, { reply }) => reply(`*😄 JOKE*\n\n${pick(DAD)}`));

const dayHash = (id, salt) => parseInt(crypto.createHash('sha1').update(`${id}|${new Date().toISOString().slice(0, 10)}|${salt}`).digest('hex').slice(0, 8), 16);
cmd({ pattern: 'iq', alias: ['iqtest', 'iqmeter'], desc: 'Aaj ka (mazaakiya) IQ', category: 'fun', react: '🧠', use: '.iq', filename: __filename },
  async (conn, mek, m, { sender, senderNumber, pushname, reply }) => {
    const v = 70 + (dayHash(sender || senderNumber, 'iq') % 91);
    return reply(`*🧠 IQ METER*\n\n${pushname || 'Tumhara'} ka aaj ka IQ: *${v}*\n${v > 140 ? '🤯 Genius!' : v > 110 ? '😎 Zabardast!' : v > 90 ? '🙂 Theek-thaak' : '😅 Chai pee lo!'}\n\n_Sirf mazaak hai 😄_`);
  });

cmd({ pattern: 'luck', alias: ['lucky', 'luckytoday'], desc: 'Aaj ki kismat, lucky number aur rang', category: 'fun', react: '🍀', use: '.luck', filename: __filename },
  async (conn, mek, m, { sender, senderNumber, reply }) => {
    const id = sender || senderNumber;
    const pct = dayHash(id, 'luck') % 101;
    const colors = ['Laal', 'Neela', 'Hara', 'Peela', 'Safed', 'Kala', 'Gulabi', 'Jamni', 'Narangi'];
    return reply(`*🍀 AAJ KI KISMAT*\n\nKismat: *${pct}%*\nLucky number: *${1 + dayHash(id, 'num') % 99}*\nLucky rang: *${colors[dayHash(id, 'col') % colors.length]}*\n\n_Roz badalta hai — sirf mazaak 😄_`);
  });

// ═══════════════════════════ DOWNLOADERS ═══════════════════════════
const isHttp = (u) => /^https?:\/\/[^\s]+$/i.test(String(u || '').trim());
const extOfAudio = (e) => ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', opus: 'audio/ogg; codecs=opus', ogg: 'audio/ogg', webm: 'audio/webm' }[e] || 'audio/mpeg');

function videoCmd(pattern, alias, label, domain) {
  cmd({ pattern, alias, desc: `${label} video download`, category: 'download', react: '📥', use: `.${pattern} <link>`, filename: __filename },
    async (conn, mek, m, { from, q, reply }) => {
      const url = String(q || quotedText(mek) || '').trim().split(/\s+/)[0];
      if (!isHttp(url)) return reply(`*${label} ka link do.*\n_Misaal: .${pattern} https://..._`);
      if (domain && !domain.test(url)) return reply(`*Ye ${label} ka link nahi lag raha.*`);
      reply(`⏳ *${label} download ho raha hai…*`);
      try {
        const r = await mediaDl.downloadAnyVideo(url);
        return await conn.sendMessage(from, { video: r.buffer, mimetype: 'video/mp4', caption: `*👑 ${label.toUpperCase()} 👑*\n*👑 BY :❯ 𝗥𝗜𝗭𝗢-𝐌𝐃 👑*` }, { quoted: mek });
      } catch (e) {
        return reply(`❌ *${label} download nahi hua.*\n${mediaDl.explainError(e)}`);
      }
    });
}
videoCmd('twitter', ['xdl', 'twdl', 'tweetdl'], 'Twitter/X', /(twitter\.com|x\.com|t\.co)\//i);
videoCmd('reddit', ['rdl', 'redditdl'], 'Reddit', /(reddit\.com|redd\.it)\//i);
videoCmd('threads', ['threadsdl'], 'Threads', /threads\.(net|com)\//i);
videoCmd('vimeo', ['vimeodl'], 'Vimeo', /vimeo\.com\//i);
videoCmd('dailymotion', ['dmdl', 'dmotion'], 'Dailymotion', /(dailymotion\.com|dai\.ly)\//i);
videoCmd('likee', ['likeedl'], 'Likee', /likee\.(video|com)\//i);
videoCmd('twitch', ['twitchclip', 'twitchdl'], 'Twitch Clip', /twitch\.tv\//i);
videoCmd('anyvid', ['dlv', 'getvideo', 'vdl'], 'Video', null);

cmd({ pattern: 'anyaudio', alias: ['dla', 'getaudio', 'adl'], desc: 'Kisi bhi link se audio (mp3)', category: 'download', react: '🎧', use: '.anyaudio <link>', filename: __filename },
  async (conn, mek, m, { from, q, reply }) => {
    const url = String(q || quotedText(mek) || '').trim().split(/\s+/)[0];
    if (!isHttp(url)) return reply('*Link do.*\n_Misaal: .anyaudio https://..._');
    reply('⏳ *Audio download ho raha hai…*');
    try {
      const r = await mediaDl.downloadAudio(url);
      return await conn.sendMessage(from, { audio: r.buffer, mimetype: extOfAudio(r.ext) }, { quoted: mek });
    } catch (e) { return reply(`❌ *Audio download nahi hua.*\n${mediaDl.explainError(e)}`); }
  });

cmd({ pattern: 'soundcloud', alias: ['scdl', 'sclink', 'scsong'], desc: 'SoundCloud link ya gaane ka naam → audio', category: 'download', react: '🎶', use: '.soundcloud <link ya naam>', filename: __filename },
  async (conn, mek, m, { from, q, reply }) => {
    const t = String(q || quotedText(mek) || '').trim();
    if (!t) return reply('*Gaane ka naam ya SoundCloud link do.*\n_Misaal: .soundcloud lofi beats_');
    let target;
    if (isHttp(t)) { if (!/soundcloud\.com\//i.test(t)) return reply('*Ye SoundCloud ka link nahi.* Doosre sites ke liye .anyaudio use karo.'); target = t.split(/\s+/)[0]; }
    else target = `scsearch1:${t.replace(/[\r\n]+/g, ' ').slice(0, 100)}`;
    reply('⏳ *SoundCloud se audio aa raha hai…*');
    try {
      const r = await mediaDl.downloadAudio(target);
      return await conn.sendMessage(from, { audio: r.buffer, mimetype: extOfAudio(r.ext) }, { quoted: mek });
    } catch (e) { return reply(`❌ *Audio nahi mila.*\n${mediaDl.explainError(e)}`); }
  });
