// plugins/tools-games-pack.js — naye tools aur games
// TOOLS: .crypto  .zodiac  .numinfo  .factorial  .fibo  .tip  .compound  .reverse  .vowels  .pi
// GAMES: .ttt (bot ke saath tic-tac-toe)  .spin  .mathquiz / .mathans  .rizz  .personality
const axios = require('axios');
const { randomInt } = require('crypto');
const { cmd } = require('../rizoo');

const pick = (a) => a[randomInt(a.length)];
const num = (v) => Number(String(v || '').replace(/,/g, ''));
const fmt = (n, d = 2) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d });
const wrap = (fn) => async (conn, mek, m, ctx) => {
  try { return await fn(conn, mek, m, ctx); }
  catch (e) { return ctx.reply('❌ ' + String((e && e.message) || e).slice(0, 160)); }
};
const T = { category: 'tools', filename: __filename };
const F = { category: 'fun', filename: __filename };

/* ------------------------------ TOOLS ------------------------------ */
const COINS = { btc: 'bitcoin', eth: 'ethereum', bnb: 'binancecoin', sol: 'solana', xrp: 'ripple', doge: 'dogecoin', ada: 'cardano',
  ton: 'the-open-network', trx: 'tron', ltc: 'litecoin', usdt: 'tether', dot: 'polkadot', shib: 'shiba-inu', avax: 'avalanche-2' };
cmd({ ...T, pattern: 'crypto', alias: ['cryptoprice', 'cprice'], desc: 'Crypto ki live price (USD aur PKR)', use: '.crypto btc', react: '🪙' },
wrap(async (conn, mek, m, { q, reply }) => {
  const key = String(q || 'btc').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) || 'btc';
  const id = COINS[key] || key;
  const { data } = await axios.get('https://api.coingecko.com/api/v3/simple/price', {
    params: { ids: id, vs_currencies: 'usd,pkr', include_24hr_change: true }, timeout: 12000 });
  const d = data && data[id];
  if (!d) return reply(`❌ "${key}" coin nahi mila. Misaal: .crypto btc | eth | sol | doge`);
  const ch = d.usd_24h_change;
  return reply(`🪙 *${id.toUpperCase()}*\n\n💵 USD: *$${fmt(d.usd, 6)}*\n🇵🇰 PKR: *Rs ${fmt(d.pkr, 2)}*\n${ch >= 0 ? '📈' : '📉'} 24h: *${ch >= 0 ? '+' : ''}${fmt(ch, 2)}%*`);
}));

const ZODIAC = [
  ['Capricorn ♑', 'mehnati, sabar wale, goal par nazar'], ['Aquarius ♒', 'alag soch, aazad mizaaj'], ['Pisces ♓', 'nazuk dil, khayalon wale'],
  ['Aries ♈', 'himmati, jaldi karne wale'], ['Taurus ♉', 'pakke irade, aaraam pasand'], ['Gemini ♊', 'baatuni, tez dimaagh'],
  ['Cancer ♋', 'jazbaati, family se lagao'], ['Leo ♌', 'confident, leader type'], ['Virgo ♍', 'practical, detail pasand'],
  ['Libra ♎', 'insaaf pasand, balance wale'], ['Scorpio ♏', 'gehre, raaz rakhne wale'], ['Sagittarius ♐', 'azaad ruh, ghoomne ke shaukeen']];
const CUT = [20, 19, 20, 20, 21, 21, 22, 22, 22, 23, 22, 21]; // har mahine ki sign-badalne ki tareekh
cmd({ ...T, pattern: 'zodiac', alias: ['sitara', 'starsign'], desc: 'Birthday se zodiac sign', use: '.zodiac 25-12', react: '♈' },
wrap(async (conn, mek, m, { q, reply }) => {
  const mt = String(q || '').match(/^(\d{1,2})\s*[-\/. ]\s*(\d{1,2})/);
  if (!mt) return reply('*Format:* .zodiac <din>-<mahina>\nMisaal: .zodiac 25-12');
  const d = +mt[1], mo = +mt[2];
  const dim = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mo < 1 || mo > 12 || d < 1 || d > dim[mo - 1]) return reply('❌ Tareekh sahi nahi.');
  const idx = d >= CUT[mo - 1] ? mo % 12 : mo - 1;
  const z = ZODIAC[idx];
  return reply(`✨ *${d}-${mo}* ka sign: *${z[0]}*\n_${z[1]}_`);
}));

