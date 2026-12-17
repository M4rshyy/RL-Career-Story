'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story - Ranked (offline competitive).
// Runs in the Hub's main process. A ranked match is a Kick Off match the Hub plays with its own launcher and
// result tracking; this module only builds the line-ups (you, your bot team-mates and bot opponents, rated from
// your MMR), and turns the recorded result into MMR and ranks. Everything lives in ranked.json next to the story
// files. Nothing here touches the real game's ranks or any online service.

const PLAYLISTS = {
  1: { key: 1, name: 'Duel', mode: '1v1', scale: 0.73 },
  2: { key: 2, name: 'Doubles', mode: '2v2', scale: 1 },
  3: { key: 3, name: 'Standard', mode: '3v3', scale: 1 }
};
// Lower edge of each rank in Doubles MMR. Duel uses the same table times its scale.
const TIERS = [
  ['Bronze I', 0], ['Bronze II', 175], ['Bronze III', 235],
  ['Silver I', 295], ['Silver II', 355], ['Silver III', 415],
  ['Gold I', 475], ['Gold II', 535], ['Gold III', 595],
  ['Platinum I', 655], ['Platinum II', 715], ['Platinum III', 775],
  ['Diamond I', 835], ['Diamond II', 915], ['Diamond III', 995],
  ['Champion I', 1075], ['Champion II', 1195], ['Champion III', 1315],
  ['Grand Champion I', 1435], ['Grand Champion II', 1575], ['Grand Champion III', 1715],
  ['Supersonic Legend', 1855]
];
const GROUPS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion', 'grandchampion', 'ssl'];
const PLACEMENTS = 10;
const START_MMR = 460; // a fresh account: high Silver, the bots tell us the rest within ten games
const BASE_K = 18;
const DEMOTION_BUFFER = 15;
// How strong the bots play, on the Hub's own bot scale (its Nexto at X plays like X; stock Ripple is 112),
// by Doubles MMR. Between the points it is a straight line. The top stays under the Ultimate setting, which needs Ripple.
// Tuned for someone who plays the career on Ultimate: Diamond plays like a World Class bot, Champion like Legendary.
const BOT_CURVE = [[0, 48], [295, 56], [475, 64], [655, 74], [835, 84], [1075, 92], [1435, 98], [1855, 101.5], [2100, 101.7]];

const ADJ = ['turbo', 'silent', 'lucky', 'crispy', 'salty', 'frosty', 'neon', 'shadow', 'rapid', 'cosmic', 'atomic', 'chill', 'hyper', 'mystic', 'savage', 'tiny', 'sneaky', 'golden', 'toxic', 'zesty', 'grumpy', 'feral', 'rusty', 'velvet', 'pixel', 'night', 'soggy', 'spicy'];
const NOUN = ['falcon', 'octane', 'flip', 'reset', 'ceiling', 'boost', 'pinch', 'nova', 'whiff', 'goose', 'kraken', 'taco', 'wizard', 'panda', 'comet', 'demo', 'dribble', 'rocket', 'ninja', 'pickle', 'viper', 'mango', 'sloth', 'rhino', 'kiwi', 'ghost', 'potato', 'badger'];
const TAGS = ['rl', 'ttv', 'yt', 'fn', 'gg', 'x', 'zz', 'pro', 'jr', 'og'];

