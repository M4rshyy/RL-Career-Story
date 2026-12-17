'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the season review.
//  - Your season on one page: results, stats and where they rank, your best moments, the biggest beef, awards, the
//    decisions people remember, and a verdict from your manager.
//  - Everything on it is read from the career (fixtures, line-ups, events, posts) and from your own Rocket League
//    matches. Nothing is made up; what is not known is left out.
// The Hub clears your season's numbers when the next one starts, so the review is made when the last match is done and
// kept in the story. While a season is running, the same page shows it "so far".
// Everything here is synchronous and runs on the career state.

function createReview(L) {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const byId = (list, id) => (Array.isArray(list) ? list : []).find(x => x && x.id === id) || null;
  const playerOf = (state, id) => { try { return L.playerById(state, id) || null; } catch { return byId(state.players, id); } };
  const sideOf = (state, id) => { let t = null; try { t = L.teamById(state, id); } catch { t = null; } return t || byId(state.teams, id) || byId(state.duels && state.duels.sides, id) || byId(state.intl && state.intl.nations, id); };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const dot = text => String(text).replace(/(^|[^.])\.\.(?!\.)/g, '$1.');
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const per = (n, games) => games ? num(n) / games : 0;
  const isoOfDay = n => new Date(n * 86400000).toISOString().slice(0, 10);
  const STAGE = { group: 'group stage', upper: 'upper bracket', lower: 'lower bracket', quarter: 'quarter-final', semi: 'semi-final', final: 'final' };
  const TITLE = { contender: 'RLCS Contender', regional_champion: 'Regional Champion', major_contender: 'Major Contender', major_champion: 'Major Champion', worlds_contender: 'Worlds Contender', world_contender: 'Worlds Contender', worlds_champion: 'World Champion', world_champion: 'World Champion' };

  // ---------- every series you played this season ----------
  function seriesOf(state) {
    const id = state.userPlayerId, out = [];
    for (const f of state.fixtures || []) {
      if (!f || !f.played) continue;
      let mine = null, goals = 0, assists = 0, saves = 0, shots = 0, games = 0, best = 0, bestGame = 0, gi = 0;
      const mates = {}, opps = {};
      for (const g of f.games || []) {
        gi++;
        const home = (g.homeLines || []).find(l => l && l.id === id), away = (g.awayLines || []).find(l => l && l.id === id), my = home || away;
        if (my) {
          mine = home ? 'home' : 'away';
          games++; goals += num(my.goals); assists += num(my.assists); saves += num(my.saves); shots += num(my.shots);
          if (num(my.goals) > best) { best = num(my.goals); bestGame = gi; }
        }
        if (!my) continue; // only the games you were in count, for you and for the others
        for (const l of (home ? g.homeLines : g.awayLines) || []) if (l && l.id !== id && l.id != null) { const m = mates[l.id] ||= { g: 0, a: 0, s: 0, n: 0 }; m.g += num(l.goals); m.a += num(l.assists); m.s += num(l.saves); m.n++; }
        for (const l of (home ? g.awayLines : g.homeLines) || []) if (l && l.id != null) opps[l.id] = num(opps[l.id]) + num(l.goals);
      }
      if (!games) continue;
      const us = num(mine === 'home' ? f.homeWins : f.awayWins), them = num(mine === 'home' ? f.awayWins : f.homeWins);
      const scope = f.duelId != null ? 'duel' : f.wcId != null ? 'nation' : 'club';
      const ev = (scope === 'duel' ? byId(state.duels && state.duels.events, f.duelId) : scope === 'nation' ? byId(state.intl && state.intl.cups, f.wcId) : byId(state.events, f.eventId)) || {};
      const opp = sideOf(state, mine === 'home' ? f.awayId : f.homeId) || {};
      out.push({ id: f.id, date: f.date, scope, mode: num(f.mode) || 3, won: us > them, us, them, score: us + '-' + them, opp: opp.name || 'them', oppId: opp.id, event: ev.name || '', kind: String(ev.kind || ''),
        stage: f.stage || '', final: f.stage === 'final', big: scope === 'nation' || /major|world/.test(String(ev.kind || '')), goals, assists, saves, shots, games, best, bestGame, mvp: f.mvpId === id, mates, opps });
    }
    return out.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id);
  }
  // Your club on a day of the season.
  function clubOn(state, s, date) {
    const list = (s.clubs || []).filter(c => c && c.id != null);
    const at = list.filter(c => (!c.joined || String(c.joined) <= String(date)) && (!c.left || String(c.left) > String(date)));
    const me = playerOf(state, state.userPlayerId) || {};
    return at.length ? at[at.length - 1].id : list.length && list[0].joined && String(list[0].joined) > String(date) ? list[0].id : me.teamId;
  }

  // ---------- the parts ----------
  function eventsOf(state, s) {
    const out = [];
    for (const e of state.events || []) {
      if (!e || e.stage !== 'done') continue;
      const club = clubOn(state, s, e.startDate || e.endDate), row = (e.standings || []).find(r => r && r.teamId === club);
      if (!row) continue;
      out.push({ name: e.name, date: e.endDate, place: num(row.placement), of: (e.field || []).length || 16, champion: e.championId === club, mvp: e.mvpId === state.userPlayerId, big: e.kind === 'major' || e.kind === 'worlds', club: (sideOf(state, club) || {}).name || '' });
    }
    return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  // Where your numbers rank in your region, per game, among players with enough games.
  function chartsOf(state, me, region) {
    const ses = me.season || {}, games = num(ses.games);
    const min = Math.max(10, Math.min(games, 25));
    if (games < 10) return [];
    const pool = (state.players || []).filter(p => p && p.season && num(p.season.games) >= min && (p.id === me.id || ((sideOf(state, p.teamId) || {}).region === region)));
    if (pool.length < 8) return [];
    const out = [];
    for (const [k, name] of [['goals', 'Goals a game'], ['assists', 'Assists a game'], ['saves', 'Saves a game']]) {
      const list = pool.map(p => ({ id: p.id, name: p.name, v: per(p.season[k], p.season.games) })).sort((a, b) => b.v - a.v || (b.id === me.id) - (a.id === me.id));
      const i = list.findIndex(x => x.id === me.id);
      if (i < 0) continue;
      out.push({ k, name, v: Math.round(list[i].v * 100) / 100, rank: i + 1, of: list.length, top: list[0].id === me.id ? null : list[0].name, topV: Math.round(list[0].v * 100) / 100 });
    }
    return out;
  }
  // You against the players next to you, in the games you played together.
  function withMates(list) {
    const t = { g: 0, a: 0, s: 0, n: 0 }, m = { g: 0, a: 0, s: 0, n: 0 };
    for (const x of list) if (x.scope === 'club') {
      t.g += x.goals; t.a += x.assists; t.s += x.saves; t.n += x.games;
      for (const y of Object.values(x.mates)) { m.g += y.g; m.a += y.a; m.s += y.s; m.n += y.n; }
    }
    const ratio = k => (t.n >= 8 && m.n && m[k] ? (t[k] / t.n) / (m[k] / m.n) : null);
    return { goals: ratio('g'), assists: ratio('a'), saves: ratio('s') };
  }

  function momentsOf(state, s, list, events, season) {
    const out = [];
    const add = (w, kind, date, title, text) => out.push({ w, kind, date, title, text: dot(text) });
    const where = x => [x.event, x.scope === 'duel' ? `${x.mode}v${x.mode}` : '', STAGE[x.stage] || ''].filter((v, i) => v && !(i === 1 && x.event.includes(v))).join(', ');
    const did = x => [x.goals && plural(x.goals, 'goal'), x.assists && plural(x.assists, 'assist'), x.saves && plural(x.saves, 'save')].filter(Boolean).join(', ');
    const there = e => list.some(x => x.scope === 'club' && x.event === e.name);
    for (const e of events) {
      if (!there(e)) continue;
      if (e.champion) add(60 + (e.big ? 20 : 0), 'trophy', e.date, `${e.name} champions`, `${e.club} won it, with you in the team${e.mvp ? ', and you were MVP of the event' : ''}.`);
      else if (e.place && e.place <= 4) add(26 + (e.big ? 14 : 0) - e.place * 2, 'run', e.date, `${e.place === 2 ? 'The final' : 'Top ' + e.place} of ${e.name}`, `${e.club} finished ${ord(e.place)} of ${e.of}.`);
    }
    const bo = list.filter(x => x.scope !== 'club' && x.final && x.won);
    for (const x of bo) add(58 + (/world/i.test(x.event) ? 20 : 0), 'trophy', x.date, `${x.event || x.mode + 'v' + x.mode} winner`, `${x.score} against ${x.opp} in the final.`);
    for (const x of list) if (x.won && did(x)) add(x.goals * 3 + x.assists * 2 + x.saves * 1.5 + (x.mvp ? 8 : 0) + (x.final ? 10 : 0) + (x.big ? 5 : 0) + (s.rival && x.opps[s.rival.id] != null ? 6 : 0), 'series', x.date, `${x.score} against ${x.opp}`, `${did(x)}${x.mvp ? ' and MVP of the series' : ''}. ${where(x)}.`);
    for (const x of list) if (x.best >= 2) add(x.best * 6 - (x.won ? 0 : 4), 'game', x.date, x.best >= 3 ? `${x.best === 3 ? 'A hat trick' : x.best + ' goals in one game'} against ${x.opp}` : `Two in one game against ${x.opp}`, `Game ${x.bestGame}, ${where(x)}. The series ended ${x.score}.`);
    const real = (s.moments || []).filter(m => num(m.season, 1) === season);
    const top = real.slice().sort((a, b) => val(b) - val(a))[0], kept = s.rl && s.rl.season && s.rl.season[season] && s.rl.season[season].top;
    const r = kept && (!top || val(kept) > val(top)) ? kept : top;
    if (r && val(r) >= 6) add(12 + val(r), 'real', r.date, num(r.goals) >= 3 ? 'A hat trick on the sticks' : 'Your best match on the sticks', `${[num(r.goals) && plural(r.goals, 'goal'), num(r.assists) && plural(r.assists, 'assist'), num(r.saves) && plural(r.saves, 'big save')].filter(Boolean).join(', ')} in Rocket League${r.best ? `, the best one ${/^[aeiou]/i.test(r.best) ? 'an' : 'a'} ${r.best}` : ''}.`);
    let run = 0, bestRun = 0, end = null;
    for (const x of list.filter(y => y.scope === 'club')) { run = x.won ? run + 1 : 0; if (run > bestRun) { bestRun = run; end = x; } }
    if (bestRun >= 3) add(10 + bestRun * 3, 'streak', end.date, `${bestRun} series won in a row`, `It got to ${bestRun} at ${end.event}, with the win over ${end.opp}.`);
    // Chapters of the story that belong on the list.
    const KEY = { new_club: [17, e => e.title, e => `You arrived and chose to "${low(e.choice)}".`], recalled: [15, () => 'Back in the starting three', e => `Your answer: "${e.choice}".`], moment_highlight: [18, e => e.title, e => `"${e.choice}", you said.`],
      rl_drought_over: [13, e => e.title, e => `"${e.choice}", you said.`], trust_high: [11, e => e.title, e => `Your answer: "${e.choice}".`], reply_bond: [9, e => e.title, e => `You chose to "${low(e.choice)}".`], big_match_after: [20, e => e.title, e => (e.body || [])[0] || e.outcome] };
    for (const e of s.log || []) {
      if (num(e.season, 1) !== season || !KEY[e.key] || (!e.choice && e.key !== 'big_match_after')) continue;
      if (e.key === 'big_match_after' && !/followers|\+/.test((e.chips || []).filter(c => c.d > 0).map(c => c.t).join())) continue;
      const [w, t, x] = KEY[e.key];
      add(w, 'story:' + e.key, e.date, t(e), x(e));
    }
    const marks = (s.log || []).filter(e => e.key === 'follower_mark' && num(e.season, 1) === season);
    if (marks.length) add(12, 'fans', marks[0].date, marks[0].title, 'The biggest your account has ever been.');
    // The best of them, not three of the same kind, and not two about the same day's match; then in the order they happened.
    out.sort((a, b) => b.w - a.w);
    const pick = [], kinds = {};
    for (const m of out) {
      const max = { trophy: 4, series: 2, run: 2 }[m.kind] || 1;
      if (num(kinds[m.kind]) >= max) continue;
      if ((m.kind === 'game' || m.kind === 'series') && pick.some(p => (p.kind === 'game' || p.kind === 'series' || p.kind === 'trophy') && p.date === m.date)) continue;
      kinds[m.kind] = num(kinds[m.kind]) + 1;
      pick.push(m);
      if (pick.length >= 5) break;
    }
    return pick.sort((a, b) => String(a.date).localeCompare(String(b.date))).map(({ w, ...m }) => m);
  }
  const val = m => num(m.goals) * 3 + num(m.assists) * 1.5 + num(m.saves) + (m.mech || []).length * 4 - num(m.mistakes);
  const low = t => { t = String(t || '').replace(/[."]+$/g, '').replace(/^"/, ''); return /^[A-Z][a-z' ]/.test(t) && !/^I\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; };

  function worstOf(list, events) {
    const bad = list.filter(x => !x.won).map(x => ({ x, w: (x.them - x.us) * 3 - x.goals * 2 - x.assists - x.saves * 0.5 + (x.final ? 6 : 0) + (x.big ? 3 : 0) })).sort((a, b) => b.w - a.w)[0];
    if (!bad) return null;
    const x = bad.x, nothing = !x.goals && !x.assists;
    return { date: x.date, title: `${x.score} against ${x.opp}`, text: dot(`${[x.event, STAGE[x.stage]].filter(Boolean).join(', ')}. ${nothing ? 'No goals, no assists, and a long way home.' : x.final ? 'So close you could see the trophy.' : 'One to leave out of the highlight video.'}`) };
  }

  // Who it was personal with this season.
  function beefOf(state, s, list, season, from, live) {
    const at = {};
    for (const x of list) for (const [id, goals] of Object.entries(x.opps)) { const o = at[id] ||= { met: 0, w: 0, l: 0, goals: 0, solo: 0 }; o.met++; if (x.mode === 1) o.solo += goals; if (x.won) o.w++; else o.l++; o.goals += goals; }
    const ids = new Set([...Object.keys(at), ...Object.keys(s.beefs || {}), ...(s.rival ? [String(s.rival.id)] : [])].map(Number));
    const all = ((state.social && state.social.posts) || []).concat((state.social && state.social.archive) || []);
    const shots = {};
    for (const p of all) if (p && p.kind === 'player' && p.targetId === state.userPlayerId && p.tone === 'callout' && p.text && (!from || String(p.date) >= from)) (shots[p.authorId] ||= []).push(p);
    let best = null;
    for (const id of ids) {
      const p = playerOf(state, id);
      if (!p || p.isUser) continue;
      const b = s.beefs && s.beefs[id], riv = s.rival && s.rival.id === id, o = at[id] || { met: 0, w: 0, l: 0, goals: 0 }, said = shots[id] || [];
      const w = (b ? 6 + num(b.heat) * 2 : 0) + (riv ? 8 + (s.rival.tone === 'beef' ? 3 : 0) : 0) + num((s.nemesis || {})[id]) * 1.5 + said.length * 1.2 + o.l * 0.8 + o.met * 0.4;
      if (!best || w > best.w) best = { w, p, b, riv, o, said };
    }
    if (!best || best.w < 4) return null;
    const { p, b, riv, o, said } = best, team = sideOf(state, p.teamId) || {};
    const start = (s.log || []).filter(e => num(e.season, 1) === season && String(e.title || '').includes(p.name) && (e.cat === 'Rivalry' || e.key === 'reply_beef')).slice(-1)[0];
    const last = said.slice().sort((x, y) => String(y.date).localeCompare(String(x.date)) || y.id - x.id)[0];
    const text = [];
    if (start) text.push({ date: start.date, text: start.title });
    const kind = riv && s.rival.tone === 'respect' ? 'Respect, mostly' : riv ? 'Your rival' : b ? 'Open beef' : 'Your nemesis';
    const line = !o.met ? (live ? 'You haven\'t met on the pitch yet this season.' : 'You never met on the pitch this season. Only online.')
      : `${plural(o.met, 'series', 'series')}: ${o.w} won, ${o.l} lost. ${p.name} scored ${plural(o.goals, 'goal')} against you${o.solo && o.solo < o.goals ? `, ${o.solo} of them in the 1v1s` : ''}.`;
    const sum = !o.met ? (live ? 'It\'s on the list.' : 'Next season, maybe.') : o.w > o.l ? 'You had the last word.' : o.w === o.l ? 'Nothing settled yet.' : o.w === 0 ? 'There is a bill to be paid.' : 'The score says they won this one. For now.';
    return { id: p.id, name: p.name, club: team.name || 'no club', kind, w: o.w, l: o.l, goals: o.goals, line, sum, start: text[0] || null, quote: last ? { text: String(last.text).slice(0, 160), date: last.date } : null, count: said.length };
  }

  function awardsOf(state, s, me, list, events, charts, mates, season, rl, base, live) {
    const out = [];
    const add = (w, icon, name, why) => out.push({ w, icon, name, why: dot(why) });
    for (const e of events.filter(v => list.some(x => x.scope === 'club' && x.event === v.name))) { if (e.champion) add(100 + (e.big ? 50 : 0), '🏆', `${e.name} champion`, `Won with ${e.club}.`); if (e.mvp) add(95 + (e.big ? 50 : 0), '⭐', `MVP of ${e.name}`, 'Best player of the whole event.'); }
    for (const h of (state.honours || []).slice(num(base && base.honours))) if (new RegExp('(^|[^\\w])' + me.name.replace(/[^\w]/g, m => '\\' + m) + '([^\\w]|$)').test(String(h)) && /world champions?/i.test(h) && !/^Season/.test(h)) add(140, '🏆', String(h).split(':')[0], 'World champion. It says so in the history books.');
    for (const x of list) if (x.scope === 'duel' && x.final && x.won && !/world/i.test(x.event)) add(88, '🏆', `${x.event} winner`, `${x.score} in the final against ${x.opp}.`);
    const year = Math.max(...(state.events || []).map(e => Number(String(e.endDate || '').slice(0, 4)) || 0), 0);
    const titles = (me.titles || []).filter(t => t && num(t.y) === year);
    const names = titles.map(t => (t.h ? t.h + ' ' : '') + (TITLE[t.k] || String(t.k || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())));
    if (names.length) add(60, '🎖️', names.length === 1 ? names[0] : plural(names.length, 'in-game title'), names.length === 1 ? 'A title you can wear in Rocket League.' : names.join(', ') + '.');
    const mv = num((me.season || {}).mvps);
    if (mv) add(50 + mv * 2, '⭐', mv === 1 ? 'MVP of a series' : `MVP of ${mv} series`, mv >= 6 ? 'You made a habit of it.' : 'The best player on the pitch, and not only for your side.');
    const region = (state.regions || []).find(r => r && r.id === ((sideOf(state, me.teamId) || {}).region));
    const CH = { goals: ['🎯', 'scorer'], assists: ['🪄', 'playmaker'], saves: ['🧱', 'shot-stopper'] };
    for (const c of charts) if (c.rank <= 10) add(70 - c.rank * 2, CH[c.k][0], c.rank === 1 ? `Best ${CH[c.k][1]} in ${region ? region.name : 'the region'}` : `Top ${c.rank <= 3 ? 3 : c.rank <= 5 ? 5 : 10} ${CH[c.k][1]}`, `${c.v.toFixed(2)} ${c.name.toLowerCase()}: ${c.rank === 1 ? 'nobody' : ord(c.rank) + ' of ' + c.of} ${c.rank === 1 ? 'in the league did better' : `in ${region ? region.name : 'the region'}`}.`);
    const CL = { saves: ['🧱', 'The wall', 'saves'], assists: ['🪄', 'The playmaker', 'assists'], goals: ['🎯', 'The finisher', 'goals'] };
    const own = Object.entries(mates).filter(([, v]) => v != null && v >= 1.1).sort((a, b) => b[1] - a[1])[0];
    if (own) { const [i, n, what] = CL[own[0]]; add(40, i, n, own[1] >= 1.9 ? `${own[1] >= 2.1 ? 'More than twice' : 'Twice'} as many ${what} a game as the players next to you.` : `${Math.round((own[1] - 1) * 100)}% more ${what} a game than the players next to you.`); }
    if (rl && num(rl.mech) >= 1) add(30 + Math.min(10, num(rl.mech)), '🎬', num(rl.mech) === 1 ? 'Made the highlight reel' : `Highlight reel, ${rl.mech} clips`, `${plural(rl.mech, 'mechanic goal')} in your Rocket League matches.`);
    const upset = list.find(x => x.won && x.scope === 'club' && strength(state, x.oppId) - strength(state, me.teamId) >= 4);
    if (upset) add(34, '🪓', 'Giant killer', `${upset.score} against ${upset.opp}, who were not supposed to lose that.`);
    const from = base && num(base.rating), gain = from ? num(me.rating) - from : 0;
    if (gain >= 3) add(36 + gain, '📈', 'Most improved', `${from} to ${num(me.rating)} in one season.`);
    if (rl && num(rl.m) >= 20) add(22, '🎮', 'Hands on', `${rl.m} career matches played in Rocket League by you, not simulated.`);
    if (!out.length && !live) add(1, '🪑', 'Still here', 'Not every season ends with a trophy. This one ended with you on the team sheet.');
    const seen = new Set();
    return out.sort((a, b) => b.w - a.w).filter(a => !seen.has(a.name) && seen.add(a.name)).slice(0, 6).map(({ w, ...a }) => a);
  }
  function strength(state, teamId) {
    const t = sideOf(state, teamId), r = ((t && t.playerIds) || []).map(id => num((playerOf(state, id) || {}).rating)).sort((a, b) => b - a).slice(0, 3);
    return r.length ? r.reduce((x, y) => x + y, 0) / r.length : 0;
  }

  // The decisions people will remember.
  const WEIGHT = { trophy: 10, rival_final: 10, final_heartbreak: 9, new_club: 8, offer_received: 7, losing_streak_5: 7, rival_settled: 7, reply_beef: 6, beef_match: 6, contract_signed: 5, trust_high: 6, recalled: 6, transfer_link: 4, heated_comms: 5, losing_streak_3: 4, moment_mistakes: 3, mentor_request: 4, fan_letter: 3, big_match_press: 5, season_review: 6 };
  function choicesOf(s, season) {
    const seen = new Set();
    return (s.log || []).filter(e => num(e.season, 1) === season && e.choice && WEIGHT[e.key]).map((e, i) => ({ e, w: WEIGHT[e.key] - i * 0.01 })).sort((a, b) => b.w - a.w)
      .filter(({ e }) => !seen.has(e.key) && seen.add(e.key)).slice(0, 4).map(({ e }) => ({ date: e.date, title: e.title, choice: String(e.choice).replace(/^"|"$/g, '') })).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  // ---------- the verdict ----------
  const GRADES = [[93, 'A+'], [86, 'A'], [80, 'A-'], [74, 'B+'], [68, 'B'], [62, 'B-'], [56, 'C+'], [50, 'C'], [44, 'C-'], [34, 'D']];
  const SAY = {
    top: ['You were one of the first names on my team sheet, and you earned that every week.', 'I don\'t say this often: you made my job easy.', 'When it got hard, I looked at you. That says enough.', 'If I had to build this team again tomorrow, I\'d start with you.'],
    good: ['Good season. Not a perfect one, but I know what I\'ve got in you now.', 'You earned your minutes, and I expect to give you more of them.', 'Solid. From me that\'s a compliment, ask around.', 'You did what I asked, most weeks, and some weeks you did more.'],
    flashes: ['I saw flashes. My problem is what happened in between.', 'Some nights you were the best player in the server. Some nights I had to check you were online.', 'There\'s a very good player in there. I want to see that one more often.'],
    waiting: ['You hardly played, and you never made it a problem. I noticed that.', 'Not many minutes, I know. But training doesn\'t lie, and I like what I see there.', 'Being patient is the hardest part of this job. You were.'],
    out: ['You hardly played, and nothing in training forced my hand.', 'I\'ll be straight with you: you were a long way from my first three.', 'We didn\'t get going together this season. That\'s a fact, not an insult.'],
    bad: ['It didn\'t happen for you this season, and we both know it.', 'I kept waiting for the good stretch. It didn\'t come.', 'I can\'t dress this one up for you.']
  };
  const SOFAR = ['We\'re not done yet, so call this a half-time talk.', 'Ask me again when the season is over. But since you\'re here:', 'Too early for a final word, so here\'s where I am today.'];
  const EARLY = ['Grades? We\'ve barely unpacked. Ask me again after a few matches.', 'Nothing to grade yet. Play first, then we talk.', 'Come back when there\'s something on the board. I\'ll be honest with you then.'];
  function verdictOf(state, s, me, r, hub, mates, rl, live) {
    const team = sideOf(state, me.teamId) || {}, by = (team.manager && team.manager.name) || 'The manager';
    if (me.teamId == null || !team.name) {
      // Without a club there is no manager: the agent has the last word.
      let who = null;
      try { who = L.agentOf(state); } catch { /* optional */ }
      const agent = (who && who.name) || 'Your agent', k = (hash('free:' + agent) + r.season) % 2;
      return { by: agent, role: 'your agent', club: '', grade: r.games ? (r.w > r.l ? 'B-' : 'C') : '–', band: 'free', text: [
        live ? 'No club right now, so there\'s no manager to ask. You get me instead.' : 'You end the season without a club, so there\'s no manager to ask. You get me instead.',
        r.games ? `${plural(r.games, 'game')}, ${plural(r.goals, 'goal')}, ${plural(r.assists, 'assist')}. I can sell that.` : 'It\'s hard to sell somebody who isn\'t playing, but I\'ve done it before.',
        ['Keep training and keep your phone on. I\'m making calls.', 'One good offer is all it takes. Be ready when it comes.'][k]] };
    }
    // Two or three matches into a season there is nothing to judge.
    const clubPlayed = (state.fixtures || []).filter(f => f && f.played && f.eventId != null && (f.homeId === me.teamId || f.awayId === me.teamId)).length;
    if (live && r.w + r.l < 3 && clubPlayed < 4) return { by, role: 'manager', club: team.name, grade: '–', band: 'early', text: [EARLY[(hash('early:' + by) + r.season) % EARLY.length]] };
    const trust = Math.round(num(state.trust)), share = num(hub && hub.share, 50), n = r.w + r.l, wr = n ? r.w / n : 0.5, ses = me.season || {};
    // The same lines the Hub draws for its one-sentence verdict, so the two never disagree.
    const band = share >= 60 && trust >= 65 ? 'top' : share >= 35 && trust >= 50 ? 'good' : share < 10 ? (trust >= 55 ? 'waiting' : 'out') : trust >= 35 ? 'flashes' : 'bad';
    const ratios = Object.values(mates).filter(v => v != null), form = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length - 1 : 0;
    const won = r.events.filter(e => e.champion && e.played), trophies = won.length;
    let score = 60 + (wr - 0.5) * 30 + clamp(form * 25, -8, 12) + clamp((trust - 50) * 0.35, -14, 14) + clamp(num(ses.mvps) * 1.5, 0, 8) + Math.min(18, trophies * 9);
    const [lo, hi] = { top: [74, 99], good: [62, 88], flashes: [40, 67], waiting: [46, 61], out: [30, 49], bad: [20, 49] }[band];
    score = clamp(score, lo, hi);
    const grade = (GRADES.find(g => score >= g[0]) || [0, 'F'])[1];
    // Another season picks another line: the number of the season walks through the list.
    const at = (list, salt) => list[(hash(salt + ':' + by) + r.season) % list.length];
    const lines = [];
    if (live) lines.push(at(SOFAR, 'sofar'));
    lines.push(at(SAY[band], 'open:' + band));
    const games = num(ses.games), good = [], bad = [];
    if (trophies) good.push([9, `${won[won.length - 1].name}. We won it, and you were on the pitch. Nobody takes that away.`]);
    if (mates.saves >= 1.1) good.push([(mates.saves - 1) * 10, `${plural(num(ses.saves), 'save')} in ${plural(games, 'game')}. You kept us in series we had no business being in.`]);
    if (mates.assists >= 1.1) good.push([(mates.assists - 1) * 10, `${plural(num(ses.assists), 'assist')}. You see the pass before the rest of us do.`]);
    if (mates.goals >= 1.1) good.push([(mates.goals - 1) * 10, `${plural(num(ses.goals), 'goal')}, more per game than anybody next to you.`]);
    if (num(ses.mvps) >= 3) good.push([4, `MVP of ${num(ses.mvps)} series. That's not luck, that's a level.`]);
    const from = num(r.rating.from), to = num(r.rating.to);
    if (from && to - from >= 2) good.push([to - from, `You went from ${from} to ${to}. That's work, and I saw you put it in.`]);
    if (r.trust.from != null && trust - r.trust.from >= 12) good.push([3, 'At the start I wasn\'t sure about you. Now I am.']);
    if (n >= 5 && wr < 0.4) bad.push([(0.5 - wr) * 20, `But ${plural(r.w, 'win')} from ${n} series is not enough. That's on all of us, me included.`]);
    if (num(ses.shots) >= 30 && num(ses.goals) / ses.shots < 0.25) bad.push([4, `${num(ses.shots)} shots for ${plural(num(ses.goals), 'goal')}. Getting into position is the hard part, and you do that. Now finish.`]);
    if (rl && num(rl.m) >= 8 && num(rl.mi) / rl.m >= 0.5) bad.push([num(rl.mi) / rl.m * 5, `I counted ${num(rl.mi)} goals against us that started with your own touch. Cut that in half and we're a different team.`]);
    if (share < 50 && share >= 10) bad.push([2, 'I want to leave you out less often. Make it impossible for me.']);
    const hot = (s.replies || []).filter(x => x.tone === 'callout').length;
    if (hot >= 6) bad.push([2.5, 'And put the phone down after a loss. The press office is tired.']);
    good.sort((a, b) => b[0] - a[0]); bad.sort((a, b) => b[0] - a[0]);
    if (good.length) lines.push(good[0][1]);
    if (band === 'top' && good[1]) lines.push(good[1][1]);
    if (bad.length) lines.push(bad[0][1]);
    const fine = band === 'top' || band === 'good';
    const left = num(me.contractSeasons, 9);
    const end = live ? (fine ? ['Keep going like this and you\'ll like the final version.', 'Finish it the way you\'ve been playing and we\'ll talk about bigger things.'] : ['There\'s still time to change my mind. Use it.', 'The season isn\'t over, and neither is your chance.'])
      : left <= 1 ? (fine ? ['Your contract is running out. Let\'s sit down, and let\'s end it with a signature.', 'One more thing: your contract. I want you here, so let\'s talk.'] : ['Your contract is running out, and I haven\'t decided. Help me decide.', 'We need to talk about your contract. I don\'t know yet how that talk ends.'])
        : fine ? ['Next season I want you deciding finals, not only playing in them.', 'Rest now. Next season I\'m asking for more, because you\'ve got more.', 'Next year the others will have watched your replays. Show them something new.']
          : ['Next season: every week, not every other week.', 'Come back fit, come back early, and come back angry.', 'New season, clean sheet of paper. What you write on it is up to you.'];
    lines.push(at(end, 'end'));
    return { by, role: 'manager', club: team.name || '', grade, band, text: lines.map(dot) };
  }

  // ---------- the whole thing ----------
  // live: the season is still running.
  function build(state, s, live) {
    const me = playerOf(state, state.userPlayerId);
    if (!me) return null;
    const season = num(state.season, 1), team = sideOf(state, me.teamId) || {}, ses = me.season || {}, base = (s.seasonBase || {})[season] || null;
    let hub = null;
    try { hub = L.buildSeasonReview(state); } catch { hub = null; }
    const list = seriesOf(state), club = list.filter(x => x.scope === 'club'), solo = list.filter(x => x.scope === 'duel'), nat = list.filter(x => x.scope === 'nation');
    const events = eventsOf(state, s), charts = chartsOf(state, me, team.region), mates = withMates(list), rl = (s.rl && s.rl.season && s.rl.season[season]) || null;
    for (const e of events) e.played = club.some(x => x.event === e.name);
    const amb = ((s.seasons || {})[season] || {}).ambition || null;
    const from = (base && base.date) || (hub && state.objectives && state.objectives.start && state.objectives.start.date) || state.startDate || null;
    const clubs = [];
    for (const c of s.clubs || []) { if (c.left && from && String(c.left) <= String(from)) continue; clubs.push({ name: c.name || (sideOf(state, c.id) || {}).name || '', from: c.joined && from && String(c.joined) <= String(from) ? null : c.joined || null, loan: c.loan ? true : undefined }); }
    const start = { rating: base ? num(base.rating) : hub && hub.rating ? num(hub.rating.from) : null, honours: base ? num(base.honours) : 0 };
    const r = {
      v: 1, season, live: !!live, date: state.currentDate, from, name: me.name, age: num(me.age), club: team.name || 'No club', clubs: clubs.slice(-4), status: hub ? hub.status : '',
      w: club.filter(x => x.won).length, l: club.filter(x => !x.won).length,
      games: num(ses.games), goals: num(ses.goals), assists: num(ses.assists), saves: num(ses.saves), shots: num(ses.shots), mvps: num(ses.mvps),
      solo: solo.length ? { w: solo.filter(x => x.won).length, l: solo.filter(x => !x.won).length, goals: solo.reduce((a, x) => a + x.goals, 0) } : null,
      nation: nat.length ? { name: me.nation || '', w: nat.filter(x => x.won).length, l: nat.filter(x => !x.won).length } : null,
      rl: rl && num(rl.m) ? { m: num(rl.m), w: num(rl.w), g: num(rl.g), a: num(rl.a), sv: num(rl.sv), mi: num(rl.mi), mech: num(rl.mech) } : null,
      rating: { from: start.rating || null, to: num(me.rating) }, trust: { from: base ? num(base.trust) : hub && hub.trust ? num(hub.trust.from) : null, to: Math.round(num(state.trust)) },
      followers: { from: base ? num(base.followers) : null, to: num(me.followers) },
      events, charts
    };
    r.moments = momentsOf(state, s, list, events, season);
    r.worst = worstOf(list, events);
    r.beef = beefOf(state, s, list, season, from, live);
    r.awards = awardsOf(state, s, me, list, events, charts, mates, season, rl, start, live);
    r.choices = choicesOf(s, season);
    if (amb) {
      const up = r.rating.from ? r.rating.to - r.rating.from : 0, cups = events.filter(e => e.champion && e.played).length;
      r.ambition = amb === 'trophies' ? { want: 'Silverware', done: cups > 0, text: cups ? `${plural(cups, 'trophy', 'trophies')}. Said and done.` : live ? 'Nothing in the cabinet yet.' : 'The cabinet is still empty.' }
        : amb === 'growth' ? { want: 'To keep improving', done: up >= 2, text: up > 0 ? `From ${r.rating.from} to ${r.rating.to}.` : `Still at ${r.rating.to}.` }
          : { want: 'To enjoy the ride', done: num(me.morale, 60) >= 60, text: num(me.morale, 60) >= 60 ? 'And it shows.' : 'It got heavy along the way.' };
    }
    r.verdict = verdictOf(state, s, me, r, hub, mates, rl, live);
    const last = (s.reviews || {})[season - 1];
    r.last = last ? { w: last.w, l: last.l, games: last.games, goals: last.goals, assists: last.assists, saves: last.saves, shots: last.shots, mvps: last.mvps, grade: last.verdict && last.verdict.grade } : null;
    return r;
  }

  // Where you stood when a season began: for "from ... to ..." next time.
  function mark(state, s) {
    const me = playerOf(state, state.userPlayerId);
    if (!me) return;
    (s.seasonBase ||= {})[num(state.season, 1)] = { date: state.currentDate, rating: num(me.rating), trust: Math.round(num(state.trust)), followers: num(me.followers), honours: (state.honours || []).length };
    const keys = Object.keys(s.seasonBase).map(Number).sort((a, b) => a - b);
    while (keys.length > 2) delete s.seasonBase[keys.shift()];
  }
  // After every update: while the season is over and the next has not begun, the review is (re)made.
  function watch(state, s, method) {
    const n = num(state.season, 1);
    s.reviews ||= {};
    if (s.reviews[n] && method === 'sync') return false; // nothing new between two looks
    let over = false;
    try { over = !!L.seasonComplete(state); } catch { over = false; }
    if (!over) return false;
    const r = build(state, s, false);
    if (r) s.reviews[n] = r;
    return !!r;
  }
  // The next season has begun: the review is finished and shown.
  function close(state, s, season) {
    mark(state, s);
    const r = (s.reviews || {})[season];
    if (!r) return null;
    const me = playerOf(state, state.userPlayerId) || {};
    const h = [...(state.honours || [])].reverse().find(x => String(x).startsWith('Season ' + season + ':'));
    if (h) {
      const m = String(h).match(/^Season \d+:\s*(.+?)\s+world champions(?:.*?MVP:\s*(.+?)\s*\((\d+) MVPs?\))?/i);
      if (m) {
        r.world = { champion: m[1], mvp: m[2] || null, mvps: Number(m[3]) || null };
        if (m[2] && m[2] === me.name) { r.awards.unshift({ icon: '👑', name: 'Player of the season', why: `${m[3]} MVPs, more than anybody in the world.` }); r.awards.length = Math.min(6, r.awards.length); }
      }
    }
    r.live = false;
    s.reviewNew = season;
    s.reviewLive = null;
    return r;
  }

  return { build, watch, close, mark, seriesOf, eventsOf, chartsOf };
}

if (typeof module !== 'undefined') module.exports = { createReview };