const isPrime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const roman = (n) => { const r = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]; let s = ''; for (const [v, c] of r) while (n >= v) { s += c; n -= v; } return s; };
cmd({ ...T, pattern: 'numinfo', alias: ['numberinfo'], desc: 'Number ki poori maloomat', use: '.numinfo 97', react: '🔢' },
wrap(async (conn, mek, m, { q, reply }) => {
  const n = num(q);
  if (!Number.isInteger(n) || n < 1 || n > 1e9) return reply('*Format:* .numinfo <1 se 1000000000 tak poora number>');
  const f = []; let x = n; for (let p = 2; p * p <= x; p++) while (x % p === 0) { f.push(p); x /= p; } if (x > 1) f.push(x);
  return reply(`🔢 *${fmt(n, 0)}*\n\n• ${n % 2 ? 'Taaq (odd)' : 'Juft (even)'}\n• Prime: ${isPrime(n) ? 'Haan ✅' : 'Nahi'}${!isPrime(n) && n > 1 ? ` (${f.join(' × ')})` : ''}\n• Perfect square: ${Number.isInteger(Math.sqrt(n)) ? 'Haan' : 'Nahi'}\n• Binary: ${n.toString(2)}\n• Hex: ${n.toString(16).toUpperCase()}${n < 4000 ? `\n• Roman: ${roman(n)}` : ''}\n• Digits ka total: ${String(n).split('').reduce((a, b) => a + +b, 0)}`);
}));

cmd({ ...T, pattern: 'factorial', alias: ['fact2'], desc: 'Factorial nikalo (max 100)', use: '.factorial 10', react: '❗' },
wrap(async (conn, mek, m, { q, reply }) => {
  const n = num(q);
  if (!Number.isInteger(n) || n < 0 || n > 100) return reply('*Format:* .factorial <0-100>');
  let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i;
  const s = r.toString();
  return reply(`❗ *${n}!* = ${s.length > 400 ? s.slice(0, 400) + '…' : s}\n_(${s.length} digits)_`);
}));

cmd({ ...T, pattern: 'fibo', alias: ['fibonacci'], desc: 'Fibonacci number (n-th)', use: '.fibo 10', react: '🌀' },
wrap(async (conn, mek, m, { q, reply }) => {
  const n = num(q);
  if (!Number.isInteger(n) || n < 1 || n > 1000) return reply('*Format:* .fibo <1-1000>');
  let a = 0n, b = 1n; const list = [];
  for (let i = 1; i <= n; i++) { if (i <= 15) list.push(a); [a, b] = [b, a + b]; }
  const nth = (n === 1 ? 0n : (() => { let x = 0n, y = 1n; for (let i = 1; i < n; i++) [x, y] = [y, x + y]; return x; })()).toString();
  return reply(`🌀 Fibonacci #${n} = *${nth.length > 300 ? nth.slice(0, 300) + '…' : nth}*${n <= 15 ? `\n\n${list.join(', ')}` : ''}`);
}));

cmd({ ...T, pattern: 'tip', alias: ['splitbill'], desc: 'Tip aur bill split', use: '.tip 2500 10 4  (bill, tip%, logon ki tadaad)', react: '🧾' },
wrap(async (conn, mek, m, { q, reply }) => {
  const [bill, pct = 10, ppl = 1] = String(q || '').trim().split(/\s+/).map(num);
  if (!(bill > 0) || !(pct >= 0 && pct <= 100) || !(ppl >= 1 && ppl <= 100)) return reply('*Format:* .tip <bill> [tip%] [logon]\nMisaal: .tip 2500 10 4');
  const tip = bill * pct / 100, total = bill + tip;
  return reply(`🧾 *BILL SPLIT*\n\nBill: ${fmt(bill)}\nTip (${pct}%): ${fmt(tip)}\nTotal: *${fmt(total)}*\n👥 ${ppl} log → har ek: *${fmt(total / ppl)}*`);
}));

cmd({ ...T, pattern: 'compound', alias: ['compoundinterest'], desc: 'Compound interest calculator', use: '.compound 100000 12 5  (raqam, saalana rate%, saal)', react: '📈' },
wrap(async (conn, mek, m, { q, reply }) => {
  const [p, r, t, n = 12] = String(q || '').trim().split(/\s+/).map(num);
  if (!(p > 0) || !(r >= 0 && r <= 100) || !(t > 0 && t <= 100) || ![1, 2, 4, 12, 365].includes(n)) return reply('*Format:* .compound <raqam> <rate%> <saal> [baar/saal: 1,2,4,12]\nMisaal: .compound 100000 12 5');
  const a = p * Math.pow(1 + r / 100 / n, n * t);
  return reply(`📈 *COMPOUND INTEREST*\n\nShuru: ${fmt(p)}\nRate: ${r}% saalana\nMuddat: ${t} saal\n\n💰 Aakhir mein: *${fmt(a)}*\n✅ Munafa: *${fmt(a - p)}*`);
}));

