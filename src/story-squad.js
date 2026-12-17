'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: you and your squad.
//  - Ask the manager to bench a team-mate, to start somebody else, to sell a player or to sign one. The answer depends on
//    how much the manager trusts you, how you and that player have really been playing, how good the next one in line is and
//    how the team is doing. It can be yes, no, or "show me first".
//  - Who you get benched stays benched: the same three play in the Hub, in Rocket League and in simmed series. After three
//    series the manager judges it, and it was your idea, so it counts for you or against you.
//  - The team-mate may find out who asked for it.
//  - With a lot of trust (80 or more) and good games behind you, the manager comes to you: would this player fit, should
//    that one keep the place?
//  - Practise with a team-mate, or tell them yourself what goes wrong.
//  - In Rocket League your team-mates play at their own rating. The Hub's difficulty slows them down like everybody else.
// The Hub picks the three by itself in a player career (managerPick). hold() makes it pick the agreed three while one of its
// own functions runs, and puts everything back afterwards, so nothing of this is left behind in the career.
// Everything here is synchronous and kept in s.squad.

function createSquad(L) {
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
  const money = n => { try { return L.fmtMoney(Math.round(n)); } catch { return '$' + Math.round(n); } };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayText = iso => `${Number(String(iso).slice(8, 10))} ${MONTHS[Number(String(iso).slice(5, 7)) - 1] || ''}`;
  const windowOf = state => { try { return L.transferWindow(state) || { open: false }; } catch { return { open: false }; } };
  const avail = (state, p) => { if (!p || p.retired) return false; try { return L.isAvailable(state, p); } catch { return true; } };
  const managerOf = state => { const t = clubOf(state); return (t && t.manager) || null; };
  const bossName = state => (managerOf(state) || {}).name || 'The manager';
  const onLoan = s => !!(s.tx && s.tx.loan);
  const busy = (state, ids) => { const TX = G().transfers; try { return TX && TX.busy ? TX.busy(state, ids) : false; } catch { return true; } };

  const TRIAL = 3;            // series until the manager judges it
  const ASK_AGAIN = 10;       // days before the same question is welcome again
  const TRUST_CALLS = 80;     // from here the manager asks you about signings
  const TRUST_KEEP = 70;      // and from here about the three you play in
  const SQUAD_MAX = 6;

  function ensure(s) {
    const q = s.squad ||= {};
    q.out ||= []; q.asks ||= []; q.trained ||= {}; q.word ||= {}; q.tell ||= []; q.news ||= [];
    return q;
  }

  // ---------- the agreed three ----------
  const rawPick = state => (L.managerPick.rlcRaw || L.managerPick)(state);
  let held = false;
  // Benches the agreed ones and brings the agreed ones in. Returns how to put it all back, or null when there is nothing
  // to change. The Hub leaves out whoever is "refusing" to play, as long as three are left.
  function hold(state) {
    if (held || !state || !Array.isArray(state.players)) return null;
    const s = state.rlcStory, q = s && s.squad;
    if (!q || !Array.isArray(q.out) || !q.out.length || q.club !== state.userTeamId || (s.settings && s.settings.enabled === false)) return null;
    const team = clubOf(state);
    const all = ((team && team.playerIds) || []).map(id => playerOf(state, id)).filter(p => avail(state, p));
    if (all.length < 4) return null; // only three of you: nobody can sit out
    let locked = null;
    try { locked = L.benchLocked && L.benchLocked(state) ? state.userPlayerId : null; } catch { locked = null; }
    const outs = q.out.filter(o => all.some(p => p.id === o.id)), bench = new Set(outs.map(o => o.id));
    const free = () => all.filter(p => !bench.has(p.id) && !p.refusing && p.id !== locked);
    for (const o of outs) { if (free().length >= 3) break; bench.delete(o.id); } // never fewer than three
    if (!bench.size || free().length < 3) return null;
    const was = all.map(p => [p, p.refusing]);
    const back = () => { for (const [p, v] of was) { if (v === undefined) delete p.refusing; else p.refusing = v; } held = false; };
    held = true;
    try {
      const open = new Set(free().map(p => p.id));
      for (const p of all) if (!open.has(p.id)) p.refusing = true;
      const three = rawPick(state).slice();
      const keep = new Set(outs.map(x => x.inId).concat(state.userPlayerId));
      for (const o of outs) {
        if (!bench.has(o.id) || o.inId == null || !open.has(o.inId) || three.includes(o.inId)) continue;
        for (let i = three.length - 1; i >= 0; i--) if (!keep.has(three[i])) { three[i] = o.inId; break; }
      }
      if (new Set(three).size < 3) { back(); return null; }
      for (const p of all) p.refusing = !three.includes(p.id);
      return back;
    } catch (error) { back(); fail(error); return null; }
  }
  // Everything in the Hub that asks who plays. Not advance(): its daily morale check would take the marks above for real.
  const PICKS = ['userLineup', 'managerPick', 'sideLineup', 'lineupFor', 'simulateFixture', 'simulateNextGame', 'applyUserResult', 'forfeitUserSeries',
    'nextUserSeries', 'viewerAfterMatch', 'careerChatView', 'careerChatSend', 'giveTeamTalk', 'betBook', 'bettableAll', 'bettableMatches', 'betRefusal',
    'placeBet', 'botDifficultyFor', 'openUserPostPrompt'];
  function install() {
    for (const name of PICKS) {
      const original = L[name];
      if (typeof original !== 'function' || original.rlcSquad) continue;
      const extra = { rlcSquad: true };
      if (name === 'managerPick') extra.rlcRaw = original;
      L[name] = Object.assign(function (state) {
        const squad = globalThis.__rlcStory && globalThis.__rlcStory.squad;
        let undo = null;
        if (name === 'sideLineup' && squad && squad.matesOf) squad.matesOf(state);
        if (squad && squad.hold) { try { undo = squad.hold(state); } catch { undo = null; } }
        if (!undo) return original.apply(this, arguments);
        try { return original.apply(this, arguments); } finally { undo(); }
      }, original, extra);
    }
    installMates();
  }

  // ---------- your team-mates in Rocket League ----------
  // The Hub turns a rating into a bot level with the career's difficulty, for both teams alike: on Professional an 87 plays
  // like a 73, next to you too. Your team-mates get at least the level of their own rating, or half of the way there
  // (settings.mates: full, half, off). Everybody else, the sims and ranked keep the Hub's level. For every car of a match the Hub asks, in this order: talkBoostFor(match, player id),
  // effRating(player), botRating(that rating plus the match's own points, difficulty). Only those three in a row count.
  const MATE_TOP = 99;
  // Right before that it asks for your line-up, with the career: matesOf.
  const asking = { state: null, fixture: null, id: null, player: null };
  const matesOf = state => { asking.state = state; };
  const mateAsked = (fixture, id) => { asking.fixture = fixture; asking.id = id; asking.player = null; };
  const mateRated = player => { asking.player = player && asking.fixture && player.id === asking.id ? player : null; };
  function isMate(state, fixture, player) {
    const s = state && state.rlcStory;
    if (!s || !s.settings || s.settings.enabled === false || s.settings.mates === 'off') return false;
    if (state.kickoff || state.rlcRanked || fixture.kickoff || fixture.spectating || player.isUser || player.id === state.userPlayerId) return false;
    if (playerOf(state, player.id) !== player) return false;
    const side = L.sideLineup(state, fixture);
    return side.includes(state.userPlayerId) && side.includes(player.id);
  }
  function mateLevel(level, rating, difficulty) {
    const { fixture, player } = asking;
    mateAsked(null, null);
    const state = [asking.state, G().liveState].find(x => x && Array.isArray(x.fixtures) && x.fixtures.includes(fixture));
    if (!state || !fixture || !player || !difficulty || !difficulty.botSystem || !Number.isFinite(level) || !Number.isFinite(rating)) return level;
    const own = clamp(rating, 40, MATE_TOP);
    if (own <= level || !isMate(state, fixture, player)) return level;
    const plays = Math.round((state.rlcStory.settings.mates === 'half' ? (level + own) / 2 : own) * 1000) / 1000;
    console.log(`[career story] team-mate ${player.name}: plays like ${Math.round(plays * 10) / 10} (the Hub's level is ${Math.round(level * 10) / 10})`);
    return plays;
  }
  function installMates() {
    const wrap = (name, after) => {
      const original = L[name];
      if (typeof original !== 'function' || original.rlcMates) return;
      L[name] = Object.assign(function (...args) {
        const result = original.apply(this, args), squad = G().squad;
        try { return squad && squad.mateLevel ? after(squad, result, args) : result; } catch (error) { fail(error); return result; }
      }, original, { rlcMates: true });
    };
    if (!['talkBoostFor', 'effRating', 'botRating', 'sideLineup'].every(name => typeof L[name] === 'function')) return;
    wrap('talkBoostFor', (squad, result, args) => { squad.mateAsked(args[0], args[1]); return result; });
    wrap('effRating', (squad, result, args) => { squad.mateRated(args[0]); return result; });
    wrap('botRating', (squad, result, args) => squad.mateLevel(result, args[0], args[1]));
  }
  const three = state => { try { return L.userLineup(state).slice(0, 3); } catch { return []; } };

  // ---------- how everybody has been playing ----------
  const pointsOf = x => num(x.points) || num(x.goals) * 100 + num(x.assists) * 50 + num(x.saves) * 50 + num(x.shots) * 20;
  // What each of you did in the last `n` series of this club, from the real match numbers.
  function lately(state, n = 6) {
    const club = state.userTeamId, by = {};
    const mine = (state.fixtures || []).filter(f => f && f.played && (f.homeId === club || f.awayId === club) && (f.games || []).length && f.duelId == null && f.wcId == null)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id).slice(0, n);
    let wins = 0;
    for (const f of mine) {
      const home = f.homeId === club;
      if (num(home ? f.homeWins : f.awayWins) > num(home ? f.awayWins : f.homeWins)) wins++;
      for (const g of f.games) for (const x of (home ? g.homeLines : g.awayLines) || []) {
        if (!x || x.id == null) continue;
        const r = by[x.id] ||= { games: 0, goals: 0, assists: 0, saves: 0, points: 0 };
        r.games++; r.goals += num(x.goals); r.assists += num(x.assists); r.saves += num(x.saves); r.points += pointsOf(x);
      }
    }
    return { series: mine.length, wins, by };
  }
  // Where a player stands among the ones who played: 1 well ahead of the others, 0.5 the same, 0 well behind. null: too few games.
  function standing(stats, id) {
    const per = r => r.points / r.games, r = stats.by[id];
    if (!r || r.games < 3) return null;
    const others = Object.entries(stats.by).filter(([k, v]) => Number(k) !== id && v.games >= 3).map(([, v]) => per(v));
    if (!others.length) return null;
    return clamp(0.5 + (per(r) - others.reduce((a, b) => a + b, 0) / others.length) / 320, 0, 1);
  }
  const favs = state => { try { return L.managerFavs(state, clubOf(state)) || []; } catch { return []; } };
  const aff = (s, id) => num(((s.people || {})['p' + id] || {}).aff);
  function person(state, s, id) { const P = G().people; try { return P ? P.person(state, s, 'p' + id) : null; } catch { return null; } }
  function feel(state, s, id, by) { const p = person(state, s, id); if (p) p.aff = clamp(num(p.aff) + by, -100, 100); }
  function cheer(p, by) { const was = num(p.morale, 60); try { L.adjustMorale(p, by); } catch { p.morale = was + by; } if (!Number.isFinite(p.morale)) p.morale = was; p.morale = clamp(p.morale, 0, 100); }
  const warm = (p, by) => { p.form = clamp(num(p.form) + by, -5, 5); };
  const shape = p => clamp(num(p.rating) + num(p.form), 40, 99);

  // How much the manager listens to you, in points.
  function weight(state, s) {
    const me = meOf(state), last = ((s.tx || {}).form || []).slice(-6);
    let role = '';
    try { role = String(L.squadStatusKey(state) || ''); } catch { role = ''; }
    const games = last.length >= 3 ? clamp((last.reduce((a, x) => a + num(x.v), 0) / last.length - 2) * 6, -10, 14) : 0;
    return (num(state.trust) - 50) * 0.8 + clamp(num(me.form) * 2, -8, 8) + games + (role === 'key' ? 10 : three(state).includes(me.id) ? 4 : -10) - (onLoan(s) ? 8 : 0) + (G().club ? G().club.weight(state, s) : 0); // a captain counts for more
  }
  // What came of your ideas before.
  const record = q => q.news.filter(x => x.ok === true).length * 5 - q.news.filter(x => x.ok === false).length * 9;

  // ---------- what is said ----------
  const WHY = { mistakes: 'Too many mistakes', boost: 'Waits on my boost', click: 'We don\'t click', form: 'Out of form' };
  const ASK = {
    mistakes: ['Can we talk about {p}? There are too many mistakes and they cost us games. I think {r} should start.', 'I have to be honest about {p}. The same errors every series. Bench them for a bit and give {r} a go.', '{p} keeps giving the ball away in bad spots. I\'d like to try it with {r}.'],
    boost: ['{p} sits there waiting on my boost and nobody is covering. Can we try {r} in that spot?', 'The rotations with {p} aren\'t working. We end up on the same pads every time. I want to try {r}.', '{p} follows me to the boost instead of rotating. I\'d play better with {r} next to me.'],
    click: ['{p} and I just don\'t click out there. Can {r} start the next few?', 'I never know where {p} is going to be. I\'d like a run of games with {r}.', 'It isn\'t working with {p} and me. Let\'s see how it looks with {r}.'],
    form: ['{p} has been off it for a while now. I think {r} deserves the spot.', 'Have you seen how {p} has been playing lately? {r} should get a chance.', '{p} needs a break if you ask me. Start {r} for a few series.'],
    start: ['Can {r} start instead of {p}? I think it makes us better.', 'I\'d like {r} in the three with me. {p} could sit out for a bit.', 'Give {r} a run in the team, for {p}. I really think it would work.'],
    back: ['I think it\'s time {p} came back into the three.', 'Can we bring {p} back in? I was too quick with that one.', 'Let\'s have {p} back in the team.'],
    sell: ['I don\'t think {p} is right for this team. Can we move them on?', 'If there\'s a club that wants {p}, I\'d sell.', 'Honestly? We\'d be better without {p}. I think you should sell.'],
    sign: ['Have you looked at {p}? I think they\'d fit right in here.', 'If you\'re after somebody, get {p}. I\'d love to play with them.', 'I have a name for you: {p}. That\'s the player we\'re missing.']
  };
  const YES = {
    bench: ['All right. {p} sits out and {r} starts. You get three series, then I look at it again. It\'s your idea, so make it work.', 'I\'ve been thinking the same. {r} comes in for {p}. Three series, and I want to see a difference.', 'Fine, we try it your way. {r} in, {p} out. If it goes wrong, you and I are having another talk.', 'You\'ve earned a say in this. {p} goes to the bench, {r} starts the next one. Show me I\'m right to listen.'],
    back: ['Good, I was going to do that anyway. {p} is back in.', '{p} is back in from the next series. No more back and forth, please.', 'Fine by me. {p} starts again.'],
    sellOpen: ['I hear you. I\'ll put {p} on the market and see who calls.', 'I don\'t like losing people, but you have a point. I\'ll find {p} a new club.'],
    sellLater: ['I hear you. The window opens on {open}, and then {p} can go if somebody pays. Not a word about this to the others.', 'Agreed, but nothing can happen before {open}. Until then {p} is a team-mate and you treat them like one.'],
    signOpen: ['I know {p}. I like it. Give me a few days to make the calls.', 'Good shout. I\'ll get on the phone about {p} today.'],
    signLater: ['I like it. The window opens on {open}. I\'ll be on the phone about {p} that morning.', '{p}. Yes, I can see that. Nothing can happen before {open}, but it\'s at the top of my list.']
  };
  const DEAL = {
    bench: ['I\'m not benching {p} on your word alone. Win the next series and play better than {p} in it, and {r} gets the spot.', 'Show me. If you win the next one and you\'re clearly ahead of {p}, I\'ll make the change.', 'Maybe. But you first: a win in the next series with you better than {p}, and {r} starts after that.'],
    sign: ['I don\'t know {p} well enough. I\'ll have somebody watch them for two weeks, then you get your answer.', 'Interesting. Let me look at some games first. Give me two weeks on {p}.']
  };
  const NO = {
    best: ['{p} is one of the best we have, and {r} isn\'t at that level yet. No.', 'No. The gap between {p} and {r} is too big. Find a way to play together.', 'Take {p} out and we get weaker, it\'s that simple. Sort it out on the pitch.'],
    fav: ['{p} stays. I built this team around {p} and I\'m not changing that.', 'No. {p} has done a lot for me, and one complaint doesn\'t change it.', 'I trust {p}. You\'ll have to bring me more than that.'],
    win: ['We\'re winning. I don\'t touch a team that wins.', 'Look at the results. Why would I change anything now?', 'No. It works, so it stays the way it is.'],
    trust: ['You\'re not in a position to pick my team. Play well, train well, and then we can talk about things like this.', 'I pick the team. Earn my trust first, then I\'ll listen to this sort of thing.', 'That\'s a big thing to ask from where you\'re standing. Worry about your own game for now.'],
    numbers: ['I looked at the last few series. {p} is doing more than you give them credit for. No change.', 'The numbers say something else: {p} has been one of our better players lately. They stay.', 'I watched the replays. It isn\'t {p}. Maybe look at your own rotations too.'],
    short: ['We\'d have nobody left on the bench. I can\'t do that.', 'No. One flu and we can\'t field a team. First somebody has to come in.'],
    onlythree: ['There\'s nobody else who can play right now. Who do you want me to put in?', 'And who plays then? I have nobody on the bench.'],
    sell: ['No. {p} isn\'t going anywhere.', 'I\'m not selling {p} because you two don\'t get along. Talk to each other.', 'That\'s not your call, and it\'s not happening. {p} stays.'],
    sign: ['{p}? I don\'t see it. Not for this team.', 'No. That isn\'t what we need right now.', 'I appreciate it, but leave the signings to me.'],
    signTrust: ['When you\'ve shown me more, I\'ll ask you about signings myself. Until then, leave it to me.', 'I don\'t take signing tips from somebody I\'m still making my mind up about.'],
    money: ['We can\'t pay for {p}. The fee or the wage, take your pick.', 'Nice idea, wrong budget. {p} is out of our reach.'],
    full: ['We have {n} players already. Somebody would have to go first.', 'There\'s no room. {n} players is enough for me.'],
    loan: ['You\'re here on loan. Who we buy and sell is not something I discuss with you.', 'That\'s for the people who are still here next season. You\'re on loan.']
  };
  const NAG = ['I gave you my answer about {p}. Don\'t keep asking.', 'We\'ve been through this. {p}. No. Please leave it.', 'Again? My answer about {p} hasn\'t changed, and asking again doesn\'t help you.'];
  const LATER = {
    good: ['Three series without {p} and {w} of them won. You were right about that. {r} keeps the spot.', 'I have to give it to you, it works better this way. {w} wins from three. {p} stays on the bench.'],
    bad: ['Three series and {w2}. That wasn\'t it. {p} is back in, and next time think before you come to me.', 'I gave it three series because you asked. {w2}. {p} starts again.'],
    slump: ['We\'ve lost three in a row. I\'m bringing {p} back in.', 'This isn\'t working any more. {p} comes back into the three.'],
    deal: ['You said it and you showed it. {r} starts instead of {p} from the next one.', 'That\'s what I wanted to see from you. {p} sits out, {r} comes in.'],
    nodeal: ['You wanted {p} out, but I didn\'t see it in that series. Nothing changes.', 'We had a deal and that wasn\'t it. {p} keeps the place.'],
    watched: ['We watched {p}. I like what I saw. I\'m going to try and get them.', 'Two weeks of {p} games. You were right, that\'s a player for us.'],
    unwatched: ['We watched {p} for two weeks. Good player, but not for us.', 'I\'ve seen enough of {p}. It isn\'t what we need. Thanks for the tip.'],
    sold: ['It\'s done: {p} goes to {c} for {f}. Now make sure we don\'t miss them.', '{c} paid {f} for {p}. That spot is open now. I\'m counting on you.'],
    unsold: ['Nobody wants to pay for {p}. They stay, so make it work.', 'I tried, but no club came up with a real offer for {p}. They\'re staying.'],
    signed: ['{p} is ours. This was your idea, so help them settle in.', 'Done. {p} signed this morning. I want you two practising together this week.'],
    unsigned: ['{c} won\'t let {p} go. We tried.', 'No luck with {p}. {c} turned us down.'],
    fitGood: ['{p} was a good tip. The team is better for it.', 'You were right about {p}. Good signing.'],
    fitBad: ['{p} hasn\'t worked out the way you told me it would. I\'ll remember that.', 'We\'re not winning with {p}. That was your tip, just so you know.']
  };
  const TOLD = {
    angry: ['Did you tell {m} to put me on the bench? Say it to my face next time.', 'So you went to {m} behind my back. Great team-mate you are.', '{m} says it was your idea to drop me. Wow.', 'Heard it was you who wanted me out. I won\'t forget that.'],
    fair: ['{m} told me you asked for the change. I don\'t like it, but I\'ll work to get my place back.', 'Would have been nice to hear it from you first. Anyway, good luck out there.'],
    happy: ['{m} told me you put in a word for me. Thanks, I won\'t waste it.', 'I\'m starting! Heard you had something to do with that. I owe you one.', 'Finally a chance. Thanks for backing me with {m}.'],
    tip: ['Heard you told {m} to get me. Thanks! Can\'t wait to play with you.', 'So you\'re the one who wanted me here. Let\'s win something.']
  };
  const WORD = {
    ask: { mistakes: 'We need to talk about the mistakes. We keep giving games away.', boost: 'Can you stop waiting on the same boost as me? Rotate out and I\'ll find you.', click: 'We\'re not on the same page out there. Tell me what you need from me.', form: 'Everything all right? You haven\'t been yourself lately.' },
    good: ['Yeah, fair. I\'ll work on it.', 'You\'re right. I noticed it too when I watched the replay. I\'ll fix it.', 'Okay, I hear you. Let\'s run some 2s tonight and sort it out.', 'Thanks for telling me and not somebody else. I\'ll do better.'],
    bad: ['Worry about your own game.', 'Are you serious? Look at your own replays first.', 'I don\'t need a lecture from you.', 'Funny, I was going to say the same about you.']
  };
  const TRAIN = ['An hour of 2s with {p}. You know a bit better where they\'ll be.', 'You and {p} ran passing plays until they worked. It\'s starting to click.', '{p} stayed an hour longer with you. Good session.', 'You and {p} went through your last games together and fixed two rotations.'];
  // A name can end in a full stop (oaly.), so two of them become one.
  const fill = (text, v) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m).replace(/([^.])\.\.(?!\.)/g, '$1.');
  function line(s, bucket, list, v, salt) {
    const fresh = G().staff && G().staff.fresh;
    return fill((fresh ? fresh(s, 'sq:' + bucket, list, salt) : null) || list[hash(salt) % list.length], v);
  }

  // In their chat: what you said (if it was said with a button) and the answer. The answer is the decision, so it is sent
  // as it is: the AI does not get to turn a no into a yes.
  function tell(state, s, who, text, mine) {
    const P = G().people, p = P && P.person(state, s, who);
    if (!p) return false;
    const th = P.thread(s, p.key);
    if (mine) { P.push(state, s, p.key, 'me', mine); th.unread = 0; }
    th.wait = num(th.wait) + 1;
    s.talkJobs.push({ id: ++s.talkSeq, type: 'open', ask: true, fixed: true, key: p.key, reason: '', text, at: Date.now() });
    P.bump(s);
    return true;
  }
  const boss = (state, s, kind, v) => tell(state, s, 'manager', line(s, kind, LATER[kind], v, kind + ':' + state.currentDate + ':' + (v.p || '')));
  function headline(state, s, text) {
    const mo = G().moments, P = G().people, js = (P && P.JOURNALISTS) || [{ outlet: 'The Boost Report' }];
    try { if (mo && mo.mediaPost) mo.mediaPost(state, s, { headline: text, outlet: js[hash('sq:' + text) % js.length].outlet, tones: {} }); } catch (e) { fail(e); }
  }

  // ---------- asking the manager ----------
  const mates = state => { const t = clubOf(state); return ((t && t.playerIds) || []).map(id => playerOf(state, id)).filter(p => p && !p.isUser && !p.retired); };
  // Who comes in when somebody goes out: the best one who is not playing, and who was not benched by you.
  function nextIn(state, outId) {
    const now = three(state), q = (state.rlcStory || {}).squad || {}, sat = new Set((q.out || []).map(o => o.id));
    return mates(state).filter(p => p.id !== outId && !now.includes(p.id) && !sat.has(p.id) && !p.refusing && avail(state, p)).sort((a, b) => shape(b) - shape(a))[0] || null;
  }
  // The other way round: who makes room. The weaker of the other two.
  const nextOut = (state, inId) => three(state).map(id => playerOf(state, id)).filter(p => p && !p.isUser && p.id !== inId).sort((a, b) => shape(a) - shape(b))[0] || null;
  // For and against benching p for r, in points. 14 and up is a yes, down to -26 "show me first".
  function benchScore(state, s, q, p, r, why) {
    const stats = lately(state), st = standing(stats, p.id), gap = shape(p) - (r ? shape(r) : 60);
    const parts = { trust: weight(state, s), gap: -clamp(gap, -4, 14) * 2, fav: favs(state).includes(p.id) ? -9 : 0, form: -clamp(num(p.form), -4, 4) * 2,
      numbers: st == null ? 0 : (0.5 - st) * 30, win: stats.series >= 3 ? (0.5 - stats.wins / stats.series) * 22 : 0, past: record(q), why: 0 };
    if (why === 'mistakes' || why === 'form') parts.why = st == null ? 0 : st < 0.4 ? 8 : st > 0.65 ? -8 : 2;
    else if (why === 'boost') parts.why = 4;
    else if (why === 'click') parts.why = num(state.trust) >= 60 ? 6 : 0;
    parts.luck = hash(['bench', p.id, why, state.currentDate, s.seed].join(':')) % 15 - 7;
    return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
  }
  // The strongest thing against it is what the manager says.
  function whyNot(parts) {
    const worst = [['trust', parts.trust], ['best', parts.gap], ['fav', parts.fav], ['numbers', parts.numbers], ['win', parts.win]].sort((a, b) => a[1] - b[1])[0];
    return worst[1] < 0 ? worst[0] : 'best';
  }
  function asked(state, q, what, id) {
    const today = dayNum(state.currentDate);
    q.asks = q.asks.filter(a => today - a.day <= 60).slice(-30);
    return { today, nag: q.asks.some(a => a.what === what && a.id === id && a.ans === 'no' && today - a.day < ASK_AGAIN), lots: q.asks.filter(a => today - a.day <= 7).length };
  }
  function putOut(state, s, q, p, r) {
    q.out = q.out.filter(o => o.id !== p.id && !(r && o.id === r.id) && o.inId !== p.id);
    q.out.push({ id: p.id, name: p.name, inId: r ? r.id : null, inName: r ? r.name : '', date: state.currentDate, n: 0, w: 0, run: 0, done: false });
    if (q.deal && (q.deal.id === p.id || (r && q.deal.inId === r.id))) q.deal = null;
    cheer(p, -8);
    if (r) cheer(r, 8);
    const day = dayNum(state.currentDate), roll = hash(['tell', p.id, state.currentDate, s.seed].join(':')) % 100;
    if (roll < 55) q.tell.push({ id: p.id, day: day + 1, kind: 'out' });
    if (r && roll % 10 < 7) q.tell.push({ id: r.id, day: day + 1, kind: 'in' });
  }
  const takeBack = (q, id) => { q.out = q.out.filter(o => o.id !== id); };

  // A series you are in the middle of is finished by the three who started it.
  const midSeries = state => state.pendingMatch != null || (state.fixtures || []).some(f => f && !f.played && (f.games || []).length && (f.homeId === state.userTeamId || f.awayId === state.userTeamId));

  // a: { what, id, forId, why, typed }. typed: you wrote it yourself, so it is already in the chat.
  function ask(state, s, a) {
    const q = ensure(s), what = String(a.what || ''), id = Number(a.id), p = playerOf(state, id);
    if (!p || p.retired || p.isUser) return { ok: false, error: 'That player is not around any more.' };
    const team = clubOf(state), P = G().people, mate = p.teamId === state.userTeamId && !!team;
    if (!team || !P) return { ok: false, error: 'You have no club right now.' };
    if (q.club !== team.id) step(state, s, [], null); // the first time here: nothing is open yet
    if (what !== 'sign' && !mate) return { ok: false, error: `${p.name} does not play for your team.` };
    P.ensure(s);
    if (what === 'train') return train(state, s, q, p);
    if (what === 'word') return word(state, s, q, p, WHY[a.why] ? a.why : 'mistakes');
    if (!managerOf(state)) return { ok: false, error: 'You have no manager to ask.' };
    if (num(P.thread(s, 'manager').wait) > (a.typed ? 1 : 0)) return { ok: false, error: `${bossName(state)} is still answering you.` };
    if (['bench', 'start', 'back'].includes(what) && midSeries(state)) return { ok: false, error: 'Finish this series first. Nobody is changed halfway through.' };
    const trust = num(state.trust), win = windowOf(state), open = win.nextOpens ? dayText(win.nextOpens) : 'the summer', salt = [what, id, state.currentDate, num(s.talkSeq)].join(':');
    const now = three(state);
    // The one it is about: for "start FenY for Archie" that is Archie.
    const out = what === 'bench' ? p : what !== 'start' ? p : a.forId != null && now.includes(Number(a.forId)) && Number(a.forId) !== state.userPlayerId ? playerOf(state, Number(a.forId)) : nextOut(state, id);
    const other = Number(a.forId), into = what === 'start' ? p : a.forId != null && mates(state).some(x => x.id === other) && !now.includes(other) ? playerOf(state, other) : nextIn(state, id);
    const topic = what === 'start' ? 'bench' : what, about = out || p, talk = asked(state, q, topic, about.id);
    const names = { p: about.name, r: into ? into.name : 'somebody else', n: mates(state).length + 1, open };
    const end = (ans, bucket, list, fx) => {
      const kind = topic === 'bench' ? (WHY[a.why] ? a.why : what === 'start' ? 'start' : 'click') : what;
      const said = a.typed ? null : line(s, 'ask:' + kind, ASK[kind], names, salt), text = line(s, bucket, list, names, salt);
      q.asks.push({ day: talk.today, what: topic, id: about.id, ans });
      q.last = { date: state.currentDate, what: topic, id: about.id, name: about.name, ans, text, by: bossName(state) };
      tell(state, s, 'manager', text, said);
      return { ok: true, ans, text, fx: fx || null };
    };
    const no = (why, fx) => end('no', 'no:' + why, NO[why], fx);
    const lots = talk.lots >= 3 ? { trust: -1 } : null; // always something with you

    if (what === 'back') {
      if (!q.out.some(o => o.id === id)) return { ok: false, error: `${p.name} is not on the bench because of you.` };
      takeBack(q, id); feel(state, s, id, 4); cheer(p, 8);
      return end('yes', 'yes:back', YES.back);
    }
    if (topic === 'bench') {
      if (what === 'bench' && !now.includes(id)) return { ok: false, error: `${p.name} is already on the bench.` };
      if (what === 'start' && now.includes(id)) return { ok: false, error: `${p.name} is already starting.` };
      if (what === 'start' && !avail(state, p)) return { ok: false, error: `${p.name} cannot play right now.` };
      if (!out || !into) return no('onlythree');
      if (q.deal && q.deal.id === out.id) return { ok: false, error: `You have a deal about ${out.name}: win the next series and outplay ${out.name}. Then ${q.deal.inName} starts.` };
      if (talk.nag) return end('no', 'nag', NAG, { trust: -2 });
      const { total, parts } = benchScore(state, s, q, out, into, a.why);
      if (trust < 30) return no('trust', { trust: -1 }); // no say in this at all yet
      if (total >= 14) { putOut(state, s, q, out, into); return end('yes', 'yes:bench', YES.bench, lots); }
      if (total >= -26 && now.includes(state.userPlayerId)) {
        q.deal = { id: out.id, name: out.name, inId: into.id, inName: into.name, day: talk.today };
        return end('deal', 'deal:bench', DEAL.bench, lots);
      }
      return no(whyNot(parts), lots);
    }
    if (what === 'sell') {
      if (q.sale) return { ok: false, error: q.sale.id === id ? `${p.name} is already for sale.` : `${bossName(state)} is busy selling ${q.sale.name} first.` };
      if (onLoan(s)) return no('loan');
      if (talk.nag) return end('no', 'nag', NAG, { trust: -2 });
      if (mates(state).length < 4 && !q.sign) return no('short');
      const { total, parts } = benchScore(state, s, q, p, nextIn(state, id), a.why);
      const sits = q.out.some(o => o.id === id) ? 12 : now.includes(id) ? 0 : 10; // not playing anyway
      if (total + sits >= 22) {
        q.sale = { id, name: p.name, day: talk.today, ready: win.open ? talk.today + 2 + hash(salt) % 4 : null };
        return win.open ? end('yes', 'yes:sellOpen', YES.sellOpen) : end('yes', 'yes:sellLater', YES.sellLater);
      }
      const k = whyNot(parts);
      return no(k === 'trust' || k === 'fav' ? k : 'sell', trust < 35 ? { trust: -1 } : lots);
    }
    if (what === 'sign') {
      if (mate) return { ok: false, error: `${p.name} already plays for your team.` };
      if ([q.sign, q.scout].some(x => x && x.id === id)) return { ok: false, error: `${bossName(state)} is already looking at ${p.name}.` };
      if (q.sign || q.scout) return { ok: false, error: `${bossName(state)} is busy with ${(q.sign || q.scout).name} first.` };
      if (onLoan(s)) return no('loan');
      if (talk.nag) return end('no', 'nag', NAG, { trust: -2 });
      if (mates(state).length + 1 - (q.sale ? 1 : 0) >= SQUAD_MAX) return no('full');
      if (!canPay(state, q, p) || !allowed(state, p)) return no('money');
      const total = signScore(state, s, q, p), ready = !(p.teamId >= 0) || win.open;
      if (total >= 14) {
        q.sign = { id, name: p.name, day: talk.today, ready: ready ? talk.today + 2 + hash(salt) % 4 : null };
        return ready ? end('yes', 'yes:signOpen', YES.signOpen) : end('yes', 'yes:signLater', YES.signLater);
      }
      if (total >= -12) {
        q.scout = { id, name: p.name, day: talk.today, ready: talk.today + 12 + hash(salt) % 4, score: Math.round(total) };
        return end('deal', 'deal:sign', DEAL.sign);
      }
      return no(trust < 50 ? 'signTrust' : 'sign', lots);
    }
    return { ok: false, error: 'Nothing to ask.' };
  }

  // ---------- you and a team-mate ----------
  function train(state, s, q, p) {
    const today = dayNum(state.currentDate);
    if (today - num(q.trained[p.id], -99) < 4) return { ok: false, error: `You and ${p.name} practised together a few days ago.` };
    if (q.trainedOn === today) return { ok: false, error: 'You already practised with somebody today.' };
    if (aff(s, p.id) <= -40) return { ok: false, error: `${p.name} does not want to practise with you right now.` };
    q.trained[p.id] = today; q.trainedOn = today;
    feel(state, s, p.id, 4); warm(p, 0.5);
    const text = line(s, 'train', TRAIN, { p: p.name }, 'train:' + p.id + today);
    q.last = { date: state.currentDate, what: 'train', id: p.id, name: p.name, ans: 'yes', text, by: '' };
    return { ok: true, ans: 'yes', text, fx: { morale: 1 } };
  }
  function word(state, s, q, p, why) {
    const today = dayNum(state.currentDate), P = G().people, who = person(state, s, p.id);
    if (today - num(q.word[p.id], -99) < 10) return { ok: false, error: `You spoke to ${p.name} about it not long ago. Give it some time.` };
    if (!who) return { ok: false, error: 'That did not send.' };
    if (num(P.thread(s, who.key).wait)) return { ok: false, error: `${p.name} is still typing.` };
    q.word[p.id] = today;
    const chance = 0.5 + num(who.aff) / 160 + ({ professional: 0.2, chill: 0.12, goofy: 0.05, quiet: 0.05, intense: -0.12, cocky: -0.25 }[P.traits(who).temper] || 0);
    const good = hash(['word', p.id, state.currentDate, s.seed].join(':')) % 100 < clamp(chance, 0.1, 0.92) * 100;
    if (good) { warm(p, 1); feel(state, s, p.id, 2); } else { feel(state, s, p.id, -8); cheer(p, -4); }
    const text = line(s, 'word:' + (good ? 'good' : 'bad'), WORD[good ? 'good' : 'bad'], { p: p.name }, 'word:' + p.id + today);
    tell(state, s, p.id, text, WORD.ask[why]);
    q.last = { date: state.currentDate, what: 'word', id: p.id, name: p.name, ans: good ? 'yes' : 'no', text, by: p.name };
    return { ok: true, ans: good ? 'yes' : 'no', text };
  }

  // ---------- buying and selling ----------
  const round = n => Math.max(0, Math.round(n / 1000) * 1000);
  const valueOf = (state, p) => { try { return round(num(L.playerValue(state, p))); } catch { return num(p.rating) * 1000; } };
  const feeFor = (state, p) => p.teamId >= 0 ? valueOf(state, p) : 0;
  const wageFor = (state, p) => { try { return num(L.wageFor(p, state), num(p.wage, 500)); } catch { return num(p.wage, 500); } };
  function canPay(state, q, p) {
    let room = 0;
    try { room = num(L.wageRoom(state)); } catch { room = 0; }
    const going = q.sale && playerOf(state, q.sale.id);
    if (going && going.teamId === state.userTeamId) room += num(going.wage);
    return feeFor(state, p) <= num((clubOf(state) || {}).budget) * 0.85 && wageFor(state, p) <= room;
  }
  const allowed = (state, p) => { try { return !L.residencyBlock(state, clubOf(state), p); } catch { return true; } };
  function weakest(state) { const now = three(state); return mates(state).filter(p => now.includes(p.id)).sort((a, b) => num(a.rating) - num(b.rating))[0] || null; }
  function signScore(state, s, q, p) {
    const w = weakest(state);
    return weight(state, s) * 0.9 - 6 + clamp((num(p.rating) - (w ? num(w.rating) : 70)) * 3, -18, 15) + (aff(s, p.id) >= 20 ? 6 : 0) + (num(p.age) <= 20 ? 3 : 0) +
      record(q) + (mates(state).length >= 5 ? -8 : 0) + hash(['sign', p.id, state.currentDate, s.seed].join(':')) % 13 - 6;
  }
  // Players who would make sense here: from your region or without a club, good enough, and affordable. People you get on
  // with come first. Looked up once a week.
  function market(state, s, q) {
    const team = clubOf(state);
    if (!team || onLoan(s)) return [];
    const key = [Math.floor(dayNum(state.currentDate) / 7), team.id, mates(state).length, q.sale ? q.sale.id : '', Math.round(num(team.budget) / 100000)].join(':');
    const good = id => { const p = playerOf(state, id); return p && !p.retired && p.teamId !== team.id; };
    if (q.market && q.market.key === key && q.market.ids.every(good)) return q.market.ids;
    const own = mates(state).map(p => num(p.rating)).sort((a, b) => b - a), low = (own[1] || own[0] || 60) - 4, high = (own[0] || 70) + 6;
    const region = new Map((state.teams || []).filter(t => t && !t.national).map(t => [t.id, t.region])), best = [];
    for (const p of state.players || []) {
      if (!p || p.retired || p.isUser || p.teamId === team.id || num(p.rating) < low || num(p.rating) > high || !avail(state, p)) continue;
      const free = !(p.teamId >= 0);
      if (free ? p.home && p.home !== team.region : region.get(p.teamId) !== team.region) continue;
      if (!allowed(state, p) || !canPay(state, q, p)) continue;
      best.push({ id: p.id, v: num(p.rating) + clamp(aff(s, p.id) / 10, -4, 5) + hash('mk:' + key + p.id) % 5 });
    }
    q.market = { key, ids: best.sort((a, b) => b.v - a.v).slice(0, 4).map(x => x.id) };
    return q.market.ids;
  }
  const NEWS = { buy: ['{c} sign {p} from {o} for {f}', '{p} leaves {o}: {c} pay {f}', 'Done deal: {p} joins {c} from {o}', '{f} and a handshake: {p} swaps {o} for {c}'], free: ['{c} sign free agent {p}', '{p} has a new club: {c}', 'Back in a team: {p} joins {c}', '{c} pick up {p} without paying a fee'] };
  function moveNews(state, s, p, from, to, fee) {
    const list = NEWS[from ? 'buy' : 'free'];
    headline(state, s, line(s, 'news:' + (from ? 'buy' : 'free'), list, { p: p.name, c: to.name, o: from ? from.name : '', f: money(fee) }, 'news:' + p.id + state.currentDate));
  }
  function sell(state, s, q, env) {
    const x = q.sale, p = playerOf(state, x.id), team = clubOf(state), today = dayNum(state.currentDate), win = windowOf(state);
    const stays = () => { q.sale = null; boss(state, s, 'unsold', { p: x.name }); };
    if (!p || p.retired || p.teamId !== team.id) { q.sale = null; return; }
    if (!win.open) { if (x.ready) stays(); return; } // the window closed again
    if (!x.ready) { x.ready = today + 2 + hash('sale:' + p.id + today) % 4; return; }
    if (today < x.ready || busy(state, [team.id]) || mates(state).length < 4) return; // and somebody has to be left on the bench
    const value = Math.max(1000, valueOf(state, p)), buyers = [];
    for (const t of state.teams || []) {
      if (!t || t.national || t.id === team.id || t.region !== team.region || (t.playerIds || []).length >= 5) continue;
      const top = (t.playerIds || []).map(id => num((playerOf(state, id) || {}).rating)).sort((a, b) => b - a).slice(0, 3);
      // A club where they would play, and not one far below them.
      if (top.length < 2 || num(p.rating) < top[top.length - 1] - 4 || num(p.rating) > top[0] + 7 || busy(state, [t.id])) continue;
      try { if (L.residencyBlock(state, t, p)) continue; } catch { /* older Hub */ }
      const pay = Math.min(value * (0.85 + env.rand() * 0.3), num(t.budget) * 0.8);
      if (pay >= value * 0.5) buyers.push({ t, pay });
    }
    if (!buyers.length) { if (today - x.ready >= 12) stays(); return; }
    buyers.sort((m, n) => n.pay - m.pay);
    const b = buyers[Math.floor(env.rand() * Math.min(3, buyers.length))], fee = round(b.pay);
    L.completeTransfer(state, p, team, b.t, fee, 2, Math.max(num(p.wage), wageFor(state, p)), env.rand);
    q.sale = null; takeBack(q, p.id); q.market = null; if (q.deal && q.deal.id === p.id) q.deal = null;
    moveNews(state, s, p, team, b.t, fee);
    boss(state, s, 'sold', { p: p.name, c: b.t.name, f: money(fee) });
    q.news.push({ date: state.currentDate, t: `${p.name} sold to ${b.t.name}` });
  }
  function sign(state, s, q, env) {
    const x = q.sign, p = playerOf(state, x.id), team = clubOf(state), today = dayNum(state.currentDate), win = windowOf(state);
    if (!p || p.retired || p.teamId === team.id) { q.sign = null; return []; }
    const from = p.teamId >= 0 ? teamOf(state, p.teamId) : null;
    const drop = c => { q.sign = null; boss(state, s, 'unsigned', { p: x.name, c }); return []; };
    if (from && !win.open) { if (x.ready && today > x.ready) x.ready = null; return []; }
    if (!x.ready) { x.ready = today + 1 + hash('sign:' + p.id + today) % 4; return []; }
    if (today < x.ready || busy(state, [team.id].concat(from ? [from.id] : []))) return [];
    if (mates(state).length + 1 >= SQUAD_MAX) return q.sale ? [] : drop('The board');
    if (!canPay(state, q, p) || !allowed(state, p)) return drop(from ? from.name : 'The board');
    if (from && ((from.playerIds || []).length <= 3 || env.rand() > 0.82)) return drop(from.name);
    const fee = from ? Math.min(round(valueOf(state, p) * (0.95 + env.rand() * 0.15)), num(team.budget)) : 0;
    L.completeTransfer(state, p, from, team, fee, 2, wageFor(state, p), env.rand);
    q.sign = null; q.market = null;
    q.newcomer = { id: p.id, name: p.name, date: state.currentDate, n: 0, w: 0 };
    moveNews(state, s, p, from, team, fee);
    boss(state, s, 'signed', { p: p.name });
    feel(state, s, p.id, 12);
    q.tell.push({ id: p.id, day: today + 1, kind: 'tip' });
    q.news.push({ date: state.currentDate, t: `${p.name} signed${from ? ' from ' + from.name : ''}` });
    return [{ sig: 'squadNew', who: p.name, whoId: p.id, from2: from ? from.name : '' }];
  }

  // ---------- day by day ----------
  // signals: what just happened (story-engine.js). Returns new signals, for the cards.
  function step(state, s, signals, env) {
    const q = ensure(s), out = [], today = dayNum(state.currentDate), team = clubOf(state), mgr = bossName(state);
    const plainNews = () => q.news.map(x => ({ date: x.date, t: x.t })); // another manager does not hold your old ideas against you
    if (!team) { Object.assign(q, { club: null, out: [], tell: [], deal: null, sale: null, sign: null, scout: null, newcomer: null }); return out; }
    if (q.club !== team.id) Object.assign(q, { club: team.id, mgr, out: [], tell: [], asks: [], news: plainNews(), deal: null, sale: null, sign: null, scout: null, newcomer: null, market: null, last: null });
    if (q.mgr !== mgr) Object.assign(q, { mgr, out: [], asks: [], news: plainNews(), deal: null, sale: null, sign: null, scout: null, last: null });
    q.news = q.news.slice(-12);
    const here = id => { const p = playerOf(state, id); return !!p && !p.retired && p.teamId === team.id; };
    q.out = q.out.filter(o => here(o.id));
    for (const o of q.out) if (o.inId != null && !here(o.inId)) { o.inId = null; const r = nextIn(state, o.id); o.inId = r ? r.id : null; o.inName = r ? r.name : ''; }
    if (q.deal && (!here(q.deal.id) || !here(q.deal.inId) || today - q.deal.day > 45)) q.deal = null;
    if (q.newcomer && !here(q.newcomer.id)) q.newcomer = null;

    for (const x of signals) if (x.sig === 'series') seriesDone(state, s, q, x, env);

    const day = signals.find(x => x.sig === 'day');
    if (!day) return out;
    for (const t of q.tell.filter(x => x.day <= today)) if (here(t.id)) findsOut(state, s, q, t);
    q.tell = q.tell.filter(x => x.day > today);
    if (q.scout && today >= q.scout.ready) {
      const x = q.scout, p = playerOf(state, x.id);
      q.scout = null;
      if (p && !p.retired && p.teamId !== team.id) {
        const ok = env.rand() < clamp(0.5 + num(x.score) / 40, 0.15, 0.85) && canPay(state, q, p) && !q.sign;
        if (ok) q.sign = { id: x.id, name: x.name, day: today, ready: !(p.teamId >= 0) || windowOf(state).open ? today + 2 : null };
        boss(state, s, ok ? 'watched' : 'unwatched', { p: x.name });
      }
    }
    if (onLoan(s)) return out;
    if (q.sale) sell(state, s, q, env);
    if (q.sign) out.push(...sign(state, s, q, env));
    out.push(...managerAsks(state, s, q, env, day));
    return out;
  }
  function seriesDone(state, s, q, x, env) {
    const f = byId(state.fixtures, x.fixtureId), d = q.deal, today = dayNum(state.currentDate);
    if (d && f && x.appeared) {
      // "Show me first": a win, with you ahead of that team-mate.
      const sum = {};
      for (const g of f.games || []) for (const l of (f.homeId === state.userTeamId ? g.homeLines : g.awayLines) || []) if (l) sum[l.id] = num(sum[l.id]) + pointsOf(l);
      if (sum[d.id] != null) {
        const ok = x.won && num(sum[state.userPlayerId]) > sum[d.id];
        q.deal = null;
        if (ok) putOut(state, s, q, playerOf(state, d.id), playerOf(state, d.inId)); else q.asks.push({ day: today, what: 'bench', id: d.id, ans: 'no' });
        boss(state, s, ok ? 'deal' : 'nodeal', { p: d.name, r: d.inName });
        q.last = { date: state.currentDate, what: 'bench', id: d.id, name: d.name, ans: ok ? 'yes' : 'no', text: ok ? `You showed it: ${d.inName} starts for ${d.name} now.` : `${d.name} keeps the place after that series.`, by: '' };
        if (ok) return; // this series was still the old three
      }
    }
    for (const o of q.out.slice()) {
      const played = new Set();
      for (const g of (f && f.games) || []) for (const l of (f.homeId === state.userTeamId ? g.homeLines : g.awayLines) || []) if (l) played.add(l.id);
      if (played.has(o.id)) continue; // somebody was missing, so they played after all
      o.n++;
      if (x.won) { o.w++; o.run = 0; } else o.run++;
      const p = playerOf(state, o.id), v = { p: o.name, r: o.inName || 'The team', w: o.w, w2: o.w ? 'only one win' : 'no wins' };
      cheer(p, -2);
      if (!o.done && o.n >= TRIAL) {
        const ok = o.w >= 2;
        o.done = true;
        q.news.push({ date: state.currentDate, ok, t: ok ? `${o.name} on the bench worked out` : `${o.name} came back into the team` });
        boss(state, s, ok ? 'good' : 'bad', v);
        env.applyFx(state, s, { trust: ok ? 1 : -2 }, 'Your squad');
        if (!ok) { takeBack(q, o.id); cheer(p, 6); }
      } else if (o.done && o.run >= 3) { boss(state, s, 'slump', v); takeBack(q, o.id); cheer(p, 6); }
    }
    const c = q.newcomer;
    if (!c) return;
    c.n++; if (x.won) c.w++;
    if (c.n < 5) return;
    const ok = c.w >= 3;
    q.newcomer = null;
    q.news.push({ date: state.currentDate, ok, t: ok ? `${c.name} was a good signing` : `${c.name} has not worked out yet` });
    boss(state, s, ok ? 'fitGood' : 'fitBad', { p: c.name });
    env.applyFx(state, s, { trust: ok ? 1 : -2 }, 'Your squad');
  }
  // Who hears that it was you, and what they think of it.
  function findsOut(state, s, q, t) {
    const P = G().people, who = person(state, s, t.id), me = meOf(state).name, m = bossName(state), salt = t.kind + t.id + state.currentDate;
    if (!who || !P) return;
    if (t.kind === 'out') {
      if (!q.out.some(o => o.id === t.id)) return;
      const calm = num(who.aff) >= 25 || (['professional', 'chill'].includes(P.traits(who).temper) && num(who.aff) > -10);
      feel(state, s, t.id, calm ? -10 : -22);
      P.open(state, s, t.id, `${m}, your manager, put you on the bench, and you found out that it was ${me}, your own team-mate, who asked for it. ${calm ? 'You are disappointed but professional about it.' : 'You feel betrayed.'} Message them about it in one or two sentences.`,
        line(s, calm ? 'told:fair' : 'told:angry', calm ? TOLD.fair : TOLD.angry, { m }, salt), { force: true, note: `${me} asked the manager to bench me` });
    } else if (t.kind === 'in') {
      feel(state, s, t.id, 12);
      P.open(state, s, t.id, `You were on the bench and now you start, because ${me}, your team-mate, asked ${m}, the manager, to play you. Thank them in one sentence.`, line(s, 'told:happy', TOLD.happy, { m }, salt), { force: true });
    } else {
      P.open(state, s, t.id, `You just joined ${(clubOf(state) || {}).name}. ${me} plays there and told the manager to sign you. Say hi in one or two sentences.`, line(s, 'told:tip', TOLD.tip, { m }, salt), { force: true });
    }
  }

  // The manager comes to you. Only with a lot of trust, and only when you are playing well yourself.
  function playingWell(state, s) {
    const last = ((s.tx || {}).form || []).slice(-5), games = last.length >= 3 ? last.filter(x => x.ok).length / last.length : 0;
    return num((s.counters || {}).streak) > -3 && (num(meOf(state).form) >= 1 || games >= 0.6);
  }
  function managerAsks(state, s, q, env, day) {
    const today = dayNum(state.currentDate), trust = num(state.trust), now = three(state);
    if (trust < TRUST_KEEP || !managerOf(state) || today - num(q.askedYou, -99) < 30 || !now.includes(state.userPlayerId) || !playingWell(state, s) || s.queue.length > 1) return [];
    if (env.rand() > 1 - Math.pow(0.88, Math.min(7, num(day.days, 1)))) return [];
    const stats = lately(state), losing = stats.series >= 3 && stats.wins / stats.series < 0.5;
    // Somebody in the three is struggling: should they keep the place?
    const poor = q.out.length ? null : mates(state).filter(p => now.includes(p.id)).map(p => ({ p, st: standing(stats, p.id) }))
      .filter(x => x.st != null && (x.st < 0.35 || num(x.p.form) <= -2)).sort((a, b) => a.st - b.st)[0];
    const r = poor && nextIn(state, poor.p.id);
    if (r && (trust < TRUST_CALLS || losing || env.rand() < 0.5)) {
      q.askedYou = today;
      return [{ sig: 'squadKeep', who: poor.p.name, whoId: poor.p.id, inName: r.name, inId: r.id, losing, sellable: mates(state).length >= 4 && !q.sale }];
    }
    if (trust < TRUST_CALLS || q.sign || q.scout || mates(state).length + 1 >= SQUAD_MAX) return [];
    const w = weakest(state), ids = market(state, s, q).map(id => playerOf(state, id)).filter(p => p && (!w || num(p.rating) >= num(w.rating) - 1));
    if (!ids.length) return [];
    q.askedYou = today;
    const p = ids[0], alt = ids[1] || null, club = x => x && x.teamId >= 0 ? teamOf(state, x.teamId) : null, t = club(p), win = windowOf(state);
    return [{ sig: 'squadFit', who: p.name, whoId: p.id, from2: t ? t.name : '', free: !t, fee: t ? money(valueOf(state, p)) : '', friend: aff(s, p.id) >= 20, foe: aff(s, p.id) <= -20,
      alt: alt ? alt.name : '', altId: alt ? alt.id : null, altFrom: alt ? (club(alt) || {}).name || '' : '', weak: w ? w.name : '', weakId: w ? w.id : null,
      when: !t || win.open ? 'this week' : win.nextOpens ? 'when the window opens on ' + dayText(win.nextOpens) : 'when the window opens' }];
  }
  // Your answer on one of those cards.
  function act(state, s, what, c) {
    const q = ensure(s), today = dayNum(state.currentDate), open = windowOf(state).open, p = playerOf(state, Number(c.whoId)), here = x => !!x && x.teamId === state.userTeamId;
    const buy = x => { if (x && !here(x)) q.sign = { id: x.id, name: x.name, day: today, ready: !(x.teamId >= 0) || open ? today + 2 : null }; };
    const put = x => { if (here(x) && (mates(state).length >= 4 || q.sign)) q.sale = { id: x.id, name: x.name, day: today, ready: open ? today + 2 : null }; };
    if (what === 'fit-yes') buy(p);
    else if (what === 'fit-alt') buy(playerOf(state, Number(c.altId)));
    else if (what === 'fit-swap') { buy(p); put(playerOf(state, Number(c.weakId))); }
    else if (what === 'fit-no') { for (const x of mates(state)) feel(state, s, x.id, 3); }
    else if (what === 'keep-bench') { const r = playerOf(state, Number(c.inId)); if (here(p) && here(r)) putOut(state, s, q, p, r); }
    else if (what === 'keep-stay') { if (here(p)) { feel(state, s, p.id, 10); warm(p, 1); cheer(p, 5); } }
    else if (what === 'keep-sell') put(p);
    else if (what === 'new-show') { if (p) { feel(state, s, p.id, 10); cheer(p, 5); } }
    else if (what === 'new-scrim') { if (p) { feel(state, s, p.id, 3); warm(p, 1); } }
    else return false;
    s.squadView = view(state, s);
    return true;
  }

  // ---------- said in your own words ----------
  // "bench Archie", "can we play FenY instead of Archie?", "sell oaly", "sign zen". Returns what you asked for, or null.
  const plain = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // One letter off: typed (or spoken) quickly.
  function near(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, miss = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++miss > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
    return miss + (a.length - i) + (b.length - j) <= 1;
  }
  // Which word of the sentence is this player's name, or -1.
  function named(words, p) {
    const name = plain(p.name).replace(/ /g, '');
    if (name.length < 2) return -1;
    for (let i = 0; i < words.length; i++) for (let n = 1; n <= 3 && i + n <= words.length; n++) {
      const w = words.slice(i, i + n).join('');
      if (w === name || w === name + 's' || (name.length >= 4 && near(w, name))) return i;
    }
    return -1;
  }
  const reasonIn = t => /\b(boost|rotat\w*|waits?|waiting|position\w*)\b/.test(t) ? 'boost' : /\b(mistakes?|errors?|whiff\w*|throw\w*|own goals?|shit|trash|garbage|terrible|awful|bad|useless)\b/.test(t) ? 'mistakes'
    : /\b(form|slump|off it|lately)\b/.test(t) ? 'form' : /\b(click|chemistry|get on|get along|vibe)\b/.test(t) ? 'click' : null;
  function readRequest(state, s, raw) {
    const t = plain(raw), THEM = '(?:him|her|them)';
    if (!t || t.length > 300 || /^(why|who|when|where|is|was|did|does|how|what|have|has)\b/.test(t) || /\b(dont|do not|never|not) (\w+ )?(bench|sell|drop|sign|buy|start|play|bring|replace)\b/.test(t)) return null;
    const words = t.split(' '), now = three(state), q = ensure(s), why = reasonIn(t);
    const team = mates(state).map(p => ({ p, at: named(words, p) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.p);
    if (team.length) {
      const on = team.filter(p => now.includes(p.id)), off = team.filter(p => !now.includes(p.id)), has = re => re.test(t);
      if (has(new RegExp(`\\b(sell|selling|get rid|getting rid|kick|move ${THEM} on|release|let ${THEM} go|off the team|out of the (club|team))\\b`)) || has(/\bmove \w+ on\b|\blet \w+ go\b/)) return { what: 'sell', id: team[0].id, why };
      if (on.length && off.length && has(/\b(instead|replace|swap|for|over|bench|drop|start|play|put)\b/)) return { what: 'start', id: off[0].id, forId: on[0].id, why };
      const back = q.out.find(o => off.some(p => p.id === o.id));
      if (back && has(/\b(bring|put|start|play|back|return)\b/)) return { what: 'back', id: back.id };
      // "Bench Joyo" when they already sit there is passed on too: the answer is that they do.
      if (has(/\b(bench|benched|drop|dropped|sub|sit|sits|sideline|replace|take \w+ (off|out)|put \w+ on the (bench|side)|leave \w+ out|out of the (three|lineup|line up))\b/)) return { what: 'bench', id: (on[0] || off[0]).id, why };
      if (has(/\b(start|play|put|bring|chance|try|use)\b/)) return { what: 'start', id: (off[0] || on[0]).id, why };
      return null;
    }
    const m = /\b(?:sign|buy|get|bring in|go for|recruit)\b (.*)$/.exec(t);
    if (!m) return null;
    // Anybody in the world, so the name has to be there in full, and the longest and best one counts.
    const rest = ' ' + m[1] + ' ';
    const p = (state.players || []).filter(x => { if (!x || x.retired || x.isUser || x.teamId === state.userTeamId || num(x.rating) < 60) return false; const n = plain(x.name); return n.length >= 3 && rest.includes(' ' + n + ' ') && !/^(the|some|new|better|good|more|one|another|player|players|boost|ball|you|back|this|that|here|him|her|them|out|and|for)$/.test(n); })
      .sort((a, b) => b.name.length - a.name.length || num(b.rating) - num(a.rating))[0];
    return p ? { what: 'sign', id: p.id } : null;
  }

  // ---------- for the STORY page ----------
  function view(state, s) {
    const q = ensure(s), team = clubOf(state), today = dayNum(state.currentDate), P = G().people;
    if (!team) return null;
    const now = three(state), stats = lately(state), win = windowOf(state), loan = onLoan(s), spare = !!nextIn(state, null);
    const one = p => {
      const r = stats.by[p.id] || { games: 0 }, o = q.out.find(x => x.id === p.id), start = now.includes(p.id), each = v => r.games ? Math.round(v / r.games * 10) / 10 : 0, who = (s.people || {})['p' + p.id];
      return { id: p.id, name: p.name, me: !!p.isUser, rating: Math.round(num(p.rating)), form: Math.round(num(p.form)), start, feel: who && P ? P.mood(who) : 'neutral', away: !avail(state, p),
        games: r.games, g: each(r.goals), a: each(r.assists), v: each(r.saves), bench: o ? { n: o.n, w: o.w, done: !!o.done, inName: o.inName } : null, sale: !!(q.sale && q.sale.id === p.id),
        can: p.isUser ? {} : { bench: start && spare, start: !start && !o && avail(state, p), back: !!o, sell: !loan && !q.sale, train: today - num(q.trained[p.id], -99) >= 4 && q.trainedOn !== today, word: today - num(q.word[p.id], -99) >= 10 } };
    };
    const other = id => { const p = playerOf(state, id), t = p && p.teamId >= 0 ? teamOf(state, p.teamId) : null; return p ? { id, name: p.name, rating: Math.round(num(p.rating)), club: t ? t.name : '', fee: t ? money(valueOf(state, p)) : '', friend: aff(s, id) >= 20 } : null; };
    const brief = x => x ? { id: x.id, name: x.name, inName: x.inName || '', ready: !!x.ready } : null;
    return { club: team.name, mgr: managerOf(state) ? bossName(state) : '', loan, series: stats.series, trust: Math.round(num(state.trust)),
      list: (team.playerIds || []).map(id => playerOf(state, id)).filter(p => p && !p.retired).map(one).sort((a, b) => b.start - a.start || b.me - a.me || b.rating - a.rating),
      market: market(state, s, q).map(other).filter(Boolean), deal: brief(q.deal), sale: brief(q.sale), sign: brief(q.sign), scout: brief(q.scout), last: q.last || null,
      opens: !win.open && win.nextOpens ? win.nextOpens : null, why: WHY };
  }

  return { install, hold, ask, act, step, view, readRequest, benchScore, signScore, weight, lately, standing, market, ensure, three, rawPick, managerAsks, matesOf, mateAsked, mateRated, mateLevel, WHY, TRUST_CALLS, TRUST_KEEP };
}

if (typeof module !== 'undefined') module.exports = { createSquad };
