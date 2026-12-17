'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the build-up to a big match, and what people say about it afterwards.
//  - Before a final, a knockout match on a big stage, or a match against your rival, someone you have beef with or your
//    old club: trash talk (or respect) on Socials, a message from your coach, and one question from the media.
//  - What you say comes back after the result: talk big and win, and people love it; talk big and lose, and they have
//    the receipts. Staying classy pays too, only quieter.
// Works for club matches, the 1v1 and 2v2 events and the World Cup. Group matches are known days ahead, knockout ones
// only on the day, so the talk starts as soon as the match is known and the rest comes on match day.
// Everything here is synchronous and runs on the career state.

function createBuildup(L) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const dayNum = iso => { const t = Date.parse(String(iso || '') + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) : 0; };
  const cap = t => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
  const byId = (list, id) => (Array.isArray(list) ? list : []).find(x => x && x.id === id) || null;
  const playerOf = (state, id) => { try { return L.playerById(state, id) || null; } catch { return byId(state.players, id); } };
  // A club, a 1v1 / 2v2 side or a national team.
  const sideOf = (state, id) => {
    let t = null;
    try { t = L.teamById(state, id); } catch { t = null; }
    return t || byId(state.teams, id) || byId(state.duels && state.duels.sides, id) || byId(state.intl && state.intl.nations, id);
  };
  // A sentence that ends in a name like "Atow." keeps one full stop.
  const dot = text => String(text).replace(/(^|[^.])\.\.(?!\.)/g, '$1.');
  // "the Boston Major", but "Open 3".
  const the = name => /^(open\b|the\b)/i.test(name) || /\d$/.test(name) && !/^RLCS/.test(name) ? name : 'the ' + name;
  const G = () => globalThis.__rlcStory || {};
  const fail = error => { G().lastError = String(error && error.stack || error); };

  const EARLY_DAYS = 5; // the talk starts this many days before, when the match is known by then
  const PRESS_GAP = { low: 12, normal: 4, high: 2 }; // days between two press questions (a final always gets one)
  const COACH_GAP = { low: 8, normal: 3, high: 1 };
  // Rounds where losing sends you home. (Losing in the upper bracket only drops you to the lower one.)
  const STAGE = { lower: 'lower bracket', quarter: 'quarter-final', semi: 'semi-final', final: 'final' };

  // ---------- which match, and why it is big ----------
  const isFinal = f => f.stage === 'final' || /(^|-)final$/i.test(String(f.slotId || ''));
  const scopeOf = f => f.duelId != null ? 'duel' : f.wcId != null ? 'nation' : 'club';
  // Your side in a match (null: not yours).
  function mySide(state, f) {
    const me = playerOf(state, state.userPlayerId);
    if (!me || !f) return null;
    if (scopeOf(f) === 'club') {
      if (f.mode != null && f.mode !== 'club' && f.mode !== '3v3') return null;
      return f.homeId === me.teamId ? f.homeId : f.awayId === me.teamId ? f.awayId : null;
    }
    for (const id of [f.homeId, f.awayId]) { const t = sideOf(state, id); if (t && (t.playerIds || []).includes(me.id)) return id; }
    return null;
  }
  function eventOf(state, f) {
    return (f.duelId != null ? byId(state.duels && state.duels.events, f.duelId) : f.wcId != null ? byId(state.intl && state.intl.cups, f.wcId) : byId(state.events, f.eventId)) || {};
  }
  const played = (f, id) => (f.games || []).some(g => (g.homeLines || []).concat(g.awayLines || []).some(l => l && l.id === id));

  // Every series you played against this side or (when given) this player, newest first: [{ date, id, won, us, them }].
  function meetings(state, oppId, playerId) {
    const out = [];
    for (const f of state.fixtures || []) {
      if (!f || !f.played || !played(f, state.userPlayerId)) continue;
      // Which side you were on is read from the line-ups: you may have played it for another club.
      const home = (f.games || []).some(g => (g.homeLines || []).some(l => l && l.id === state.userPlayerId));
      const other = home ? f.awayId : f.homeId;
      const theirs = playerId == null ? other === oppId : (f.games || []).some(g => ((home ? g.awayLines : g.homeLines) || []).some(l => l && l.id === playerId));
      if (!theirs) continue;
      const us = num(home ? f.homeWins : f.awayWins), them = num(home ? f.awayWins : f.homeWins);
      out.push({ date: f.date, id: f.id, won: us > them, us, them });
    }
    return out.sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id);
  }

  function next(state, s) {
    let f = null;
    for (const x of state.fixtures || []) {
      if (!x || x.played || mySide(state, x) == null) continue;
      if (!f || String(x.date).localeCompare(String(f.date)) < 0 || (x.date === f.date && x.id < f.id)) f = x;
    }
    if (!f) return null;
    const me = playerOf(state, state.userPlayerId) || {};
    const mineId = mySide(state, f), oppId = f.homeId === mineId ? f.awayId : f.homeId;
    const mine = sideOf(state, mineId) || {}, opp = sideOf(state, oppId);
    if (!opp || !opp.name) return null;
    const scope = scopeOf(f), ev = eventOf(state, f);
    const squad = (opp.playerIds || []).map(id => playerOf(state, id)).filter(p => p && !p.retired);
    const line = opp.lineup && opp.lineup.length ? opp.lineup : opp.playerIds || [];
    const star = squad.slice().sort((a, b) => line.includes(b.id) - line.includes(a.id) || num(b.rating) - num(a.rating))[0] || null;
    const rival = s.rival ? squad.find(p => p.id === s.rival.id) || null : null;
    const beef = squad.find(p => s.beefs && s.beefs[p.id]) || null;
    const oldClub = scope === 'club' && (s.clubs || []).some(c => c.left && c.id === oppId);
    const big = scope === 'nation' || /major|world/.test(String(ev.kind || '')) || /world championship/i.test(String(ev.name || ''));
    const final = isFinal(f);
    const knockout = !final && !!STAGE[f.stage] && (f.stage === 'semi' || big);
    // Your old club is a story once a season; after that it is just another match.
    const B = s.build || {}, key = num(state.season, 1) + ':' + oppId;
    const back = oldClub && (!!(B.cur && B.cur.id === f.id) || !(B.old || []).includes(key));
    const reason = final ? 'final' : rival ? 'rival' : beef ? 'beef' : knockout ? 'knockout' : back ? 'oldclub' : null;
    const who = rival || beef || star;
    const past = who ? meetings(state, oppId, who.id) : meetings(state, oppId);
    // Matches from earlier seasons are gone from the fixtures; the story remembers the head to head with your rival.
    const won = past.filter(m => m.won).length, lost = past.length - won;
    const name = ev.name || (scope === 'nation' ? 'World Cup' : 'event');
    return {
      id: f.id, mineId, date: f.date, days: dayNum(f.date) - dayNum(state.currentDate), scope, mode: num(f.mode) || 3, bestOf: num(f.bestOf, 5),
      stage: STAGE[f.stage] || (final ? 'final' : ''), final, big, event: name, theEvent: the(name),
      oppId, opp: opp.name, mine: (scope === 'club' ? mine.abbrev || mine.name : mine.name) || me.name || 'We', mineFull: mine.name || me.name || 'We',
      rival, beef, star, who, oldClub, reason, rank: final ? 3 : rival || beef || back || (knockout && big) ? 2 : knockout ? 1 : 0,
      last: past[0] || null, metW: rival ? Math.max(won, num(s.rival.w)) : won, metL: rival ? Math.max(lost, num(s.rival.l)) : lost,
      starting: scope !== 'club' || inThree(state, mine, me)
    };
  }

  // The Hub picks the three before every match; the team's saved line-up is only its first three players.
  function inThree(state, team, me) {
    try { return L.userLineup(state).includes(me.id); } catch { return !Array.isArray(team.lineup) || team.lineup.includes(me.id); }
  }

  // ---------- posts ----------
  function handleOf(state) {
    const me = playerOf(state, state.userPlayerId) || {};
    return (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || String(me.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me';
  }
  function poster(state, s, m, salt) {
    const mo = G().moments, V = G().voice, me = playerOf(state, state.userPlayerId);
    if (!mo || !mo.writer || !V || !me) return null;
    let k = 0;
    const r = () => { k++; return (hash(salt + ':' + k) % 100000) / 100000; };
    const w = mo.writer(state, me, r);
    const pron = String(state.pronoun || 'they');
    const vars = { me: '@' + handleOf(state), name: me.name, club: m.mine, opp: m.opp, stage: m.stage, event: m.event, bo: m.bestOf > 1 ? m.bestOf : null, trophy: m.final ? 'the trophy' : null,
      rival: m.rival ? m.rival.name : null, they: pron === 'he' || pron === 'she' ? pron : 'they', their: pron === 'he' ? 'his' : pron === 'she' ? 'her' : 'their' };
    const say = (kind, extra, who, as) => { try { return V.say(state, s, kind, Object.assign({}, vars, extra || {}), { r, who, as }); } catch (e) { fail(e); return null; } };
    const send = max => {
      const posts = w.posts.filter(p => p.text).slice(0, max);
      if (!posts.length) return 0;
      const n = mo.insert(state, posts, r, max);
      // They count towards the day's posts, so the match itself does not bury the feed on top of them.
      if (!s.postDay || s.postDay.date !== state.currentDate) s.postDay = { date: state.currentDate, n: 0 };
      s.postDay.n = num(s.postDay.n) + Math.floor(n / 2);
      return n;
    };
    return { w, say, r, send };
  }
  // Does this player talk before a match, or wish you luck?
  function mouth(s, p, m) {
    if (m.beef && m.beef.id === p.id) return 'trash';
    if (m.rival && m.rival.id === p.id) return s.rival.tone === 'respect' ? 'pre_respect' : 'trash';
    const P = G().people;
    let temper = 'chill';
    try { temper = P && P.traits ? P.traits({ kind: 'player', name: p.name }).temper : 'chill'; } catch { /* plain */ }
    return temper === 'cocky' || temper === 'intense' || temper === 'goofy' ? 'trash' : 'pre_respect';
  }
  // The talk before a match: the opponent first, then fans, doubters and the big accounts.
  function talk(state, s, b, m, max) {
    const o = poster(state, s, m, 'pre:' + m.id + ':' + state.currentDate);
    if (!o) return 0;
    if (m.who && b.by == null) {
      const tone = mouth(s, m.who, m);
      // From their side: the last score, and who won it.
      const kind = tone === 'trash' && m.last && o.r() < 0.5 ? (m.last.won ? 'trash_behind' : 'trash_lead') : tone;
      const text = o.say(kind, { last: m.last ? m.last.them + '-' + m.last.us : null }, m.who.name);
      if (text) {
        o.w.player(m.who, text, tone === 'trash' ? 'callout' : 'respect', { t: 'trash', who: m.who.id, fx: m.id, kind: tone });
        b.by = m.who.id; b.byName = m.who.name; b.tone = tone;
      }
    }
    const extra = [
      () => o.w.clip(o.say('pre_caster', null, null, 'clip'), null),
      () => o.w.fan(o.say('pre_fan'), 'hype', false, null),
      () => o.w.fan(o.say('pre_doubt'), 'callout', false, { t: 'doubt', fx: m.id })
    ];
    // Not always the same ones: which of them shows up first changes from match to match.
    const at = hash('extra:' + m.id + ':' + state.currentDate) % extra.length;
    for (let i = 0; i < extra.length && o.w.posts.length < max; i++) extra[(at + i) % extra.length]();
    const n = o.send(max);
    b.posts = num(b.posts) + n;
    return n;
  }

  // ---------- your coach (or the manager, when the club has no coach) ----------
  const COACH = {
    final: [
      m => `Final. ${m.opp}, best of ${m.bestOf}. First two minutes: simple touches, no heroes. The rest comes by itself. How are you feeling?`,
      m => `Last match of ${m.theEvent}, and you're in it. Nobody remembers who was nervous, only who played. What do you need from me today?`,
      m => `I won't give you a speech. You've done the work, ${m.opp} have too, and finals are won by whoever recovers from mistakes faster. Ready?`,
      () => `Phone away an hour before the final, water, ten minutes of free play, then we go. Anything on your mind?`
    ],
    rival: [
      m => `I know what ${m.who.name} means to you. Good - use it for the first challenge, then forget it. You play ${m.opp}, not a name. All good?`,
      m => `${m.who.name} again. Don't chase the duel. If you're marking a name tag, you're out of rotation. Deal?`,
      m => `Everyone will talk about you and ${m.who.name} today. Let them. Your job is the next touch. How's your head?`
    ],
    beef: [
      m => `I've seen what's going on with ${m.who.name} online. Keep it off the pitch, or better: put it in your first touch. All good?`,
      m => `${m.who.name} will try to get a reaction out of you today. The best reaction is a clean game. Can you do that?`,
      m => `Whatever was said online stays online. If you go looking for the bump on ${m.who.name}, we're a player down. Clear?`
    ],
    knockout: [
      m => `${cap(m.stage)} at ${m.theEvent}. Lose and we go home, so no cheap goals: back post first, then the fun part. Ready?`,
      m => `One ${m.bestOf === 1 ? 'match' : `series, best of ${m.bestOf}`}, ${m.opp}. Slow the first kickoff down, read them, then we turn it up. How are you feeling?`,
      () => `Knockout day. You can't win it in the first minute, but you can lose it there. Patience. What's your plan for the first game?`
    ],
    oldclub: [
      m => `${m.opp} today. I know you used to wear that shirt. No extra points for scoring against them - but I wouldn't complain. All good?`,
      m => `They know how you play over at ${m.opp}. So show them something they don't know. What have you got?`,
      () => `Old friends today. Say hello before, shake hands after, and nothing in between. Deal?`
    ],
    bench: [
      () => `You're starting on the bench for the final. I know that stings. Stay warm, watch their kickoffs, and be ready: finals turn fast.`,
      m => `Not in the first three for the final today. I need your eyes though: tell me what you see in ${m.opp}'s rotations. Can I count on you?`
    ],
    solo: [
      m => `Just you and ${m.opp} today. In 1v1 nobody covers for you: shadow, wait, punish. How do you want to start?`,
      m => `1v1 is a patience game. Let ${m.opp} make the mistake. Which one of you blinks first?`,
      () => `1v1 day. Boost first, ego second: every time you dive in, it's an open net. What's the plan?`
    ],
    pair: [
      m => `2v2 today, ${m.opp}. Twice the space, half the help. Talk the whole time and don't both go. Ready?`,
      () => `In 2v2 the second man wins it. Trust the pass, then be there. How's the chemistry today?`,
      m => `2v2 against ${m.opp}. One attacks, one reads, and nobody watches. How are the two of you feeling?`
    ]
  };
  // One true thing about this match, so the message is about this opponent and nobody else.
  function scout(m) {
    const out = [], p = m.who, ses = p && p.season;
    if (p && ses && num(ses.games) >= 10 && m.scope === 'club') {
      const g = num(ses.goals) / ses.games, v = num(ses.saves) / ses.games;
      if (g >= 0.9) out.push(`${p.name} is scoring ${g.toFixed(1)} a game this season, so shadow early and don't dive in.`);
      if (v >= 1.4) out.push(`${p.name} makes ${v.toFixed(1)} saves a game, so play for the second touch, not the first.`);
    }
    if (m.last) {
      const us = m.last.us + '-' + m.last.them, them = m.last.them + '-' + m.last.us, at = hash('last:' + m.id) % 4;
      out.push(m.last.won ? [`You beat them ${us} last time, so they'll come out fast.`, `Last time was ${us} to you. They've had time to think about it.`, `They still have that ${us} in their heads. Remind them early.`, `${us} last time. Same start, different finish from them, so stay awake.`][at]
        : [`It was ${them} to them last time. We know why, and we worked on it.`, `You owe them one for that ${them}.`, `Forget the ${them} from last time. We gave them half of those goals.`, `Last time they won ${them} on the counter. Two back, always.`][at]);
    }
    return out;
  }
  function coach(state, s, b, m) {
    const { people: P, staff: SF } = G();
    if (!P || !P.open || !SF) return false;
    const role = SF.who(state, 'coach') ? 'coach' : SF.who(state, 'manager') ? 'manager' : null;
    if (!role) return false;
    const me = playerOf(state, state.userPlayerId) || {};
    const set = !m.starting ? 'bench' : m.scope === 'duel' && m.reason === 'knockout' ? (m.mode === 1 ? 'solo' : 'pair') : m.reason;
    const lines = (COACH[set] || COACH.knockout).map(fn => { try { return fn(m); } catch { return null; } });
    const base = SF.fresh(s, 'b:coach:' + set, lines, 'coach:' + m.id);
    if (!base) return false;
    const facts = set === 'bench' ? [] : scout(m);
    const fact = facts.length ? facts[hash('fact:' + m.id) % facts.length] : '';
    // The fact goes before the closing question.
    const parts = base.split(/(?<=[.!?])\s+/);
    const text = dot(!fact ? base : /\?$/.test(base) && parts.length > 1 ? parts.slice(0, -1).concat(fact, parts[parts.length - 1]).join(' ') : base + ' ' + fact);
    const why = m.rival ? ` ${m.rival.name}, ${me.name}'s rival, plays for ${m.opp}.` : m.beef ? ` ${me.name} and ${m.beef.name} (${m.opp}) have been trading shots online.` : m.oldClub ? ` ${m.opp} is ${me.name}'s old club.` : '';
    const reason = `${m.mineFull} play ${m.opp} today${m.stage ? ` in the ${m.stage}` : ''} at ${m.theEvent}, ${m.bestOf === 1 ? 'one match' : `best of ${m.bestOf}`}.${why}${m.starting ? '' : ` ${me.name} is on the bench for it.`}${fact ? ' ' + fact : ''} ` +
      `Message ${me.name} before the match: settle them or fire them up, give one concrete piece of advice, and ask how they are.`;
    return P.open(state, s, { kind: role }, reason, text, { force: true });
  }

  // ---------- the media question ----------
  // Three ways to answer every question: bold (talk big), calm (respect the opponent), light (a joke).
  const PRESS = {
    final: [
      { q: m => `One match away from winning ${m.theEvent}. What do you say to everyone watching at home?`, bold: () => 'Clear a space on the shelf.', calm: m => `We respect ${m.opp}. We'll need our best game.`, light: () => 'Tell my old ranked duo I said hi.' },
      { q: m => `${m.opp} in the final. Who's the favourite?`, bold: () => 'We are. Simple as that.', calm: m => `${m.opp} earned their place, and so did we.`, light: () => 'Whoever slept more last night. So not me.' },
      { q: () => 'Finals do strange things to people. Are you nervous?', bold: () => 'They should be.', calm: () => 'A bit. It means it matters.', light: () => 'I\'ve had four coffees. Hard to tell.' },
      { q: m => `Describe this final against ${m.opp} in one line.`, bold: () => 'Our trophy, their bad day.', calm: () => 'Two good teams, one long evening.', light: () => 'Hopefully shorter than my warm-up.' }
    ],
    rival: [
      { q: m => `You and ${m.who.name} again. Is this personal?`, bold: () => 'Yes. And I\'m going to win it.', calm: m => `${m.who.name} makes me better. I'm looking forward to it.`, light: () => 'Only on days that end in Y.' },
      { q: m => m.metL > m.metW ? `${m.who.name} is ahead in your head to head, ${m.metL}-${m.metW}. What changes today?` : m.metW > m.metL ? `You lead ${m.who.name} ${m.metW}-${m.metL} in the head to head. Comfortable?` : `${m.who.name} is in form and on the other side today. What do you expect?`,
        bold: () => 'Today you\'ll see the difference.', calm: () => 'I\'ve done my homework. We\'ll see if it\'s enough.', light: () => 'New haircut. Game changer.' },
      { q: m => `If ${m.who.name} is watching this right now, what's the message?`, bold: () => 'Good luck. You\'ll need it.', calm: () => 'Let\'s give them a show.', light: () => 'Nice decal. Can I have the settings?' }
    ],
    beef: [
      { q: m => `You and ${m.who.name} haven't been shy online. Any regrets?`, bold: () => 'None. I\'ll say it again after the match.', calm: () => 'It got out of hand. Today it\'s only about the game.', light: () => 'My thumbs slipped. Several times.' },
      { q: m => `${m.who.name} is on the other side today. Who gets the last word?`, bold: () => 'The scoreboard. So, me.', calm: () => 'The better team. Hopefully us.', light: () => 'The server, probably.' },
      { q: m => `Will you shake hands with ${m.who.name} after this one?`, bold: () => 'If there\'s time between my interviews.', calm: () => 'Of course. Win or lose.', light: () => 'Fist bump. I\'m saving my hands.' }
    ],
    knockout: [
      { q: m => `${cap(m.stage)} at ${m.theEvent}. How far can ${m.mineFull} go?`, bold: () => 'All the way. Write it down.', calm: () => 'We take it one series at a time.', light: () => 'My hotel is booked until Sunday, so...' },
      { q: () => 'Win and you\'re through, lose and you\'re out. What\'s the mood?', bold: () => 'Hungry. Nobody here is packing.', calm: () => 'Focused. We know what\'s at stake.', light: () => 'Somebody forgot their mousepad, so: chaos.' },
      { q: m => `Plenty of people have ${m.opp} going through. Does that bother you?`, bold: () => 'Plenty of people will be wrong tonight.', calm: () => 'They\'ve earned that respect. So will we.', light: () => 'Even my barber picked them. We\'re not speaking.' }
    ],
    oldclub: [
      { q: m => `${m.opp}, your old club. What do you want to show them?`, bold: () => 'What they let go.', calm: () => 'That I learned a lot there. I\'m grateful.', light: () => 'That I still have the hoodie.' },
      { q: m => `If you score against ${m.opp}, do you celebrate?`, bold: () => 'When I score. And yes.', calm: () => 'No. I\'ve too much respect for them.', light: () => 'Quietly. In the car. Screaming.' }
    ]
  };
  // Which question: rotates, so one does not come back until all the others were asked.
  function pickQuestion(s, reason, id) {
    const list = PRESS[reason], used = (s.build.asked ||= {})[reason] ||= [];
    let free = list.map((x, i) => i).filter(i => !used.includes(i));
    if (!free.length) { const last = used[used.length - 1]; used.length = 0; free = list.map((x, i) => i).filter(i => i !== last); }
    const i = free[hash('q:' + id) % free.length];
    used.push(i);
    return list[i];
  }
  function question(s, m) {
    const q = pickQuestion(s, PRESS[m.reason] ? m.reason : 'knockout', m.id);
    const P = G().people, js = (P && P.JOURNALISTS) || [{ name: 'A reporter', outlet: 'The Boost Report' }];
    const j = js[hash('j:' + m.id) % js.length];
    return { sig: 'bigMatch', fixtureId: m.id, reason: m.reason, ask: dot(q.q(m)), bold: dot(q.bold(m)), calm: dot(q.calm(m)), light: dot(q.light(m)), reporter: j.name, outlet: j.outlet, v: hash('v:' + m.id) % 1000,
      opp: m.opp, oppStar: m.who ? m.who.name : '', stageName: m.stage, event: m.event, bestOf: m.bestOf, isFinal: m.final, mine: m.mineFull };
  }

  // Your answer: the outlet runs it, and it is remembered until the result is in.
  function answered(state, s, c, stance, quote) {
    const b = s.build && s.build.cur;
    if (!b || b.id !== c.fixtureId) return;
    b.stance = stance; b.quote = quote || null;
    const mo = G().moments;
    if (stance === 'none' || !mo || !mo.mediaPost) return;
    const me = playerOf(state, state.userPlayerId) || {};
    const heads = {
      bold: [`${me.name} fires a warning at ${c.opp}`, `No fear: ${me.name} talks big before ${c.opp}`, `${me.name} is not hiding before ${c.opp}`],
      calm: [`${me.name} keeps it classy before ${c.opp}`, `"Respect": ${me.name} on facing ${c.opp}`, `Calm before the storm: ${me.name} on ${c.opp}`],
      light: [`${me.name} looks relaxed before ${c.opp}`, `All smiles: ${me.name} jokes before ${c.opp}`, `${me.name} keeps it light before ${c.opp}`]
    }[stance] || [];
    if (heads.length) try { mo.mediaPost(state, s, { headline: heads[num(c.v) % heads.length], quote, outlet: c.outlet, tones: stance === 'bold' ? { callout: 1 } : {} }); } catch (e) { fail(e); }
  }
  // Your answer on Socials to the talk before the match.
  function replied(s, about, tone) {
    const b = s.build && s.build.cur;
    if (!b || !about || about.fx !== b.id) return false;
    if (tone === 'callout') b.talked = 1; else b.kind = 1;
    return true;
  }

  // ---------- afterwards ----------
  function after(state, s, b, applyFx) {
    let f = null;
    try { f = L.fixtureById(state, b.id); } catch { f = null; }
    f ||= byId(state.fixtures, b.id);
    if (!f) return 'gone';
    if (!f.played) return 'wait';
    const home = f.homeId === b.mineId, us = num(home ? f.homeWins : f.awayWins), them = num(home ? f.awayWins : f.homeWins);
    if ((!f.userPlayed && !played(f, state.userPlayerId)) || us === them) return 'done';
    const won = us > them, score = us + '-' + them;
    const bold = b.stance === 'bold' || !!b.talked, classy = !bold && (b.stance === 'calm' || !!b.kind);
    const o = poster(state, s, { mine: b.mine, opp: b.opp, stage: b.stage, event: b.event, bestOf: b.bestOf, final: b.final, rival: null }, 'post:' + b.id);
    if (o) {
      const who = b.by != null && b.tone === 'trash' ? playerOf(state, b.by) : null;
      if (who && won) o.w.player(who, o.say('post_eat', { score }, who.name), 'respect', null);
      else if (who) o.w.player(who, o.say('post_gloat', { score: them + '-' + us }, who.name), 'callout', { t: 'mock', who: who.id, won: false });
      const quote = b.stance === 'bold' && b.quote ? b.quote.replace(/[.!]+$/, '') : null;
      if (bold) o.w.fan(o.say(won ? 'receipts_good' : 'receipts_bad', { score, quote }), won ? 'hype' : 'callout', true, won ? null : { t: 'blame' });
      else if (classy && won) o.w.fan(o.say('classy_win', { score }), 'respect', false, null);
      o.send(2);
    }
    if (!bold && !classy) return 'done';
    const fx = bold ? (won ? { followersPct: b.final ? 8 : 5, morale: 3, form: 0.3 } : { pressure: 0.2, morale: -2, followersPct: 1 }) : won ? { trust: 2, morale: 1 } : { trust: 1 };
    const chips = applyFx(state, s, fx, 'Big match');
    const said = (b.stance === 'bold' || b.stance === 'calm') && b.quote ? `Before the match you told the media: "${b.quote}"`
      : bold ? `Before the match you answered ${b.byName || 'the doubters'} in public.` : `Before the match you kept it respectful with ${b.byName || b.opp}.`;
    const pick = list => list[hash('after:' + b.id) % list.length];
    const title = bold ? (won ? pick(['You backed it up', 'Said it, did it', 'Every word of it']) : pick(['The receipts are out', 'That quote did not age well', 'They saved the screenshot']))
      : won ? pick(['Class, and a win', 'Quiet before, loud after']) : pick(['Beaten, not embarrassed', 'A loss with your head up']);
    const outcome = bold
      ? (won ? `${score} against ${b.opp}. What you said is everywhere again, this time with the result under it.` : `${us}-${them} against ${b.opp}. What you said is everywhere again, and this time the result is under it.`)
      : won ? `${score} against ${b.opp}. No big words before, none needed after. The club liked how you handled it.` : `${score} against ${b.opp}. You lost the match, but nobody can throw your words back at you. The club noticed.`;
    s.log.unshift({ id: s.nextId++, key: 'big_match_after', cat: 'Big stage', kicker: b.final ? 'After the final' : 'After the big match', date: state.currentDate, done: state.currentDate,
      season: num(state.season, 1), title, body: [dot(said)], quote: null, choice: null, outcome: dot(outcome), chips, auto: false, arc: null });
    const mo = G().moments;
    if (mo && mo.toast) mo.toast(s, [title].concat(chips.filter(c => c.d).map(c => c.t)).join(' · '));
    return 'done';
  }

  // ---------- every update ----------
  // Returns signals for the story (the media question is a story card).
  function step(state, s, applyFx) {
    s.build ||= {};
    const B = s.build, out = [];
    B.seen ||= [];
    if (B.cur) {
      const r = after(state, s, B.cur, applyFx);
      if (r !== 'wait') {
        // A question about a match that has been played is no longer a question.
        s.queue = s.queue.filter(c => !(c.key === 'big_match_press' && c.ctx && c.ctx.fixtureId === B.cur.id));
        // A match further ahead that was already being talked about comes back once this one is done.
        B.cur = B.held || null;
        B.held = null;
      }
    }
    if (state.pendingMatch != null) return out; // you are playing
    const m = next(state, s);
    if (!m || !m.reason || m.days < 0 || m.days > EARLY_DAYS) return out;
    const freq = (s.settings && s.settings.freq) || 'normal', today = dayNum(state.currentDate);
    const known = !!B.cur && B.cur.id === m.id;
    if (!known) {
      if (B.seen.includes(m.id)) return out;
      if (freq === 'low' && !(m.final || m.rival)) return out;
      if (freq === 'normal' && m.rank < 2 && today - num(B.last, -99) < 3) return out;
      if (!m.starting && !(m.final && m.days <= 0)) return out; // on the bench: nobody is talking about you
      if (B.cur) B.held = B.cur;
      B.cur = { id: m.id, mineId: m.mineId, mine: m.mine, opp: m.opp, stage: m.stage, event: m.event, bestOf: m.bestOf, final: m.final, reason: m.reason };
      if (m.reason === 'oldclub') { (B.old ||= []).push(num(state.season, 1) + ':' + m.oppId); if (B.old.length > 12) B.old.shift(); }
      B.seen.push(m.id);
      if (B.seen.length > 30) B.seen.splice(0, B.seen.length - 30);
    }
    const b = B.cur, extra = { low: -1, normal: 0, high: 1 }[freq] || 0;
    // Days before: the talk starts.
    if (m.days > 0) {
      if (!known) { B.last = today; talk(state, s, b, m, Math.max(1, (m.final || m.rival ? 2 : 1) + extra)); }
      return out;
    }
    if (b.day) return out;
    // Match day.
    b.day = 1;
    B.last = today;
    if (m.starting) talk(state, s, b, m, Math.max(1, (b.by != null ? 1 : m.final || m.rival || m.beef ? 3 : 2) + extra));
    if ((m.final || today - num(B.lastCoach, -99) >= COACH_GAP[freq]) && coach(state, s, b, m)) B.lastCoach = today;
    if (m.starting && (m.final || today - num(B.lastPress, -99) >= PRESS_GAP[freq])) { out.push(question(s, m)); B.lastPress = today; }
    return out;
  }

  return { step, next, meetings, answered, replied, mySide, sideOf, eventOf, isFinal, scopeOf, played, STAGE, PRESS, COACH };
}

if (typeof module !== 'undefined') module.exports = { createBuildup };