cmd({ ...T, pattern: 'reverse', alias: ['ulta'], desc: 'Text ulta karo', use: '.reverse hello', react: '🔁' },
wrap(async (conn, mek, m, { q, reply }) => {
  const t = String(q || '').trim(); if (!t) return reply('*Format:* .reverse <text>');
  return reply([...t.slice(0, 1000)].reverse().join(''));
}));

cmd({ ...T, pattern: 'vowels', alias: ['textstats'], desc: 'Text mein words, letters, vowels ginti', use: '.vowels hello world', react: '🔤' },
wrap(async (conn, mek, m, { q, reply }) => {
  const t = String(q || '').trim(); if (!t) return reply('*Format:* .vowels <text>');
  const v = (t.match(/[aeiou]/gi) || []).length, l = (t.match(/[a-z]/gi) || []).length;
  return reply(`🔤 *TEXT STATS*\n\nCharacters: ${t.length}\nWords: ${t.split(/\s+/).length}\nLetters: ${l}\nVowels: ${v}\nConsonants: ${l - v}`);
}));

const PI = '3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679';
cmd({ ...T, pattern: 'pi', desc: 'Pi ke digits (max 100)', use: '.pi 20', react: '🥧' },
wrap(async (conn, mek, m, { q, reply }) => {
  const n = q ? num(q) : 10;
  if (!Number.isInteger(n) || n < 0 || n > 100) return reply('*Format:* .pi <0-100>');
  return reply(`🥧 π = ${n === 0 ? '3' : PI.slice(0, 2 + n)}`);
}));

/* ------------------------------ GAMES ------------------------------ */
// ---- Tic-Tac-Toe (tum ❌, bot ⭕) ----
const ttt = new Map(); // chat|sender -> {b, t}
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const winner = (b) => { for (const [x, y, z] of LINES) if (b[x] && b[x] === b[y] && b[x] === b[z]) return b[x]; return b.every(Boolean) ? 'draw' : null; };
const NUMS = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'];
const draw = (b) => [0, 3, 6].map((r) => [0, 1, 2].map((c) => b[r + c] === 'X' ? '❌' : b[r + c] === 'O' ? '⭕' : NUMS[r + c]).join('')).join('\n');
function minimax(b, isBot) {
  const w = winner(b); if (w === 'O') return 1; if (w === 'X') return -1; if (w === 'draw') return 0;
  let best = isBot ? -2 : 2;
  for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = isBot ? 'O' : 'X'; const s = minimax(b, !isBot); b[i] = null; best = isBot ? Math.max(best, s) : Math.min(best, s); }
  return best;
}
function botMove(b) {
  const free = b.map((v, i) => v ? -1 : i).filter((i) => i >= 0);
  if (randomInt(100) < 25) return pick(free);           // kabhi kabhi ghalti, taake jeetna mumkin ho
  let best = -2, mv = free[0];
  for (const i of free) { b[i] = 'O'; const s = minimax(b, false); b[i] = null; if (s > best) { best = s; mv = i; } }
  return mv;
}
cmd({ ...F, pattern: 'ttt', alias: ['tictactoe', 'xo'], desc: 'Bot ke saath Tic-Tac-Toe', use: '.ttt | .ttt <1-9> | .ttt stop', react: '⭕' },
wrap(async (conn, mek, m, { from, sender, q, reply }) => {
  const key = from + '|' + sender, a = String(q || '').trim().toLowerCase();
  let g = ttt.get(key);
  if (g && Date.now() - g.t > 30 * 60 * 1000) { ttt.delete(key); g = null; }
  if (a === 'stop') { ttt.delete(key); return reply('🛑 Game band.'); }
  if (!g || a === 'new') { g = { b: Array(9).fill(null), t: Date.now() }; ttt.set(key, g); return reply(`⭕ *TIC-TAC-TOE*\nTum ❌, bot ⭕\n\n${draw(g.b)}\n\n_Chaal chalo: .ttt 5_`); }
  const i = parseInt(a, 10) - 1;
  if (!(i >= 0 && i < 9)) return reply(`${draw(g.b)}\n\n_Chaal chalo: .ttt <1-9>_`);
  if (g.b[i]) return reply('❌ Wo jagah bhari hui hai.');
  g.t = Date.now(); g.b[i] = 'X';
  let w = winner(g.b);
  if (!w) { g.b[botMove(g.b)] = 'O'; w = winner(g.b); }
  const board = draw(g.b);
  if (w) { ttt.delete(key); return reply(`${board}\n\n${w === 'X' ? '🎉 *Tum jeet gaye!*' : w === 'O' ? '🤖 *Bot jeet gaya!*' : '🤝 *Barabar (draw)!*'}`); }
  return reply(`${board}\n\n_Tumhari baari: .ttt <1-9>_`);
}));

