// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story - Conversations: Hub window UI. Injected next to the story UI.
// Adds your DMs (team-mates, other pros, journalists) to the Hub's own Chats window, next to the manager and agent,
// adds your club's coach as a chat of its own, gives the manager, agent and coach more you can ask them, lets you type
// to all three, and makes a typed answer on Socials count for what it actually says.
// Replies are written in the main process (by the local AI when it is installed, otherwise built in).
(function installTalkUi(version) {
  'use strict';
  if (window.__rlcTalkUi && window.__rlcTalkUi.version === version) return 'talk-ui-ready';
  try { window.__rlcTalkUi && window.__rlcTalkUi.destroy(); } catch (e) { /* older copy */ }
  if (typeof careerChatPaneHtml !== 'function' || typeof window.hub?.setDayNote !== 'function') return 'waiting-renderer';

  const NOTE = 'rlc-story/v1';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const career = () => { try { return typeof S !== 'undefined' && S ? S.career : null; } catch (e) { return null; } };
  const story = () => career()?.rlcStory || null;
  const playerMode = () => { try { return typeof isPlayerMode === 'function' ? isPlayerMode() : !!career()?.userPlayerId; } catch (e) { return false; } };
  const toast = (text, type) => { try { showToast(text, type); } catch (e) { /* no toast */ } };
  const face = (name, cls) => { try { return faceHtml(name, null, cls); } catch (e) { return ''; } };
  const day = d => { try { return fmtDayMonth(d); } catch (e) { return ''; } };
  const getWith = () => { try { return ccWith; } catch (e) { return null; } };
  // eslint-disable-next-line no-global-assign
  const setWith = v => { try { ccWith = v; ccAsk = null; ccTyping = null; } catch (e) { /* older Hub */ } };
  // A redraw of the Hub rebuilds its pages: unsaved ticks and choices in an open settings form (the Overhaul's
  // Quick Chat, for one) would go back to their saved values. Keep what is on screen across the redraw.
  const keepForms = draw => {
    const kept = [...document.querySelectorAll('form[id]')].map(f => [f.id, [...f.elements].filter(e => e.name && e.type !== 'submit' && e.type !== 'button')
      .map(e => [e.name, e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value, e.type])]);
    const active = document.activeElement && document.activeElement.form && document.activeElement.name ? [document.activeElement.form.id, document.activeElement.name] : null;
    draw();
    for (const [id, values] of kept) {
      const f = document.getElementById(id);
      if (!f || f.tagName !== 'FORM') continue;
      for (const [name, value, type] of values) {
        const e = f.elements[name];
        if (!e || e.type !== type) continue;
        if (type === 'checkbox' || type === 'radio') e.checked = value; else if (e.value !== value) e.value = value;
      }
    }
    if (active) { const f = document.getElementById(active[0]); const e = f && f.elements && f.elements[active[1]]; if (e && e.focus) try { e.focus({ preventScroll: true }); } catch (x) { /* gone */ } }
  };
  const redraw = () => { try { keepForms(() => render()); } catch (e) { /* Hub between screens */ } };

  // ---------- talking to the main process ----------
  async function send(action) {
    const saveId = career() ? S.saveId : null;
    const result = await window.hub.setDayNote({ day: NOTE, text: JSON.stringify(action) });
    if (result?.ok && result.career && S.saveId === saveId) {
      // eslint-disable-next-line no-global-assign
      S = { ...S, ...result };
      redraw();
    }
    return result;
  }
  window.__rlcRankedQ = window.__rlcRankedQ || [];
  const waiting = new Map();
  let nextId = 1;
  window.__rlcTalkIn = msg => { const w = waiting.get(msg && msg.id); if (w) { waiting.delete(msg.id); w(msg); } };
  const ask = (req, ms = 60000) => new Promise(resolve => {
    const id = 't' + nextId++;
    const timer = setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); resolve({ ok: false, error: 'timeout' }); } }, ms);
    waiting.set(id, msg => { clearTimeout(timer); resolve(msg || { ok: false }); });
    window.__rlcRankedQ.push(Object.assign({ id, svc: 'talk' }, req));
  });

  // ---------- data from the career ----------
  const MOOD = {
    close: ['Close', 'high'], friendly: ['Friendly', 'high'], warm: ['Warm', 'high'], neutral: ['Neutral', 'mid'],
    cold: ['Cold', 'low'], hostile: ['Hostile', 'low'], beef: ['Beef', 'low']
  };
  const TONE_TAG = { respect: 'respectful', humble: 'humble', joke: 'joking', callout: 'call-out', neutral: 'neutral' };
  const JOURNALISTS = { 'j:dani': ['Dani Brooks', 'The Boost Report'], 'j:mateo': ['Mateo Ruiz', 'Kickoff Weekly'], 'j:sam': ['Sam Okafor', 'RL Pulse'] };
  function moodOf(p) {
    const a = num(p && p.aff);
    if (num(p && p.heat) >= 2) return 'beef';
    return a >= 60 ? 'close' : a >= 30 ? 'friendly' : a >= 8 ? 'warm' : a > -10 ? 'neutral' : a > -35 ? 'cold' : 'hostile';
  }
  const playerById = id => (career()?.players || []).find(p => p && p.id === id) || null;
  const teamById = id => (career()?.teams || []).find(t => t && t.id === id) || null;
  // Your club's coach (the Overhaul's head coach for the club).
  function coachInfo() {
    const c = career();
    const me = c && playerById(c.userPlayerId);
    const team = me && me.teamId != null && me.teamId >= 0 ? teamById(me.teamId) : null;
    if (!team) return null;
    const mc = team.rlcMentalCoach;
    const id = (mc && mc.id) || (c.rlcCoaches && c.rlcCoaches.clubs && c.rlcCoaches.clubs[team.id]) || null;
    return id ? { name: (mc && mc.id === id && mc.name) || String(id), club: team.name || '' } : null;
  }
  function who(key) {
    const c = career(), s = story() || {};
    const p = (s.people || {})[key] || null;
    if (key === 'coach') {
      const co = coachInfo();
      return co ? { key, name: co.name, p, kind: 'coach', sub: 'Coach, ' + co.club, first: 'Coach, ' + co.club } : null;
    }
    if (/^p\d+$/.test(key)) {
      const pl = playerById(Number(key.slice(1)));
      if (!pl) return null;
      const me = playerById(c.userPlayerId) || {};
      const team = teamById(pl.teamId) || {};
      const mate = pl.teamId != null && pl.teamId >= 0 && pl.teamId === me.teamId;
      const rival = s.rival && s.rival.id === pl.id;
      return { key, name: pl.name, p, kind: 'player', mate, sub: (team.abbrev || team.name || 'Free agent') + (mate ? ' · teammate' : rival ? ' · rival' : ''),
        first: mate ? 'Teammate, ' + (team.name || '') : (team.name ? 'Pro, ' + team.name : 'Pro player') };
    }
    if (JOURNALISTS[key]) { const [name, outlet] = JOURNALISTS[key]; return { key, name, p, kind: 'journalist', sub: outlet, first: 'Journalist, ' + outlet }; }
    return null;
  }
  function threads() {
    const s = story();
    if (!s || !s.dms) return [];
    return Object.values(s.dms).filter(th => th && !['manager', 'agent', 'coach'].includes(th.key) && ((th.msgs || []).length || th.wait))
      .map(th => ({ th, w: who(th.key) })).filter(x => x.w)
      .sort((a, b) => String(b.th.lastAt || '').localeCompare(String(a.th.lastAt || '')) || num(b.th.unread) - num(a.th.unread));
  }
  const coachUnread = () => num(((story() || {}).dms || {}).coach?.unread);
  const ourUnread = () => threads().reduce((n, x) => n + num(x.th.unread), 0) + (coachInfo() ? coachUnread() : 0);

  // ---------- local state of this window ----------
  let picking = false, pickQuery = '', drafts = {}, sending = false, lastCount = {}, pollTimer = null, polling = false, sentAt = 0, asking = false;
  const askOpen = { manager: false, agent: false, coach: true };
  const activeKey = () => { const w = getWith(); return typeof w === 'string' && w.startsWith('rlcs:') ? w.slice(5) : null; };

  // ---------- html ----------
  function rowHtml(x) {
    const msgs = (x.th.msgs || []).filter(m => m.from !== 'note');
    const last = msgs[msgs.length - 1];
    const on = activeKey() === x.w.key;
    const unread = num(x.th.unread);
    const prev = x.th.wait ? 'typing...' : last ? (last.from === 'me' ? 'You: ' : '') + last.text : x.w.sub;
    return `<div class="pc-row rlcs-dm-row${on ? ' on' : ''}${unread ? ' unread' : ''}" data-rlcs-dm="${esc(x.w.key)}" role="button" tabindex="0">` +
      face(x.w.name, 'pc-row-face') +
      `<div class="pc-row-text"><div class="pc-row-name">${esc(x.w.name)}${unread ? ` <span class="nav-badge">${unread}</span>` : ''}</div>` +
      `<div class="pc-row-prev${last ? '' : ' quiet'}${x.th.wait ? ' rlcs-typing-prev' : ''}">${esc(prev)}</div></div>` +
      `<div class="pc-row-date">${last ? esc(day(last.date)) : ''}</div></div>`;
  }
  // The coach sits with the Hub's manager and agent rows, even before anything is said.
  function coachRowHtml() {
    const w = who('coach');
    if (!w) return '';
    const th = ((story() || {}).dms || {}).coach || { msgs: [], unread: 0, wait: 0 };
    return rowHtml({ th, w });
  }
  function listHtml() {
    const rows = threads();
    return coachRowHtml() + `<div class="rlcs-dm-head"><span>Messages</span><button class="rlcs-dm-new" data-rlcs-new>+ New message</button></div>` +
      (rows.length ? rows.map(rowHtml).join('') : `<div class="rlcs-dm-empty">Nobody has messaged you yet. Teammates, other pros and journalists will, as your career goes on, or start a conversation yourself.</div>`);
  }
  function meterHtml(p) {
    const a = Math.round(num(p && p.aff));
    const m = MOOD[moodOf(p)];
    const pct = Math.max(3, Math.min(100, (a + 100) / 2));
    return `<div class="cc-trust rlcs-rel"><div class="pc-morale-k">Relationship</div>` +
      `<div class="pc-meter"><div class="pc-meter-fill cc-${m[1]}" style="width:${pct}%"></div></div>` +
      `<div class="cc-trust-v ${m[1]}">${esc(m[0])}</div></div>`;
  }
  function logHtml(th, w) {
    const msgs = th ? th.msgs || [] : [];
    const out = msgs.map((m, i) => {
      if (m.from === 'note') return `<div class="cc-line-note"><span>${esc(m.text)}</span></div>`;
      const mine = m.from === 'me';
      const tag = mine && m.tone && m.tone !== 'neutral' ? `<span class="rlcs-tone ${esc(m.tone)}">came across ${esc(TONE_TAG[m.tone] || m.tone)}</span>` : '';
      const seen = mine && th.seen && i === msgs.length - 1 ? `<span class="rlcs-seen">Seen</span>` : '';
      return `<div class="pc-msg${mine ? ' mine' : ''}">` + (mine ? '' : face(w.name, 'cc-msg-face')) +
        `<span class="pc-bubble">${mine ? '' : `<span class="cc-who">${esc(w.name)}</span>`}${esc(m.text)}</span>${tag || seen ? `<span class="rlcs-under">${tag}${seen}</span>` : ''}</div>`;
    }).join('');
    const typing = th && th.wait ? `<div class="pc-msg">${face(w.name, 'cc-msg-face')}<span class="pc-bubble cc-typing"><i></i><i></i><i></i></span></div>` : '';
    return `<div class="pc-log cc-log rlcs-log" data-rlcs-log="${esc(w.key)}">${out || `<div class="ib-empty">Say something. They will remember how you talk to them.</div>`}${typing}</div>`;
  }
  // More you can ask your manager, agent or coach.
  function askHtml(role, busy) {
    const list = (window.__rlcStaffQs || {})[role] || [];
    if (!list.length) return '';
    const open = askOpen[role];
    return `<div class="rlcs-ask"><button class="rlcs-ask-toggle" data-rlcs-ask-toggle="${esc(role)}">${open ? '&#9662;' : '&#9656;'} More to ask<span class="rlcs-ask-n">${list.length}</span></button>` +
      (open ? `<div class="rlcs-ask-list">${list.map(q => `<button class="rlcs-qbtn" data-rlcs-ask="${esc(role)}" data-rlcs-q="${esc(q.id)}"${busy || asking ? ' disabled' : ''}>${esc(q.label)}</button>`).join('')}</div>` : '') +
      `</div>`;
  }
  function composerHtml(key, hint) {
    const busy = sending;
    return `<div class="rlcs-compose"><textarea class="rlcs-input" data-rlcs-input="${esc(key)}" maxlength="400" rows="2" placeholder="${esc(hint)}">${esc(drafts[key] || '')}</textarea>` +
      `<button class="btn primary sm rlcs-send" data-rlcs-send="${esc(key)}"${busy ? ' disabled' : ''}>Send</button></div>`;
  }
  function threadHtml(key) {
    const w = who(key);
    if (!w) return `<div class="ib-empty">They are not around any more.</div>`;
    const s = story() || {};
    const th = (s.dms || {})[key] || null;
    const p = w.p;
    const iv = th && th.interview && !th.interview.done ? th.interview : null;
    const head = `<div class="pc-head cc-head">${face(w.name, 'pc-head-face')}<div class="pc-id"><div class="pc-first">${esc(w.first)}</div>` +
      `<div class="pc-last">${esc(w.name)}</div><div class="pc-role"><span class="pc-dot"></span>${esc(w.kind === 'coach' ? 'Your coach: mindset, routines, the game' : w.kind === 'journalist' ? 'Media' : w.mate ? 'Teammate' : 'Pro player')}` +
      `${p && num(p.duo) ? ` · ${num(p.duo)} ranked games together` : ''}</div></div>${meterHtml(p)}</div>`;
    const stakes = iv ? `<div class="cc-stakes"><div class="cc-stake test"><b>Interview: ${esc(iv.topic)}</b><span>Question ${Math.min(num(iv.n) + 1, num(iv.of, 3))} of ${num(iv.of, 3)}. What you say gets printed.</span></div></div>` : '';
    const hint = w.kind === 'journalist' ? (iv ? 'Your answer (on the record)...' : 'Message ' + w.name + '...') : 'Message ' + w.name + '...';
    return head + stakes + logHtml(th, w) + (w.kind === 'coach' ? askHtml('coach', th && th.wait) : '') + composerHtml(key, hint);
  }
  function pickerHtml() {
    const c = career();
    const me = playerById(c.userPlayerId) || {};
    const s = story() || {};
    const q = pickQuery.trim().toLowerCase();
    const list = [];
    for (const pl of c.players || []) {
      if (!pl || pl.isUser || pl.retired || pl.teamId == null || pl.teamId < 0) continue;
      if (q && !pl.name.toLowerCase().includes(q)) continue;
      const p = (s.people || {})['p' + pl.id];
      const mate = pl.teamId === me.teamId;
      const team = teamById(pl.teamId) || {};
      list.push({ key: 'p' + pl.id, name: pl.name, sub: (team.abbrev || team.name || '') + (mate ? ' · teammate' : ''), p, rank: (mate ? 0 : p ? 1 : 2) * 1000 - num(pl.rating) });
    }
    for (const key of Object.keys(JOURNALISTS)) {
      const [name, outlet] = JOURNALISTS[key];
      if (!q || name.toLowerCase().includes(q) || outlet.toLowerCase().includes(q)) list.push({ key, name, sub: outlet + ' · journalist', p: (s.people || {})[key], rank: 2500 });
    }
    list.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    const rows = list.slice(0, 60).map(x => {
      const m = x.p ? MOOD[moodOf(x.p)] : null;
      return `<div class="pc-row rlcs-pick-row" data-rlcs-pick="${esc(x.key)}" role="button" tabindex="0">${face(x.name, 'pc-row-face')}` +
        `<div class="pc-row-text"><div class="pc-row-name">${esc(x.name)}</div><div class="pc-row-prev quiet">${esc(x.sub)}</div></div>` +
        `${m ? `<div class="pc-row-date rlcs-mood ${m[1]}">${esc(m[0])}</div>` : ''}</div>`;
    }).join('');
    return `<div class="pc-head cc-head"><div class="pc-id"><div class="pc-first">New message</div><div class="pc-last">Who do you want to talk to?</div></div>` +
      `<button class="btn ghost sm" data-rlcs-pick-close>Back</button></div>` +
      `<input class="rlcs-search" data-rlcs-search type="text" placeholder="Search players, teams or journalists" value="${esc(pickQuery)}">` +
      `<div class="pc-log rlcs-pick-list">${rows || '<div class="ib-empty">Nobody found.</div>'}</div>`;
  }

  // ---------- wrapping the Hub's chat ----------
  const orig = {
    pane: careerChatPaneHtml,
    unread: typeof careerChatUnread === 'function' ? careerChatUnread : null,
    manager: typeof ccManagerHtml === 'function' ? ccManagerHtml : null,
    agent: typeof ccAgentHtml === 'function' ? ccAgentHtml : null,
    post: typeof postHtml === 'function' ? postHtml : null,
    toast: typeof showToast === 'function' ? showToast : null
  };
  // The Hub says every simulated drill pays half; the grades above an A pay more than that.
  const hubToast = function (text, type) {
    const m = /^Simulated: grade (A\+|S\+?) - \+([\d.,]+) XP/.exec(String(text || ''));
    return orig.toast.call(this, m ? `Simulated: grade ${m[1]}! +${m[2]} XP. You only see that once in ${{ 'A+': 'twenty', S: 'forty', 'S+': 'a hundred' }[m[1]]} simulated drills.` : text, type);
  };
  // eslint-disable-next-line no-global-assign
  if (orig.toast) showToast = hubToast;
  function paneHtml() {
    const html = orig.pane.apply(this, arguments);
    if (!story() || !playerMode()) return html;
    try {
      const t = document.createElement('template');
      t.innerHTML = html;
      const list = t.content.querySelector('.pc-list');
      const main = t.content.querySelector('.pc-main');
      if (!list || !main) return html;
      list.insertAdjacentHTML('beforeend', listHtml());
      const key = activeKey();
      if (picking) main.innerHTML = pickerHtml();
      else if (key) main.innerHTML = threadHtml(key);
      if (picking || key) list.querySelectorAll('.pc-row[data-with].on').forEach(r => r.classList.remove('on'));
      return t.innerHTML;
    } catch (e) { return html; }
  }
  function managerHtml(view) {
    const html = orig.manager.apply(this, arguments);
    if (!story() || !view || !view.manager) return html;
    try {
      const th = (story().dms || {}).manager;
      const t = document.createElement('template');
      t.innerHTML = html;
      const log = t.content.querySelector('.pc-log');
      if (log && th && th.wait) {
        log.insertAdjacentHTML('beforeend', `<div class="pc-msg">${face(view.manager.name, 'cc-msg-face')}<span class="pc-bubble cc-typing"><i></i><i></i><i></i></span></div>`);
      }
      const muted = view.manager.mutedUntil;
      t.content.append(document.createRange().createContextualFragment(muted ? '' :
        askHtml('manager', th && th.wait) + `<div class="rlcs-or">or say it in your own words</div>` + composerHtml('manager', 'Message ' + view.manager.name + '...')));
      return t.innerHTML;
    } catch (e) { return html; }
  }
  // Your agent: the same extra questions and your own words, under the Hub's buttons.
  function agentHtml(view) {
    const html = orig.agent.apply(this, arguments);
    if (!story() || !view || !view.agent) return html;
    try {
      const th = (story().dms || {}).agent;
      const t = document.createElement('template');
      t.innerHTML = html;
      const log = t.content.querySelector('.pc-log');
      if (log && th && th.wait) {
        log.insertAdjacentHTML('beforeend', `<div class="pc-msg">${face(view.agent.name, 'cc-msg-face')}<span class="pc-bubble cc-typing"><i></i><i></i><i></i></span></div>`);
      }
      t.content.append(document.createRange().createContextualFragment(
        askHtml('agent', th && th.wait) + `<div class="rlcs-or">or say it in your own words</div>` + composerHtml('agent', 'Message ' + view.agent.name + '...')));
      return t.innerHTML;
    } catch (e) { return html; }
  }
  function unread() {
    const base = orig.unread ? orig.unread.apply(this, arguments) : 0;
    try { return num(base) + (story() && playerMode() ? ourUnread() : 0); } catch (e) { return base; }
  }
  // eslint-disable-next-line no-global-assign
  careerChatPaneHtml = paneHtml;
  // eslint-disable-next-line no-global-assign
  if (orig.unread) careerChatUnread = unread;
  // eslint-disable-next-line no-global-assign
  if (orig.manager) ccManagerHtml = managerHtml;
  // How well your answer fitted, on the answer itself.
  const GRADE = ['Good reply', 'Great reply', 'Amazing reply', 'Perfect reply'];
  // The three buttons say what they are: humble, laughing it off, or calling it out.
  const STYLE = { respect: 'Humble', humble: 'Laugh it off', callout: 'Call out' };
  const fresh = date => { const a = Date.parse(date), b = Date.parse(career()?.currentDate); return !(b - a > 3 * 864e5); }; // a post's first days
  const post = function (p) {
    const html = String(orig.post.apply(this, arguments)).replace(/(class="x-reply-opt t-(respect|humble|callout)"[^>]*>\s*<b>)[^<]*/g, (m, start, tone) => start + STYLE[tone]);
    if (!p) return html;
    const graded = p.mine && Number.isInteger(p.rlcGrade) && GRADE[p.rlcGrade], viral = p.rlcViral && Number(p.likes) >= 1000;
    if (!graded && !viral) return html;
    return html.replace('<span class="x-sim"', (graded ? `<span class="rlcs-fit g${p.rlcGrade}">${graded}</span>` : '') + (viral ? `<span class="rlcs-fit viral">${fresh(p.date) ? 'Blowing up' : 'Went viral'}</span>` : '') + '<span class="x-sim"');
  };
  // eslint-disable-next-line no-global-assign
  if (orig.post) postHtml = post;
  // eslint-disable-next-line no-global-assign
  if (orig.agent) ccAgentHtml = agentHtml;

  // Another career was opened: half-written messages and the open conversation belong to the last one.
  document.addEventListener('rlcs-career', () => {
    picking = false; pickQuery = ''; drafts = {}; lastCount = {};
    try { if (activeKey()) setWith('manager'); } catch (e) { /* the Hub picks one itself */ }
  });

  // ---------- actions ----------
  async function openThread(key) {
    picking = false;
    setWith('rlcs:' + key);
    redraw();
    const th = (story()?.dms || {})[key];
    if (th && th.unread) await send({ a: 'dm-read', key });
  }
  async function say(key) {
    const box = document.querySelector(`[data-rlcs-input="${CSS.escape(key)}"]`);
    const text = String(box ? box.value : drafts[key] || '').trim();
    if (!text || sending) return;
    sending = true;
    try {
      const r = await send({ a: 'dm-say', key, text });
      if (!r || r.ok === false) { toast(r?.rlcStoryError || 'That did not send.', 'error'); return; }
      drafts[key] = '';
      sentAt = Date.now();
      startPolling();
    } finally {
      sending = false;
      redraw();
      focusInput(key);
    }
  }
  async function askStaff(role, id) {
    if (asking) return;
    asking = true;
    redraw();
    try {
      const r = await send({ a: 'staff-ask', role, id });
      if (!r || r.ok === false) { toast(r?.rlcStoryError || 'That did not send.', 'error'); return; }
      sentAt = Date.now();
      startPolling();
    } finally {
      asking = false;
      redraw();
    }
  }
  function focusInput(key) {
    requestAnimationFrame(() => {
      const box = document.querySelector(`[data-rlcs-input="${CSS.escape(key)}"]`);
      if (box) { box.focus(); box.selectionStart = box.selectionEnd = box.value.length; }
    });
  }
  // A reply that lands in the conversation you are looking at is read.
  async function markOpenRead() {
    let showing = false;
    try { showing = officeOpen && officeTab === 'chat'; } catch (e) { showing = false; }
    if (!showing) return;
    const k = activeKey();
    if (k && num((story()?.dms || {})[k]?.unread)) await send({ a: 'dm-read', key: k });
    else if ((getWith() === 'manager' || getWith() === 'agent') && typeof ccMarkRead === 'function') { try { await ccMarkRead(); } catch (e) { /* Hub busy */ } }
  }
  // While someone is typing back, ask the main process whether the conversation moved on.
  function waitingAny() {
    const s = story();
    return !!(s && ((s.talkJobs || []).length || Object.values(s.dms || {}).some(th => th && th.wait)));
  }
  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(poll, 900);
  }
  async function poll() {
    if (polling) return;
    if (!career() || !story()) { clearInterval(pollTimer); pollTimer = null; return; }
    polling = true;
    try {
      const st = await ask({ a: 'status' }, 5000);
      const s = story();
      if (st && st.ok && st.rev != null && s && st.rev !== num(s.talkRev) && Date.now() - sentAt > 1200) {
        const focused = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-rlcs-input]') ? document.activeElement.dataset.rlcsInput : null;
        if (focused) drafts[focused] = document.activeElement.value;
        await send({ a: 'sync', rev: num(s.talkRev) });
        await markOpenRead();
        if (focused) focusInput(focused);
      }
      if (st && st.ok && !st.jobs && !waitingAny()) { clearInterval(pollTimer); pollTimer = null; }
    } catch (e) { /* window reloading */ } finally { polling = false; }
  }

  function onClick(e) {
    const t = e.target.closest && e.target.closest('[data-rlcs-dm],[data-rlcs-new],[data-rlcs-pick],[data-rlcs-pick-close],[data-rlcs-send],[data-rlcs-ask],[data-rlcs-ask-toggle],[data-action="cc-open"],[data-action="x-reply-send"],[data-action="x-reply-pick"]');
    if (!t) return;
    if (t.matches('[data-action="cc-open"]')) { picking = false; return; } // the Hub's own manager/agent rows
    if (t.matches('[data-action="x-reply-send"]')) { socialSend(e); return; }
    if (t.matches('[data-action="x-reply-pick"]')) { socialPick(e, t); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (t.dataset.rlcsDm) openThread(t.dataset.rlcsDm);
    else if (t.hasAttribute('data-rlcs-new')) { picking = true; pickQuery = ''; redraw(); requestAnimationFrame(() => document.querySelector('[data-rlcs-search]')?.focus()); }
    else if (t.dataset.rlcsPick) { openThread(t.dataset.rlcsPick); focusInput(t.dataset.rlcsPick); }
    else if (t.hasAttribute('data-rlcs-pick-close')) { picking = false; redraw(); }
    else if (t.dataset.rlcsSend) say(t.dataset.rlcsSend);
    else if (t.dataset.rlcsAskToggle) { askOpen[t.dataset.rlcsAskToggle] = !askOpen[t.dataset.rlcsAskToggle]; redraw(); }
    else if (t.dataset.rlcsAsk && !t.disabled) askStaff(t.dataset.rlcsAsk, t.dataset.rlcsQ);
  }
  function onInput(e) {
    const t = e.target;
    if (t.matches && t.matches('[data-rlcs-input]')) drafts[t.dataset.rlcsInput] = t.value;
    if (t.matches && t.matches('[data-rlcs-search]')) {
      pickQuery = t.value;
      const pos = t.selectionStart;
      redraw();
      requestAnimationFrame(() => { const box = document.querySelector('[data-rlcs-search]'); if (box) { box.focus(); box.selectionStart = box.selectionEnd = pos; } });
    }
  }
  function onKey(e) {
    const t = e.target;
    if (e.key === 'Enter' && !e.shiftKey && t.matches && t.matches('[data-rlcs-input]')) { e.preventDefault(); e.stopImmediatePropagation(); say(t.dataset.rlcsInput); }
    else if (e.key === 'Enter' && t.matches && t.matches('#x-reply-text')) socialSend(e);
  }

  // ---------- Socials: a typed answer counts for what it says ----------
  let socialBusy = false;
  function replyBox(from) {
    const all = [...document.querySelectorAll('#x-reply-text')];
    const near = from && from.closest && (from.matches('#x-reply-text') ? from : from.closest('.x-reply-own') && from.closest('.x-reply-own').querySelector('#x-reply-text'));
    const box = near || all.find(b => b === document.activeElement) || all.find(b => b.value.trim()) || all[0] || null;
    if (box) for (const b of all) if (b !== box) b.value = box.value;
    return box;
  }
  // "Perfect reply! +412 followers, 1.3K likes."
  function replyNews(r, how) {
    const fans = r.gain > 0 ? `+${Number(r.gain).toLocaleString('en-US')} follower${r.gain === 1 ? '' : 's'}` : '';
    if (!r.rlcWord) return (fans ? `Answered. ${fans}.` : 'Answered.') + how;
    const likes = num(r.rlcLikes), many = likes >= 1000 ? (likes / 1000).toFixed(likes >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(likes);
    return `${r.rlcWord} reply${r.rlcGrade >= 2 ? '!' : '.'} ${[fans, likes > 0 ? `${many} like${likes === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}`.trim().replace(/([^.!])$/, '$1.') + how;
  }
  // One of the three answers: sent the way the Hub does it, with how well it fitted in the message.
  async function socialPick(e, t) {
    let reply = null;
    try { reply = xReply; } catch (err) { return; }
    const option = reply && reply.options && reply.options[Number(t.dataset.i)];
    if (!option || !story() || !playerMode()) return; // the Hub handles it
    e.preventDefault(); e.stopImmediatePropagation();
    if (socialBusy) return;
    socialBusy = true;
    try {
      const r = await window.hub.replyPost(reply.id, option.text, option.tone);
      if (!r || r.ok === false) { toast(r && r.error || 'Could not do that.', 'error'); return; }
      // eslint-disable-next-line no-global-assign
      xReply = null;
      // eslint-disable-next-line no-global-assign
      S = r;
      redraw();
      toast(replyNews(r, ''), 'ok');
    } finally { socialBusy = false; }
  }
  async function socialSend(e) {
    let reply = null;
    try { reply = xReply; } catch (err) { return; }
    // The Socials page and the Notifications panel can both show a reply box with the same id:
    // use the one that was typed in, and copy its text to the other so the Hub's own Send sees it too.
    const box = replyBox(e.target);
    const text = String(box ? box.value : '').trim();
    if (!reply || !text || !story() || !playerMode()) return; // the Hub handles it (and its own empty-answer message)
    e.preventDefault(); e.stopImmediatePropagation();
    if (socialBusy) return;
    socialBusy = true;
    // Show it is going on every copy of the box (the Socials page and the Notifications panel can both have one),
    // so the one you pressed never looks dead while the AI reads your reply.
    const busy = on => {
      for (const b of document.querySelectorAll('[data-action="x-reply-send"]')) { b.disabled = on; b.textContent = on ? 'Sending...' : 'Send'; }
      for (const x of document.querySelectorAll('#x-reply-text')) x.disabled = on;
    };
    busy(true);
    try {
      const plan = await ask({ a: 'social', postId: reply.id, text }, 25000);
      const tone = plan && plan.ok ? plan.tone : 'respect';
      const r = await window.hub.replyPost(reply.id, text, tone);
      if (!r || r.ok === false) { toast(r && r.error || 'Could not do that.', 'error'); return; }
      // eslint-disable-next-line no-global-assign
      xReply = null;
      // eslint-disable-next-line no-global-assign
      S = r;
      redraw();
      const how = plan && plan.ok ? ` It came across ${TONE_TAG[plan.raw] || plan.raw}.` : '';
      toast(replyNews(r, how), 'ok');
    } finally {
      socialBusy = false;
      busy(false);
    }
  }

  // Keep the newest message in view and the typed text in the box across Hub redraws.
  const observer = new MutationObserver(() => {
    for (const log of document.querySelectorAll('[data-rlcs-log]')) {
      const key = log.dataset.rlcsLog;
      const n = log.children.length;
      if (lastCount[key] !== n) { lastCount[key] = n; log.scrollTop = log.scrollHeight; }
    }
    const mlog = document.querySelector('.cc-pane .pc-main .pc-log:not([data-rlcs-log])');
    if (mlog && mlog.dataset.rlcsN !== String(mlog.children.length)) { mlog.dataset.rlcsN = String(mlog.children.length); mlog.scrollTop = mlog.scrollHeight; }
    if (waitingAny() && !pollTimer) startPolling();
  });
  const app = document.getElementById('app') || document.body;
  observer.observe(app, { childList: true, subtree: true });

  const style = document.createElement('style');
  style.id = 'rlcs-talk-style';
  style.textContent = `
    .rlcs-dm-head { display:flex; align-items:center; justify-content:space-between; margin:18px 0 6px; padding:0 14px; color:var(--ib-dim);
      font-size:var(--f-micro); font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .rlcs-dm-new { border:0; background:var(--ib-raise); color:var(--ib-cyan); font:inherit; font-size:var(--f-micro); letter-spacing:.08em; padding:5px 10px; cursor:pointer; border-radius:3px; }
    .rlcs-dm-new:hover { background:#2b3138; }
    .rlcs-dm-empty { color:var(--ib-dim); padding:8px 14px; font-size:var(--f-body); line-height:1.45; }
    .rlcs-fit { display:inline-block; margin-left:8px; padding:1px 8px; border-radius:999px; border:1px solid currentColor; font-size:11px; font-weight:700; line-height:1.5; white-space:nowrap; vertical-align:middle; color:#8b98a5; }
    .rlcs-fit.viral { color:#141414; background:#ff7a3d; border-color:#ff7a3d; }
    .rlcs-fit.g1 { color:#3ddc84; } .rlcs-fit.g2 { color:#4cc9f0; } .rlcs-fit.g3 { color:#141414; background:#ffc83d; border-color:#ffc83d; }
    .rlcs-typing-prev { color:var(--ib-cyan) !important; font-style:italic; }
    .pc-msg.mine { flex-wrap:wrap; }
    .rlcs-under { flex-basis:100%; display:flex; justify-content:flex-end; gap:10px; margin-top:-6px; font-size:var(--f-micro); color:var(--ib-dim); letter-spacing:.06em; }
    .rlcs-tone.callout { color:var(--ib-red); } .rlcs-tone.humble, .rlcs-tone.respect { color:var(--ib-green); } .rlcs-tone.joke { color:var(--ib-amber); }
    .rlcs-compose { flex:none; display:flex; gap:10px; align-items:stretch; padding:14px 0 18px; }
    .rlcs-input { flex:1; resize:none; background:var(--ib-raise); color:var(--ib-text); border:1px solid var(--ib-line); border-radius:4px; padding:10px 14px; font:inherit; line-height:1.4; }
    .rlcs-input:focus { outline:none; border-color:var(--ib-cyan); }
    .rlcs-send { align-self:stretch; min-width:88px; }
    .rlcs-or { flex:none; color:var(--ib-dim); font-size:var(--f-micro); letter-spacing:.12em; text-transform:uppercase; margin-top:-4px; }
    .rlcs-rel .pc-meter { margin:10px 0 10px; }
    .rlcs-rel .cc-trust-v { font-size:22px; }
    .rlcs-search { flex:none; background:var(--ib-raise); color:var(--ib-text); border:1px solid var(--ib-line); border-radius:4px; padding:10px 14px; font:inherit; margin-bottom:12px; }
    .rlcs-search:focus { outline:none; border-color:var(--ib-cyan); }
    .rlcs-pick-list .pc-row { padding:8px 10px; }
    .rlcs-mood.high { color:var(--ib-green); } .rlcs-mood.mid { color:var(--ib-dim); } .rlcs-mood.low { color:var(--ib-red); }
    .rlcs-ask { flex:none; margin:12px 0 14px; }
    .rlcs-ask-toggle { border:0; background:none; color:var(--ib-cyan); font:inherit; font-size:12px; font-weight:800; letter-spacing:.12em; text-transform:uppercase; padding:4px 0; cursor:pointer; }
    .rlcs-ask-toggle:hover { color:var(--ib-text); }
    .rlcs-ask-n { color:var(--ib-dim); margin-left:6px; }
    .rlcs-ask-list { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; max-height:120px; overflow-y:auto; }
    .rlcs-qbtn { border:0; border-left:3px solid var(--ib-cyan); background:var(--ib-raise); color:var(--ib-text); font:inherit; font-size:14px; font-weight:700; padding:9px 14px; border-radius:2px; cursor:pointer; text-align:left; line-height:1.2; }
    .rlcs-qbtn:hover:not([disabled]) { background:#2b3138; color:var(--ib-cyan); }
    .rlcs-qbtn[disabled] { opacity:.45; cursor:default; }
    .rlcs-ask + .rlcs-or { margin-top:0; }
  `;
  document.head.append(style);
  document.addEventListener('click', onClick, true);
  document.addEventListener('input', onInput, true);
  document.addEventListener('keydown', onKey, true);
  if (waitingAny()) startPolling();

  window.__rlcTalkUi = {
    version,
    open(key) { try { officeOpen = true; officeTab = 'chat'; } catch (e) { /* older Hub */ } if (key) openThread(key); else redraw(); }, // eslint-disable-line no-global-assign
    destroy() {
      clearInterval(pollTimer);
      observer.disconnect();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('keydown', onKey, true);
      // eslint-disable-next-line no-global-assign
      careerChatPaneHtml = orig.pane;
      // eslint-disable-next-line no-global-assign
      if (orig.unread) careerChatUnread = orig.unread;
      // eslint-disable-next-line no-global-assign
      if (orig.manager) ccManagerHtml = orig.manager;
      // eslint-disable-next-line no-global-assign
      if (orig.post) postHtml = orig.post;
      if (orig.toast) showToast = orig.toast;
      // eslint-disable-next-line no-global-assign
      if (orig.agent) ccAgentHtml = orig.agent;
      if (activeKey()) setWith('manager');
      style.remove();
      delete window.__rlcTalkIn;
      delete window.__rlcTalkUi;
    }
  };
  redraw();
  return 'talk-ui-ready';
})
