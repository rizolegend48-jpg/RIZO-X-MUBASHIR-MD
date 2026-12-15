# Naye commands — plugins/rizo-extra-pack.js (43 commands)

Menu mein `.menu tools`, `.menu group`, `.menu fun`, `.menu download` ke andar naye "PLUS" boxes aate hain.

## Tools (local, koi API nahi)
`.hash` `.uuid` `.urlenc` `.urldec` `.rot13` `.epoch` `.percent` `.emi` `.discount` `.hex2rgb` `.rgb2hex` `.jsonfmt` `.daysbetween` `.lorem` `.slugify` `.passcheck`

## Group (admin-only; bot ka admin hona zaroori jahan setting badalni ho)
`.setrules` `.delrules` `.rules` (sab dekh sakte hain) `.ephemeral off|24h|7d|90d` `.joinmode on|off` `.addmode all|admins` `.randomtag [n]`
- Rules `data/group-rules.json` mein save hote hain (Railway par redeploy par mit sakte hain, jaise baqi data/ files).

## Games / Fun
`.rps` `.slots` `.guess` `.hangman` (letter bhejte raho) `.scramble` + `.sans` `.fact` `.dadjoke` `.iq` `.luck`

## Downloaders (yt-dlp se, lib/media-dl.js)
`.twitter` (x) `.reddit` `.threads` `.vimeo` `.dailymotion` `.likee` `.twitch` `.anyvid` (kisi bhi site ka video) `.anyaudio` (kisi bhi link se mp3) `.soundcloud <naam ya link>`
- Sirf http/https links qabool hote hain. Kaam karna site/yt-dlp ke update par depend karta hai.
