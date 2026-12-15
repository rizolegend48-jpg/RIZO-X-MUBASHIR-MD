// plugins/tools-plus.js — TOOLS category mein 32 naye commands (sab local, koi API nahi)
//  Text : reverse titlecase swapcase cleartext uniq lines textstats vowels extractlinks extractemails extractnumbers charcode
//  Math : isprime factorial fibonacci gcd lcm roman numtowords tip
//  Base : dec2bin bin2dec dec2hex hex2dec
//  Conv : c2f f2c km2mi mi2km kg2lb lb2kg
//  Date : dayname leapyear
const { cmd } = require('../rizoo');

const quotedText = (mek) => {
    const qm = mek && mek.message && mek.message.extendedTextMessage && mek.message.extendedTextMessage.contextInfo
        && mek.message.extendedTextMessage.contextInfo.quotedMessage;
    return qm ? (qm.conversation || (qm.extendedTextMessage && qm.extendedTextMessage.text) || '') : '';
};
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });
const num = (v) => Number(String(v).replace(/,/g, ''));

// cmd wrapper: tool(pattern, {alias, desc, use, react, text:true}, async ({q, t, args, reply}) => ...)
function tool(pattern, o, fn) {
    cmd({ pattern, alias: o.alias || [], desc: o.desc, use: o.use || `.${pattern}`, category: 'tools', react: o.react || '🛠️', filename: __filename },
        async (conn, mek, m, ctx) => {
            const q = String(ctx.q || '').trim();
            const t = q || quotedText(mek);
            const args = q.split(/\s+/).filter(Boolean);
            try {
                const out = await fn({ q, t, args, reply: ctx.reply });
                if (out) return ctx.reply(out);
            } catch (e) {
                return ctx.reply('❌ ' + (e && e.message ? e.message : 'Kuch galat ho gaya'));
            }
        });
}
const needText = (t) => { if (!t) throw new Error('Text likho ya kisi text par reply karo.'); return t; };
const needNum = (v, name = 'number') => { const n = num(v); if (v === undefined || v === '' || !isFinite(n)) throw new Error(`Sahi ${name} likho.`); return n; };

// ═══════════════ TEXT ═══════════════
tool('reverse', { alias: ['reversetext', 'rev'], desc: 'Text ulta karo', react: '🔁', use: '.reverse <text>' },
    ({ t }) => `*🔁 REVERSE*\n\n${[...needText(t)].reverse().join('')}`);

tool('titlecase', { alias: ['title'], desc: 'Har word ka pehla harf bara', react: '🔠', use: '.titlecase <text>' },
    ({ t }) => needText(t).toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()));

tool('swapcase', { alias: ['togglecase'], desc: 'Bare ↔ chhote harf ulte karo', react: '🔡', use: '.swapcase <text>' },
    ({ t }) => [...needText(t)].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''));

tool('cleartext', { alias: ['cleanspaces', 'cleantext'], desc: 'Extra spaces / khali lines / chhupe symbols saaf karo', react: '🧹', use: '.cleartext <text>' },
    ({ t }) => needText(t).replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim());

tool('uniq', { alias: ['dedupe', 'removeduplicates'], desc: 'Duplicate lines hatao (pehla rehta hai)', react: '🧼', use: '.uniq <lines>' },
    ({ t }) => {
        const lines = needText(t).split('\n').map(x => x.trim()).filter(Boolean);
        const out = [...new Set(lines)];
        return `*🧼 UNIQ*\n\nPehle: *${lines.length}* → Ab: *${out.length}*\n\n${out.join('\n')}`;
    });

tool('lines', { alias: ['linecount'], desc: 'Lines ginti', react: '📏', use: '.lines <text>' },
    ({ t }) => { const l = needText(t).split('\n'); return `*📏 LINES*\n\nKul lines: *${l.length}*\nKhali: *${l.filter(x => !x.trim()).length}*`; });

