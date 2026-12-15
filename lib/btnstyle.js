// lib/btnstyle.js — saare buttons ka ek hi style:  "Open menu" -> "𝐎𝙿𝙴𝙽 𝐌𝙴𝙽𝚄"
// har word ka pehla letter bold (𝐀), baaki letters typewriter (𝙰). Emoji / numbers / pehle se styled text jaisa hai waisa.
const BOLD = 0x1D400, MONO = 0x1D670;
const up = (ch) => ch.toUpperCase().charCodeAt(0) - 65;
function styleButton(text) {
    const s = String(text == null ? '' : text);
    if (!/[A-Za-z]/.test(s)) return s;
    return s.replace(/[A-Za-z]+/g, (w) => {
        let out = '';
        [...w].forEach((ch, i) => { out += String.fromCodePoint((i === 0 ? BOLD : MONO) + up(ch)); });
        return out;
    });
}
module.exports = { styleButton };
