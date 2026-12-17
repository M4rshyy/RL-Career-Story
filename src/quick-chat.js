'use strict';
// RL Career Story: the team quick chat in the Hub (its page, its settings, and the match details it needs).
// Only used without RLCareer Overhaul: with it, the Overhaul's own quick chat does all of this.
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// Adapted from RLCareer Overhaul 0.10.57 (src/quick-chat.cjs, src/camera-bridge.cjs, src/inventory.cjs), Copyright (c) 2026 Ettyg99, MIT License:
// licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt. The file names and formats are the Overhaul's, because its bot code
// (bots/) reads them. The menu in the game is in plugin/quickchat.h.
// Runs in the Hub's main process. Nothing here touches the Hub's files.

// Four groups, each opened with one D-pad direction. A group holds four lines (up, left, right, down), picked from its list.
const CATALOG = [
  { name: 'Orders', opener: '↑', options: [['got', 'I got it!'], ['go', 'Go for it!'], ['center', 'Go center!'], ['leave', 'Leave it!'], ['demo', 'Bump the defender!']] },
  { name: 'Kick-off', opener: '↓', options: [['got', 'I got it!'], ['go', 'Go for it!'], ['hold', 'Stay back!'], ['follow', 'Cheat up!'], ['boost', 'Grab boost!']] },
  { name: 'Requests', opener: '←', options: [['defend', 'Defend?'], ['attack', 'Attack?'], ['receive', 'Center?'], ['pass-mid', 'Pass mid?'], ['pass', 'Pass?']] },
  { name: 'Support', opener: '→', options: [['rotate', 'Rotate back?'], ['receive', 'Center?'], ['pass', 'Pass?'], ['defend', 'Defend?']] }
];
const NOTE = 'rlc-quick-chat/v1'; // the settings travel as a day note, the one message of the Hub's that carries free text
const STORE = 'rlc-quick-chat';

// What the player chose, made whole: a group or a line that is missing or unknown gets its normal value.
function tidySettings(input) {
  const s = input && typeof input === 'object' ? input : {};
  return {
    enabled: s.enabled === true,
    botCalls: s.botCalls !== false,
    groups: CATALOG.map((_, g) => (s.groups && s.groups[g]) !== false),
    lines: CATALOG.flatMap((group, g) => group.options.slice(0, 4).map((normal, i) => group.options.find(([id]) => s.bindings && id === s.bindings[g * 4 + i]) || normal))
  };
}

// inventory-quick-chat.tsv: "<start of the Hub> <on> <bots call> <until>", then 16 lines "<id>\t<words>" (empty: group off).
function menuText(settings, token, now) {
  return [[token, Number(settings.enabled), Number(settings.botCalls), now + 7200000].join(' '),
    ...settings.lines.map((line, i) => settings.groups[Math.floor(i / 4)] ? line.join('\t') : '\t'), ''].join('\n');
}

