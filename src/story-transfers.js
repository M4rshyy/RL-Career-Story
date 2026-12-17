'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: who wants you.
//  - Every game you play builds heat (or cools it). Three good ones in a row and a bigger club starts watching you.
//  - Keep it up and they ask for you: on loan while the transfer window is closed, on loan or for good while it is open.
//  - A loan is a real move: you play for that club for a few weeks or months, your own club keeps your contract, your
//    wage and your place, and you go back when it ends. Play well there and they want to sign you.
//  - Signing for good goes through the Hub's own offers: the letter, the wage talks and your club's decision are the Hub's.
//  - Free agents: clubs that were watching you join the list, and you can ask your club to let you go.
// The Hub has no loans, so everything about them is kept in s.tx and undone by endLoan().
// Everything here is synchronous and runs on the career state.

function createTransfers(L) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const dayNum = iso => Math.round(Date.parse(String(iso) + 'T00:00:00Z') / 86400000);
  const isoOf = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const byId = (list, id) => (Array.isArray(list) ? list : []).find(x => x && x.id === id) || null;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const cap = t => { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  const G = () => globalThis.__rlcStory || {};
  const fail = error => { G().lastError = String(error && error.stack || error); };
  const LIVE = { pending: 1, countered: 1, agreed: 1 };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayText = iso => `${Number(String(iso).slice(8, 10))} ${MONTHS[Number(String(iso).slice(5, 7)) - 1] || ''}`;
  const the = name => /\d$/.test(String(name)) ? String(name) : 'the ' + name; // Open 4, but the Boston Major
  const and = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];

  const playerOf = (state, id) => { try { return L.playerById(state, id) || byId(state.players, id); } catch { return byId(state.players, id); } };
  const teamOf = (state, id) => byId(state.teams, id);
  const meOf = state => playerOf(state, state.userPlayerId);
  const agentOf = state => { try { return L.agentOf(state) || null; } catch { return null; } };
  const agentName = state => { const a = agentOf(state); return (a && a.name) || 'your agent'; };
  const money = n => { try { return L.fmtMoney(Math.round(n)); } catch { return '$' + Math.round(n); } };
  const windowOf = state => { try { return L.transferWindow(state) || { open: false }; } catch { return { open: false }; } };
  const rosterMax = () => num(L.ROSTER_MAX, 7);
  // Do you start? The Hub picks the three; the team's saved line-up is only its first three players.
  const inThree = (state, team, me) => { try { if (team.id === state.userTeamId) return L.userLineup(state).includes(me.id); } catch { /* older Hub */ } return (team.lineup || []).includes(me.id); };
  const seasonOver = state => { try { return !!L.seasonComplete(state); } catch { return false; } };

  const FREQ = { low: { gap: 55, rate: 0.6 }, normal: { gap: 28, rate: 1 }, high: { gap: 16, rate: 1.5 } };
  const freqOf = s => FREQ[(s.settings && s.settings.freq) || 'normal'] || FREQ.normal;

  function ensure(s) {
    const tx = s.tx ||= {};
    tx.heat = num(tx.heat); tx.streak = num(tx.streak);
    tx.form ||= []; tx.seen ||= []; tx.watch ||= {}; tx.no ||= {}; tx.bids ||= {}; tx.history ||= [];
    return tx;
  }

  // ---------- how strong a club is, and where you would fit ----------
  function ratings(state, team) {
    return ((team && team.playerIds) || []).filter(id => id !== state.userPlayerId).map(id => num((playerOf(state, id) || {}).rating)).filter(Boolean).sort((a, b) => b - a).slice(0, 3);
  }
  const avg = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  const strength = (state, team) => avg(ratings(state, team));
  function rankIn(state, team) {
    const pts = state.ranking || {};
    const list = (state.teams || []).filter(t => t && !t.national && t.region === team.region).sort((a, b) => num(pts[b.id]) - num(pts[a.id]) || strength(state, b) - strength(state, a));
    return { place: list.findIndex(t => t.id === team.id) + 1, of: list.length };
  }
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  function rankText(state, team) {
    const r = rankIn(state, team), region = (byId(state.regions, team.region) || {}).name || 'the region';
    return r.place < 1 ? region : r.place === 1 ? `top of the table in ${region}` : `${ord(r.place)} in ${region}`;
  }
  // What your last games are worth to a scout, 0 to 16.
  function hype(tx) {
    const last = tx.form.slice(-10), p = last.length >= 3 ? clamp((avg(last.map(x => x.v)) - 1.4) / 1.8, 0, 1) : 0.2;
    return clamp(tx.heat * 1.6 + (p - 0.3) * 6, 0, 16);
  }
  function social(state, me) {
    const a = agentOf(state);
    return clamp((Math.log10(Math.max(1, num(me.followers))) - 3) * 2, 0, 8) + Math.min(4, (me.titles || []).length) + num(a && a.reach);
  }

  // ---------- reading your games ----------
  // One game: goals count most, then assists, then saves. Good is better than about two thirds of the league, or a solid game in a win.
  function judge(x) {
    if (x.mode === 1) return { good: x.won || x.v >= 4.5, great: x.won && x.v >= 5, bad: !x.won && x.v < 2 };
    const t = x.mode === 2 ? { g: 3.2, w: 2.2, top: 4.5 } : x.real ? { g: 2.4, w: 1.7, top: 3.5 } : { g: 2.75, w: 2.15, top: 3.55 };
    const good = x.v >= t.g || (x.won && x.v >= t.w) || (x.won && x.mvp);
    return { good, great: good && x.v >= t.top, bad: !good && x.v < 1.2 && !x.won };
  }
  function freshGames(state, tx) {
    const id = state.userPlayerId, out = [], first = !tx.init, seen = new Set(tx.seen);
    for (const f of state.fixtures || []) {
      if (!f || !f.played || seen.has(f.id) || (!first && tx.since && String(f.date) < tx.since)) continue;
      const games = [];
      for (const g of f.games || []) {
        const home = (g.homeLines || []).find(l => l && l.id === id), away = (g.awayLines || []).find(l => l && l.id === id), my = home || away;
        if (!my) continue;
        const won = (home ? 1 : -1) * (num(g.homeGoals) - num(g.awayGoals)) > 0;
        games.push({ f: f.id, d: dayNum(f.date), mode: num(f.mode) || 3, scope: f.duelId != null ? 'duel' : f.wcId != null ? 'nation' : 'club', won, mvp: f.mvpId === id, real: g.simulated === false,
          v: Math.round((num(my.goals) + 0.75 * num(my.assists) + 0.4 * num(my.saves)) * 100) / 100, g: num(my.goals), a: num(my.assists), s: num(my.saves) });
      }
      if (games.length) out.push({ id: f.id, date: f.date, games, scope: games[0].scope, opp: null,
        won: num(f.homeWins) !== num(f.awayWins) && ((f.games || []).some(g => (g.homeLines || []).some(l => l && l.id === id)) ? num(f.homeWins) > num(f.awayWins) : num(f.awayWins) > num(f.homeWins)) });
    }
    out.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id);
    return out;
  }
  function cool(tx, day) {
    if (tx.day != null && day > tx.day) tx.heat = Math.max(0, tx.heat - 0.04 * (day - tx.day));
    if (tx.day == null || day > tx.day) tx.day = day;
  }
  // Adds new games to your form. Returns true when a run of three good ones was just completed.
  function take(state, s, tx) {
    let hot = false;
    const list = freshGames(state, tx), was = tx.init;
    for (const x of list) {
      cool(tx, dayNum(x.date));
      let good = 0;
      for (const g of x.games) {
        const j = judge(g);
        tx.heat = clamp(tx.heat + (j.great ? 1.4 : j.good ? 1 : j.bad ? -0.75 : g.won ? 0.1 : -0.2), 0, 8);
        tx.streak = j.good ? tx.streak + 1 : 0;
        if (j.good) good++;
        if (j.good && tx.streak >= 3 && tx.streak % 3 === 0) hot = true;
        tx.form.push({ d: g.d, v: g.v, ok: j.good ? 1 : 0, w: g.won ? 1 : 0 });
      }
      const loan = tx.loan;
      if (loan && was && x.scope === 'club') {
        loan.games += x.games.length; loan.good += good; if (x.won) loan.w++; else loan.l++;
        for (const g of x.games) { loan.goals += g.g; loan.assists += g.a; loan.saves += g.s; }
      }
      tx.seen.push(x.id);
    }
    if (tx.form.length > 20) tx.form.splice(0, tx.form.length - 20);
    if (tx.seen.length > 80) tx.seen.splice(0, tx.seen.length - 80);
    tx.since = isoOf(dayNum(state.currentDate) - 3);
    cool(tx, dayNum(state.currentDate));
    const first = !tx.init;
    tx.init = 1;
    return hot && !first;
  }

  // ---------- when a move is possible ----------
  // Who plays an event: the draw, or (before it is made) what the Hub's own rule will draw once everything before it is over.
  function fieldOf(state, e) {
    if (Array.isArray(e.field) && e.field.length) return e.field;
    if (e.kind === 'open' || typeof L.eventField !== 'function') return null;
    const before = (state.events || []).filter(x => x && x !== e && String(x.startDate) < String(e.startDate)), lcq = before.find(x => x.kind === 'lcq' && x.stage !== 'done');
    if (before.some(x => x.stage !== 'done' && x !== lcq)) return null;
    let list = [];
    try { list = L.eventField(state, e) || []; } catch { return null; }
    if (e.kind !== 'worlds' || !lcq) return list;
    const out = fieldOf(state, lcq) || [];
    return list.slice(0, 12).filter(id => !out.includes(id)); // the last places go through the qualifier
  }
  const coming = (state, team, after) => (state.events || []).filter(e => {
    if (!e || e.stage === 'done' || String(e.startDate) <= after) return false;
    const field = fieldOf(state, e);
    return field ? field.includes(team.id) : e.kind === 'open';
  }).sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  // Nobody changes club in the middle of an event, or on the morning of a match.
  function busy(state, ids) {
    const today = String(state.currentDate), me = state.userPlayerId;
    if (state.pendingMatch != null || state.freeAgency) return true;
    try { if (L.regionalEventOn(state)) return true; } catch { /* optional */ }
    if ((state.events || []).some(e => e && e.stage !== 'done' && String(e.startDate) <= isoOf(dayNum(today) + 1) && Array.isArray(e.field) && ids.some(id => e.field.includes(id)))) return true;
    const sides = new Set(((state.duels && state.duels.sides) || []).filter(x => x && (x.playerIds || []).includes(me)).map(x => x.id));
    return (state.fixtures || []).some(f => f && !f.played && String(f.date) <= today && (ids.includes(f.homeId) || ids.includes(f.awayId) || sides.has(f.homeId) || sides.has(f.awayId)));
  }
  // How long a loan to this club would be: to the end of an event, so you always play. null: nothing left to play for.
  function plan(state, team, long) {
    const list = coming(state, team, isoOf(dayNum(state.currentDate) + 2));
    if (!list.length) return null;
    const split = list[0].split, same = list.filter(e => e.split === split), use = same.slice(0, long ? 4 : 2), last = use[use.length - 1];
    return { until: isoOf(dayNum(last.endDate) + 1), events: use.map(e => the(e.name)), big: use.some(e => e.kind === 'worlds') ? 'worlds' : use.some(e => e.kind === 'major') ? 'major' : null };
  }

  // ---------- clubs from other regions ----------
  // Only known ones: 2.5 stars or more (the stars the Hub shows), and an organisation with a logo of its own. For a
  // made-up team ("Looking For Organization") the Hub draws its initials, and those are the .svg files.
  const KNOWN_STARS = 2.5, ABROAD = 0.45;
  const starsOf = (state, team) => { try { return num(L.clubStars(L.teamStrength(state, L.autoLineup(state, team)))); } catch { return 0; } };
  const known = (state, team) => !!team.logo && !/\.svg$/i.test(team.logo) && starsOf(state, team) >= KNOWN_STARS;
  const regionName = (state, id) => (byId(state.regions, id) || {}).name || 'another region';
  // The Hub's own bids can come from any team abroad. One from a team nobody knows is taken back the moment it arrives.
  function onlyKnown(state) {
    const mv = state.careerMove, me = meOf(state), mine = me && teamOf(state, me.teamId);
    if (!mine || !mv || !Array.isArray(mv.offers)) return;
    for (const o of mv.offers.slice()) {
      const t = teamOf(state, o.clubId);
      if (o.rlc || o.status !== 'pending' || o.date !== state.currentDate || !t || t.region === mine.region || known(state, t)) continue;
      mv.offers.splice(mv.offers.indexOf(o), 1);
      if (o.leaked) unleak(state, me, o, t);
      const i = (state.inbox || []).findIndex(m => m && m.type === 'career_offer' && m.data && m.data.offerId === o.id);
      if (i >= 0) state.inbox.splice(i, 1);
      if (mv.lastBidOn === o.date) mv.lastBidOn = null;
    }
  }

  // Your agent had already told the press about it (the Hub's agentLeak): the news, the two messages, the 2 trust and the
  // new followers go back as well.
  function unleak(state, me, o, t) {
    const i = (state.news || []).findIndex(n => n && n.data && n.data.kind === 'career-leak' && n.data.offerId === o.id);
    if (i >= 0) state.news.splice(i, 1);
    state.trust = clamp(num(state.trust) + 2, 0, 100);
    me.followers = Math.max(0, Math.round((num(me.followers) - 500) / 1.03));
    const threads = (state.careerChat && state.careerChat.threads) || {};
    for (const who of ['agent', 'manager']) {
      const th = threads[who], list = th && th.messages;
      if (!Array.isArray(list)) continue;
      for (let j = list.length - 1; j >= 0 && list[j].date === o.date; j--) {
        if (list[j].from !== 'them' || !String(list[j].text).includes(t.name)) continue;
        list.splice(j, 1);
        if (num(th.unread) > 0) th.unread--;
        break;
      }
    }
  }

  // Clubs that would take you now. kind: loan, buy or free. asked: you want to leave, so clubs below yours count too.
  function suitors(state, s, tx, kind, opts = {}) {
    const me = meOf(state), from = teamOf(state, opts.from != null ? opts.from : me.teamId);
    if (!me || !from) return [];
    if (kind === 'loan' && (from.playerIds || []).length < 4) return []; // your club would be left without a team
    const h = hype(tx) + num(opts.extra), mine = strength(state, from), today = dayNum(state.currentDate), reach = num(me.rating) + 4 + social(state, me) + h;
    let region = 'home';
    try { region = L.careerRegion(state); } catch { region = 'home'; }
    const out = [];
    for (const t of state.teams || []) {
      if (!t || t.national || t.id === from.id || t.id === me.teamId || (tx.loan && t.id === tx.loan.parent)) continue;
      const abroad = t.region !== from.region;
      if (abroad && (kind === 'loan' || region === 'home' || (region !== 'any' && t.region !== region) || !known(state, t))) continue;
      if ((t.playerIds || []).length >= rosterMax() || num(tx.no[t.id], -999) > today - (opts.asked ? 10 : 45)) continue;
      const top = ratings(state, t), st = avg(top), min = top.length ? top[top.length - 1] : 0;
      // A club abroad may be weaker than yours (you would be the big signing) or a little further above you, but not if
      // you asked for a step up.
      const floor = abroad ? (opts.better ? mine - 2 : Math.min(mine - 2, num(me.rating) - 10)) : mine - (opts.asked || kind === 'free' ? 14 : 2);
      if (top.length < 3 || st > reach + (abroad ? 5 : 0) || st < floor || num(me.rating) < min - 5 - h) continue;
      const p = kind === 'loan' ? plan(state, t, opts.long) : null;
      if (kind === 'loan' && !p) continue;
      const starter = num(me.rating) + Math.min(12, h) * 0.6 + (kind === 'loan' ? 2 : 0) >= min - 1;
      // Better clubs first, then the ones that already watch you, then the ones where you would play.
      const w = Math.exp((st - mine) / (opts.up ? 5 : 8)) * (starter ? (opts.asked ? 3 : 1.3) : 0.7) * (tx.watch[t.id] ? 3 : 1) * (p && p.big ? 1.3 : 1);
      out.push({ team: t, st, starter, plan: p, w, abroad });
    }
    // Abroad every region gets its turn: North America has more known clubs than all the small regions together.
    const per = {};
    for (const x of out) if (x.abroad) per[x.team.region] = num(per[x.team.region]) + 1;
    for (const x of out) if (x.abroad) x.w = (starsOf(state, x.team) - 1.5) * (x.starter ? 1.6 : 0.8) * (tx.watch[x.team.id] ? 3 : 1) / per[x.team.region];
    return out.sort((a, b) => b.w - a.w);
  }
  function choose(list, rand) {
    const away = list.filter(x => x.abroad);
    if (away.length && away.length < list.length) list = rand() < ABROAD ? away : list.filter(x => !x.abroad);
    let r = rand() * list.reduce((a, x) => a + x.w, 0);
    for (const x of list) { r -= x.w; if (r <= 0) return x; }
    return list[list.length - 1] || null;
  }

  // ---------- telling people ----------
  function note(state, s, e) {
    s.log.unshift({ id: s.nextId++, key: e.key, cat: 'Transfer', kicker: e.kicker, date: state.currentDate, done: state.currentDate, season: num(state.season, 1), title: e.title, body: [].concat(e.body || []).filter(Boolean), quote: null, choice: null, outcome: e.outcome || '', chips: e.chips || [], auto: false, arc: null });
    const mo = G().moments;
    if (mo && mo.toast) mo.toast(s, e.title);
  }
  function post(state, s, salt, fn) {
    const mo = G().moments, V = G().voice, me = meOf(state);
    if (!mo || !mo.writer || !V || !me) return;
    let k = 0;
    const r = () => { k++; return (hash(salt + ':' + k) % 100000) / 100000; };
    const w = mo.writer(state, me, r), handle = (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || String(me.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me';
    const pron = String(state.pronoun || 'they');
    const say = (kind, vars, who) => { try { return V.say(state, s, kind, Object.assign({ me: '@' + handle, name: me.name, they: pron === 'he' || pron === 'she' ? pron : 'they', their: pron === 'he' ? 'his' : pron === 'she' ? 'her' : 'their' }, vars || {}), { r, who }); } catch (e) { fail(e); return null; } };
    try { fn(w, say); const posts = w.posts.filter(p => p.text); if (posts.length) mo.insert(state, posts, r, posts.length); } catch (e) { fail(e); }
  }
  // The same, but not the ones it used last.
  const turn = (s, bucket, list, salt) => { const f = G().staff && G().staff.fresh; return f ? f(s, 'tx:' + bucket, list, salt) : of(list, salt); };
  function headline(state, s, text) {
    const mo = G().moments, P = G().people, js = (P && P.JOURNALISTS) || [{ outlet: 'The Boost Report' }];
    try { if (mo && mo.mediaPost) mo.mediaPost(state, s, { headline: text, outlet: js[hash('tx:' + text) % js.length].outlet, tones: {} }); } catch (e) { fail(e); }
  }
  function dm(state, s, who, reason, text) {
    const P = G().people;
    if (!P || !P.open) return false;
    if (who === 'agent' && !agentOf(state)) return false;
    try { return P.open(state, s, typeof who === 'number' ? who : { kind: who }, reason, text, { force: true }); } catch (e) { fail(e); return false; }
  }
  const of = (list, salt) => list[hash(salt) % list.length];

  // ---------- somebody is watching ----------
  function watch(state, s, tx, x, why) {
    const today = dayNum(state.currentDate), me = meOf(state), known = tx.watch[x.team.id];
    const w = tx.watch[x.team.id] ||= { id: x.team.id, name: x.team.name, since: state.currentDate, heat: 0 };
    w.heat = clamp(w.heat + 2, 0, 8); w.last = state.currentDate; w.day = today;
    const ids = Object.values(tx.watch).sort((a, b) => num(b.day) - num(a.day));
    for (const old of ids.slice(4)) delete tx.watch[old.id];
    if (known || !why) return;
    const c = x.team.name, rank = rankText(state, x.team), salt = 'watch:' + c + state.currentDate;
    dm(state, s, 'agent', `${c} (${rank}) have started watching ${me.name} after a run of good games. You are their agent. Tell them, short and a bit excited, and tell them to keep it up: if they do, ${c} may ask for them, on loan or for good.`,
      of([`${c} have asked me for your match footage. ${cap(rank)}, in case you forgot. Keep playing like this and that phone rings again.`, `Guess who had a scout at your last series: ${c}. Don't change a thing.`, `Quiet word: ${c} are watching you. ${cap(rank)}. A few more games like that and they'll ask for you.`], salt));
    headline(state, s, turn(s, 'watch', [
      `${c} have ${me.name} on their list, sources say`, `Scouts from ${c} spotted watching ${me.name}`, `${me.name} is being watched by ${c} after a run of strong games`,
      `${c} asking around about ${me.name}`, `Why ${c} keep showing up at ${me.name}'s matches`, `${me.name} to ${c}? Not yet, but they are looking`,
      `Strong run puts ${me.name} on the radar at ${c}`, `${c} said to like what they see in ${me.name}`, `One to watch: ${me.name} has the attention of ${c}`,
      `"Keep an eye on this one": ${c} take notes on ${me.name}`, `${me.name} linked with ${c} after a good few weeks`, `${c} want to see more of ${me.name} before they decide`], salt));
    post(state, s, salt, (p, say) => { p.fan(say('tx_scout', { club: c }), 'hype', false, null); });
    tx.lastWatch = today;
  }

  // ---------- they ask for you ----------
  function loanCard(state, s, tx, x, why) {
    const me = meOf(state), from = teamOf(state, me.teamId) || {}, today = dayNum(state.currentDate), r = (hash('loan:' + x.team.id + state.currentDate) % 1000) / 1000;
    tx.last = today; tx.due = null;
    const days = dayNum(x.plan.until) - today;
    return { sig: 'txLoan', why: why || 'form', club2: x.team.name, clubId: x.team.id, role2: x.starter ? 'starter' : 'sub', starts: !!x.starter, startOk: r < 0.5 + hype(tx) * 0.04, bonusOk: r < 0.7, until: x.plan.until, untilText: dayText(x.plan.until),
      events: and(x.plan.events), big: x.plan.big, long: days > 45 ? `about ${Math.max(2, Math.round(days / 30))} months` : days > 10 ? `about ${Math.max(2, Math.round(days / 7))} weeks` : 'a few days', rank: rankText(state, x.team), own: from.name, streak: tx.streak, coach2: (x.team.manager && x.team.manager.name) || 'Their manager' };
  }
  // A bid in the Hub's own form: it lands in the inbox and the Agency tab, and the Hub does the rest.
  function bid(state, s, tx, team, opts = {}) {
    const me = meOf(state), mine = teamOf(state, me.teamId), mv = state.careerMove, win = windowOf(state), today = state.currentDate, rand = opts.rand, h = hype(tx);
    if (!mine || !mv || !Array.isArray(mv.offers)) return null;
    let value = 20000, ask = 0, base = num(me.wage, 300);
    try { value = num(L.playerValue(state, me), value); } catch { /* keep */ }
    try { ask = num((L.careerMoveView(state) || {}).clubAsk); } catch { ask = value * 1.25; }
    try { base = num(L.careerWageAt(state, me, team), base); } catch { /* keep */ }
    const a = agentOf(state), pay = 1 + num(a && a.pay);
    const fee = Math.max(1000, Math.round(Math.max(value * (0.95 + rand() * 0.3), ask * (opts.sure ? 1.4 : h >= 5 ? 1.12 : 0.95)) / 1000) * 1000);
    if (num(team.budget) < fee * 1.1) {
      if (num(team.budget) < fee * 0.4 && !opts.sure) return null;
      team.budget = Math.round(fee * 1.15); // the owners put in what was missing
    }
    const wage = Math.max(Math.round(num(me.wage) * 1.15 / 50) * 50, Math.round(base * (1.05 + rand() * 0.2) * pay / 50) * 50, 100);
    const role = opts.starter ? 'starter' : 'sub', days = opts.sure ? 10 : 7;
    const expires = !opts.sure && win.closesOn && String(win.closesOn) < isoOf(dayNum(today) + days) ? win.closesOn : isoOf(dayNum(today) + days);
    const offer = { id: num(mv.nextId, 1), clubId: team.id, fee, wage, offerWage: wage, seasons: 2 + Math.floor(rand() * 2.99), role, maxWage: Math.round(wage * (1.18 + rand() * 0.2) / 50) * 50, date: today, status: 'pending', final: false, expires, rlc: opts.sure ? 'loan' : 'form' };
    mv.nextId = offer.id + 1;
    mv.offers.push(offer); mv.offers = mv.offers.slice(-20);
    mv.lastBidOn = today;
    state.inbox.push({ id: state.nextId++, date: today, unread: true, resolved: false, type: 'career_offer', title: `${team.name} want to sign you`,
      body: `${team.name} have bid ${money(fee)} for you, and have sent over a contract: ${money(wage)} a week for ${offer.seasons} seasons. Open it to sign, counter or turn it down. If you agree terms, it is up to ${mine.name} whether they sell. The offer stands until ${dayText(expires)}. ${role === 'starter' ? 'They are signing you to start.' : 'They are signing you as a squad player: you would start on the bench.'}${team.region !== mine.region ? ` They play in ${regionName(state, team.region)}: you would leave ${regionName(state, mine.region)} and play its Opens instead.` : ''}`,
      data: { offerId: offer.id, teamId: team.id }, actionable: true });
    if (state.inbox.length > 120) state.inbox.splice(0, state.inbox.length - 120);
    return offer;
  }

  // What only meant something in one dressing room. Kept aside during a loan, gone after a real move.
  const ROOM = ['shotcaller', 'recallPromised', 'feud', 'feudWith', 'promisedResponse', 'bogeyPlan', 'promisedTrophies'];
  const roomOut = s => { const out = {}; for (const k of ROOM) if (s.flags[k] !== undefined) { out[k] = s.flags[k]; delete s.flags[k]; } return out; };

  // ---------- loans ----------
  const CC = ['clauses', 'talks', 'invited', 'talksOn', 'hintOn'];
  const copy = v => v == null ? v : JSON.parse(JSON.stringify(v));
  function move(state, from, to, wage) {
    const me = meOf(state), form = num(me.form);
    L.completeTransfer(state, me, from, to, 0, null, wage, null);
    me.form = form; // a loan does not wipe out how you have been playing
    state.userTeamId = to.id;
    try { L.moveCareerRegion(state, to.region); } catch { /* same region */ }
    for (const o of (state.careerMove && state.careerMove.offers) || []) if (LIVE[o.status]) o.status = 'expired';
    if (state.careerMove) state.careerMove.request = false;
    // The manager's chat starts again at the new club, as the Hub does after a transfer.
    const c = state.careerChat, boss = (() => { try { return L.clubManager(state, to); } catch { return to.manager; } })();
    if (boss) boss.favs = null;
    if (c && c.threads && c.threads.manager) {
      c.test = null; c.target = null; c.refused = {}; c.blockUntil = null; c.threads.manager.pending = null;
      if (boss && Array.isArray(c.threads.manager.messages)) { c.threads.manager.messages.push({ from: 'note', text: `You are at ${to.name}. ${boss.name} is your manager.`, date: state.currentDate }); if (c.threads.manager.messages.length > 60) c.threads.manager.messages.shift(); }
    }
  }
  function clubs(state, s, fromId, to, loan) {
    // Your own club stays your club during a loan, so it never counts as an old one.
    if (loan) s.clubs.push({ id: to.id, name: to.name, joined: state.currentDate, loan: true });
    else for (const e of s.clubs) if (e.id === fromId && e.loan && !e.left) e.left = state.currentDate;
    if (s.clubs.length > 24) s.clubs.splice(0, s.clubs.length - 24);
    Object.assign(s.counters, { streak: 0, benchRun: 0, appearRun: 0, startedHere: 0 });
  }
  function startLoan(state, s, tx, t, env) {
    const me = meOf(state), from = teamOf(state, me.teamId), to = teamOf(state, t.clubId);
    if (!from || !to) return null;
    const cc = state.careerContract || {};
    tx.loan = { club: to.id, name: to.name, parent: from.id, parentName: from.name, since: state.currentDate, until: t.until, events: t.events, role: t.role, season: num(state.season, 1), games: 0, good: 0, w: 0, l: 0, goals: 0, assists: 0, saves: 0,
      keep: { trust: num(state.trust), place: copy(s.place || null), role: copy(state.careerRole), standing: copy(state.standing), wage: num(me.wage), seasons: me.contractSeasons, signed: me.signedDate || null, listed: !!me.transferListed, cc: Object.fromEntries(CC.map(k => [k, copy(cc[k])])) } };
    tx.loan.keep.room = roomOut(s);
    tx.talk = null; tx.search = null; tx.due = null;
    delete tx.watch[to.id];
    move(state, from, to, t.bonus ? Math.round(num(me.wage) * 1.25 / 50) * 50 : null);
    state.careerRole = { clubId: to.id, role: t.role, season: num(state.season, 1) };
    state.trust = t.role === 'starter' ? 52 : 45;
    Object.assign(cc, { clauses: { goal: 0, assist: 0, mvp: 0 }, talks: null, invited: false });
    const rec = state.standing && Array.isArray(state.standing.record) ? state.standing.record : [];
    state.standing = { clubId: to.id, since: state.currentDate, pressure: 0, warnedOn: null, listedOn: null, verdict: null, record: rec };
    clubs(state, s, from.id, to, true);
    const salt = 'start:' + to.id + state.currentDate;
    headline(state, s, turn(s, 'in', [`Done deal: ${me.name} joins ${to.name} on loan from ${from.name}`, `${to.name} bring in ${me.name} on loan`, `${me.name} heads to ${to.name} on loan until ${dayText(t.until)}`,
      `Official: ${me.name} swaps ${from.name} for ${to.name}, for now`, `New shirt for ${me.name}: ${to.name} get their loan`, `${from.name} let ${me.name} out on loan to ${to.name}`], salt));
    post(state, s, salt, (p, say) => { p.fan(say('tx_welcome', { club: to.name }), 'hype', true, null); if (hash(salt) % 2) p.fan(say('tx_doubt', { club: to.name }), 'callout', false, null); });
    env.resnap();
    return { sig: 'move', loan: true, oldClub: from.name, newClub: to.name, untilText: dayText(t.until), events: t.events, role2: t.role, starts: t.role === 'starter', coach2: (to.manager && to.manager.name) || 'The manager' };
  }
  function verdict(loan) {
    const rate = loan.games ? loan.good / loan.games : 0;
    return loan.games < 3 ? 'little' : rate >= 0.4 || (loan.w > loan.l && rate >= 0.25) ? 'good' : rate >= 0.2 || loan.w >= loan.l ? 'ok' : 'poor';
  }
  function endLoan(state, s, tx, env, early) {
    const loan = tx.loan, me = meOf(state), at = teamOf(state, loan.club), home = teamOf(state, loan.parent), k = loan.keep;
    if (!at || !home) { tx.loan = null; return []; }
    const v = verdict(loan), line = statLine(loan);
    // Your place is kept even when your club has filled up: then its last man goes the other way.
    if ((home.playerIds || []).length >= rosterMax()) {
      const out = home.playerIds.map(id => playerOf(state, id)).filter(p => p && !p.isUser).sort((a, b) => num(a.rating) - num(b.rating))[0];
      if (out) try { L.completeTransfer(state, out, home, at, 0, null, null, null); } catch (e) { fail(e); }
    }
    tx.loan = null;
    move(state, at, home, k.wage);
    me.contractSeasons = num(k.seasons) > 0 ? Math.max(1, num(k.seasons) - Math.max(0, num(state.season, 1) - num(loan.season, 1))) : k.seasons;
    if (k.signed) me.signedDate = k.signed; else delete me.signedDate;
    roomOut(s); Object.assign(s.flags, k.room || {});
    const now = num(state.trust);
    state.trust = clamp(k.trust + (v === 'good' ? 10 : v === 'ok' ? 4 : 0) - (early ? 2 : 0), 0, 100);
    state.careerRole = v === 'good' ? { clubId: home.id, role: 'starter', season: num(state.season, 1) } : k.role;
    // The place you held before you left is still yours, with the same count of lost series (see placeStep in story-engine.js).
    s.place = v !== 'good' && k.role && k.role.rlcPlace ? Object.assign({ losses: 0, on: true, was: null }, k.place, { clubId: home.id }) : null;
    const rec = state.standing && Array.isArray(state.standing.record) ? state.standing.record : [];
    state.standing = Object.assign({}, k.standing || { since: state.currentDate, warnedOn: null, listedOn: null, verdict: null }, { clubId: home.id, pressure: Math.max(0, num(k.standing && k.standing.pressure) - (v === 'good' ? 1 : 0.4)), record: rec });
    if (k.listed && v !== 'good' && v !== 'ok') me.transferListed = true;
    else if (k.listed) { state.standing.listedOn = null; state.standing.warnedOn = null; state.standing.pressure = Math.min(1, state.standing.pressure); }
    Object.assign(state.careerContract ||= {}, copy(k.cc));
    clubs(state, s, at.id, home, false);
    tx.history.push({ club: loan.name, from: loan.since, to: state.currentDate, w: loan.w, l: loan.l, games: loan.games, good: loan.good, v });
    if (tx.history.length > 10) tx.history.shift();
    env.resnap();
    const want = !early && v === 'good' && now >= 35, list = want ? plan(state, at, true) : null, salt = 'end:' + at.id + state.currentDate;
    headline(state, s, want ? turn(s, 'keep', [`${at.name} want to keep ${me.name} after the loan`, `${me.name} back at ${home.name}, but ${at.name} aren't letting go`, `Loan done, ${at.name} not done: they want ${me.name} for good`,
      `${at.name} ready to talk about a permanent move for ${me.name}`, `From loan to signing? ${at.name} would like ${me.name} to stay`, `${home.name} welcome ${me.name} back as ${at.name} prepare an offer`], salt)
      : turn(s, 'back', [`${me.name} returns to ${home.name} after the loan at ${at.name}`, `Loan over: ${me.name} is back at ${home.name}`, `${me.name} says goodbye to ${at.name} and heads home`,
        `Back where it started: ${me.name} rejoins ${home.name}`, `${home.name} have ${me.name} back from ${at.name}`, `That's a wrap on ${me.name} at ${at.name}`], salt));
    if (want) post(state, s, salt, (p, say) => p.fan(say('tx_stay', { club: at.name }), 'hype', true, null));
    if (want) tx.watch[at.id] = { id: at.id, name: at.name, since: loan.since, heat: 6, day: dayNum(state.currentDate), last: state.currentDate };
    return [{ sig: 'move', loan: true, back: true, oldClub: at.name, newClub: home.name },
      { sig: 'loanEnd', want, early: !!early, club2: at.name, clubId: at.id, own: home.name, v, line, games: loan.games, again: !!list, until: list ? list.until : '', untilText: list ? dayText(list.until) : '', events: list ? and(list.events) : '', role2: loan.role, coach2: (at.manager && at.manager.name) || 'Their manager' }];
  }
  function statLine(loan) {
    if (!loan.games) return 'You never got on the pitch.';
    const parts = [loan.goals && plural(loan.goals, 'goal'), loan.assists && plural(loan.assists, 'assist'), loan.saves && plural(loan.saves, 'save')].filter(Boolean);
    return `${plural(loan.w + loan.l, 'series', 'series')}, ${loan.w} won and ${loan.l} lost. ${parts.length ? and(parts) + ` in ${plural(loan.games, 'game')}.` : 'No goals, no assists.'}`;
  }
  function onLoan(state, s, tx, env) {
    const loan = tx.loan, me = meOf(state), today = String(state.currentDate), at = teamOf(state, loan.club);
    // Moved some other way (a save edited by hand): the loan is over.
    if (!at || me.teamId !== loan.club) { tx.loan = null; return []; }
    if (state.careerMove) { state.careerMove.lastBidOn = today; state.careerMove.request = false; for (const o of state.careerMove.offers || []) if (LIVE[o.status]) o.status = 'expired'; } // nobody buys you from the club you are visiting
    const over = seasonOver(state);
    // A club does not borrow you for the bench: after a match or two of watching, you get your start.
    if (!over && loan.role !== 'starter' && !loan.games) {
      const seen = (state.fixtures || []).filter(f => f && f.played && f.duelId == null && f.wcId == null && String(f.date) >= String(loan.since) && (f.homeId === loan.club || f.awayId === loan.club)).length;
      if (seen >= 2 || (dayNum(today) - dayNum(loan.since) >= 14 && coming(state, at, isoOf(dayNum(today) - 1)).some(e => dayNum(e.startDate) - dayNum(today) <= 4))) {
        loan.role = 'starter';
        state.careerRole = { clubId: loan.club, role: 'starter', season: num(state.season, 1) };
        dm(state, s, 'manager', `You are the manager of ${loan.name}. ${me.name} is on loan with you from ${loan.parentName} and has only trained so far. You now put them in the starting three for the next match. Tell them, short and direct.`,
          of(['You\'ve trained well and I\'ve seen enough. You start the next one. Show me why I called.', 'Next match, you\'re in the three. We didn\'t borrow you to keep the bench warm.'], 'chance:' + loan.since));
      }
    }
    if (!over && today < loan.until) {
      if (!loan.talked && loan.games >= 3 && loan.good / loan.games >= 0.5) {
        loan.talked = 1;
        headline(state, s, turn(s, 'happy', [`${loan.name} already thinking about signing ${me.name} for good`, `"We like what we see": ${loan.name} happy with ${me.name}`, `${me.name} making a case to stay at ${loan.name}`,
          `Short loan, big impression: ${me.name} settles in at ${loan.name}`, `Could ${loan.name} make ${me.name} permanent?`, `${loan.name} got a good deal with ${me.name}, and they know it`], 'talk:' + loan.club + loan.since));
        dm(state, s, 'manager', `You are the manager of ${loan.name}. ${me.name} is on loan with you from ${loan.parentName} and has been excellent: ${statLine(loan)} Tell them you like what you see and that you want to talk about keeping them when the loan ends. One or two sentences.`,
          of(['You\'ve been better than I was told, and I was told good things. Keep this up and I\'ll ask to keep you.', 'I\'m going to be honest: I don\'t want to send you back. Finish the loan like this and we\'ll talk.'], 'boss:' + loan.since));
      }
      return [];
    }
    if (!over) {
      // Still playing, or qualified for something that starts soon: stay until that is over.
      const next = coming(state, at, isoOf(dayNum(today) - 1))[0];
      if (next && next.kind !== 'open' && dayNum(next.startDate) - dayNum(today) <= 45) {
        loan.until = isoOf(dayNum(next.endDate) + 1); loan.events = the(next.name);
        dm(state, s, 'agent', `${loan.name} qualified for ${the(next.name)}, so ${me.name}'s loan there is extended until it is over. You are their agent. Tell them, excited.`, `${loan.name} are going to ${the(next.name)}, and so are you. The loan runs until it's over.`);
        return [];
      }
      if (env.method !== 'advance' || busy(state, [loan.club, loan.parent])) return [];
    }
    return endLoan(state, s, tx, env, false);
  }

  // Your club answers a loan request.
  function decide(state, s, tx, env) {
    const t = tx.talk, me = meOf(state), from = teamOf(state, me.teamId), to = teamOf(state, t.clubId), today = String(state.currentDate);
    if (today < t.on || env.method !== 'advance') return [];
    if (!from || !to || (to.playerIds || []).length >= rosterMax()) { tx.talk = null; pulled(state, s, t); return []; }
    if (busy(state, [from.id, to.id])) { if (dayNum(today) - dayNum(t.on) > 25) { tx.talk = null; pulled(state, s, t); } return []; }
    const p = plan(state, to, t.long);
    if (!p) { tx.talk = null; pulled(state, s, t); return []; }
    let key = '';
    try { key = L.squadStatusKey(state) || ''; } catch { key = ''; }
    const no = t.sure ? 0 : key === 'key' ? 0.3 : inThree(state, from, me) ? 0.14 : 0.03;
    if (env.rand() < no) {
      tx.talk = null;
      tx.no[to.id] = dayNum(today);
      const chips = env.applyFx(state, s, { trust: 2, morale: -2 }, 'Transfer');
      note(state, s, { key: 'loan_blocked', kicker: 'Blocked', title: `${from.name} say no to the loan`, body: `${to.name} wanted you until ${dayText(p.until)}. ${(from.manager && from.manager.name) || 'The manager'} wouldn't hear of it: "I need you here."`, outcome: 'Annoying, and a compliment. The club has shown how much it needs you.', chips });
      // They do not forget: they come back when the window opens.
      tx.watch[to.id] = { id: to.id, name: to.name, since: today, heat: 6, day: dayNum(today), last: today };
      return [];
    }
    return [startLoan(state, s, tx, { clubId: to.id, until: p.until, events: and(p.events), role: t.role, bonus: t.bonus }, env)].filter(Boolean);
  }
  function pulled(state, s, t) {
    note(state, s, { key: 'loan_off', kicker: 'Deal off', title: `The loan to ${t.name} is off`, body: `${t.name} could not wait any longer and have filled the spot.`, outcome: 'It happens. You stay where you are.' });
  }

  // ---------- free agents ----------
  function freeAgency(state, s, tx, env) {
    const fa = state.freeAgency, me = meOf(state);
    if (!fa || fa.rlcStory || !(fa.offers || []).length) return;
    fa.rlcStory = 1;
    const home = teamOf(state, fa.from), keep = fa.offers.filter(o => { const t = teamOf(state, o.clubId); return !home || !t || t.region === home.region || known(state, t); });
    if (keep.length >= 2) fa.offers = keep;
    const have = new Set(fa.offers.map(o => o.clubId)), a = agentOf(state);
    const list = suitors(state, s, tx, 'free', { from: fa.from, extra: 3, up: true }).filter(x => !have.has(x.team.id));
    for (let i = 0; i < 2 && fa.offers.length < 6 && list.length; i++) {
      const x = choose(list, env.rand);
      list.splice(list.indexOf(x), 1);
      let wage = num(me.wage, 300);
      try { wage = num(L.careerWageAt(state, me, x.team), wage); } catch { /* keep */ }
      fa.offers.push({ id: Math.max(0, ...fa.offers.map(o => num(o.id))) + 1, clubId: x.team.id, role: x.starter ? 'starter' : 'sub', wage: Math.max(100, Math.round(wage * (0.95 + env.rand() * 0.2) * (1 + num(a && a.pay)) / 50) * 50), seasons: 1 + Math.floor(env.rand() * 2.99) });
    }
    const names = fa.offers.map(o => (teamOf(state, o.clubId) || {}).name).filter(Boolean);
    headline(state, s, turn(s, 'free', [`${me.name} is a free agent, and the phone is ringing`, `Free agent ${me.name}: who moves first?`, `No club, plenty of calls: ${me.name} is on the market`, `Where next for ${me.name}?`], 'fa:' + state.currentDate));
    dm(state, s, 'agent', `${me.name} is a free agent. These clubs have made an offer: ${and(names)}. You are their agent. Tell them who is in, and give one piece of advice on choosing.`, `You're free, and you're wanted: ${and(names)}. Look at where you'd play, not only at the money.`);
  }
  // You ask your club to end the contract.
  function release(state, s, tx, env) {
    const me = meOf(state), team = teamOf(state, me.teamId);
    let offers = [];
    try { offers = L.freeAgentOffers(state, me, team) || []; } catch (e) { fail(e); }
    if (!offers.length) return false;
    for (const o of (state.careerMove && state.careerMove.offers) || []) if (LIVE[o.status]) o.status = 'expired';
    state.freeAgency = { from: team.id, on: state.currentDate, listed: false, offers };
    tx.talk = null; tx.search = null; tx.due = null;
    freeAgency(state, s, tx, env);
    return true;
  }

  // ---------- every update ----------
  function step(state, s, env) {
    const tx = ensure(s), out = [], me = meOf(state);
    if (!me || me.retired) return out;
    const hot = take(state, s, tx), today = dayNum(state.currentDate), newDay = tx.last2 !== state.currentDate, freq = freqOf(s);
    tx.last2 = state.currentDate;
    if (state.freeAgency) { if (tx.loan) tx.loan = null; freeAgency(state, s, tx, env); return out; }
    if (me.teamId == null || me.teamId < 0 || state.userTeamId !== me.teamId) return out;
    if (tx.loan) return onLoan(state, s, tx, env);
    // You changed club for real: old promises and calls are off.
    if (tx.at !== me.teamId) { if (tx.at != null) { tx.talk = null; tx.search = null; tx.due = null; delete tx.watch[me.teamId]; roomOut(s); } tx.at = me.teamId; }
    for (const w of Object.values(tx.watch)) if (today - num(w.day, today) > 120 || !teamOf(state, w.id)) delete tx.watch[w.id];

    // Three good games in a row: a club starts watching, or the one that already does gets serious.
    if (hot) {
      for (const w of Object.values(tx.watch)) { w.heat = clamp(w.heat + 2, 0, 8); w.day = today; }
      if (today - num(tx.lastWatch, -99) >= 8 || !Object.keys(tx.watch).length) {
        const win = windowOf(state).open, list = suitors(state, s, tx, win ? 'buy' : 'loan', { up: true }), all = list.length ? list : suitors(state, s, tx, 'buy', { up: true });
        const x = choose(all.filter(y => !y.abroad).slice(0, 5).concat(all.filter(y => y.abroad)), env.rand);
        if (x) watch(state, s, tx, x, true);
      }
      if (tx.due == null && tx.want !== 'stay') tx.due = today + 2 + Math.floor(env.rand() * 3);
    }
    if (state.pendingMatch != null || seasonOver(state)) return out;
    if (tx.talk) return out.concat(decide(state, s, tx, env));

    const win = windowOf(state), live = ((state.careerMove && state.careerMove.offers) || []).some(o => LIVE[o.status]);
    // You asked for a loan: your agent comes back with something.
    if (tx.search && today >= tx.search.ready && !busy(state, [me.teamId])) {
      tx.search = null;
      const x = choose(suitors(state, s, tx, 'loan', { asked: true, extra: 4, long: true }).slice(0, 6), env.rand);
      if (x) { out.push(loanCard(state, s, tx, x, 'asked')); return out; }
      dm(state, s, 'agent', `${me.name} asked you to find a loan. You called around and nobody has room right now. Tell them, and that you will try again later.`, 'I\'ve called everybody. Nobody has a free spot right now. Give it a few weeks and I\'ll try again.');
      return out;
    }
    // The window opens.
    const key = win.open ? `${num(state.season, 1)}:${win.kind === 'mid-season' ? 'mid' : 'summer'}` : null;
    if (key && tx.win !== key) {
      const was = tx.win;
      tx.win = key; tx.want = null; tx.bids = { key, n: 0 };
      // (Not on top of a club that already wants to keep you.)
      if (was !== undefined && !s.queue.some(q => q.key === 'loan_wants_you') && today - dayNum(me.signedDate || '2000-01-01') > 40) {
        const names = Object.values(tx.watch).sort((a, b) => b.heat - a.heat).map(w => w.name).slice(0, 3);
        out.push({ sig: 'txWindow', kind: win.kind, closesText: win.closesOn ? dayText(win.closesOn) : '', watchers: and(names), n: names.length, loans: suitors(state, s, tx, 'loan', { asked: true, extra: 4 }).length > 0 });
        return out;
      }
    } else if (!key) tx.win = null;
    if (!newDay || live || tx.want === 'stay') return out;

    // Clubs make their move.
    const settled = today - dayNum(me.signedDate || '2000-01-01') > 40, h = hype(tx), list = Object.values(tx.watch).filter(w => w.heat >= 2).sort((a, b) => b.heat - a.heat);
    const ready = tx.due != null && today >= tx.due;
    if (win.open && settled && num(tx.bids.n) < 5 && today - dayNum((state.careerMove && state.careerMove.lastBidOn) || '2000-01-01') >= 5) {
      const chance = ready ? 1 : (0.035 + h * 0.011 + (list.length ? 0.09 : 0)) * freq.rate * (tx.want === 'up' ? 1.6 : 1);
      if (env.rand() < chance) {
        const all = suitors(state, s, tx, 'buy', { up: tx.want === 'up' || h >= 5, better: tx.want === 'up' }), x = choose(all, env.rand);
        // Not sure enough to buy you? Then they ask for a loan first.
        if (x && x.plan == null && !x.starter && !x.abroad && h >= 4 && env.rand() < 0.5) x.plan = plan(state, x.team, true);
        if (x) {
          tx.due = null;
          if (x.plan && !busy(state, [me.teamId, x.team.id]) && today - num(tx.last, -99) >= 10) { out.push(loanCard(state, s, tx, x, 'form')); return out; }
          const o = bid(state, s, tx, x.team, { starter: x.starter, rand: env.rand });
          if (o) {
            tx.bids.n = num(tx.bids.n) + 1; tx.last = today;
            const w = tx.watch[x.team.id];
            if (w) w.heat = Math.max(0, w.heat - 3);
            out.push({ sig: 'offer', offerClub: x.team.name, offerRole: o.role, offerWage: o.wage, offerId: o.id });
            env.resnap();
          }
        }
      }
      return out;
    }
    if (!win.open && ready) {
      const all = suitors(state, s, tx, 'loan', { up: true, long: h >= 8 }), x = choose(all.slice(0, 6), env.rand);
      if (x && busy(state, [me.teamId, x.team.id])) return out; // after the event
      tx.due = null;
      if (x && today - num(tx.last, -99) >= Math.min(14, freq.gap)) { out.push(loanCard(state, s, tx, x, 'form')); return out; }
      if (!x && list.length && tx.told !== list[0].id) {
        tx.told = list[0].id; list[0].heat = clamp(list[0].heat + 2, 0, 8);
        const opens = win.nextOpens ? ` on ${dayText(win.nextOpens)}` : '';
        dm(state, s, 'agent', `${list[0].name} want ${me.name}, but the transfer window is closed and no loan is possible any more this season. They will come back when it opens${opens}. You are their agent. Tell them.`, `${list[0].name} are serious about you. They can't do anything until the window opens${opens}, but they told me to keep the line free.`);
      }
      return out;
    }
    // Now and then a club asks without a run of three, when you are in decent form.
    if (!win.open && h >= 3 && settled && today - num(tx.last, -99) >= freq.gap && env.rand() < 0.02 * freq.rate * (h / 5) && !busy(state, [me.teamId])) {
      const x = choose(suitors(state, s, tx, 'loan', {}).slice(0, 6), env.rand);
      if (x) out.push(loanCard(state, s, tx, x, 'form'));
    }
    return out;
  }

  // Called before the Hub does something a player on loan cannot do, or that a loan must not survive.
  function before(state, s, method, env) {
    const tx = ensure(s);
    if (!tx.loan) return null;
    if (method === 'startNextSeason') { for (const sig of endLoan(state, s, tx, env, false)) if (sig.sig === 'loanEnd') (s.pendingSignals ||= []).push(sig); return null; }
    if (method === 'proposeContract' || method === 'answerContractCounter') return { ok: false, error: `You are on loan. Contract talks are with ${tx.loan.parentName}, when you are back.` };
    if (method === 'setTransferRequest') return { ok: false, error: `You are on loan from ${tx.loan.parentName}. Ask again when you are back.` };
    return null;
  }

  // ---------- what you decide ----------
  function act(state, s, what, c, env) {
    const tx = ensure(s), today = dayNum(state.currentDate), team = c && c.clubId != null ? teamOf(state, c.clubId) : null;
    const agree = over => { tx.talk = Object.assign({ clubId: c.clubId, name: c.club2, role: c.role2 === 'starter' ? 'starter' : 'sub', on: isoOf(today + 1), long: c.why === 'asked' }, over || {}); };
    if (what === 'loan-yes') agree();
    else if (what === 'loan-start') agree({ role: c.startOk ? 'starter' : 'sub' });
    else if (what === 'loan-bonus') agree({ bonus: c.bonusOk ? 1 : 0 });
    else if (what === 'loan-no') { tx.no[c.clubId] = today; tx.due = null; if (team) tx.watch[team.id] = { id: team.id, name: team.name, since: state.currentDate, heat: 4, day: today, last: state.currentDate }; }
    else if (what === 'loan-again') agree({ sure: 1, long: true, role: c.role2 === 'starter' ? 'starter' : 'sub' });
    else if (what === 'want') tx.want = c.want;
    else if (what === 'search') { tx.search = { on: state.currentDate, ready: today + 1 + (hash('find:' + state.currentDate) % 3) }; tx.want = null; }
    else if (what === 'buy') { if (team) { bid(state, s, tx, team, { starter: true, sure: true, rand: env.rand }); env.resnap(); } }
    else if (what === 'buy-no') { tx.no[c.clubId] = today; delete tx.watch[c.clubId]; }
    else if (what === 'release') return release(state, s, tx, env);
    return true;
  }

  // ---------- the buttons on the STORY page ----------
  function can(state, s) {
    const tx = ensure(s), me = meOf(state);
    const free = !!me && me.teamId >= 0 && !state.freeAgency && state.pendingMatch == null;
    if (!free) return { loan: false, release: false, back: false };
    const quiet = !busy(state, [me.teamId]);
    return { loan: !tx.loan && !tx.talk && !tx.search && !seasonOver(state) && suitors(state, s, tx, 'loan', { asked: true, extra: 4 }).length > 0, release: !tx.loan && !tx.talk && quiet && !seasonOver(state) && !s.queue.some(q => q.key === 'ask_release'), back: !!tx.loan && quiet };
  }
  function ask(state, s, what, env) {
    const tx = ensure(s), ok = can(state, s), me = meOf(state);
    if (what === 'loan') {
      if (!ok.loan) return { ok: false, error: tx.search ? `${cap(agentName(state))} is already looking.` : tx.loan ? 'You are already on loan.' : 'No club can take you on loan right now. Try again when there are events left to play.' };
      env.applyFx(state, s, { trust: -2 }, 'Transfer');
      act(state, s, 'search', {}, env);
      dm(state, s, 'agent', `${me.name} asked you to find them a loan to get more minutes. You are their agent. Say you are on it and will be back in a few days. One sentence.`, 'A loan? Good thinking. Give me a few days and keep your phone on.');
      return { ok: true };
    }
    if (what === 'release') {
      if (!ok.release) return { ok: false, error: 'Not now. Ask again when no event is running.' };
      let key = '';
      try { key = L.squadStatusKey(state) || ''; } catch { key = ''; }
      const team = teamOf(state, me.teamId) || {}, inside = inThree(state, team, me), trust = num(state.trust);
      const yes = key === 'key' ? 0.3 : inside && trust >= 60 ? 0.5 : trust < 45 || !inside ? 0.92 : 0.75;
      return { ok: true, signal: { sig: 'askRelease', yes, seasons2: num(me.contractSeasons, 1), own: team.name, boss: (team.manager && team.manager.name) || 'the manager' } };
    }
    if (what === 'back') {
      if (!ok.back) return { ok: false, error: 'You can only go back when no event is running.' };
      return { ok: true, signals: endLoan(state, s, tx, env, true) };
    }
    return { ok: false, error: 'Nothing to do.' };
  }
  // For the STORY page. Small, and only what can be shown.
  function view(state, s) {
    const tx = ensure(s), l = tx.loan, w = windowOf(state), me = meOf(state);
    let region = 'any';
    try { region = L.careerRegion(state); } catch { region = 'any'; }
    return { region, heat: Math.round(tx.heat * 10) / 10, streak: tx.streak, last: tx.form.slice(-8).map(x => x.ok),
      watch: Object.values(tx.watch).sort((a, b) => b.heat - a.heat).slice(0, 3).map(x => { const t = teamOf(state, x.id); return { name: x.name, rank: t ? rankText(state, t) : '', hot: x.heat >= 4 }; }),
      loan: l ? { club: l.name, parent: l.parentName, until: l.until, events: l.events, w: l.w, l: l.l, games: l.games, good: l.good } : null,
      talk: tx.talk ? tx.talk.name : null, search: !!tx.search, window: { open: !!w.open, closes: w.closesOn || null, opens: w.nextOpens || null }, agent: agentName(state), club: ((me && teamOf(state, me.teamId)) || {}).name || '', can: can(state, s) };
  }

  return { onlyKnown, known, starsOf, step, act, ask, view, before, fieldOf, hype, suitors, judge, plan, busy, ensure, startLoan, endLoan, strength };
}

if (typeof module !== 'undefined') module.exports = { createTransfers };
