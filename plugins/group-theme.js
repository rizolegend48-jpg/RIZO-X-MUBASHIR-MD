// plugins/group-theme.js — group chat theme change (scaffold).
// STATUS: method naam abhi verify nahi hua. Ye plugin tab tak kuch nahi karta jab tak env GROUP_THEME_METHOD
// mein wo exact function naam na ho jo aapki Baileys version mein sach mein theme set karta ho.
// Method dhoondhne ka tareeka: bot folder mein `npm install`, phir `grep -ri "theme" node_modules/<baileys-package>`.
// Sirf owner chala sakta hai. Method ka naam sirf letters/digits/underscore ho, aur conn par function ho tabhi call hota hai.
const { cmd } = require('../rizoo');

cmd({
  pattern: 'gtheme',
  alias: ['grouptheme'],
  react: '🎨',
  category: 'owner',
  desc: 'Group chat theme set karo (method configure hone par)',
  use: '.gtheme <theme-name>',
  filename: __filename
}, async (conn, mek, m, { from, reply, isOwner, isGroup, q }) => {
  try {
    if (!isOwner) return reply('*YEH COMMAND SIRF OWNER KE LIYE HAI*');
    if (!isGroup) return reply('*Ye command group mein chalao.*');

    const method = String(process.env.GROUP_THEME_METHOD || '').trim();
    if (!method) {
      return reply('⚠️ *Group theme abhi configure nahi hai.*\nWajah: method naam verify nahi hua. Owner ko `GROUP_THEME_METHOD` env mein sahi function naam dena hoga.');
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,60}$/.test(method)) {
      return reply('❌ `GROUP_THEME_METHOD` ka format galat hai.');
    }
    if (typeof conn[method] !== 'function') {
      return reply(`❌ Is Baileys version mein \`${method}\` function nahi mila.`);
    }
    const name = String(q || '').trim();
    if (!name) return reply('Use: `.gtheme <theme-name>`');

    await conn[method](from, name);
    return reply(`✅ Group theme set: *${name}*`);
  } catch (e) {
    return reply('❌ ' + String((e && e.message) || e).slice(0, 150));
  }
});
