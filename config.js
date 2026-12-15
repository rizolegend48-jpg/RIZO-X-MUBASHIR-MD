const fs = require('fs');
const dotenv = require('dotenv');

if (fs.existsSync('.env')) {
    dotenv.config({ path: '.env' });
}

const rizo = require('./rizo');   // branding / design: sab kuch rizo.js mein

const baseConfig = {
    // ===========================================================
    // 1. SESSION & DATABASE
    // ===========================================================
    SESSION_ID: process.env.SESSION_ID || "MINI BOT",
    MONGODB_URI: process.env.MONGODB_URI || "mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/DATABASE?retryWrites=true&w=majority",

    // ===========================================================
    // 2. BOT INFO
    // ===========================================================
    PREFIX: process.env.PREFIX || ".",
    // Optional extra owner numbers. The connected WhatsApp account is also an owner.
    OWNER_NUMBER: process.env.OWNER_NUMBER || "03107156495",
    OWNER_DISPLAY_NUMBER: process.env.OWNER_DISPLAY_NUMBER || process.env.OWNER_NUMBER || "03107156495",
    OWNER_NUMBERS: (process.env.OWNER_NUMBERS || process.env.OWNER_NUMBER || "").split(",").map(n => n.trim()).filter(Boolean),

    DEFAULT_COUNTRY_CODE: process.env.DEFAULT_COUNTRY_CODE || "92",
    FORCE_CHANNEL_1: "https://whatsapp.com/channel/0029Vb9HxLuHwXbELuK2aS2j",
    FORCE_CHANNEL_2: "https://whatsapp.com/channel/0029VbCdU58LSmbT6gqrET3G",
    BOT_NAME: "RIZO X MUBASHIR MD",
    OWNER_NAME: "RIZO X MUBASHIR",
    BOT_FOOTER: "RIZO X MUBASHIR MD",
    WORK_TYPE: process.env.WORK_TYPE || "public",

    // ===========================================================
    // 3. AUTO STATUS
    // ===========================================================
    AUTO_VIEW_STATUS: "true",
    AUTO_LIKE_STATUS: "true",
    AUTO_LIKE_EMOJI: ['❤️', '🌹', '✨', '🥰', '😍', '💞', '💕', '☺️', '🤗'],
    AUTO_STATUS_REPLY: "false",
    AUTO_STATUS_MSG: "🤗",

    // ===========================================================
    // 4. CHAT FEATURES
    // ===========================================================
    READ_MESSAGE: "false",
    AUTO_TYPING: "false",
    AUTO_RECORDING: "false",

    // ===========================================================
    // 5. GROUP
    // ===========================================================
    WELCOME_ENABLE: process.env.WELCOME_ENABLE || "false", // default OFF: har group me .welcome on karne par hi chalega
    GOODBYE_ENABLE: process.env.GOODBYE_ENABLE || "false", // default OFF: har group me .goodbye on karne par hi chalega
    WELCOME_MSG: null,
    GOODBYE_MSG: null,
    WELCOME_IMAGE: null,
    GOODBYE_IMAGE: null,
    GROUP_INVITE_LINK: rizo.GROUP_INVITE_LINK,


    // ===========================================================
    // 6. SÉCURITÉ & ANTI-CALL
    // ===========================================================
    ANTI_CALL: process.env.ANTI_CALL || "false",
    REJECT_MSG: process.env.REJECT_MSG || "*CALL LATER PLEASE ☺️🌹*",

    // ===========================================================
    // 7. IMAGES & LIENS
    // ===========================================================
    // CONNECTED message ke upar aane wali video: link (https://...mp4) ya file path (./assets/connect.mp4). Khali ho to image aayegi.
    CONNECT_VIDEO: process.env.CONNECT_VIDEO || "",   // khali = connected message par image (IMAGE_PATH) jayegi; video chahiye to yahan link do
    IMAGE_PATH: process.env.IMAGE_PATH || require("path").join(__dirname, "assets", "rizo-md.jpg"),
    CHANNEL_LINK: "https://whatsapp.com/channel/0029VbCdU58LSmbT6gqrET3G",

    // ===========================================================
    // 8. EXTERNAL API (Optionnel)
    // ===========================================================
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "",
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || "",

    // ===========================================================
    // 9. CHANNEL AUTO-FOLLOW 🆕
    // ===========================================================
    AUTO_FOLLOW_CHANNEL: "true",
AUTO_FOLLOW_CHANNELS: ["https://whatsapp.com/channel/0029VbCdU58LSmbT6gqrET3G", "https://whatsapp.com/channel/0029VbCdU58LSmbT6gqrET3G"],
AUTO_FOLLOW_DELAY: 2000,



    // ===========================================================
    // 10. CHANNEL REACTION EMOJIS (arcadd command) 🆕
    // ===========================================================
    CHANNEL_REACT_EMOJIS: [
        "🔥","😁","💗","💗","😽","❤️","😽","❤️","😽","💓","🥲","💓","🥲",
        "😽","😽","💞","💞","🔥","😽","💗","🤯","😞","🌚","🌚","😌","🤔",
        "😌","😞","☠️","🌚","😁","😎","😌","🥲","😌","💯","😘","😄","💯",
        "😄","💀","☠️","😁","😽","😎","😽","❤️","📐","🔥","💗","😁","❤️",
        "😁","💗","😁","🤯","🥲","❤️","😌","🔥","❤️","🥲","😞","🤯","😁","😽"
    ],
};

// Per-session branding: while a message of a branded number is handled, name / prefix / mode / footer
// come from that user's settings (see lib/session-brand.js). Outside a session everything is the default.
const { sessionStore } = require('./lib/session-ctx');
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
module.exports = new Proxy(baseConfig, {
    get(t, k, r) { const st = sessionStore.getStore(); if (st && typeof k === 'string' && has(st, k)) return st[k]; return Reflect.get(t, k, r); },
    set(t, k, v) {
        const st = sessionStore.getStore();
        if (st && typeof k === 'string' && has(st, k)) { st[k] = v; try { st.__persist && st.__persist(k, v); } catch (_) {} return true; }
        t[k] = v; return true;
    }
});
