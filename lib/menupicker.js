// lib/menupicker.js — ".menu" aur CONNECTED message ka categories picker (carousel-menu / .cmenu se alag)
//   .menu / .menu list  -> info box + 3 button: Open Categories (list), Rizo Developer, View Channel
//   connected message   -> 2 button: Open Categories (list), View Channel
// Open Categories dabao -> bottom-sheet list, row par tap -> ".menu <category>"
const config = require('../config');
const { getMenuPic } = require('./botpic');
const { buildMenuBox } = require('./menubox');

// Texts rizo.js ke MENU se aate hain (na milen to ye default)
const D = () => require('../rizo').MENU || {};
const BTN_OPEN_CATEGORIES = () => D().BTN_OPEN_CATEGORIES || '𝐎𝐩𝐞𝐧 𝐂𝐚𝐭𝐞𝐠𝐨𝐫𝐢𝐞𝐬';
const BTN_RIZO_DEVELOPER = () => D().BTN_DEVELOPER || '𝐑𝐢𝐳𝐨 𝐃𝐞𝐯𝐞𝐥𝐨𝐩𝐨𝐫';
const BTN_VIEW_CHANNEL = () => D().BTN_CHANNEL || '𝐕𝐢𝐞𝐰 𝐂𝐡𝐚𝐧𝐧𝐞𝐥';
const LABELS = { videoediting: 'video editing' };
const label = (c) => LABELS[c] || c;
const prefix = () => config.PREFIX || '.';
const botName = () => String(config.BOT_NAME || 'RIZO-MD').trim();

const urlBtn = (text, url) => ({ name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: text, url, merchant_url: url }) });

function ownerLink() {
    const raw = String((config.OWNER_NUMBERS && config.OWNER_NUMBERS[0]) || config.OWNER_NUMBER || '').replace(/[^0-9]/g, '');
    if (!raw) return null;
    const n = raw.startsWith('0') ? '92' + raw.slice(1) : raw;
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent('𝐇𝐢 𝐑𝐈𝐙𝐎 𝐒𝐢𝐫 👋✨\n𝐈 𝐜𝐨𝐧𝐭𝐚𝐜𝐭𝐞𝐝 𝐲𝐨𝐮 𝐟𝐫𝐨𝐦 𝐲𝐨𝐮𝐫 𝐖𝐡𝐚𝐭𝐬𝐀𝐩𝐩 𝐁𝐨𝐭 🤖');
}

// Native-flow buttons ke liye WhatsApp ko "biz" node chahiye
function relay(conn, jid, msg) {
    return conn.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [{ tag: 'biz', attrs: {}, content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }] }]
    });
}


// Menu ke neeche hamesha dikhne wale text links (buttons ho ya na ho)
function menuLinksText(isConnect) {
    const devLink = (D().DEVELOPER_LINK || ownerLink() || 'https://amanullah5911.vercel.app');
    const channelLink = config.CHANNEL_LINK || (config.AUTO_FOLLOW_CHANNELS && config.AUTO_FOLLOW_CHANNELS[0]) || '';
    const lines = [];
    if (!isConnect) lines.push(`🎧 *${BTN_RIZO_DEVELOPER().replace(/^🎧\s*/, '')}:* ${devLink}`);
    if (channelLink) lines.push(`🪀 *${BTN_VIEW_CHANNEL().replace(/^🪀\s*/, '')}:* ${channelLink}`);
    lines.push(`📦 Categories ke liye: *${prefix()}menu list*`);
    return lines.join('\n');
}

const mediaCache = new Map();
function headerMedia(conn, prepareWAMessageMedia, timeoutMs) {
    const menuPic = getMenuPic(conn);
    const key = `${String((conn.user && conn.user.id) || '').split(':')[0]}|${menuPic.key}`;
    const hit = mediaCache.get(key);
    if (hit && Date.now() - hit.at < 20 * 60 * 1000) return hit.promise;
    const upload = Promise.race([
        prepareWAMessageMedia({ image: menuPic.pic || {} }, { upload: conn.waUploadToServer }).then(r => r.imageMessage),
        new Promise((_, rej) => setTimeout(() => rej(new Error('image upload timeout')), timeoutMs || 4000))
    ]);
    const entry = { at: Date.now(), promise: upload };
    mediaCache.set(key, entry);
    upload.catch(() => { if (mediaCache.get(key) === entry) mediaCache.delete(key); });
    return upload;
}

