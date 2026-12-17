'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: one match in the early rounds.
// Groups and the upper and lower bracket are decided by one match; from the quarterfinals on every series keeps the length
// you chose in the Hub. It counts for every club in your tournaments, so the table and the scorers' lists stay fair.
// The Hub can play single matches itself (its "Quick" series length does it in the groups); this only sets the length of
// matches that have not started yet. Turned off, they get the Hub's length back.

function createRounds(L, ev) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const EARLY = new Set(['group', 'upper', 'lower']);
  const FEWER = 0.65; // about how many of a season's games are left
  const G = () => globalThis.__rlcStory || {};
  const wanted = state => !!(state && state.rlcStory && state.rlcStory.settings && state.rlcStory.settings.enabled !== false && state.rlcStory.settings.rounds !== 'hub') && !state.kickoff;
  const plain = ev && typeof ev.bestOfFor === 'function' ? ev.bestOfFor.rlcRaw || ev.bestOfFor : null;
  // While the Hub makes a new career, the one that was open before has no say in it.
  let making = 0;
  const on = () => !making && wanted(G().liveState);

  // New tournaments are made with the right lengths.
  const hold = n => { making = Math.max(0, making + n); };
  function install() {
    if (typeof L.generateLeague === 'function' && !L.generateLeague.rlcRounds) {
      const make = L.generateLeague;
      L.generateLeague = Object.assign(function () {
        const r = G().rounds;
        if (r && r.hold) r.hold(1);
        try { return make.apply(this, arguments); } finally { if (r && r.hold) r.hold(-1); }
      }, make, { rlcRounds: true });
    }
    if (!plain || ev.bestOfFor.rlcRaw) return !!plain;
    ev.bestOfFor = Object.assign(function (kind, stage) {
      const rounds = G().rounds;
      return rounds && EARLY.has(stage) && rounds.on() ? 1 : plain.apply(this, arguments);
    }, { rlcRaw: plain });
    for (const name of ['buildDoubleElim', 'buildDoubleElim4', 'buildPlayoff']) {
      const original = ev[name];
      if (typeof original !== 'function') continue;
      ev[name] = Object.assign(function () {
        const slots = original.apply(this, arguments), rounds = G().rounds;
        if (rounds && rounds.on() && Array.isArray(slots)) for (const x of slots) if (EARLY.has(x.stage)) x.bestOf = 1;
        return slots;
      }, { rlcRaw: original });
    }
    return true;
  }

  // The tournaments and matches that are already there.
  function apply(state) {
    if (!plain || !state || state.kickoff || !Array.isArray(state.fixtures)) return 0;
    const single = wanted(state), begun = f => !!f && (f.played || f.id === state.pendingMatch || (f.games || []).length > 0 || num(f.homeWins) + num(f.awayWins) > 0);
    if (!single && !(state.rlcStory && state.rlcStory.rounds)) return 0; // never switched on here
    const length = (kind, stage) => single ? 1 : plain(kind, stage === 'group' ? 'group' : 'playoff', state.seriesLength);
    const fixtures = new Map(state.fixtures.map(f => [f.id, f])), kinds = new Map();
    let changed = 0;
    const event = (e, kind) => {
      if (!e || e.stage === 'done') return;
      kinds.set(e.id, kind);
      if ('groupBestOf' in e) e.groupBestOf = length(kind, 'group');
      for (const x of e.slots || []) {
        const f = x.fixtureId != null ? fixtures.get(x.fixtureId) : null;
        if (!EARLY.has(x.stage) || x.winner != null || begun(f)) continue;
        const n = length(kind, x.stage);
        if (x.bestOf !== n) { x.bestOf = n; changed++; }
        if (f && f.bestOf !== n) { f.bestOf = n; changed++; }
      }
    };
    for (const e of state.events || []) event(e, e.kind);
    for (const e of (state.duels && state.duels.events) || []) event(e, e.kind);
    for (const e of (state.intl && state.intl.cups) || []) event(e, 'worlds');
    for (const f of state.fixtures) {
      if (!EARLY.has(f.stage) || begun(f)) continue;
      const kind = f.wcId != null ? (kinds.get(f.wcId) && 'worlds') : kinds.get(f.eventId != null ? f.eventId : f.duelId);
      if (!kind) continue;
      const n = length(kind, f.stage);
      if (f.bestOf !== n) { f.bestOf = n; changed++; }
    }
    goals(state, single);
    return changed;
  }

  // Fewer games in a season: what is left of the season's goals, assists and saves target gets smaller with it.
  function goals(state, single) {
    const s = state.rlcStory, o = state.objectives, group = o && (o.groups || []).find(g => g.key === 'season');
    if (!s || !group) return;
    const r = s.rounds ||= { season: null, was: {} };
    if (single && r.season === o.season) return;
    if (!single) {
      if (r.season === o.season) for (const x of group.objectives) if (r.was[x.kind]) { const w = r.was[x.kind]; x.text = x.text.replace(String(x.target), String(w)); x.target = w; }
      r.season = null; r.was = {};
      return;
    }
    let view = null;
    try { view = (L.objectivesView(state).groups || []).find(g => g.key === 'season'); } catch { view = null; }
    if (!view) return;
    r.season = o.season; r.was = {};
    for (const x of group.objectives) {
      if (!['goals', 'assists', 'saves'].includes(x.kind) || (o.done || {})[x.id]) continue;
      const have = num(((view.objectives || []).find(v => v.id === x.id) || {}).have);
      const target = Math.max(5, Math.round((have + (x.target - have) * FEWER) / 5) * 5);
      if (target >= x.target || !String(x.text).includes(String(x.target))) continue;
      r.was[x.kind] = x.target; x.text = String(x.text).replace(String(x.target), String(target)); x.target = target;
    }
  }
  return { hold, install, apply, on, wanted, EARLY };
}

if (typeof module !== 'undefined') module.exports = { createRounds };