function createRanked(deps) {
  const { L, K, io } = deps;
  const log = deps.log || (() => {});
  let profile = null;
  let rand = Math.random;

  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const gauss = () => { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = arr => arr[Math.floor(rand() * arr.length)];

  // ---------- profile ----------
  function blankList(list) { return { mmr: Math.round(START_MMR * ((PLAYLISTS[list] && PLAYLISTS[list].scale) || 1)), played: 0, wins: 0, losses: 0, streak: 0, peak: 0, shown: -1, placed: 0 }; }
  function load() {
    if (profile) return profile;
    let data = null;
    try { data = JSON.parse(io.read('ranked.json') || 'null'); } catch { data = null; }
    profile = data && data.v === 1 ? data : { v: 1, season: 1, name: '', photo: null, careerSave: null, careerName: '', lists: {}, history: [], windows: [], pending: null, last: null };
    for (const k of Object.keys(PLAYLISTS)) profile.lists[k] = Object.assign(blankList(k), profile.lists[k] || {});
    if (!Array.isArray(profile.history)) profile.history = [];
    if (!Array.isArray(profile.windows)) profile.windows = [];
    if (!profile.pending || profile.pending.fixtureId == null) markLive(null);
    return profile;
  }
  function save() {
    try { io.write('ranked.json', JSON.stringify(profile)); return true; } catch (e) { log('ranked: not saved: ' + e.message); return false; }
  }
  // Tells the story plugin a ranked match is on ("key list expires"), so the other team may forfeit a blowout.
  // Career matches never have this file, so they always play to the end.
  function markLive(p) {
    try { io.write('ranked-now.txt', p ? p.key + ' ' + p.list + ' ' + (Date.now() + 45 * 60000) + '\n' : ''); } catch { /* no BakkesMod data folder */ }
  }

  // ---------- ranks ----------
  function tierEdges(list, i) {
    const scale = PLAYLISTS[list].scale;
    const lo = TIERS[i][1] * scale;
    const hi = i + 1 < TIERS.length ? TIERS[i + 1][1] * scale : Infinity;
    return [lo, hi];
  }
  function tierOf(list, mmr) {
    let t = 0;
    for (let i = 0; i < TIERS.length; i++) if (mmr >= tierEdges(list, i)[0]) t = i;
    return t;
  }
  // The rank you are shown: promotions are immediate, a demotion waits until you are a little below the line.
  function shownTier(list, l) {
    const t = tierOf(list, l.mmr);
    if (l.shown < 0 || t >= l.shown) return t;
    return l.mmr >= tierEdges(list, l.shown)[0] - DEMOTION_BUFFER ? l.shown : t;
  }
  function rankInfo(list, l, tierIndex) {
    const t = tierIndex == null ? shownTier(list, l) : tierIndex;
    const [lo, hi] = tierEdges(list, t);
    const ssl = t === TIERS.length - 1;
    const step = ssl ? 1 : (hi - lo) / 4;
    const into = Math.max(0, l.mmr - lo);
    const div = ssl ? 0 : clamp(Math.floor(into / step) + 1, 1, 4);
    const divLo = lo + (div - 1) * step;
    return {
      tier: t, name: TIERS[t][0], group: GROUPS[Math.min(GROUPS.length - 1, Math.floor(t / 3))],
      level: ssl ? 0 : (t % 3) + 1, div, ssl,
      progress: ssl ? 1 : clamp((l.mmr - divLo) / step, 0, 1)
    };
  }
  // A career player's ranked MMR, from their rating: the MMR at which ranked bots are that strong.
  function mmrFromRating(list, rating) {
    let lo = 0, hi = BOT_CURVE[BOT_CURVE.length - 1][0] * PLAYLISTS[list].scale;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (botTarget(list, mid) < rating) lo = mid; else hi = mid; }
    return Math.round((lo + hi) / 2);
  }
  function rankLabel(list, mmr) { const l = { mmr, shown: -1 }; const r = rankInfo(list, l); return r.ssl ? r.name : r.name + ' Div ' + ['I', 'II', 'III', 'IV'][r.div - 1]; }

  // ---------- bots ----------
  function botTarget(list, mmr) {
    const m = mmr / PLAYLISTS[list].scale;
    for (let i = 1; i < BOT_CURVE.length; i++) {
      const [x0, y0] = BOT_CURVE[i - 1], [x1, y1] = BOT_CURVE[i];
      if (m <= x1) return y0 + (y1 - y0) * clamp((m - x0) / (x1 - x0), 0, 1);
    }
    return BOT_CURVE[BOT_CURVE.length - 1][1];
  }
  // One difficulty for the match (it is per save), then each car's rating so the Hub's own bot maths lands on
  // that car's target strength.
  function solveStrengths(targets) {
    const diffs = (L.DIFFICULTIES || []).filter(d => d.id !== 'ultimate'); // Ultimate forces Ripple on every car
    const bot = (r, d) => num(L.botRating(r, d), 40);
    let best = null;
    for (const d of diffs) {
      const lo = bot(40, d), hi = bot(99, d);
      let err = 0;
      for (const t of targets) err += t < lo ? lo - t : t > hi ? t - hi : 0;
      err += Math.abs(num(d.botShift)) * 0.001; // prefer the gentlest shift that fits
      if (!best || err < best.err) best = { d, err };
    }
    const d = best ? best.d : { id: 'professional', botShift: 0 };
    const ratings = targets.map(t => {
      let lo = 40, hi = 99;
      for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (bot(mid, d) < t) lo = mid; else hi = mid; }
      return clamp(Math.round((lo + hi) / 2), 40, 99);
    });
    return { difficulty: d.id, ratings, achieved: ratings.map(r => bot(r, d)) };
  }

  // ---------- names ----------
  function gamerTag(used) {
    for (let i = 0; i < 40; i++) {
      const style = rand();
      const a = pick(ADJ), n = pick(NOUN), d = String(Math.floor(rand() * 999));
      let name;
      if (style < 0.25) name = a + n;
      else if (style < 0.45) name = a.charAt(0).toUpperCase() + a.slice(1) + n.charAt(0).toUpperCase() + n.slice(1);
      else if (style < 0.6) name = n + d;
      else if (style < 0.72) name = pick(TAGS) + ' ' + a + n;
      else if (style < 0.84) name = a + '_' + n;
      else if (style < 0.92) name = n.toUpperCase();
      else name = 'x' + a + n + 'x';
      name = name.slice(0, 18);
      if (!used.has(name.toLowerCase())) { used.add(name.toLowerCase()); return name; }
    }
    const fallback = 'player' + Math.floor(rand() * 99999);
    used.add(fallback);
    return fallback;
  }

  // ---------- views for the window ----------
  function listView(list) {
    const l = profile.lists[list];
    const placing = l.placed < PLACEMENTS;
    const r = rankInfo(list, l);
    const next = r.ssl ? null : (r.div < 4 ? r.name + ' Div ' + ['I', 'II', 'III', 'IV'][r.div] : (TIERS[r.tier + 1] ? TIERS[r.tier + 1][0] : null));
    return Object.assign({}, PLAYLISTS[list], {
      mmr: Math.round(l.mmr), played: l.played, wins: l.wins, losses: l.losses, streak: l.streak, peak: Math.round(l.peak || l.mmr),
      placing, placed: l.placed, placements: PLACEMENTS, rank: placing ? null : r, next,
      peakName: l.peak && !placing ? TIERS[tierOf(list, l.peak)][0] : null
    });
  }
  function view() {
    load();
    return {
      season: profile.season, name: profile.name, photo: profile.photo || null, careerSave: profile.careerSave || null, careerName: profile.careerName || '',
      lists: Object.keys(PLAYLISTS).map(k => listView(Number(k))),
      history: profile.history.slice(0, 20),
      partners: (profile.partners || []).map(p => ({ id: p.id, name: p.name, mate: !!p.mate, aff: p.aff, rank: rankLabel(2, mmrFromRating(2, p.rating)).replace(/ Div .*/, ''), wait: p.until && p.until > Date.now() ? Math.ceil((p.until - Date.now()) / 60000) : 0 })),
      pending: profile.pending ? { key: profile.pending.key, list: profile.pending.list, mates: profile.pending.mates.map(p => ({ name: p.name, rank: p.rank, partner: !!p.partner, pro: !!p.pro })), opps: profile.pending.opps.map(p => ({ name: p.name, rank: p.rank, pro: !!p.pro })), at: profile.pending.at } : null,
      last: profile.last || null
    };
  }

  // ---------- a match ----------
  // Would they queue with you? Friends say yes, people who barely know you often do not.
  const DECLINE = {
    warm: ['cant rn, in scrims 😭 later?', 'give me 20 mins', 'just got off, too tired lol', 'not tonight, tomorrow?'],
    cold: ['nah im good', 'busy', 'maybe another time', 'queueing with my team rn']
  };
  function askPartner(id) {
    const p = (profile.partners || []).find(x => x.id === id);
    if (!p) return { ok: false, error: 'They are not on your list any more. Open Ranked from your career to refresh it.' };
    if (p.until && p.until > Date.now()) return { ok: false, error: `${p.name} said no a moment ago. Try again in ${Math.ceil((p.until - Date.now()) / 60000)} min.` };
    const chance = clamp(0.45 + num(p.aff) / 90 + (p.mate ? 0.2 : 0), 0.12, 0.97);
    if (rand() >= chance) {
      p.until = Date.now() + 10 * 60000;
      save();
      return { ok: false, declined: true, error: `${p.name}: "${pick(num(p.aff) >= 15 || p.mate ? DECLINE.warm : DECLINE.cold)}"` };
    }
    return { ok: true, p };
  }
  // How likely each random slot is a pro, by the rank of the lobby: none below Champion III, rare at GC1,
  // more than half of the lobby at Supersonic Legend.
  const PRO_CHANCE = { 17: 0.03, 18: 0.12, 19: 0.22, 20: 0.35, 21: 0.55 };
  function proPicker(list, mmr, used, partner) {
    const chance = PRO_CHANCE[tierOf(list, mmr)] || 0;
    const pool = (profile.pros || []).filter(x => !used.has(x.name.toLowerCase()) && !(partner && x.id === partner.id));
    const ratings = pool.map(x => x.rating);
    const lo = Math.min(...ratings), hi = Math.max(...ratings);
    return () => {
      if (!pool.length || rand() >= chance) return null;
      // Better pros turn up more often the higher you are.
      const weights = pool.map(x => 1 + Math.max(0, x.rating - lo) / Math.max(1, hi - lo) * 2);
      let r = rand() * weights.reduce((a, b) => a + b, 0), i = 0;
      while (i < pool.length - 1 && (r -= weights[i]) > 0) i++;
      const x = pool.splice(i, 1)[0];
      used.add(x.name.toLowerCase());
      // Pros sit at the top of the lobby; the best of them a little higher still.
      const edge = (x.rating - lo) / Math.max(1, hi - lo);
      return { name: x.name, careerId: x.id, pro: true, mmr: Math.max(0, mmr + (40 + 120 * edge) * PLAYLISTS[list].scale + gauss() * 15) };
    };
  }
  function plan(list, me, partnerId) {
    load();
    list = Number(list);
    if (!PLAYLISTS[list]) return { ok: false, error: 'Unknown playlist.' };
    if (me && me.name) profile.name = String(me.name).replace(/[;"\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!profile.name) profile.name = 'Player';
    if (me && typeof me.photo === 'string' && me.photo.startsWith('data:image/png;base64,') && me.photo.length < 360000) profile.photo = me.photo;
    if (me && me.careerSave) { profile.careerSave = String(me.careerSave).slice(0, 200); profile.careerName = String(me.careerName || '').slice(0, 60); }
    if (me && Array.isArray(me.partners)) {
      const old = profile.partners || [];
      profile.partners = me.partners.slice(0, 12).filter(p => p && Number.isSafeInteger(p.id) && p.name).map(p => {
        const was = old.find(o => o.id === p.id) || {};
        return { id: p.id, name: String(p.name).replace(/[;"\r\n\t]/g, ' ').slice(0, 24), rating: clamp(num(p.rating, 70), 40, 99), aff: clamp(num(p.aff), -100, 100), mate: !!p.mate, until: was.until || 0 };
      });
    }
    // The best players of your career's world: from Grand Champion up they turn up in your lobbies.
    if (me && Array.isArray(me.pros)) {
      profile.pros = me.pros.slice(0, 60).filter(p => p && Number.isSafeInteger(p.id) && p.name)
        .map(p => ({ id: p.id, name: String(p.name).replace(/[;"\r\n\t]/g, ' ').slice(0, 24), rating: clamp(num(p.rating, 80), 40, 99) }));
    }
    let partner = null;
    if (partnerId != null && Number(list) >= 2) {
      const r = askPartner(Number(partnerId));
      if (!r.ok) return r;
      partner = r.p;
    }
    const l = profile.lists[list];
    const placing = l.placed < PLACEMENTS;
    const used = new Set([profile.name.toLowerCase()]);
    const spread = placing ? 55 : 30;
    const mates = [], opps = [];
    if (partner) { used.add(partner.name.toLowerCase()); mates.push({ name: partner.name, mmr: mmrFromRating(list, partner.rating), partner: true, careerId: partner.id }); }
    const pro = proPicker(list, l.mmr, used, partner);
    while (mates.length < list - 1) mates.push(pro() || { name: gamerTag(used), mmr: Math.max(0, l.mmr + gauss() * 20) });
    // Matchmaking looks at your whole party; the rest of the other team is balanced around any pro in it.
    const oppAvg = (l.mmr + mates.reduce((a, c) => a + c.mmr, 0)) / list + gauss() * spread;
    for (let i = 0; i < list; i++) opps.push(pro() || { name: gamerTag(used), mmr: null });
    const fixed = opps.filter(c => c.mmr != null), free = opps.filter(c => c.mmr == null);
    const rest = free.length ? (oppAvg * list - fixed.reduce((a, c) => a + c.mmr, 0)) / free.length : 0;
    for (const c of free) c.mmr = Math.max(0, clamp(rest, oppAvg - 250, oppAvg + 250) + gauss() * 25);
    for (const p of mates.concat(opps)) { p.mmr = Math.round(p.mmr); p.rank = rankLabel(list, p.mmr).replace(/ Div .*/, ''); }
    // A match that was started but never recorded (cancelled, game closed) stays out of the career too.
    if (profile.pending && profile.pending.fixtureId != null) profile.windows.unshift({ from: profile.pending.at - 30000, to: Date.now() + 30000 });
    if (profile.windows.length > 80) profile.windows.length = 80;
    const key = 'r' + Date.now().toString(36) + Math.floor(rand() * 1e6).toString(36);
    profile.pending = { key, list, mates, opps, at: Date.now(), fixtureId: null, partner: partner ? { id: partner.id, name: partner.name } : null };
    save();
    return { ok: true, key, opts: { rlcRanked: { key, list } }, partner: partner ? partner.name : null };
  }

  // Wrapped kickoff.createMatch: the Hub hands us the Kick Off world; we make it a ranked match.
  function createMatch(original, base, opts, id) {
    load();
    const want = opts && opts.rlcRanked;
    const p = profile.pending;
    if (!p || !want || want.key !== p.key) return { ok: false, error: 'This ranked match has expired. Queue again from the Ranked screen.' };
    const size = p.list;
    const teams = (base.teams || []).filter(t => !t.national && Array.isArray(t.playerIds) && t.playerIds.length >= 3);
    if (teams.length < 2) return { ok: false, error: 'The Hub could not make the teams for this match.' };
    // Your duo partner and any pros are the real players of the Kick Off world (name, face); the rest are random.
    const byName = name => (base.players || []).find(x => x && x.name && !x.retired && x.name.trim().toLowerCase() === name.trim().toLowerCase());
    const realOf = c => (c.partner || c.pro) ? byName(c.name) || null : null;
    const realMates = p.mates.map(realOf), realOpps = p.opps.map(realOf);
    const taken = new Set(realMates.concat(realOpps).filter(Boolean).map(x => x.id));
    const home = teams[0];
    const away = teams.slice(1).find(t => t.playerIds.filter(x => !taken.has(x)).length >= size) || teams[1];
    const fill = (team, reals) => { const spare = team.playerIds.filter(x => !taken.has(x)); return reals.map(r => r ? r.id : spare.shift()); };
    const homeIds = fill(home, realMates), awayIds0 = fill(away, realOpps);
    if (homeIds.concat(awayIds0).some(x => x == null)) return { ok: false, error: 'The Hub could not make the teams for this match.' };
    const made = original(base, {
      home: home.id, away: away.id,
      me: { name: profile.name || 'Player', rating: 70 },
      lineups: { home: [K.ME].concat(homeIds), away: awayIds0 },
      control: K.ME, teamSize: size, bestOf: 1, matchLength: 'FiveMinutes', boost: 'NormalBoost',
      botSystem: opts.botSystem, difficulty: 'professional'
    }, id);
    if (!made || !made.ok) return made;
    const s = made.state;
    const fx = s.fixtures[0];
    const H = L.teamById(s, fx.homeId), A = L.teamById(s, fx.awayId);
    const homeLine = fx.lineups[fx.homeId].filter(x => x !== s.userPlayerId);
    const awayIds = fx.lineups[fx.awayId];
    const cars = p.mates.concat(p.opps);
    const solved = solveStrengths(cars.map(c => botTarget(size, c.mmr)));
    const ids = homeLine.concat(awayIds);
    ids.forEach((pid, i) => {
      const pl = L.playerById(s, pid);
      const c = cars[i];
      if (!pl || !c) return;
      // Your duo partner and pros keep who they are (name, face); everyone else is a random ranked player.
      if (!((c.partner || c.pro) && pl.name.trim().toLowerCase() === c.name.trim().toLowerCase())) {
        pl.name = c.name;
        pl.custom = true;
        delete pl.customPhoto; delete pl.photo; delete pl.realName;
        pl.nation = null;
      }
      pl.rating = solved.ratings[i]; pl.ratingExact = solved.ratings[i]; pl.form = 0;
      c.bot = Math.round(solved.achieved[i] * 10) / 10;
    });
    const me = L.playerById(s, s.userPlayerId);
    if (me) { me.rating = 70; me.form = 0; }
    // Blue and orange, no club badges: this is ranked, not a league.
    Object.assign(H, { name: 'Blue', abbrev: 'BLU', logo: 'Custom.svg', colors: ['#1d6fff', '#0a2a66'], custom: true });
    Object.assign(A, { name: 'Orange', abbrev: 'ORA', logo: 'Custom.svg', colors: ['#ff7a1a', '#6b2a00'], custom: true });
    H.playerIds = fx.lineups[fx.homeId].slice(); A.playerIds = awayIds.slice();
    s.kickoff = { kits: {} };
    s.difficulty = solved.difficulty;
    s.leagueName = 'Ranked ' + PLAYLISTS[size].name;
    fx.bestOf = 1; fx.matchLength = 'FiveMinutes'; fx.boost = 'NormalBoost';
    s.rlcRanked = { key: p.key, list: size, fixtureId: fx.id };
    syncIdentity();
    p.fixtureId = fx.id;
    p.difficulty = solved.difficulty;
    save();
    markLive(p);
    try { io.write('ranked-forfeit.txt', ''); } catch { /* none */ }
    log('ranked: ' + PLAYLISTS[size].mode + ' match ' + fx.id + ', difficulty ' + solved.difficulty + ', bots ' + cars.map(c => c.name + '=' + c.bot).join(' '));
    return made;
  }

  // Your ranked name in the game (the story plugin renames your car from career-name.txt) and your picture.
  function syncIdentity() {
    try { io.write('career-name.txt', String(profile.name || '').slice(0, 32) + '\n'); } catch { /* no BakkesMod data folder */ }
    const file = String(profile.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (!file || !io.photo || typeof profile.photo !== 'string' || !profile.photo.startsWith('data:image/png;base64,')) return;
    try {
      const bytes = Buffer.from(profile.photo.slice(profile.photo.indexOf(',') + 1), 'base64');
      if (io.photo.size(file + '.png') !== bytes.length) io.photo.write(file + '.png', bytes);
    } catch { /* photos folder missing */ }
  }

  // The match's result, after the Hub has recorded it.
  function record(state, fx, result) {
    load();
    const p = profile.pending;
    const tag = state.rlcRanked;
    if (!p || !tag || tag.key !== p.key || p.fixtureId !== fx.id) return null;
    const list = p.list;
    const l = profile.lists[list];
    const userHome = fx.homeId === state.userTeamId;
    const fromFx = side => num(userHome === (side === 'us') ? fx.homeGoals : fx.awayGoals);
    const us = result && Number.isSafeInteger(result.teamGoals) ? result.teamGoals : fromFx('us');
    const them = result && Number.isSafeInteger(result.oppGoals) ? result.oppGoals : fromFx('them');
    const won = us !== them ? us > them : (userHome ? num(fx.homeWins) > num(fx.awayWins) : num(fx.awayWins) > num(fx.homeWins));
    const placing = l.placed < PLACEMENTS;
    const teamAvg = (l.mmr + p.mates.reduce((a, c) => a + c.mmr, 0)) / list;
    const oppAvg = p.opps.reduce((a, c) => a + c.mmr, 0) / list;
    const expected = 1 / (1 + Math.pow(10, (oppAvg - teamAvg) / 350));
    const k = placing ? BASE_K * (6 - 0.4 * l.placed) : BASE_K * Math.max(1, 2 - (l.played - PLACEMENTS) / 20);
    const delta = Math.round(k * ((won ? 1 : 0) - expected));
    const before = { mmr: l.mmr, rank: placing ? null : rankInfo(list, l) };
    l.mmr = Math.max(0, l.mmr + delta);
    l.played++;
    if (won) { l.wins++; l.streak = l.streak > 0 ? l.streak + 1 : 1; } else { l.losses++; l.streak = l.streak < 0 ? l.streak - 1 : -1; }
    if (placing) l.placed++;
    const nowPlaced = l.placed >= PLACEMENTS;
    let change = null;
    const after = nowPlaced ? rankInfo(list, l) : null;
    if (nowPlaced) {
      if (placing) change = 'placed';
      else if (after.tier > before.rank.tier) change = 'up';
      else if (after.tier < before.rank.tier) change = 'down';
      else if (after.div > before.rank.div) change = 'div-up';
      else if (after.div < before.rank.div) change = 'div-down';
      l.shown = after.tier;
      l.peak = Math.max(num(l.peak), l.mmr);
    }
    const players = Array.isArray(result && result.players) ? result.players : [];
    const meRow = players.find(x => x && x.me) || {};
    const winners = players.filter(x => x && x.team === (won ? 0 : 1));
    const mvp = winners.slice().sort((a, b) => num(b.score) - num(a.score))[0];
    const entry = {
      id: p.key, at: Date.now(), list, mode: PLAYLISTS[list].mode, won, us, them, ot: !!(result && result.overtime), delta,
      mmr: Math.round(l.mmr), placing: !nowPlaced, placed: l.placed, change,
      rank: after ? (after.ssl ? after.name : after.name + ' Div ' + ['I', 'II', 'III', 'IV'][after.div - 1]) : null,
      tier: after ? after.tier : null, group: after ? after.group : null, level: after ? after.level : null,
      from: before.rank ? before.rank.name : null,
      mates: p.mates.map(c => ({ name: c.name, rank: c.rank, pro: !!c.pro })), opps: p.opps.map(c => ({ name: c.name, rank: c.rank, pro: !!c.pro })),
      pros: p.mates.map(c => [c, 'mate']).concat(p.opps.map(c => [c, 'opp'])).filter(([c]) => c.pro).map(([c, side]) => ({ id: c.careerId, name: c.name, side, rank: c.rank })),
      partner: p.partner ? { id: p.partner.id, name: p.partner.name } : null,
      forfeit: (() => { try { return String(io.read('ranked-forfeit.txt') || '').trim() === p.key; } catch { return false; } })(),
      mvp: mvp ? (mvp.me ? profile.name : String(mvp.name || '')) : null, mvpMe: !!(mvp && mvp.me),
      me: { goals: num(meRow.goals), assists: num(meRow.assists), saves: num(meRow.saves), shots: num(meRow.shots), score: num(meRow.score) }
    };
    profile.history.unshift(entry);
    if (profile.history.length > 60) profile.history.length = 60;
    profile.windows.unshift({ from: p.at - 30000, to: Date.now() + 30000 });
    if (profile.windows.length > 80) profile.windows.length = 80;
    profile.last = Object.assign({ seen: false }, entry);
    profile.pending = null;
    save();
    markLive(null);
    log('ranked: ' + entry.mode + ' ' + (won ? 'win' : 'loss') + ' ' + us + '-' + them + ', ' + (delta >= 0 ? '+' : '') + delta + ' -> ' + entry.mmr + (change ? ' (' + change + ')' : ''));
    return entry;
  }

  // Was this real match (moments log, milliseconds) a ranked one? Career Socials leave those alone.
  function isRankedTime(at) {
    load();
    const t = num(at);
    // A match being played right now (a pending one older than three hours never finished).
    if (profile.pending && profile.pending.fixtureId != null && t >= profile.pending.at - 30000 && t <= profile.pending.at + 3 * 3600 * 1000) return true;
    return profile.windows.some(w => t >= w.from && t <= w.to);
  }

  // A plain Kick Off from the main menu. No career can be open meanwhile (the Hub has you leave it first), so everything
  // played from here until one is opened again stays out of it.
  function kickOff() {
    load();
    const kicks = profile.kicks = Array.isArray(profile.kicks) ? profile.kicks : [];
    if (kicks.length && kicks[0].to == null) return;
    kicks.unshift({ from: Date.now() - 5000, to: null });
    if (kicks.length > 40) kicks.length = 40;
    save();
  }
  function careerOpen() {
    load();
    const last = (profile.kicks || [])[0];
    if (last && last.to == null) { last.to = Date.now(); save(); }
  }
  function isKickOffTime(at) {
    load();
    const t = num(at);
    return (profile.kicks || []).some(w => t >= w.from && (w.to == null || t <= w.to));
  }

  function request(req) {
    load();
    const a = req && req.a;
    if (a === 'view') return { ok: true, view: view() };
    if (a === 'plan') { const r = plan(req.list, req.me, req.partner); return Object.assign(r, { view: view() }); }
    if (a === 'partners') {
      if (Array.isArray(req.partners)) {
        const old = profile.partners || [];
        profile.partners = req.partners.slice(0, 12).filter(p => p && Number.isSafeInteger(p.id) && p.name).map(p => {
          const was = old.find(o => o.id === p.id) || {};
          return { id: p.id, name: String(p.name).replace(/[;"\r\n\t]/g, ' ').slice(0, 24), rating: clamp(num(p.rating, 70), 40, 99), aff: clamp(num(p.aff), -100, 100), mate: !!p.mate, until: was.until || 0 };
        });
        save();
      }
      return { ok: true, view: view() };
    }
    if (a === 'seen') { if (profile.last) { profile.last.seen = true; save(); } return { ok: true, view: view() }; }
    if (a === 'cancel') { if (profile.pending && profile.pending.fixtureId == null) { profile.pending = null; save(); markLive(null); } return { ok: true, view: view() }; }
    // Leaving a ranked match that was never recorded: no MMR, but whatever was played stays out of the career.
    if (a === 'abandon') {
      if (profile.pending) {
        if (profile.pending.fixtureId != null) profile.windows.unshift({ from: profile.pending.at - 30000, to: Date.now() + 30000 });
        if (profile.windows.length > 80) profile.windows.length = 80;
        profile.pending = null; save();
      }
      markLive(null);
      return { ok: true, view: view() };
    }
    if (a === 'name') {
      const name = String(req.name || '').replace(/[;"\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!name) return { ok: false, error: 'Give your player a name.', view: view() };
      profile.name = name; save(); return { ok: true, view: view() };
    }
    if (a === 'career') { profile.careerSave = req.save ? String(req.save).slice(0, 200) : null; profile.careerName = String(req.careerName || '').slice(0, 60); save(); return { ok: true, view: view() }; }
    return { ok: false, error: 'unknown request' };
  }

  function install() {
    if (K && typeof K.createMatch === 'function' && !K.createMatch.rlcRanked) {
      const original = K.createMatch;
      const wrapped = function (base, opts, id) {
        if (!opts || !opts.rlcRanked) {
          const made = original.apply(this, arguments);
          try { if (made && made.ok) api().kickOff(); } catch (e) { log('kick off: time not kept: ' + (e && e.message || e)); }
          return made;
        }
        try { return api().createMatch(original, base, opts, id); } catch (e) { log('ranked: createMatch failed: ' + (e && e.stack || e)); return { ok: false, error: 'The ranked match could not be made: ' + e.message }; }
      };
      wrapped.rlcRanked = true; wrapped.rlcOriginal = original;
      K.createMatch = wrapped;
    }
    if (typeof L.applyUserResult === 'function' && !L.applyUserResult.rlcRanked) {
      const original = L.applyUserResult;
      const wrapped = function (state, fx, result) {
        const out = original.apply(this, arguments);
        try {
          if (state && state.rlcRanked && fx && fx.id === state.rlcRanked.fixtureId && out && out.seriesOver && !out.alreadyPlayed && !out.error) api().record(state, fx, result);
        } catch (e) { log('ranked: result not recorded: ' + (e && e.stack || e)); }
        return out;
      };
      wrapped.rlcRanked = true; wrapped.rlcOriginal = original;
      L.applyUserResult = wrapped;
    }
    return 'ranked-installed';
  }

  // Wrappers find the newest copy of this module, so attaching a newer Career Story takes over.
  const api = () => (globalThis.__rlcStory && globalThis.__rlcStory.ranked) || self;
  const self = {
    install, request, view, plan, createMatch, record, isRankedTime, kickOff, careerOpen, isKickOffTime, botTarget, solveStrengths, rankInfo, rankLabel, tierOf,
    setRand: r => { rand = r; }, reset: () => { profile = null; },
    PLAYLISTS, TIERS, PLACEMENTS
  };
  return self;
}

module.exports = { createRanked };
