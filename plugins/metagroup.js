const { cmd } = require('../rizoo');
const config = require('../config');

// Meta AI ka WhatsApp number: env ya config mein daalo (digits only, country code ke saath, e.g. 1XXXXXXXXXX)
const metaNumber = () => String(process.env.META_AI_NUMBER || config.META_AI_NUMBER || '').replace(/\D/g, '');
const jidOf = n => `${n}@s.whatsapp.net`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ===========================================================
// 1. METAGROUP — naya group banao, Meta AI add karo, message bhejo
// ===========================================================
cmd({
    pattern: 'metagroup',
    alias: ['mgroup'],
    desc: 'Owner: naya group banao aur Meta AI ko add karke message bhejo',
    category: 'group',
    react: '🤖',
    use: '.metagroup [group name]',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isOwner) return ctx.reply('⛔ Owner only.');
    const meta = metaNumber();
    if (!meta) return ctx.reply('❌ Meta AI number set nahi hai. Env mein META_AI_NUMBER daalo (country code ke saath, sirf digits).');

    const name = (ctx.q || '').trim().slice(0, 25) || `${config.BOT_NAME || 'RIZO X MUBASHIR MD'} Meta Group`;
    try {
        // group banane wale aap khud auto member hote ho; sirf Meta AI add karna hai
        const group = await conn.groupCreate(name, [jidOf(meta)]);
        const gid = group.id || group.gid;
        if (!gid) return ctx.reply('❌ Group ban gaya par ID nahi mili.');

        await sleep(1500);
        await conn.sendMessage(gid, {
            text: `👋 Assalamualaikum!\n\nYe group *${config.BOT_NAME || 'RIZO X MUBASHIR MD'}* ne banaya hai.\n✅ Meta AI is group mein add ho chuka hai.\n\nKisi aur ko add karna ho to *.addmeta <number>* use karein.`
        });
        return ctx.reply(`✅ Group ban gaya: *${name}*\nMeta AI add ho gaya (agar WhatsApp ne accept kiya).`);
    } catch (e) {
        console.error('[METAGROUP]', e.message);
        return ctx.reply('❌ Group nahi bana: ' + e.message);
    }
});

// ===========================================================
// 2. ADDMETA — current group mein Meta AI ya diya hua number add karo
// ===========================================================
cmd({
    pattern: 'addmeta',
    alias: ['addmetaai'],
    desc: 'Owner/Admin: group mein Meta AI ya kisi number ko add karo',
    category: 'group',
    react: '➕',
    use: '.addmeta  |  .addmeta 923XXXXXXXXX',
    filename: __filename
}, async (conn, mek, m, ctx) => {
    if (!ctx.isGroup) return ctx.reply('❌ Group only.');
    if (!ctx.isAdmins && !ctx.isOwner) return ctx.reply('⛔ Admin only.');

    const typed = (ctx.q || '').replace(/\D/g, '');
    const target = typed || metaNumber();
    if (!target) return ctx.reply('❌ Number do ya META_AI_NUMBER set karo.');

    try {
        const res = await conn.groupParticipantsUpdate(ctx.from, [jidOf(target)], 'add');
        const r = Array.isArray(res) ? res[0] : null;
        if (r && String(r.status) !== '200') {
            return ctx.reply(`⚠️ Add nahi hua (status ${r.status}). Number WhatsApp par hona chahiye aur privacy setting allow karni chahiye.`);
        }
        return ctx.reply(`✅ ${typed ? '@' + typed : 'Meta AI'} add request bheji gayi.`);
    } catch (e) {
        console.error('[ADDMETA]', e.message);
        return ctx.reply('❌ Add nahi hua: ' + e.message);
    }
});
