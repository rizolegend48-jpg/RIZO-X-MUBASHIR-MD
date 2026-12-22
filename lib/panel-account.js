// lib/panel-account.js — owner panel se apne paired WhatsApp account ko poori tarah control karo.
//
// Owner gate: actions sirf un sessions par chalte hain jinka number OWNER_NUMBER / OWNER_NUMBERS
// (config ya env) mein hai. Baaki sessions par 403 aata hai. "info" action sab ke liye chalta hai taake panel verify dikha sake.
// Destructive actions (leave, block, remove member, revoke invite) ke liye body mein confirm:true zaroori hai.
// Chats ka content kabhi padha nahi jata, aur message ya status ka text kabhi log nahi hota.

const JID_OK = /@(s\.whatsapp\.net|g\.us|newsletter)$/;
const clean = v => String(v || '').replace(/\D/g, '');
const httpErr = (status, message) => Object.assign(new Error(message), { status });

// Privacy setters: codebase mein verify nahi hue, isliye runtime check hota hai (function na ho to 501).
const PRIVACY = {
    lastSeen:    ['updateLastSeenPrivacy', ['all', 'contacts', 'contact_blacklist', 'none']],
    online:      ['updateOnlinePrivacy', ['all', 'match_last_seen']],
    profilePic:  ['updateProfilePicturePrivacy', ['all', 'contacts', 'contact_blacklist', 'none']],
    status:      ['updateStatusPrivacy', ['all', 'contacts', 'contact_blacklist', 'none']],
    readReceipts:['updateReadReceiptsPrivacy', ['all', 'none']],
    groupsAdd:   ['updateGroupsAddPrivacy', ['all', 'contacts', 'contact_blacklist', 'none']]
};
const needFn = (s, name) => { if (typeof s[name] !== 'function') throw httpErr(501, `Is Baileys version mein ${name} nahi mila`); };