tool('textstats', { alias: ['stats', 'textinfo'], desc: 'Words, letters, sentences, parhne ka waqt', react: '📊', use: '.textstats <text>' },
    ({ t }) => {
        const s = needText(t);
        const words = s.trim().split(/\s+/).filter(Boolean).length;
        const sentences = (s.match(/[^.!?۔]+[.!?۔]*/g) || []).filter(x => x.trim()).length;
        const mins = words / 200;
        return `*📊 TEXT STATS*\n\nWords: *${words}*\nLetters (spaces ke saath): *${[...s].length}*\nLetters (bina spaces): *${[...s.replace(/\s/g, '')].length}*\nSentences: *${sentences}*\nParhne ka waqt: *${mins < 1 ? Math.max(1, Math.round(mins * 60)) + ' sec' : mins.toFixed(1) + ' min'}*`;
    });

tool('vowels', { alias: ['countvowels'], desc: 'English vowels / consonants ginti', react: '🔤', use: '.vowels <text>' },
    ({ t }) => {
        const s = needText(t).toLowerCase();
        const v = (s.match(/[aeiou]/g) || []).length, c = (s.match(/[b-df-hj-np-tv-z]/g) || []).length;
        return `*🔤 VOWELS*\n\nVowels: *${v}*\nConsonants: *${c}*`;
    });