async function installTeamChat(o) {
  const { L, fs, path, G, log } = o;
  if (o.overhaul) { G.teamChatUi = null; return 'team quick chat: the Overhaul brings its own'; }
  if (!o.token) return 'team quick chat: off (the Hub was not opened by Career Story)';
  if (!L.sideLineup || !L.lineupFor || !L.userSideId || typeof L.setDayNote !== 'function') return 'team quick chat: this Hub version does not fit';
  const chat = G.teamChat = G.teamChat || { hooked: false, dir: null, now: null, last: null };
  chat.settings = tidySettings(null);
  try { chat.settings = tidySettings(await o.run('JSON.parse(localStorage.getItem(' + JSON.stringify(STORE) + ') || "{}")')); } catch (e) { /* the normal ones */ }

  const put = (file, text) => {
    const temp = file + '.' + o.token + '.tmp';
    write(temp, text);
    try { fs.renameSync(temp, file); } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  };
  const write = chat.write = chat.write || fs.writeFileSync;
  const clean = name => String(name).replace(/[;"\r\n\t]/g, ' ').trim();
  chat.menu = () => { if (chat.dir) try { put(path.join(chat.dir, 'inventory-quick-chat.tsv'), menuText(chat.settings, o.token, Date.now())); } catch (e) { log('team quick chat: ' + e.message); } };

  // Everyone else in this match: your two team-mates and the other three (all six when you only watch). Empty when it is
  // not a normal 3v3, or when two of them have the same name.
  chat.others = ({ state, fixture, ids }) => {
    const side = L.userSideId(state, fixture);
    const other = side == null ? null : L.teamById(state, fixture.homeId === side ? fixture.awayId : fixture.homeId);
    if (!other) return [];
    const list = [...ids, ...L.lineupFor(state, other, fixture)].filter(id => fixture.spectating || id !== state.userPlayerId);
    const want = fixture.spectating ? 6 : 5;
    const out = list.map(id => { const p = L.playerById(state, id); const r = Number(p && p.rating) || 70;
      // The bot moves look at eight attributes; the Hub has one rating, so each of them is that rating.
      return { name: clean(p && p.name || ''), attack: r, defense: r, passing: r, bumps: r, communication: r, mechanics: r, gameSense: r, ballControl: r }; });
    const ok = out.length === want && !list.includes(state.userPlayerId) && out.every(p => p.name && p.name.length <= 90) && new Set(out.map(p => p.name.toLowerCase())).size === want;
    return ok ? out : [];
  };

  // The Hub writes locker.txt right before every game: the moment to say who plays.
  chat.match = dir => {
    chat.dir = dir;
    chat.menu();
    const file = path.join(dir, 'inventory-cameras.tsv');
    const others = chat.now && chat.now.fixture && !chat.now.fixture.played ? chat.others(chat.now) : [];
    if (!others.length) { if (fs.existsSync(file)) put(file, ''); return; }
    const f = chat.now.fixture, small = n => Number.isSafeInteger(n) && n >= 0 && n <= 9 ? n : 0;
    const token = o.token + '-' + f.id + '-' + (f.games ? f.games.length : 0), until = Date.now() + 30 * 60 * 1000;
    const home = L.userSideId(chat.now.state, f) === f.homeId;
    const series = [(f.games ? f.games.length : 0) + 1, f.bestOf, home ? f.homeWins : f.awayWins, home ? f.awayWins : f.homeWins].map(small);
    put(file, [token, until, others.length, ...series].join(' ') + '\n' + others.map(p => p.name).join('\n') + '\n\n\n\n0\n');
    put(path.join(dir, 'rlc-bot-styles.json'), JSON.stringify({ token, expires: until, players: others }));
  };

  if (!chat.hooked) {
    chat.hooked = true;
    const side = L.sideLineup;
    L.sideLineup = Object.assign(function (state, fixture, ...rest) {
      const ids = side.call(this, state, fixture, ...rest);
      if (fixture && Array.isArray(ids)) chat.now = { state, fixture, ids };
      return ids;
    }, side);
    fs.writeFileSync = function (file, ...rest) {
      const out = write.call(this, file, ...rest);
      if (typeof file === 'string' && /[\\/]data[\\/]rlcareermode[\\/]locker\.txt$/i.test(file)) { try { chat.match(path.dirname(file)); } catch (e) { log('team quick chat: ' + e.message); } }
      return out;
    };
    const note = L.setDayNote;
    L.setDayNote = Object.assign(function (state, day, text) {
      if (day !== NOTE) return note.apply(this, arguments);
      if (typeof text !== 'string' || text.length > 1000) return { ok: false };
      try { chat.settings = tidySettings(JSON.parse(text)); } catch (e) { return { ok: false }; }
      chat.menu();
      return { ok: true };
    }, note);
  }
  G.teamChatUi = '(' + teamChatPage.toString() + ')(' + JSON.stringify({ CATALOG, NOTE, STORE }) + ')';
  return 'team quick chat: ready' + (chat.settings.enabled ? '' : ' (switched off: Quick Chat tab)');
}

// The Quick Chat tab. Runs in the Hub's window.
function teamChatPage({ CATALOG, NOTE, STORE }) {
  if (typeof topbarHtml !== 'function' || typeof tabInnerHtml !== 'function' || window.__rlcsTeamChat) return;
  window.__rlcsTeamChat = true;
  const TAB = 'rlc-quick-chat';
  const saved = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } };
  const style = document.createElement('style');
  style.textContent = `
    .rlcs-qc{max-width:1050px;margin-inline:auto}
    .rlcs-qc-on{display:flex;flex-wrap:wrap;gap:10px}
    .rlcs-qc-on label{display:flex;align-items:center;gap:8px;padding:7px 11px;background:var(--navy-2);border-radius:var(--r-sm)}
    .rlcs-qc input[type=checkbox]{accent-color:var(--accent)}
    .rlcs-qc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;margin:18px 0}
    .rlcs-qc fieldset{margin:0;padding:15px 17px;border:1px solid color-mix(in srgb,var(--text) 15%,transparent);border-radius:var(--r-sm);background:var(--navy-2)}
    .rlcs-qc legend{display:flex;align-items:center;gap:8px;padding:0 6px;font-size:var(--f-label);font-weight:800}
    .rlcs-qc-hint{color:var(--text-dim);font-size:var(--f-small);margin:6px 0}
    .rlcs-qc kbd{display:grid;place-items:center;min-width:29px;height:28px;border:1px solid color-mix(in srgb,var(--text) 25%,transparent);border-radius:6px;font:700 16px/1 sans-serif}
    .rlcs-qc legend kbd{color:var(--accent)}
    .rlcs-qc-line{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:10px;margin-top:8px}
    .rlcs-qc-line select{width:100%;min-height:36px;padding:5px 9px;font:inherit;color:var(--text);background:var(--navy-3,var(--navy-2));border:1px solid color-mix(in srgb,var(--text) 23%,transparent);border-radius:var(--r-sm)}
    .rlcs-qc-line select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .rlcs-qc-foot{display:flex;align-items:center;gap:12px}`;
  document.head.append(style);
  const top = topbarHtml, inner = tabInnerHtml;
  topbarHtml = function (...args) {
    // Before the inbox of a manager, or the agency of a player.
    return top.apply(this, args).replace(/<button\b[^>]*data-action="tab"[^>]*data-tab="(?:inbox|agency)"/,
      m => '<button type="button" class="' + (tab === TAB ? 'active' : '') + '" data-action="tab" data-tab="' + TAB + '">Quick Chat</button>' + m);
  };
  tabInnerHtml = function (...args) {
    if (tab !== TAB) return inner.apply(this, args);
    const s = saved(), arrows = ['↑', '←', '→', '↓'], words = ['Up', 'Left', 'Right', 'Down'];
    const tick = on => on ? ' checked' : '';
    const groups = CATALOG.map((group, g) => '<fieldset><legend><kbd>' + group.opener + '</kbd>' + group.name + '</legend>' +
      '<label><input type="checkbox" name="group' + g + '"' + tick((s.groups && s.groups[g]) !== false) + '> Use this group</label>' +
      '<p class="rlcs-qc-hint">Press ' + group.opener + ' on the D-pad, then a direction.</p>' + arrows.map((arrow, i) => {
        const at = g * 4 + i, known = group.options.some(([id]) => s.bindings && id === s.bindings[at]), chosen = known ? s.bindings[at] : group.options[i][0];
        return '<label class="rlcs-qc-line"><kbd aria-hidden="true">' + arrow + '</kbd><select name="line' + at + '" aria-label="' + group.name + ', ' + words[i] + '">' +
          group.options.map(([id, label]) => '<option value="' + id + '"' + (id === chosen ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>';
      }).join('') + '</fieldset>').join('');
    return '<section class="card rlcs-qc"><div class="card-h">Quick Chat</div><div class="card-b"><form id="rlcs-qc-form"><div class="rlcs-qc-on">' +
      '<label><input name="enabled" type="checkbox"' + tick(s.enabled) + '> Team quick chat</label>' +
      '<label><input name="botCalls" type="checkbox"' + tick(s.botCalls !== false) + '> Team-mates say what they do</label></div>' +
      '<p class="rlcs-qc-hint">Tell your bot team-mates what to do with the controller\'s D-pad. Works in the 3v3 matches you play.</p>' +
      '<div class="rlcs-qc-grid">' + groups + '</div>' +
      '<p class="rlcs-qc-hint">While this is on, the D-pad is for quick chat in those matches. Kick-off lines work until the first touch.</p>' +
      '<div class="rlcs-qc-foot"><button class="btn primary" type="submit">Save</button><span role="status"></span></div></form></div></section>';
  };
  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form || form.id !== 'rlcs-qc-form') return;
    event.preventDefault();
    const v = new FormData(form);
    const s = { enabled: v.has('enabled'), botCalls: v.has('botCalls'), groups: CATALOG.map((_, g) => v.has('group' + g)), bindings: Array.from({ length: CATALOG.length * 4 }, (_, i) => v.get('line' + i)) };
    localStorage.setItem(STORE, JSON.stringify(s));
    let said = 'Saved';
    try { const r = await window.hub.setDayNote({ day: NOTE, text: JSON.stringify(s) }); if (r && r.ok === false) said = 'Saved for the next start'; } catch (e) { said = 'Saved for the next start'; }
    const status = document.querySelector('#rlcs-qc-form [role="status"]');
    if (status) status.textContent = said;
  });
}

if (typeof module !== 'undefined') module.exports = { installTeamChat, tidySettings, menuText, CATALOG };
