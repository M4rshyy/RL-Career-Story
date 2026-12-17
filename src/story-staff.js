'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: your staff - the manager, the club's coach and your agent.
//  - More you can ask them than the Hub's own buttons. The answers are built from your career (your numbers, your
//    place in the team, the next opponent, your contract, the market) and worded differently every time: each answer
//    rotates through its lines before any comes back. With the local AI installed, they answer in their own words.
//  - Typed questions are understood too ("what should I work on?"), so they get a real answer without the AI.
//  - They react to your career on Socials like players do (a big series, a highlight, a slump, a transfer, a title),
//    and you can answer them there. What you say to them, in public or in DMs, changes how they see you.
// Everything here is synchronous and runs on the career state; the AI part goes through story-people's jobs.

function createStaff(L) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const dayNum = iso => { const t = Date.parse(String(iso || '') + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) : 0; };
  const slug = name => String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]/g, '') || 'staff';
  const playerOf = (state, id) => { try { return L.playerById(state, id) || (state.players || []).find(p => p && p.id === id); } catch { return (state.players || []).find(p => p && p.id === id); } };
  const teamOf = (state, id) => { try { return L.teamById(state, id) || (state.teams || []).find(t => t && t.id === id); } catch { return (state.teams || []).find(t => t && t.id === id); } };
  const money = n => { try { return L.fmtMoney(Math.round(n)); } catch { return '$' + Math.round(n); } };
  const count = n => { n = Math.round(num(n)); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1000 ? (n / 1000).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n); };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const ROLES = ['manager', 'coach', 'agent'];

  // ---------- who they are ----------
  function who(state, role) {
    const me = playerOf(state, state.userPlayerId) || {};
    const team = me.teamId != null && me.teamId >= 0 ? teamOf(state, me.teamId) : null;
    if (role === 'manager') {
      const m = team && team.manager;
      return m && m.name ? { role, key: 'manager', name: m.name, club: team.name || '', clubShort: team.abbrev || team.name || '', title: 'Manager', style: m.style || '' } : null;
    }
    if (role === 'coach') {
      if (!team) return null;
      const mc = team.rlcMentalCoach;
      const id = (mc && mc.id) || (state.rlcCoaches && state.rlcCoaches.clubs && state.rlcCoaches.clubs[team.id]) || null;
      if (!id) return null;
      return { role, key: 'coach', id: String(id), name: (mc && mc.id === id && mc.name) || String(id), club: team.name || '', clubShort: team.abbrev || team.name || '',
        clubId: team.id, title: 'Coach', style: (mc && mc.style) || 'calm' };
    }
    if (role === 'agent') {
      let a = null;
      try { a = L.agentOf(state); } catch { a = null; }
      return a && a.name ? { role, key: 'agent', name: a.name, agency: a.agency || '', title: 'Agent', tier: a.tier || '', followers: num(a.followers) } : null;
    }
    return null;
  }

  // ---------- what they know: your career in facts ----------
  function facts(state, s) {
    const me = playerOf(state, state.userPlayerId) || {};
    const team = me.teamId != null && me.teamId >= 0 ? teamOf(state, me.teamId) : null;
    const ses = me.season || {};
    const pron = String(state.pronoun || 'they');
    const P = pron === 'he' ? ['he', 'him', 'his'] : pron === 'she' ? ['she', 'her', 'her'] : ['they', 'them', 'their'];
    let role = '';
    try { role = String(L.squadStatusKey(state) || ''); } catch { role = ''; }
    let starting = false;
    try { starting = !!team && L.userLineup(state).includes(me.id); } catch { starting = !!(team && (team.lineup || []).includes(me.id)); }
    const mates = team ? (team.playerIds || []).map(id => playerOf(state, id)).filter(x => x && !x.isUser && !x.retired).sort((a, b) => num(b.rating) - num(a.rating)) : [];
    let next = null;
    try {
      const f = L.nextUserSeries(state);
      if (f && team) {
        const opp = teamOf(state, f.homeId === team.id ? f.awayId : f.homeId);
        if (opp) {
          const star = (opp.playerIds || []).map(id => playerOf(state, id)).filter(Boolean).sort((a, b) => num(b.rating) - num(a.rating))[0];
          next = { opp: opp.name, star: star ? star.name : null, bestOf: num(f.bestOf, 5), today: f.date === state.currentDate };
        }
      }
    } catch { next = null; }
    const strength = t => { const r = (t.playerIds || []).map(id => num((playerOf(state, id) || {}).rating)).sort((a, b) => b - a).slice(0, 3); return r.length ? r.reduce((x, y) => x + y, 0) / r.length : 0; };
    const others = (state.teams || []).filter(t => t && t.name && (!team || t.id !== team.id) && (t.playerIds || []).length >= 3).sort((a, b) => strength(b) - strength(a));
    const big = others.length ? others[hash(String(state.season) + ':' + me.id) % Math.min(3, others.length)] : null;
    const offers = ((state.careerMove && state.careerMove.offers) || []).filter(o => o && !['expired', 'declined', 'rejected', 'accepted'].includes(o.status))
      .map(o => (teamOf(state, o.clubId) || {}).name).filter(Boolean);
    const c = s.counters || {};
    const rl = (s.rl && s.rl.season && s.rl.season[num(state.season, 1)]) || null;
    const mechs = Object.entries((s.rl && s.rl.mech) || {}).sort((a, b) => b[1] - a[1]);
    const SHOW = { flip_reset: 'flip reset', double_tap: 'double tap', ceiling: 'ceiling shot', air_dribble: 'air dribble', flick: 'flick', BicycleGoal: 'bicycle kick' };
    const games = num(ses.games);
    let agent = null;
    try { agent = L.agentOf(state); } catch { agent = null; }
    const marks = [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
    return {
      name: me.name || 'you', they: P[0], them: P[1], their: P[2], age: num(me.age), rating: num(me.rating),
      club: team ? team.name : null, clubShort: team ? (team.abbrev || team.name) : null, mgr: team && team.manager ? team.manager.name : 'the manager',
      games, goals: num(ses.goals), assists: num(ses.assists), saves: num(ses.saves), shots: num(ses.shots), mvps: num(ses.mvps),
      gpg: games ? num(ses.goals) / games : 0, spg: games ? num(ses.saves) / games : 0, apg: games ? num(ses.assists) / games : 0,
      trust: num(state.trust), role, starting, mate: mates[0] ? mates[0].name : null, next,
      streak: num(c.streak), benchRun: num(c.benchRun), last: (s.staffMem && s.staffMem.lastSeries) || null,
      realMatches: rl ? num(rl.m) : 0, realMistakes: rl ? num(rl.mi) : 0, fav: mechs.length ? (SHOW[mechs[0][0]] || null) : null, favCount: mechs.length ? mechs[0][1] : 0,
      contract: num(me.contractSeasons, 0), wage: num(me.wage), followers: num(me.followers), nextMark: marks.find(m => m > num(me.followers)) || null,
      offers, bigClub: big ? big.name : null, bigLevel: big ? strength(big) : 0,
      rival: s.rival ? s.rival.name : null, beef: Object.values(s.beefs || {}).map(b => b.name)[0] || null,
      callouts: (s.replies || []).filter(r => r.tone === 'callout' && dayNum(state.currentDate) - num(r.day) <= 30).length,
      signedRecently: !!(state.careerContract && state.careerContract.signedOn && dayNum(state.currentDate) - dayNum(state.careerContract.signedOn) <= 45),
      agentName: agent ? agent.name : null
    };
  }
  // The facts as a few lines for the AI (only what it may talk about).
  function factLines(F, role) {
    const out = [];
    out.push(`${F.name}, age ${F.age}, plays for ${F.club || 'no club'}; ${level(F.rating)}.`);
    if (F.games) out.push(`This season: ${F.goals} goals, ${F.assists} assists, ${F.saves} saves in ${F.games} games${F.mvps ? `, ${F.mvps} MVPs` : ''}.`);
    out.push(F.starting ? `${F.name} is in the starting three.` : `${F.name} is not in the starting three right now${F.role ? ` (squad status: ${F.role})` : ''}.`);
    if (F.streak >= 2) out.push(`The team has won ${F.streak} series in a row.`);
    if (F.streak <= -2) out.push(`The team has lost ${-F.streak} series in a row.`);
    if (F.last) out.push(`Last series: ${F.last.won ? 'beat' : 'lost to'} ${F.last.opp} ${F.last.score}; ${F.last.appeared ? `${F.name} played (${F.last.goals} goals, ${F.last.assists} assists, ${F.last.saves} saves${F.last.mvp ? ', MVP' : ''})` : `${F.name} did not play`}.`);
    if (F.next) out.push(`Next series: against ${F.next.opp} (${F.next.bestOf === 1 ? 'one match decides it' : `best of ${F.next.bestOf}`})${F.next.star ? `; their best player is ${F.next.star}` : ''}.`);
    if (role === 'manager') out.push(`Your trust in ${F.name}: ${F.trust}/100 (${F.trust >= 70 ? 'high' : F.trust >= 45 ? 'medium' : 'low'}).`);
    if (role === 'agent' || role === 'manager') out.push(`Contract: ${F.contract <= 1 ? 'ends this season' : `${F.contract} more seasons`}; wage ${money(F.wage)}.`);
    if (role === 'agent') {
      out.push(`${count(F.followers)} followers on social media.`);
      if (F.offers.length) out.push(`Clubs with an offer in: ${F.offers.join(', ')}.`);
      if (F.bigClub) out.push(`A bigger club that could be a target one day: ${F.bigClub}.`);
    }
    if (role === 'coach') {
      if (F.realMatches) out.push(`In the matches you watched: ${F.realMistakes} goals conceded off ${F.their} own mistakes this season.`);
      if (F.fav) out.push(`${F.name}'s favourite mechanic in matches: the ${F.fav} (${F.favCount} times).`);
    }
    if (F.callouts >= 2) out.push(`${F.name} has been clapping back at people on social media lately.`);
    if (F.rival) out.push(`${F.name}'s rival: ${F.rival}.`);
    return out;
  }
  function level(r) {
    return r >= 88 ? 'one of the best players in the world' : r >= 80 ? 'a top-level pro' : r >= 72 ? 'a solid pro' : r >= 64 ? 'a decent pro, still proving themselves' : 'a young pro still learning';
  }

  // ---------- never the same line twice in a row ----------
  // Picks from the lines that fit, skipping the ones used most recently for the same thing, so every line comes up
  // before any comes back.
  // dry: only look (the AI's request is built again and again while the model loads; that must not use up lines).
  function fresh(s, bucket, list, seed, dry) {
    const ok = [];
    list.forEach((x, i) => { if (x != null && x !== '') ok.push(i); });
    if (!ok.length) return null;
    const mem = s.staffUsed ||= {};
    const used = mem[bucket] ||= [];
    const keep = Math.max(1, Math.ceil(ok.length * 0.7));
    const free = ok.filter(i => !used.slice(-keep).includes(i));
    const from = free.length ? free : ok.filter(i => i !== used[used.length - 1]);
    const i = (from.length ? from : ok)[hash(seed) % (from.length || ok.length)];
    if (dry) return list[i];
    used.push(i);
    if (used.length > 24) used.splice(0, used.length - 24);
    // The bucket list stays small: forget buckets nobody has used for a long time.
    const keys = Object.keys(mem);
    if (keys.length > 160) for (const k of keys.slice(0, keys.length - 160)) delete mem[k];
    return list[i];
  }

  // ---------- the questions ----------
  // Each: what the button says, how you say it (a few ways), and the lines that answer it. A line is a function of the
  // facts and returns null when it does not fit.
  const Q = {
    manager: [
      { id: 'opinion', label: 'What do you think of my game?', ask: ['What do you honestly think of my game?', 'Be honest, how do you rate me?', 'What\'s your opinion on me as a player?', 'How am I doing in your eyes?'],
        lines: [
          F => F.rating >= 80 ? 'You\'re one of the best players I have. I just need it every series, not most of them.' : null,
          F => F.rating >= 72 && F.rating < 80 ? 'You\'re a proper pro now. The next step is doing it against the top sides, not just the rest.' : null,
          F => F.rating < 72 && F.age <= 21 ? `There\'s a real player in there. Right now you\'re still learning the level - and at ${F.age}, that\'s fine.` : null,
          F => F.rating < 72 && F.age > 21 ? 'You\'re a decent pro. Decent doesn\'t win titles. Show me there\'s more.' : null,
          F => F.games >= 3 && F.gpg >= 1 ? `You score. ${F.goals} in ${F.games} games - that gets noticed in this building.` : null,
          F => F.games >= 3 && F.spg >= 1.5 ? `${F.saves} saves this season. Everyone talks about goals; I watch the saves.` : null,
          F => F.games < 3 ? 'I haven\'t seen enough of you in real games to judge yet. Give me more series.' : null,
          F => F.trust >= 70 ? 'I trust you. I don\'t say that about everyone in this team.' : null,
          F => F.trust < 40 ? 'Honestly? You haven\'t convinced me yet. Change that.' : null,
          F => F.streak <= -2 ? `Right now I care less about you and more about us losing ${-F.streak} in a row. Help me fix that and we\'ll talk about you.` : null,
          F => F.mvps >= 1 ? `${plural(F.mvps, 'MVP')} already. That tells me you can decide a series on your own.` : null,
          F => F.apg >= 1 ? 'You make the people around you better. That\'s rarer than you think.' : null,
          () => 'Good feet, good head. You switch off sometimes, and that\'s what I want gone.',
          () => 'You work hard. I\'ve had more talented players who worked half as much and went nowhere.'
        ] },
      { id: 'improve', label: 'What should I work on?', ask: ['What should I be working on?', 'What do I need to improve?', 'Where am I weakest right now?', 'What do you want me to get better at?'],
        lines: [
          F => F.games >= 3 && F.spg < 1 ? 'Defending. Your saves are low for someone who plays as much as you. Back post, every time.' : null,
          F => F.games >= 3 && F.gpg < 0.5 ? 'Finishing. You get to good spots and then rush it. Take the extra touch.' : null,
          F => F.realMistakes >= 3 ? `Your clears. ${F.realMistakes} goals against us came off your touches this season. Clear wide, not through the middle.` : null,
          F => F.games >= 3 && F.apg < 0.5 ? 'Passing. Look up before you shoot - someone is usually in a better spot.' : null,
          () => 'Kickoffs. Win more of them and half the game gets easier.',
          () => 'Boost management. You starve yourself in the second half of games.',
          () => 'Talk more. Call your rotation, even when it\'s obvious.',
          () => 'Your recoveries. Too slow back on your wheels after an aerial.',
          () => 'Shadow defence. Stop jumping at everything that moves.',
          () => 'Decision making under pressure. You panic-clear when you have time to control it.',
          F => F.fav ? `Less ${F.fav}, more simple goals. The fancy stuff is for when we\'re 3-0 up.` : null
        ] },
      { id: 'nextopp', label: 'What\'s the plan for the next series?', ask: ['What\'s the plan for the next series?', 'How do we beat the next team?', 'Anything I should know about the next opponent?'],
        lines: [
          F => F.next && F.next.star ? `${F.next.opp}. Their best is ${F.next.star} - don\'t give them time on the ball and the rest of them crack.` : null,
          F => F.next && F.next.star ? `Keep ${F.next.star} quiet and we beat ${F.next.opp}. Simple to say, hard to do.` : null,
          F => F.next ? `${F.next.bestOf === 1 ? 'One match' : `Best of ${F.next.bestOf}`} against ${F.next.opp}. Start fast - ${F.next.bestOf === 1 ? 'there is no second game to fix it' : 'the first game sets the tone'}.` : null,
          F => F.next ? `${F.next.opp} like to sit back. Be patient, don\'t overcommit, and the chances come.` : null,
          F => F.next ? `${F.next.opp} press high. Win the kickoffs and they run out of ideas.` : null,
          F => F.next && F.next.today ? `We play ${F.next.opp} today. Focus. Questions after.` : null,
          F => !F.next ? 'Nothing on the calendar yet. Use the time - grind, review, rest.' : null,
          F => F.next && !F.starting ? `Against ${F.next.opp}? Be ready. If someone dips, you\'re the one I look at.` : null
        ] },
      { id: 'role', label: 'Where do I stand in the team?', ask: ['Where do I stand in the team right now?', 'What\'s my role here?', 'Am I in your plans?'],
        lines: [
          F => F.starting ? 'You\'re in my three. Keep earning it - nobody\'s place is safe here.' : null,
          F => F.starting ? 'You start. That can change any week, and it\'s up to you whether it does.' : null,
          F => !F.starting && F.role === 'prospect' ? 'Right now you\'re one for the future. I like what I see, but you\'re not ahead of the starters yet.' : null,
          F => !F.starting && F.trust >= 60 ? 'You\'re not starting, but you\'re the first name I\'d bring in.' : null,
          F => !F.starting && F.trust < 60 ? 'You\'re outside the three. Training is where that changes, not my inbox.' : null,
          F => F.mate ? `${F.mate} is the one we build around. Your job is to make that easier, and then make yourself impossible to drop.` : null,
          F => F.trust >= 75 ? 'You\'re one of the players I trust most. Don\'t make me regret saying it.' : null
        ] },
      { id: 'team', label: 'How do you rate the team?', ask: ['How do you rate the team right now?', 'How are we looking as a team?', 'What do you make of the squad?'],
        lines: [
          F => F.streak >= 2 ? `${F.streak} wins in a row. Good. I\'ve seen teams get comfortable on less.` : null,
          F => F.streak <= -2 ? `Not good enough. ${F.streak * -1} series lost in a row - everyone is under the microscope, me included.` : null,
          F => F.mate ? `${F.mate} has been our best player. Watch what they do off the ball.` : null,
          () => 'We\'re fine. Fine is not what I\'m here for.',
          () => 'The talent is there. The communication isn\'t, yet.',
          () => 'Too many people waiting for someone else to make the play. I want leaders.',
          () => 'Better than people think, worse than we think. Somewhere in the middle - for now.'
        ] },
      { id: 'future', label: 'Do you see me here long term?', ask: ['Do you see me here long term?', 'Am I part of your future plans?', 'What\'s the long-term plan for me?'],
        lines: [
          F => F.contract <= 1 && F.trust >= 60 ? 'Your contract is up at the end of the season. Keep playing like this and we\'ll talk.' : null,
          F => F.contract <= 1 && F.trust < 60 ? 'Your deal ends this season. I haven\'t decided yet - and the next few series will decide it for me.' : null,
          F => F.contract >= 2 ? `You\'re under contract for ${F.contract} more seasons. I don\'t sign players I don\'t want.` : null,
          F => F.offers.length ? 'I know other clubs are sniffing around. I\'d rather you stayed. Simple as that.' : null,
          F => F.trust < 35 ? 'Long term? Let\'s get through this month first.' : null,
          F => F.age <= 20 ? `You\'re ${F.age}. If you keep listening, you could be here a long time.` : null,
          () => 'I don\'t do promises. I do lineups. Get in it and stay in it.'
        ] },
      { id: 'lastseries', label: 'How did I do last series?', ask: ['How did I do in the last series?', 'Thoughts on my last series?', 'Be honest, how was I last time out?'],
        lines: [
          F => F.last && !F.last.appeared ? 'You didn\'t play, so there\'s nothing to judge. Be ready when I call you.' : null,
          F => F.last && F.last.appeared && F.last.won && F.last.goals >= 2 ? `${F.last.goals} goals against ${F.last.opp}. That\'s what I want, every week.` : null,
          F => F.last && F.last.appeared && F.last.won ? `We beat ${F.last.opp} ${F.last.score}. You did your job. Do it again.` : null,
          F => F.last && F.last.appeared && !F.last.won && F.last.goals === 0 ? `Lost ${F.last.score} to ${F.last.opp} and you didn\'t score. Watch the replay before you come and ask me that.` : null,
          F => F.last && F.last.appeared && !F.last.won && F.last.mvp ? 'We lost, but you were one of the better ones out there. Small comfort.' : null,
          F => F.last && F.last.appeared && F.last.saves >= 4 ? `${F.last.saves} saves. Without those it\'s a lot worse.` : null,
          F => F.last && F.last.appeared && !F.last.won ? `Against ${F.last.opp}? Not your best, not your worst. We lost, so I don\'t care much either way.` : null,
          F => !F.last ? 'Ask me after your next series.' : null
        ] }
    ],
    coach: [
      { id: 'nerves', label: 'How do I handle nerves?', ask: ['How do I deal with nerves before big games?', 'I get really nervous before series. Any advice?', 'How do you stay calm before a big match?'],
        lines: [
          () => 'Breathe out longer than you breathe in. Three times before the countdown. It sounds silly - it works.',
          () => 'Nerves mean you care. Give them a job: your first touch, your first rotation. Keep it small.',
          () => 'Same routine every time. Same warm-up, same drink, same playlist. Your body learns that this is normal.',
          () => 'Don\'t think about the result. Think about the next ten seconds. That\'s all you control.',
          F => F.next ? `${F.next.opp} is just another lobby. Warm up like it\'s scrims and treat the first goal like any other.` : null,
          F => F.age <= 20 ? `You\'re ${F.age}. Everyone is nervous at ${F.age}. The ones who last just stop fighting it.` : null,
          () => 'Before you load in, say out loud what you want to do in the first minute. Then do just that.'
        ] },
      { id: 'tilt', label: 'How do I stop tilting?', ask: ['How do I stop tilting after a bad goal?', 'I tilt too easily. How do I fix it?', 'What do I do when a game goes wrong?'],
        lines: [
          () => 'One reset word. Mine is "next". Say it out loud after a bad goal and let it go.',
          () => 'Give yourself five seconds of being angry. Then it\'s gone - don\'t take it into the kickoff.',
          () => 'Talk to your teammates about the next play, never the last one.',
          () => 'Hands off the controller for a breath at the kickoff countdown. Shoulders down. Go.',
          F => F.realMistakes >= 3 ? 'You\'ve had a few goals off your touches lately. That\'s information, not a verdict. We fix it in review, not mid-game.' : null,
          F => F.callouts >= 3 ? 'I\'ve seen you answering people online after games. That energy goes somewhere - better on the pitch.' : null,
          () => 'Tilt is your brain trying to win the last goal back. You can\'t. Win the next one.'
        ] },
      { id: 'last', label: 'What did you see from me last series?', ask: ['What did you see from me last series?', 'How did I look out there last time?', 'Any feedback from the last series?'],
        lines: [
          F => F.last && F.last.appeared && F.last.won ? `Calm. You didn\'t force things against ${F.last.opp}. More of that.` : null,
          F => F.last && F.last.appeared && !F.last.won ? `Against ${F.last.opp} you got quieter as it went on. When it goes wrong, talk more, not less.` : null,
          F => F.last && F.last.appeared && F.last.saves >= 3 ? 'Your defending was the best part. You read their plays early.' : null,
          F => F.last && F.last.appeared && F.last.goals >= 2 ? 'You looked free. That\'s the version of you I want every series.' : null,
          F => F.last && !F.last.appeared ? 'You watched from the side. I saw you taking notes - good. That counts too.' : null,
          F => F.fav ? `That ${F.fav} you keep pulling off is class - but what I liked more was the rotation after it.` : null,
          F => !F.last ? 'I need to see you play first. Next series, I\'m watching you.' : null
        ] },
      { id: 'drill', label: 'Give me something to practise', ask: ['Give me something to practise this week.', 'What should I drill this week?', 'Got a training plan for me?'],
        lines: [
          () => '20 minutes of shadow defence in 1s. No challenging until they\'re under pressure.',
          () => 'Power shots off the wall in free play. Half an hour, every day this week.',
          () => 'Kickoffs: 50 in a row, alternating speed flip and a delay. Write down how many you win.',
          () => 'Recoveries: wave dash on every landing for one full session. It\'ll feel stupid. Do it anyway.',
          () => 'Ten minutes of air roll control in free play, every day. Small, boring, worth it.',
          () => 'Watch one replay from your own camera. Only your boost and position - nothing else.',
          () => 'Backboard reads. A training pack first, then try them in casuals.',
          () => 'Dribble to flick, 15 minutes. Not to score - just to keep control.',
          F => F.fav ? `Your ${F.fav} is a weapon now. Keep it sharp, but don\'t force it in games.` : null,
          F => F.realMistakes >= 3 ? 'First touches under pressure. A wall-clear pack until you stop putting it in the middle.' : null
        ] },
      { id: 'confidence', label: 'I\'m low on confidence', ask: ['I\'m struggling for confidence.', 'Honestly I\'m doubting myself right now.', 'I don\'t feel good about my game lately.'],
        lines: [
          () => 'Write down three things you did well in your last game. Not goals - plays. Read it before the next one.',
          F => F.goals > 0 ? `You\'ve scored ${F.goals} this season. That player hasn\'t gone anywhere.` : null,
          F => F.starting ? 'The manager picks you. That\'s not charity, that\'s belief.' : null,
          F => F.benchRun >= 2 ? 'The bench is hard. Use it - watch where the starters stand and steal what\'s good.' : null,
          () => 'Confidence follows preparation. Do the work this week and you\'ll feel it in the next series.',
          () => 'Everyone dips. The good ones just don\'t decide anything big while they\'re down there.',
          () => 'Go play some casuals with no pressure tonight. Remember why you like this game.'
        ] },
      { id: 'rotation', label: 'How\'s my rotation?', ask: ['How\'s my rotation looking?', 'Am I rotating right?', 'Is my positioning okay?'],
        lines: [
          () => 'Mostly good. You cut corners when you\'re tired - late in games, take the full rotation. It\'s worth it.',
          () => 'Back post is good. Your problem is as second man: too close to the first.',
          () => 'Too many double commits. Call it, every single time.',
          () => 'Fine in attack. In defence you ball-chase sometimes. Trust your third man.',
          F => F.spg >= 1.5 ? `Your defending is the best part of your game right now - ${F.saves} saves is not luck.` : null,
          () => 'You rotate well when we\'re winning. When we\'re behind you rush forward. Same rotation, every score.'
        ] },
      { id: 'critics', label: 'How do I deal with people online?', ask: ['How do I deal with people online?', 'The comments are getting to me.', 'Should I just ignore the haters?'],
        lines: [
          F => F.callouts >= 2 ? 'You\'ve been answering a lot of people. You don\'t owe the internet a reply.' : null,
          F => F.beef ? `The thing with ${F.beef}? Let it go quiet. Win the series - that\'s the answer.` : null,
          F => F.followers >= 2000 ? `${count(F.followers)} people follow you now. Most are on your side. The loud ones aren\'t the many.` : null,
          () => 'Mute words, not people. And never open Socials straight after a loss.',
          () => 'Read the praise and the criticism the same way: interesting, not important.',
          () => 'The people who matter are in your team chat, not your replies.'
        ] }
    ],
    agent: [
      { id: 'value', label: 'What am I worth?', ask: ['What am I worth right now?', 'Am I being paid enough?', 'What\'s my market value looking like?'],
        lines: [
          F => F.rating >= 80 ? `You\'re on ${money(F.wage)}. Honestly? Clubs would pay a lot more. That\'s my job.` : null,
          F => F.rating >= 70 && F.rating < 80 ? `${money(F.wage)} right now. You\'d get a raise somewhere else, no doubt about it.` : null,
          F => F.rating < 70 ? 'You\'re paid about right for now. Your value goes up with every good series - so give me good series 😉' : null,
          F => F.followers >= 5000 ? `And ${count(F.followers)} followers. Sponsors look at that more than you\'d think.` : null,
          F => F.games >= 3 && F.gpg >= 1 ? `Goals sell. ${F.goals} this season makes my calls a lot easier.` : null,
          F => F.age <= 20 ? `You\'re ${F.age}. Clubs pay for what you\'ll be, not just what you are. That works for us.` : null
        ] },
      { id: 'sponsors', label: 'Any sponsors interested?', ask: ['Any sponsors interested in me?', 'Any brand deals coming?', 'Can you get me a sponsor?'],
        lines: [
          F => F.followers < 5000 ? 'Not yet. Brands want numbers - get past 5K followers and I can start making calls.' : null,
          F => F.followers >= 5000 && F.followers < 50000 ? 'A couple of gear brands have asked about you. Small money, but it\'s a start.' : null,
          F => F.followers >= 50000 ? 'My phone is busy. Let me sort the serious ones from the noise.' : null,
          F => F.callouts >= 3 ? 'One brand went quiet after your last spat online. Keep it clean for a while.' : null,
          () => 'Brands like winners and nice clips. Give me both and I\'ll handle the rest.',
          () => 'Nothing signed yet. I\'ll bring you anything real - no point getting excited over emails.'
        ] },
      { id: 'bigclub', label: 'Could I move to a bigger club?', ask: ['Could I get a move to a bigger club?', 'Do any big teams rate me?', 'What would it take to get to a top team?'],
        lines: [
          F => F.bigClub && F.rating >= F.bigLevel - 3 ? `${F.bigClub} would be realistic. Not today - but keep the numbers up and I\'ll make the call.` : null,
          F => F.bigClub && F.rating < F.bigLevel - 3 ? `${F.bigClub}? Not yet. Get your level up a bit and I\'ll put your name in front of them.` : null,
          F => F.offers.length ? `There\'s already interest: ${F.offers.join(', ')}. Let\'s see what they actually put on the table.` : null,
          F => F.starting && F.trust >= 65 ? 'Why rush? You\'re starting and the manager trusts you. That\'s worth money too.' : null,
          F => !F.starting ? 'Big clubs buy starters. Get in the three first, then we talk.' : null,
          () => 'Everyone wants a move up. The ones who get it are the ones who don\'t talk about it - they just play.'
        ] },
      { id: 'contract', label: 'How\'s my contract looking?', ask: ['How\'s my contract looking?', 'Should we be talking about a new deal?', 'When is my contract up?'],
        lines: [
          F => F.contract <= 1 ? 'Your contract ends this season. That\'s leverage - we don\'t sign anything early unless it\'s worth it.' : null,
          F => F.contract >= 2 ? `${F.contract} more seasons on your deal. Plenty of time - unless someone big comes in.` : null,
          F => F.signedRecently ? 'We only just signed it. Give it a few months before we go back in.' : null,
          F => F.contract <= 1 && F.trust >= 65 ? `${F.mgr} likes you. That helps when we sit down to talk numbers.` : null,
          F => F.contract <= 1 && F.trust < 45 ? 'Your deal is ending and the manager isn\'t convinced. Let\'s keep our options open.' : null
        ] },
      { id: 'press', label: 'How do I look in the media?', ask: ['How do I look in the media right now?', 'What are people saying about me?', 'Am I getting good press?'],
        lines: [
          F => F.callouts >= 3 ? 'Spicy. The clap-backs get clicks, but managers read that stuff too.' : null,
          F => F.games >= 3 && F.gpg >= 1 ? `Good. "${F.name} is in form" is the kind of headline that sells you.` : null,
          F => F.rival ? `They love the ${F.name} vs ${F.rival} angle. Use it - don\'t let it use you.` : null,
          F => F.streak <= -2 ? 'They\'re talking about the team losing, not about you. Keep it that way.' : null,
          () => 'Quiet, which is fine. Quiet is better than bad.',
          () => 'Mostly positive. One good interview would push it over the top.'
        ] },
      { id: 'brand', label: 'How do I grow my following?', ask: ['How do I grow my following?', 'How do I get more followers?', 'Any tips for my socials?'],
        lines: [
          () => 'Post after wins, not after losses. And reply to the fans who are actually nice.',
          () => 'Clips. One good clip does more than a month of posting.',
          () => 'Stream your ranked grind. People love watching a pro sweat.',
          F => F.fav ? `Your ${F.fav}s get shared. More of those in big games and the numbers take care of themselves.` : null,
          F => F.nextMark ? `You\'re at ${count(F.followers)}. Next stop ${count(F.nextMark)} - a big series gets you halfway there.` : null,
          F => F.callouts >= 3 ? 'Beef gets attention, but not the kind sponsors pay for. Pick your battles.' : null
        ] },
      { id: 'stay', label: 'Should I stay at the club?', ask: ['Should I stay where I am?', 'Honestly, should I leave?', 'Is this the right club for me?'],
        lines: [
          F => F.starting && F.trust >= 65 ? 'Stay. You start, the manager rates you. Moving now would be greedy.' : null,
          F => !F.starting && F.benchRun >= 2 ? 'If you\'re not playing, your value drops. I\'d start listening to offers.' : null,
          F => F.trust < 40 ? `Honestly? Things with ${F.mgr} don\'t look great. Let me see what\'s out there - quietly.` : null,
          F => F.contract <= 1 ? 'With your deal ending, we hold the cards. Let\'s not decide until the offers are in.' : null,
          F => F.offers.length ? `${F.offers[0]} want you. Doesn\'t mean we go - it means we have a choice.` : null,
          () => 'Stay until there\'s a reason to go. A good reason - not a bad week.'
        ] }
    ]
  };
  // When they've had enough questions for one day.
  const BUSY = {
    manager: ['I\'ve answered enough questions today. Go and train.', 'Not now. Tomorrow.', 'You\'ve asked me a lot today. Show me on the pitch instead.', 'My door isn\'t a revolving one. We\'ll talk tomorrow.'],
    coach: ['Let\'s leave it there for today - too much talking and you start overthinking.', 'Enough for today. Sleep on what we said.', 'We\'ve covered a lot. Go play, we\'ll pick it up tomorrow.'],
    agent: ['On another call - I\'ll come back to you tomorrow 📞', 'Busy day. Let\'s pick this up tomorrow.', 'Give me a day on that one. Speak tomorrow 👍']
  };
  const PER_DAY = 4;

  function questions(role) { return (Q[role] || []).map(q => ({ id: q.id, label: q.label })); }
  function labels() { const out = {}; for (const r of ROLES) out[r] = questions(r); return out; }

  // The built-in answer to one of the questions.
  function answer(state, s, role, id, seed, dry) {
    const q = (Q[role] || []).find(x => x.id === id);
    if (!q) return null;
    const F = facts(state, s);
    const lines = q.lines.map(fn => { try { return fn(F); } catch { return null; } });
    return fresh(s, `a:${role}:${id}`, lines, seed + ':' + state.currentDate, dry);
  }

  // You ask one of them something. P is story-people (for the conversation and its AI job).
  function ask(state, s, P, role, id) {
    const w = who(state, role);
    if (!w) return { ok: false, error: role === 'agent' ? 'You have no agent.' : role === 'coach' ? 'Your club has no coach.' : 'You have no manager.' };
    const q = (Q[role] || []).find(x => x.id === id);
    if (!q) return { ok: false, error: 'They do not know what you mean.' };
    P.ensure(s);
    const p = P.person(state, s, role);
    if (!p) return { ok: false, error: 'Nobody to ask.' };
    const th = P.thread(s, role);
    if (num(th.wait)) return { ok: false, error: `${w.name} is still answering.` };
    const today = dayNum(state.currentDate);
    const mem = s.staffMem ||= {};
    const asked = mem.asked ||= {};
    for (const k of Object.keys(asked)) if (Number(k.split(':').pop()) < today - 3) delete asked[k];
    const dk = role + ':' + today;
    asked[dk] = num(asked[dk]) + 1;
    const seed = role + ':' + id + ':' + num(s.talkSeq);
    const said = fresh(s, `q:${role}:${id}`, q.ask, seed) || q.ask[0];
    P.push(state, s, role, 'me', said);
    th.unread = 0;
    const F = facts(state, s);
    let text, reason;
    if (asked[dk] > PER_DAY) {
      text = fresh(s, `busy:${role}`, BUSY[role], seed);
      reason = `${F.name} has already asked you ${asked[dk] - 1} questions today and now asks: "${said}". You have had enough for today: say so briefly, in your own voice, without answering.`;
      if (role === 'manager' && asked[dk] >= PER_DAY + 2) { s.staffMem.annoyed = today; }
    } else {
      text = answer(state, s, role, id, seed);
      reason = `${F.name} just asked you: "${said}". Answer that question directly, in one to three sentences, in your own voice, and stay on what they asked. ` +
        `Use one or two of these facts only if they fit the question, and do not invent any other results, offers, sponsors or numbers:\n${factLines(F, role).map(x => '- ' + x).join('\n')}\n` +
        `The kind of thing you might say: "${text}" - say it your own way.`;
    }
    th.wait = num(th.wait) + 1;
    s.talkJobs.push({ id: ++s.talkSeq, type: 'open', ask: true, key: role, reason, text, at: Date.now() });
    P.bump(s);
    // A word with the coach helps your head (once a day); pestering the manager does not help at all.
    const fx = {};
    if (role === 'coach' && asked[dk] === 1) fx.morale = 1;
    if (role === 'manager' && asked[dk] === PER_DAY + 2) fx.trust = -1;
    return { ok: true, fx };
  }

  // A typed message that is really one of the questions: what it asks, or null.
  // Word stems, so "drills", "nervous" and "sponsorship" count too. First match wins, so the narrow ones come first.
  const INTENT = {
    manager: [['lastseries', /\b(last|previous) (series|game|match)|how did i (do|play)/], ['improve', /\b(work on|improv|get better|weak)/],
      ['nextopp', /\b(next (series|match|game|opponent|team)|game ?plan|plan for|tactic)/], ['future', /\b(long[- ]term|future|my contract|keep me|sell me)/],
      ['role', /\b(starting|start me|bench|line-?up|my role|my place|in your plans|where do i stand)/], ['team', /\b(the team|squad|teammate|how are we)/],
      ['opinion', /\b(think (of|about) me|opinion|rate me|my game|honest|how am i doing)/]],
    coach: [['last', /\b(last|previous) (series|game|match)|how did i (look|do|play)/], ['tilt', /\b(tilt|angry|anger|frustrat|rage|mad\b|calm down)/],
      ['nerves', /\b(nerv|anxi|scared|pressure)/], ['confidence', /\b(confiden|doubt|struggl|bad lately|low on)/],
      ['rotation', /\b(rotat|position)/], ['critics', /\b(online|twitter|socials|hater|critic|comment)/], ['drill', /\b(drill|practi[cs]|train|work on|routine|exercise)/]],
    agent: [['sponsors', /\b(sponsor|brand deal|brands)/], ['contract', /\b(contract|new deal|extension|renew)/], ['value', /\b(worth|value|paid|wage|salary|money|raise)/],
      ['bigclub', /\b(bigger club|big club|top team|move|transfer|interest|clubs?\b)/], ['press', /\b(press|media|news|journalist|headline)/],
      ['brand', /\b(follower|grow|following|socials?\b)/], ['stay', /\b(stay|leave|should i go)/]]
  };
  function intent(role, text) {
    const t = String(text || '').toLowerCase();
    if (!/\?|^(what|how|should|can|could|do|does|did|any|is|am|are|when|where|why|who|tell me|give me)\b/.test(t.trim())) return null;
    for (const [id, re] of INTENT[role] || []) if (re.test(t)) return id;
    return null;
  }

  // ---------- on Socials ----------
  function account(state, w, F) {
    if (w.role === 'coach') {
      let handle = slug(w.name);
      try { handle = L.handleFor(w.name) || handle; } catch { /* older Hub */ }
      return { kind: 'coach', authorId: w.id, clubId: w.clubId, rlcCoachId: w.id, name: w.name, handle, followers: 1500 + hash(w.id) % 4000, verified: false };
    }
    if (w.role === 'manager') return { kind: 'fan', authorId: -1, viewer: true, name: `${w.name} | ${w.club} manager`, handle: slug(w.name), club: w.club, followers: 4000 + hash(w.name) % 9000, verified: false };
    return { kind: 'fan', authorId: -1, viewer: true, name: `${w.name} | ${w.agency || 'Agent'}`, handle: slug(w.name), club: '', followers: w.followers || 2500 + hash(w.name) % 6000, verified: num(w.followers) >= 50000 };
  }
  // What they post: occasion -> role -> [chance, lines]. {h} is your handle; the rest come from the facts and the signal.
  const POSTS = {
    win_big: {
      manager: [0.6, ['That\'s the standard. @{h} was outstanding against {opp}.', '{score} against {opp}. Big performance from @{h} - but we go again.', 'Proud of the group today. @{h} stood up when it mattered.', 'Told you @{h} was ready. {score}.', 'This is what @{h} gives you when {they} switch on. Well played.']],
      agent: [0.25, ['Not a bad day at the office for my client @{h} 💼🔥', 'Clubs are watching, @{h}. Keep it up 👀', '@{h} with {goals} goals today. My phone just got busier 📱', 'That\'s my client 📈 @{h}']],
      coach: [0.35, ['Calm, clinical, ready. Loved that from @{h} today.', 'All the boring work in training showed today. Well done @{h} 👏', '{goals} goals and not one panicked touch. That\'s the part I\'m proud of, @{h}.', 'You can see when somebody trusts their own game. @{h} did today.', '{score} over {opp}. @{h} picked every moment right.', 'We talked about starting fast. @{h} listened 😄', 'Big stage, small heartbeat. Lovely to watch, @{h}.', 'Ask me about @{h} today and you\'ll be here for an hour.']]
    },
    win: {
      manager: [0.35, ['Job done against {opp}. Good shift from @{h}.', '{score}. Professional. That\'s all I ask, @{h}.', 'Win, review, go again. Solid from @{h} today.']],
      coach: [0.3, ['Composed from start to finish. Good one, @{h}.', 'That\'s what staying calm looks like. Well played @{h}.', 'Good habits, good result against {opp}. Keep them, @{h}.', 'Not our flashiest, and I loved it. Solid, @{h}.', '{score}. The recovery runs won us that one. Thank you @{h}.', 'Nothing forced today. That\'s growth, @{h}.', '{opp} asked questions, @{h} had the answers.']]
    },
    eventSoon: {
      coach: [0.4, ['Big week. Stick to the routine, @{h}. We\'re ready.', '{event} next. Same preparation as always, @{h}.', 'Sleep, routine, focus. {event} is just more games, @{h}.']],
      manager: [0.25, ['{event}. This is what we work for. Ready, @{h}?', 'No excuses at {event}. @{h} knows the job.']]
    },
    goals: {
      manager: [0.35, ['{mark} career goals for @{h}. Plenty more to come.', '{mark} goals. Not bad for a start, @{h} 😉']],
      agent: [0.5, ['{mark} goals and counting for my client @{h} 🚀', 'Milestone: {mark} career goals for @{h} 📈']]
    },
    season: {
      manager: [0.5, ['New season. Clean slate for everyone - @{h} included.', 'Season {to}. Big expectations, @{h}.', 'Back to work. Let\'s see what @{h} has got this year.']],
      agent: [0.3, ['New season, new chances. Big one for @{h} 📈']]
    },
    trust: {
      manager: [0.3, ['Not many players earn my trust this fast. @{h} has.', 'Credit where it\'s due: @{h} has been excellent in training.']]
    },
    loss_slump: {
      coach: [0.4, ['Tough run. @{h} keeps showing up in training - it\'ll turn.', 'Results aren\'t there yet, the work is. Proud of how @{h} is handling it.', 'Losing runs end. We go again next week, @{h}.', 'Head up @{h}. We review, we reset, we go again.']],
      manager: [0.2, ['Not good enough. That goes for everyone - @{h} included.', '{run} in a row. I need more from all of them, @{h} too.', 'No excuses. Back to work tomorrow. @{h} knows what I want.']]
    },
    loss_quiet: {
      coach: [0.2, ['One off day doesn\'t define anyone. Back to work tomorrow, @{h}.', 'A learning day against {opp}. @{h} will be better for it.']]
    },
    highlight: {
      coach: [0.4, ['Hours in free play for that {what}. Well earned, @{h}.', 'People see the {what}. I saw the reps behind it. 👏 @{h}', 'That {what} from @{h} - we\'ve been working on that.']],
      agent: [0.3, ['Clip it, frame it 🎥 @{h}', 'That {what} from my client @{h} 👀', 'Sponsors, are you watching? @{h} {what} 🔥']],
      manager: [0.15, ['Nice {what}, @{h}. Now track back.', 'Very pretty, @{h}. I\'ll take the simple ones too.']]
    },
    drought: {
      coach: [0.45, ['Goals come in waves. @{h} is creating chances - the next one is close.', 'Don\'t count the goals, count the chances. @{h} is fine.']]
    },
    hot: {
      manager: [0.4, ['@{h} is in the form of {their} life. I won\'t say more, I don\'t want to jinx it.', '{goals} goals in three. Keep feeding @{h}.']],
      agent: [0.3, ['@{h} on a heater. Just saying 📈', 'Form is temporary. Contracts are... let\'s talk, @{h} 😄']]
    },
    loan: {
      manager: [0.8, ['Welcome to {club}, @{h}. Short stay, high hopes.', '@{h} joins us on loan. We know exactly why we wanted {them}.', 'Good to have @{h} with us on loan. Let\'s make it count.']],
      agent: [0.7, ['Loan done ✍️ @{h} to {club}. New stage, same player.', '@{h} joins {club} on loan. Watch this one 👀']],
      coach: [0.4, ['Welcome @{h}! We\'ll get you up to speed quickly.', 'Happy to work with @{h} for a while. Let\'s go.']]
    },
    loanBack: {
      manager: [0.6, ['Welcome home, @{h}. Plenty to do.', '@{h} is back with us. Good timing.']],
      agent: [0.4, ['Back at {club}. @{h} comes home a better player.', 'Loan over, lessons learned. @{h} is back at {club}.']],
      coach: [0.4, ['Good to have @{h} back in the building.', '@{h} is back. The warm-ups were worse over there, I\'m told.']]
    },
    move: {
      manager: [0.9, ['Welcome to {club}, @{h}. The work starts tomorrow.', 'Delighted to bring @{h} to {club}. Big things expected.', 'Welcome @{h}. We\'ve wanted you for a while.']],
      agent: [0.85, ['Deal done ✍️ @{h} joins {club}. Proud of this one.', 'New chapter for @{h} at {club}. Couldn\'t be happier for {them}.']],
      coach: [0.5, ['Welcome @{h}! Looking forward to working together.', 'Good to have @{h} with us. Let\'s get to work.']]
    },
    contract: {
      agent: [0.7, ['Signed and sealed ✍️ Happy for @{h}.', 'New deal for @{h}. Good business all round 🤝']],
      manager: [0.35, ['Glad that\'s done. @{h} stays with us.', 'Contract signed. Now back to work, @{h}.']]
    },
    offer: {
      agent: [0.3, ['@{h} - phone\'s been ringing today. No comment for now 🤐', 'Interesting conversations today. That\'s all I\'ll say 👀 @{h}']]
    },
    champion: {
      manager: [0.9, ['CHAMPIONS. {event} is ours. @{h} - what a run.', '{event} winners. Everyone wrote this team off. @{h}, you were huge.']],
      coach: [0.6, ['All the work, all the reviews - worth it. {event} champions 🏆 @{h}', 'So proud of this group. @{h}, enjoy it - you earned it 🏆']],
      agent: [0.5, ['{event} champion. That\'s going on the CV 🏆 @{h}', 'Trophy for my client @{h} 🏆 Negotiations just got easier 😄']]
    },
    dropped: {
      manager: [0.3, ['Squad game. @{h} will get {their} chance - it\'s up to {them} to take it.', 'Hard calls this week. @{h} knows what I want to see.']],
      coach: [0.3, ['Being left out hurts. How @{h} reacts is what matters, and I know which way it\'ll go.']]
    },
    recalled: {
      manager: [0.4, ['@{h} is back in. Earned it in training.', 'Back in the three: @{h}. Show me I was right.']]
    },
    rating: { agent: [0.5, ['My client @{h} keeps getting better. The numbers don\'t lie 📈']] },
    followers: { agent: [0.6, ['{mark} people following @{h} now. The brand is growing 📈', '{mark} followers for @{h} 🙌 Next stop: more.']] },
    day: {
      coach: [0.08, ['Good session with @{h} today. {drill}', 'Love the work rate from @{h} in training this week.', 'Quiet days are where the work happens. Good one today, @{h}.', '{drill} @{h} asked for one more round. Of course {they} did.', 'Nobody films the boring days. @{h} turned up for this one anyway.', 'Told @{h} to go home an hour ago. Still hearing boost from room two.', '@{h}, same time tomorrow. Bring the good mood.', 'Today\'s plan for @{h}: {drill}', 'Little things, every day. @{h} is starting to see why.', 'Asked @{h} what to work on today. Straight to the weak spot. I like that.', 'First one in, kettle on, controller plugged in. Morning, @{h}.', 'If you want to know why it looks easy on match day, ask @{h} about today. {drill}', 'We laughed a lot and still got it all done. Good day, @{h}.', 'Half an hour of nothing but first touches with @{h}. Worth every minute.']]
    }
  };
  const DRILLS = ['Kickoffs until the hands hurt.', 'Shadow defence for an hour.', 'Wall clears, a hundred of them.', 'Recoveries and wave dashes.', 'Reviewing the last series, play by play.', 'Back post rotations, over and over.', 'Saves off the backboard.', 'Fifty-fifties, winner stays on.', 'Passing plays at half speed, then full.', 'First touches off the side wall.', 'Low boost, no excuses.', 'Finishing from bad angles.'];
  const GOOD = new Set(['win', 'eventSoon', 'goals', 'season', 'trust', 'win_big', 'highlight', 'hot', 'move', 'contract', 'champion', 'recalled', 'rating', 'followers', 'day', 'offer']);

  // From the story's signals: up to two staff posts, one per person per day. Returns posts for moments.insert.
  function socials(state, s, signals, rand) {
    const me = playerOf(state, state.userPlayerId);
    if (!me) return [];
    const mem = s.staffMem ||= {};
    mem.posted ||= {};
    const today = dayNum(state.currentDate);
    // The last series you played: the staff remember it for their answers.
    for (const g of signals) {
      if (g.sig === 'series') mem.lastSeries = { opp: g.opp || 'them', score: g.score || '', won: !!g.won, appeared: !!g.appeared, goals: num(g.goals), assists: num(g.assists), saves: num(g.saves), mvp: !!g.mvp, date: state.currentDate };
    }
    const F = facts(state, s);
    let myHandle = slug(me.name);
    try { myHandle = (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || L.handleFor(me.name) || myHandle; } catch { /* older Hub */ }
    const out = [];
    const want = (occ, fields) => {
      const byRole = POSTS[occ];
      if (!byRole) return;
      for (const role of Object.keys(byRole)) {
        if (out.length >= 2) return;
        if (out.some(p => p.rlcStaff === role) || num(mem.posted[role], -99) === today) continue;
        const [chance, lines] = byRole[role];
        if (rand() >= chance) continue;
        const w = who(state, role);
        if (!w) continue;
        const f = Object.assign({ h: myHandle, they: F.they, them: F.them, their: F.their, club: F.club || '', drill: DRILLS[Math.floor(rand() * DRILLS.length)] }, fields);
        const line = fresh(s, `p:${role}:${occ}`, lines, `${occ}:${role}:${today}:${out.length}`);
        if (!line) continue;
        const text = line.replace(/\{(\w+)\}/g, (m, k) => (f[k] != null ? String(f[k]) : m));
        if (/\{\w+\}/.test(text)) continue; // a fact it needs is missing
        const acc = account(state, w, F);
        out.push(Object.assign(acc, { text, targetId: me.id, tone: GOOD.has(occ) ? 'hype' : 'respect', mention: true, seen: false,
          rlcAbout: { t: 'staff', role, occ }, rlcStaff: role, likes: Math.floor(acc.followers * (0.02 + rand() * 0.05)) }));
        mem.posted[role] = today;
      }
    };
    for (const g of signals) {
      if (out.length >= 2) break;
      if (g.sig === 'series' && g.appeared) {
        if (g.won && (g.mvp || num(g.goals) >= 2)) want('win_big', { opp: g.opp, score: g.score, goals: num(g.goals) });
        else if (g.won) want('win', { opp: g.opp, score: g.score });
        else if (!g.won && num(g.streak) <= -2) want('loss_slump', { opp: g.opp, run: `${-num(g.streak)} series lost` });
        else if (!g.won && num(g.goals) === 0) want('loss_quiet', { opp: g.opp });
      } else if (g.sig === 'moment' && g.kind === 'highlight') want('highlight', { what: g.what });
      else if (g.sig === 'rlrun' && g.kind === 'drought') want('drought', {});
      else if (g.sig === 'rlrun' && g.kind === 'hot') want('hot', { goals: num(g.goals) });
      else if (g.sig === 'move') want(g.back ? 'loanBack' : g.loan ? 'loan' : 'move', { club: g.newClub });
      else if (g.sig === 'contract') want('contract', {});
      else if (g.sig === 'eventSoon' && g.bigStage) want('eventSoon', { event: g.event });
      else if (g.sig === 'goals') want('goals', { mark: g.mark });
      else if (g.sig === 'season') want('season', { to: g.to });
      else if (g.sig === 'trust' && g.dir === 'high') want('trust', {});
      else if (g.sig === 'offer') want('offer', {});
      else if (g.sig === 'eventDone' && g.champion) want('champion', { event: g.event });
      else if (g.sig === 'role' && g.dropped) want('dropped', {});
      else if (g.sig === 'role' && g.recalled) want('recalled', {});
      else if (g.sig === 'rating' && g.up) want('rating', {});
      else if (g.sig === 'followers') want('followers', { mark: g.markText });
      else if (g.sig === 'day' && !out.length && rand() < Math.min(3, num(g.days, 1)) / 3) want('day', {});
    }
    return out;
  }

  // ---------- your answer to their post ----------
  const REPLY = {
    manager: {
      good: { respect: ['Thanks boss, we go again 🤝', 'Appreciate it. Next one.', 'Means a lot coming from you, boss.'], callout: ['Took you long enough to notice 😏', 'Should\'ve started me earlier then 😂'], humble: ['All the team. Just doing my job.', 'Couldn\'t do it without the team 🙏'] },
      bad: { respect: ['Fair. We\'ll fix it.', 'Heard. Back to work.'], callout: ['Maybe look at the tactics then 🙃', 'Easy to say from the bench 🙄'], humble: ['On me. I\'ll be better.', 'Deserved. I owe the team a big one.'] }
    },
    coach: {
      good: { respect: ['Thanks coach 🙏', 'Means a lot. Back at it tomorrow.'], callout: ['Not sure the breathing exercises are doing it coach 😂', 'Less posting, more scrims coach 😏'], humble: ['All from the work we put in together.', 'Still a lot to learn. Thanks for the patience 🙏'] },
      bad: { respect: ['Thanks coach. We go again.', 'Needed that today 🙏'], callout: ['Positive vibes won\'t fix the scoreboard coach', 'We need more than a pep talk 🙃'], humble: ['On me. I\'ll fix it in review.', 'Long way to go. Let\'s work.'] }
    },
    agent: {
      good: { respect: ['Best agent in the game 🤝', 'Let\'s keep it going 💼'], callout: ['Just get me that raise 😂', 'Less posting, more phone calls 😏'], humble: ['Just keeping my head down 🙏', 'Thanks. Let the work speak.'] },
      bad: { respect: ['Thanks for having my back 🤝'], callout: ['Not now 🙄'], humble: ['Rough patch. I\'ll turn it around.'] }
    }
  };
  const isGood = post => GOOD.has(post && post.rlcAbout && post.rlcAbout.occ);
  function replyOptions(state, s, post) {
    const role = post && post.rlcStaff;
    const set = REPLY[role] && REPLY[role][isGood(post) ? 'good' : 'bad'];
    if (!set) return null;
    const h = hash(post.id + ':staff');
    return ['respect', 'callout', 'humble'].map((tone, i) => {
      const pool = set[tone];
      return { tone, text: '@' + post.handle + ' ' + pool[(h >>> (i * 3)) % pool.length] };
    });
  }
  // What your answer does: how they see you, and maybe a word back from them.
  const BACK = {
    manager: { callout: ['Let\'s see it in training then @{h}.', 'Careful @{h} 😄', 'My office. Tomorrow. @{h}'], respect: ['👊 @{h}'], humble: ['That\'s the attitude @{h}.'] },
    coach: { callout: ['😂 noted @{h}', 'Breathing exercises at 9am then @{h} 😄'], respect: ['🙏 @{h}'], humble: ['That\'s why you\'ll make it @{h}.'] },
    agent: { callout: ['Working on it 😂 @{h}', 'Patience, @{h} 💼'], respect: ['Always 🤝 @{h}'], humble: [] }
  };
  function replyOutcome(state, s, P, post, tone, today, r) {
    const role = post.rlcStaff;
    const out = { fx: {}, posts: [], later: [], signals: [], note: null };
    if (!ROLES.includes(role)) return out;
    const p = P && P.person(state, s, role);
    const good = isGood(post);
    const aff = { respect: 2, humble: 2, callout: role === 'agent' ? 0 : -3, joke: 1, neutral: 0 }[tone] || 0;
    if (p) p.aff = clamp(num(p.aff) + aff, -100, 100);
    if (role === 'manager') {
      if (tone === 'callout') { out.fx.trust = good ? -1 : -3; out.note = good ? null : `${post.name.split(' | ')[0]} did not like that answer in public`; }
      else if (tone === 'humble' && !good) out.fx.trust = 1;
    } else if (role === 'coach') {
      if (tone !== 'callout') out.fx.morale = 1;
    } else if (role === 'agent') {
      if (tone === 'callout') out.fx.followersPct = 0.3;
    }
    if (P && p) P.remember(p, state.currentDate, `${(playerOf(state, state.userPlayerId) || {}).name} answered your post ${tone === 'callout' ? 'cheekily' : 'kindly'} on Socials`);
    const back = (BACK[role] || {})[tone] || [];
    if (back.length && (tone === 'callout' ? r() < 0.7 : r() < 0.35)) {
      let myHandle = 'you';
      try { myHandle = (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || L.handleFor((playerOf(state, state.userPlayerId) || {}).name); } catch { /* older Hub */ }
      const w = who(state, role);
      if (w) {
        const acc = account(state, w, null);
        out.posts.push(Object.assign(acc, { text: back[Math.floor(r() * back.length)].replace('{h}', myHandle), targetId: state.userPlayerId, tone: 'hype', mention: true, seen: false,
          rlcAbout: null, rlcStaff: role, likes: Math.floor(acc.followers * (0.01 + r() * 0.02)) }));
      }
    }
    return out;
  }

  return { ROLES, who, facts, factLines, questions, labels, answer, ask, intent, socials, replyOptions, replyOutcome, account, fresh, BUSY, Q };
}

if (typeof module !== 'undefined') module.exports = { createStaff };