async function sendMenuPicker(conn, jid, quoted, bodyText, opts) {
    // Buttons default OFF (MENU_BUTTONS=on karne par hi chalenge), caller plain text/photo bhejega
    if (String(process.env.MENU_BUTTONS || '').trim().toLowerCase() !== 'on') return false;
    try {
        const { proto, prepareWAMessageMedia, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
        const IM = proto.Message.InteractiveMessage;
        const cm = require('../plugins/carousel-menu');
        const { grouped, cats, total } = cm.groupCommands();
        const p = prefix();
        const channelLink = config.CHANNEL_LINK || (config.AUTO_FOLLOW_CHANNELS && config.AUTO_FOLLOW_CHANNELS[0]) || '';
        const isConnect = !!(opts && opts.connectMode);

        let header = IM.Header.fromObject({ title: '', subtitle: '', hasMediaAttachment: false });
        let gotImage = false;
        for (let a = 1; a <= (isConnect ? 2 : 1) && !gotImage; a++) {
            try {
                const imageMessage = await headerMedia(conn, prepareWAMessageMedia, isConnect ? 20000 : undefined);
                header = IM.Header.fromObject({ title: '', subtitle: '', hasMediaAttachment: true, imageMessage });
                gotImage = true;
            } catch (e) { if (isConnect) console.error(`connect image upload attempt ${a} failed:`, e && e.message); }
        }
        // Connect message par photo zaroori hai: na ho to main.js ka photo + caption wala message chalega
        if (isConnect && !gotImage) return false;

        const rows = cats.map(c => ({
            id: `${p}menu ${c}`,
            title: label(c).toUpperCase(),
            description: String(D().CATEGORY_ROW_DESC || 'Tap to view {CAT} commands ✌ツ').replace('{CAT}', label(c).toLowerCase())
        }));
        const listButton = { name: 'single_select', buttonParamsJson: JSON.stringify({ title: BTN_OPEN_CATEGORIES(), sections: [{ title: D().CATEGORIES_SECTION_TITLE || '🎀 CATEGORIES 🎀', rows }] }) };
        const buttons = [listButton];
        if (!isConnect) buttons.push(urlBtn(BTN_RIZO_DEVELOPER(), D().DEVELOPER_LINK || ownerLink() || 'https://amanullah5911.vercel.app'));
        if (channelLink) buttons.push(urlBtn(BTN_VIEW_CHANNEL(), channelLink));

        let body = bodyText || (isConnect
            ? `*${botName()}*\n📂 Categories (${cats.length}) · ${total} commands`
            : buildMenuBox({ title: config.__BRANDED ? botName() : undefined, owner: config.OWNER_NAME, totalCommands: total, mode: config.WORK_TYPE, prefix: p }));
        // Buttons kuch WhatsApp/linked-device par click response nahi dete, isliye plain links bhi text mein daal do
        const devLink = (D().DEVELOPER_LINK || ownerLink() || 'https://amanullah5911.vercel.app');
        const linkLines = [];
        if (!isConnect) linkLines.push(`🎧 *${BTN_RIZO_DEVELOPER().replace(/^🎧\s*/, '')}:* ${devLink}`);
        if (channelLink) linkLines.push(`🪀 *${BTN_VIEW_CHANNEL().replace(/^🪀\s*/, '')}:* ${channelLink}`);
        linkLines.push(`📦 Categories ke liye: *${p}menu list*`);
        body = `${body}\n\n${linkLines.join('\n')}`;
        const interactive = IM.create({
            header,
            body: IM.Body.create({ text: body }),
            footer: IM.Footer.create({ text: (opts && opts.footer) || `Powered By ${botName()}` }),
            nativeFlowMessage: IM.NativeFlowMessage.fromObject({ buttons })
        });
        const msg = generateWAMessageFromContent(jid, {
            viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: interactive } }
        }, { quoted, userJid: conn.user && conn.user.id });
        await relay(conn, jid, msg);
        global.__menuPickerSent = quoted && quoted.key ? quoted.key.id : null;
        return true;
    } catch (e) {
        console.error('menu picker error:', e && e.message);
        return false;
    }
}

module.exports = { sendMenuPicker, menuLinksText };