module.exports = function mountPanelAccount(router, auth, deps) {
    const { activeSockets, channelList, isOwnerNumber, ownerNumbers } = deps;

    const sessionFor = (number) => {
        const s = activeSockets.get(clean(number));
        if (!s || !s.user) throw httpErr(409, 'Ye session connected nahi hai');
        return s;
    };

    // number, group JID (@g.us), ya channel JID (@newsletter) ko sahi JID banata hai
    const toJid = (raw) => {
        const v = String(raw || '').trim();
        if (!v) throw httpErr(400, 'Target khali hai');
        const jid = v.includes('@') ? v : clean(v) + '@s.whatsapp.net';
        if (!JID_OK.test(jid)) throw httpErr(400, 'Target sahi nahi: number, group ID ya channel ID do');
        if (jid.endsWith('@s.whatsapp.net') && clean(jid).length < 8) throw httpErr(400, 'Number galat hai');
        return jid;
    };
    const groupJid = raw => { const j = toJid(raw); if (!j.endsWith('@g.us')) throw httpErr(400, 'Ye group ID nahi hai'); return j; };
    const chanJid = raw => { const j = toJid(raw); if (!j.endsWith('@newsletter')) throw httpErr(400, 'Ye channel ID nahi hai'); return j; };
    const personJids = (arr, max = 50) => {
        if (!Array.isArray(arr) || !arr.length) throw httpErr(400, 'Kam se kam ek number daalo');
        if (arr.length > max) throw httpErr(400, `Ek baar mein ${max} tak hi`);
        return arr.map(n => {
            const j = toJid(n);
            if (!j.endsWith('@s.whatsapp.net')) throw httpErr(400, 'Member ke liye number daalo');
            return j;
        });
    };
    const inviteCode = (raw) => {
        const m = String(raw || '').match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/);
        const code = m ? m[1] : String(raw || '').trim();
        if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) throw httpErr(400, 'Invite link ya code sahi nahi hai');
        return code;
    };
    const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const requireConfirm = (b) => { if (b.confirm !== true) throw httpErr(400, 'Confirm zaroori hai (confirm: true)'); };

    const H = {
        // ---------- account ----------
        info: async (b, s) => ({
            number: clean(b.number),
            jid: s.user.id,
            name: s.user.name || '',
            connected: true,
            ownerVerified: !!isOwnerNumber(b.number),
            ownerNumbers: ownerNumbers()
        }),
        set_status: async (b, s) => { const t = text(b.text, 139); if (!t) throw httpErr(400, 'Status khali hai'); await s.updateProfileStatus(t); return { ok: true }; },
        set_name: async (b, s) => { const t = text(b.name, 25); if (!t) throw httpErr(400, 'Naam khali hai'); await s.updateProfileName(t); return { ok: true }; },
        presence: async (b, s) => {
            if (!['available', 'unavailable'].includes(b.state)) throw httpErr(400, 'state: available ya unavailable');
            await s.sendPresenceUpdate(b.state); return { ok: true };
        },

        // ---------- messaging ----------
        send: async (b, s) => {
            const jid = toJid(b.to);
            const t = text(b.text, 4000);
            if (!t) throw httpErr(400, 'Message khali hai');
            await s.sendMessage(jid, { text: t });
            return { ok: true, to: jid };
        },
        status_post: async (b, s) => {
            const t = text(b.text, 700);
            if (!t) throw httpErr(400, 'Status text khali hai');
            await s.sendMessage('status@broadcast', { text: t });
            return { ok: true };
        },
        check_number: async (b, s) => {
            const n = clean(b.target);   // b.number session ke liye hai, yeh target number alag field mein
            if (n.length < 8) throw httpErr(400, 'Number galat hai');
            const r = ((await s.onWhatsApp(n + '@s.whatsapp.net')) || [])[0];
            return { exists: !!(r && r.exists), jid: (r && r.jid) || null };
        },

        // ---------- contacts ----------
        block: async (b, s) => { const j = toJid(b.jid); requireConfirm(b); await s.updateBlockStatus(j, 'block'); return { ok: true }; },
        unblock: async (b, s) => { const j = toJid(b.jid); await s.updateBlockStatus(j, 'unblock'); return { ok: true }; },

        // ---------- groups ----------
        groups: async (b, s) => {
            const all = await s.groupFetchAllParticipating();
            const groups = Object.entries(all || {}).map(([jid, g]) => ({
                jid,
                name: (g && g.subject) || '(naam nahi)',
                size: Array.isArray(g && g.participants) ? g.participants.length : 0,
                announce: !!(g && g.announce)
            })).sort((x, y) => x.name.localeCompare(y.name));
            return { groups };
        },
        group_info: async (b, s) => {
            const j = groupJid(b.jid);
            const m = await s.groupMetadata(j);
            const parts = Array.isArray(m.participants) ? m.participants : [];
            return {
                jid: j,
                name: m.subject || '',
                desc: m.desc || '',
                size: parts.length,
                announce: !!m.announce,
                admins: parts.filter(p => p.admin).map(p => ({ jid: p.id, number: clean(p.id) }))
            };
        },
        group_create: async (b, s) => {
            const name = text(b.name, 25);
            if (!name) throw httpErr(400, 'Group ka naam daalo');
            const g = await s.groupCreate(name, personJids(b.numbers || [], 20));
            return { ok: true, jid: (g && (g.id || g.gid)) || null };
        },
        group_subject: async (b, s) => { const j = groupJid(b.jid); const t = text(b.text, 25); if (!t) throw httpErr(400, 'Naam khali hai'); await s.groupUpdateSubject(j, t); return { ok: true }; },
        group_desc: async (b, s) => { const j = groupJid(b.jid); await s.groupUpdateDescription(j, text(b.text, 512)); return { ok: true }; },
        group_settings: async (b, s) => {
            const j = groupJid(b.jid);
            await s.groupSettingUpdate(j, b.announce === true ? 'announcement' : 'not_announcement');
            return { ok: true, announce: b.announce === true };
        },
        // group logo (updateProfilePicture group JID par: Baileys docs ke mutabiq; codebase mein group par verify nahi hua, isliye server ka error seedha dikhta hai)
        group_pic_set: async (b, s) => {
            const j = groupJid(b.jid);
            const raw = String(b.base64 || '').replace(/^data:image\/[\w.+-]+;base64,/, '');
            if (!raw) throw httpErr(400, 'Logo image (base64) daalo');
            const buf = Buffer.from(raw, 'base64');
            if (!buf.length || buf.length > 2 * 1024 * 1024) throw httpErr(400, 'Logo 2 MB se chhota hona chahiye');
            await s.updateProfilePicture(j, buf);
            return { ok: true, jid: j };
        },
        group_pic_remove: async (b, s) => {
            const j = groupJid(b.jid);
            requireConfirm(b);
            await s.removeProfilePicture(j);
            return { ok: true, jid: j };
        },
        group_members: async (b, s) => {
            const j = groupJid(b.jid);
            if (!['add', 'remove', 'promote', 'demote'].includes(b.op)) throw httpErr(400, 'op: add, remove, promote ya demote');
            if (b.op === 'remove') requireConfirm(b);
            const ps = personJids(b.numbers);
            await s.groupParticipantsUpdate(j, ps, b.op);
            return { ok: true, count: ps.length };
        },
        group_invite: async (b, s) => {
            const j = groupJid(b.jid);
            const code = await s.groupInviteCode(j);
            return { link: code ? `https://chat.whatsapp.com/${code}` : null };
        },
        group_revoke: async (b, s) => { const j = groupJid(b.jid); requireConfirm(b); await s.groupRevokeInvite(j); return { ok: true }; },
        group_join: async (b, s) => {
            const code = inviteCode(b.link);
            const id = await s.groupAcceptInvite(code);
            return { ok: true, jid: id || null };
        },
        leave_group: async (b, s) => { const j = groupJid(b.jid); requireConfirm(b); await s.groupLeave(j); return { ok: true, left: j }; },

        // ---------- lookup (read-only; codebase mein verified: profilePictureUrl, groupGetInviteInfo, newsletterMetadata) ----------
        pic_of: async (b, s) => {
            const j = toJid(b.jid || b.target);
            const kind = b.kind === 'preview' ? 'preview' : 'image';
            let url = null;
            try { url = await s.profilePictureUrl(j, kind); } catch (_) { url = null; }
            return { jid: j, kind, url: url || null };
        },
        group_invite_info: async (b, s) => {
            const code = inviteCode(b.link);
            needFn(s, 'groupGetInviteInfo');
            const info = await s.groupGetInviteInfo(code);
            return { info: info || null };
        },
        channel_info: async (b, s) => {
            const raw = String(b.key || '').trim();
            if (!raw) throw httpErr(400, 'Channel ka link ya JID daalo');
            const meta = raw.includes('@newsletter')
                ? await s.newsletterMetadata('jid', chanJid(raw))
                : await s.newsletterMetadata('invite', inviteCode(raw));
            return { info: meta || null };
        },

        // ---------- channels ----------
        channels: async () => ({ channels: channelList().map(jid => ({ jid })) }),
        channel_follow: async (b, s) => { const j = chanJid(b.jid); await s.newsletterFollow(j); return { ok: true }; },
        leave_channel: async (b, s) => {
            const j = chanJid(b.jid);
            requireConfirm(b);
            // newsletterUnfollow codebase mein verify nahi hua; Baileys version mein na ho to honest error
            if (typeof s.newsletterUnfollow !== 'function') {
                throw httpErr(501, 'Is Baileys version mein newsletterUnfollow nahi mila. Baileys version check karo.');
            }
            await s.newsletterUnfollow(j);
            return { ok: true, left: j };
        },

        // ---------- profile picture (codebase mein verified: updateProfilePicture / removeProfilePicture) ----------
        pic_set: async (b, s) => {
            const raw = String(b.base64 || '').replace(/^data:image\/[\w.+-]+;base64,/, '');
            if (!raw) throw httpErr(400, 'Image (base64) daalo');
            const buf = Buffer.from(raw, 'base64');
            if (!buf.length || buf.length > 2 * 1024 * 1024) throw httpErr(400, 'Image 2 MB se chhoti honi chahiye');
            await s.updateProfilePicture(s.user.id, buf);
            return { ok: true };
        },
        pic_remove: async (b, s) => { requireConfirm(b); await s.removeProfilePicture(s.user.id); return { ok: true }; },
        about_of: async (b, s) => {
            const j = toJid(b.jid || b.target);
            const r = await s.fetchStatus(j).catch(() => null);
            return { jid: j, result: Array.isArray(r) ? (r[0] || null) : (r || null) };
        },

        // ---------- group extras (codebase mein verified) ----------
        group_ephemeral: async (b, s) => {
            const j = groupJid(b.jid);
            const secs = Number(b.seconds);
            if (![0, 86400, 604800, 7776000].includes(secs)) throw httpErr(400, 'seconds: 0, 86400, 604800 ya 7776000');
            await s.groupToggleEphemeral(j, secs);
            return { ok: true };
        },
        group_add_mode: async (b, s) => {
            const j = groupJid(b.jid);
            if (!['all_member_add', 'admin_add'].includes(b.mode)) throw httpErr(400, 'mode: all_member_add ya admin_add');
            await s.groupMemberAddMode(j, b.mode);
            return { ok: true };
        },
        group_join_approval: async (b, s) => {
            const j = groupJid(b.jid);
            if (!['on', 'off'].includes(b.mode)) throw httpErr(400, 'mode: on ya off');
            await s.groupJoinApprovalMode(j, b.mode);
            return { ok: true };
        },
        group_requests: async (b, s) => {
            const j = groupJid(b.jid);
            const list = (await s.groupRequestParticipantsList(j)) || [];
            return { requests: list.map(r => { const id = (r && (r.jid || r.id)) || ''; return { jid: id, number: clean(id) }; }) };
        },
        group_request_update: async (b, s) => {
            const j = groupJid(b.jid);
            if (!['approve', 'reject'].includes(b.op)) throw httpErr(400, 'op: approve ya reject');
            if (b.op === 'reject') requireConfirm(b);
            const ps = personJids(b.numbers);
            await s.groupRequestParticipantsUpdate(j, ps, b.op);
            return { ok: true, count: ps.length };
        },

        // ---------- privacy, blocklist, chat (Baileys API codebase mein verified nahi: runtime check) ----------
        privacy_set: async (b, s) => {
            const p = PRIVACY[b.key];
            if (!p) throw httpErr(400, 'key galat hai');
            if (!p[1].includes(b.value)) throw httpErr(400, `value: ${p[1].join(', ')}`);
            needFn(s, p[0]);
            await s[p[0]](b.value);
            return { ok: true };
        },
        privacy_get: async (b, s) => {
            needFn(s, 'fetchPrivacySettings');
            return { privacy: await s.fetchPrivacySettings(true) };
        },
        blocklist: async (b, s) => {
            needFn(s, 'fetchBlocklist');
            const list = (await s.fetchBlocklist()) || [];
            return { blocked: list.map(j => ({ jid: j, number: clean(j) })) };
        },
        chat_mute: async (b, s) => {
            const j = toJid(b.jid);
            const hours = Number(b.hours) || 0;
            if (hours < 0 || hours > 8760) throw httpErr(400, 'hours 0 se 8760 ke beech');
            needFn(s, 'chatModify');
            await s.chatModify({ mute: hours > 0 ? Date.now() + hours * 3600000 : null }, j);
            return { ok: true, muted: hours > 0 };
        },

        // ---------- newsletter (channel create / rename) + business profile (runtime check) ----------
        newsletter_create: async (b, s) => {
            const name = text(b.name, 64);
            if (!name) throw httpErr(400, 'Channel ka naam daalo');
            needFn(s, 'newsletterCreate');
            const r = await s.newsletterCreate(name, text(b.description, 2048) || undefined);
            return { ok: true, jid: (r && (r.id || r.jid)) || null };
        },
        newsletter_rename: async (b, s) => {
            const j = chanJid(b.jid);
            const name = text(b.name, 64);
            if (!name) throw httpErr(400, 'Naam khali hai');
            needFn(s, 'newsletterUpdateName');
            await s.newsletterUpdateName(j, name);
            return { ok: true };
        },
        business_profile: async (b, s) => {
            const j = toJid(b.jid || b.target);
            needFn(s, 'getBusinessProfile');
            return { jid: j, profile: (await s.getBusinessProfile(j).catch(() => null)) || null };
        }
    };

    router.post('/api/panel/account', auth, async (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            const b = req.body || {};
            const fn = H[b.action];
            if (!fn) throw httpErr(400, 'Unknown action');
            if (b.action !== 'info' && !isOwnerNumber(b.number)) {
                throw httpErr(403, 'Ye number OWNER_NUMBER (config/env) mein nahi hai. Actions sirf owner number par chalte hain.');
            }
            const s = sessionFor(b.number);
            const out = await fn(b, s);
            res.json(out || { ok: true });
        } catch (e) {
            res.status(e.status || 500).json({ error: e.message });
        }
    });
};
