// lib/session-ctx.js — per-session (per paired number) branding context.
// config.js reads this store, so every plugin that does config.BOT_NAME / config.PREFIX / ...
// automatically sees the values of the user whose message is being handled.
const { AsyncLocalStorage } = require('async_hooks');
const sessionStore = new AsyncLocalStorage();
module.exports = { sessionStore };
