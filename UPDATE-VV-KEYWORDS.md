# Update — View-once keywords (vv3 / vv4 / vv5 se)

Naya: `plugins/vv-keywords.js`

## Commands (owner only)
- `.vvkeywords` (vvlist, viewkeywords) — keywords ki list
- `.addkeyword <word>` (addvv, newkeyword) — naya keyword
- `.removekeyword <word>` (removevv, delvv, deletekeyword) — apna jora hua keyword hatao
- `.vv keywords` / `.vv add <word>` / `.vv remove <word>` — same, .vv ke andar se

## Bina prefix trigger
View-once par reply mein sirf keyword likho (vv, wah, nice, good, 🌸, 💖 ...) -> media aapki DM mein save.
- `vv` / `wah`: view-once na ho to galti bata dete hain; baqi keywords chup rehte hain.
- Keywords `data/vvkeywords.json` mein save (env `VV_KEYWORDS_FILE`).
- Hook: main.js mein owner ke apne message par `maybeTrigger` chalta hai.

## Naye alias
- `.vv`: vv3, getvv, savemedia
- `.vv2`: sendvv, dmvv, saveto
