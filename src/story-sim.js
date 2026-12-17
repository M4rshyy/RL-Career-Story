'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: simmed matches that are worth simming.
// The Hub decides a simmed game with a model of its bots: two or three rating points between the teams settle most series,
// and against the top clubs your chance is a flat zero. For YOUR matches this uses odds the way real RLCS results behave:
//  - The chance to win a best of five comes from the gap in strength on an Elo scale (about 24 points for each rating
//    point, so the spread of a Hub league is about the spread of the real European one). Strength is the Hub's own:
//    rating, form, morale and team talks of whoever is in the line-up.
//  - Both teams have a day: sometimes you are better than your rating, sometimes worse. It is one draw for the whole series.
//  - Each game is still the Hub's own game: goals, overtime, stats and the live graph. Only the odds behind it change.
// Matches between other clubs, the betting odds and everything you play yourself stay exactly as they were.
//  - The wheel: one spin before the first game of a match you sim. Mostly nothing, now and then a better chance for that series.
//
// M is the Hub's engine/sim-model.js, whose carFor() and rates() the Hub calls for every simmed game. talk is engine/team-talk.js.

function createSim(L, M, talk) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
  const G = () => globalThis.__rlcStory || {};
  const ELO_PER_POINT = 24;  // Elo points for one rating point
  const DAY = 4;             // a team's day, in rating points (standard deviation of the gap)
  const SPREAD = Math.sqrt(1 + Math.PI / 8 * Math.pow(Math.LN10 / 400 * ELO_PER_POINT * DAY, 2)); // keeps the average where the Elo scale puts it
  const SHORT = { 3: 0, 2: 15, 1: 32, 0: 45 };
  // The possible days, and how likely each is.
  const NODES = (() => { const out = []; for (let z = -2.8; z <= 2.81; z += 0.4) out.push({ z, w: Math.exp(-z * z / 2) }); const sum = out.reduce((a, n) => a + n.w, 0); for (const n of out) n.w /= sum; return out; })();

  // ---------- chances ----------
  // Best of five from the gap in strength, and one game from that.
  const bo5 = gap => 1 / (1 + Math.pow(10, -gap * ELO_PER_POINT * SPREAD / 400));
  const bo5From = p => p * p * p * (10 - 15 * p + 6 * p * p);
  function gameChance(gap) {
    const want = bo5(gap);
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (bo5From(mid) < want) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  // The chance to win `a` more games before the other side wins `b` more.
  function raceChance(p, a, b) {
    if (a <= 0) return 1;
    if (b <= 0) return 0;
    let sum = 0, ways = 1;
    for (let k = 0; k < b; k++) { sum += ways * Math.pow(p, a) * Math.pow(1 - p, k); ways = ways * (a + k) / (k + 1); }
    return sum;
  }
  // What you can expect now: every possible day, weighed by how well it explains the games so far.
  function chances(gap, bestOf, w, l) {
    const need = Math.floor(num(bestOf, 5) / 2) + 1;
    let sum = 0, series = 0, game = 0;
    for (const n of NODES) {
      const p = gameChance(gap + n.z * DAY), weight = n.w * Math.pow(p, w) * Math.pow(1 - p, l);
      sum += weight; series += weight * raceChance(p, need - w, need - l); game += weight * p;
    }
    return { series: series / sum, game: game / sum };
  }
  // The day of this series: the same for all its games.
  function dayOf(key) {
    const u = (hash(key + ':a') + 1) / 4294967297, v = (hash(key + ':b') + 1) / 4294967297;
    return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), -2.8, 2.8);
  }

  // ---------- how strong a line-up is, in rating points ----------
  const isMine = (state, list) => list.length > 0 && (list.some(p => p.id === state.userPlayerId) || (list.length >= 2 && list.every(p => p.teamId === state.userTeamId)));
  function gapOf(mine, theirs) {
    const avg = list => list.length ? list.reduce((a, x) => a + x.r, 0) / list.length : 40;
    const short = mine.length !== theirs.length ? (SHORT[Math.min(3, theirs.length)] || 0) - (SHORT[Math.min(3, mine.length)] || 0) : 0;
    return clamp(avg(mine) - avg(theirs) + short, -45, 45);
  }
  // The Hub hands a bot's level over, already moved by the difficulty: back to rating points.
  function ratingBack(state, player, level) {
    const diff = L.difficultyOf(state), own = L.matchRating(player);
    if (Math.abs(L.botRating(own, diff) - level) < 0.0015) return own;
    let lo = Math.max(30, own - 15), hi = own + 15;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (L.botRating(mid, diff) < level) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  // ---------- the wheel ----------
  // One spin for each match, before its first simmed game. What it lands on belongs to the career and the match, so closing the
  // Hub or loading an older save gives the same result again. `add` is what it does to the chance to win the series.
  const WHEEL = [{ k: 'none', share: 65, add: 0 }, { k: 'small', share: 17, add: 0.03 }, { k: 'good', share: 8, add: 0.06 }, { k: 'jackpot', share: 3, add: 0.12 }, { k: 'bad', share: 7, add: -0.03 }];
  const mineOf = (state, f) => !!f && (f.homeId === state.userTeamId || f.awayId === state.userTeamId || f.duelId != null || f.wcId != null);
  function landing(state, s, f) {
    let at = hash(`${s.careerId || s.seed || 1}:wheel:${f.id}`) / 4294967296 * 100;
    for (const w of WHEEL) { if (at < w.share) return w; at -= w.share; }
    return WHEEL[0];
  }
  // How many rating points lift the chance to win a series from where it is to `want`.
  function shiftTo(gap, bestOf, want) {
    let lo = -60, hi = 60;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (chances(gap + mid, bestOf, 0, 0).series < want) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  const canSpin = (state, s, f) => enabled(state) && (s.settings || {}).wheel !== false && mineOf(state, f) && !f.played && !(f.games || []).length
    && String(f.date) === String(state.currentDate) && state.pendingMatch !== f.id && !(s.spins || {})[f.id];
  function spin(state, s, id) {
    const f = (state.fixtures || []).find(x => x.id === id);
    if (!canSpin(state, s, f)) return { ok: false, error: (s.spins || {})[id] ? 'You already had your spin for this match.' : 'There is no spin for this match.' };
    const x = lines(state, f);
    if (!x) return { ok: false, error: 'There is no spin for this match.' };
    const w = landing(state, s, f), gap = gapOf(x.m, x.o), from = chances(gap, f.bestOf, 0, 0).series;
    // Nobody is ever certain to win, and bad luck never takes more than half of what you had.
    const to = w.add > 0 ? Math.max(from, Math.min(0.97, from + w.add)) : w.add < 0 ? Math.max(from / 2, from + w.add) : from;
    s.spins = s.spins || {};
    s.spins[f.id] = { k: w.k, d: to === from ? 0 : Math.round(shiftTo(gap, f.bestOf, to) * 1000) / 1000, from: round(from), to: round(to), date: String(state.currentDate) };
    return { ok: true, spin: s.spins[f.id] };
  }
  const shiftOf = (s, f) => num(((s.spins || {})[f.id] || {}).d);
  // The Hub's model only gets the six cars: the match is the one you had a spin for with the same line-ups.
  function shiftFor(state, mine, theirs) {
    const s = state.rlcStory, same = (a, b) => a.length === b.length && a.every(v => b.some(q => q.id === v.id));
    for (const id of Object.keys(s.spins || {})) {
      if (!num(s.spins[id].d)) continue;
      const f = (state.fixtures || []).find(x => x.id === Number(id) && !x.played), x = f && lines(state, f);
      if (x && same(x.m, mine) && same(x.o, theirs)) return s.spins[id].d;
    }
    return 0;
  }
  function tidySpins(state, s) {
    for (const id of Object.keys(s.spins || {})) {
      const f = (state.fixtures || []).find(x => x.id === Number(id));
      if (!f || (f.played && dayGap(f.date, state.currentDate) > 1)) delete s.spins[id];
    }
  }

  // ---------- inside the Hub's model ----------
  const cars = new WeakMap();
  const enabled = state => !!state && !!state.rlcStory && (!state.rlcStory.settings || state.rlcStory.settings.enabled !== false);
  function noteCar(car, player, level) { if (car && player) cars.set(car, { player, level }); return car; }
  function rates(original, home, away) {
    const plain = original(home, away), state = G().liveState;
    if (!enabled(state) || !Array.isArray(home) || !Array.isArray(away) || !home.length || !away.length) return plain;
    const read = list => list.map(c => cars.get(c)).filter(Boolean);
    const h = read(home), a = read(away);
    if (h.length !== home.length || a.length !== away.length) return plain;
    const homeMine = isMine(state, h.map(x => x.player)), awayMine = !homeMine && isMine(state, a.map(x => x.player));
    if (!homeMine && !awayMine) return plain;
    const rate = list => list.map(x => ({ id: x.player.id, r: ratingBack(state, x.player, x.level) }));
    const mine = rate(homeMine ? h : a), theirs = rate(homeMine ? a : h);
    const ids = list => list.map(x => x.id).sort((p, q) => p - q).join(',');
    const day = dayOf(`${(state.rlcStory || {}).seed || 1}:${state.currentDate}:${ids(mine)}:${ids(theirs)}`);
    const p = gameChance(gapOf(mine, theirs) + shiftFor(state, mine, theirs) + day * DAY), want = clamp(homeMine ? p : 1 - p, 0.01, 0.99);
    // The gap in the Hub's own scale that gives this chance: goals and overtime come out of it the way they always do.
    const base = M.sideStrength(home) - M.sideStrength(away), moved = x => original(home.map(c => ({ theta: c.theta + (x - base) / 2, bot: c.bot })), away.map(c => ({ theta: c.theta - (x - base) / 2, bot: c.bot })));
    let lo = -3, hi = 3;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (M.winChance(moved(mid)) < want) lo = mid; else hi = mid; }
    return moved((lo + hi) / 2);
  }
  // Put it in the Hub's model once; newer copies of this file take over through G().sim.
  function install() {
    if (!M || typeof M.rates !== 'function' || typeof M.carFor !== 'function' || M.rates.rlcStory) return !!(M && M.rates && M.rates.rlcStory);
    const carFor = M.carFor, plainRates = M.rates;
    M.carFor = Object.assign(function (player, level) {
      const car = carFor.apply(this, arguments);
      try { const sim = G().sim; return sim ? sim.noteCar(car, player, level) : car; } catch { return car; }
    }, { rlcStory: true });
    M.rates = Object.assign(function (home, away) {
      try { const sim = G().sim; if (sim) return sim.rates(plainRates, home, away); } catch (error) { G().lastError = String(error && error.stack || error); }
      return plainRates(home, away);
    }, { rlcStory: true });
    return true;
  }

  // ---------- what you see before and during a sim ----------
  const teamOf = (state, id) => { try { return L.teamById(state, id) || null; } catch { return (state.teams || []).find(t => t.id === id) || null; } };
  function lines(state, f) {
    const side = id => {
      const team = teamOf(state, id);
      return { team, list: (team ? L.lineupFor(state, team, f) : []).map(pid => L.playerById(state, pid)).filter(Boolean) };
    };
    const h = side(f.homeId), a = side(f.awayId);
    if (!h.list.length || !a.list.length) return null;
    const home = isMine(state, h.list);
    if (!home && !isMine(state, a.list)) return null;
    const rate = x => x.list.map(p => ({ id: p.id, r: L.matchRating(p) + (talk && talk.boostFor ? num(talk.boostFor(f, p.id)) : 0) }));
    return { home, mine: home ? h : a, opp: home ? a : h, m: rate(home ? h : a), o: rate(home ? a : h) };
  }
  // Your next match and the ones today, with the chance before the first game and the chance now.
  function view(state, s) {
    const out = {}, old = s.simView || {}, today = String(state.currentDate);
    tidySpins(state, s);
    let next = null;
    const list = [];
    for (const f of state.fixtures || []) {
      if (!mineOf(state, f)) continue;
      if (String(f.date) === today || (old[f.id] && f.played && dayGap(f.date, today) <= 1)) { if (!f.played || old[f.id]) list.push(f); }
      else if (!f.played && String(f.date) > today && (!next || String(f.date) < String(next.date) || (f.date === next.date && f.id < next.id))) { if (lines(state, f)) next = f; }
    }
    if (next && !list.some(f => !f.played)) list.push(next);
    for (const f of list.slice(0, 12)) {
      const was = old[f.id];
      const x = lines(state, f);
      if (!x) continue;
      const w = num(x.home ? f.homeWins : f.awayWins), l = num(x.home ? f.awayWins : f.homeWins), avg = v => v.reduce((a, q) => a + q.r, 0) / v.length;
      const gap = gapOf(x.m, x.o) + shiftOf(s, f), c = chances(gap, f.bestOf, w, l), begun = (f.games || []).length > 0;
      const start = begun && was ? was.start : chances(gap, f.bestOf, 0, 0).series;
      out[f.id] = { id: f.id, opp: (x.opp.team && x.opp.team.name) || '', bestOf: num(f.bestOf, 5), w, l, start: round(start), now: f.played ? (w > l ? 1 : 0) : round(c.series), game: f.played ? null : round(c.game),
        us: Math.round(avg(x.m)), them: Math.round(avg(x.o)), over: !!f.played };
      const had = (s.spins || {})[f.id];
      if (had) out[f.id].spin = { k: had.k, from: had.from, to: had.to }; else if (canSpin(state, s, f)) out[f.id].wheel = true;
    }
    return out;
  }
  const dayGap = (a, b) => Math.abs(Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000));
  const round = p => Math.round(clamp(p, 0, 1) * 1000) / 1000;

  return { install, noteCar, rates, view, chances, gapOf, gameChance, dayOf, lines, spin, landing, WHEEL };
}

if (typeof module !== 'undefined') module.exports = { createSim };
