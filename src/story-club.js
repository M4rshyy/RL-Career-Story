'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: your part in the club.
//  - Captain: earned with trust, good games and team-mates who are on your side. You give the talk before big matches (read
//    the room first), look after team-mates who struggle, settle arguments, and your word on the line-up counts for more.
//    You can lose it again.
//  - Promises: what you say to the press or on Socials ("we're winning the Major") is written down. It is brought up before
//    big matches and when the tournament is over, whether you did it or not.
//  - Your money in the club: a bootcamp, coaching for a young player, a new shirt, a bus for the fans. You see what came of it.
//  - Your own events: you write the situation and the choices, and it turns up later.
//  - Around the tournaments: the draw, opening nights, awards, bonuses and a trophy cabinet.
// The cards are in story-events-club.js. Everything here is synchronous and kept in s.capt, s.words, s.fund, s.own, s.cabinet.

function createClub(L) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const dayNum = iso => { const t = Date.parse(String(iso || '') + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) : 0; };
  const byId = (list, id) => (Array.isArray(list) ? list : []).find(x => x && x.id === id) || null;
  const G = () => globalThis.__rlcStory || {};
  const fail = error => { G().lastError = String(error && error.stack || error); };
  const playerOf = (state, id) => { try { return L.playerById(state, id) || byId(state.players, id); } catch { return byId(state.players, id); } };
  const teamOf = (state, id) => byId(state.teams, id);
  const meOf = state => playerOf(state, state.userPlayerId) || {};
  const clubOf = state => teamOf(state, state.userTeamId);
  const bossName = state => { const t = clubOf(state); return (t && t.manager && t.manager.name) || 'The manager'; };
  const money = n => { try { return L.fmtMoney(Math.round(n)); } catch { return '$' + Math.round(n); } };
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const the = name => /^(open\b|the\b)/i.test(name) || /\d$/.test(name) && !/^RLCS/.test(name) ? String(name) : 'the ' + name;
  const onLoan = s => !!(s.tx && s.tx.loan);
  const three = state => { try { return (L.userLineup ? L.userLineup(state) : L.managerPick(state)) || []; } catch { return []; } };
  const mates = state => { const t = clubOf(state); return ((t && t.playerIds) || []).map(id => playerOf(state, id)).filter(p => p && !p.isUser && !p.retired); };
  const starters = state => { const now = three(state); return mates(state).filter(p => now.includes(p.id)); };
  const strength = (state, id) => { const r = ((teamOf(state, id) || {}).playerIds || []).map(x => num((playerOf(state, x) || {}).rating)).sort((a, b) => b - a).slice(0, 3); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0; };
  const aff = (s, id) => num(((s.people || {})['p' + id] || {}).aff);
  const person = (state, s, key) => { const P = G().people; try { return P ? P.person(state, s, key) : null; } catch { return null; } };
  const feel = (state, s, id, by) => { const p = person(state, s, 'p' + id); if (p) p.aff = clamp(num(p.aff) + by, -100, 100); };
  const cheer = (p, by) => { const was = num(p.morale, 60); try { L.adjustMorale(p, by); } catch { p.morale = was + by; } if (!Number.isFinite(p.morale)) p.morale = was; p.morale = clamp(p.morale, 0, 100); };
  const warm = (p, by) => { p.form = clamp(Math.round((num(p.form) + by) * 10) / 10, -5, 5); };
  const fill = (text, v) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m).replace(/([^.])\.\.(?!\.)/g, '$1.');
  function line(s, bucket, list, v, salt) {
    const fresh = G().staff && G().staff.fresh;
    return fill((fresh ? fresh(s, 'cl:' + bucket, list, salt) : null) || list[hash(salt) % list.length], v || {});
  }
  // A message in their chat, sent as it is. key: 'manager' or 'p' + the player's id.
  function tell(state, s, key, text) {
    const P = G().people, p = P && person(state, s, key);
    if (!p || !s.talkJobs) return false;
    const th = P.thread(s, p.key);
    th.wait = num(th.wait) + 1;
    s.talkJobs.push({ id: ++s.talkSeq, type: 'open', ask: true, fixed: true, key: p.key, reason: '', text, at: Date.now() });
    P.bump(s);
    return true;
  }
  // Somebody on Socials says something. Never one that waits for an answer.
  function post(state, s, text, tone, r) {
    const mo = G().moments, me = meOf(state);
    if (!mo || !mo.writer || !text) return;
    try { const w = mo.writer(state, me, r); w.fan(text, tone || 'hype', false, { t: 'club' }); for (const x of w.posts) x.rlcQuiet = true; mo.insert(state, w.posts, r, 1); } catch (e) { fail(e); }
  }
  const toast = (s, text) => { const mo = G().moments; try { if (mo && mo.toast) mo.toast(s, text); } catch (e) { fail(e); } };
  const handleOf = state => { const m = state.social && state.social.mine && state.social.mine[0]; return '@' + ((m && m.handle) || String(meOf(state).name || '').toLowerCase().replace(/[^a-z0-9_]+/g, '')); };
  function inbox(state, title, body) {
    if (!Array.isArray(state.inbox) || !Number.isFinite(state.nextId)) return;
    state.inbox.push({ id: state.nextId++, date: state.currentDate, unread: true, resolved: false, type: 'salary', title, body });
    if (state.inbox.length > 120) state.inbox.splice(0, state.inbox.length - 120);
  }
  function pay(state, amount, note) {
    if (!(amount > 0)) return;
    state.wallet ||= { balance: 0 };
    state.wallet.balance = num(state.wallet.balance) + amount;
    try { L.pushLedger(state, 'bonus', amount, note); } catch { /* optional */ }
  }

  function ensure(s) {
    s.capt ||= { on: false, club: null, series: 0, talks: [] };
    s.words ||= { open: [], done: [], kept: 0, broken: 0 };
    s.fund ||= { log: [] };
    s.own ||= { list: [], next: 1, last: -99 };
    s.cabinet ||= [];
    s.later ||= [];
    return s;
  }
  // Which text a card uses: the next one each time, so nothing comes back before you have seen the others.
  const turn = (s, k) => { const t = s.turns ||= {}; t[k] = t[k] == null ? hash(k + num(s.seed)) % 12 : t[k] + 1; return t[k]; };
  const isCaptain = (state, s) => !!(s && s.capt && s.capt.on && s.capt.club === state.userTeamId);

  // =====================================================================
  // CAPTAIN
  // =====================================================================
  const TRUST = 75, SERIES = 6, LIKED = 5, ASK_AGAIN = 60;
  // The captain when it is not you: somebody who has the years and the level for it.
  function oldCaptain(state) {
    const now = three(state);
    const best = mates(state).map(p => ({ p, v: num(p.rating) + num(p.age) * 1.5 + (now.includes(p.id) ? 12 : 0) })).sort((a, b) => b.v - a.v)[0];
    return best ? best.p : null;
  }
  const lately = s => ((s.tx || {}).form || []).slice(-5);
  const likedBy = (state, s) => { const two = starters(state); return two.length ? two.reduce((a, p) => a + aff(s, p.id), 0) / two.length : 0; };
  function needs(state, s) {
    const c = s.capt, last = lately(s), good = last.filter(x => x.ok).length, like = likedBy(state, s), trust = Math.round(num(state.trust));
    return [
      { t: `Manager's trust ${TRUST} or more`, now: String(trust), ok: trust >= TRUST },
      { t: 'A place in the starting three', now: '', ok: three(state).includes(state.userPlayerId) },
      { t: `${SERIES} series for this club`, now: String(num(c.series)), ok: num(c.series) >= SERIES },
      { t: 'Good in 3 of your last 5 games', now: last.length ? `${good} of ${last.length}` : '', ok: good >= 3 || num(meOf(state).form) >= 3 },
      { t: 'The two you play with are behind you', now: like >= 25 ? 'fully' : like >= LIKED ? 'yes' : like > -10 ? 'not yet' : 'no', ok: like >= LIKED, tip: 'Practise together, answer their messages and back them up.' }
    ].concat(onLoan(s) ? [{ t: 'Not while you are on loan', now: '', ok: false }] : []);
  }
  function seriesFor(state, club) {
    const id = state.userPlayerId;
    return (state.fixtures || []).filter(f => f && f.played && f.duelId == null && f.wcId == null && (f.homeId === club || f.awayId === club) && (f.games || []).some(g => (g.homeLines || []).concat(g.awayLines || []).some(x => x && x.id === id))).length;
  }

  // How the room feels before a big match, from what has really been going on.
  function moodOf(state, s, g) {
    const two = starters(state), morale = two.length ? two.reduce((a, p) => a + num(p.morale, 60), 0) / two.length : 60, run = num((s.counters || {}).streak);
    const f = byId(state.fixtures, g.fixtureId) || {}, them = f.homeId === state.userTeamId ? f.awayId : f.homeId, gap = strength(state, them) - strength(state, state.userTeamId);
    if (run <= -2 || morale < 48) return 'flat';
    if (gap >= 2.5 || g.isFinal && (gap > -3 || hash('m' + g.fixtureId) % 3)) return 'nervous';
    if (run >= 4 || gap <= -5) return 'cocky';
    return hash('mood' + g.fixtureId) % 3 === 0 ? 'nervous' : 'calm';
  }
  const ROOM = {
    nervous: ['{a} has wiped the same controller four times. {b} is reading the bracket on a phone and not answering anybody.', 'Nobody has said a word for ten minutes. {a} keeps missing the same warm-up shot and {b} keeps looking at the clock.', '{b} asks for the third time who takes the first kickoff. {a} hasn\'t touched any food today.'],
    cocky: ['{a} and {b} are already talking about who you get in the next round. Somebody has music on.', '{a} is filming a victory dance "to save time later". {b} thinks it is the funniest thing ever.', '{b} says this will be over in no time and asks where everybody wants to eat. {a} skipped half the warm-up.'],
    flat: ['{a} is slumped in the chair with the hood up. {b} shrugs at everything. It feels like the match is already lost.', 'The last results are still in the room. {a} sighs at the line-up. {b} says "let\'s just get it over with".', 'No jokes, no music. {b} stares at the floor and {a} answers everything with "yeah".'],
    calm: ['{a} and {b} are going through their usual warm-up, talking quietly, nodding along. It looks like any other day.', '{a} makes a joke about {b}\'s kickoff, {b} laughs and scores the next one. The mood is good.', 'Headsets on, hands warm. {a} and {b} look ready and nobody is making a fuss.']
  };
  // 2: what this room needed. 1: fine. 0: the wrong thing to say.
  const FITS = { nervous: { calm: 2, plan: 1, feet: 0, fire: 0 }, cocky: { feet: 2, plan: 1, calm: 0, fire: 0 }, flat: { fire: 2, calm: 1, plan: 0, feet: 0 }, calm: { plan: 2, calm: 2, feet: 1, fire: 0 } };
  const TALK = {
    nervous: ['It comes out louder than it helps. {a} nods too quickly and goes back to staring at the screen.', 'It helps a bit. At least they are talking again by the time you log in.', 'You can see the shoulders drop. {a} breathes out, {b} finally eats something. They look like themselves again.'],
    cocky: ['{b} grins and turns the music up. Nobody heard what you were trying to say.', 'The music goes off. {a} pulls up a replay and has a proper look.', 'It goes quiet. {a} puts the phone away and {b} goes back to finish the warm-up. Good. Now they are awake.'],
    flat: ['{a} says "yeah". {b} says nothing. The room stays exactly as heavy as it was.', 'A small nod from {b}. It isn\'t much, but the hood comes off.', '{a} looks up for the first time today. {b} claps twice and says "come on then". That was what the room needed.'],
    calm: ['They were fine, and now they look a little confused. {b} asks if something is wrong.', 'Short and to the point. They nod and carry on.', 'You keep it short, because nothing needs fixing. {a} bumps your fist and you go in.']
  };
  const fitOf = (c, how) => (FITS[c.mood] || FITS.calm)[how];
  const talkText = (c, how) => fill((TALK[c.mood] || TALK.calm)[fitOf(c, how)], { a: c.a, b: c.b });
  function talkGiven(state, s, c, how) {
    const fit = fitOf(c, how), cp = s.capt;
    for (const p of starters(state)) { warm(p, fit === 2 ? 0.8 : fit === 1 ? 0.3 : -0.4); cheer(p, fit === 2 ? 6 : fit === 1 ? 2 : -3); feel(state, s, p.id, fit === 2 ? 4 : fit === 1 ? 1 : -1); }
    cp.talks.push({ date: state.currentDate, fx: c.fixtureId, opp: c.opp, fit, stage: c.stageName, event: c.event });
    cp.talks = cp.talks.slice(-12);
  }

  const WARN = {
    trust: ['I need to talk to you about the captaincy. A captain is somebody I can count on, and lately I can\'t. You have three weeks to change my mind.', 'You\'re still captain, but I\'m not happy. Three weeks. Show me why I picked you.'],
    bench: ['It\'s hard to lead a team from the bench. Get back into the three soon, or I have to give the captaincy to somebody who plays.', 'You\'re captain and you\'re not playing. That can\'t go on for long, so fight for that spot.'],
    team: ['I hear things from the others, and it isn\'t good. A captain needs the team behind them. Fix it with them, you have three weeks.', 'The team isn\'t following you right now. Talk to them. If it stays like this, I have to change it.']
  };
  const ROUND = { quarter: 'Quarterfinal', semi: 'Semifinal', final: 'Final' };
  const begun = f => !!f && (f.played || (f.games || []).length > 0 || num(f.homeWins) + num(f.awayWins) > 0);
  // Cards that waited too long: the match has been played, the tournament has started or is over.
  function tidyCards(state, s) {
    const today = dayNum(state.currentDate);
    s.queue = s.queue.filter(x => {
      const c = x.ctx || {}, e = c.eventId != null ? byId(state.events, Number(c.eventId)) : null;
      if (x.key === 'captain_talk') { const f = byId(state.fixtures, Number(c.fixtureId)); return !!f && !begun(f); }
      if (x.key === 'promise_ask') return !!e && e.stage !== 'done' && dayNum(e.startDate) >= today;
      return /^(show|open)_/.test(x.key) ? !!e && e.stage !== 'done' : true;
    });
  }
  function captainStep(state, s, signals, env) {
    const c = s.capt, out = [], today = dayNum(state.currentDate), team = clubOf(state), me = meOf(state);
    if (!team || me.retired) { c.on = false; return out; }
    if (c.club !== team.id) s.queue = s.queue.filter(x => !/^captain_(ask|talk|mate|row|voice)$/.test(x.key)); // about your last club
    if (c.club !== team.id) Object.assign(c, { on: false, club: team.id, series: seriesFor(state, team.id), old: null, talks: [], warned: null, bench: 0 });
    if (!c.on) { const o = oldCaptain(state); c.old = o ? { id: o.id, name: o.name } : null; }
    for (const g of signals) {
      if (g.sig !== 'series') continue;
      if (g.appeared) { c.series = num(c.series) + 1; c.bench = 0; } else c.bench = num(c.bench) + 1;
      const t = c.talks.find(x => x.fx === g.fixtureId && x.won == null);
      if (!t) continue;
      t.won = !!g.won;
      // After a big one that went right, somebody comes back to what you said.
      const p = t.fit === 2 && g.won ? starters(state).sort((a, b) => aff(s, b.id) - aff(s, a.id))[0] : null;
      if (p) tell(state, s, 'p' + p.id, line(s, 'talkwon', ['That talk before the game was exactly what I needed. Thanks, captain.', 'I was all over the place before that one. Then you said your bit and I was fine.', 'Whatever you said in there, say it again next time.', 'Good words before the game. You\'re getting good at this captain thing.'], {}, 'tw' + g.fixtureId));
    }
    const two = starters(state);
    if (c.on && two.length === 2) {
      // Your next match, if it is a quarterfinal or later and nobody has hit the ball yet.
      const f = (state.fixtures || []).find(x => x && !begun(x) && ROUND[x.stage] && x.duelId == null && x.wcId == null && x.homeId != null && x.awayId != null && (x.homeId === team.id || x.awayId === team.id) && String(x.date) <= String(state.currentDate));
      if (f && three(state).includes(me.id) && c.talkFx !== f.id) {
        const isFinal = f.stage === 'final', mood = moodOf(state, s, { fixtureId: f.id, isFinal });
        c.talkFx = f.id;
        out.push({ sig: 'captainTalk', fixtureId: f.id, opp: (teamOf(state, f.homeId === team.id ? f.awayId : f.homeId) || {}).name || 'the other team', event: (byId(state.events, f.eventId) || {}).name || '', stageName: ROUND[f.stage], isFinal, mood, a: two[0].name, b: two[1].name,
          room: line(s, 'room:' + mood, ROOM[mood], { a: two[0].name, b: two[1].name }, 'r' + f.id) });
      }
    }
    const day = signals.find(g => g.sig === 'day');
    if (!day) return out;
    const roll = p => env.rand() < 1 - Math.pow(1 - p, Math.min(7, num(day.days, 1)));
    if (!c.on) {
      if (onLoan(s) || today - num(c.asked, -999) < ASK_AGAIN || s.queue.length > 1 || !needs(state, s).every(n => n.ok) || !roll(0.35)) return out;
      c.asked = today;
      out.push({ sig: 'captainAsk', oldName: c.old ? c.old.name : '', oldId: c.old ? c.old.id : null, oldMad: c.old ? aff(s, c.old.id) < 10 : false, again: num(c.times) > 0 });
      return out;
    }
    // Losing it: a warning first, then three weeks.
    const why = num(state.trust) < 50 ? 'trust' : num(c.bench) >= 3 ? 'bench' : likedBy(state, s) < -15 ? 'team' : null;
    if (!why) c.warned = null;
    else if (!c.warned) { c.warned = today; tell(state, s, 'manager', line(s, 'capwarn:' + why, WARN[why], {}, 'w' + state.currentDate)); }
    else if (today - c.warned >= 21 && s.queue.length < 2) {
      const next = oldCaptain(state);
      Object.assign(c, { on: false, warned: null, asked: today, old: next ? { id: next.id, name: next.name } : null });
      out.push({ sig: 'captainLost', why, nextName: next ? next.name : 'somebody else' });
      return out;
    }
    if (s.queue.length > 1 || today - num(c.lastJob, -99) < 9) return out;
    const low = two.filter(p => num(p.morale, 60) < 50 || num(p.form) <= -2).sort((a, b) => num(a.morale, 60) + num(a.form) * 8 - num(b.morale, 60) - num(b.form) * 8)[0];
    if (low && today - num(c.mateDay, -99) >= 21 && roll(0.25)) {
      c.mateDay = c.lastJob = today;
      out.push({ sig: 'captainMate', who: low.name, whoId: low.id, bad: num(low.form) <= -2 ? 'form' : 'mood', v: turn(s, 'mate') });
    } else if (mates(state).length >= 2 && today - num(c.rowDay, -99) >= 45 && roll(0.04)) {
      const pair = mates(state).sort((a, b) => hash('row' + today + a.id) - hash('row' + today + b.id)).slice(0, 2);
      c.rowDay = c.lastJob = today;
      out.push({ sig: 'captainRow', a: pair[0].name, aId: pair[0].id, b: pair[1].name, bId: pair[1].id, v: turn(s, 'row') });
    } else if (two.length && today - num(c.voiceDay, -99) >= 40 && roll(0.05)) {
      c.voiceDay = c.lastJob = today;
      out.push({ sig: 'captainVoice', a: two[0].name, v: turn(s, 'voice') });
    }
    return out;
  }
  const toughWorked = c => hash('tough' + c.whoId + c.v) % 100 < 45;
  function captainAct(state, s, what, c) {
    const cp = s.capt, p = id => { const x = playerOf(state, Number(id)); return x && x.teamId === state.userTeamId ? x : null; };
    const lift = (x, f, m, a) => { if (!x) return; if (f) warm(x, f); if (m) cheer(x, m); if (a) feel(state, s, x.id, a); };
    const all = (f, m, a) => { for (const x of mates(state)) lift(x, f, m, a); };
    if (what === 'cap-yes' || what === 'cap-vice') {
      if (c.clubId != null && Number(c.clubId) !== state.userTeamId) return false;
      const vice = what === 'cap-vice', o = p(c.oldId);
      Object.assign(cp, { on: true, club: state.userTeamId, since: state.currentDate, times: num(cp.times) + 1, warned: null, bench: 0, vice: vice ? c.oldName || '' : '' });
      lift(o, 0, vice ? 3 : c.oldMad ? -8 : 0, vice ? 14 : c.oldMad ? -14 : 2);
      if (o && !vice) tell(state, s, 'p' + o.id, c.oldMad ? line(s, 'oldmad', ['So you\'re captain now. Nobody told me, I had to read it in the team chat.', 'Congrats, I guess. I\'d have liked to hear it from you.', 'Captain, huh. Let\'s see how long that lasts.'], {}, 'om' + state.currentDate)
        : line(s, 'oldok', ['Congrats, captain. If you need anything, ask me. I did it long enough.', 'You\'ve earned it. Honestly, I\'m happy to just play for a while.', 'Good choice. You have my back, I have yours.'], {}, 'oo' + state.currentDate));
      toast(s, `You are the captain of ${(clubOf(state) || {}).name}`);
      return true;
    }
    if (/^talk-/.test(what)) { talkGiven(state, s, c, what.slice(5)); return true; }
    const who = p(c.whoId), a = p(c.aId), b = p(c.bId), form = c.bad === 'form';
    const DO = {
      'cap-no': () => {},
      'mate-out': () => lift(who, 0.4, 14, 10),
      'mate-vod': () => lift(who, form ? 1.6 : 0.3, form ? 3 : -4, form ? 6 : -4),
      'mate-cover': () => { lift(who, 0.6, 8, 12); warm(meOf(state), -0.3); },
      'mate-tough': () => { const ok = toughWorked(c); lift(who, ok ? 2 : -0.8, ok ? 2 : -10, ok ? 2 : -12); },
      'row-sit': () => { lift(a, 0.3, 5, 5); lift(b, 0.3, 5, 5); },
      'row-a': () => { lift(a, 0.3, 4, 10); lift(b, -0.5, -8, -14); },
      'row-b': () => { lift(b, 0.3, 4, 10); lift(a, -0.5, -8, -14); },
      'row-boss': () => { lift(a, 0, -3, -6); lift(b, 0, -3, -6); },
      'voice-team': () => all(0, 6, 5),
      'voice-boss': () => all(0.4, -4, -3),
      'voice-deal': () => all(0.2, 2, 2)
    };
    if (!DO[what]) return false;
    DO[what]();
    return true;
  }

  // =====================================================================
  // PROMISES
  // =====================================================================
  const inField = (state, e) => Array.isArray(e.field) && e.field.includes(state.userTeamId);
  // Can you still play in it? Before the teams are known, every tournament but the Last Chance Qualifier.
  const couldPlay = (state, e) => !!e && e.stage !== 'done' && (e.kind === 'lcq' || (e.field || []).length ? inField(state, e) : true);
  // Who you played it for and with. A loan often ends the moment the tournament does, so your club of today can be another one.
  function sideIn(state, eventId) {
    let id = null; const names = new Set();
    for (const f of state.fixtures || []) if (f && f.played && f.eventId === eventId && f.duelId == null && f.wcId == null) for (const g of f.games || []) for (const [team, lines] of [[f.homeId, g.homeLines], [f.awayId, g.awayLines]]) {
      if (!(lines || []).some(x => x && x.id === state.userPlayerId)) continue;
      id = team;
      for (const x of lines) if (x && x.id !== state.userPlayerId) { const p = playerOf(state, x.id); if (p) names.add(p.name); }
    }
    const team = (id != null && teamOf(state, id)) || clubOf(state) || {};
    return { team, mates: [...names] };
  }
  const withSide = side => Object.assign({ club: side.team.name || '' }, side.mates[0] ? { mate: side.mates[0], a: side.mates[0] } : {}, side.mates[1] ? { mate2: side.mates[1], b: side.mates[1] } : {});
  const openEvents = state => (state.events || []).filter(e => e && e.stage !== 'done').sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  const PROMISE = { win: 'win it', top4: 'finish in the top four', goals: 'score {n} goals' };
  const sayIt = w => fill(PROMISE[w.kind], { n: w.n });
  function goalsAt(state, eventId) {
    const t = { goals: 0, games: 0, saves: 0, assists: 0 };
    for (const f of state.fixtures || []) {
      if (!f || f.eventId !== eventId || !f.played || f.duelId != null || f.wcId != null) continue;
      for (const g of f.games || []) for (const x of (g.homeLines || []).concat(g.awayLines || [])) if (x && x.id === state.userPlayerId) { t.games++; t.goals += num(x.goals); t.saves += num(x.saves); t.assists += num(x.assists); }
    }
    return t;
  }
  function promise(state, s, kind, e, quote, where, n) {
    if (!couldPlay(state, e) || !PROMISE[kind] || s.words.open.some(w => w.eventId === e.id)) return null;
    const w = { kind, eventId: e.id, event: e.name, eventKind: e.kind, quote: String(quote || '').slice(0, 160), where, date: state.currentDate, season: num(state.season, 1), n: n || 0, club: state.userTeamId };
    s.words.open.push(w);
    if (kind === 'win') tell(state, s, 'manager', line(s, 'said', ['I read what you said about {e}. Big words. Good. Now everybody knows what we\'re playing for.', '"{q}" It\'s on every site already. I like it, but you\'re the one who has to answer for it.', 'You told them we\'re winning {e}. Then let\'s train like it.', 'Next time you promise a title, warn me first. But fine. We\'re in it now.'], { e: the(e.name), q: w.quote }, 'sd' + e.id));
    return w;
  }
  // Something you typed to a journalist or posted yourself: "we're winning the major", "i'll score 10 goals at open 4".
  function heard(state, s, text, where) {
    ensure(s);
    const tidy = x => String(x || '').toLowerCase().replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim(), t = tidy(text);
    if (!t || t.length > 400 || !clubOf(state)) return null;
    const all = openEvents(state).filter(x => couldPlay(state, x)), today = dayNum(state.currentDate), names = all.map(x => tidy(x.name).replace(/[^a-z0-9 ]/g, '')).filter(Boolean).join('|') || 'major';
    const WILL = '\\b(?:we\'re|we are|we\'ll|we will|i\'m|i am|i\'ll|i will|this team is|this team will|(?:we|i) (?:promise|guarantee)(?: you)?(?: that)?(?: we(?:\'ll| will|\'re| are)?| i(?:\'ll| will|\'m| am)?| to)?)\\s+(?:(?:gonna|going to|definitely|absolutely|totally|really|100%|still|all|so|just|actually|about to)\\s+){0,4}';
    const IT = `(?:it all|it|this thing|this one|this year|this|the whole (?:thing|event|tournament)|everything|(?:the |this |that )?(?:${names}|major|open(?: \\d)?|worlds?|world championship|title|trophy|tournament|event|cup|final))`;
    const win = new RegExp(WILL + '(?:win|winning|take home|taking home|bring home|bringing home|lift|lifting)\\s+' + IT + '(?=$|[\\s.,!;:)])(?!\\s+(?:game|match|series|round|one game))'), champ = /\b(?:we'll|we will|i'll|i will|gonna|going to)\s+(?:definitely |all )?be\s+(?:the\s+)?(?:\w+\s+)?champions?\b/;
    const top = new RegExp(WILL + '(?:finish|finishing|make|making|get|getting|be|reach|reaching|end up|ending up)\\s+(?:in |into )?(?:the |a )?top ?(?:four|4)\\b'), goal = new RegExp(WILL + '(?:score|scoring|get|bag)\\s+(\\d{1,2})(?: goals?)?\\b');
    const NO = /\b(not|don't|won't|can't|aren't|isn't|never|maybe|might|hope|hoping|hopefully|if|would|could|try|trying|want to|one day|someday|lose|losing|lost|used to|thought|said|joking|kidding)\b/;
    const clean = x => tidy(x).replace(/\b(not gonna lie|not going to lie|ngl|no joke|no cap)\b,?/g, '').trim();
    const bits = t.split(/(?<=[.!?;])\s+|\n+/).map(clean).filter(x => x && !/\?$/.test(x) && !NO.test(x)), raws = String(text).split(/(?<=[.!?;])\s+|\n+/);
    const bit = bits.find(x => win.test(x) || champ.test(x) || top.test(x) || goal.test(x));
    if (!bit) return null;
    const kindOf = /\bworlds?\b|world championship/.test(bit) ? 'worlds' : /\bmajor\b/.test(bit) ? 'major' : /\bopen\b/.test(bit) ? 'open' : null, nr = /\bopen (\d)\b/.exec(bit);
    const e = all.find(x => bit.includes(tidy(x.name))) || (nr ? all.find(x => x.name === 'Open ' + nr[1]) : kindOf ? all.find(x => x.kind === kindOf) : all.find(x => inField(state, x) && x.stage !== 'pending') || all.find(x => x.kind !== 'lcq' && dayNum(x.startDate) - today < 60));
    if (!e) return null;
    const goals = goal.exec(bit), quote = (raws.find(x => clean(x) === bit) || text).trim();
    const w = win.test(bit) || champ.test(bit) ? promise(state, s, 'win', e, quote, where) : top.test(bit) ? promise(state, s, 'top4', e, quote, where) : goals && Number(goals[1]) >= 3 ? promise(state, s, 'goals', e, quote, where, Number(goals[1])) : null;
    if (w) toast(s, `You promised to ${sayIt(w)} (${e.name}). People will remember.`);
    return w;
  }
  const REMIND = [
    '"{q}" - {me}. {opp} today. no hiding now 👀', '{me} said they\'d {p}. {opp} have other plans i think 😬', 'still thinking about {me} promising to {p}. {stage} today, let\'s see it',
    'screenshotted the {me} quote before {e}. posting it tonight either way 📸', '{me} gave their word on {e}. beat {opp} and i\'m a believer 🙏'
  ];
  function wordStep(state, s, signals, env) {
    const out = [], W = s.words, today = dayNum(state.currentDate), sea = meOf(state).season || {};
    for (const g of signals) {
      if (g.sig === 'eventSoon' && !W.open.some(w => w.eventId === g.eventId) && (g.bigStage || env.rand() < 0.25)) {
        const last = W.done[W.done.length - 1], per = num(sea.games) >= 5 ? num(sea.goals) / sea.games : 0.7;
        const n = Math.max(4, Math.round(clamp(per, 0.4, 1.8) * 10)), js = (G().people && G().people.JOURNALISTS) || [{ name: 'A reporter', outlet: 'The Boost Report' }], j = js[hash('pa' + g.eventId) % js.length];
        out.push({ sig: 'promiseAsk', event: g.event, eventId: g.eventId, eventKind: g.eventKind, n, reporter: j.name, outlet: j.outlet, v: turn(s, 'ask'),
          last: last ? (last.ok ? `Last time you said you would ${sayIt(last)} at ${the(last.event)}, and you did.` : `Last time you said you would ${sayIt(last)} at ${the(last.event)}. That didn't happen.`) : '' });
      }
      if (g.sig === 'bigMatch') {
        const f = byId(state.fixtures, g.fixtureId), w = f && f.duelId == null && f.wcId == null ? W.open.find(x => x.eventId === f.eventId) : null;
        if (w && w.told !== f.id) {
          w.told = f.id;
          post(state, s, line(s, 'remind', REMIND, { q: w.quote || 'We\'re winning it', me: handleOf(state), opp: g.opp, p: sayIt(w), stage: g.stageName || 'big match', e: the(w.event) }, 'rm' + f.id), 'hype', env.rand);
        }
      }
      if (g.sig === 'eventDone') {
        const w = W.open.find(x => x.eventId === g.eventId);
        if (!w) continue;
        W.open = W.open.filter(x => x !== w);
        const me = goalsAt(state, g.eventId);
        if (!me.games) continue; // you did not play: nobody holds you to it
        const ok = w.kind === 'win' ? !!g.champion : w.kind === 'top4' ? num(g.place, 99) <= 4 : me.goals >= w.n;
        if (ok) W.kept++; else W.broken++;
        W.done.push(Object.assign({}, w, { ok, place: num(g.place), goals: me.goals })); W.done = W.done.slice(-12);
        s.later.push({ day: today + 1, sig: { sig: ok ? 'wordKept' : 'wordBroken', event: w.event, eventId: w.eventId, eventKind: w.eventKind, quote: w.quote || 'We\'re winning it.', kind: w.kind, promised: sayIt(w), n: w.n,
          goals: me.goals, place: num(g.place), kept: W.kept, broken: W.broken, v: hash('wk' + g.eventId) % 100, ...withSide(sideIn(state, g.eventId)) } });
      }
    }
    // You promised something, and then your club is not even there.
    for (const w of W.open.slice()) {
      const e = byId(state.events, w.eventId);
      if (!e || e.stage === 'done' || !(e.field || []).length || inField(state, e)) continue;
      W.open = W.open.filter(x => x !== w);
      if (e.kind === 'lcq' || w.club !== state.userTeamId) continue; // you did not need it, or you play somewhere else now
      W.broken++; W.done.push(Object.assign({}, w, { ok: false, place: 0, goals: 0 })); W.done = W.done.slice(-12);
      s.later.push({ day: today + 1, sig: { sig: 'wordBroken', missed: true, event: w.event, eventId: w.eventId, eventKind: w.eventKind, quote: w.quote || 'We\'re winning it.', kind: w.kind, promised: sayIt(w), n: w.n, goals: 0, place: 0, kept: W.kept, broken: W.broken, v: hash('wk' + w.eventId) % 100 } });
    }
    W.open = W.open.filter(w => { const e = byId(state.events, w.eventId); return e && (e.stage !== 'done' || today - dayNum(e.endDate) < 3); });
    return out;
  }

  // =====================================================================
  // YOUR MONEY IN THE CLUB
  // =====================================================================
  const salary = state => { let m = 0; try { m = num(L.monthlySalary(state)); } catch { m = 0; } return m || num(meOf(state).wage, 300); };
  const KITS = { classic: 'Classic, club colours', neon: 'Neon, impossible to miss', retro: 'Retro, like the old days', black: 'All black' };
  const COST = { boot: 0.5, kid: 0.35, kit: 0.5, fans: 0.4 };
  const price = (state, what) => Math.max(150, Math.round(salary(state) * COST[what] / 50) * 50);
  const nextEvent = state => openEvents(state).find(e => dayNum(e.startDate) >= dayNum(state.currentDate) && couldPlay(state, e)) || null;
  function youngster(state) {
    const now = three(state), seat = p => now.includes(p.id) ? 1 : 0;
    return mates(state).filter(p => num(p.age, 30) <= 22 && num(p.potential) - num(p.rating) >= 3).sort((a, b) => seat(a) - seat(b) || num(b.potential) - num(a.potential) || a.id - b.id)[0] || null;
  }
  function fundView(state, s) {
    const F = s.fund, today = dayNum(state.currentDate), bal = num(state.wallet && state.wallet.balance), next = nextEvent(state), kid = youngster(state);
    if (!clubOf(state)) return null;
    const days = next ? dayNum(next.startDate) - today : 999, ago = k => today - num(F[k + 'Day'], -999), lan = next && (next.kind === 'major' || next.kind === 'worlds');
    const item = (k, title, text, why, more) => Object.assign({ k, title, text, cost: price(state, k), money: money(price(state, k)), why: why || (bal < price(state, k) ? 'You can\'t pay for this right now.' : '') }, more);
    return {
      balance: money(bal), log: F.log.slice(-6).reverse(),
      items: [
        item('boot', 'Bootcamp for the team', next ? `A house, good internet and a week of practice before ${the(next.name)}. Everybody's form and mood go up.` : 'A week of practice together.', !next ? 'There is no tournament coming up.' : days > 45 ? 'Too early for the next tournament.' : ago('boot') < 30 ? 'You had one this month.' : ''),
        item('kid', kid ? `Coaching for ${kid.name}` : 'Coaching for a young player', kid ? `${kid.age} years old, rated ${kid.rating}, and can get a lot better. A month of private coaching.` : 'For somebody on the team who can still grow.', !kid ? 'Nobody on the team needs it right now.' : F.kid ? `${F.kid.name} is still being coached.` : ago('kid') < 45 ? 'Give it some time first.' : ''),
        item('kit', 'A new shirt for the shop', 'You pay for it and pick the look. If the fans like it, you get more back than you put in.', F.kit ? 'The last one is still in the shop.' : ago('kit') < 75 ? 'The last one is too fresh.' : '', { pick: KITS }),
        item('fans', 'A bus for the fans', lan ? `Free travel to ${the(next.name)}. You will hear them in the arena.` : 'Free travel to a Major or Worlds.', !lan || days > 60 ? 'Only shortly before a Major or Worlds.' : F.fansFor === next.id ? 'The bus is booked.' : '')
      ]
    };
  }
  function note(state, s, t) { s.fund.log.push({ date: state.currentDate, t }); s.fund.log = s.fund.log.slice(-12); }
  function fund(state, s, what, pick, env) {
    ensure(s);
    const v = fundView(state, s), it = v && v.items.find(x => x.k === what), F = s.fund, today = dayNum(state.currentDate), next = nextEvent(state), me = handleOf(state);
    if (!it) return { ok: false, error: 'You need a club for that.' };
    if (it.why) return { ok: false, error: it.why };
    if (what === 'kit' && !KITS[pick]) return { ok: false, error: 'Pick a look first.' };
    const kid = youngster(state);
    if (!env.applyFx(state, s, { money: -it.cost }, it.title).some(c => c.k === 'money' && c.d < 0)) return { ok: false, error: 'You can\'t pay for this right now.' };
    F[what + 'Day'] = today;
    if (what === 'boot') {
      for (const p of mates(state)) { warm(p, 1); cheer(p, 6); feel(state, s, p.id, 4); }
      warm(meOf(state), 0.6); cheer(meOf(state), 5);
      F.boot = { event: next.id, name: next.name };
      note(state, s, `A week in a house with the whole team before ${the(next.name)}.`);
      tell(state, s, 'manager', line(s, 'boot', ['You paid for the whole bootcamp yourself? I won\'t forget that. Let\'s make it count.', 'I\'ve had a lot of players. Not many put their own money into the team. Thank you.', 'The house is booked, the team is buzzing. That\'s down to you.'], {}, 'bt' + today));
    } else if (what === 'kid') {
      F.kid = { id: kid.id, name: kid.name, day: today, from: num(kid.rating) };
      feel(state, s, kid.id, 18); cheer(kid, 10);
      note(state, s, `${kid.name} gets a month of private coaching.`);
      tell(state, s, 'p' + kid.id, line(s, 'kid', ['Wait, you\'re paying for my coaching?? I don\'t know what to say. Thank you. I won\'t waste it.', 'They told me it was you. Nobody has ever done something like that for me.', 'First session was today and I learned more than in the whole last month. Thank you so much.'], {}, 'kd' + today));
    } else if (what === 'kit') {
      F.kit = { look: pick, day: today, cost: it.cost };
      note(state, s, `A new shirt for the shop: ${KITS[pick].toLowerCase()}.`);
      post(state, s, line(s, 'kitnew', ['new shirt and it was designed by {me}?? okay i\'m listening 👀', 'hold on, {me} paid for the new shirt themselves. take my money', '{me} did the new {c} shirt. {k}. thoughts?'], { me, c: (clubOf(state) || {}).abbrev || 'team', k: KITS[pick].toLowerCase() }, 'kn' + today), 'hype', env.rand);
    } else {
      F.fansFor = next.id; F.fansCost = it.cost;
      env.applyFx(state, s, { followersPct: 2 }, it.title);
      note(state, s, `The bus to ${the(next.name)} is paid for.`);
      post(state, s, line(s, 'bus', ['{me} is paying for the fan bus to {e}. i\'m actually crying. see you there 😭💙', 'free bus to {e} because of {me}. what a player, what a person', 'never been to one of these in my life. thanks to {me} i\'m going to {e} 🚌'], { me, e: the(next.name) }, 'bs' + today), 'respect', env.rand);
    }
    return { ok: true };
  }
  function fundStep(state, s, signals, env) {
    const F = s.fund, today = dayNum(state.currentDate), out = [];
    for (const g of signals) if (g.sig === 'eventDone' && F.boot && F.boot.event === g.eventId) {
      note(state, s, `The bootcamp before ${the(F.boot.name)}: ${g.champion ? 'you won it' : 'you finished ' + ord(num(g.place, 16))}.`);
      tell(state, s, 'manager', g.champion || num(g.place, 99) <= 4 ? line(s, 'bootgood', ['That bootcamp you paid for? Worth every cent. You could see it out there.', 'We played like a team this time. That week in the house did it.'], {}, 'bg' + today)
        : line(s, 'bootbad', ['The bootcamp didn\'t give us the result we wanted. The team is closer because of it, and that stays.', 'Not the finish you paid for, I know. I still think it helped.'], {}, 'bb' + today));
      F.boot = null;
    }
    if (F.boot) { const e = byId(state.events, F.boot.event); if (!e || e.stage !== 'done' && !couldPlay(state, e)) { note(state, s, `You didn't make it to ${the(F.boot.name)}. The week together still did everybody good.`); F.boot = null; } }
    // The fans you brought are there from the first day.
    if (F.fansFor != null) {
      const e = byId(state.events, F.fansFor);
      if (!e || e.stage === 'done') F.fansFor = null;
      else if (!couldPlay(state, e)) { F.fansFor = null; pay(state, num(F.fansCost), 'Fan bus cancelled'); note(state, s, `You didn't make it to ${the(e.name)}, so the bus was cancelled. You got ${money(num(F.fansCost))} back.`); }
      else if (today >= dayNum(e.startDate) && F.fansHeard !== e.id) {
        F.fansHeard = e.id;
        for (const p of starters(state).concat(meOf(state))) { warm(p, 0.6); cheer(p, 6); }
        note(state, s, `Your bus arrived at ${the(e.name)}. All three of you could hear them.`);
        toast(s, 'Your fans made it to the arena. Everybody plays with more energy.');
      }
    }
    if (F.kit && today - F.kit.day >= 14) {
      const k = F.kit, like = 0.55 + (hash('kit' + k.look + state.userTeamId + ':' + num(state.season, 1)) % 100) / 100 * 1.1 + clamp(Math.log10(Math.max(10, num(meOf(state).followers))) - 4, 0, 2) * 0.15;
      const back = Math.round(k.cost * like / 10) * 10, hit = like >= 1.05, me = handleOf(state);
      F.kit = null;
      pay(state, back, 'Your shirt');
      env.applyFx(state, s, { followersPct: hit ? 3 : 0.5 }, 'Your shirt');
      note(state, s, `The ${k.look === 'black' ? 'all black' : k.look} shirt brought in ${money(back)}. ${hit ? 'It sold out.' : 'Not a big seller.'}`);
      inbox(state, `Your shirt: ${money(back)}`, hit ? `The shirt you designed sold out in two weeks. You put in ${money(k.cost)} and got ${money(back)} back.` : `The shirt you designed didn't sell the way you hoped. You put in ${money(k.cost)} and got ${money(back)} back.`);
      post(state, s, line(s, hit ? 'kithit' : 'kitmiss', hit ? ['the new shirt is SOLD OUT?? it was up for two weeks', 'i have never seen so many people in one shirt. {me} cooked', 'got the {me} shirt today and i\'m not taking it off'] : ['the new shirt is on sale already. told you', 'i love {me} but that shirt is rough', 'saw one person wearing the new shirt. pretty sure it was a relative'], { me }, 'kr' + today), hit ? 'hype' : 'mock', env.rand);
    }
    if (F.kid) {
      const p = playerOf(state, F.kid.id), k = F.kid;
      if (!p || p.retired) F.kid = null;
      else if (today - k.day >= 28) {
        F.kid = null;
        if (num(p.rating) < num(p.potential, 99)) { p.rating = num(p.rating) + 1; if (Number.isFinite(p.ratingExact)) p.ratingExact += 1; }
        warm(p, 1);
        note(state, s, `${k.name} finished the coaching: ${k.from} then, ${p.rating} now.`);
        if (p.teamId === state.userTeamId) out.push({ sig: 'kidDone', who: p.name, whoId: p.id, from: k.from, to: num(p.rating), inThree: three(state).includes(p.id), v: hash('kdn' + today) % 100 });
      }
    }
    return out;
  }

  // =====================================================================
  // YOUR OWN EVENTS
  // =====================================================================
  const WHEN = { any: 'Some day soon', win: 'After a win', loss: 'After a loss', big: 'Before a big match', event: 'After a tournament' };
  const FX = {
    none: ['Nothing', {}], fansUp: ['More fans', { followersPct: 4 }], fansDown: ['Fewer fans', { followersPct: -3 }], moraleUp: ['Better mood', { morale: 5 }], moraleDown: ['Worse mood', { morale: -5 }],
    formUp: ['Better form', { form: 0.8 }], formDown: ['Worse form', { form: -0.8 }], moneyUp: ['Earn money', { moneyW: 0.6 }], moneyDown: ['Costs money', { moneyW: -0.6 }], matesUp: ['The team likes it', {}], matesDown: ['The team hates it', {}]
  };
  const short = (t, n) => Array.from(String(t || ''), ch => ch < ' ' && ch !== '\n' ? ' ' : ch).join('').trim().slice(0, n);
  function own(state, s, a) {
    ensure(s);
    const O = s.own;
    if (a.what === 'del') { O.list = O.list.filter(x => x.id !== Number(a.id)); return { ok: true }; }
    if (a.what === 'now') {
      const e = O.list.find(x => x.id === Number(a.id));
      if (!e) return { ok: false, error: 'That event is gone.' };
      if (s.queue.some(c => c.key === 'own_event')) return { ok: false, error: 'One of your events is already waiting for an answer.' };
      // Playing one again and again is fine, being paid for it again and again is not.
      const today = dayNum(state.currentDate), fun = today - num(e.paidDay, -99) < 30 || today - num(O.paidDay, -99) < 3;
      if (fun && e.choices.some(c => c.fx !== 'none')) toast(s, 'Just for fun this time: what it does doesn\'t count again so soon.');
      return { ok: true, signal: ownSignal(state, s, e, {}, fun) };
    }
    if (a.what !== 'add') return { ok: false };
    const text = short(a.text, 700), title = short(a.title, 70) || text.split(/[.!?\n]/)[0].slice(0, 60);
    const choices = (Array.isArray(a.choices) ? a.choices : []).slice(0, 4).map(c => ({ t: short(c && c.t, 90), then: short(c && c.then, 300), fx: FX[c && c.fx] ? c.fx : 'none' })).filter(c => c.t);
    if (!text) return { ok: false, error: 'Write what happens first.' };
    if (!choices.length) return { ok: false, error: 'Write at least one choice.' };
    const old = a.id != null && O.list.find(x => x.id === Number(a.id)); // you changed one you had already
    if (old) { Object.assign(old, { title, text, when: WHEN[a.when] ? a.when : 'any', again: !!a.again, choices, done: false }); return { ok: true }; }
    if (O.list.length >= 40) return { ok: false, error: 'That\'s 40 events. Delete one first.' };
    O.list.push({ id: O.next++, title, text, when: WHEN[a.when] ? a.when : 'any', again: !!a.again, choices, day: dayNum(state.currentDate), n: 0 });
    return { ok: true };
  }
  // Who you played last, for an event that names an opponent.
  function lastMet(state) {
    const mine = (state.fixtures || []).filter(f => f && f.played && f.duelId == null && f.wcId == null && (f.homeId === state.userTeamId || f.awayId === state.userTeamId)), f = mine[mine.length - 1];
    return f ? (teamOf(state, f.homeId === state.userTeamId ? f.awayId : f.homeId) || {}).name : '';
  }
  function ownSignal(state, s, e, g, fun) {
    const two = starters(state), v = { mate: (two[0] || {}).name || 'your team-mate', mate2: (two[1] || {}).name || 'your other team-mate', manager: bossName(state), club: (clubOf(state) || {}).name || 'your club', me: meOf(state).name, opponent: g.opp || s.lastOpp || lastMet(state) || 'Karmine Corp', rival: (s.rival && s.rival.name) || 'your rival' };
    const f = t => String(t || '').replace(/\{\s*(team[- ]?mate|mate2?|manager|club|me|opponent|rival)\s*\}/gi, (m, k) => v[k.toLowerCase().replace(/^team[- ]?mate$/, 'mate')] || m);
    return { sig: 'ownEvent', ownId: e.id, ownFun: !!fun, own: JSON.stringify({ title: f(e.title), text: f(e.text), choices: e.choices.map(c => ({ t: f(c.t), then: f(c.then), fx: fun ? 'none' : c.fx })) }) };
  }
  // A card was really made from a signal (the engine can leave one out when a day is full): only now it has happened.
  function shown(state, s, c) {
    if (c.laterId != null) s.later = (s.later || []).filter(x => x.id !== c.laterId);
    const e = c.sig === 'ownEvent' && s.own && s.own.list.find(x => x.id === c.ownId);
    if (!e) return;
    e.n++; e.lastDay = s.own.last = dayNum(state.currentDate);
    if (!c.ownFun) e.paidDay = s.own.paidDay = e.lastDay;
    if (!e.again) e.done = true;
  }
  function ownStep(state, s, signals, env) {
    const O = s.own, today = dayNum(state.currentDate);
    for (const g of signals) if (g.sig === 'series' && g.opp) s.lastOpp = g.opp;
    if (!O.list.length || today - num(O.last, -99) < 3 || s.queue.some(c => c.key === 'own_event')) return [];
    const ready = O.list.filter(e => !e.done && (!e.again || today - num(e.lastDay, -99) >= 30)), has = k => signals.find(g => g.sig === k);
    const pick = (when, g, p) => {
      const list = g ? ready.filter(e => e.when === when && (when !== 'any' || today - e.day >= 2)) : [];
      return list.length && env.rand() < p ? ownSignal(state, s, list[Math.floor(env.rand() * list.length) % list.length], g) : null;
    };
    const game = has('series'), day = has('day');
    const sig = pick('event', has('eventDone'), 0.9) || pick('big', has('bigMatch'), 0.8) || (game && pick(game.won ? 'win' : 'loss', game, 0.6)) || pick('any', day, 1 - Math.pow(0.8, Math.min(7, num(day && day.days, 1))));
    return sig ? [sig] : [];
  }

  // =====================================================================
  // AROUND THE TOURNAMENTS
  // =====================================================================
  const bigKind = e => e.kind === 'major' || e.kind === 'worlds';
  // Where you came in a tournament in goals, assists and saves.
  function leaders(state, eventId) {
    const by = {};
    for (const f of state.fixtures || []) {
      if (!f || f.eventId !== eventId || !f.played || f.duelId != null || f.wcId != null) continue;
      for (const g of f.games || []) for (const x of (g.homeLines || []).concat(g.awayLines || [])) if (x && x.id != null) { const r = by[x.id] ||= { goals: 0, assists: 0, saves: 0 }; r.goals += num(x.goals); r.assists += num(x.assists); r.saves += num(x.saves); }
    }
    const rank = k => { const mine = num((by[state.userPlayerId] || {})[k]); return { mine, place: 1 + Object.values(by).filter(r => r[k] > mine).length }; };
    return { goals: rank('goals'), assists: rank('assists'), saves: rank('saves'), n: Object.keys(by).length };
  }
  const AWARD = { goals: ['Top scorer', 'goals'], saves: ['Best defender', 'saves'], assists: ['Best playmaker', 'assists'] };
  // What you had already won before there was a cabinet: from your season reviews.
  function oldTrophies(state, s) {
    if (s.cabinetFrom) return;
    s.cabinetFrom = state.currentDate;
    const live = s.reviewLive && !(s.reviews || {})[s.reviewLive.season] ? [s.reviewLive] : [];
    for (const r of Object.values(s.reviews || {}).concat(live).sort((a, b) => num(a.season) - num(b.season))) for (const e of (r && r.events) || []) {
      if (!e || !e.played) continue;
      const more = { club: e.club || '', date: e.date, season: num(r.season, 1), big: e.big ? 1 : 0 };
      if (e.champion || num(e.place, 99) <= 2) put(s, Object.assign({ k: e.champion ? 'title' : 'final', name: e.name }, more));
      if (e.mvp) put(s, Object.assign({ k: 'award', name: 'Event MVP', at: e.name, value: '' }, more));
    }
  }
  const put = (s, entry) => { if (s.cabinet.some(x => x.k === entry.k && x.name === entry.name && x.at === entry.at && x.season === entry.season)) return; s.cabinet.push(entry); if (s.cabinet.length > 120) s.cabinet.splice(0, s.cabinet.length - 120); };
  // Before and during a Major or Worlds, a few of these; another mix each time. Opens are played from home.
  const BEFORE = ['showTravel', 'showPhoto', 'showScrim'], DURING = ['showFans', 'showMic', 'showDesk', 'showTech', 'showBreakfast', 'showLegend', 'showHome'], ONLINE = ['openCostream', 'openLag', 'openParty', 'openSmall', 'openLate'];
  // The ones you have seen least come first.
  const mix = (s, list, id) => { const n = s.showN ||= {}; return list.slice().sort((x, y) => num(n[x]) - num(n[y]) || hash(x + id) - hash(y + id)); };
  // Are you still in it? null: the next round is not drawn yet.
  function alive(state, e) {
    const mine = (e.slots || []).filter(x => x && (x.teamA === state.userTeamId || x.teamB === state.userTeamId));
    if (!mine.length || mine.some(x => x.winner == null)) return true;
    if (e.stage === 'done') return false;
    if (e.stage !== 'playoffs') return null;
    const last = mine.filter(x => x.stage !== 'group').pop();
    if (last && last.stage === 'upper') return null; // you are still in it after that one, win or lose
    return last ? (last.winner === state.userTeamId ? null : false) : (e.playoffSeeds || []).includes(state.userTeamId) ? null : false;
  }
  function showStep(state, s, signals) {
    const out = [], today = dayNum(state.currentDate), team = clubOf(state), me = meOf(state);
    if (!team) return out;
    const seen = s.shown ||= {}, fans = s.before ||= {}, two = starters(state);
    const base = e => ({ event: e.name, eventId: e.id, eventKind: e.kind, host: (e.visual && e.visual.host) || '', a: two[0] ? two[0].name : 'A team-mate', b: two[1] ? two[1].name : 'somebody', v: hash('sh' + e.id) % 100 });
    for (const g of signals) if (g.sig === 'eventSoon') {
      const e = byId(state.events, g.eventId);
      fans[g.eventId] = num(me.followers); // for the numbers afterwards
      if (Object.keys(fans).length > 12) delete fans[Object.keys(fans)[0]];
      if (!e) continue;
      const first = dayNum(e.startDate), plan = (day, sig) => { const n = s.showN ||= {}; n[sig] = num(n[sig]) + 1; s.later.push({ day, ev: e.id, sig: Object.assign(base(e), { sig, v: turn(s, sig) }) }); };
      if (bigKind(e)) { const d = mix(s, DURING, e.id); plan(today + 1, mix(s, BEFORE, e.id)[0]); plan(first, 'showWalkout'); plan(first + 1, d[0]); plan(first + 3, d[1]); }
      else if (hash('on' + e.id) % 100 < 55) plan(first, mix(s, ONLINE, e.id)[0]);
    }
    // The draw: which group you are in and who with.
    for (const e of state.events || []) {
      if (!e || !bigKind(e) || e.stage === 'done' || seen['draw' + e.id] || !inField(state, e) || !(e.groups || []).length) continue;
      seen['draw' + e.id] = today;
      const i = e.groups.findIndex(g => (g.seeds || []).includes(team.id));
      if (i < 0 || dayNum(e.startDate) - today < -1) continue;
      const others = e.groups[i].seeds.filter(id => id !== team.id).map(id => ({ n: (teamOf(state, id) || {}).name, r: strength(state, id) })).filter(x => x.n).sort((a, b) => b.r - a.r);
      if (others.length < 2) continue;
      const top = others.slice(0, 3), hard = top.filter(x => x.r > strength(state, team.id)).length;
      out.push(Object.assign(base(e), { sig: 'showDraw', group: String.fromCharCode(65 + i), t1: top[0].n, t2: top[1].n, t3: top[2] ? top[2].n : '', hard: hard >= 2 ? 'hard' : hard === 0 ? 'easy' : 'fair' }));
    }
    // The group stage is over: what you really did in it, and who is next.
    for (const e of state.events || []) {
      if (!e || !bigKind(e) || !(e.groups || []).length || !inField(state, e)) continue;
      const was = seen['st' + e.id];
      seen['st' + e.id] = e.stage;
      if (!was || was === e.stage || was === 'playoffs' || e.stage !== 'playoffs' || !(e.playoffSeeds || []).length) continue;
      const mine = (e.slots || []).filter(x => x && x.stage === 'group' && x.winner != null && (x.teamA === team.id || x.teamB === team.id)), w = mine.filter(x => x.winner === team.id).length;
      if (!mine.length) continue;
      const next = (e.slots || []).find(x => x && x.stage !== 'group' && x.winner == null && (x.teamA === team.id || x.teamB === team.id)), opp = next ? teamOf(state, next.teamA === team.id ? next.teamB : next.teamA) : null;
      out.push(Object.assign(base(e), { sig: 'showGroups', through: e.playoffSeeds.includes(team.id), w, l: mine.length - w, left: e.playoffSeeds.length, round: next ? next.stage : '', opp: opp ? opp.name : '' }));
    }
    for (const g of signals) if (g.sig === 'eventDone') eventOver(state, s, g, base, fans);
    awardsNight(state, s, seen, base);
    return out;
  }
  function eventOver(state, s, g, base, fans) {
    const e = byId(state.events, g.eventId), mine = goalsAt(state, g.eventId), me = meOf(state), side = sideIn(state, g.eventId), team = side.team, today = dayNum(state.currentDate);
    s.later = s.later.filter(x => x.ev !== g.eventId);
    if (!e || !mine.games) return;
    const place = g.champion ? 1 : num(g.place, 99), week = Math.max(150, side.team.id === state.userTeamId ? num(me.wage, 300) : num((s.clubPay || {})[side.team.id], num(me.wage, 300))), size = e.kind === 'worlds' ? 3 : e.kind === 'major' ? 2 : 1;
    // The club pays a bonus for a good finish.
    const bonus = Math.round(week * size * (place === 1 ? 1.5 : place === 2 ? 0.9 : place <= 4 ? 0.5 : 0) / 10) * 10;
    pay(state, bonus, `${ord(place)} at ${e.name}`);
    const led = leaders(state, g.eventId), won = g.mvpMe ? [['mvp', 'Event MVP', '']] : [];
    for (const k of ['goals', 'saves', 'assists']) if (led.n >= 12 && led[k].place === 1 && led[k].mine >= 4) won.push([k, AWARD[k][0], `${led[k].mine} ${AWARD[k][1]}`]);
    const prize = (state.ledger || []).filter(l => l && l.kind === 'prize' && l.date === state.currentDate && l.note === e.name).reduce((a, l) => Math.max(a, num(l.amount)), 0);
    const entry = more => Object.assign({ club: team.name, date: state.currentDate, season: num(state.season, 1), big: bigKind(e) ? 1 : 0 }, more);
    if (place <= 2) put(s, entry({ k: place === 1 ? 'title' : 'final', name: e.name, goals: mine.goals, saves: mine.saves }));
    for (const [, name, value] of won) put(s, entry({ k: 'award', name, at: e.name, value }));
    const bits = [`${team.name} finished ${ord(place)}.`, `You: ${mine.goals} ${mine.goals === 1 ? 'goal' : 'goals'}, ${mine.assists} ${mine.assists === 1 ? 'assist' : 'assists'} and ${mine.saves} ${mine.saves === 1 ? 'save' : 'saves'} in ${mine.games} ${mine.games === 1 ? 'game' : 'games'}.`];
    if (won.length) bits.push(`You won: ${won.map(x => x[1]).join(', ')}.`);
    if (prize) bits.push(`Your prize money: ${money(prize)}.`);
    if (bonus) bits.push(`Bonus from the club: ${money(bonus)}.`);
    const more = num(me.followers) - num(fans[e.id], num(me.followers));
    if (more > 50) bits.push(`New followers since it started: ${more.toLocaleString('en-GB')}.`);
    if (place <= 4 || won.length || bigKind(e)) inbox(state, `${e.name}: your numbers`, bits.join(' '));
    if (won.length) {
      const amount = Math.round(week * size * 0.8 / 10) * 10;
      s.later.push({ day: today + 2, sig: Object.assign(base(e), withSide(side), { sig: 'eventAward', award: won[0][1], value: won[0][2], more: won.slice(1).map(x => x[1]).join(' and '), pay: amount, payText: money(amount) }) });
    }
  }
  // The awards night, a few days after Worlds. Who is up for what comes from the season's real numbers.
  function awardsNight(state, s, seen, base) {
    const e = (state.events || []).find(x => x && x.kind === 'worlds'), season = num(state.season, 1), today = dayNum(state.currentDate), me = meOf(state), team = clubOf(state);
    if (!e || e.stage !== 'done' || seen.night === season) return;
    seen.night = season;
    if (today - dayNum(e.endDate) > 12) return;
    const list = (state.players || []).filter(p => p && !p.retired && p.season && num(p.season.games) >= (p.id === me.id ? 6 : 10)), per = (p, k) => num(p.season[k]) / Math.max(1, num(p.season.games));
    if (!list.some(p => p.id === me.id)) return;
    const score = p => per(p, 'goals') * 100 + per(p, 'assists') * 55 + per(p, 'saves') * 22 + num(p.season.wins) / Math.max(1, num(p.season.wins) + num(p.season.losses)) * 60 + num(p.rating) * 1.2;
    const rank = (f, among) => 1 + (among || list).filter(p => p.id !== me.id && f(p) > f(me)).length;
    const cats = [['Player of the Season', rank(score)], ['Striker of the Season', rank(p => num(p.season.goals))], ['Defender of the Season', rank(p => num(p.season.saves))]];
    if (num(me.age) <= 20) cats.push(['Young Player of the Season', rank(score, list.filter(p => num(p.age) <= 20))]);
    cats.push(['Fan Favourite', rank(p => num(p.followers))]);
    if (isCaptain(state, s)) cats.push(['Captain of the Season', 1 + (state.teams || []).filter(t => t && t.region === team.region && num((state.ranking || {})[t.id]) > num((state.ranking || {})[team.id])).length]);
    const up = cats.filter(x => x[1] <= 4), got = up.filter(x => x[1] === 1 || x[1] === 2 && hash('night' + x[0] + season) % 100 < 35);
    s.later.push({ day: today + 4, sig: { sig: 'awardsNight', sea: season, forClub: team.name, noms: up.map(x => x[0]).join(', '), n: up.length, won: got.map(x => x[0]).join('|'), nWon: got.length, v: hash('nt' + season) % 100, a: base(e).a, b: base(e).b } });
  }
  // Things planned for later come out one a day.
  function due(state, s) {
    const today = dayNum(state.currentDate);
    s.later = s.later.filter(x => x && x.sig && today - x.day < (x.ev == null ? 45 : 9) && (x.ev == null || (byId(state.events, x.ev) || { stage: 'done' }).stage !== 'done'));
    if (s.queue.length > 1) return [];
    // Nobody asks you to wear a microphone for your next series once you are out.
    const still = x => x.ev == null ? true : alive(state, byId(state.events, x.ev) || {});
    s.later = s.later.filter(x => x.day > today || still(x) !== false);
    // It stays on the list until its card has really been made (see shown).
    const x = s.later.filter(v => v.day <= today && still(v)).sort((a, b) => num(a.tries) - num(b.tries) || a.day - b.day)[0];
    if (!x) return [];
    x.id ||= s.laterId = num(s.laterId) + 1;
    x.tries = num(x.tries) + 1;
    return [Object.assign({}, x.sig, { laterId: x.id })];
  }

  // =====================================================================
  function step(state, s, signals, env) {
    ensure(s);
    const out = [];
    try { oldTrophies(state, s); } catch (e) { fail(e); }
    // What you earn at each club, for the bonus when a loan ends with its tournament.
    const user = meOf(state);
    if (user && user.teamId === state.userTeamId) (s.clubPay ||= {})[user.teamId] = num(user.wage, 300);
    try { tidyCards(state, s); } catch (e) { fail(e); }
    for (const part of [captainStep, wordStep, fundStep, showStep, ownStep]) { try { out.push(...part(state, s, signals, env).map(x => /^captain/.test(x.sig) ? Object.assign(x, { clubId: state.userTeamId }) : x)); } catch (e) { fail(e); } }
    if (signals.some(g => g.sig === 'day')) { try { out.push(...due(state, s)); } catch (e) { fail(e); } }
    return out;
  }
  // Your answer on one of the cards.
  function act(state, s, what, c) {
    ensure(s);
    const all = f => { for (const p of mates(state)) f(p); return true; };
    if (what === 'promise') return !!promise(state, s, c.pk, byId(state.events, Number(c.eventId)), c.pq, 'interview', Number(c.n));
    if (what === 'promise-next') {
      const e = openEvents(state).find(x => x.id !== Number(c.eventId) && x.kind !== 'lcq' && couldPlay(state, x) && dayNum(x.startDate) >= dayNum(state.currentDate));
      return !!(e && promise(state, s, c.kind, e, c.kind === 'goals' ? `Next one. I'll score ${c.n}.` : c.kind === 'top4' ? 'Top four next time. Watch.' : 'The next one is ours.', 'interview', Number(c.n)));
    }
    if (what === 'award') { pay(state, num(Number(c.pay)), `${c.award}, ${c.event}`); return true; }
    if (what === 'night-go') { s.later.push({ day: dayNum(state.currentDate) + 1, sig: { sig: 'awardsResult', sea: c.sea, forClub: c.forClub, won: c.won || '', nWon: Number(c.nWon) || 0, n: Number(c.n) || 0, a: c.a, b: c.b, v: c.v } }); return true; }
    if (what === 'night') { for (const name of String(c.won || '').split('|').filter(Boolean)) put(s, { k: 'season', name, club: c.forClub || (clubOf(state) || {}).name || '', date: state.currentDate, season: Number(c.sea) || num(state.season, 1), big: 1 }); return true; }
    if (what === 'kid-up') { const p = playerOf(state, Number(c.whoId)); if (p) { feel(state, s, p.id, 8); cheer(p, 6); warm(p, 0.5); } return !!p; }
    if (what === 'team-up') return all(p => { cheer(p, 4); feel(state, s, p.id, 3); });
    if (what === 'team-warm') { for (const p of starters(state)) warm(p, 0.5); return true; }
    if (what === 'team-down') return all(p => { cheer(p, -3); feel(state, s, p.id, -4); });
    if (what === 'own') { const by = c.code === 'matesUp' ? 1 : c.code === 'matesDown' ? -1 : 0; return !by || all(p => { feel(state, s, p.id, 7 * by); cheer(p, 4 * by); }); }
    return captainAct(state, s, what, c);
  }
  function view(state, s) {
    ensure(s);
    if (!clubOf(state)) return null;
    const c = s.capt, talks = c.talks.filter(t => t.won != null);
    return {
      captain: { on: isCaptain(state, s), since: c.since || null, old: c.old ? c.old.name : '', vice: c.vice || '', warned: !!c.warned, club: clubOf(state).name, needs: needs(state, s), talks: talks.length, talkWins: talks.filter(t => t.won).length },
      words: { open: s.words.open.map(w => ({ event: w.event, quote: w.quote, what: sayIt(w), date: w.date, now: w.kind === 'goals' ? `${goalsAt(state, w.eventId).goals} of ${w.n} so far` : '' })), done: s.words.done.slice(-4).reverse().map(w => ({ event: w.event, what: sayIt(w), ok: w.ok })), kept: s.words.kept, broken: s.words.broken },
      fund: fundView(state, s)
    };
  }
  return { step, act, view, shown, heard, fund, own, isCaptain, needs, talkText, fitOf, toughWorked, moodOf, ensure, leaders, WHEN, FX, KITS, weight: (state, s) => isCaptain(state, s) ? 10 : 0 };
}

if (typeof module !== 'undefined') module.exports = { createClub };
