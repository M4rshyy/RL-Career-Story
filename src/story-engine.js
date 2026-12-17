'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: main-process engine.
// Runs inside the RL Career Hub main process, on top of RLCareer Overhaul.
// It watches the career state after the Hub's own engine calls, turns what changed
// into story events, and stores everything on state.rlcStory so it saves with the career.

const STORY_VERSION = '1.0.0';
const NOTE_KEY = 'rlc-story/v1';

// A title your career gives out ("RLCS 2027 Contender") is not in the game. The Hub borrows the nearest real one and
// writes its own words over it, and the story's plugin (plugin/titles.h) gives the game's title the same words during
// the match, so they do not flicker. That only works while nobody else in the match needs the same real title for
// other words, like a team-mate with the real "RLCS 2026 Contender". Here such a player gets another real title of the
// same colours, with room for the words. The numbers: how many letters fit.
const TITLE_ROOM = [
  { RLCS_2026_Contender: 19, RLCS_2025_Contender: 19, RLCS_2024_Contender: 19,
    RLCS_2026_Regional_Champion: 27, RLCS_2025_Regional_Champion: 27, RLCS_2024_Regional_Champion: 27,
    RLCS_2026_Major_1_Contender: 32, RLCS_2025_Major_1_Contender: 36, RLCS_2024_Major_1_Contender: 36,
    RLCS_2026_Major_2_Contender: 31, RLCS_2025_Major_2_Contender: 33, RLCS_2024_Major_2_Contender: 32,
    RLCS_2026_Major_1_Champion: 31, RLCS_2025_Major_1_Champion: 35, RLCS_2024_Major_1_Champion: 35,
    RLCS_2026_Major_2_Champion: 30, RLCS_2025_Major_2_Champion: 32, RLCS_2024_Major_2_Champion: 31,
    RLCS_2026_World_Championship_Contender: 38, RLCS_2025_World_Championship_Contender: 38,
    RLCS_2026_World_Champion: 24, RLCS_2025_World_Champion: 24, RLCS_2024_World_Champion: 24,
    RLCS_2026_1v1_World_Champion: 28, RLCS_2025_1v1_World_Champion: 28, RLCS_2026_2v2_World_Champion: 28 },
  { RLCS_2026_Challenger: 20, RLCS_2025_Challenger: 20, RLCS_2024_Challenger: 20 },
];
function distinctTitles(lines) {
  const rows = lines.map(line => String(line).split('\t'));
  const taken = new Map();                              // the game's title -> the words it shows in this match
  for (const [, id, words] of rows) if (id && !words) taken.set(id, '');
  const free = (id, words) => !taken.has(id) || taken.get(id) === words;
  const out = lines.slice(), later = [];
  rows.forEach(([key, id, words], i) => {
    if (!words) return;
    const family = TITLE_ROOM.find(list => id in list);
    if (!family) return;
    if (free(id, words) && family[id] >= words.length) taken.set(id, words);
    else later.push({ i, key, id, words, family });
  });
  for (const { i, key, id, words, family } of later) {
    const kind = id.replace(/^RLCS_\d+_/, '');
    const pick = Object.keys(family).filter(other => family[other] >= words.length && free(other, words))
      .sort((a, b) => (taken.get(b) === words) - (taken.get(a) === words) || b.endsWith(kind) - a.endsWith(kind) || family[a] - family[b])[0];
    if (!pick) continue;                                // as the Hub had it
    taken.set(pick, words);
    out[i] = [key, pick, words].join('\t');
  }
  return out;
}

function installStory(league, catalogue, moments, people, voice, extra) {
  const L = league;
  if (!L || typeof L.advance !== 'function' || typeof L.setDayNote !== 'function') return 'waiting-engine';
  const G = globalThis.__rlcStory || (globalThis.__rlcStory = {});
  G.version = STORY_VERSION;
  G.catalogue = catalogue;
  G.moments = moments || null;
  G.people = people || null;
  G.staff = (people && people.staff) || null;
  // How people word things on Socials (never the same wording twice).
  if (!voice && typeof require === 'function') { try { voice = require('./story-voice.js').createVoice(); } catch { voice = null; } }
  G.voice = voice || G.voice || null;
  // The build-up to big matches (extra.buildup), the season review (extra.review), transfers and loans (extra.transfers).
  const part = (made, file, create) => {
    if (made) return made;
    if (typeof require === 'function') { try { return require(file)[create](L); } catch { return null; } }
    return null;
  };
  G.buildup = part(extra && extra.buildup, './story-buildup.js', 'createBuildup') || G.buildup || null;
  G.review = part(extra && extra.review, './story-review.js', 'createReview') || G.review || null;
  G.transfers = part(extra && extra.transfers, './story-transfers.js', 'createTransfers') || G.transfers || null;
  // Your squad: who is benched, sold or signed because you asked (extra.squad). It changes which three the Hub picks.
  G.squad = part(extra && extra.squad, './story-squad.js', 'createSquad') || G.squad || null;
  // One match in the early rounds (extra.rounds; it needs the Hub's tournament module).
  if (extra && extra.rounds) { G.rounds = extra.rounds; try { G.rounds.install(); } catch (error) { G.lastError = String(error && error.stack || error); } }
  G.club = extra && extra.club || null; // your part in the club: captain, promises, money, your own events
  if (G.squad) { try { G.squad.install(); } catch (error) { G.lastError = String(error && error.stack || error); } }
  // Your answers on Socials: written for each post, and graded on how well they fit it.
  G.replies = part(extra && extra.replies, './story-replies.js', 'createReplies') || G.replies || null;
  // Fairer sims of your own matches (extra.sim; it needs the Hub's sim model, so there is no fallback).
  if (extra && extra.sim) { G.sim = extra.sim; try { G.sim.install(); } catch (error) { G.lastError = String(error && error.stack || error); } }
  G.replyPlans ||= {};
  // The career the Hub is working on right now: conversations finish on it after the AI has answered.
  const live = state => { if (state && typeof state === 'object' && Array.isArray(state.players)) globalThis.__rlcStory.liveState = state; };
  G.noteLive = live;
  G.core = createCore(L, () => G.catalogue);

  // The titles on the scoreboard: one of the game's own for each of your career's (see distinctTitles).
  G.titles = distinctTitles;
  if (typeof L.matchTitleLines === 'function' && !L.matchTitleLines.rlcStory) {
    const original = L.matchTitleLines;
    L.matchTitleLines = Object.assign(function (...args) {
      const lines = original.apply(this, args);
      try { return Array.isArray(lines) ? globalThis.__rlcStory.titles(lines) : lines; }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); return lines; }
    }, original, { rlcStory: true });
  }

  // Wrap once. Wrappers look up G.core at call time, so re-injecting newer code upgrades the logic
  // without stacking wrappers.
  if (!L.advance.rlcStory) {
    const watched = ['advance', 'applyUserResult', 'applySeriesResult', 'simulateFixture', 'simulateNextGame',
      'forfeitUserSeries', 'nextUserSeries', 'startNextSeason', 'answerCareerOffer', 'setTransferRequest',
      'proposeContract', 'answerContractCounter', 'joinFreeAgentClub', 'settleToday', 'recordGame'];
    let depth = 0;
    for (const method of watched) {
      const original = L[method];
      if (typeof original !== 'function') continue;
      L[method] = Object.assign(function (state, ...args) {
        try { globalThis.__rlcStory.noteLive(state); } catch { /* older copy */ }
        // On loan some things wait until you are back at your own club.
        if (depth === 0) {
          try { const stop = globalThis.__rlcStory.core.before && globalThis.__rlcStory.core.before(state, method); if (stop) return stop; }
          catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        }
        depth++;
        let result;
        try { result = original.call(this, state, ...args); }
        finally { depth--; }
        if (depth === 0) {
          try { globalThis.__rlcStory.core.observe(state, method); }
          catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        }
        return result;
      }, original, { rlcStory: true });
    }
    const migrate = L.migrateState;
    if (typeof migrate === 'function') {
      L.migrateState = Object.assign(function (state, ...args) {
        const result = migrate.call(this, state, ...args);
        try { globalThis.__rlcStory.core.baseline(result && typeof result === 'object' ? result : state); }
        catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        return result;
      }, migrate, { rlcStory: true });
    }
    const note = L.setDayNote;
    L.setDayNote = Object.assign(function (state, day, text) {
      if (day !== NOTE_KEY) return note.apply(this, arguments);
      try { globalThis.__rlcStory.noteLive(state); } catch { /* older copy */ }
      try { return globalThis.__rlcStory.core.request(state, text); }
      catch (error) {
        globalThis.__rlcStory.lastError = String(error && error.stack || error);
        return { ok: false, rlcStoryError: 'Story request failed.' };
      }
    }, note, { rlcStory: true });
  }
  // Simulated drills can come out with the top grade, and any drill that reaches the manager's target ticks it off at once.
  if (typeof L.simulateDrill === 'function' && !L.simulateDrill.rlcStory) {
    const simulate = L.simulateDrill;
    L.simulateDrill = Object.assign(function (state, kind, map) {
      const G = globalThis.__rlcStory, run = (k, m) => simulate.call(this, state, k, m);
      let result;
      if (G.core.simulateDrill) result = G.core.simulateDrill(state, kind, map, run); else result = run(kind, map);
      try { if (result && result.ok) G.core.afterDrill(state); }
      catch (error) { G.lastError = String(error && error.stack || error); }
      return result;
    }, simulate, { rlcStory: true });
  }
  if (typeof L.applyDrillSession === 'function' && !L.applyDrillSession.rlcStory) {
    const apply = L.applyDrillSession;
    L.applyDrillSession = Object.assign(function (state) {
      const result = apply.apply(this, arguments);
      try { if (result) globalThis.__rlcStory.core.afterDrill(state); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      return result;
    }, apply, { rlcStory: true });
  }
  // A promise in a post of yours is written down, like one to a journalist.
  if (typeof L.postTweet === 'function' && !L.postTweet.rlcStory) {
    const post = L.postTweet;
    L.postTweet = Object.assign(function (state, text) {
      const result = post.apply(this, arguments);
      try { if (result && result.ok && globalThis.__rlcStory.core.heard) globalThis.__rlcStory.core.heard(state, String(text || ''), 'social'); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      return result;
    }, post, { rlcStory: true });
  }
  // Socials: story posts get reply options that fit them, and replying to them moves the story.
  if (typeof L.replyToPost === 'function' && !L.replyToPost.rlcStory) {
    const options = L.replyOptions;
    if (typeof options === 'function') {
      L.replyOptions = Object.assign(function (state, id) {
        try { const custom = globalThis.__rlcStory.core.replyOptions(state, id); if (custom) return custom; }
        catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        const list = options.apply(this, arguments);
        // The Hub's own answers: any you've already used or been offered is swapped for a fresh one.
        try { return globalThis.__rlcStory.core.freshOptions(state, id, list) || list; }
        catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); return list; }
      }, options, { rlcStory: true });
    }
    const reply = L.replyToPost;
    L.replyToPost = Object.assign(function (state, id, text, tone) {
      const result = reply.apply(this, arguments);
      if (result && result.ok) {
        try { globalThis.__rlcStory.core.afterReply(state, id, tone, result); }
        catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        try { globalThis.__rlcStory.core.tidyPosts(state); }
        catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      }
      return result;
    }, reply, { rlcStory: true });
  }
  return 'story-installed';
}

