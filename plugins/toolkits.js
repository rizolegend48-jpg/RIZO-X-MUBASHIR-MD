// plugins/toolkits.js — TOOLKITS category
//   .toolkits            -> saari toolkits ki list
//   .<pattern>            -> us specific tool ka link (misal: .dark, .sonia, .king)

const { cmd } = require('../rizoo');
const config = require('../config');

const P = () => config.PREFIX || '.';

// ---------------- BUILT-IN TOOLKITS ----------------
const TOOLKITS = [
    { pattern: 'rizotools',   alias: ['rizo-tools'],         title: 'FRIENDS TOLKITTOOLS',    link: 'https://aman-tools46.vercel.app' },
    { pattern: 'dark',        alias: ['darktoolkit'],        title: 'Dark',          link: 'https://www.mediafire.com/file/jvxfa76bk5oasnl/%25F0%259D%2590%2583%25F0%259D%2590%2580%25F0%259D%2590%2591%25F0%259D%2590%258A_%25F0%259D%2590%2587%25F0%259D%2590%2580%25F0%259D%2590%2582%25F0%259D%2590%258A%25F0%259D%2590%2584%25F0%259D%2590%2591_%25F0%259D%2590%2593%25F0%259D%2590%258E%25F0%259D%2590%258E%25F0%259D%2590%258B%25F0%259D%2590%2592.apk/file' },
    { pattern: 'sonia',       alias: ['soniatool'],          title: 'Sonia',         link: 'https://www.mediafire.com/file/ft6b9uw0mqtdkz7/Sonia_Tool_.apk/file' },
    { pattern: 'king',        alias: ['kingtoolkit'],        title: 'king',          link: 'https://apkpure.com/king-toolkit/aplic3554836.vor/download' },
    { pattern: 'zaddi',       alias: ['ziddinawab'],         title: 'Zaddi',         link: 'https://www.mediafire.com/file/3n54trabwp98i86/%F0%9D%99%95%F0%9D%99%9A%F0%9D%99%99%F0%9D%99%99%F0%9D%99%A2+%F0%9D%99%91%F0%9D%99%96%F0%9D%99%A0%F0%9D%99%96%F0%9D%99%AF-%E2%9C%98-%F0%9F%87%B5%F0%9F%87%B0_3.0.apk/file' },
    { pattern: 'juttxbrand',  alias: ['juttx'],              title: 'JUTTXBRAND',   link: 'https://www.mediafire.com/file/wmkh7g7vbpgg8q8/JUTTXBRAND_Toolkit.zip/file' },
    { pattern: 'ahmad',       alias: ['ahmadtoolkit'],       title: 'Ahmad',         link: 'https://www.mediafire.com/file/igopfabls8aitq4/Ahmad_Toolkit.apk/file' },
    { pattern: 'oldxtoolkit', alias: ['old-x-toolkit', 'oldx'], title: 'Old-X-Toolkit', link: 'https://www.mediafire.com/file/ejlsjntjascx5pq/%255B_%25F0%259D%2597%25A2%25F0%259D%2597%259F%25F0%259D%2597%2597-%25F0%259D%2597%25AB-%25F0%259D%2597%259C%25F0%259D%2597%259E_%25F0%259D%2597%25A7%25F0%259D%2597%25A2%25F0%259D%2597%25A2%25F0%259D%2597%259F%25F0%259D%2597%259E%25F0%259D%2597%259C%25F0%259D%2597%25A7_%25E2%258D%259F_%255D_9.8.apk/file' },
    { pattern: 'ajnabi',      alias: ['ajnabitoolkit'],      title: 'Ajnabi',        link: 'https://www.mediafire.com/file/t4q8nuhp8ub4zg4/Ajnabi_Toolkit_Version_6.apk/file' },
    { pattern: 'harami',      alias: ['haramitoolkit'],      title: 'Harami',        link: 'https://www.mediafire.com/file/n223rwer8jsf4ka/base.apk/file' },
    { pattern: 'lord',        alias: ['lordhackers'],        title: 'Lord',          link: 'https://www.mediafire.com/file/ogfdresozxgip3b/Loard_Hackers_Tool_%25F0%259F%2592%2580_1.0.apk/file' },
    { pattern: 'legend',      alias: ['legendtoolkit'],      title: 'Legend',        link: 'https://www.mediafire.com/file/fo4har5tcofnr4x/LEGEND_TOOLKIT_1.0.apk/file' },
    { pattern: 'foji',        alias: ['fauji', 'faujitoolkit'], title: 'Foji',       link: 'https://www.mediafire.com/file/qoyhbfv3o687e43/Fauji_Toolkit_9.8.apk/file' },
    { pattern: 'heavy',       alias: ['heavytoolkit'],       title: 'Heavy',         link: 'https://www.mediafire.com/file/2f3cinichqroywq/base-1.apk/file' },
    { pattern: 'badshah',     alias: ['badshahdb'],          title: 'Badshah',       link: 'https://www.mediafire.com/file/b8rnbqq4e6ff07y/Badshah_DB_3.38.3.4.apk/file' },
    { pattern: 'gp',          alias: ['gptool', 'gptoolkit'], title: 'GP',           link: 'https://www.mediafire.com/file/u4y24rq7yz5qy4p/GP_TOOL_2.0_1.0.apk/file' }
];

for (const t of TOOLKITS) {
    cmd({
        pattern: t.pattern, alias: t.alias, desc: `${t.title} toolkit`, use: `.${t.pattern}`,
        category: 'toolkits', react: '🧰', filename: __filename
    }, async (conn, mek, m, { from }) => {
        const text = `🧰 *${t.title}*\n\n📥 Download:\n${t.link}`;
        try {
            const cm = require('./carousel-menu');
            if (await cm.sendButtons(conn, from, mek, text, [cm.urlButton('📥 Download', t.link)])) return;
        } catch (_) {}
        return conn.sendMessage(from, { text }, { quoted: mek });
    });
}

cmd({
    pattern: 'toolkits',
    alias: ['toolkit', 'toolkitlist'],
    desc: 'Toolkits ki list',
    use: '.toolkits',
    category: 'toolkits',
    react: '🧰',
    filename: __filename
}, async (conn, mek, m, { from }) => {
    const text = `🧰 *TOOLKITS*\n\n` +
        TOOLKITS.map(t => `➤ ${P()}${t.pattern}  — ${t.title}`).join('\n');
    return conn.sendMessage(from, { text }, { quoted: mek });
});