tool('extractlinks', { alias: ['getlinks', 'urls'], desc: 'Text mein se saare links nikalo', react: '🔗', use: '.extractlinks <text>' },
    ({ t }) => { const r = [...new Set(needText(t).match(/https?:\/\/[^\s<>"')]+/gi) || [])]; if (!r.length) throw new Error('Koi link nahi mila.'); return `*🔗 LINKS (${r.length})*\n\n${r.join('\n')}`; });

tool('extractemails', { alias: ['getemails', 'emails'], desc: 'Text mein se saari emails nikalo', react: '📧', use: '.extractemails <text>' },
    ({ t }) => { const r = [...new Set(needText(t).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])]; if (!r.length) throw new Error('Koi email nahi mili.'); return `*📧 EMAILS (${r.length})*\n\n${r.join('\n')}`; });

tool('extractnumbers', { alias: ['getnumbers', 'numbers'], desc: 'Text mein se saare numbers / phone numbers nikalo', react: '🔢', use: '.extractnumbers <text>' },
    ({ t }) => { const r = needText(t).match(/\+?\d[\d\s\-().]{4,}\d|\d+/g); if (!r) throw new Error('Koi number nahi mila.'); return `*🔢 NUMBERS (${r.length})*\n\n${r.map(x => x.trim()).join('\n')}`; });

tool('charcode', { alias: ['unicode', 'codepoint'], desc: 'Harf ka unicode / code', react: '🧬', use: '.charcode <harf>' },
    ({ t }) => {
        const chars = [...needText(t)].slice(0, 15);
        return `*🧬 CHARCODE*\n\n` + chars.map(c => { const n = c.codePointAt(0); return `${c} → *${n}* (U+${n.toString(16).toUpperCase().padStart(4, '0')})`; }).join('\n');
    });

// ═══════════════ MATH ═══════════════
tool('isprime', { alias: ['prime', 'primecheck'], desc: 'Number prime hai ya nahi', react: '🔢', use: '.isprime <number>' },
    ({ args }) => {
        const n = needNum(args[0]);
        if (!Number.isInteger(n) || n < 0 || n > 1e15) throw new Error('0 se 1,000,000,000,000,000 tak poora number likho.');
        let prime = n >= 2;
        for (let i = 2; prime && i * i <= n; i++) if (n % i === 0) { prime = false; var f = i; }
        return `*🔢 PRIME CHECK*\n\n*${fmt(n)}* ${prime ? '✅ prime hai' : '❌ prime nahi hai' + (f ? ` (${f} × ${fmt(n / f)})` : '')}`;
    });

tool('factorial', { alias: ['fac'], desc: 'Factorial (max 100)', react: '❗', use: '.factorial <n>' },
    ({ args }) => {
        const n = needNum(args[0]);
        if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error('0 se 100 tak poora number likho.');
        let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i;
        return `*❗ FACTORIAL*\n\n${n}! = *${r.toString()}*`;
    });

tool('fibonacci', { alias: ['fib'], desc: 'N-wa Fibonacci number (max 1000)', react: '🌀', use: '.fibonacci <n>' },
    ({ args }) => {
        const n = needNum(args[0]);
        if (!Number.isInteger(n) || n < 0 || n > 1000) throw new Error('0 se 1000 tak poora number likho.');
        let a = 0n, b = 1n; for (let i = 0; i < n; i++) [a, b] = [b, a + b];
        return `*🌀 FIBONACCI*\n\nF(${n}) = *${a.toString()}*`;
    });

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
tool('gcd', { alias: ['hcf'], desc: 'GCD / HCF (2 ya zyada numbers)', react: '➗', use: '.gcd <a> <b> [c...]' },
    ({ args }) => {
        const n = args.map(num); if (n.length < 2 || n.some(x => !Number.isInteger(x))) throw new Error('Kam az kam 2 poore numbers likho. Misaal: .gcd 12 18');
        return `*➗ GCD*\n\n${n.join(', ')} → *${n.reduce(gcd)}*`;
    });
tool('lcm', { alias: ['lcd'], desc: 'LCM (2 ya zyada numbers)', react: '✖️', use: '.lcm <a> <b> [c...]' },
    ({ args }) => {
        const n = args.map(num); if (n.length < 2 || n.some(x => !Number.isInteger(x) || x === 0)) throw new Error('Kam az kam 2 poore numbers (0 ke bina) likho. Misaal: .lcm 4 6');
        return `*✖️ LCM*\n\n${n.join(', ')} → *${fmt(n.reduce((a, b) => Math.abs(a * b) / gcd(a, b)))}*`;
    });

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
tool('roman', { alias: ['toroman', 'fromroman'], desc: 'Number ↔ Roman numeral', react: '🏛️', use: '.roman <1-3999 ya XIV>' },
    ({ args }) => {
        const v = (args[0] || '').toUpperCase();
        if (/^\d+$/.test(v)) {
            let n = parseInt(v, 10); if (n < 1 || n > 3999) throw new Error('1 se 3999 tak number likho.');
            let r = ''; for (const [val, s] of ROMAN) while (n >= val) { r += s; n -= val; }
            return `*🏛️ ROMAN*\n\n${v} → *${r}*`;
        }
        if (/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(v) && v) {
            let i = 0, total = 0; for (const [val, s] of ROMAN) while (v.startsWith(s, i)) { total += val; i += s.length; }
            return `*🏛️ ROMAN*\n\n${v} → *${total}*`;
        }
        throw new Error('Number (1-3999) ya sahi Roman likho. Misaal: .roman 2026 ya .roman XIV');
    });

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALE = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];
function below1000(n) {
    let s = '';
    if (n >= 100) { s += ONES[Math.floor(n / 100)] + ' hundred'; n %= 100; if (n) s += ' '; }
    if (n >= 20) { s += TENS[Math.floor(n / 10)]; if (n % 10) s += '-' + ONES[n % 10]; }
    else if (n) s += ONES[n];
    return s;
}
function toWords(big) {
    if (big === 0n) return 'zero';
    let parts = [], i = 0;
    while (big > 0n) { const chunk = Number(big % 1000n); if (chunk) parts.unshift(below1000(chunk) + (SCALE[i] ? ' ' + SCALE[i] : '')); big /= 1000n; i++; }
    return parts.join(' ');
}
tool('numtowords', { alias: ['n2w', 'numwords', 'spellnumber'], desc: 'Number ko English words mein likho', react: '🔤', use: '.numtowords <number>' },
    ({ args }) => {
        const raw = String(args[0] || '').replace(/,/g, '');
        if (!/^-?\d{1,18}$/.test(raw)) throw new Error('Poora number likho (max 18 digits). Misaal: .numtowords 12500');
        const neg = raw.startsWith('-');
        return `*🔤 NUM → WORDS*\n\n${fmt(raw)} = *${(neg ? 'minus ' : '') + toWords(BigInt(raw.replace('-', '')))}*`;
    });

tool('tip', { alias: ['tipcalc', 'billsplit'], desc: 'Tip aur bill split calculator', react: '💵', use: '.tip <bill> [tip%] [logon]' },
    ({ args }) => {
        const bill = needNum(args[0], 'bill'); const pct = args[1] !== undefined ? needNum(args[1], 'tip %') : 10; const ppl = args[2] ? Math.max(1, Math.floor(num(args[2]))) : 1;
        if (bill < 0 || pct < 0) throw new Error('Bill aur tip negative nahi ho sakte.');
        const tip = bill * pct / 100, total = bill + tip;
        return `*💵 TIP*\n\nBill: *${fmt(bill)}*\nTip (${pct}%): *${fmt(tip)}*\nTotal: *${fmt(total)}*` + (ppl > 1 ? `\n\n${ppl} logon mein, har ek: *${fmt(total / ppl)}*` : '');
    });

// ═══════════════ BASE CONVERT ═══════════════
const baseCmd = (pattern, alias, from, to, label) => tool(pattern, { alias, desc: label, react: '🔟', use: `.${pattern} <number>` }, ({ args }) => {
    const v = String(args[0] || '').replace(/^0x/i, '').replace(/^0b/i, '');
    const ok = { 2: /^[01]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/i }[from];
    if (!v || !ok.test(v) || v.length > 40) throw new Error(`Sahi base-${from} number likho.`);
    let n = 0n; for (const ch of v.toLowerCase()) n = n * BigInt(from) + BigInt(parseInt(ch, 16));
    return `*🔟 ${label.toUpperCase()}*\n\n${v} → *${to === 16 ? n.toString(16).toUpperCase() : n.toString(to)}*`;
});
baseCmd('dec2bin', ['d2b'], 10, 2, 'Decimal → Binary');
baseCmd('bin2dec', ['b2d'], 2, 10, 'Binary → Decimal');
baseCmd('dec2hex', ['d2h'], 10, 16, 'Decimal → Hex');
baseCmd('hex2dec', ['h2d'], 16, 10, 'Hex → Decimal');

// ═══════════════ CONVERTERS ═══════════════
const convCmd = (pattern, alias, f, inU, outU, emoji) => tool(pattern, { alias, desc: `${inU} → ${outU}`, react: emoji, use: `.${pattern} <${inU}>` }, ({ args }) => {
    const n = needNum(args[0], inU);
    return `*${emoji} ${inU.toUpperCase()} → ${outU.toUpperCase()}*\n\n${fmt(n)} ${inU} = *${fmt(f(n))} ${outU}*`;
});
convCmd('c2f', ['celsius2fahrenheit'], c => c * 9 / 5 + 32, '°C', '°F', '🌡️');
convCmd('f2c', ['fahrenheit2celsius'], f => (f - 32) * 5 / 9, '°F', '°C', '🌡️');
convCmd('km2mi', ['km2miles'], k => k * 0.621371, 'km', 'miles', '📏');
convCmd('mi2km', ['miles2km'], m => m / 0.621371, 'miles', 'km', '📏');
convCmd('kg2lb', ['kg2pounds'], k => k * 2.20462, 'kg', 'lb', '⚖️');
convCmd('lb2kg', ['pounds2kg'], l => l / 2.20462, 'lb', 'kg', '⚖️');

// ═══════════════ DATE ═══════════════
tool('dayname', { alias: ['weekday', 'whatday'], desc: 'Kisi bhi date ka din (Monday...)', react: '📅', use: '.dayname <YYYY-MM-DD ya DD-MM-YYYY>' },
    ({ args }) => {
        const s = args[0] || ''; let d;
        let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
        if (m) d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
        else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
        if (!d || isNaN(d)) throw new Error('Date likho: YYYY-MM-DD ya DD-MM-YYYY. Misaal: .dayname 14-08-1947');
        const days = Math.round((Date.UTC(...(new Date().toISOString().slice(0, 10).split('-').map((x, i) => i === 1 ? x - 1 : +x))) - d) / 864e5);
        return `*📅 DAYNAME*\n\n${d.toISOString().slice(0, 10)} → *${d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}*\n${days === 0 ? 'Ye aaj hi hai.' : days > 0 ? `${fmt(days)} din pehle` : `${fmt(-days)} din baad`}`;
    });

tool('leapyear', { alias: ['isleap'], desc: 'Saal leap year hai ya nahi', react: '🗓️', use: '.leapyear <saal>' },
    ({ args }) => {
        const y = needNum(args[0], 'saal'); if (!Number.isInteger(y) || y < 1 || y > 9999) throw new Error('1 se 9999 tak saal likho.');
        const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
        return `*🗓️ LEAP YEAR*\n\n*${y}* ${leap ? '✅ leap year hai (366 din)' : '❌ leap year nahi hai (365 din)'}`;
    });