function createCore(L, getCatalogue) {
  const FOLLOWER_MARKS = [1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
  const GOAL_MARKS = [25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];
  const RATING_MARKS = [60, 65, 70, 75, 80, 85, 90, 95];
  const GAP_DAYS = { low: 6, normal: 3, high: 1 };
  const DAY_CHANCE = { low: 0.03, normal: 0.06, high: 0.12 };
  const QUEUE_MAX = 4;
  const LOG_MAX = 300;

  const num = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const COMMON_WORDS = new Set(('the a an and or but if so to of in on at by for with from up down out over under again then once here there when where why how all any both each few more most other some such no nor not only own same than too very can will just should now easy big hard good bad best top first last next new old one two three win won lose lost play game team season major open final fast slow clean dirty real fake hot cold free fire light dark gold silver lucky nice cool calm crazy wild sick insane fair cute').split(' '));
  const hashText = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const dayNum = iso => {
    const t = Date.parse(String(iso || '') + 'T00:00:00Z');
    return Number.isFinite(t) ? Math.round(t / 86400000) : 0;
  };
  const playerCareer = state => {
    if (typeof L.isPlayerCareer === 'function') {
      try { return !!L.isPlayerCareer(state); } catch { /* fall through */ }
    }
    return state && state.mode === 'player';
  };
  const byId = (list, id) => Array.isArray(list) ? list.find(item => item && item.id === id) : undefined;
  const teamOf = (state, id) => {
    try { return L.teamById(state, id) || byId(state.teams, id); } catch { return byId(state.teams, id); }
  };
  const playerOf = (state, id) => {
    try { return L.playerById(state, id) || byId(state.players, id); } catch { return byId(state.players, id); }
  };
  const me = state => playerOf(state, state.userPlayerId);
  const roleKey = state => {
    try { return String(L.squadStatusKey(state) || ''); } catch { return ''; }
  };
  const isStarterRole = role => role === 'starter' || role === 'key' || role === 'star' || role === 'captain';
  const fmtMoney = n => {
    try { return L.fmtMoney(Math.round(n)); } catch { return '$' + Math.round(n); }
  };
  const fmtCount = n => {
    try { return L.fmtFollowers(Math.round(n)); } catch { return String(Math.round(n)); }
  };

  // ---------- drills ----------
  // A simulated drill is an A or better one time in five. Otherwise the Hub grades it as it always does.
  // Above the A there are three grades you only get by simulating, each rarer and worth more: [grade, chance, XP, form].
  // The roll belongs to the week and the map, like the Hub's own, so reopening the game doesn't roll again.
  const TOP_DRILLS = [['S+', 0.01, 4, 2], ['S', 0.025, 2.2, 1], ['A+', 0.05, 1.5, 0], ['A', 0.115, 1, 0]];
  function topDrill(state, map) {
    const s = ensure(state);
    const week = (L.drillWeek(state) || {}).key || state.currentDate;
    let roll = state.drillTest ? Math.random() : hashText(hashText('top-drill:' + s.careerId + ':' + week) + ':' + map) / 4294967296;
    for (const top of TOP_DRILLS) { if (roll < top[1]) return top; roll -= top[1]; }
    return null;
  }
  // The Hub graded it A; above that, the extra is added. Its drill log keeps the A, so the manager's targets and the
  // season's goals count it. Trust stays what an A gives.
  function raiseDrill(state, player, result, [grade, , times, form]) {
    const got = result && result.ok && result.result;
    if (!got || got.grade !== 'A' || grade === 'A') return;
    const xp = Math.round(num(got.xp) * times), was = got.xp;
    L.grantXp(state, xp - num(was));
    if (form) { const before = num(player.form); player.form = clamp(before + form, -5, 5); got.form = num(got.form) + player.form - before; }
    got.xp = xp;
    got.grade = got.rlcGrade = grade; // the same object as the week's result on the Training page
    const last = (state.drillLog || [])[state.drillLog.length - 1];
    if (last && last.simulated) last.rlcGrade = grade;
    const mail = (state.inbox || []).slice().reverse().find(m => m && m.type === 'training');
    if (mail) {
      const signed = v => (v >= 0 ? '+' : '') + v;
      mail.title = String(mail.title).replace(/A(?=[^A-Za-z]*$)/, grade);
      mail.body = `A run like that comes along once in ${{ 'A+': 'twenty', S: 'forty', 'S+': 'a hundred' }[grade]} simulated drills: XP ${signed(xp)}, form ${signed(num(got.form))}, trust ${signed(num(got.trust))}.`;
    }
  }
  function simulateDrill(state, kind, map, run) {
    let id = map || null, player = null, top = null;
    try {
      if (!playerCareer(state)) return run(kind, map);
      const of = id ? { id } : L.drillMapOf(state, kind);
      id = of && of.id;
      player = me(state);
      top = id && player ? topDrill(state, id) : null;
      if (!top) return run(kind, map);
    } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); return run(kind, map); }
    // The Hub works the grade out from your rating, and never above one grade under your best run on the map.
    // So for this one run it reads a top rating once and doesn't see those runs; pay, trust and the mail are all its own.
    const rating = player.rating, log = state.drillLog || [];
    const real = value => Object.defineProperty(player, 'rating', { value, writable: true, enumerable: true, configurable: true });
    state.drillLog = log.filter(x => x.map !== id || x.simulated);
    const shown = state.drillLog.length;
    Object.defineProperty(player, 'rating', { configurable: true, enumerable: true, get: () => { real(rating); return 200; }, set: real });
    let result;
    try { result = run(kind, id); }
    finally {
      const own = Object.getOwnPropertyDescriptor(player, 'rating');
      if (own && own.get) real(rating);
      state.drillLog = log.concat(state.drillLog.slice(Math.min(shown, 79))).slice(-80);
    }
    try { raiseDrill(state, player, result, top); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    return result;
  }
  // The manager's drill target ("a B or better in each of your next two drills"): the Hub only looks at it when the next
  // day starts, so it sat at "2 of 2". Simulated drills count like played ones; a target you've reached is ticked off now.
  function drillTargetMet(state) {
    const target = state.careerChat && state.careerChat.target;
    if (!target || target.clubId !== state.userTeamId || !['drill-grade', 'drill-top'].includes(target.kind)) return false;
    const old = target.drillsSeen == null;
    const list = (state.drillLog || []).filter(x => x.date && (old ? x.date > target.since : x.date >= target.since)).slice(old ? 0 : target.drillsSeen).slice(0, 2);
    return target.kind === 'drill-top' ? list.some(x => x.rank === 1) : list.filter(x => x.grade === 'A' || x.grade === 'B').length >= 2;
  }
  function afterDrill(state) {
    if (!playerCareer(state)) return false;
    if (typeof L.settleObjectives === 'function') L.settleObjectives(state);
    if (!drillTargetMet(state) || typeof L.processCareerChat !== 'function') return false;
    L.processCareerChat(state);
    return true;
  }

  function ensure(state) {
    let s = state.rlcStory;
    if (!s || typeof s !== 'object' || s.v !== 1) {
      s = state.rlcStory = {
        v: 1, snap: null, queue: [], log: [], flags: {}, counters: {}, cool: {}, seen: {},
        rival: null, nemesis: {}, clubs: [], seasons: {}, seed: 0x2f6b1d ^ (num(state.userPlayerId) * 7919),
        nextId: 1, lastCard: -99, lastRandom: -99, seenLog: 0,
        settings: { enabled: true, popups: true, freq: 'normal', careerName: true, photo: true, mates: 'full', rounds: 'one', posts: 'few', wheel: true }
      };
    }
    s.queue ||= []; s.log ||= []; s.flags ||= {}; s.counters ||= {}; s.cool ||= {}; s.seen ||= {};
    s.nemesis ||= {}; s.clubs ||= []; s.seasons ||= {};
    s.settings = Object.assign({ enabled: true, popups: true, freq: 'normal', careerName: true, photo: true, mates: 'full', rounds: 'one', posts: 'few', wheel: true }, s.settings || {});
    s.beefs ||= {}; s.chem ||= {}; s.rl ||= {}; s.followups ||= []; s.pendingSignals ||= []; s.replies ||= []; s.toasts ||= [];
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (P) P.ensure(s);
    // Every career has its own mark, so nothing that is kept outside the save (your in-game matches) goes to the wrong one.
    if (!s.careerId) {
      s.careerId = Date.now().toString(36) + '-' + Math.floor(Math.random() * 0xffffffff).toString(36);
      const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
      if (m && m.dropBorrowed) { try { m.dropBorrowed(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    }
    return s;
  }

  function rand(s) {
    // xorshift32, persisted so the story is reproducible from a save.
    let x = (s.seed >>> 0) || 0x9e3779b9;
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    s.seed = x;
    return x / 4294967296;
  }

  function clubFixture(f, teamId) {
    return f && (f.homeId === teamId || f.awayId === teamId) && f.duelId == null && f.wcId == null &&
      (f.mode == null || f.mode === 'club' || f.mode === '3v3');
  }

  function metrics(state) {
    const p = me(state);
    if (!p) return null;
    const teamId = p.teamId;
    const played = [];
    for (const f of state.fixtures || []) if (f.played && clubFixture(f, teamId)) played.push(f.id);
    const done = [];
    const field = [];
    for (const e of state.events || []) {
      if (e.stage === 'done') done.push(e.id);
      if (Array.isArray(e.field) && e.field.includes(teamId)) field.push(e.id);
    }
    const offers = ((state.careerMove && state.careerMove.offers) || [])
      .filter(o => o && o.status !== 'expired' && o.status !== 'declined' && o.status !== 'rejected').map(o => o.id);
    const standing = state.standing || {};
    return {
      date: state.currentDate, season: num(state.season, 1), teamId, role: roleKey(state),
      trust: num(state.trust), pressure: num(standing.pressure), warnedOn: standing.warnedOn || null,
      listedOn: standing.listedOn || null, verdict: standing.verdict || null,
      rating: num(p.rating), followers: num(p.followers), age: num(p.age),
      goals: num(p.career && p.career.goals) + num(p.season && p.season.goals),
      titles: Array.isArray(p.titles) ? p.titles.length : 0, offers,
      signedOn: (state.careerContract && state.careerContract.signedOn) || null,
      played, done, field, moraleStage: p.moraleStage || '', retired: !!p.retired
    };
  }

  // ---------- context for event text ----------
  function baseCtx(state, s) {
    const p = me(state) || {};
    const team = teamOf(state, p.teamId) || {};
    const pron = String(state.pronoun || 'they');
    const P = pron === 'he' ? ['he', 'him', 'his', "he's"] : pron === 'she' ? ['she', 'her', 'her', "she's"] : ['they', 'them', 'their', "they're"];
    let agent = null;
    try { agent = L.agentOf(state); } catch { /* optional */ }
    const mates = (team.playerIds || []).map(id => playerOf(state, id)).filter(x => x && !x.isUser && !x.retired);
    mates.sort((a, b) => num(b.rating) - num(a.rating));
    const rival = s.rival ? playerOf(state, s.rival.id) : null;
    return {
      me: p.name || 'You', club: team.name || 'your club', clubShort: team.abbrev || team.name || 'your club',
      mgr: (team.manager && team.manager.name) || 'the manager', agent: (agent && agent.name) || 'your agent',
      they: P[0], them: P[1], their: P[2], theyre: P[3],
      season: num(state.season, 1), date: state.currentDate, age: num(p.age), rating: num(p.rating),
      followers: fmtCount(num(p.followers)), wage: num(p.wage, 300),
      mate: mates[0] ? mates[0].name : 'your teammate', mate2: mates[1] ? mates[1].name : 'your other teammate',
      mateId: mates[0] ? mates[0].id : null,
      contractLeft: num(p.contractSeasons, 9), hasClub: p.teamId != null && p.teamId >= 0 && !!team.name,
      rivalName: rival ? rival.name : null,
      bigClub: (() => {
        // The strongest team that is not yours: who would come knocking.
        const strength = t => { const r = (t.playerIds || []).map(id => num((playerOf(state, id) || {}).rating)).sort((a, b) => b - a).slice(0, 3); return r.length ? r.reduce((x, y) => x + y, 0) / r.length : 0; };
        const list = (state.teams || []).filter(t => t && t.id !== p.teamId && t.name && (t.playerIds || []).length >= 3).sort((a, b) => strength(b) - strength(a));
        return list.length ? list[hashText(String(state.season) + ':' + p.id) % Math.min(3, list.length)].name : null;
      })(),
      rival: rival ? rival.name : (s.rival && s.rival.name) || 'your rival',
      rivalClub: rival ? ((teamOf(state, rival.teamId) || {}).name || 'their club') : 'their club',
      flags: s.flags, counters: s.counters, fmtMoney, fmtCount
    };
  }

  // ---------- signals ----------
  function seriesFacts(state, s, f, p) {
    const teamId = p.teamId;
    const home = f.homeId === teamId;
    const myWins = num(home ? f.homeWins : f.awayWins);
    const oppWins = num(home ? f.awayWins : f.homeWins);
    const oppId = home ? f.awayId : f.homeId;
    const opp = teamOf(state, oppId) || {};
    const myTeam = teamOf(state, teamId) || {};
    let goals = 0, assists = 0, saves = 0, shots = 0, appeared = false, ot = 0;
    const oppGoals = {};
    for (const g of f.games || []) {
      if (g.overtime) ot++;
      const mine = (home ? g.homeLines : g.awayLines) || [];
      const theirs = (home ? g.awayLines : g.homeLines) || [];
      for (const line of mine) {
        if (line && line.id === p.id) {
          appeared = true;
          goals += num(line.goals); assists += num(line.assists); saves += num(line.saves); shots += num(line.shots);
        }
      }
      for (const line of theirs) if (line && line.id != null) oppGoals[line.id] = num(oppGoals[line.id]) + num(line.goals);
    }
    if (f.userPlayed) appeared = true;
    let star = null;
    if (f.mvpId != null && oppGoals[f.mvpId] != null) star = f.mvpId;
    else {
      let best = -1;
      for (const [id, n] of Object.entries(oppGoals)) if (n > best) { best = n; star = Number(id); }
    }
    const starP = star != null ? playerOf(state, star) : null;
    const event = byId(state.events, f.eventId) || {};
    const avg = team => {
      // The team's saved line-up is only its first three players; the Hub picks the real one.
      let ids = null;
      try { if (team.id != null && !team.national) ids = team.id === state.userTeamId ? L.userLineup(state) : L.autoLineup(state, team); } catch { ids = null; }
      ids = (ids && ids.length ? ids : team.playerIds || []).slice(0, 3);
      const r = ids.map(id => num((playerOf(state, id) || {}).rating)).filter(Boolean);
      return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
    };
    const slot = String(f.slotId || '');
    return {
      fixtureId: f.id, won: myWins > oppWins, myWins, oppWins, score: myWins + '-' + oppWins,
      swept: myWins === 0 && oppWins >= 2, sweep: oppWins === 0 && myWins >= 2,
      oppId, opp: opp.name || 'the opposition', oppShort: opp.abbrev || opp.name || 'them',
      appeared, goals, assists, saves, shots, mvp: f.mvpId === p.id, ot,
      oppStar: starP ? starP.name : null, oppStarId: starP ? starP.id : null, oppStarGoals: star != null ? num(oppGoals[star]) : 0,
      event: event.name || 'the event', eventKind: event.kind || '', stage: f.stage || '',
      isFinal: f.stage === 'final' || /final$/i.test(slot) && !/semi|quarter|qf|sf/i.test(slot),
      bigStage: event.kind === 'major' || event.kind === 'worlds',
      upset: avg(opp) - avg(myTeam) >= 4, bestOf: num(f.bestOf, 5), played: !!f.userPlayed
    };
  }

  function updateCounters(s, sf, state) {
    const c = s.counters;
    c.series = num(c.series) + 1;
    c.streak = sf.won ? Math.max(0, num(c.streak)) + 1 : Math.min(0, num(c.streak)) - 1;
    c.bestStreak = Math.max(num(c.bestStreak), c.streak);
    c.benchRun = sf.appeared ? 0 : num(c.benchRun) + 1;
    c.quietRun = sf.appeared ? (sf.goals <= 1 ? num(c.quietRun) + 1 : 0) : num(c.quietRun);
    c.appearRun = sf.appeared ? num(c.appearRun) + 1 : 0;
    c.teamLoss ||= {};
    c.teamLoss[sf.oppId] = sf.won ? 0 : num(c.teamLoss[sf.oppId]) + 1;
    sf.teamLossRun = c.teamLoss[sf.oppId];
    sf.streak = c.streak;
    sf.benchRun = c.benchRun;
    sf.quietRun = c.quietRun;
    // Season ledger used by the season review.
    const season = s.seasons[state.season] ||= { w: 0, l: 0, goals: 0, mvps: 0, played: 0, cards: 0, choices: [] };
    if (sf.won) season.w++; else season.l++;
    if (sf.appeared) { season.played++; season.goals += sf.goals; }
    if (sf.mvp) season.mvps++;
    // Nemesis tracking: opposition players who hurt you in defeats.
    if (sf.appeared && !sf.won && sf.oppStarId != null && sf.oppStarGoals >= 2) {
      s.nemesis[sf.oppStarId] = num(s.nemesis[sf.oppStarId]) + 1;
    }
    // Rivalry meetings.
    const rp = s.rival ? playerOf(state, s.rival.id) : null;
    sf.rivalMeet = !!(sf.appeared && rp && rp.teamId === sf.oppId && !rp.retired);
    if (sf.rivalMeet) {
      s.rival.meet = num(s.rival.meet) + 1;
      if (sf.won) s.rival.w = num(s.rival.w) + 1; else s.rival.l = num(s.rival.l) + 1;
      sf.rivalW = s.rival.w || 0; sf.rivalL = s.rival.l || 0; sf.rivalMeets = s.rival.meet;
    }
    sf.formerClub = s.clubs.some(entry => entry.id === sf.oppId && entry.left);
  }

  function diff(state, s, prev, now) {
    const signals = [];
    const p = me(state);
    if (!p) return signals;
    // The clubs you have played a series for. In careers from before this: the ones you left, and this one if you have played here.
    if (!Array.isArray(s.startedFor)) {
      const seen = new Set(prev.played), loan = s.tx && s.tx.loan;
      s.startedFor = s.clubs.filter(c => c.left && c.id !== prev.teamId).map(c => c.id);
      if (loan) s.startedFor.push(loan.parent);
      if (s.counters.startedHere || (state.fixtures || []).some(f => seen.has(f.id) && clubFixture(f, prev.teamId) && seriesFacts(state, s, f, p).appeared)) s.startedFor.push(prev.teamId);
    }
    const knownHere = s.startedFor.includes(now.teamId);
    if (now.season !== prev.season) {
      signals.push({ sig: 'season', from: prev.season, to: now.season });
      s.counters.streak = 0;
      s.counters.teamLoss = {};
    }
    const moved = now.teamId !== prev.teamId;
    if (moved) {
      const oldTeam = teamOf(state, prev.teamId) || {};
      const newTeam = teamOf(state, now.teamId) || {};
      for (const entry of s.clubs) if (entry.id === prev.teamId && !entry.left) entry.left = now.date;
      s.clubs.push({ id: now.teamId, name: newTeam.name || '', joined: now.date });
      s.counters.streak = 0; s.counters.benchRun = 0; s.counters.appearRun = 0;
      signals.push({ sig: 'move', oldClub: oldTeam.name || 'your old club', newClub: newTeam.name || 'your new club' });
    }
    // New series. Not on the day you moved: the new club's earlier fixtures were never yours. The rest of today's
    // news (a new contract, milestones) still counts.
    if (!moved && now.season === prev.season) {
      const seen = new Set(prev.played);
      const fresh = (state.fixtures || []).filter(f => f.played && clubFixture(f, now.teamId) && !seen.has(f.id));
      fresh.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id);
      for (const f of fresh) {
        const sf = seriesFacts(state, s, f, p);
        updateCounters(s, sf, state);
        if (sf.appeared && !s.startedFor.includes(now.teamId)) { s.startedFor.push(now.teamId); sf.firstForClub = true; }
        signals.push(Object.assign({ sig: 'series' }, sf));
      }
    }
    if (prev.role && now.role && prev.role !== now.role) {
      signals.push({ sig: 'role', from: prev.role, to: now.role, dropped: isStarterRole(prev.role) && !isStarterRole(now.role),
        recalled: knownHere && !isStarterRole(prev.role) && isStarterRole(now.role) }); // "back" in the three: only where you were in it before
    }
    if (prev.trust >= 25 && now.trust < 25) signals.push({ sig: 'trust', dir: 'low', trust: now.trust });
    if (prev.trust < 60 && now.trust >= 60) signals.push({ sig: 'trust', dir: 'high', trust: now.trust });
    if (!prev.warnedOn && now.warnedOn) signals.push({ sig: 'standing', kind: 'warned' });
    if (!prev.listedOn && now.listedOn) signals.push({ sig: 'standing', kind: 'listed' });
    for (const id of now.offers) {
      if (prev.offers.includes(id)) continue;
      const offer = byId(state.careerMove && state.careerMove.offers, id);
      if (!offer) continue;
      const club = teamOf(state, offer.clubId) || {};
      signals.push({ sig: 'offer', offerClub: club.name || 'a rival club', offerRole: offer.role || 'squad', offerWage: num(offer.wage), offerId: id });
    }
    if (now.signedOn && now.signedOn !== prev.signedOn) signals.push({ sig: 'contract' });
    for (const mark of RATING_MARKS) if (prev.rating < mark && now.rating >= mark) signals.push({ sig: 'rating', mark, up: true });
    for (const mark of FOLLOWER_MARKS) if (prev.followers < mark && now.followers >= mark) signals.push({ sig: 'followers', mark, markText: fmtCount(mark) });
    for (const mark of GOAL_MARKS) if (prev.goals < mark && now.goals >= mark) signals.push({ sig: 'goals', mark });
    if (now.titles > prev.titles) {
      const t = (p.titles || [])[p.titles.length - 1] || {};
      signals.push({ sig: 'title', titleKey: t.k || '' });
    }
    const moraleRank = { happy: 4, settled: 3, restless: 2, angry: 1, wantsout: 0 };
    if (moraleRank[now.moraleStage] != null && moraleRank[prev.moraleStage] != null &&
        moraleRank[now.moraleStage] < moraleRank[prev.moraleStage] && moraleRank[now.moraleStage] <= 2) {
      signals.push({ sig: 'morale', stage: now.moraleStage });
    }
    // Events about to start that we are in.
    const today = dayNum(now.date);
    for (const e of state.events || []) {
      if (!Array.isArray(e.field) || !e.field.includes(now.teamId) || e.stage === 'done') continue;
      const start = dayNum(e.startDate);
      if (start - today <= 4 && start - today >= -1 && !s.seen['soon:' + e.id]) {
        s.seen['soon:' + e.id] = 1;
        signals.push({ sig: 'eventSoon', event: e.name, eventKind: e.kind, eventId: e.id,
          bigStage: e.kind === 'major' || e.kind === 'worlds', international: !!e.international });
      }
    }
    for (const id of now.done) {
      if (prev.done.includes(id)) continue;
      const e = byId(state.events, id);
      if (!e || !Array.isArray(e.field) || !e.field.includes(now.teamId)) continue;
      const row = (e.standings || []).find(r => r && r.teamId === now.teamId) || {};
      const fieldSize = e.field.length || 16;
      signals.push({ sig: 'eventDone', event: e.name, eventKind: e.kind, eventId: e.id,
        champion: e.championId === now.teamId, place: num(row.placement, fieldSize), fieldSize,
        prize: num(row.prize), bigStage: e.kind === 'major' || e.kind === 'worlds',
        mvpMe: e.mvpId === p.id });
    }
    if (now.date !== prev.date) signals.push({ sig: 'day', days: Math.max(1, today - dayNum(prev.date)) });
    return signals;
  }

  function runMoments(state, s) {
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    if (!m) return [];
    try { return m.poll(state, s, () => baseCtx(state, s)) || []; }
    catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); return []; }
  }

  // ---------- the main loop ----------
  function baseline(state) {
    if (!state || typeof state !== 'object' || !Array.isArray(state.players)) return;
    if (!playerCareer(state)) return;
    const s = ensure(state);
    const now = metrics(state);
    if (!now) return;
    if (!s.clubs.length) {
      const team = teamOf(state, now.teamId) || {};
      s.clubs.push({ id: now.teamId, name: team.name || '', joined: state.startDate || now.date });
    }
    // A save that already has a snapshot keeps it, so anything that happened since is still picked up.
    const RV = globalThis.__rlcStory && globalThis.__rlcStory.review;
    if (RV && !s.snap && state.startDate && state.startDate === now.date) { try { RV.mark(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    if (!s.snap) s.snap = now;
    expire(state, s);
  }

  // After every update: new posts that repeat something already said get written again (or taken down).
  function tidyPosts(state) {
    const V = globalThis.__rlcStory && globalThis.__rlcStory.voice;
    if (!V || !state || !state.social || !playerCareer(state)) return;
    const s = ensure(state);
    if (!s.settings.enabled) return;
    const ctx = baseCtx(state, s);
    const p = me(state) || {};
    const handle = (state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || String(p.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    V.tidy(state, s, { handle, they: ctx.they, their: ctx.their, clubShort: ctx.clubShort });
  }
  function freshOptions(state, id, list) {
    const V = globalThis.__rlcStory && globalThis.__rlcStory.voice;
    if (!V || !Array.isArray(list) || !playerCareer(state)) return list;
    const post = findPost(state, id);
    if (!post || !post.handle) return list;
    const s = ensure(state);
    let k = 0;
    const r = () => { k++; return (hashText(post.id + ':' + state.currentDate + ':' + (s.voice ? s.voice.offered.length : 0) + ':' + k) % 100000) / 100000; };
    return V.freshen(state, s, list, post, { mate: baseCtx(state, s).mate }, r);
  }
  function observe(state, method) {
    try { observeInner(state, method); }
    finally {
      try { goViral(state); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      try { const sim = globalThis.__rlcStory && globalThis.__rlcStory.sim; if (sim && state && state.rlcStory && playerCareer(state)) state.rlcStory.simView = state.rlcStory.settings && state.rlcStory.settings.enabled === false ? {} : sim.view(state, state.rlcStory); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      try { tidyPosts(state); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      try { const mo = globalThis.__rlcStory.moments; if (mo && mo.calmHub && state && state.rlcStory && state.rlcStory.settings && state.rlcStory.settings.enabled && playerCareer(state)) mo.calmHub(state); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
  }
  // A post now and then gets huge numbers (story-replies.js has the odds).
  function goViral(state) {
    const { replies: R, moments: mo, voice: V } = globalThis.__rlcStory, s = state && state.rlcStory;
    if (!R || !R.viral || !s || !s.settings || !s.settings.enabled || !playerCareer(state) || state.kickoff) return;
    const team = teamOf(state, state.userTeamId), pts = state.ranking || {};
    let place = 0;
    if (team && team.region) place = (state.teams || []).filter(t => t && !t.national && t.region === team.region && num(pts[t.id]) > num(pts[team.id])).length + 1;
    if (!Object.keys(pts).length) place = 0; // no table yet
    let wins = 0;
    try { wins = num(L.recentWins(state, 7)); } catch { /* optional */ }
    for (const v of R.viral(state, s, { status: roleKey(state), place, wins }, V)) {
      if (!mo) continue;
      if (mo.toast) mo.toast(s, v.toast);
      if (v.buzz && mo.writer) { const w = mo.writer(state, me(state), v.r); w.fan(v.buzz, 'hype', true, { t: 'viral' }); mo.insert(state, w.posts, v.r, 1); }
    }
  }
  // What the transfer part needs from here. resnap: what it just changed itself is not news.
  function txEnv(state, s, method) {
    return { method, applyFx, rand: () => rand(s), resnap: () => { s.snap = metrics(state); } };
  }
  function before(state, method) {
    const chat = state && state.careerChat;
    const boss = chat && chat.threads && chat.threads.manager && chat.threads.manager.messages;
    G_last.before = { state, test: !!(chat && chat.test), block: chat && chat.blockUntil, said: Array.isArray(boss) ? boss[boss.length - 1] : null };
    const TX = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
    if (!TX || !state || !state.rlcStory || !playerCareer(state)) return null;
    const s = ensure(state);
    return s.tx && s.tx.loan ? TX.before(state, s, method, txEnv(state, s, method)) : null;
  }
  function observeInner(state, method) {
    if (!state || typeof state !== 'object' || !Array.isArray(state.players)) return;
    if (!playerCareer(state)) {
      // A manager career is open: the matches played meanwhile are not for the player career you come back to.
      const other = globalThis.__rlcStory && globalThis.__rlcStory.moments;
      if (other && other.claim && !state.kickoff) other.claim({ careerId: 'manager' });
      return;
    }
    const s = ensure(state);
    try {
      if (s.settings.enabled) placeStep(state, s); else releasePlace(state, s);
      const tx = globalThis.__rlcStory.transfers;
      if (s.settings.enabled && tx && tx.onlyKnown) tx.onlyKnown(state);
      if (globalThis.__rlcStory.rounds) globalThis.__rlcStory.rounds.apply(state);
    }
    catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    const now = metrics(state);
    if (!now) return;
    if (!s.snap) { baseline(state); return; }
    const prev = s.snap;
    s.snap = now;
    if (!s.settings.enabled || now.retired) {
      const off = globalThis.__rlcStory && globalThis.__rlcStory.moments;
      if (off && off.claim) off.claim(s); // still the career that is open
      // A loan still runs out when the story is switched off.
      const T = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
      if (T && s.tx && s.tx.loan) { try { T.step(state, s, txEnv(state, s, method)); s.txView = T.view(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
      return;
    }
    try { sameManager(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    try { merch(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    const mo = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    try { if (mo && mo.garage) mo.garage(s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    try { if (mo && mo.deliver) mo.deliver(state, s, dayNum(now.date)); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    for (const b of Object.values(s.beefs)) { const who = playerOf(state, b.id); if (!who || who.retired) delete s.beefs[b.id]; else b.teamId = who.teamId; }
    const pending = s.pendingSignals.splice(0);
    const signals = diff(state, s, prev, now).concat(runMoments(state, s), rankedSignals(state, s), pending);
    // The season review: made while a finished season is still there, shown once the next one has begun.
    const RV = globalThis.__rlcStory && globalThis.__rlcStory.review;
    if (RV) {
      try {
        if (now.season === prev.season) RV.watch(state, s, method);
        else {
          const r = RV.close(state, s, prev.season), sig = signals.find(x => x.sig === 'season');
          if (r && sig && r.verdict) { sig.grade = r.verdict.grade; sig.gradeBy = r.verdict.by; }
        }
      } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    const BU = globalThis.__rlcStory && globalThis.__rlcStory.buildup;
    if (BU) { try { signals.push(...BU.step(state, s, applyFx)); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    const TX = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
    if (TX) {
      try { signals.push(...TX.step(state, s, txEnv(state, s, method))); s.txView = TX.view(state, s); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    const SQ = globalThis.__rlcStory && globalThis.__rlcStory.squad;
    if (SQ) {
      try { signals.push(...SQ.step(state, s, signals, txEnv(state, s, method))); s.squadView = SQ.view(state, s); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    const CL = globalThis.__rlcStory && globalThis.__rlcStory.club;
    if (CL) {
      try { signals.push(...CL.step(state, s, signals, txEnv(state, s, method))); s.clubView = CL.view(state, s); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    if (!signals.length) return;
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (P) { try { P.triggers(state, s, signals, () => rand(s)); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    // Your manager, coach and agent react on Socials too.
    const SF = globalThis.__rlcStory && globalThis.__rlcStory.staff;
    if (SF && mo && mo.insert) {
      try { const posts = SF.socials(state, s, signals, () => rand(s)); if (posts.length) mo.insert(state, posts, () => rand(s), 2); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    // And the ones you play with, after a series.
    if (mo && mo.teamPosts) { try { mo.teamPosts(state, s, signals, () => rand(s)); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    G_last.signals = signals.map(x => x.sig);
    const cat = getCatalogue();
    const ctx0 = baseCtx(state, s);
    const today = dayNum(now.date);
    const picked = [];
    for (const signal of signals) {
      if (signal.sig === 'day') continue;
      for (const def of cat) {
        if (def.on !== signal.sig) continue;
        const ctx = Object.assign({}, ctx0, signal);
        if (!available(s, def, today)) continue;
        let ok = false;
        try { ok = !def.when || !!def.when(ctx, s); } catch { ok = false; }
        if (ok) picked.push({ def, ctx, pri: num(def.pri, 50) });
      }
    }
    // Daily ambient events: rumours, sponsors, podcasts. Only when nothing else is happening.
    const daySignal = signals.find(x => x.sig === 'day');
    if (daySignal && !picked.length && today - num(s.lastRandom, -99) >= GAP_DAYS[s.settings.freq] * 5) {
      const chance = 1 - Math.pow(1 - (DAY_CHANCE[s.settings.freq] || 0.1), Math.min(7, daySignal.days));
      if (rand(s) < chance) {
        const pool = [];
        for (const def of cat) {
          if (def.on !== 'day' || !available(s, def, today)) continue;
          const ctx = Object.assign({}, ctx0, daySignal);
          let ok = false;
          try { ok = !def.when || !!def.when(ctx, s); } catch { ok = false; }
          if (ok) pool.push({ def, ctx, pri: num(def.pri, 20), w: num(def.weight, 1) });
        }
        if (pool.length) {
          let r = rand(s) * pool.reduce((a, x) => a + x.w, 0);
          for (const item of pool) { r -= item.w; if (r <= 0) { picked.push(item); break; } }
          if (!picked.length) picked.push(pool[pool.length - 1]);
          s.lastRandom = today;
        }
      }
    }
    if (!picked.length) { expire(state, s); return; }
    picked.sort((a, b) => b.pri - a.pri);
    const gap = GAP_DAYS[s.settings.freq] || 3;
    let made = 0;
    const usedKeys = new Set();
    for (const item of picked) {
      if (usedKeys.has(item.def.key)) continue;
      const urgent = item.pri >= 80;
      if (made >= 2) break;
      if (!urgent && (made > 0 ? item.pri < 60 : today - num(s.lastCard, -99) < gap && item.pri < 60)) continue;
      if (makeCard(state, s, item.def, item.ctx, today)) { made++; usedKeys.add(item.def.key); }
    }
    expire(state, s);
  }
  const G_last = {};

  // ---------- your place in the three ----------
  // The Hub's manager gives you one series: lose it without being the best of the three and you are out, with three weeks
  // before you may ask again, and even a good one only counted for that day. Here whoever starts
  // keeps the place until it has gone wrong three times in a row. A win, or being the best of the three, starts the count
  // again. The place is held with the Hub's own promise to a player signed as a starter (state.careerRole).
  // Trust is left to the Hub: a lost trial costs what it always did, it just no longer costs you the place as well.
  const PATIENCE = 3;
  const MANAGER = {
    trial: ['We lost, but one series doesn\'t decide it for me. You keep your place. Show me in the next one.', 'Not the result we wanted. I won\'t bench you over one night. You start the next one too.', 'One bad series happens to everyone. You\'re still in my three. Learn from it and go again.', 'I\'ve seen enough to give you more than one go at this. You stay in. Win the next one.'],
    // No counts in what he says: he counts the series you played, the story's cards count the club's.
    first: ['Not our day. You\'re still in my three, so let\'s put it right in the next one.', 'Forget that one quickly. Your place is safe. Show me a reaction.', 'That was a bad night for all of us. You start the next one, same as before.', 'I\'m not changing the three after that. Learn from it and go again.'],
    second: ['This isn\'t the run we wanted. You\'re in for the next one, but I need more from you.', 'We keep letting these slip. I\'m sticking with you for the next one. Make it count.', 'I still believe in this three, but my patience isn\'t endless. The next one matters.'],
    out: ['We can\'t keep losing like this, so I have to change something. It isn\'t the end. Train well and you\'ll be back in.', 'I gave it time. I\'m trying somebody else for now. Show me in training and the place is yours again.', 'We need something different now. Keep your head up, work, and come and see me.'],
    stay: ['This can\'t go on, and I\'m telling all three of you the same. You\'re still in, so prove me right.', 'I thought about changing it, and I\'m leaving you in. Don\'t make me think about it again.', 'No changes for now. But everybody here plays for their place, you too.']
  };
  function managerSays(state, s, kind, f, instead) {
    const thread = state.careerChat && state.careerChat.threads && state.careerChat.threads.manager;
    if (!thread || !Array.isArray(thread.messages)) return;
    const list = MANAGER[kind], said = (s.placeSaid ||= {});
    let i = hashText(kind + ':' + f.id + ':' + state.currentDate) % list.length;
    if (said[kind] === i) i = (i + 1) % list.length;
    said[kind] = i;
    if (instead) { // in place of the Hub's "that was not it": the first thing he said after the series
      const first = thread.messages.slice(thread.messages.indexOf(G_last.before.said) + 1).find(m => m.from === 'them');
      if (first) { first.text = list[i]; return; }
    }
    let name = 'The manager';
    try { name = (L.clubManager(state, teamOf(state, state.userTeamId)) || {}).name || name; } catch { /* plain */ }
    thread.messages.push({ from: 'them', text: list[i], date: state.currentDate, name });
    if (thread.messages.length > 60) thread.messages.splice(0, thread.messages.length - 60);
    thread.unread = num(thread.unread) + 1;
  }
  function bestOfThree(state, f, p) {
    const home = f.homeId === p.teamId, total = {};
    for (const g of f.games || []) for (const x of (home ? g.homeLines : g.awayLines) || []) if (x && x.id != null) total[x.id] = num(total[x.id]) + num(x.points) * 1000 + num(x.goals) * 100 + num(x.assists) * 55 + num(x.saves) * 20; // the Hub's own count
    const mine = total[p.id];
    return mine != null && Object.entries(total).every(([id, v]) => Number(id) === p.id || v < mine);
  }
  const inThree = state => { try { return (L.userLineup ? L.userLineup(state) : L.managerPick(state)).includes(state.userPlayerId); } catch { return isStarterRole(roleKey(state)); } };
  function releasePlace(state, s) {
    if (state.careerRole && state.careerRole.rlcPlace) state.careerRole = (s.place && s.place.was) || null;
    if (s.place) s.place = null;
  }
  function placeStep(state, s) {
    const club = state.userTeamId, p = me(state);
    if (!p || !(club >= 0) || p.teamId !== club) return releasePlace(state, s);
    const held = () => !!(state.careerRole && state.careerRole.rlcPlace);
    if (s.place && s.place.clubId !== club || s.place && s.place.on && !held()) { // another club, or another manager
      if (held()) state.careerRole = null;
      s.place = null;
    }
    if (!s.place && held()) state.careerRole = null;
    const mine = () => (state.fixtures || []).filter(f => f.played && clubFixture(f, club)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id);
    const good = (f, sf) => sf.won || sf.mvp || bestOfThree(state, f, p);
    if (s.place === undefined) {
      // Careers from before this: the last series you started still counts, if it was lately.
      const started = mine().map(f => [f, seriesFacts(state, s, f, p)]).filter(x => x[1].appeared);
      const last = started[started.length - 1];
      let losses = 0;
      for (const [f, sf] of started.slice().reverse()) { if (good(f, sf)) break; losses++; }
      s.place = last && losses < PATIENCE && dayNum(state.currentDate) - dayNum(last[0].date) <= 30 ? { clubId: club, losses } : null;
    } else if (s.snap && s.snap.teamId === club && s.snap.season === num(state.season, s.snap.season)) {
      const seen = new Set(s.snap.played);
      for (const f of mine()) {
        if (seen.has(f.id)) continue;
        const sf = seriesFacts(state, s, f, p);
        if (!sf.appeared) { s.placeKept = false; continue; }
        s.place ||= { clubId: club, losses: 0 };
        if (good(f, sf)) { s.place.losses = 0; s.placeKept = false; continue; }
        s.place.losses++;
        const b = G_last.before, chat = state.careerChat || {};
        const trial = b && b.state === state && b.test && !chat.test && chat.blockUntil && chat.blockUntil !== b.block;
        if (trial && s.place.losses < PATIENCE) {
          chat.blockUntil = b.block || null;
          managerSays(state, s, 'trial', f, true);
          b.test = false;
        } else if (s.place.losses >= PATIENCE) {
          // Out, unless you start anyway (signed as a starter, one of his best three, or only three of you): then he says
          // so, once, until things go well again.
          releasePlace(state, s);
          if (!inThree(state)) managerSays(state, s, 'out', f);
          else if (!s.placeKept) { s.placeKept = true; managerSays(state, s, 'stay', f); }
        } else if (s.placeKept) continue;
        else if (s.place.losses === PATIENCE - 1) managerSays(state, s, 'second', f);
        else if (s.place.losses === 1 && !trial && dayNum(state.currentDate) - num(s.placeFirst, -99) >= 14 && !p.transferListed && !(state.standing && state.standing.warnedOn)) { s.placeFirst = dayNum(state.currentDate); managerSays(state, s, 'first', f); }
      }
    }
    if (!s.place) return;
    const role = state.careerRole;
    if (role && !role.rlcPlace && role.role === 'starter' && role.clubId === club && num(state.season, 1) <= num(role.season)) { s.place.on = false; return; } // signed as a starter: promised already
    if (!held()) s.place.was = role || null;
    if (!held() || role.season !== state.season) state.careerRole = { clubId: club, role: 'starter', season: state.season, rlcPlace: true };
    s.place.on = true;
  }

  // ---------- money ----------
  // With every month's wage comes your share of the shirts, pads and stickers sold with your name on: a tenth of the wage,
  // and more the more people follow you. Above a month's wage it still grows, but slower: half a wage for twice the fans.
  const MERCH = { wage: 0.12, perFan: 0.025, slow: 0.5 };
  const MERCH_TEXT = [
    (m, f) => `Your share of what was sold with your name on it last month: ${m}. ${f} people follow you, and the more there are, the more it sells.`,
    (m, f) => `Shirts, pads and stickers with your name on them made you ${m} last month. With ${f} followers there is always somebody who wants one.`,
    (m, f) => `The club shop sent the numbers for last month. Your part is ${m}. A bigger following sells more, and you have ${f} now.`,
    (m, f) => `${m} from your merch last month. The shirts went first again. ${f} people follow you.`,
    (m, f) => `Last month's merch is paid out: ${m} for you. Win things and get people talking (${f} follow you now), and this goes up.`
  ];
  function merch(state, s) {
    const month = state.salaryMonth || null;
    const before = s.merchMonth;
    s.merchMonth = month;
    if (!before || !month || month <= before) return 0;
    const salary = typeof L.monthlySalary === 'function' ? num(L.monthlySalary(state)) : 0;
    const p = me(state);
    if (!salary || !p) return 0;
    const fans = num(p.followers);
    const sold = fans * MERCH.perFan / salary, extra = sold <= 1 ? sold : 1 + Math.log2(sold) * MERCH.slow;
    const amount = Math.round(salary * (MERCH.wage + extra) / 10) * 10;
    if (amount <= 0) return 0;
    state.wallet ||= { balance: 0 };
    state.wallet.balance = num(state.wallet.balance) + amount;
    try { L.pushLedger(state, 'bonus', amount, 'Your merch'); } catch { /* optional */ }
    if (Array.isArray(state.inbox) && Number.isFinite(state.nextId)) {
      s.merchText = (num(s.merchText, -1) + 1) % MERCH_TEXT.length;
      state.inbox.push({ id: state.nextId++, date: state.currentDate, unread: true, resolved: false, type: 'salary',
        title: 'Merch: ' + fmtMoney(amount), body: MERCH_TEXT[s.merchText](fmtMoney(amount), fmtCount(fans)) + ' You have ' + fmtMoney(state.wallet.balance) + '.' });
      if (state.inbox.length > 120) state.inbox.splice(0, state.inbox.length - 120);
    }
    return amount;
  }

  function available(s, def, today) {
    const count = num(s.seen[def.key]);
    if (def.once && count > 0) return false;
    if (def.max && count >= def.max) return false;
    if (s.queue.some(card => card.key === def.key)) return false;
    const until = num(s.cool[def.key], -1e9);
    return today >= until;
  }

  function render(value, ctx) {
    try { return typeof value === 'function' ? value(ctx) : value; } catch { return ''; }
  }

  function flagsOf(value, ctx) {
    const out = {};
    for (const [k, v] of Object.entries(render(value, ctx) || {})) out[k] = render(v, ctx);
    return out;
  }

  function plainCtx(ctx) {
    const out = {};
    for (const [k, v] of Object.entries(ctx)) {
      if (v == null || typeof v === 'function' || k === 'flags' || k === 'counters') continue;
      if (typeof v === 'object') continue;
      out[k] = v;
    }
    return out;
  }

  function hintOf(fx) {
    const out = [];
    if (!fx) return out;
    const dir = v => v > 0 ? 1 : v < 0 ? -1 : 0;
    if (fx.trust) out.push(['trust', dir(fx.trust)]);
    if (fx.morale) out.push(['morale', dir(fx.morale)]);
    if (fx.followers || fx.followersPct) out.push(['fans', dir(fx.followers || fx.followersPct)]);
    if (fx.moneyW || fx.money) out.push(['money', dir(fx.moneyW || fx.money)]);
    if (fx.pressure) out.push(['standing', -dir(fx.pressure)]);
    if (fx.form) out.push(['form', dir(fx.form)]);
    if (fx.request) out.push(['move', 1]);
    return out;
  }

  function makeCard(state, s, def, ctx, today) {
    if (s.queue.length >= QUEUE_MAX) {
      const lowest = s.queue.reduce((a, b) => (num(a.pri) <= num(b.pri) ? a : b));
      if (num(lowest.pri) >= num(def.pri, 50)) return false;
      resolve(state, s, lowest, null, true);
    }
    const choices = (render(def.choices, ctx) || []).filter(Boolean).map((choice, index) => ({
      i: index, label: render(choice.label, ctx), hint: hintOf(choice.fx), tone: choice.tone || ''
    }));
    if (!choices.length) return false;
    const card = {
      id: s.nextId++, key: def.key, cat: def.cat || 'Story', kicker: render(def.kicker, ctx) || def.cat || 'Story',
      pri: num(def.pri, 50), date: state.currentDate, season: num(state.season, 1), day: today,
      title: render(def.title, ctx), body: [].concat(render(def.body, ctx) || []).filter(Boolean),
      quote: render(def.quote, ctx) || null, choices, ctx: plainCtx(ctx), arc: render(def.arc, ctx) || null
    };
    s.queue.push(card);
    s.seen[def.key] = num(s.seen[def.key]) + 1;
    s.cool[def.key] = today + num(def.cooldown, 30);
    s.lastCard = today;
    const CL = globalThis.__rlcStory && globalThis.__rlcStory.club;
    if (CL && CL.shown) { try { CL.shown(state, s, card.ctx); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    const season = s.seasons[state.season] ||= { w: 0, l: 0, goals: 0, mvps: 0, played: 0, cards: 0, choices: [] };
    season.cards++;
    if (typeof def.onCreate === 'function') {
      try { def.onCreate(Object.assign(baseCtx(state, s), card.ctx), s, helpers(state, s)); } catch { /* flavour only */ }
    }
    return true;
  }

  // A card can stay open for weeks. If another manager takes over meanwhile, it is about the new one from then on.
  function sameManager(state, s) {
    if (!s.queue.length) return;
    const { mgr, club } = baseCtx(state, s);
    if (!mgr || mgr === 'the manager') return;
    for (const card of s.queue) {
      const old = card.ctx && card.ctx.mgr;
      if (!old || old === mgr || old === 'the manager' || card.ctx.club !== club) continue;
      const name = new RegExp('(?<![\\p{L}\\p{N}_])' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}_])', 'gu');
      const swap = t => typeof t === 'string' ? t.replace(name, () => mgr) : t;
      card.title = swap(card.title); card.body = (card.body || []).map(swap); card.quote = swap(card.quote);
      for (const c of card.choices || []) c.label = swap(c.label);
      card.ctx.mgr = mgr;
    }
  }

  function helpers(state, s) {
    return {
      setRival(id) {
        const p = playerOf(state, id);
        if (!p) return;
        s.rival = { id: p.id, name: p.name, since: state.currentDate, meet: 0, w: 0, l: 0, tone: s.rival && s.rival.tone || '' };
      },
      tweet(text) {
        try { L.postTweet(state, String(text).slice(0, 270), null); } catch { /* optional */ }
      },
      news(item) {
        try {
          const p = me(state) || {};
          L.pushNews(state, L.makeRand(num(s.seed) + 17), Object.assign({ category: 'club', teamId: p.teamId, playerId: p.id,
            data: { kind: 'rlc-story' } }, item));
        } catch { /* optional */ }
      },
      headline(item) {
        try { L.pushHeadline(state, Object.assign({ kind: 'rlc-story' }, item)); } catch { /* optional */ }
      },
      rand: () => rand(s),
      // Loans, bids and contracts (story-transfers.js).
      transfer(what, c) {
        const TX = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
        return TX ? TX.act(state, s, what, c, txEnv(state, s, 'card')) : false;
      },
      // Team-mates and signings (story-squad.js).
      squad(what, c) {
        const SQ = globalThis.__rlcStory && globalThis.__rlcStory.squad;
        return SQ ? SQ.act(state, s, what, c) : false;
      },
      // Captain, promises, your money, your own events (story-club.js).
      club(what, c) {
        const CL = globalThis.__rlcStory && globalThis.__rlcStory.club;
        return CL ? CL.act(state, s, what, c) : false;
      },
      // Your answer to the media before a big match (it comes back after the result).
      press(c, stance, quote) {
        const BU = globalThis.__rlcStory && globalThis.__rlcStory.buildup;
        if (BU) BU.answered(state, s, c, stance, quote);
      },
      // Someone messages you (reason: for the AI; text: the built-in message).
      talk(ref, reason, text, opts) {
        const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
        return P ? P.open(state, s, ref, reason, text, Object.assign({ force: true }, opts || {})) : false;
      },
      interview(key, topic, question) {
        const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
        if (!P) return false;
        const p = P.person(state, s, { kind: 'journalist', key });
        if (!p) return false;
        P.thread(s, p.key).interview = { topic, n: 0, of: 3, answers: [], date: state.currentDate };
        return P.open(state, s, { kind: 'journalist', key }, `You are interviewing ${(me(state) || {}).name} for ${p.outlet}. Topic: ${topic}. In one message: say hi in a few words, then ask your first question (for example: "${question}"). It must end with a question mark.`, question, { force: true });
      }
    };
  }

  // Good choices pay more in fans, morale and money than they used to. Trust is meant to be hard to earn, so it is left
  // alone, and so is everything you lose.
  const MORE = { followersPct: 1.6, followers: 1.6, morale: 1.6, money: 1.6, moneyW: 1.6 };
  // A few percent of a few hundred followers is nothing, so a young career gets at least this many for each percent.
  const FANS_PER_PCT = 12;
  function boosted(fx) {
    const out = Object.assign({}, fx);
    for (const k of Object.keys(MORE)) if (num(out[k]) > 0) out[k] = k === 'morale' ? Math.round(out[k] * MORE[k]) || 1 : out[k] * MORE[k];
    return out;
  }
  function applyFx(state, s, given, note) {
    const chips = [];
    if (!given) return chips;
    const p = me(state);
    if (!p) return chips;
    const fx = boosted(given);
    if (fx.trust) {
      const before = num(state.trust);
      // The Hub keeps trust with decimals and shows it rounded: keep its decimals, and show the change you see on screen.
      state.trust = clamp(before + fx.trust, 0, 100);
      const d = Math.round(state.trust) - Math.round(before) || (state.trust !== before ? Math.sign(fx.trust) * Math.max(1, Math.round(Math.abs(state.trust - before))) : 0);
      if (d) chips.push({ k: 'trust', t: 'Manager trust ' + (d > 0 ? '+' : '') + d, d });
    }
    if (fx.morale) {
      const before = num(p.morale, 60);
      try { L.adjustMorale(p, fx.morale); } catch { p.morale = clamp(before + fx.morale, 0, 100); }
      if (!Number.isFinite(p.morale)) p.morale = before;
      p.morale = clamp(p.morale, 0, 100);
      const d = Math.round(p.morale - before);
      if (d) chips.push({ k: 'morale', t: 'Morale ' + (d > 0 ? '+' : '') + d, d });
    }
    if (fx.followers || fx.followersPct) {
      const before = num(p.followers);
      const pct = num(fx.followersPct);
      const after = Math.max(0, Math.round(before + (pct > 0 ? Math.max(before * pct / 100, pct * FANS_PER_PCT) : before * pct / 100) + num(fx.followers)));
      p.followers = after;
      const d = after - before;
      if (d) chips.push({ k: 'fans', t: (d > 0 ? '+' : '−') + fmtCount(Math.abs(d)) + ' followers', d });
    }
    if (fx.moneyW || fx.money) {
      const amount = Math.round((num(fx.money) + num(fx.moneyW) * Math.max(150, num(p.wage, 300))) / 10) * 10;
      if (amount) {
        state.wallet ||= { balance: 0 };
        const before = num(state.wallet.balance);
        const applied = amount < 0 ? -Math.min(before, -amount) : amount;
        if (applied) {
          state.wallet.balance = before + applied;
          try { L.pushLedger(state, applied > 0 ? 'bonus' : 'expense', applied, note || 'Career Story'); } catch { /* optional */ }
          chips.push({ k: 'money', t: (applied > 0 ? '+' : '−') + fmtMoney(Math.abs(applied)), d: applied });
        } else chips.push({ k: 'money', t: 'Not enough money in your wallet', d: 0 });
      }
    }
    if (fx.pressure && state.standing) {
      const before = num(state.standing.pressure);
      state.standing.pressure = clamp(Math.round((before + fx.pressure) * 100) / 100, 0, 6);
      const d = state.standing.pressure - before;
      if (d) chips.push({ k: 'standing', t: d < 0 ? 'Club standing improved' : 'Club standing slipped', d: -d });
    }
    if (fx.form) {
      const before = num(p.form);
      p.form = clamp(before + fx.form, -5, 5);
      const d = Math.round((p.form - before) * 10) / 10;
      if (d) chips.push({ k: 'form', t: 'Form ' + (d > 0 ? '+' : '') + d, d });
    }
    if (fx.request) {
      try {
        if (!(state.careerMove && state.careerMove.request)) {
          L.setTransferRequest(state, true);
          if (state.careerMove && state.careerMove.request) chips.push({ k: 'move', t: 'Transfer request lodged', d: 0 });
        }
      } catch { /* optional */ }
    }
    if (fx.unrequest) {
      try {
        if (state.careerMove && state.careerMove.request) {
          L.setTransferRequest(state, false);
          chips.push({ k: 'move', t: 'Transfer request withdrawn', d: 0 });
        }
      } catch { /* optional */ }
    }
    return chips;
  }

  function resolve(state, s, card, choiceIndex, auto) {
    const def = getCatalogue().find(d => d.key === card.key);
    const ctx = Object.assign(baseCtx(state, s), card.ctx || {});
    const choices = def ? (render(def.choices, ctx) || []).filter(Boolean) : [];
    const choice = choiceIndex == null ? null : choices[choiceIndex];
    let outcome = '';
    let chips = [];
    if (choice) {
      if (choice.chance != null && rand(s) >= choice.chance) {
        outcome = render(choice.fail, ctx) || '';
        chips = applyFx(state, s, choice.failFx, card.title);
        if (choice.failFlags) Object.assign(s.flags, flagsOf(choice.failFlags, ctx));
      } else {
        outcome = render(choice.then, ctx) || '';
        chips = applyFx(state, s, choice.fx, card.title);
        if (choice.flags) Object.assign(s.flags, flagsOf(choice.flags, ctx));
        if (typeof choice.run === 'function') {
          try { choice.run(ctx, s, helpers(state, s)); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
        }
      }
    } else {
      outcome = (def && render(def.ignored, ctx)) || 'You let it pass without a word. People noticed the silence, but the news cycle moved on.';
    }
    s.queue = s.queue.filter(x => x.id !== card.id);
    const entry = {
      id: card.id, key: card.key, cat: card.cat, kicker: card.kicker, date: card.date, done: state.currentDate,
      season: card.season, title: card.title, body: card.body, quote: card.quote || null,
      choice: choice ? render(choice.label, ctx) : null, outcome, chips, auto: !!auto, arc: card.arc || null
    };
    s.log.unshift(entry);
    if (s.log.length > LOG_MAX) s.log.length = LOG_MAX;
    const season = s.seasons[card.season] ||= { w: 0, l: 0, goals: 0, mvps: 0, played: 0, cards: 0, choices: [] };
    if (choice) season.choices.push({ key: card.key, title: card.title, choice: entry.choice });
    // What you said you wanted from the season: the review comes back to it.
    if (choice && card.key === 'season_review') season.ambition = s.flags.ambition || null;
    return entry;
  }

  function expire(state, s) {
    const today = dayNum(state.currentDate);
    for (const card of [...s.queue]) if (today - num(card.day, today) > 30) resolve(state, s, card, null, true);
  }

  function clubView(state, s) {
    const CL = globalThis.__rlcStory && globalThis.__rlcStory.club;
    if (CL) { try { s.clubView = CL.view(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
  }
  // What you typed yourself, to a journalist or on Socials: a promise in it is written down.
  function heard(state, text, where) {
    const CL = globalThis.__rlcStory && globalThis.__rlcStory.club, s = state && state.rlcStory;
    if (!CL || !s || !s.settings || !s.settings.enabled || !playerCareer(state)) return;
    try { if (CL.heard(state, s, text, where)) clubView(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
  }
  function request(state, text) {
    if (!state || typeof text !== 'string' || text.length > 400000) return { ok: false };
    let action;
    try { action = JSON.parse(text); } catch { return { ok: false }; }
    if (!action || typeof action !== 'object') return { ok: false };
    if (action.a === 'ping') return { ok: false, rlcStory: { version: globalThis.__rlcStory && globalThis.__rlcStory.version, player: playerCareer(state) } };
    if (!playerCareer(state)) return { ok: false, rlcStoryError: 'Career Story follows Player Career saves.' };
    const s = ensure(state);
    if (!s.snap) baseline(state);
    if (action.a === 'choose') {
      const card = s.queue.find(x => x.id === action.id);
      if (!card) return { ok: false, rlcStoryError: 'That story moment has already passed.' };
      const index = Number(action.c);
      if (!Number.isInteger(index) || index < 0 || index >= card.choices.length) return { ok: false };
      const entry = resolve(state, s, card, index, false);
      // The Hub replies to an ok request with a fresh state snapshot only, so the UI reads the result back from here.
      s.lastResult = { card: card.id, log: entry.id };
      clubView(state, s);
      const TX = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
      if (TX && s.tx) { try { s.txView = TX.view(state, s); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
      return { ok: true, rlcStoryResult: entry };
    }
    if (action.a === 'seen') {
      const top = s.log.length ? s.log[0].id : 0;
      if (s.seenLog === top) return { ok: false };
      s.seenLog = top;
      return { ok: true };
    }
    if (action.a === 'review') {
      // The season so far, made when you open the page.
      const RV = globalThis.__rlcStory && globalThis.__rlcStory.review;
      const r = RV ? RV.build(state, s, true) : null;
      if (!r) return { ok: false, rlcStoryError: 'The review is not ready.' };
      s.reviewLive = r;
      return { ok: true };
    }
    if (action.a === 'review-seen') {
      if (s.reviewNew == null) return { ok: false };
      s.reviewNew = null;
      return { ok: true };
    }
    if (action.a === 'transfer') {
      // The buttons in "Transfer talk": ask for a loan, ask to be released, end the loan early.
      const TX = globalThis.__rlcStory && globalThis.__rlcStory.transfers;
      if (!TX || !s.settings.enabled) return { ok: false, rlcStoryError: 'Story events are switched off.' };
      const r = TX.ask(state, s, String(action.what || ''), txEnv(state, s, 'ask'));
      if (!r.ok) return { ok: false, rlcStoryError: r.error || 'Not now.' };
      for (const sig of [r.signal].concat(r.signals || [])) if (sig) s.pendingSignals.push(sig);
      observe(state, 'ask');
      return { ok: true };
    }
    if (action.a === 'thank-all') return thankAll(state, s);
    if (action.a === 'club' || action.a === 'own') {
      // "Your money in the club" and "Your own events" on the page.
      const CL = globalThis.__rlcStory.club;
      if (!CL || !s.settings.enabled) return { ok: false, rlcStoryError: 'Story events are switched off.' };
      const r = action.a === 'own' ? CL.own(state, s, action) : CL.fund(state, s, String(action.what || ''), String(action.pick || ''), txEnv(state, s, 'ask'));
      if (!r.ok) return { ok: false, rlcStoryError: r.error || 'Not now.' };
      if (r.signal) { s.pendingSignals.push(r.signal); observe(state, 'ask'); }
      clubView(state, s);
      return { ok: true };
    }
    if (action.a === 'car') {
      const m = globalThis.__rlcStory.moments;
      return m && m.pickCar && m.pickCar(s, Number(action.i)) ? { ok: true } : { ok: false, rlcStoryError: 'Your garage could not be reached. Start Rocket League once with Career Story first.' };
    }
    if (action.a === 'spin') {
      // The wheel on the sim screen: one spin before the first game.
      const sim = globalThis.__rlcStory.sim;
      if (!sim || !sim.spin || !s.settings.enabled) return { ok: false, rlcStoryError: 'Story events are switched off.' };
      const r = sim.spin(state, s, Number(action.id));
      if (!r.ok) return { ok: false, rlcStoryError: r.error };
      s.simView = sim.view(state, s);
      return { ok: true };
    }
    if (action.a === 'squad') {
      // "Your squad" on the page: ask the manager about a team-mate or a signing, practise together, have a word.
      const r = squadAsk(state, s, { what: action.what, id: action.id, forId: action.forId, why: action.why });
      if (!r.ok) return { ok: false, rlcStoryError: r.error || 'Not now.' };
      return { ok: true };
    }
    if (action.a === 'settings') {
      const next = Object.assign({}, s.settings);
      if (typeof action.enabled === 'boolean') next.enabled = action.enabled;
      if (typeof action.popups === 'boolean') next.popups = action.popups;
      if (['low', 'normal', 'high'].includes(action.freq)) next.freq = action.freq;
      if (typeof action.careerName === 'boolean') next.careerName = action.careerName;
      if (typeof action.photo === 'boolean') next.photo = action.photo;
      if (['full', 'half', 'off'].includes(action.mates)) next.mates = action.mates;
      if (['one', 'hub'].includes(action.rounds)) next.rounds = action.rounds;
      if (['few', 'normal', 'lots'].includes(action.posts)) next.posts = action.posts;
      if (typeof action.wheel === 'boolean') next.wheel = action.wheel;
      const wasOff = s.settings.enabled === false;
      s.settings = next;
      if (globalThis.__rlcStory.rounds) { try { globalThis.__rlcStory.rounds.apply(state); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
      if (next.enabled) s.snap = metrics(state); // do not replay what happened while it was off
      if (next.enabled && wasOff) { s.momentsAt = Date.now(); s.rankedSeen = null; } // nor the matches and ranked games
      try { const m = globalThis.__rlcStory && globalThis.__rlcStory.moments; if (m && m.syncName) m.syncName(state, s); } catch (e) { /* no BakkesMod folder */ }
      return { ok: true };
    }
    if (action.a === 'photo') {
      // Your in-game picture: a 128x128 PNG made in the Hub window from your Socials picture or a file you chose.
      const png = typeof action.png === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(action.png) && action.png.length < 360000 ? action.png : null;
      if (action.png != null && !png) return { ok: false, rlcStoryError: 'That picture could not be used.' };
      if (png === s.photoPng && action.src === s.photoSrc && action.key === s.photoKey) return { ok: false };
      s.photoPng = png; s.photoSrc = action.src === 'custom' ? 'custom' : 'socials'; s.photoKey = String(action.key || '').slice(0, 80);
      try { const m = globalThis.__rlcStory && globalThis.__rlcStory.moments; if (m && m.syncPhoto) m.syncPhoto(state, s); } catch (e) { /* no photos folder */ }
      return { ok: true };
    }
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (P && action.a === 'dm-say') {
      const key = String(action.key || '');
      if (key === 'manager') {
        const cc = state.careerChat || {};
        if (cc.mutedUntil && String(cc.mutedUntil) > String(state.currentDate)) return { ok: false, rlcStoryError: 'Your manager has muted you for now.' };
        P.person(state, s, 'manager');
      }
      // "Bench Archie" in your own words is the same as asking with the buttons: the manager decides, and it counts.
      const SQ = key === 'manager' && s.settings.enabled && globalThis.__rlcStory && globalThis.__rlcStory.squad;
      let wish = null, fact = null;
      try { wish = SQ ? SQ.readRequest(state, s, String(action.text || '')) : null; } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
      if (wish) {
        const mark = s.talkJobs.length, put = P.push(state, s, key, 'me', String(action.text || '').slice(0, 400));
        const asked = put ? squadAsk(state, s, Object.assign({ typed: true }, wish)) : { ok: false };
        if (asked.ok) return { ok: true };
        // It could not be asked (already on the bench, for example): the manager just answers, knowing that.
        if (put) { const list = state.careerChat && state.careerChat.threads && state.careerChat.threads.manager && state.careerChat.threads.manager.messages; if (list && list[list.length - 1] === put) list.pop(); }
        s.talkJobs.length = Math.min(s.talkJobs.length, mark); fact = asked.error || null;
      }
      const r = P.say(state, s, key, String(action.text || ''));
      if (!r.ok) return { ok: false, rlcStoryError: r.error || 'That did not send.' };
      if (/^j:/.test(key)) heard(state, String(action.text || ''), 'interview');
      if (fact && s.talkJobs.length) s.talkJobs[s.talkJobs.length - 1].fact = fact;
      if (r.read) applyTalk(state, s, r.out);
      return { ok: true };
    }
    if (P && action.a === 'staff-ask') {
      // One of the extra questions for your manager, coach or agent.
      const SF = globalThis.__rlcStory && globalThis.__rlcStory.staff;
      const role = String(action.role || '');
      if (!SF || !SF.ROLES.includes(role)) return { ok: false, rlcStoryError: 'Nobody to ask.' };
      if (role === 'manager') {
        const cc = state.careerChat || {};
        if (cc.mutedUntil && String(cc.mutedUntil) > String(state.currentDate)) return { ok: false, rlcStoryError: 'Your manager has muted you for now.' };
      }
      const r = SF.ask(state, s, P, role, String(action.id || ''));
      if (!r.ok) return { ok: false, rlcStoryError: r.error || 'That did not send.' };
      applyFx(state, s, r.fx, 'Conversation');
      return { ok: true };
    }
    if (P && action.a === 'dm-read') {
      const th = s.dms[String(action.key || '')];
      if (!th || !th.unread) return { ok: false };
      th.unread = 0; P.bump(s);
      return { ok: true };
    }
    if (P && action.a === 'dm-start') {
      const p = P.person(state, s, String(action.key || ''));
      if (!p) return { ok: false, rlcStoryError: 'You cannot message them.' };
      P.thread(s, p.key); P.bump(s);
      return { ok: true };
    }
    if (action.a === 'sync') {
      // Called by the Hub window every few seconds: picks up moments from a match that just finished.
      const views = () => ':' + JSON.stringify([s.txView, s.simView, s.squadView, s.clubView, s.garage]);
      const seen = views();
      const before = s.queue.length + ':' + ((state.social && state.social.posts && state.social.posts.length) || 0) + ':' + s.momentsAt + ':' + s.nameWritten + ':' + s.photoFile + ':' + s.toastId;
      observe(state, 'sync');
      const ticked = drillTargetMet(state) && afterDrill(state); // a target that was already reached when this was added
      if (action.rev != null && Number(action.rev) !== num(s.talkRev)) return { ok: true };
      const after = s.queue.length + ':' + ((state.social && state.social.posts && state.social.posts.length) || 0) + ':' + s.momentsAt + ':' + s.nameWritten + ':' + s.photoFile + ':' + s.toastId;
      return { ok: !!ticked || before !== after || seen !== views() }; // also when the odds or the transfer talk moved
    }
    return { ok: false };
  }

  function squadAsk(state, s, a) {
    const SQ = globalThis.__rlcStory && globalThis.__rlcStory.squad;
    if (!SQ || !s.settings.enabled) return { ok: false, error: 'Story events are switched off.' };
    const cc = state.careerChat || {}, withBoss = !['train', 'word'].includes(String(a.what));
    if (withBoss && cc.mutedUntil && String(cc.mutedUntil) > String(state.currentDate)) return { ok: false, error: 'Your manager has muted you for now.' };
    const r = SQ.ask(state, s, a);
    if (r.ok) applyFx(state, s, r.fx, 'Your squad');
    s.squadView = SQ.view(state, s);
    return r;
  }

  // ---------- ranked, seen from your career ----------
  // Offline ranked lives outside the career save. When you come back, what happened there becomes story:
  // rank-ups, placements, deranks and duo sessions.
  const LIST_NAME = { 1: 'Duel', 2: 'Doubles', 3: 'Standard' };
  function rankedSignals(state, s) {
    const R = globalThis.__rlcStory && globalThis.__rlcStory.ranked;
    if (!R || typeof R.view !== 'function') return [];
    let v;
    try { v = R.view(); } catch { return []; }
    const hist = (v.history || []).slice().sort((a, b) => num(a.at) - num(b.at));
    const latest = hist.length ? num(hist[hist.length - 1].at) : 0;
    const placedLists = (v.lists || []).filter(l => !l.placing && l.rank);
    s.rankedNote = placedLists.length ? 'In ranked: ' + placedLists.map(l => `${l.rank.name} in ${l.name} (${l.mode})`).join(', ') + '.' : null;
    if (s.rankedSeen == null) { s.rankedSeen = latest; return []; } // do not replay old ranked games
    const fresh = hist.filter(h => num(h.at) > num(s.rankedSeen));
    if (!fresh.length) return [];
    s.rankedSeen = latest;
    const out = [];
    for (const h of fresh) {
      const mode = LIST_NAME[h.list] || h.mode;
      if (h.change === 'placed') out.push({ sig: 'ranked', kind: 'placed', rank: h.rank, mode, mmr: h.mmr });
      else if (h.change === 'up') out.push({ sig: 'ranked', kind: 'promoted', rank: h.rank && h.rank.replace(/ Div .*/, ''), mode, big: / I$/.test(String(h.rank || '').replace(/ Div .*/, '')) });
      else if (h.change === 'down') out.push({ sig: 'ranked', kind: 'demoted', rank: h.rank && h.rank.replace(/ Div .*/, ''), mode });
    }
    // Each game (the last three of a session): your random team-mate, or your 1s opponent, may post about it.
    for (const h of fresh.slice(-3)) {
      const partner = h.partner && h.partner.name;
      const randoms = (h.list === 1 ? h.opps : h.mates || []).filter(c => c && c.name && !c.pro && c.name !== partner);
      if (!randoms.length) continue;
      const m = h.me || {};
      const good = !!h.mvpMe || num(m.goals) >= 2 || num(m.score) >= 450;
      const bad = !good && num(m.goals) === 0 && num(m.saves) === 0 && num(m.score) < 200;
      out.push({ sig: 'ranked', kind: 'game', who: randoms[Math.abs(num(h.at)) % randoms.length].name, side: h.list === 1 ? 'opp' : 'mate',
        won: !!h.won, us: num(h.us), them: num(h.them), ot: !!h.ot, forfeit: !!h.forfeit, play: good ? 'good' : bad ? 'bad' : 'ok',
        goals: num(m.goals), saves: num(m.saves), mode: LIST_NAME[h.list] || h.mode });
    }
    // Duo sessions: one signal per partner.
    const duos = {};
    for (const h of fresh) {
      if (!h.partner || h.partner.id == null) continue;
      if ((playerOf(state, h.partner.id) || {}).name !== h.partner.name) continue; // played from another career
      const d = duos[h.partner.id] ||= { sig: 'ranked', kind: 'duo', partnerId: h.partner.id, partner: h.partner.name, games: 0, wins: 0, mode: LIST_NAME[h.list] || h.mode, rank: null };
      d.games++; if (h.won) d.wins++;
      if (h.rank) d.rank = h.rank.replace(/ Div .*/, '');
    }
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    for (const d of Object.values(duos)) {
      out.push(d);
      if (P) {
        const p = P.person(state, s, d.partnerId);
        if (p) {
          p.duo = num(p.duo) + d.games;
          p.aff = clamp(num(p.aff) + Math.min(4, d.wins) - Math.max(0, d.games - d.wins - 2), -100, 100);
          P.remember(p, state.currentDate, `${(me(state) || {}).name} and you duo'd ${d.games} ranked ${d.mode} games (${d.wins}-${d.games - d.wins})`);
        }
      }
    }
    // Pros you met in ranked lobbies (Grand Champion and up): one signal per pro, the last game decides the mood.
    const pros = {};
    for (const h of fresh) {
      for (const x of h.pros || []) {
        if (x.id == null || (playerOf(state, x.id) || {}).name !== x.name) continue; // not this career's player
        const g = pros[x.id] ||= { sig: 'ranked', kind: 'pro', proId: x.id, name: x.name, side: x.side, games: 0, wins: 0, mode: LIST_NAME[h.list] || h.mode, rank: x.rank };
        g.games++; if (h.won) g.wins++;
        Object.assign(g, { side: x.side, won: !!h.won, us: num(h.us), them: num(h.them), forfeit: !!h.forfeit, mode: LIST_NAME[h.list] || h.mode, rank: x.rank, myRank: h.rank || null });
      }
    }
    for (const g of Object.values(pros)) {
      out.push(g);
      const p = P && P.person(state, s, g.proId);
      if (!p) continue;
      const myName = (me(state) || {}).name;
      const score = g.us + '-' + g.them;
      if (g.side === 'opp') {
        P.remember(p, state.currentDate, g.won
          ? `You met ${myName} in a ranked ${g.mode} lobby and lost ${g.them}-${g.us}${g.forfeit ? ' (your team forfeited)' : ''}`
          : `You met ${myName} in a ranked ${g.mode} lobby and beat them ${g.them}-${g.us}`);
        if (g.won) p.aff = clamp(num(p.aff) + 2, -100, 100); // they noticed you
      } else {
        P.remember(p, state.currentDate, `You were ${myName}'s random team-mate in ranked ${g.mode} and ${g.won ? 'won' : 'lost'} ${score}`);
        p.aff = clamp(num(p.aff) + (g.won ? 2 : 0), -100, 100);
      }
    }
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    if (m && m.rankedPosts) {
      try { m.rankedPosts(state, s, out); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    return out;
  }

  // ---------- conversations (the AI part runs outside, in the launcher) ----------
  function nextTalk(state) {
    if (!state || !playerCareer(state)) return null;
    const s = ensure(state);
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (!P) return null;
    for (const th of Object.values(s.dms || {})) {
      if (!th || !th.wait) continue;
      const jobs = s.talkJobs.filter(j => j.key === th.key).length;
      if (th.wait > jobs) { th.wait = jobs; s.talkRev = num(s.talkRev) + 1; }
    }
    if (!s.talkJobs.length) return null;
    // What you asked comes first (after anything that person was already writing to you).
    const asked = s.talkJobs.find(j => j.type === 'reply' || j.ask);
    const job = asked ? s.talkJobs.find(j => j.key === asked.key) : s.talkJobs[0];
    let req = null;
    try { req = P.aiRequest(state, s, job); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    return { job, req };
  }
  // While a match or drill is on, the AI leaves the graphics card alone and the answers wait. They never wait for long:
  // this is the next one that has waited enough and goes out with the built-in words (no AI needed).
  // inMatch: a career match is being played; otherwise it is a drill or a ranked match, which the Hub may have missed the end of.
  function overdueTalk(state, now, inMatch) {
    if (!state || !playerCareer(state) || !state.rlcStory) return null;
    const jobs = ensure(state).talkJobs;
    const limit = j => inMatch ? 12 * 60000 : j.type === 'reply' || j.ask ? 45000 : 150000;
    const due = jobs.find(j => !(now - num(j.at) < limit(j)));
    return due ? jobs.find(j => j.key === due.key) : null;
  }
  function applyTalk(state, s, out) {
    if (!out) return;
    const chips = applyFx(state, s, out.fx, 'Conversation');
    for (const sig of out.signals || []) s.pendingSignals.push(sig);
    if (out.makeRival != null && (!s.rival || s.rival.id !== out.makeRival)) {
      const who = playerOf(state, out.makeRival);
      if (who) { helpers(state, s).setRival(who.id); s.rival.tone = 'beef'; out.note = (out.note ? out.note + ' · ' : '') + `${who.name} is now your rival`; }
    }
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    const note = [out.note].concat(chips.filter(c => c.d).map(c => c.t)).filter(Boolean).join(' · ');
    if (note && m) m.toast(s, note);
  }
  function finishTalk(state, job, result) {
    const s = ensure(state);
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (!P) return null;
    const out = P.finish(state, s, job, result);
    applyTalk(state, s, out);
    if (out && out.publish) publishInterview(state, s, out.publish);
    return out;
  }
  function publishInterview(state, s, pub) {
    const p = me(state) || {};
    const h = helpers(state, s);
    const quote = String(pub.quote || '').slice(0, 200);
    h.headline({ title: pub.headline, source: pub.outlet, writer: pub.name, body: `${pub.outlet}: ${p.name} sat down with ${pub.name}.${quote ? ` "${quote}"` : ''}` });
    h.news({ title: pub.headline, body: `${pub.name} (${pub.outlet}) interviewed ${p.name}.${quote ? `\n\n"${quote}"` : ''}` });
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    if (m && m.mediaPost) { try { m.mediaPost(state, s, pub); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); } }
    if (m) m.toast(s, `${pub.outlet} published your interview: "${pub.headline}"`);
    // Anyone you took a shot at in print reads it.
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    if (P && pub.tones && pub.tones.callout && quote) {
      const low = quote.toLowerCase();
      // Player names that are also everyday words ("Easy", "Over") only count when they are someone you have history with.
      const known = x => !!(s.people && s.people['p' + x.id]) || (s.rival && s.rival.id === x.id) || !!(s.beefs && s.beefs[x.id]);
      const word = x => COMMON_WORDS.has(x.name.toLowerCase());
      const named = (state.players || []).filter(x => x && !x.isUser && !x.retired && x.name && x.name.length >= 3 && (!word(x) || known(x)) &&
        new RegExp('(^|[^a-z0-9])' + x.name.toLowerCase().replace(/[^a-z0-9]/g, m => '\\' + m) + '($|[^a-z0-9])').test(low))
        .sort((a, b) => known(b) - known(a) || num(b.rating) - num(a.rating)).slice(0, 2);
      for (const target of named) {
        const person = P.person(state, s, target.id);
        if (!person) continue;
        const out = P.effects(state, s, person, 'callout', -2, dayNum(state.currentDate));
        applyTalk(state, s, out);
        P.remember(person, state.currentDate, `${p.name} talked about you in an interview with ${pub.outlet}: "${quote.slice(0, 120)}"`);
        P.open(state, s, target.id, `You just read ${p.name}'s interview with ${pub.outlet}, where they said: "${quote.slice(0, 200)}". React to them in DMs, in character.`, 'read your interview 🙂 interesting', { force: true });
        if (m && m.writerFor) {
          const reply = { kind: 'player', authorId: target.id, name: target.name, handle: target.name.toLowerCase().replace(/[^a-z0-9_]/g, ''), tone: 'callout' };
          const lines = ['interesting interview 🙂 see you soon', 'saw the interview. noted.', 'love the confidence. let\'s see it in game', 'someone is brave in interviews'];
          let k = 0;
          m.insert(state, m.writerFor(state, reply, lines[hashText(quote) % lines.length]), () => { k++; return ((hashText(quote) + k * 7919) % 1000) / 1000; }, 1);
        }
      }
    }
    const fx = pub.tones && pub.tones.callout ? { followersPct: 4, pressure: 0.2 } : pub.tones && num(pub.tones.humble) >= 2 ? { trust: 2 } : { followersPct: 2 };
    applyFx(state, s, fx, pub.outlet);
  }
  // Your typed reply to a post: what the author (or account) gets asked.
  function socialPlan(state, id, text) {
    if (!playerCareer(state)) return null;
    const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
    const post = findPost(state, id);
    if (!P || !post) return null;
    const s = ensure(state);
    return { req: P.socialRequest(state, s, post, text), tone: P.readTone(text), postId: post.id };
  }

  // ---------- replies on Socials ----------
  function findPost(state, id) {
    const social = state && state.social;
    if (!social) return null;
    // The Hub passes either the post itself (reply options) or its id (replying).
    const n = id && typeof id === 'object' ? Number(id.id) : Number(id);
    return (social.posts || []).find(p => p && p.id === n) || (social.archive || []).find(p => p && p.id === n) || null;
  }
  function replyOptions(state, id) {
    if (!playerCareer(state)) return null;
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    const post = findPost(state, id);
    if (!post) return null;
    const s = ensure(state);
    // Three answers written for this very post (the Hub's own posts too).
    const { replies: R, voice: V } = globalThis.__rlcStory;
    if (R && V && s.settings.enabled) {
      try { const list = R.options(state, s, post, baseCtx(state, s), V); if (list) return list; }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    if (!m || !m.replyOptionsFor || !post.rlcStory) return null;
    return m.replyOptionsFor(state, s, post, baseCtx(state, s));
  }
  // "Thank everyone": one post of yours answers all the friendly ones at once. The others are marked as read.
  function thankAll(state, s) {
    const p = me(state), social = state.social, V = globalThis.__rlcStory.voice;
    if (!p || !social || !Array.isArray(social.posts)) return { ok: false, rlcStoryError: 'There is nothing to answer.' };
    const open = social.posts.filter(x => x.mention && !x.answered && !x.mine && x.targetId === p.id);
    if (!open.length) return { ok: false, rlcStoryError: 'There is nothing to answer.' };
    const nice = open.filter(x => x.tone !== 'callout');
    for (const x of open) { x.seen = true; if (x.tone !== 'callout') x.answered = true; }
    if (!nice.length || s.thankDay === state.currentDate) return { ok: true, rlcStoryNote: 'All marked as read.' };
    s.thankDay = state.currentDate;
    const club = teamOf(state, p.teamId), r = () => rand(s), likes = Math.round(Math.max(20, num(p.followers)) * (0.03 + r() * 0.05));
    let text = null;
    try { text = V ? V.say(state, s, 'thank_all', {}, { r, who: p.name, as: 'me' }) : null; } catch { text = null; }
    const mine = { id: state.nextId++, date: state.currentDate, likes, reposts: Math.round(likes * 0.05), replies: Math.round(likes * 0.04), views: likes * 16, kind: 'player', authorId: p.id,
      name: p.name, handle: (social.mine && social.mine[0] && social.mine[0].handle) || String(p.name).toLowerCase().replace(/[^a-z0-9_]+/g, ''), club: club ? club.name : 'Free agent', followers: num(p.followers), verified: num(p.followers) >= 50000,
      text: text || 'read every single one of these. thank you 💙', mine: true, own: true, tone: 'respect' };
    social.posts.unshift(mine);
    (social.mine ||= []).unshift(mine);
    if (social.mine.length > 200) social.mine.length = 200;
    applyFx(state, s, { followersPct: 0.15 * Math.min(6, nice.length) }, 'Socials');
    return { ok: true };
  }
  function afterReply(state, id, tone, result) {
    if (!playerCareer(state)) return;
    const m = globalThis.__rlcStory && globalThis.__rlcStory.moments;
    const post = findPost(state, id);
    if (!m || !post) return;
    const s = ensure(state);
    if (!s.settings.enabled) return;
    // A typed reply: what the AI (or the built-in reader) made of it.
    const plans = globalThis.__rlcStory.replyPlans || {};
    const plan = plans[post.id];
    delete plans[post.id];
    // How well it fits the post: Good, Great, Amazing or Perfect, and the followers that come with it.
    const { replies: R, voice: V } = globalThis.__rlcStory;
    let got = null;
    if (R && V) {
      try { got = R.reward(state, s, post, tone, result, V, plan && plan.ai ? plan.fit : null); if (got) applyFx(state, s, got.fx, 'Socials'); }
      catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    try { replyEffects(state, s, m, post, tone, result, plan); }
    finally {
      // A perfect one gets a word from the crowd: once a day, and nothing you have to answer. (Every one of them used to
      // bring a new post about you, so there was always one more to answer.)
      if (got && got.grade === 3 && m.writer && s.crowdDay !== state.currentDate && !(post.rlcAbout && post.rlcAbout.t === 'crowd')) {
        s.crowdDay = state.currentDate;
        let k = 0;
        const r = () => { k++; return (hashText('crowd:' + post.id + ':' + k) % 100000) / 100000; };
        const handle = result.post && result.post.handle;
        const text = handle && R.crowd(s, V, tone, '@' + handle, r);
        if (text) { const w = m.writer(state, me(state), r); w.fan(text, 'hype', true, { t: 'crowd' }); w.posts[0].rlcQuiet = true; m.insert(state, w.posts, r, 1); }
      }
    }
  }
  function replyEffects(state, s, m, post, tone, result, plan) {
    const P = globalThis.__rlcStory.people;
    if (plan && P) {
      try { P.socialAfter(state, s, post, plan.text, plan.tone, plan); } catch (error) { globalThis.__rlcStory.lastError = String(error && error.stack || error); }
    }
    const reply = plan && plan.ai && plan.answer && plan.reply ? String(plan.reply).slice(0, 270) : null;
    if (!post.rlcStory) {
      // The Hub's own posts: the author's answer is the AI's, if it wrote one; no answer if the AI chose to ignore you.
      if (plan && plan.ai && !plan.answer && result && result.back && state.social && Array.isArray(state.social.posts)) {
        const i = state.social.posts.indexOf(result.back);
        if (i >= 0) state.social.posts.splice(i, 1);
        result.back = null;
        return;
      }
      if (!reply) return;
      if (result && result.back && typeof result.back === 'object') { result.back.text = reply; return; }
      const posts = m.writerFor ? m.writerFor(state, post, reply) : [];
      if (posts.length) { let k = 0; m.insert(state, posts, () => { k++; return ((post.id * 7919 + k * 104729) % 1000) / 1000; }); }
      return;
    }
    if (!m.replyOutcome) return;
    const today = dayNum(state.currentDate);
    const out = m.replyOutcome(state, s, post, String(tone || ''), today);
    if (!out) return;
    // One answer from the author at most: the story's own (it knows the context) over the Hub's generic one.
    const theirs = x => (post.kind === 'player' ? x.authorId === post.authorId : x.handle === post.handle);
    const back = result && result.back && typeof result.back === 'object' ? result.back : null;
    const dropBack = () => {
      if (!back || !state.social || !Array.isArray(state.social.posts)) return;
      const i = state.social.posts.indexOf(back);
      if (i >= 0) state.social.posts.splice(i, 1);
      result.back = null;
    };
    if (plan && plan.ai && !plan.answer) {
      if (out.posts) out.posts = out.posts.filter(x => !theirs(x));
      dropBack();
    } else {
      const own = (out.posts || []).find(theirs);
      if (own) { if (reply) own.text = reply; dropBack(); }
      else if (reply) { if (back) back.text = reply; else if (m.writerFor) (out.posts ||= []).unshift(...m.writerFor(state, post, reply)); }
    }
    applyFx(state, s, out.fx, 'Socials');
    // Your reply gets an answer and at most one more reaction, not a pile-on.
    if (out.posts && out.posts.length) {
      let k = 0;
      m.insert(state, out.posts, () => { k++; return ((post.id * 7919 + k * 104729) % 1000) / 1000; }, 2);
    }
    for (const f of out.later || []) s.followups.push(f);
    for (const sig of out.signals || []) s.pendingSignals.push(sig);
    if (out.makeRival != null && (!s.rival || s.rival.id !== out.makeRival)) {
      const who = playerOf(state, out.makeRival);
      if (who) { helpers(state, s).setRival(who.id); s.rival.tone = "beef"; out.note = (out.note ? out.note + " · " : "") + `${who.name} is now your rival`; }
    }
    if (out.note) m.toast(s, out.note);
  }

  // For testing a story moment on demand (not used by the window).
  function forceEvent(state, key) {
    const s = ensure(state);
    const def = getCatalogue().find(d => d.key === key);
    if (!def) return false;
    return makeCard(state, s, def, baseCtx(state, s), dayNum(state.currentDate)) !== false;
  }
  return { observe, before, heard, baseline, request, ensure, metrics, applyFx, resolve, replyOptions, afterReply, tidyPosts, freshOptions, nextTalk, overdueTalk, finishTalk, socialPlan, rankedSignals, forceEvent, simulateDrill, afterDrill,
    last: G_last, version: STORY_VERSION };
}

if (typeof module !== 'undefined') module.exports = { installStory, createCore, distinctTitles, STORY_VERSION, NOTE_KEY };