// ---- Spin the wheel ----
cmd({ ...F, pattern: 'spin', alias: ['wheel', 'pickone'], desc: 'Options mein se ek chuno', use: '.spin pizza, burger, biryani', react: '🎡' },
wrap(async (conn, mek, m, { q, reply }) => {
  const opts = String(q || '').split(/[,|\n]/).map((s) => s.trim()).filter(Boolean);
  if (opts.length < 2 || opts.length > 20) return reply('*Format:* .spin a, b, c  (2 se 20 options, comma se alag)');
  return reply(`🎡 *Wheel ghoom raha hai...*\n\n🎯 Natija: *${pick(opts).slice(0, 80)}*`);
}));

// ---- Math quiz ----
const mq = new Map(); // chat -> {ans, t}
cmd({ ...F, pattern: 'mathquiz', alias: ['mq'], desc: 'Math sawal (jawab: .mathans <number>)', use: '.mathquiz [easy|hard]', react: '🧮' },
wrap(async (conn, mek, m, { from, q, reply }) => {
  const hard = /hard/i.test(q || '');
  const R = hard ? 50 : 12, a = 2 + randomInt(R), b = 2 + randomInt(R), op = pick(hard ? ['+', '-', '×'] : ['+', '-', '×']);
  const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
  mq.set(from, { ans, t: Date.now() });
  return reply(`🧮 *MATH QUIZ*${hard ? ' (hard)' : ''}\n\n*${a} ${op} ${b} = ?*\n\n_Jawab: .mathans <number>_`);
}));
cmd({ ...F, pattern: 'mathans', alias: ['mans'], desc: 'Math quiz ka jawab', use: '.mathans 42', react: '✅', dontAddCommandList: true },
wrap(async (conn, mek, m, { from, q, pushname, reply }) => {
  const g = mq.get(from);
  if (!g || Date.now() - g.t > 5 * 60 * 1000) { mq.delete(from); return reply('Koi sawal nahi chal raha. Naya: .mathquiz'); }
  const v = Number(String(q || '').trim());
  if (!Number.isFinite(v)) return reply('*Format:* .mathans <number>');
  if (v === g.ans) { mq.delete(from); return reply(`🎉 *${pushname || 'Tum'}* sahi! Jawab *${g.ans}* tha.`); }
  return reply('❌ Galat, dobara try karo!');
}));

// ---- Rizz / personality (sirf mazaak) ----
const RIZZ = ['Tumhari smile se zyada bright to mere phone ki screen bhi nahi. 📱', 'Kya tum WiFi ho? Kyun ke tumse connection feel ho raha hai. 📶',
  'Chai aur tum, dono ke bina subah adhoori lagti hai. ☕', 'Mera naam Google nahi, par tumhare bina sab search adhoora hai. 🔍',
  'Tum calendar ho kya? Kyun ke tumhari date lene ka dil kar raha hai. 📅', 'Tumhe dekh kar to battery 100% ho jati hai. 🔋',
  'Agar sitaron mein se ek chunna ho, main tumhe chunta. ⭐', 'Tum meri favourite notification ho. 🔔'];
cmd({ ...F, pattern: 'rizz', alias: ['pickupline2'], desc: 'Random rizz line', use: '.rizz', react: '😎' },
wrap(async (conn, mek, m, { reply }) => reply(`😎 ${pick(RIZZ)}`)));

const TRAITS = [['Dil ka saaf', 'Boss type', 'Hamesha late', 'Foodie', 'Raaton ko jagne wala', 'Sab ka dost', 'Thoda sa shararti', 'Dimaagh se kaam lene wala'],
  ['Leader ban sakta', 'Funny', 'Dil ka sakhi', 'Shaant mizaaj', 'Ghusse wala (kabhi kabhi)', 'Planner', 'Dreamer', 'Hamesha busy']];
cmd({ ...F, pattern: 'personality', alias: ['mypersonality'], desc: 'Tumhari fun personality (sirf mazaak)', use: '.personality', react: '🧬' },
wrap(async (conn, mek, m, { sender, pushname, reply }) => {
  let h = 0; for (const c of String(sender)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const day = Math.floor(Date.now() / 86400000);
  const s = (h + day) >>> 0;
  const t1 = TRAITS[0][s % 8], t2 = TRAITS[1][(s >> 3) % 8], pctv = 40 + (s % 61);
  return reply(`🧬 *${pushname || 'Tumhari'} personality (aaj ki)*\n\n• ${t1}\n• ${t2}\n• Energy: *${pctv}%*\n\n_Sirf mazaak ke liye 😄_`);
}));
