'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the people in your career, and talking to them.
//  - Everyone you deal with (teammates, opponents, pros, your manager, journalists) has a memory of you:
//    how they feel about you, what happened between you, and notes from your conversations.
//  - Direct messages: they message you when something happens, and you can message them. What you type
//    is read for its tone, and the tone has the same effects as picking that answer from a list.
//  - Replies are written by the local AI when it is installed (story-ai.js), in each person's own voice,
//    with their memory of you. Without it, the built-in replies are used.
// Everything here is synchronous and runs on the career state; the AI part is asked for separately.

function createPeople(L, staff) {
  // staff (story-staff.js) adds your club's coach and your agent as people you can talk to; without it, only the manager.
  const STAFF = new Set(['manager', 'coach', 'agent']);
  const HUB_THREADS = new Set(['manager', 'agent']); // conversations that live in the Hub's own chat
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const dayNum = iso => { const t = Date.parse(String(iso || '') + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) : 0; };
  const clean = (text, max = 400) => String(text == null ? '' : text).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const playerOf = (state, id) => { try { return L.playerById(state, id); } catch { return (state.players || []).find(p => p && p.id === id); } };
  const teamOf = (state, id) => { try { return L.teamById(state, id); } catch { return (state.teams || []).find(t => t && t.id === id); } };

  const TONES = ['respect', 'humble', 'joke', 'callout', 'neutral'];
  // The Hub's three answers on Socials: Classy (respect), Laugh it off (humble), Clap back (callout).
  const SOCIAL_TONE = { respect: 'respect', neutral: 'respect', humble: 'humble', joke: 'humble', callout: 'callout' };
  const TONE_WORD = { respect: 'respectful', humble: 'humble', joke: 'joking', callout: 'calling them out', neutral: 'neutral' };

  const TEMPERS = {
    chill: 'laid-back and friendly; hard to rattle, laughs most things off',
    cocky: 'confident and a little arrogant; loves banter and never lets a jab go unanswered',
    intense: 'competitive and serious; hates losing, takes criticism personally',
    goofy: 'playful and chaotic; jokes about everything, memes a lot',
    quiet: 'reserved and brief; says little, but means it',
    professional: 'polite and media-trained; measured, rarely shows emotion in public'
  };
  const STYLES = [
    'all lowercase, very little punctuation, short bursts',
    'short messages with the odd emoji',
    'proper sentences with normal capitals and punctuation',
    'casual and fast, some abbreviations (ngl, tbh, fr), caps when hyped'
  ];
  // Fictional media people (no real journalists).
  const JOURNALISTS = [
    { key: 'j:dani', name: 'Dani Brooks', outlet: 'The Boost Report', temper: 'professional', style: 2 },
    { key: 'j:mateo', name: 'Mateo Ruiz', outlet: 'Kickoff Weekly', temper: 'chill', style: 3 },
    { key: 'j:sam', name: 'Sam Okafor', outlet: 'RL Pulse', temper: 'intense', style: 2 }
  ];

  // ---------- storage ----------
  function ensure(s) {
    s.people ||= {};
    s.dms ||= {};
    s.talkJobs ||= [];
    s.talkRev = num(s.talkRev);
    s.talkSeq = num(s.talkSeq);
    s.talkDay ||= {};
    return s;
  }
  const bump = s => { s.talkRev = num(s.talkRev) + 1; };

  function keyOf(ref) {
    if (ref == null) return null;
    if (typeof ref === 'string') return ref;
    if (typeof ref === 'number') return 'p' + ref;
    if (ref.kind === 'manager' || ref.kind === 'coach' || ref.kind === 'agent') return ref.kind;
    if (ref.kind === 'journalist') return ref.key;
    if (ref.id != null) return 'p' + ref.id;
    return null;
  }

  // The person record. Created on first contact with a starting feeling that fits who they are to you.
  function person(state, s, ref) {
    ensure(s);
    const key = keyOf(ref);
    if (!key) return null;
    let p = s.people[key];
    const me = playerOf(state, state.userPlayerId) || {};
    if (key === 'manager') {
      const team = teamOf(state, me.teamId) || {};
      const m = team.manager || {};
      p ||= s.people[key] = { key, kind: 'manager', name: m.name || 'The manager', aff: 10, heat: 0, notes: [], met: state.currentDate };
      p.name = m.name || p.name;
      p.style = m.style || '';
      return p;
    }
    if (key === 'coach' || key === 'agent') {
      const w = staff && staff.who(state, key);
      if (!w) return p || null;
      p ||= s.people[key] = { key, kind: key, name: w.name, aff: key === 'coach' ? 20 : 15, heat: 0, notes: [], met: state.currentDate };
      // A new coach or agent is a new person: what the old one thought of you goes with them.
      if (p.name !== w.name) Object.assign(p, { name: w.name, aff: key === 'coach' ? 20 : 15, heat: 0, notes: [], met: state.currentDate });
      p.title = w.title; p.org = w.agency || w.club || '';
      return p;
    }
    if (key.startsWith('j:')) {
      const j = JOURNALISTS.find(x => x.key === key);
      if (!j) return null;
      p ||= s.people[key] = { key, kind: 'journalist', name: j.name, outlet: j.outlet, aff: 0, heat: 0, notes: [], met: state.currentDate };
      return p;
    }
    const id = Number(key.slice(1));
    const pl = playerOf(state, id);
    if (!pl || pl.isUser) return p || null;
    if (!p) {
      const mate = pl.teamId === me.teamId;
      p = s.people[key] = { key, kind: 'player', id, name: pl.name, aff: mate ? 15 : 0, heat: 0, notes: [], met: state.currentDate };
    }
    p.name = pl.name;
    return p;
  }

  function traits(p) {
    if (p.kind === 'journalist') {
      const j = JOURNALISTS.find(x => x.key === p.key) || JOURNALISTS[0];
      return { temper: j.temper, style: STYLES[j.style] };
    }
    if (p.kind === 'manager') return { temper: 'professional', style: STYLES[2] };
    if (p.kind === 'coach') return { temper: 'chill', style: STYLES[2] };
    if (p.kind === 'agent') return { temper: 'professional', style: STYLES[1] };
    const h = hash('traits:' + p.name);
    const tempers = Object.keys(TEMPERS);
    return { temper: tempers[h % tempers.length], style: STYLES[(h >>> 8) % STYLES.length] };
  }

  function mood(p) {
    const a = num(p.aff);
    if (num(p.heat) >= 2) return 'beef';
    if (a >= 60) return 'close';
    if (a >= 30) return 'friendly';
    if (a >= 8) return 'warm';
    if (a > -10) return 'neutral';
    if (a > -35) return 'cold';
    return 'hostile';
  }
  const MOOD_TEXT = {
    close: 'you are genuinely close; you trust them and enjoy talking to them',
    friendly: 'you get on well and like them',
    warm: 'you are on good terms',
    neutral: 'you do not know them that well yet; polite but neutral',
    cold: 'you are a bit annoyed with them',
    hostile: 'you really do not like them right now',
    beef: 'you have an open beef with them; you trade shots whenever you can'
  };

  function remember(p, date, text) {
    const t = clean(text, 140);
    if (!t) return;
    p.notes ||= [];
    if (p.notes.some(n => n.t.toLowerCase() === t.toLowerCase())) return;
    p.notes.unshift({ d: date, t });
    if (p.notes.length > 10) p.notes.length = 10;
  }

  function thread(s, key) {
    ensure(s);
    return s.dms[key] ||= { key, msgs: [], unread: 0, wait: 0, lastAt: null };
  }

  // Your manager's and your agent's conversations are the Hub's own chats; everyone else's is ours.
  function hubThread(state, key) {
    const cc = state.careerChat;
    return HUB_THREADS.has(key) && cc && cc.threads && cc.threads[key] && Array.isArray(cc.threads[key].messages) ? cc.threads[key] : null;
  }
  function messagesOf(state, s, key) {
    if (HUB_THREADS.has(key)) {
      const hub = hubThread(state, key);
      return hub ? hub.messages.filter(m => m.from !== 'note').map(m => ({ from: m.from === 'me' ? 'me' : 'them', text: m.text })) : [];
    }
    return thread(s, key).msgs;
  }

  function push(state, s, key, from, text, extra) {
    if (HUB_THREADS.has(key)) {
      const hub = hubThread(state, key);
      const p = s.people[key];
      if (!hub) return null;
      const msg = { from: from === 'me' ? 'me' : key === 'manager' ? 'manager' : 'them', text: clean(text, 600), date: state.currentDate };
      if (from !== 'me' && p) msg.name = p.name;
      hub.messages.push(msg);
      if (hub.messages.length > 80) hub.messages.splice(0, hub.messages.length - 80);
      if (from !== 'me') hub.unread = num(hub.unread) + 1;
      thread(s, key).lastAt = state.currentDate;
      bump(s);
      return msg;
    }
    const th = thread(s, key);
    const msg = Object.assign({ id: ++s.talkSeq, from, text: clean(text, 600), date: state.currentDate, at: Date.now() }, extra || {});
    th.msgs.push(msg);
    if (th.msgs.length > 60) th.msgs.splice(0, th.msgs.length - 60);
    th.lastAt = state.currentDate;
    if (from === 'them') th.unread = num(th.unread) + 1;
    bump(s);
    return msg;
  }

  // ---------- reading the tone of what you wrote (built-in) ----------
  const WORDS = {
    callout: ['trash', 'garbage', 'noob', 'bot', 'washed', 'cope', 'ratio', 'scoreboard', 'shut up', 'stfu', 'loser', 'clown', 'ez', 'easy win',
      'dog water', 'dogwater', 'idiot', 'sit down', 'cry', 'crying', 'mad', 'fraud', 'overrated', 'carried', 'boosted', 'hardstuck', 'bad',
      'worst', 'pathetic', 'cry about it', 'skill issue', 'get good', 'git gud', 'nobody asked', 'who asked', 'l bozo', 'bozo', 'irrelevant',
      'stay mad', 'seethe', 'diff', 'you suck', 'u suck', 'quit', 'uninstall', 'cooked', 'shut it', 'keep crying', 'better than you', 'owned'],
    humble: ['my bad', 'on me', 'my fault', 'lucky', 'sorry', 'team effort', 'owe', 'i messed', 'was bad', 'learn', 'improve', 'thanks to',
      'credit', 'all you', 'fair', 'you\'re right', 'youre right', 'i\'ll be better', 'ill be better', 'not my best', 'i choked', 'deserved',
      'humble', 'still learning', 'long way to go', 'just happy'],
    respect: ['gg', 'thanks', 'thank you', 'thx', 'ty', 'respect', 'well played', 'wp', 'appreciate', 'congrats', 'congratulations', 'nice',
      'good game', 'love', 'proud', 'legend', 'goat', 'king', 'class', 'well deserved', 'good luck', 'gl', 'glhf', 'hope you', 'big fan',
      '🙏', '🤝', '❤', 'great', 'amazing', 'sick', 'insane', 'clean'],
    joke: ['lol', 'lmao', 'lmfao', 'haha', 'hehe', 'xd', '😂', '🤣', '😭', '💀', '😅', 'jk', 'kidding', 'bro', 'imagine', 'dinner', 'buy me']
  };
  function hasWord(text, w) {
    if (/^[a-z' ]+$/.test(w)) return new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(text);
    return text.includes(w);
  }
  function readTone(text) {
    const t = ' ' + String(text || '').toLowerCase() + ' ';
    const score = { respect: 0, humble: 0, joke: 0, callout: 0 };
    for (const [tone, list] of Object.entries(WORDS)) for (const w of list) if (hasWord(t, w)) score[tone] += w.length > 4 ? 1.4 : 1;
    // "not bad", "no cap that was clean" etc.
    if (/\bnot (bad|trash|easy)\b/.test(t)) score.callout = Math.max(0, score.callout - 1.4);
    if (/!{2,}|\?{2,}/.test(t) && score.callout) score.callout += 0.5;
    const caps = String(text || '').replace(/[^A-Za-z]/g, '');
    if (caps.length >= 8 && caps === caps.toUpperCase() && score.callout) score.callout += 1;
    // Banter: a jab with laughter is a joke unless it is mostly insults.
    if (score.callout && score.joke && score.callout <= 1.4) { score.joke += 0.6; score.callout -= 0.6; }
    let best = 'neutral', top = 0.5;
    for (const tone of ['callout', 'humble', 'respect', 'joke']) if (score[tone] > top) { best = tone; top = score[tone]; }
    return best;
  }

  // ---------- what a tone does ----------
  // Direct messages: the person's feeling about you, plus what the Socials answers already do.
  function effects(state, s, p, tone, feeling, today) {
    const t = traits(p);
    const fx = {};
    let aff = { respect: 3, humble: 2, joke: 1, callout: -5, neutral: 1 }[tone] || 0;
    if (tone === 'joke') aff = ['chill', 'goofy', 'cocky'].includes(t.temper) ? 2 : t.temper === 'professional' ? 0 : 1;
    if (tone === 'callout' && t.temper === 'cocky') aff = -3; // they enjoy it a bit
    aff += clamp(Math.round(num(feeling)), -3, 3);
    // Being nice over and over the same day stops counting.
    const dk = p.key + ':' + today;
    s.talkDay[dk] = num(s.talkDay[dk]) + 1;
    for (const k of Object.keys(s.talkDay)) if (Number(k.split(':').pop()) < today - 3) delete s.talkDay[k];
    if (aff > 0 && s.talkDay[dk] > 3) aff = 0;
    const before = num(p.aff);
    p.aff = clamp(before + aff, -100, 100);
    const me = playerOf(state, state.userPlayerId) || {};
    const pl = p.kind === 'player' ? playerOf(state, p.id) : null;
    const mate = pl && pl.teamId === me.teamId;
    const out = { fx, affDelta: p.aff - before, note: null, signals: [] };
    if (p.kind === 'manager') {
      if (s.talkDay[dk] <= 2) fx.trust = { respect: 1, humble: 2, joke: 0, callout: -4, neutral: 0 }[tone] || 0;
      if (tone === 'joke' && p.style === 'experience') fx.trust = -1;
    } else if (p.kind === 'coach') {
      if ((tone === 'respect' || tone === 'humble') && s.talkDay[dk] <= 2) fx.morale = 1;
    } else if (p.kind === 'agent') {
      // Agents are paid to put up with you: only how they feel about you changes.
    } else if (p.kind === 'journalist') {
      if (tone === 'callout') { fx.followersPct = 3; fx.trust = -1; fx.pressure = 0.15; }
      else if (tone === 'humble') { fx.trust = 1; fx.followersPct = 0.5; }
      else if (tone === 'respect') fx.followersPct = 1;
      else if (tone === 'joke') fx.followersPct = 1.5;
    } else if (pl) {
      if (tone === 'callout') {
        if (mate) {
          try { L.adjustMorale(pl, -3, false); } catch { /* optional */ }
          if (p.aff < -20) { fx.trust = -1; fx.morale = -1; }
        } else {
          const heat = num(p.heat) + 1;
          p.heat = heat;
          s.beefs ||= {};
          const b = s.beefs[pl.id];
          s.beefs[pl.id] = { id: pl.id, name: pl.name, teamId: pl.teamId, since: b ? b.since : today, heat: Math.max(heat, b ? num(b.heat) + 1 : heat), last: today };
          if (!b) { out.signals.push({ sig: 'reply', kind: 'beef_start', whoName: pl.name, whoId: pl.id }); out.note = `Beef started with ${pl.name}`; }
          else out.note = `The beef with ${pl.name} is heating up`;
          if (s.beefs[pl.id].heat >= 3) out.makeRival = pl.id;
        }
      } else if (tone === 'respect' || tone === 'humble') {
        if (mate) {
          s.chem ||= {};
          s.chem[pl.id] = num(s.chem[pl.id]) + (out.affDelta > 0 ? 1 : 0);
          if (s.chem[pl.id] === 3 && !(s.flags || {})['bond' + pl.id]) {
            (s.flags ||= {})['bond' + pl.id] = today;
            out.signals.push({ sig: 'reply', kind: 'bond', whoName: pl.name, whoId: pl.id });
          }
          if (out.affDelta > 0) fx.morale = 1;
        }
        if (num(p.heat) > 0 && out.affDelta > 0) {
          p.heat = Math.max(0, num(p.heat) - 1);
          if (!p.heat && s.beefs && s.beefs[pl.id]) { delete s.beefs[pl.id]; out.note = `You squashed it with ${pl.name}`; }
        }
      }
    }
    return out;
  }

  // ---------- what people know: the facts they get ----------
  function relationOf(state, s, p) {
    const me = playerOf(state, state.userPlayerId) || {};
    if (p.kind === 'manager') return `${me.name || 'They'} is one of your players`;
    if (p.kind === 'coach') return `${me.name || 'They'} is one of the players you coach`;
    if (p.kind === 'agent') return `${me.name || 'They'} is your client; you take a cut of their wage`;
    if (p.kind === 'journalist') return `${me.name || 'They'} is a pro player you cover`;
    const pl = playerOf(state, p.id) || {};
    const bits = [];
    if (pl.teamId === me.teamId) bits.push('your teammate');
    else {
      const t = teamOf(state, pl.teamId);
      bits.push(t ? 'a pro on another team' : 'a pro');
    }
    // s.rival.w / .l are the user's wins and losses against this rival; this text is from the rival's side.
    if (s.rival && s.rival.id === p.id) bits.push(`your rival (in your meetings you have won ${num(s.rival.l)} and they have won ${num(s.rival.w)})`);
    if ((s.flags || {})['bond' + p.id]) bits.push('you have a real bond with them');
    if (p.duo) bits.push(`you have played ${p.duo} ranked games together as a duo`);
    return bits.join(', ');
  }

  function factsAbout(state, s) {
    const me = playerOf(state, state.userPlayerId) || {};
    const team = teamOf(state, me.teamId) || {};
    const out = [];
    const ses = me.season || {};
    out.push(`${me.name} plays for ${team.name || 'no club'}${me.age ? ', age ' + me.age : ''}; ${level(me.rating)}; ${Math.round(num(me.followers)).toLocaleString('en-GB')} followers.`);
    if (ses.games) out.push(`This season: ${num(ses.goals)} goals, ${num(ses.assists)} assists, ${num(ses.saves)} saves in ${num(ses.games)} games.`);
    try {
      const now = L.userLineup(state).slice(0, 3), name = id => (playerOf(state, id) || {}).name, rest = (team.playerIds || []).filter(id => !now.includes(id) && playerOf(state, id) && !playerOf(state, id).retired);
      if (now.length === 3) out.push(`${team.name} start with ${now.map(name).join(', ')}${rest.length ? `; on the bench: ${rest.map(name).join(', ')}` : ''}.`);
    } catch { /* no club */ }
    const c = s.counters || {};
    const CL = (globalThis.__rlcStory || {}).club;
    if (CL && CL.isCaptain(state, s)) out.push(`${me.name} is the captain of ${team.name || 'the team'}.`);
    const w = s.words && s.words.open && s.words.open[0];
    if (w && w.quote) out.push(`${me.name} said in public about ${w.event}: "${w.quote}"`);
    if (num(c.streak) >= 2) out.push(`${team.name || 'Their team'} have won ${c.streak} series in a row.`);
    if (num(c.streak) <= -2) out.push(`${team.name || 'Their team'} have lost ${-c.streak} series in a row.`);
    if (num(c.benchRun) >= 2) out.push(`${me.name} has been on the bench lately.`);
    const last = (s.log || [])[0];
    if (last && last.title) out.push(`Recent story: "${last.title}"${last.choice ? ` (${me.name} chose: ${last.choice})` : ''}.`);
    if (s.rankedNote) out.push(s.rankedNote);
    return out;
  }

  function recentSeries(state, p) {
    if (p.kind !== 'player') return [];
    const me = playerOf(state, state.userPlayerId) || {};
    const pl = playerOf(state, p.id) || {};
    const out = [];
    const list = (state.fixtures || []).filter(f => f && f.played && ((f.homeId === me.teamId && f.awayId === pl.teamId) || (f.awayId === me.teamId && f.homeId === pl.teamId)));
    list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    for (const f of list.slice(0, 2)) {
      const home = f.homeId === me.teamId;
      const a = num(home ? f.homeWins : f.awayWins), b = num(home ? f.awayWins : f.homeWins);
      out.push(`On ${f.date} ${me.name}'s team ${a > b ? 'beat' : 'lost to'} ${pl.teamId === me.teamId ? 'yours' : 'your team'} ${Math.max(a, b)}-${Math.min(a, b)}.`);
    }
    return out;
  }

  // ---------- the AI request for a conversation turn ----------
  const SCHEMA_REPLY = {
    type: 'object',
    properties: {
      tone: { type: 'string', enum: TONES },
      feeling: { type: 'integer', minimum: -3, maximum: 3 },
      reply: { type: 'string', minLength: 1, maxLength: 320 },
      remember: { type: 'string', maxLength: 140 }
    },
    required: ['tone', 'feeling', 'reply', 'remember']
  };
  const SCHEMA_INTERVIEW = {
    type: 'object',
    properties: Object.assign({}, SCHEMA_REPLY.properties, { headline: { type: 'string', maxLength: 110 } }),
    required: ['tone', 'feeling', 'reply', 'remember', 'headline']
  };
  // Built-in follow-up questions when there is no AI.
  const INTERVIEW_QS = [
    'How would you sum up your form right now?',
    'What\'s the mood like inside the team at the moment?',
    'Who\'s the toughest opponent you\'ve faced this season?',
    'Where do you see yourself at the end of the season?',
    'Anything you want to say to the people doubting you?'
  ];
  const SCHEMA_OPEN = {
    type: 'object',
    properties: { reply: { type: 'string', minLength: 1, maxLength: 320 } },
    required: ['reply']
  };
  const SCHEMA_SOCIAL = {
    type: 'object',
    properties: {
      tone: { type: 'string', enum: TONES },
      feeling: { type: 'integer', minimum: -3, maximum: 3 },
      answer: { type: 'boolean' },
      reply: { type: 'string', maxLength: 260 },
      remember: { type: 'string', maxLength: 140 },
      fit: { type: 'integer', minimum: 0, maximum: 3 }
    },
    required: ['tone', 'feeling', 'answer', 'reply', 'remember', 'fit']
  };

  // How good someone is, in words (never as a game number).
  function level(rating) {
    const r = num(rating);
    return r >= 88 ? 'one of the best players in the world' : r >= 80 ? 'a top-level pro' : r >= 72 ? 'a solid pro' : r >= 64 ? 'a decent pro, still proving themselves' : 'a young pro still learning';
  }
  function persona(state, s, p) {
    const me = playerOf(state, state.userPlayerId) || {};
    const t = traits(p);
    const lines = [];
    if (p.kind === 'manager') {
      const team = teamOf(state, me.teamId) || {};
      const style = { form: 'picks whoever is in form', youth: 'backs young players', experience: 'trusts experienced players', stars: 'builds around star players' }[p.style] || 'picks on merit';
      lines.push(`You are ${p.name}, manager of the Rocket League esports team ${team.name || ''}. You ${style}.`);
      lines.push(`Your trust in ${me.name} is ${Math.round(num(state.trust))}/100.`);
    } else if (p.kind === 'coach') {
      const team = teamOf(state, me.teamId) || {};
      lines.push(`You are ${p.name}, the coach of the Rocket League esports team ${team.name || ''}. You are calm and thoughtful, a performance and mindset coach: composure, routines, communication, rotation, review. You care about your players as people.`);
    } else if (p.kind === 'agent') {
      lines.push(`You are ${p.name} of ${p.org || 'a player agency'}, a Rocket League esports player agent. You are business-minded and upbeat: contracts, the transfer market, wages, sponsors and your client's image. You never promise deals that do not exist.`);
    } else if (p.kind === 'journalist') {
      lines.push(`You are ${p.name}, a Rocket League esports journalist for ${p.outlet}. You want good quotes and you follow up on vague answers.`);
    } else {
      const pl = playerOf(state, p.id) || {};
      const team = teamOf(state, pl.teamId) || {};
      const ses = pl.season || {};
      lines.push(`You are ${pl.name}, a ${pl.age || ''}-year-old professional Rocket League player${pl.nation ? ' from ' + pl.nation : ''}, playing for ${team.name || 'no team right now'}; ${level(pl.rating)}.`);
      if (ses.games) lines.push(`Your season so far: ${num(ses.goals)} goals, ${num(ses.assists)} assists in ${num(ses.games)} games.`);
    }
    if (p.kind === 'journalist') lines.push(`Personality: ${TEMPERS[t.temper]}. When a player says something spicy about OTHER players or teams, you love it: you dig for more, you never scold them. If they are rude to you personally, you stay professional.`);
    else lines.push(`Personality: ${TEMPERS[t.temper]}. When someone takes a shot at you: ${underFire(t, p.name, state.currentDate + ':' + Object.keys(s.dms || {}).length + ':' + num(s.talkSeq))}.`);
    lines.push(`Texting style: ${t.style}.`);
    lines.push(`Who ${me.name} is to you: ${relationOf(state, s, p) || 'someone in the scene'}. How you feel about them: ${MOOD_TEXT[mood(p)]}.`);
    const notes = (p.notes || []).slice(0, 8).map(n => `- (${n.d}) ${n.t}`);
    if (notes.length) lines.push('What you remember about them:\n' + notes.join('\n'));
    const facts = (STAFF.has(p.kind) && staff ? staff.factLines(staff.facts(state, s), p.kind) : factsAbout(state, s)).concat(recentSeries(state, p));
    if (facts.length) lines.push('Facts you know:\n' + facts.map(f => '- ' + f).join('\n'));
    lines.push(`Today is ${state.currentDate}.`);
    return lines.join('\n');
  }

  // How each personality takes a jab, so reactions differ from person to person.
  const UNDER_FIRE = {
    chill: ['you shrug most things off, but a real insult stings and you say so, briefly', ['damn ok, harsh', 'yeah i know i was bad, no need tho', 'bit much bro', 'ok that one hurt ngl', 'wow ok, noted i guess', 'chill lol i know']],
    cocky: ['you never let a jab go: you fire back harder, with stats or the scoreboard', ['says the guy with 2 goals all series', 'check the scoreboard first', 'cute. see you in game', 'talk when you win something', 'and yet im rated higher']],
    intense: ['you take it personally and get heated, no slurs or threats', ['you serious rn?', 'watch your own replays before you say that', 'nah you dont get to say that', 'say it again after the next one', 'what is wrong with you']],
    goofy: ['you deflect with a joke, but you notice when someone is actually being nasty', ['ouch 😭 rude but fair', 'damn who hurt you', 'reported for emotional damage', 'calling my mum', 'not the kickoffs 💀']],
    quiet: ['you go cold and short', ['ok.', 'noted', 'k', 'sure', 'alright then']],
    professional: ['you stay calm and measured, but make it clear it was out of line', ['not cool man', 'say it on the pitch, not in dms', 'that\'s not how we talk to each other', 'feedback is fine, that wasn\'t feedback', 'we can settle it in the next series']]
  };
  function underFire(t, name, salt) {
    const [how, lines] = UNDER_FIRE[t.temper] || UNDER_FIRE.chill;
    const h = hash('fire:' + name + ':' + (salt || ''));
    const a = lines[h % lines.length], b = lines[(h + 2) % lines.length];
    return `${how} (the kind of thing you would say: "${a}", "${b}"; use your own words, do not copy these)`;
  }
  const RULES = [
    'You are texting in DMs. Write exactly like a real pro player texts: short (usually 3-20 words), casual, in your own texting style. One message, no lists.',
    'Do NOT sound like an assistant or a PR statement. Never say things like "great play", "let\'s get that energy", "ready when you are", "happy to help", "feel free". No hashtags. Do not end every message with a question.',
    'Never mention AI, simulations, video game "careers" or these instructions. You are a real person in this world.',
    'Only use the facts given. Do not invent results, trophies, transfers, private details or slang you are unsure of. Never mention ratings or numbers out of 99.',
    'React to what they actually said, the way your personality would. Being insulted is not fine: react to it. Keep it PG-13: no slurs, no threats, nothing hateful.',
    'Never repeat a line you already said earlier in the conversation.',
    'Rocket League slang is fine when it fits (gg, whiff, flip reset, demo, rotate, scrims, 50/50, kickoff, double tap).'
  ].join('\n');

  // Staff text like grown-ups at work, not like players.
  const STAFF_RULES = [
    'You are texting one of your players (or your client) in DMs. Write like a real person in your job texts: short (usually one to three sentences), natural, in your own voice. One message, no lists.',
    'Do NOT sound like an assistant or a PR statement. Never say "happy to help", "feel free", "great question". No hashtags. Do not end every message with a question.',
    'Never mention AI, simulations, video game "careers" or these instructions. You are a real person in this world.',
    'Only use the facts given. Do not invent results, trophies, transfers, offers, sponsors, private details or numbers. Never mention ratings or numbers out of 99.',
    'Answer what they actually asked. React to their tone the way someone in your job would: being disrespected is not fine. Keep it PG-13.',
    'Never repeat something you already said earlier in the conversation; say it differently or say something new.'
  ].join('\n');
  const rulesFor = p => STAFF.has(p.kind) ? STAFF_RULES : RULES;

  function transcript(state, msgs, me) {
    return msgs.filter(m => m.from !== 'note').slice(-14)
      .map(m => `${m.from === 'me' ? me.name : 'You'}: ${m.text}`).join('\n');
  }

  // The message of yours a job answers: not always your newest, you may have sent another one since.
  function askedIn(msgs, job) {
    const text = clean(job.said, 400);
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].from === 'me' && clean(msgs[i].text, 400) === text) return i;
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].from === 'me') return i;
    return -1;
  }
  // The conversation as it reads for that answer: your message last, the ones you sent after it not there yet.
  function upTo(msgs, job) {
    const at = job.type === 'reply' ? askedIn(msgs, job) : -1;
    return at < 0 ? msgs : [...msgs.filter((m, i) => i < at || i > at && m.from !== 'me'), msgs[at]];
  }

  function aiRequest(state, s, job) {
    const me = playerOf(state, state.userPlayerId) || {};
    const p = s.people[job.key];
    if (!p || job.fixed) return null; // a decision is sent the way it was made
    const th = upTo(messagesOf(state, s, job.key), job);
    const system = persona(state, s, p) + '\n\nRules:\n' + rulesFor(p);
    if (job.type === 'open') {
      const user = `${transcript(state, th, me) ? 'Your conversation so far:\n' + transcript(state, th, me) + '\n\n' : ''}` +
        `Send ${me.name} a direct message now. Why: ${job.reason}\nReturn JSON: {"reply": your message}.`;
      return { system, user, schema: SCHEMA_OPEN, maxTokens: 140 };
    }
    const iv = job.key.startsWith('j:') && s.dms[job.key] && s.dms[job.key].interview;
    if (iv && !iv.done) {
      const last = num(iv.n) + 1 >= num(iv.of, 3);
      const user = `The interview so far (newest last):\n${transcript(state, th, me)}\n\n` +
        (last ? `That was their last answer. Thank them in one line and end the interview.\n` : `React to their answer in a few words, then ask your next question about: ${iv.topic}. One question only, and follow up if they dodged.\n`) +
        `Return JSON:\n"tone": how ${me.name}'s last answer comes across: "respect", "humble", "joke", "callout" (spicy, arrogant, takes shots at others) or "neutral".\n` +
        `"feeling": -3 to 3.\n"reply": your message.\n"remember": "" or a short note.\n` +
        `"headline": ${last ? 'the headline for your article, based on their most quotable answer (no quotes around it). If any answer took a shot at a player or team, the headline is about that.' : '""'}.`;
      return { system, user, schema: SCHEMA_INTERVIEW, maxTokens: 220 };
    }
    // A typed question to your staff: what a good answer would be, from the facts, so the AI answers it.
    const lastMine = [...th].reverse().find(m => m.from === 'me');
    const topic = staff && STAFF.has(p.kind) && lastMine ? staff.intent(p.kind, lastMine.text) : null;
    const guide = topic ? staff.answer(state, s, p.kind, topic, lastMine.text + ':' + num(s.talkSeq), true) : null;
    const user = `Your conversation with ${me.name} (newest last):\n${transcript(state, th, me)}\n\n` +
      (guide ? `${me.name}'s last message is a question: answer it directly and stay on it. The kind of thing you might say: "${guide}" - in your own words.\n` : '') +
      (job.fact ? `What is true right now: ${job.fact}\n` : '') +
      (p.kind === 'manager' ? `If it is about who plays, who is sold or who is signed: do not agree to anything or promise anything here. Say you will think about it, or ask what they mean exactly.\n` : '') +
      `Reply to ${me.name}'s last message. Return JSON:\n` +
      `"tone": how ${me.name}'s LAST message comes across to you: "respect" (kind, thankful, complimentary), "humble" (owning a mistake, modest, laughing at themselves), "joke" (friendly banter), "callout" (trash talk, insulting, arrogant, aggressive), or "neutral".\n` +
      `"feeling": how much that message changed how you feel about them, -3 to 3.\n` +
      `"reply": your reply.\n` +
      `"remember": one short note to yourself about ${me.name} from this exchange, in third person (e.g. "${me.name} promised to buy dinner if we win Saturday", "${me.name} called me trash after the loss"), or "" if nothing new.`;
    return { system, user, schema: SCHEMA_REPLY, maxTokens: 200 };
  }

  // ---------- built-in replies (no AI) ----------
  const FALLBACK = {
    respect: {
      chill: ['appreciate that fr', 'ayy thanks man 🤝', 'means a lot, cheers'], cocky: ['ofc 😤 but thanks', 'i know i know. ty tho', 'appreciate it. you\'re not bad yourself'],
      intense: ['thanks. still not happy with how we played', 'cheers. lot to work on still'], goofy: ['STOP you\'re gonna make me blush 😭', 'ok i\'m framing this message'],
      quiet: ['thanks', 'appreciate it'], professional: ['Thank you, I appreciate that.', 'Thanks, that means a lot.']
    },
    humble: {
      chill: ['nah don\'t stress it, happens to everyone', 'all good, next one'], cocky: ['at least you know it 😂', 'yeah that one was on you ngl. you\'ll bounce back'],
      intense: ['good. own it and fix it', 'respect for saying it. now fix it'], goofy: ['we\'ve all been there 💀 i once own-goaled in a final', 'it\'s ok i\'ll only bring it up every day 😂'],
      quiet: ['it happens', 'fair'], professional: ['Respect for owning it. Next one.', 'That\'s a good attitude to have.']
    },
    joke: {
      chill: ['😂😂 fair', 'lmao you\'re not wrong'], cocky: ['funny. scoreboard is funnier 😂', 'keep the jokes coming, i\'ll keep the goals coming'],
      intense: ['lol ok', 'very funny. see you in scrims'], goofy: ['💀💀💀', 'LMAOO i\'m stealing that'], quiet: ['lol', 'haha'],
      professional: ['Ha, good one.', 'Fair enough, ha.']
    },
    callout: {
      chill: ['damn ok 😂 relax', 'wow. ok then'], cocky: ['big talk. see you in the bracket 🍿', 'say that again after we play you', 'lol you wish'],
      intense: ['say that to my face next match', 'remember you said that'], goofy: ['who hurt you 😭', 'bro woke up and chose violence'],
      quiet: ['ok.', 'noted.'], professional: ['I\'ll let the results do the talking.', 'Not sure that was necessary, but okay.']
    },
    neutral: {
      chill: ['yeah for sure', 'sounds good'], cocky: ['yeah obviously', 'sure'], intense: ['ok', 'got it'], goofy: ['real', 'say less'],
      quiet: ['yeah', 'ok'], professional: ['Sounds good.', 'Understood.']
    }
  };
  const MANAGER_FALLBACK = {
    respect: ['Good. Keep that attitude.', 'Appreciated. Now show it in scrims.', 'Nice to hear. Even nicer to see on the pitch.', 'Thanks. Keep working the way you are.',
      'Good attitude. That gets you further than talent here.', 'I\'ll take that. Now go and earn the next one.', 'Noted, and appreciated.', 'Keep that energy for the next series.'],
    humble: ['That\'s what I want to hear. Own it, then fix it.', 'Good. Players who own their mistakes get better.', 'Honest. I respect that. Now fix it.',
      'Good - everyone has bad days. Don\'t make it two.', 'Fair. We look at it in the review and move on.', 'That\'s the right reaction. The wrong one is making excuses.'],
    joke: ['Ha. Save the jokes for after we win.', 'Funny. Now get back to the replays.', 'Very good. Laps for the comedian.', 'I\'ll laugh when we\'re top of the table.',
      'Ha. Keep it light, but keep it focused.', 'Good to see you smiling. Bring it into scrims.'],
    callout: ['Watch your tone. I pick the side, remember that.', 'Talk to me like that again and you\'ll be watching from the bench.', 'Careful. I don\'t forget conversations like this.',
      'You want to talk like that? Do it with results first.', 'I\'ll pretend I didn\'t read that. Once.', 'That attitude is exactly why you\'re not getting more minutes.'],
    neutral: ['Noted.', 'Okay. We\'ll talk in the review.', 'Got it.', 'Fine. Anything else, bring it to training.', 'Understood. Focus on the next series.', 'Alright. Let\'s keep moving.']
  };
  const COACH_FALLBACK = {
    respect: ['Thank you - that means a lot. Keep looking after yourself.', 'Appreciate it. You\'re putting the work in, it shows.', 'Thanks. Proud of how you\'re going about things.',
      'That\'s kind. Now let\'s keep the routine going.', 'Thank you 🙏 Same time tomorrow?'],
    humble: ['That\'s a healthy way to see it. Write it down and we\'ll look at it together.', 'Owning it is half the fix. The other half is the next session.',
      'Good. Be honest with yourself, but don\'t be harsh. There\'s a difference.', 'That\'s growth talking. Keep that mindset.', 'Fair. One thing at a time - we\'ll pick the first one tomorrow.'],
    joke: ['Ha! Good, you\'re relaxed. That\'s when you play your best.', '😄 Keep the mood like that before matches.', 'Ha. Laughing is underrated preparation.', 'Love it. Bring that into the next series.'],
    callout: ['I hear you\'re frustrated. Let\'s talk when it\'s cooled down a bit.', 'That\'s not really you talking, that\'s the result. Take a breath.',
      'Okay. I\'m not going anywhere - message me when you want to talk properly.', 'I get it. But talk to me like that and we lose an hour we could use working.'],
    neutral: ['Okay. Let me know how it goes.', 'Sounds good. Check in after your next series.', 'Got it. Rest well tonight.', 'Noted. Keep it simple this week.', 'Alright - one step at a time.']
  };
  const AGENT_FALLBACK = {
    respect: ['Always got your back 🤝', 'Appreciate it. We\'re a team.', 'That\'s what I\'m here for 💼', 'Thanks! Keep playing like this and my job is easy 😄', 'Cheers. Big things coming.'],
    humble: ['Head down, results up. That\'s how we get the next deal.', 'That attitude sells, trust me.', 'Good. Clubs love players who own it.', 'Fair enough. We keep building.'],
    joke: ['😂 Don\'t say that in an interview.', 'Ha! Love it. Off the record, obviously.', '😂 I\'ll put that in the next contract.', 'Haha. You\'re lucky I like you.'],
    callout: ['Easy. I work for you, not against you.', 'Let\'s keep this professional, yeah?', 'I\'ll pretend that was a bad day talking.', 'Shout at the other agents, not me 😅'],
    neutral: ['Got it 👍', 'Noted. I\'ll keep you posted.', 'On it.', 'Okay, leave it with me.', 'Understood. Speak soon.']
  };
  const JOURNALIST_FALLBACK = {
    respect: ['Thanks, that\'s a great answer. Quick follow-up: what\'s the next target?', 'Appreciate it. That\'ll make the piece.'],
    humble: ['Honest answer, appreciated. People will respect that.', 'That\'s refreshingly honest. Thank you.'],
    joke: ['Ha, I\'m printing that.', 'Love it. The readers will too.'],
    callout: ['Wow. You\'re sure you want that on the record?', 'That\'s going to make headlines. Bold.'],
    neutral: ['Got it, thanks.', 'Okay, noted. Thanks for your time.']
  };
  // The built-in reply. With the story state (s), it rotates through the lines so the same one does not come back soon.
  function fallbackReply(p, tone, seed, s) {
    const pool = p.kind === 'manager' ? MANAGER_FALLBACK[tone] : p.kind === 'coach' ? COACH_FALLBACK[tone] : p.kind === 'agent' ? AGENT_FALLBACK[tone]
      : p.kind === 'journalist' ? JOURNALIST_FALLBACK[tone] : (FALLBACK[tone] || FALLBACK.neutral)[traits(p).temper];
    const list = pool || FALLBACK.neutral.chill;
    if (s && staff) return staff.fresh(s, `f:${p.key}:${tone}`, list, seed) || list[0];
    return list[hash(seed) % list.length];
  }

  // ---------- conversations ----------
  // You send a message. It is stored now; their answer comes from a job (AI or built-in).
  function say(state, s, key, text) {
    ensure(s);
    const t = clean(text, 400);
    if (!t) return { ok: false, error: 'Say something first.' };
    const p = s.people[key] || person(state, s, key);
    if (!p) return { ok: false, error: 'Nobody to send that to.' };
    const th = thread(s, key);
    push(state, s, key, 'me', t);
    th.unread = 0;
    // Leave you on read: someone who really dislikes you, or a pro who has no idea who you are.
    const me = playerOf(state, state.userPlayerId) || {};
    const pl = p.kind === 'player' ? playerOf(state, p.id) : null;
    const stranger = pl && pl.teamId !== me.teamId && num(p.aff) <= 0 && !p.heat && th.msgs.filter(m => m.from === 'them').length === 0;
    const r = hash(t + ':' + th.msgs.length) % 100;
    if (num(p.aff) <= -50 && r < 60 || stranger && num(pl.followers) > num(me.followers) * 6 && r < 45) {
      th.seen = state.currentDate;
      const tone = readTone(t);
      const out = effects(state, s, p, tone, 0, dayNum(state.currentDate));
      return { ok: true, read: true, tone, out };
    }
    th.seen = null;
    th.wait = num(th.wait) + 1;
    s.talkJobs.push({ id: ++s.talkSeq, type: 'reply', key, said: t, at: Date.now() });
    bump(s);
    return { ok: true };
  }

  // How many of their messages in a row you have not answered yet.
  function unanswered(state, s, key) {
    const msgs = messagesOf(state, s, key);
    let n = 0;
    for (let i = msgs.length - 1; i >= 0 && msgs[i].from !== 'me'; i--) n++;
    return n;
  }
  // A message that is (nearly) one they sent recently: the AI repeating itself.
  const words = t => String(t || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  function repeats(state, s, key, text) {
    const a = words(text);
    if (!a.length) return false;
    const recent = messagesOf(state, s, key).filter(m => m.from !== 'me').slice(-6);
    return recent.some(m => {
      const b = words(m.text);
      if (!b.length) return false;
      const sa = new Set(a), sb = new Set(b);
      let both = 0; for (const w of sa) if (sb.has(w)) both++;
      return both / (sa.size + sb.size - both) >= 0.6 || a.join(' ') === b.join(' ');
    });
  }

  // Someone messages you first. reason: what made them message (for the AI); text: the built-in message.
  // Nobody keeps messaging you while you leave them on read: one unanswered message stops the next one
  // (two for something big, like a new club or a trophy).
  function open(state, s, ref, reason, text, opts = {}) {
    ensure(s);
    const p = person(state, s, ref);
    if (!p) return false;
    const today = dayNum(state.currentDate);
    const waiting = unanswered(state, s, p.key);
    if (waiting >= 2 || (waiting >= 1 && !opts.force && num(opts.gap, 5) !== 0)) return false;
    if (!opts.force) {
      if (num(p.lastOpen, -99) > today - num(opts.gap, 5)) return false;
      const todays = Object.values(s.people).filter(x => num(x.lastOpen, -99) === today).length;
      if (todays >= 2) return false;
      if (s.talkJobs.some(j => j.key === p.key)) return false;
    }
    p.lastOpen = today;
    const th = thread(s, p.key);
    th.wait = num(th.wait) + 1;
    s.talkJobs.push({ id: ++s.talkSeq, type: 'open', key: p.key, reason: clean(reason, 500), text: clean(text, 300), at: Date.now() });
    if (opts.note) remember(p, state.currentDate, opts.note);
    bump(s);
    return true;
  }

  // Finish a job with the AI's answer, or with the built-in one when result is null.
  function finish(state, s, job, result) {
    ensure(s);
    s.talkJobs = s.talkJobs.filter(j => j.id !== job.id);
    const p = s.people[job.key];
    const th = thread(s, job.key);
    th.wait = Math.max(0, num(th.wait) - 1);
    if (!p) { bump(s); return null; }
    const today = dayNum(state.currentDate);
    if (job.type === 'open') {
      let text = clean(result && result.reply, 320) || job.text;
      let ai = !!(result && result.reply);
      if (text && repeats(state, s, job.key, text)) { text = job.text && !repeats(state, s, job.key, job.text) ? job.text : ''; ai = false; }
      // An interview's first question is asked even when the same journalist asked it last time.
      if (!text && job.key.startsWith('j:') && s.dms[job.key] && s.dms[job.key].interview) { text = job.text; ai = false; }
      // An answer to something you asked is always sent.
      if (!text && job.ask) { text = job.text; ai = false; }
      if (!text) { bump(s); return null; } // nothing new to say: they don't send it
      push(state, s, job.key, 'them', text, { ai });
      p.lastTalk = state.currentDate;
      return { text };
    }
    const mine = HUB_THREADS.has(job.key) ? null : th.msgs[askedIn(th.msgs, job)];
    const said = mine ? mine.text : clean(job.said, 400);
    const tone = result && TONES.includes(result.tone) ? result.tone : readTone(said);
    const out = effects(state, s, p, tone, result ? result.feeling : 0, today);
    if (mine) mine.tone = tone;
    // Without the AI, a typed question to your staff gets a real answer when it is one they can answer.
    const asked = !(result && result.reply) && staff && STAFF.has(p.kind) ? staff.intent(p.kind, said) : null;
    const builtIn = salt => (asked && staff.answer(state, s, p.kind, asked, said + ':' + salt)) || fallbackReply(p, tone, said + ':' + p.key + ':' + salt, s);
    let text = clean(result && result.reply, 320) || builtIn(num(s.talkSeq));
    if (result && result.reply && repeats(state, s, job.key, text)) text = fallbackReply(p, tone, said + ':' + p.key + ':' + num(th.msgs.length), s);
    const ivt = job.key.startsWith('j:') && s.dms[job.key] && s.dms[job.key].interview;
    if (ivt && !ivt.done) {
      ivt.n = num(ivt.n) + 1;
      ivt.answers.push({ text: said, tone });
      if (ivt.n >= num(ivt.of, 3)) {
        ivt.done = true;
        if (!(result && result.reply)) text = 'That\'s everything, thanks for your time. Piece goes up later today.';
        // The most quotable answer: a spicy one first, then the longest.
        const quote = ivt.answers.slice().sort((a, b) => (b.tone === 'callout') - (a.tone === 'callout') || b.text.length - a.text.length)[0];
        const meName = (playerOf(state, state.userPlayerId) || {}).name || 'They';
        const tally = ivt.answers.reduce((m, a) => (m[a.tone] = num(m[a.tone]) + 1, m), {});
        const lead = tally.callout ? `${meName} doesn't hold back` : num(tally.humble) >= 2 ? `A grounded ${meName} opens up` : tally.joke ? `${meName} keeps it light` : `${meName} talks ${ivt.topic}`;
        out.publish = { headline: clean(result && result.headline, 110) || lead, quote: quote ? quote.text : '', outlet: p.outlet, name: p.name, key: p.key, tones: tally };
      } else if (!(result && result.reply)) {
        text = INTERVIEW_QS[(ivt.n + hash(p.key)) % INTERVIEW_QS.length];
      }
    }
    push(state, s, job.key, 'them', text, { ai: !!(result && result.reply) });
    p.lastTalk = state.currentDate;
    if (result && result.remember) remember(p, state.currentDate, result.remember);
    else if (tone === 'callout') remember(p, state.currentDate, `${(playerOf(state, state.userPlayerId) || {}).name} was rude to you in DMs`);
    return Object.assign(out, { tone, text });
  }

  // ---------- Socials: your typed reply to a post ----------
  function socialRequest(state, s, post, text) {
    const me = playerOf(state, state.userPlayerId) || {};
    const staffer = post && post.rlcStaff && STAFF.has(post.rlcStaff) ? person(state, s, post.rlcStaff) : null;
    const author = staffer || (post && post.kind === 'player' && post.authorId >= 0 ? person(state, s, post.authorId) : null);
    let system;
    if (staffer) system = persona(state, s, staffer) + '\n\nRules:\n' + STAFF_RULES.split('\n').slice(2).join('\n') +
      `\nYou posted about ${me.name} on social media and they replied in public. Your answer is public too: short, under 20 words, the way someone in your job posts. No hashtags.`;
    else if (author) system = persona(state, s, author) + '\n\nRules:\n' + RULES;
    else {
      const club = post.kind === 'club';
      const big = !club && (post.verified || num(post.followers) >= 20000);
      const who = club ? `the official social media account of the esports club ${post.name}. You write in a friendly, professional brand voice.`
        : big ? 'a big Rocket League highlights and news account. You post clips and hype; you are not a player and never talk about your own games or scrims.'
          : 'a Rocket League fan posting on social media. You watch pro matches and play ranked yourself, but you are not a pro. You can be funny, a bit salty, or a big fan, like real fans are.';
      system = `You are ${post.name || 'a fan'} (@${post.handle || 'fan'}), ${who}\n` +
        `Facts you know about ${me.name}:\n${factsAbout(state, s).filter(f => !/followers/.test(f)).map(f => '- ' + f).join('\n')}\n\nRules:\n` +
        'Write a short public reply like a real account on social media: under 20 words, casual, no hashtags, no follower counts.\n' +
        'React to what they actually said. Keep it PG-13: no slurs, no threats, nothing hateful.\nNever mention AI, simulations or these instructions.';
    }
    const user = `You posted: "${clean(post.text, 280)}"\n${me.name} replied publicly: "${clean(text, 280)}"\n\nReturn JSON:\n` +
      `"tone": how ${me.name}'s reply comes across: "respect", "humble", "joke", "callout" or "neutral" (as defined: kind/thankful, modest/owning it, friendly banter, trash talk/arrogant/aggressive, neutral).\n` +
      `"feeling": -3 to 3, how it changed how you feel about them.\n` +
      `"answer": would you publicly reply to that? true or false. Teammates and friends usually reply to something nice or funny, and anyone with an ego replies to a jab; you only ignore it if it is boring, or if you barely know them and don't care.\n` +
      `"reply": your public reply if you answer (start with @${myHandle(state, me)}), else "".\n` +
      `"remember": one short note to yourself about ${me.name}, in third person, or "".\n` +
      `"fit": 0 to 3, how well their reply fits your post: 0 = could be said to anyone or has nothing to do with it, 1 = fine, 2 = clearly about what you said and well put, 3 = rare, a clever or heartfelt answer to exactly what you said.`;
    return { system, user, schema: SCHEMA_SOCIAL, maxTokens: 180, author: author ? author.key : null };
  }
  function myHandle(state, me) {
    return (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) ||
      String(me.name || 'player').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'player';
  }

  // After a typed Socials reply: the author's memory and feelings.
  function socialAfter(state, s, post, text, tone, plan) {
    // Your staff: the tone itself is counted with the post's outcome (story-staff); here, what they made of the words.
    if (post && post.rlcStaff && STAFF.has(post.rlcStaff)) {
      const p = person(state, s, post.rlcStaff);
      if (!p) return null;
      const before = num(p.aff);
      p.aff = clamp(before + clamp(Math.round(num(plan && plan.feeling)), -3, 3), -100, 100);
      if (plan && plan.remember) remember(p, state.currentDate, plan.remember);
      bump(s);
      return { affDelta: p.aff - before };
    }
    if (!post || post.kind !== 'player' || !(post.authorId >= 0)) return null;
    const p = person(state, s, post.authorId);
    if (!p) return null;
    const before = num(p.aff);
    const t = traits(p);
    let d = { respect: 2, humble: 1, joke: 1, callout: -4, neutral: 0 }[tone] || 0;
    if (tone === 'callout' && t.temper === 'cocky') d = -2;
    d += clamp(Math.round(num(plan && plan.feeling)), -3, 3);
    p.aff = clamp(before + d, -100, 100);
    const me = playerOf(state, state.userPlayerId) || {};
    remember(p, state.currentDate, plan && plan.remember ? plan.remember : `${me.name} replied to your post: "${clean(text, 90)}"`);
    bump(s);
    return { affDelta: p.aff - before };
  }


  // ---------- who messages you, and why ----------
  // Called with the story's signals after the Hub's engine runs. rand() is the story's own random source.
  const DAY_MATE = ['you on tonight? 2s?', 'did you see the vod from yesterday lol', 'ordering food before scrims, want anything', 'my internet is dying again 💀', 'grinding 1s later if you want to warm up',
    'coach said scrims moved to 7', 'that rotation drill was actually useful ngl', 'you still on that new car or back to octane?', 'need a duo for ranked rn', 'bro i whiffed an open net in casual and someone clipped it'];
  const DAY_OTHER = ['scrims this week?', 'gg the other day btw', 'you see that flip reset goal from the weekend?', 'you playing the next open?', 'queue 2s sometime?', 'saw your clip, clean'];
  function triggers(state, s, signals, rand) {
    ensure(s);
    const me = playerOf(state, state.userPlayerId);
    if (!me) return 0;
    const team = teamOf(state, me.teamId) || {};
    const mates = (team.playerIds || []).map(id => playerOf(state, id)).filter(x => x && !x.isUser && !x.retired);
    const affOf = pl => { const p = s.people['p' + pl.id]; return p ? num(p.aff) : (pl.teamId === me.teamId ? 15 : 0); };
    const best = list => list.slice().sort((a, b) => affOf(b) - affOf(a))[0] || null;
    const friendsElsewhere = min => (state.players || []).filter(pl => pl && !pl.isUser && !pl.retired && pl.teamId !== me.teamId && pl.teamId >= 0 && s.people['p' + pl.id] && affOf(pl) >= min);
    const pick = list => list.length ? list[Math.floor(rand() * list.length)] : null;
    const t = pl => traits({ kind: 'player', name: pl.name }).temper;
    let n = 0;
    const msg = (pl, chance, reason, text, opts) => {
      if (!pl || rand() >= chance) return false;
      if (open(state, s, pl.id, reason, text, opts)) { n++; return true; }
      return false;
    };
    for (const g of signals) {
      if (g.sig === 'series') {
        const score = g.score;
        for (const b of Object.values(s.beefs || {})) {
          if (b.teamId !== g.oppId) continue;
          const pl = playerOf(state, b.id);
          if (!pl) continue;
          msg(pl, 0.6, g.won
            ? `Your team just LOST ${score} to ${me.name}'s team, and you have an open beef with ${me.name}. You are salty. Message them.`
            : `Your team just BEAT ${me.name}'s team ${score}, and you have an open beef with ${me.name}. Rub it in.`,
            g.won ? 'lucky. run it back and see what happens' : 'scoreboard 😂 told you');
        }
        if (!g.won && g.oppStarId != null && g.oppStarGoals >= 2) {
          const pl = playerOf(state, g.oppStarId);
          if (pl && !s.beefs?.[pl.id] && t(pl) === 'cocky') msg(pl, 0.2, `You scored ${g.oppStarGoals} goals as your team beat ${me.name}'s team ${score}. Send a cheeky message.`, 'gg 😉 better luck next time');
        }
        if (g.won && g.appeared && g.assists >= 2 && mates.length) {
          msg(pick(mates), 0.45, `Your team just beat ${g.opp} ${score} and ${me.name} set up ${g.assists} goals. Say thanks.`, 'those passes today 🤝');
        } else if (g.won && g.appeared && mates.length) {
          const did = [g.goals >= 2 && `scored ${g.goals}`, g.saves >= 3 && `made ${g.saves} saves`].filter(Boolean).join(' and ');
          msg(pick(mates), 0.35, `You and ${me.name} are team-mates. You just beat ${g.opp} ${score} together${did ? `, and ${me.name} ${did}` : ''}. You're in a good mood. Message them about the win.`,
            pick(['what a win 🔥 still buzzing', 'good game today, we were clean', 'that felt good. same again next one?', 'we might actually be good you know 😂', 'proud of us today 🤝', 'ok that was fun. food?']));
        }
        if (!g.won && g.appeared && g.goals === 0 && num(g.streak) <= -2) {
          const pl = best(mates.filter(m => affOf(m) >= 20));
          msg(pl, 0.35, `Your team lost again (${score} to ${g.opp}), ${-num(g.streak)} series in a row. ${me.name} did not score. Check in on them like a friend would.`, 'you good? we\'ll turn it around');
        }
        if (g.won && g.mvp) {
          msg(pick(friendsElsewhere(10)), 0.25, `${me.name} was MVP as their team beat ${g.opp} ${score}. You watched it. Message them about it.`, 'you were cooking today 🔥');
        }
      } else if (g.sig === 'role') {
        if (g.dropped) msg(best(mates.filter(m => affOf(m) >= 10)), 0.7, `${me.name} has just been dropped from the starting lineup by the manager. You are their teammate. Message them.`, 'that\'s rough man. you\'ll be back in, just keep grinding');
        if (g.recalled) msg(best(mates), 0.4, `${me.name} is back in the starting lineup. You are their teammate.`, 'welcome back to the starting 3 😤');
      } else if (g.sig === 'move' && g.loan) {
        // A loan: the ones you join, and the ones you leave behind for a while.
        if (g.back) msg(pick(mates), 0.8, `${me.name} is back at your team, ${team.name}, after a loan at ${g.oldClub}. You are their teammate. Welcome them back, teasing a bit.`, 'look who remembered where home is 👀 good to have you back', { gap: 0 });
        else {
          msg(pick(mates), 0.9, `${me.name} just joined your team, ${team.name}, on loan from ${g.oldClub}. Welcome them like a real new teammate would.`, `welcome to ${team.abbrev || team.name || 'the team'}! loan or not, scrims are at 6`, { gap: 0 });
          const home = (state.players || []).filter(pl => pl && !pl.isUser && (teamOf(state, pl.teamId) || {}).name === g.oldClub && affOf(pl) >= 10);
          msg(best(home), 0.6, `${me.name}, your teammate at ${g.oldClub}, has gone to ${g.newClub} on loan until ${g.untilText}. You get on well. Wish them luck and tell them to come back better.`, 'go cook over there. then come home', { gap: 0 });
        }
      } else if (g.sig === 'move') {
        msg(pick(mates), 0.9, `${me.name} just joined your team, ${team.name}. Welcome them like a real new teammate would.`, `welcome to ${team.abbrev || team.name || 'the team'}! scrims at 6 tomorrow`, { gap: 0 });
        const old = (s.people ? Object.values(s.people) : []).filter(p => p.kind === 'player').map(p => playerOf(state, p.id))
          .filter(pl => pl && pl.teamId !== me.teamId && affOf(pl) >= 20 && (s.clubs || []).some(c => c.left && c.id === pl.teamId));
        msg(best(old), 0.8, `${me.name} just left your team for ${g.newClub}. You were teammates and got on well. Say goodbye.`, 'gonna miss playing with you. go win something');
      } else if (g.sig === 'offer') {
        if (rand() < 0.35) {
          const j = JOURNALISTS[Math.floor(rand() * JOURNALISTS.length)];
          if (open(state, s, { kind: 'journalist', key: j.key }, `You heard ${g.offerClub} have made an offer for ${me.name}. Ask them, politely but directly, whether they are leaving ${team.name}.`, `Hi ${me.name}, ${j.name} from ${j.outlet}. Hearing ${g.offerClub} have made an offer. Anything you can tell me?`)) n++;
        }
        const theirs = (state.players || []).filter(pl => pl && !pl.isUser && (teamOf(state, pl.teamId) || {}).name === g.offerClub && affOf(pl) >= 0);
        msg(pick(theirs), 0.25, `Your team, ${g.offerClub}, has made an offer to sign ${me.name}. You would like them to join. Message them (keep it casual, you can't promise anything).`, 'heard the news 👀 would be sick to have you here');
      } else if (g.sig === 'eventDone' && g.champion) {
        msg(pick(mates), 0.7, `Your team (with ${me.name}) just WON ${g.event}. You are buzzing.`, 'WE ACTUALLY DID IT 🏆🏆', { gap: 0 });
        msg(pick(friendsElsewhere(10)), 0.5, `${me.name}'s team just won ${g.event}. Congratulate them.`, `congrats on ${g.event}, deserved 🏆`, { gap: 0 });
      } else if (g.sig === 'bigMatch' && g.isFinal) {
        msg(best(mates), 0.6, `You and ${me.name} are team-mates at ${team.name}. ${g.mine} play ${g.opp} in the final of ${g.event} today. You are buzzing and a bit nervous. Message ${me.name} before it.`, 'can\'t sit still. final day. let\'s go get it', { gap: 0 });
        msg(pick(friendsElsewhere(20)), 0.35, `${me.name} plays the final of ${g.event} against ${g.opp} today. You are a friend from another team. Wish them luck.`, 'watching the final today. go win it', { gap: 1 });
      } else if (g.sig === 'eventSoon' && g.bigStage) {
        msg(pick(friendsElsewhere(30)), 0.3, `${me.name}'s team is about to play ${g.event}. Wish them luck as a friend.`, `good luck at ${g.event}, go get it`);
      } else if (g.sig === 'reply' && g.kind === 'beef_start' && g.whoId != null) {
        const pl = playerOf(state, g.whoId);
        msg(pl, 0.45, `${me.name} just clapped back at you publicly on social media and a beef has started. Slide into their DMs about it.`, 'you really want to do this in public? ok 😂');
      } else if (g.sig === 'reply' && g.kind === 'bond' && g.whoId != null) {
        msg(playerOf(state, g.whoId), 0.8, `You and ${me.name} (teammates) have been hyping each other up a lot lately. You feel like you have real chemistry. Tell them.`, 'ngl we have something going on the pitch rn');
      } else if (g.sig === 'moment' && g.kind === 'highlight') {
        const fans = friendsElsewhere(20).concat((state.players || []).filter(pl => pl && !pl.isUser && pl.nation && pl.nation === me.nation && pl.teamId !== me.teamId));
        msg(pick(fans), 0.25, `${me.name} just scored with a ${g.what} in a pro match and the clip is everywhere. React to it.`, `that ${g.what} was disgusting 😭`);
      } else if (g.sig === 'rlrun' && g.kind === 'drought') {
        msg(best(mates.filter(m => affOf(m) >= 15)), 0.5, `${me.name} has not scored in ${g.n} matches. Encourage them, as a teammate who knows how that feels.`, 'goals will come, you\'re creating loads');
      } else if (g.sig === 'ranked') {
        if (g.kind === 'promoted' && g.big) msg(pick(mates.concat(friendsElsewhere(25))), 0.4, `You saw that ${me.name} just reached ${g.rank} in ${g.mode} ranked. React like a friend would.`, `${g.rank} in ${g.mode.toLowerCase()} 👀 duo soon?`);
        if (g.kind === 'demoted') {
          const enemy = Object.values(s.beefs || {}).map(b => playerOf(state, b.id)).filter(Boolean)[0];
          msg(enemy, 0.5, `You noticed ${me.name}, who you have a beef with, just deranked to ${g.rank} in ${g.mode} ranked. Mock them a little.`, `${g.rank} 😂 derank arc`);
        }
        if (g.kind === 'pro' && g.proId != null) {
          const pl = playerOf(state, g.proId);
          const score = `${g.us}-${g.them}`, lobby = g.rank ? `a ${g.rank} ${g.mode} lobby` : `ranked ${g.mode}`;
          if (g.side === 'opp' && g.won) {
            msg(pl, 0.55, `You are a pro. You just lost ${g.them}-${g.us} to ${me.name} in ${lobby}${g.forfeit ? ' and your team forfeited' : ''}. React in DMs, in character: impressed, salty, or competitive, depending on who you are.`,
              g.forfeit ? 'we ff\'d and im still mad about it. gg' : t(pl) === 'cocky' ? 'you got lucky in that ranked game. run it back' : 'gg. who are you?? 😭', { gap: 2 });
          } else if (g.side === 'opp') {
            msg(pl, 0.3, `You are a pro. You just beat ${me.name} ${g.them}-${g.us} in ${lobby}. Message them, in character: a friendly gg, or a little gloating if that is who you are.`,
              t(pl) === 'cocky' ? 'ranked is not your career huh 😂 gg' : 'gg, good game 🙂', { gap: 2 });
          } else if (g.won) {
            msg(pl, 0.35, `You are a pro. You were randomly teamed with ${me.name} in ${lobby} and won ${score}. Message them: they played well with you.`, 'gg! you were cracked in that one. we should duo', { gap: 2 });
          }
        }
        if (g.kind === 'duo' && g.partnerId != null) {
          const pl = playerOf(state, g.partnerId);
          msg(pl, 0.6, `You just played ${g.games} ranked ${g.mode} games as a duo with ${me.name}: ${g.wins} wins, ${g.games - g.wins} losses${g.rank ? ', they are now ' + g.rank : ''}. Message them after the session.`,
            g.wins * 2 >= g.games ? 'good session that. again tomorrow?' : 'rough session lol. we go again', { gap: 1 });
        }
      } else if (g.sig === 'day') {
        // Now and then, someone you know just messages you.
        if (rand() < 0.13 * Math.min(4, num(g.days, 1))) {
          const pool = friendsElsewhere(20).concat(mates.filter(m => affOf(m) >= 5), mates.filter(m => affOf(m) >= 30));
          const pl = pick(pool);
          if (pl) {
            const mate = pl.teamId === me.teamId;
            msg(pl, 1, mate ? `It is a normal day. You are ${me.name}'s teammate and friend. Message them about something normal: queueing ranked tonight, a scrim, something funny from practice, food.`
              : `It is a normal day. You know ${me.name} from the scene and get on well. Message them about something normal: scrims this week, ranked, a recent match you watched, a meme.`,
              pick(mate ? DAY_MATE : DAY_OTHER));
          }
        }
      }
    }
    return n;
  }

  // ---------- for the window ----------
  function view(state, s) {
    ensure(s);
    const me = playerOf(state, state.userPlayerId) || {};
    const rows = [];
    for (const th of Object.values(s.dms)) {
      const p = s.people[th.key];
      if (!p || HUB_THREADS.has(th.key) || !th.msgs.length && !th.wait) continue;
      const pl = p.kind === 'player' ? playerOf(state, p.id) : null;
      const team = pl ? teamOf(state, pl.teamId) : null;
      rows.push({ key: th.key, name: p.name, kind: p.kind, sub: p.kind === 'journalist' ? p.outlet : team ? (team.abbrev || team.name) + (pl.teamId === me.teamId ? ' · teammate' : '') : 'Free agent',
        mood: mood(p), aff: Math.round(num(p.aff)), unread: num(th.unread), wait: num(th.wait), seen: th.seen || null, last: th.lastAt,
        msgs: th.msgs.slice(-40) });
    }
    rows.sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')) || b.unread - a.unread);
    return rows;
  }

  // People you can start a conversation with: teammates, then players you have history with, then everyone else.
  function contacts(state, s) {
    ensure(s);
    const me = playerOf(state, state.userPlayerId) || {};
    const list = [];
    for (const pl of state.players || []) {
      if (!pl || pl.isUser || pl.retired || pl.teamId == null || pl.teamId < 0) continue;
      const p = s.people['p' + pl.id];
      const team = teamOf(state, pl.teamId) || {};
      const mate = pl.teamId === me.teamId;
      list.push({ key: 'p' + pl.id, name: pl.name, team: team.abbrev || team.name || '', mate, known: !!p, aff: p ? Math.round(num(p.aff)) : null,
        rank: (mate ? 0 : p ? 1 : 2) * 1000 - num(pl.rating) });
    }
    list.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    return list.slice(0, 400).map(({ rank, ...x }) => x);
  }

  return {
    ensure, person, traits, messagesOf, mood, remember, thread, push, readTone, effects, say, open, finish, aiRequest, socialRequest, socialAfter,
    triggers, view, contacts, fallbackReply, keyOf, bump, SOCIAL_TONE, TONES, TONE_WORD, JOURNALISTS, STAFF, staff: staff || null
  };
}

if (typeof module !== 'undefined') module.exports = { createPeople };
