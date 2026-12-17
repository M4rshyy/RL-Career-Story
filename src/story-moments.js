'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: in-game moments -> social feed, and the social feed -> story.
//  - Reads the moments the BakkesMod plugin (rlcstorymoments) writes during your matches and turns
//    them into posts in the Hub's social feed: fans, highlight accounts, teammates and opponents react
//    to your flip resets, ceiling shots, double taps, own goals and giveaways.
//  - Keeps a history of your real matches and spots runs across them: droughts, hot streaks,
//    repeated mistakes, mechanical milestones.
//  - Gives the story posts reply options that fit them, and works out what your reply leads to
//    (beefs, teammate bonds, a reputation for clapping back).
//  - Writes your career player's name, and your picture, for the in-game plugins.

function createMoments(L, io) {
  // io: { read(file), write(file, text), dir, photo?: { write(name, buffer), size(name), remove(name) } }
  const SHOW = {
    flip_reset: 'flip reset', double_tap: 'double tap', ceiling: 'ceiling shot', air_dribble: 'air dribble',
    flick: 'flick', BicycleGoal: 'bicycle kick', AerialGoal: 'aerial', LongGoal: 'long-range strike',
    BackwardsGoal: 'backwards goal', TurtleGoal: 'turtle goal', PoolShot: 'pool shot', OvertimeGoal: 'overtime winner'
  };
  const ORDER = ['flip_reset', 'double_tap', 'ceiling', 'air_dribble', 'flick', 'BicycleGoal', 'OvertimeGoal', 'PoolShot',
    'TurtleGoal', 'BackwardsGoal', 'LongGoal', 'AerialGoal'];
  const HYPE = new Set(['flip_reset', 'double_tap', 'ceiling', 'air_dribble', 'BicycleGoal', 'flick']);
  const MECH_MARKS = [5, 10, 25, 50, 100];

  const FAN_NAMES = ['boostgoblin', 'kickoffkid', 'flipresetfrank', 'grandchampgran', 'rotationruth', 'demo_daddy', 'ballchaser99',
    'aerialaddict', 'noboostnora', 'whiffking', 'saltysaves', 'ranked_refugee', 'octane_oli', 'dominus_dan', 'fennecfan',
    'plat3forever', 'ssl_someday', 'touchgrassrl', 'mustymike', 'ceilingshotsam', 'goalline_gabe', 'zero_seconds_zoe'];
  const CLIP_ACCOUNTS = [
    { name: 'RL Clips Daily', handle: 'rlclipsdaily', followers: 412000 },
    { name: 'Esports Highlights', handle: 'esportshl', followers: 238000 },
    { name: 'Mechanics Only', handle: 'mechanicsonly', followers: 151000 }
  ];

  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const slug = name => String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9_]/g, '') || 'player';
  // The Hub names in-game photos like this: lower case, letters and digits only.
  const photoName = name => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const dayNum = iso => { const t = Date.parse(String(iso || '') + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) : 0; };

  function parseLines(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try { const item = JSON.parse(line); if (item && item.v === 1 && item.type) out.push(item); } catch { /* partial line */ }
    }
    return out;
  }

  function ensureSocial(s) {
    s.rl ||= {};
    s.rl.season ||= {};
    s.rl.mech ||= {};
    s.beefs ||= {};
    s.chem ||= {};
    s.followups ||= [];
    s.pendingSignals ||= [];
    s.replies ||= [];
    s.toasts ||= [];
  }

  function toast(s, text) {
    ensureSocial(s);
    s.toastId = num(s.toastId) + 1;
    s.toasts.unshift({ id: s.toastId, text });
    if (s.toasts.length > 6) s.toasts.length = 6;
  }

  // ---------- your name and picture for the in-game plugins ----------
  function syncName(state, s) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p || !p.name) return;
    const want = s.settings.careerName === false ? '' : String(p.name).replace(/[\r\n]/g, '').slice(0, 32);
    let onDisk = null;
    try { onDisk = io.read('career-name.txt'); } catch { onDisk = null; }
    // Rewritten when the name changes, when Ranked wrote its own name here, or when the file has gone (a BakkesMod
    // reinstall): the save remembering it was written is not enough.
    if (s.nameWritten !== want || onDisk == null || onDisk.trim() !== want) {
      try { io.write('career-name.txt', want + '\n'); s.nameWritten = want; } catch { /* folder missing: BakkesMod not installed */ }
    }
    syncPhoto(state, s);
  }

  // Your picture goes where the Hub puts every player's in-game picture: photos/<name>.png, by the
  // name you play under (your career name, or your own RL name when the career name is off).
  function syncPhoto(state, s) {
    if (!io.photo) return;
    const p = L.playerById(state, state.userPlayerId);
    const playName = s.settings.careerName === false ? s.rlName : p && p.name;
    const file = photoName(playName) ? photoName(playName) + '.png' : '';
    const png = typeof s.photoPng === 'string' && s.photoPng.startsWith('data:image/png;base64,') ? s.photoPng : null;
    const want = s.settings.photo !== false && png && file ? file : '';
    const had = s.photoFile || '';
    // Take ours away when it is turned off or the name changed, but never a picture the Hub made.
    if (had && had !== want) {
      try { if (io.photo.size(had) === num(s.photoBytes, -1)) io.photo.remove(had); } catch { /* gone already */ }
      s.photoFile = ''; s.photoBytes = 0;
    }
    if (!want) return;
    const bytes = Buffer.from(png.slice(png.indexOf(',') + 1), 'base64');
    let size = -1;
    try { size = io.photo.size(want); } catch { size = -1; }
    if (size === bytes.length && s.photoFile === want) return;
    try { io.photo.write(want, bytes); s.photoFile = want; s.photoBytes = bytes.length; } catch { /* photos folder missing */ }
  }

  // ---------- posts ----------
  // A line from the voice (fresh wording every time); the old fixed lines only if it is missing.
  const voice = () => (globalThis.__rlcStory && globalThis.__rlcStory.voice) || null;
  function line(state, s, kind, vars, fallback, r, who, as) {
    const V = voice();
    let t = null;
    try { t = V ? V.say(state, s, kind, vars, { r, who, as }) : null; } catch { t = null; }
    return t || (Array.isArray(fallback) ? fallback[Math.floor(r() * fallback.length) % fallback.length] : fallback);
  }
  function writer(state, p, r) {
    const posts = [];
    const pickFrom = arr => arr[Math.floor(r() * arr.length)];
    const followers = num(p.followers, 100);
    const scale = Math.max(40, followers);
    const fanName = () => pickFrom(FAN_NAMES) + (r() < 0.5 ? String(Math.floor(r() * 99)) : '');
    return {
      posts, pickFrom,
      fan(text, tone, big, about) {
        const name = fanName();
        posts.push({ kind: 'fan', authorId: -1, viewer: true, name, handle: name, club: '', followers: Math.floor(50 + r() * 900),
          verified: false, text, targetId: p.id, tone: tone || 'hype', mention: true, seen: false, rlcAbout: about || null,
          likes: Math.floor(scale * (big ? 0.6 : 0.08) * (0.5 + r())) });
      },
      clip(text, about) {
        const acc = pickFrom(CLIP_ACCOUNTS);
        posts.push({ kind: 'fan', authorId: -1, viewer: true, name: acc.name, handle: acc.handle, club: '', followers: acc.followers,
          verified: true, text, targetId: p.id, tone: 'hype', mention: true, seen: false, rlcAbout: about || null,
          likes: Math.floor(acc.followers * (0.01 + r() * 0.03)) });
      },
      player(who, text, tone, about) {
        if (!who) return;
        const club = L.teamById(state, who.teamId) || {};
        posts.push({ kind: 'player', authorId: who.id, name: who.name, handle: slug(who.name), club: club.name || '',
          followers: num(who.followers, 500), verified: num(who.followers) > 20000, text, targetId: p.id, tone: tone || '',
          mention: true, seen: false, rlcAbout: about || null, likes: Math.floor(num(who.followers, 500) * (0.02 + r() * 0.05)) });
      },
      // Someone from a ranked lobby: a random account with their in-game name.
      stranger(name, text, tone, about) {
        posts.push({ kind: 'fan', authorId: -1, viewer: true, name, handle: slug(name) || name, club: '', followers: Math.floor(20 + r() * 400),
          verified: false, text, targetId: p.id, tone: tone || 'hype', mention: true, seen: false, rlcAbout: about || null,
          likes: Math.floor(scale * 0.05 * (0.5 + r())) });
      },
      club(text, about) {
        const club = L.teamById(state, p.teamId) || {};
        posts.push({ kind: 'club', authorId: -1, clubId: club.id, name: club.name || 'Club', handle: slug(club.name || 'club'),
          followers: num(club.followers, 5000), verified: true, text, targetId: p.id, mention: true, seen: false, rlcAbout: about || null,
          likes: Math.floor(num(club.followers, 5000) * (0.03 + r() * 0.04)) });
      }
    };
  }

  // How many posts in a day ask for an answer (settings.posts). The rest are on the timeline like everybody else's: no
  // number on the Socials tab, no answer wanted. The most important posts of a match are written first, so they keep theirs.
  const ASKS = { few: 3, normal: 7, lots: 99 };
  const postsOf = s => { const k = s && s.settings && s.settings.posts; return ASKS[k] ? k : 'few'; };
  function calmDown(state, list) {
    const s = state.rlcStory;
    if (!s) return;
    const day = s.askDay && s.askDay.date === state.currentDate ? s.askDay : (s.askDay = { date: state.currentDate, n: 0 }), top = ASKS[postsOf(s)];
    for (const p of list) {
      if (!p.mention || p.seen) continue;
      if (day.n < top && !p.rlcQuiet) day.n++;
      else { p.mention = false; p.seen = true; }
      delete p.rlcQuiet;
    }
  }
  // The Hub writes posts that ask for an answer as well. They count for the same day, after the ones about your own matches.
  function calmHub(state) {
    const s = state.rlcStory, all = state.social && state.social.posts;
    if (!s || !Array.isArray(all) || postsOf(s) === 'lots') return;
    const last = s.askLast, top = all.reduce((a, p) => Math.max(a, Number(p && p.id) || 0), 0);
    s.askLast = Math.max(Number(last) || 0, top);
    if (last == null) return; // what is already there stays as it is
    const list = all.filter(p => p && p.id > last && !p.rlcStory && p.mention && !p.seen && !p.mine);
    if (list.length) calmDown(state, list);
  }
  function insert(state, posts, r, max = 7) {
    const social = state.social;
    if (!social || !Array.isArray(social.posts) || !posts.length) return 0;
    const list = posts.slice(0, max);
    calmDown(state, list);
    for (const post of list.slice().reverse()) { // reversed so the first (biggest) ends up on top
      const views = Math.floor(post.likes * (14 + r() * 20));
      social.posts.unshift(Object.assign({ id: state.nextId++, date: state.currentDate, likes: post.likes,
        reposts: Math.floor(post.likes * (0.04 + r() * 0.08)), replies: Math.floor(post.likes * (0.03 + r() * 0.08)), views, rlcStory: true }, post));
    }
    return list.length;
  }

  function myHandleOf(state, p) {
    return (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || slug(p.name);
  }

  // ---------- whose matches are these? ----------
  // The plugin's log is one file for every career. moments-owner.json says which career was open last and how far the log
  // has been read. A career that was not the one open (a new one, or one you come back to) starts from now: the matches
  // and ranked games before that were played in another.
  let owner = null;
  function claim(s) {
    let on = null;
    try { on = JSON.parse(io.read('moments-owner.json') || 'null'); } catch { on = null; }
    on ||= owner; // the file could not be written: at least for as long as the Hub is open
    if (!on || on.id !== s.careerId) {
      s.momentsAt = Math.max(num(s.momentsAt), Date.now());
      s.rankedSeen = null;
    } else if (num(on.at) > num(s.momentsAt)) s.momentsAt = num(on.at); // an older copy of this save: those are done
    mark(s, on);
  }
  function mark(s, on = owner) {
    if (on && on.id === s.careerId && num(on.at) === num(s.momentsAt)) { owner = on; return; }
    owner = { id: s.careerId, at: num(s.momentsAt) };
    try { io.write('moments-owner.json', JSON.stringify(owner)); } catch { /* no BakkesMod data folder */ }
  }
  // Careers started before that was kept: the last matches of the career before came along on the first day. They go,
  // with the posts and cards they made. Only on a first day without any match, so nothing of this career's own is lost.
  function dropBorrowed(state, s) {
    const day = state.startDate, of = x => x && x.date === day;
    if (!day || num(state.season, 1) !== 1 || dayNum(state.currentDate) - dayNum(day) > 45) return 0;
    if (!(s.moments || []).some(of) || (state.fixtures || []).some(f => f.played && f.date <= day)) return 0;
    const gone = s.moments.filter(of).length;
    s.moments = s.moments.filter(m => !of(m));
    s.rl = { season: {}, mech: {} };
    for (const entry of s.moments.slice().reverse()) count(s, entry);
    if (state.social && Array.isArray(state.social.posts)) state.social.posts = state.social.posts.filter(p => !(p && p.rlcStory && of(p)));
    const made = c => of(c) && /^(rl_|moment_)/.test(String(c.key));
    const keys = [...(s.queue || []), ...(s.log || [])].filter(made).map(c => c.key);
    s.queue = (s.queue || []).filter(c => !made(c));
    s.log = (s.log || []).filter(c => !made(c));
    const year = (s.seasons || {})[num(state.season, 1)];
    if (year && num(year.cards)) year.cards = Math.max(0, year.cards - keys.length);
    for (const k of Object.keys(s.cool || {})) if (/^(rl_|moment_)/.test(k) && !s.log.some(c => c.key === k)) { delete s.cool[k]; if (s.seen) delete s.seen[k]; }
    if (keys.length && !s.queue.length && !s.log.length) s.lastCard = -99;
    if (of(s.postDay)) s.postDay = null;
    if (!s.moments.length) s.toasts = [];
    return gone;
  }

  // ---------- reading the plugin's log ----------
  function poll(state, s, baseCtx) {
    ensureSocial(s);
    syncName(state, s);
    claim(s);
    if (io.careerOpen) io.careerOpen(); // a Kick Off from the main menu ends here: what comes next is the career's
    dropUnfinished(s);
    let text;
    try { text = io.read('moments.jsonl'); } catch { text = null; }
    if (!text) return [];
    const items = parseLines(text);
    const since = num(s.momentsAt, 0);
    const matches = new Map();
    for (const item of items) {
      if (!item.match || num(item.at) <= since) continue;
      if (!matches.has(item.match)) matches.set(item.match, []);
      matches.get(item.match).push(item);
    }
    const signals = [];
    for (const [, list] of matches) {
      const end = list.find(x => x.type === 'match_end');
      if (!end) continue; // still playing
      const lastAt = Math.max(...list.map(x => num(x.at)));
      s.momentsAt = Math.max(num(s.momentsAt), lastAt);
      if (io.isRankedTime && list.some(x => io.isRankedTime(num(x.at)))) continue; // a ranked match: not your career
      if (io.isKickOffTime && list.some(x => io.isKickOffTime(num(x.at)))) continue; // a Kick Off from the main menu: neither
      if (end.how === 'left' || !Array.isArray(end.score)) continue; // you left before the end: no result, so no match (the Hub has you play it again)
      // Drills and freeplay (only you on the pitch) and games you only watched are not matches of yours.
      const start = list.find(x => x.type === 'match_start') || {};
      const players = Array.isArray(start.players) ? start.players : [];
      const myTeam = num(start.myTeam, -1);
      if (players.length < 2 || (myTeam !== 0 && myTeam !== 1) || !players.some(x => x && num(x.team, -1) !== myTeam && num(x.team, -1) <= 1)) continue;
      if (since === 0 && Date.now() - lastAt > 6 * 3600 * 1000) continue; // first run: skip an old backlog
      signals.push(...react(state, s, list, end, baseCtx));
    }
    mark(s);
    // Keep the log small: once everything is processed and it has grown, start a fresh file.
    // A match with no end that has been quiet for 3 hours never ends (the game was closed mid-match): it does not hold
    // the file back.
    const open = list => !list.find(x => x.type === 'match_end') && Date.now() - Math.max(...list.map(x => num(x.at))) < 3 * 3600 * 1000;
    if (text.length > 512 * 1024 && ![...matches.values()].some(open)) {
      try { io.write('moments.jsonl', ''); } catch { /* in use */ }
    }
    return signals;
  }

  // Matches you left before the end used to count, as games without a goal or a win. They go, with what they did to the numbers.
  function dropUnfinished(s) {
    const gone = (s.moments || []).filter(m => m && m.won == null);
    if (!gone.length) return 0;
    s.moments = s.moments.filter(m => m && m.won != null);
    const less = (a, b) => Math.max(0, num(a) - num(b));
    for (const e of gone) {
      const y = s.rl.season[e.season];
      for (const m of e.mech || []) { s.rl.mech[m] = less(s.rl.mech[m], 1); if (!s.rl.mech[m]) delete s.rl.mech[m]; }
      if (!y) continue;
      y.m = less(y.m, 1); y.g = less(y.g, e.goals); y.a = less(y.a, e.assists); y.sv = less(y.sv, e.saves); y.mi = less(y.mi, e.mistakes); y.mech = less(y.mech, (e.mech || []).length);
      if (!y.m) { delete s.rl.season[e.season]; continue; }
      if (y.top && y.top.won == null) { delete y.top; for (const m of s.moments.slice().reverse()) if (m.season === e.season) best(y, m); }
    }
    if (s.rl.droughtOn && !s.moments.slice(0, 4).every(m => num(m.goals) === 0)) s.rl.droughtOn = false;
    return gone.length;
  }

  // Your best match of the season, for the season review (s.moments only keeps the last 60).
  const worth = m => num(m.goals) * 3 + num(m.assists) * 1.5 + num(m.saves) + (m.mech || []).length * 4 - num(m.mistakes);
  function best(season, entry) {
    if (!season.top || worth(entry) > worth(season.top)) season.top = { date: entry.date, goals: entry.goals, assists: entry.assists, saves: entry.saves, best: entry.best, mech: (entry.mech || []).slice(0, 4), mistakes: entry.mistakes, won: entry.won };
  }

  // A match of yours goes into the season's numbers.
  function count(s, entry) {
    const season = s.rl.season[entry.season] ||= { m: 0, w: 0, g: 0, a: 0, sv: 0, mi: 0, mech: 0 }, mechs = entry.mech || [];
    season.m++; if (entry.won) season.w++;
    season.g += entry.goals; season.a += entry.assists; season.sv += entry.saves; season.mi += entry.mistakes; season.mech += mechs.length;
    for (const m of mechs) s.rl.mech[m] = num(s.rl.mech[m]) + 1;
    best(season, entry);
  }

  function react(state, s, list, end, baseCtx) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p) return [];
    const ctx = baseCtx();
    const myHandle = myHandleOf(state, p);
    const start = list.find(x => x.type === 'match_start') || {};
    const meStart = (start.players || []).find(x => x && x.me);
    if (meStart && meStart.name && meStart.name !== p.name) s.rlName = String(meStart.name).slice(0, 32);
    const myTeam = num(start.myTeam, num(end.myTeam, -1));
    const won = Array.isArray(end.score) && myTeam >= 0 ? end.score[myTeam] > end.score[1 - myTeam] : null;
    const byName = name => (state.players || []).find(x => x.name === name && !x.isUser);
    const seed = hash(start.match || end.match || String(Date.now()));
    let n = 0;
    const r = () => { n++; return (hash(seed + ':' + n) % 10000) / 10000; };
    const w = writer(state, p, r);
    const { fan, clip, player, pickFrom } = w;
    // Who you played: the club of anyone on the other side.
    const oppPlayer = (start.players || []).map(x => x && num(x.team, -1) !== myTeam && num(x.team, -1) <= 1 ? byName(x.name) : null).find(Boolean);
    const oppTeam = oppPlayer ? L.teamById(state, oppPlayer.teamId) : null;
    const V0 = { me: '@' + myHandle, name: p.name, club: ctx.clubShort, they: ctx.they, their: ctx.their, opp: oppTeam ? (oppTeam.name || oppTeam.abbrev) : null };
    const say = (kind, extra, fallback, who, as) => line(state, s, kind, Object.assign({}, V0, extra || {}), fallback, r, who, as);

    const goals = list.filter(x => x.type === 'goal' && x.me);
    const assists = list.filter(x => x.type === 'goal' && !x.me && (x.tags || []).includes('set_up'));
    const conceded = list.filter(x => x.type === 'conceded');
    const mistakes = conceded.filter(x => (x.tags || []).some(t => t === 'own_touch' || t === 'giveaway'));
    const saves = list.filter(x => x.type === 'stat' && x.me && (x.stat === 'EpicSave' || x.stat === 'Savior')).length;
    const demos = list.filter(x => x.type === 'demo' && x.me).length;
    const signals = [];
    let boostPct = 0;
    let best = null;
    const mechs = [];

    // A run of real matches without a goal ends here: the feed notices first.
    const hist = s.moments || [];
    let dry = 0;
    for (const m of hist) { if (num(m.goals) > 0) break; dry++; }
    if (goals.length && dry >= 4) {
      clip(say('clip_drought', { n: dry }, [`${dry} matches. finally. @${myHandle} is back on the scoresheet`], null, 'clip'),
        { t: 'drought', what: 'goal' });
    }

    for (const g of goals) {
      const keys = [...(g.tags || []), ...(g.stats || [])];
      const top = ORDER.find(k => keys.includes(k));
      if (!top) continue;
      const what = SHOW[top];
      if (HYPE.has(top)) mechs.push(top);
      if (!best || ORDER.indexOf(top) < ORDER.indexOf(best.top)) best = { top, what, g };
      if (HYPE.has(top)) {
        clip(say('clip_highlight', { what }, [`${ctx.me} with the ${what} 🤯 career clip of the year?`], null, 'clip'), { t: 'highlight', what });
        fan(say('fan_highlight', { what }, [`@${myHandle} THAT ${what.toUpperCase()} 😭😭`]), 'hype', true, { t: 'highlight', what });
        boostPct += 3;
      } else {
        fan(say('fan_goal', { what }, [`clean ${what} @${myHandle}`]), 'hype', false, { t: 'goal', what });
        boostPct += 0.8;
      }
    }
    if (goals.length >= 3) {
      w.club(say('club_hattrick', { n: goals.length }, `🎩 HAT TRICK for ${p.name}! ${goals.length} goals today.`, null, 'club'), { t: 'goal', what: 'hat trick' });
      boostPct += 2;
    }
    if (assists.length) {
      const scorer = byName(assists[0].by);
      player(scorer, say('thanks', null, [`what a ball from @${myHandle} 🤝`], scorer && scorer.name),
        'respect', scorer && { t: 'thanks', who: scorer.id });
    }
    for (const m of mistakes.slice(0, 2)) {
      const scorer = byName(m.by);
      const own = (m.tags || []).includes('own_touch');
      fan(own ? say('fan_own', null, [`@${myHandle} scored for the other team 💀`]) : say('fan_giveaway', null, [`@${myHandle} gave that one away tbh`]), 'callout', false, { t: 'mistake' });
      if (scorer && r() < 0.6) player(scorer, own ? say('mock_own', null, `thanks for the help @${myHandle} 😂`, scorer.name) : say('mock_giveaway', null, `appreciate the pass @${myHandle} 😂`, scorer.name), 'callout', { t: 'mock', who: scorer.id, won });
      boostPct -= 0.5;
    }
    for (const d of list.filter(x => x.type === 'demo').slice(0, 2)) {
      if (d.me) fan(say('fan_demo', { victim: d.victim }, [`@${myHandle} just deleted ${d.victim} 💥`]), 'hype', false, { t: 'demo' });
      else if (d.meVictim) {
        const who = byName(d.by);
        if (who && r() < 0.5) player(who, say('player_bump', null, `sit down @${myHandle} 🚗💨`, who.name), 'callout', { t: 'bump', who: who.id, won });
        else fan(say('fan_bumped', { by: d.by }, `@${myHandle} got absolutely flattened by ${d.by} lol`), 'callout', false, { t: 'bumped' });
      }
    }
    for (const st of list.filter(x => x.type === 'stat' && x.me)) {
      if (st.stat === 'EpicSave') fan(say('fan_save', null, [`@${myHandle} that save was criminal 🧱`]), 'hype', false, { t: 'save' });
    }
    if (won === false && mistakes.length >= 2) fan(say('fan_blame', { n: mistakes.length }, `honestly @${myHandle} cost us today. ${mistakes.length} goals off ${ctx.their} mistakes`), 'callout', true, { t: 'blame' });

    // Keep it calm: each game gets a couple of posts, the ones that matter most; a big game (a hat trick, a
    // highlight goal, the end of a drought, a loss on your own mistakes) gets a few more. A series day has a cap,
    // so game 3 of a series does not bury the feed. "How often" in the story settings moves it up or down by one.
    const big = goals.length >= 3 || mechs.length > 0 || (goals.length > 0 && dry >= 4) || (won === false && mistakes.length >= 2);
    const adj = { low: -1, normal: 0, high: 1 }[s.settings && s.settings.freq] || 0;
    if (!s.postDay || s.postDay.date !== state.currentDate) s.postDay = { date: state.currentDate, n: 0 };
    const less = postsOf(s) === 'few' ? 1 : 0; // one match, one or two posts; a big one three
    let budget = Math.max(1, (big ? 4 : 2) + adj - less);
    budget = Math.min(budget, Math.max(0, (big ? 8 : 5) + adj - less * 2 - num(s.postDay.n))); // a normal day stops at 5, a big game can take it to 8
    const written = insert(state, calm(w.posts, budget, won), r, budget);
    s.postDay.n = num(s.postDay.n) + written;
    if (boostPct) {
      const before = num(p.followers);
      p.followers = Math.max(0, Math.round(before * (1 + Math.max(-3, Math.min(12, boostPct)) / 100)));
    }

    // History of your real matches.
    s.moments ||= [];
    const entry = { at: num(end.at), date: state.currentDate, season: num(state.season, 1), goals: goals.length, assists: assists.length,
      saves, demos, best: best ? best.what : null, mech: mechs, mistakes: mistakes.length, won, posts: written };
    s.moments.unshift(entry);
    if (s.moments.length > 60) s.moments.length = 60;
    count(s, entry);

    if (best && HYPE.has(best.top)) signals.push({ sig: 'moment', kind: 'highlight', what: best.what, top: best.top });
    if (mistakes.length >= 2 && won === false) signals.push({ sig: 'moment', kind: 'mistakes', count: mistakes.length });
    signals.push(...runs(s, entry, dry));
    return signals;
  }

  // The posts worth making, most important first, and not two of the same thing while there is something else.
  const WEIGHT = { highlight: 10, drought: 9, blame: 8, thanks: 6, save: 5, goal: 4, mock: 4, mistake: 3, demo: 3, bump: 2, bumped: 2 };
  function calm(posts, budget, won) {
    const weight = p => {
      const a = p.rlcAbout || {};
      if (a.what === 'hat trick') return 10;
      let w = WEIGHT[a.t] || 1;
      if (won === true && (a.t === 'mistake' || a.t === 'mock')) w -= 2; // a win is not about the one goal you gave away
      return w;
    };
    const left = posts.map((p, i) => ({ p, i, w: weight(p) }));
    const out = [], used = {};
    while (out.length < budget && left.length) {
      left.sort((a, b) => (b.w / (1 + 2 * (used[(b.p.rlcAbout || {}).t] || 0))) - (a.w / (1 + 2 * (used[(a.p.rlcAbout || {}).t] || 0))) || a.i - b.i);
      const next = left.shift();
      const k = (next.p.rlcAbout || {}).t;
      used[k] = (used[k] || 0) + 1;
      out.push(next.p);
    }
    return out;
  }

  // Runs across your real matches (newest first in s.moments).
  function runs(s, entry, dryBefore) {
    const out = [];
    const h = s.moments;
    const rl = s.rl;
    if (entry.goals > 0) {
      if (rl.droughtOn && dryBefore >= 4) out.push({ sig: 'rlrun', kind: 'drought_over', n: dryBefore });
      rl.droughtOn = false;
    } else if (!rl.droughtOn && h.length >= 4 && h.slice(0, 4).every(m => num(m.goals) === 0) && h.slice(4).some(m => num(m.goals) > 0)) {
      rl.droughtOn = true;
      out.push({ sig: 'rlrun', kind: 'drought', n: 4 });
    }
    if (entry.goals === 0) rl.hotOn = false;
    else if (!rl.hotOn && h.length >= 3 && h.slice(0, 3).every(m => num(m.goals) > 0) && h.slice(0, 3).reduce((a, m) => a + num(m.goals), 0) >= 5) {
      rl.hotOn = true;
      out.push({ sig: 'rlrun', kind: 'hot', n: 3, goals: h.slice(0, 3).reduce((a, m) => a + num(m.goals), 0) });
    }
    if (entry.mistakes === 0) rl.errOn = false;
    else if (!rl.errOn && h.length >= 3 && h.slice(0, 3).every(m => num(m.mistakes) > 0)) {
      rl.errOn = true;
      out.push({ sig: 'rlrun', kind: 'errors', n: 3, count: h.slice(0, 3).reduce((a, m) => a + num(m.mistakes), 0) });
    }
    if (entry.mech.length) {
      const total = Object.values(rl.mech).reduce((a, b) => a + num(b), 0);
      const before = total - entry.mech.length;
      const mark = MECH_MARKS.find(m => before < m && total >= m);
      if (mark) {
        const fav = Object.entries(rl.mech).sort((a, b) => b[1] - a[1])[0];
        out.push({ sig: 'rlrun', kind: 'mech', n: mark, fav: SHOW[fav[0]] || 'flick', favCount: fav[1] });
      }
    }
    return out;
  }

  // ---------- ranked and media on Socials ----------
  // Ranked moments become posts when you are back in your career (signals from the engine).
  function rankedPosts(state, s, signals) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p || !signals.length) return 0;
    let k = 0;
    const seed = hash('ranked:' + state.currentDate + ':' + signals.length + ':' + num(s.rankedSeen));
    const r = () => { k++; return (hash(seed + ':' + k) % 10000) / 10000; };
    const w = writer(state, p, r);
    const h = myHandleOf(state, p);
    const team = L.teamById(state, p.teamId) || {};
    const mates = (team.playerIds || []).map(id => L.playerById(state, id)).filter(x => x && !x.isUser && !x.retired);
    for (const g of signals) {
      if (g.kind === 'placed') {
        w.fan(w.pickFrom([`@${h} placed ${g.rank} in ${g.mode.toLowerCase()} 👀 pros in ranked hit different`, `${p.name} just finished placements. ${g.rank} in ${g.mode}. thoughts?`]), 'hype', false, { t: 'rankup', what: g.rank });
      } else if (g.kind === 'promoted' && g.big) {
        w.clip(w.pickFrom([`${p.name} (@${h}) is now ${g.rank} in ${g.mode} 📈`, `new rank unlocked: @${h} hits ${g.rank} in ${g.mode.toLowerCase()}`]), { t: 'rankup', what: g.rank });
        if (mates.length && r() < 0.5) w.player(w.pickFrom(mates), w.pickFrom([`@${h} ${g.rank} 😤 carry me next`, `ok @${h} ${g.rank.toLowerCase()} now, don't forget us`]), 'respect', { t: 'rankup', what: g.rank });
      } else if (g.kind === 'demoted') {
        w.fan(w.pickFrom([`@${h} deranked to ${g.rank} in ${g.mode.toLowerCase()} 💀`, `not @${h} dropping to ${g.rank} 😭`]), 'callout', false, { t: 'derank', what: g.rank });
      } else if (g.kind === 'pro') {
        const pro = L.playerById(state, g.proId);
        if (!pro) continue;
        const score = `${g.us}-${g.them}`;
        if (g.side === 'opp' && g.won) {
          if (g.forfeit) w.clip(w.pickFrom([`${pro.name}'s team just forfeited to @${h} in ranked ${g.mode.toLowerCase()} 💀`, `@${h} made ${pro.name} ff in ranked 😭`]), { t: 'rankup', what: 'ranked' });
          else if (r() < 0.5) w.clip(w.pickFrom([`@${h} beat ${pro.name} ${score} in a ranked ${g.mode.toLowerCase()} lobby 👀`, `${pro.name} vs @${h} in ranked. @${h} won ${score}`]), { t: 'rankup', what: 'ranked' });
          if (r() < 0.3) w.player(pro, w.pickFrom([`who is @${h} and why are they in my ranked lobbies`, `gg @${h}. that one hurt`]), 'respect', { t: 'duo', who: pro.id });
        } else if (g.side === 'opp') {
          if (r() < 0.3) w.fan(w.pickFrom([`${pro.name} sent @${h} back to the lobby in ranked 💀`, `@${h} queued into ${pro.name} in ranked and lost ${score} lol`]), 'callout', false, { t: 'derank', what: 'ranked' });
        } else if (g.won && r() < 0.3) {
          w.player(pro, w.pickFrom([`random teammate in ranked turned out to be @${h}. gg`, `@${h} in my ranked lobby carrying 😤`]), 'respect', { t: 'duo', who: pro.id });
        }
      } else if (g.kind === 'game') {
        // Your random team-mate (or your 1s opponent) after a ranked game, depending on the result and how you played.
        const score = `${g.us}-${g.them}`, mode = g.mode.toLowerCase();
        const say = (chance, lines, tone) => { if (r() < chance) w.stranger(g.who, w.pickFrom(lines), tone, { t: g.won ? 'rankup' : 'derank', what: 'ranked' }); };
        if (g.side === 'opp') {
          if (g.won) say(g.play === 'good' ? 0.6 : 0.35, [`lost to @${h} in 1s ${g.them}-${g.us} 😤 who is this`, `@${h} is actually so good. gg`, `queued into @${h} in 1s. never again`], 'respect');
          else say(0.35, [`beat @${h} ${g.them}-${g.us} in 1s 😂`, `@${h} in 1s is not it. gg`, `ez 1s vs @${h}`], 'callout');
        } else if (g.won && g.forfeit) say(0.55, [`other team ff'd on me and @${h} 😂 ${score}`, `me and @${h} made them forfeit in ranked ${mode}`], 'hype');
        else if (g.won && g.play === 'good') say(0.7, [`@${h} was cracked in my ranked game 😤 ${g.goals} goals`, `random teammate in ${mode} was @${h}. just let them cook`, `@${h} carried me in ranked ${score}. gg`], 'respect');
        else if (g.won && g.play === 'bad') say(0.35, [`won ${score} in ranked but @${h} was ball watching the whole game 😂`, `@${h} got carried and we still won. gg i guess`], 'callout');
        else if (g.won) say(0.35, [`gg @${h}, good ${mode} game`, `won ${score} with @${h} in ranked. clean`], 'respect');
        else if (g.ot) say(0.5, [`lost in OT with @${h} 😭 so close`, `${score} in overtime. unlucky @${h}, we had that`], 'hype');
        else if (g.play === 'bad') say(0.55, [`@${h} in my ranked game: ${g.goals} goals, ${g.saves} saves 💀`, `queued with @${h} in ranked... explains the ${score}`, `ranked teammate @${h} was afk in spirit`], 'callout');
        else if (g.play === 'good') say(0.4, [`lost ${score} but @${h} was the only one trying on my team`, `unlucky gg @${h}, you did your part`], 'respect');
        else say(0.25, [`gg @${h}, we'll get the next one`, `lost ${score} in ranked with @${h}. it happens`], 'hype');
      } else if (g.kind === 'duo') {
        const partner = L.playerById(state, g.partnerId);
        if (partner && g.games >= 2) {
          w.player(partner, g.wins * 2 >= g.games
            ? w.pickFrom([`${g.mode.toLowerCase()} with @${h} tonight was disgusting. ${g.wins}-${g.games - g.wins}`, `duo with @${h} might be the best duo in ranked rn`])
            : w.pickFrom([`rough ranked session with @${h} 😂 we'll be back`, `@${h} and me in ranked tonight: we don't talk about it`]), g.wins * 2 >= g.games ? 'respect' : 'hype', { t: 'duo', who: partner.id });
        }
      }
    }
    return insert(state, w.posts, r, 4);
  }

  // A published interview: the outlet posts your quote.
  function mediaPost(state, s, pub) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p) return 0;
    let k = 0;
    const r = () => { k++; return (hash('media:' + pub.headline + ':' + k) % 10000) / 10000; };
    const h = myHandleOf(state, p);
    const outlet = String(pub.outlet || 'Esports News');
    const post = { kind: 'fan', authorId: -1, viewer: true, name: outlet, handle: slug(outlet), club: '', followers: 90000 + (hash(outlet) % 200000),
      verified: true, text: `${pub.headline}${pub.quote ? `\n\n"${String(pub.quote).slice(0, 180)}" - @${h}` : ''}`, targetId: p.id, tone: pub.tones && pub.tones.callout ? 'callout' : 'hype',
      mention: true, seen: false, rlcAbout: { t: 'media' }, likes: Math.floor(Math.max(200, num(p.followers)) * (0.05 + r() * 0.1)) };
    return insert(state, [post], r, 1);
  }

  // A reply from the author of a post (written by the AI), as a post of theirs.
  function writerFor(state, post, text) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p || !post) return [];
    let k = 0;
    const r = () => { k++; return (hash('reply:' + post.id + ':' + k) % 10000) / 10000; };
    const w = writer(state, p, r);
    const few = postsOf(state.rlcStory) === 'few'; // their last word, not another one to answer
    if (post.kind === 'player' && post.authorId >= 0) w.player(L.playerById(state, post.authorId), text, post.tone === 'callout' ? 'callout' : 'respect', null);
    else w.posts.push(Object.assign({ kind: post.kind === 'club' ? 'club' : 'fan', authorId: -1, viewer: post.kind !== 'club', clubId: post.clubId, name: post.name, handle: post.handle,
      club: post.club || '', followers: num(post.followers, 300), verified: !!post.verified, text, targetId: p.id, tone: 'hype', mention: true, seen: false, rlcAbout: null,
      likes: Math.floor(num(post.followers, 300) * (0.002 + r() * 0.01)) },
      // The club's coach answers as the coach (the Overhaul shows their picture), and staff stay staff.
      post.kind === 'coach' ? { kind: 'coach', authorId: post.authorId, rlcCoachId: post.rlcCoachId, viewer: false } : null, post.rlcStaff ? { rlcStaff: post.rlcStaff } : null));
    if (few) for (const x of w.posts) x.rlcQuiet = true;
    return w.posts;
  }

  // ---------- replies to the story's posts ----------
  const LINES = {
    highlight: {
      respect: ['appreciate it 🙏 hours in free play for that one', 'thank you 🙏 plenty more where that came from'],
      callout: ['just a normal touch tbh 🤷', 'that was me warming up'],
      humble: ['lucky it went in honestly 😅', 'the pass from {mate} made that one']
    },
    goal: {
      respect: ['🙏 more to come', 'appreciate the love 🙏'],
      callout: ['told you i\'d get one', 'they should have marked me'],
      humble: ['team goal really', 'just in the right place 😅']
    },
    drought: {
      respect: ['thanks for sticking with me 🙏', 'felt good to see one go in again 🙏'],
      callout: ['never in doubt 😤', 'the net missed me more than i missed it'],
      humble: ['about time, i know 😅', 'the team kept finding me. one had to go in']
    },
    thanks: {
      respect: ['you made the run, i just found you 🤝', 'we do that again next match 🤝'],
      callout: ['you owe me dinner for that one 😂', 'i\'m adding that to my assist highlight reel'],
      humble: ['all you, what a finish', 'you did the hard part']
    },
    mistake: {
      respect: ['fair. that one\'s on me', 'noted. it won\'t happen twice'],
      callout: ['come play then 🙂', 'easy to say from the couch'],
      humble: ['watching the replay now. won\'t happen again', 'yeah i owe the boys one']
    },
    blame: {
      respect: ['fair criticism. i\'ll be better', 'heard. next match'],
      callout: ['easy to say from the couch', 'we lose together, we win together. try supporting'],
      humble: ['you\'re right. that\'s on me', 'i\'ll take that one']
    },
    mock: {
      respect: ['gg. enjoy it while it lasts', 'gg, good finish'],
      callout: ['you needed my help to score. think about that 😂', 'see you next time. bring your highlights'],
      humble: ['yeah that one\'s on me. gg', 'can\'t argue with that 😂']
    },
    bump: {
      respect: ['fair bump 😂', 'clean demo, respect'],
      callout: ['enjoy it. i\'m parking on your car next time', 'demo me all you want, check the scoreboard'],
      humble: ['didn\'t even see you coming', 'i had that coming']
    },
    bumped: {
      respect: ['😂 happens', 'part of the game'],
      callout: ['respawned and still better', 'watch the replay, i was boosting'],
      humble: ['yeah i got flattened 😂', 'that one hurt']
    },
    demo: {
      respect: ['😂 nothing personal', 'gg to them'],
      callout: ['they\'ll respawn in 3 seconds. i\'ll be waiting', 'park the bus, i\'ll park on it'],
      humble: ['they had it coming', 'lucky angle 😂']
    },
    save: {
      respect: ['keeper mode 🧱', 'appreciate it'],
      callout: ['nothing gets past me', 'shoot at me again, i dare you'],
      humble: ['the team pressured that shot', 'got a touch, that\'s all']
    },
    rankup: {
      respect: ['appreciate it 🙏 grind doesn\'t stop', 'thank you! next rank soon'],
      callout: ['should have been there weeks ago tbh', 'easy. next.'],
      humble: ['got carried a bit ngl 😅', 'still learning in ranked lol']
    },
    derank: {
      respect: ['fair, bad session. back tomorrow', 'it happens, i\'ll be back'],
      callout: ['come queue then 🙂', 'one bad night and everyone\'s an analyst'],
      humble: ['yeah that one\'s on me 😂', 'tilted queue, i deserved that']
    },
    duo: {
      respect: ['best duo in the game 🤝', 'again tomorrow, same time'],
      callout: ['you were the boosted one 😂', 'i carried and you know it'],
      humble: ['you carried me tbh', 'all you today 🙏']
    },
    media: {
      respect: ['thanks for having me 🙏', 'good chat, thanks for the questions'],
      callout: ['i stand by every word', 'said what i said'],
      humble: ['might have said too much 😅', 'came out spicier than i meant lol']
    },
    trash: {
      respect: ['good luck. may the best team win 🤝', 'should be a good one. see you out there'],
      callout: ['save it for the handshake. you\'ll need it', 'screenshot this: we win'],
      humble: ['we\'ll see, i\'m just here to play 😅', 'you\'re the favourite. no pressure on me then']
    },
    doubt: {
      respect: ['fair. let\'s see after the match', 'heard. we\'ll answer on the pitch'],
      callout: ['bookmarked. talk to me after 📸', 'keep doubting, it helps 😤'],
      humble: ['could be. we\'ll give it everything', 'they\'re good, no lie. we\'ll try 😅']
    },
    beef: {
      respect: ['all love. see you on the pitch', 'respect. gg'],
      callout: ['say it to my face next match', 'scoreboard next time. screenshot this'],
      humble: ['let\'s leave it. gg', 'water under the bridge']
    }
  };

  LINES.staff = {}; // your manager, coach and agent: their lines are in story-staff.js
  const staffOf = () => globalThis.__rlcStory && globalThis.__rlcStory.staff;
  const topic = post => post && post.rlcStory && post.rlcAbout && LINES[post.rlcAbout.t] ? post.rlcAbout.t : null;

  function replyOptionsFor(state, s, post, ctx) {
    const t = topic(post);
    if (!t) return null;
    if (t === 'staff') return staffOf() ? staffOf().replyOptions(state, s, post) : null;
    const V = voice();
    if (V) {
      let k = 0;
      const rr = () => { k++; return (hash(post.id + ':' + t + ':' + ((s.voice && s.voice.offered && s.voice.offered.length) || 0) + ':' + k) % 100000) / 100000; };
      try { const list = V.options(state, s, t, post, { mate: (ctx && ctx.mate) || 'the team' }, rr); if (list && list.length === 3) return list; } catch { /* fixed lines below */ }
    }
    const h = hash(post.id + ':' + t);
    const fill = text => '@' + post.handle + ' ' + String(text).replace(/\{mate\}/g, (ctx && ctx.mate) || 'the team');
    return ['respect', 'callout', 'humble'].map((tone, i) => {
      const pool = LINES[t][tone];
      return { tone, text: fill(pool[(h >>> (i * 3)) % pool.length]) };
    });
  }

  // What a reply leads to. Returns { fx, posts (now), later [{ due, ... }], signals, note }.
  function replyOutcome(state, s, post, tone, today) {
    ensureSocial(s);
    const t = topic(post);
    const p = L.playerById(state, state.userPlayerId);
    if (!t || !p) return null;
    const about = post.rlcAbout || {};
    const who = about.who != null ? L.playerById(state, about.who) : null;
    const myHandle = myHandleOf(state, p);
    let k = 0;
    const r = () => { k++; return (hash(post.id + ':' + tone + ':' + k) % 10000) / 10000; };
    const w = writer(state, p, r);
    const out = { fx: {}, later: [], signals: [], note: null };
    const V1 = { me: '@' + myHandle, name: p.name, by: who ? who.name : '' };
    const say = (kind, fallback, whoName, extra) => line(state, s, kind, Object.assign({}, V1, extra || {}), fallback, r, whoName);
    s.replies.unshift({ day: today, tone, t, who: about.who ?? null });
    if (s.replies.length > 40) s.replies.length = 40;
    if (t === 'staff') {
      const st = staffOf();
      const P = globalThis.__rlcStory && globalThis.__rlcStory.people;
      return st ? st.replyOutcome(state, s, P, post, tone, today, r) : Object.assign(out, { posts: [] });
    }
    const recent = (tn, days) => s.replies.filter(x => x.tone === tn && today - x.day <= days).length;

    if (t === 'trash' || t === 'doubt') {
      // Before a big match. Talking back is remembered until the result is in (story-buildup.js).
      const BU = globalThis.__rlcStory && globalThis.__rlcStory.buildup;
      const open = !!(BU && BU.replied(s, about, tone));
      if (tone === 'callout') {
        out.fx.followersPct = 1;
        if (who) {
          const b = s.beefs[who.id], heat = (b ? num(b.heat) : 0) + 1;
          s.beefs[who.id] = { id: who.id, name: who.name, teamId: who.teamId, since: b ? b.since : today, heat, last: today };
          if (!b) out.signals.push({ sig: 'reply', kind: 'beef_start', whoName: who.name, whoId: who.id });
          w.player(who, heat >= 2 ? say('beef_hot', [`keep talking @${myHandle}. see you in the bracket`], who.name) : say('trash', [`big words @${myHandle}. see you out there`], who.name), 'callout', null);
        }
        out.note = open ? (who ? `You answered ${who.name} in public. Now win it` : 'You took the bet. Now win it') : null;
      } else {
        if (who) w.player(who, say('pre_respect', [`good luck @${myHandle} 🤝`], who.name), 'respect', null);
        if (tone === 'humble') out.fx.trust = 1; else out.fx.morale = 1;
      }
    } else if (t === 'mock' || t === 'bump' || t === 'beef') {
      if (!who) return out;
      const b = s.beefs[who.id];
      if (tone === 'callout') {
        const heat = (b ? num(b.heat) : 0) + 1;
        s.beefs[who.id] = { id: who.id, name: who.name, teamId: who.teamId, since: b ? b.since : today, heat, last: today };
        w.player(who, heat >= 2 ? say('beef_hot', [`keep talking @${myHandle}. see you in the bracket`], who.name) : say('beef_new', [`scoreboard says otherwise @${myHandle} 😂`], who.name), 'callout', { t: 'beef', who: who.id });
        if (heat >= 2) w.fan(say('beef_crowd', [`${who.name} and @${myHandle} going at it again 🍿🍿`]), 'hype', true, null);
        out.fx.followersPct = 1;
        if (!b) { out.signals.push({ sig: 'reply', kind: 'beef_start', whoName: who.name, whoId: who.id }); out.note = `Beef started with ${who.name}`; }
        else out.note = `The beef with ${who.name} is heating up`;
        if (heat >= 3) out.makeRival = who.id;
      } else {
        if (b) { delete s.beefs[who.id]; out.note = `You squashed it with ${who.name}`; }
        w.player(who, say('squash', [`respect @${myHandle} 🤝`], who.name), 'respect', null);
        if (tone === 'humble') out.fx.trust = 1;
      }
    } else if (t === 'mistake' || t === 'blame') {
      if (tone === 'callout') {
        out.fx.followersPct = 0.5;
        if (r() < 0.5) out.later.push({ due: today, kind: 'fan', text: say('ratio', [`@${myHandle} blaming the fans now lol`]), tone: 'callout', about: { t: 'blame' } });
        else out.later.push({ due: today, kind: 'fan', text: say('clap_love', [`ok @${myHandle} has bars`]), tone: 'hype', about: null });
        if (recent('callout', 21) >= 3) out.signals.push({ sig: 'reply', kind: 'hot_head', n: recent('callout', 21) });
      } else if (tone === 'humble') {
        out.fx.trust = 1;
        w.fan(say('owning', [`respect to @${myHandle} for owning it`]), 'respect', false, null);
      } else out.fx.morale = 1;
    } else if (t === 'thanks') {
      if (who) {
        if (tone === 'respect' || tone === 'humble') {
          s.chem[who.id] = num(s.chem[who.id]) + 1;
          out.fx.morale = tone === 'respect' ? 2 : 1;
          if (s.chem[who.id] === 3 && !s.flags['bond' + who.id]) {
            s.flags['bond' + who.id] = today;
            out.signals.push({ sig: 'reply', kind: 'bond', whoName: who.name, whoId: who.id });
          }
        } else {
          w.player(who, say('deal', [`@${myHandle} 😂😂 deal`], who.name), 'respect', null);
          out.fx.morale = 1;
        }
      }
    } else if (t === 'duo') {
      if (who) {
        s.chem[who.id] = num(s.chem[who.id]) + (tone === 'callout' ? 0 : 1);
        out.fx.morale = tone === 'callout' ? 0 : 1;
        if (tone === 'callout') w.player(who, say('duo_cheeky', [`@${myHandle} the replays say otherwise`], who.name), 'callout', null);
      }
    } else if (t === 'media' || t === 'rankup' || t === 'derank') {
      if (tone === 'callout') { out.fx.followersPct = 1; if (t === 'media') out.fx.pressure = 0.1; }
      else if (tone === 'humble') out.fx.trust = 1;
      else out.fx.followersPct = 0.3;
    } else if (t === 'highlight' || t === 'goal' || t === 'drought' || t === 'save' || t === 'demo' || t === 'bumped') {
      if (tone === 'callout') {
        out.fx.followersPct = t === 'highlight' ? 2 : 0.5;
        if (t === 'highlight') {
          out.fx.trust = -1;
          if (recent('callout', 30) >= 3) out.signals.push({ sig: 'reply', kind: 'showboat' });
        }
      } else if (tone === 'humble') {
        out.fx.trust = 1;
        if (t === 'highlight') {
          const mates = ((L.teamById(state, p.teamId) || {}).playerIds || []).map(id => L.playerById(state, id)).filter(x => x && !x.isUser);
          if (mates.length) { const m = mates[Math.floor(r() * mates.length)]; w.player(m, say('humble_king', `@${myHandle} humble king 👑`, m.name), 'respect', null); }
        }
      } else out.fx.followersPct = t === 'highlight' ? 1 : 0.3;
    }
    out.posts = w.posts;
    return out;
  }

  // Posts that were held back (reactions that come in a bit later).
  function deliver(state, s, today) {
    ensureSocial(s);
    if (!s.followups.length) return 0;
    const p = L.playerById(state, state.userPlayerId);
    if (!p) return 0;
    const due = s.followups.filter(f => f.due <= today);
    if (!due.length) return 0;
    s.followups = s.followups.filter(f => f.due > today);
    let k = 0;
    const r = () => { k++; return (hash(today + ':' + k + ':' + due.map(f => f.text).join('|')) % 10000) / 10000; }; // different reactions, different fans
    const w = writer(state, p, r);
    for (const f of due) {
      if (f.kind === 'player') w.player(L.playerById(state, f.who), f.text, f.tone, f.about);
      else w.fan(f.text, f.tone, false, f.about);
    }
    return insert(state, w.posts, r);
  }

  // After a series your own team has something to say: the two you played with, and the club when you stood out.
  // The first win of a day gets the full set; the next ones (an event day) one teammate each.
  function teamPosts(state, s, signals, r) {
    const p = L.playerById(state, state.userPlayerId);
    if (!p) return 0;
    const team = L.teamById(state, p.teamId);
    if (!team || !(p.teamId >= 0)) return 0;
    const mates = (team.playerIds || []).map(id => L.playerById(state, id)).filter(x => x && !x.isUser && !x.retired && x.id !== p.id);
    const V = voice();
    if (!mates.length || !V) return 0;
    const handle = '@' + myHandleOf(state, p);
    const day = s.teamDay && s.teamDay.date === state.currentDate ? s.teamDay : (s.teamDay = { date: state.currentDate, n: 0 });
    const w = writer(state, p, r);
    for (const g of signals) {
      if (g.sig !== 'series') continue;
      const some = n => (num(n) >= 2 ? num(n) : null); // "1 goals" is not a post
      const vars = { me: handle, opp: g.opp || null, score: g.score || null, goals: some(g.goals), assists: some(g.assists), saves: num(g.saves) >= 3 ? g.saves : null };
      const order = mates.map(x => ({ x, k: r() })).sort((a, b) => a.k - b.k).map(o => o.x);
      const about = what => ({ t: 'team', won: !!g.won, what });
      const mate = (who, kind, extra) => {
        const other = order.find(x => x !== who);
        const text = V.say(state, s, kind, Object.assign({}, vars, { mate: other ? '@' + slug(other.name) : null }, extra), { r, who: who.name, as: 'fan' });
        if (text) w.player(who, text, g.won ? 'hype' : 'respect', about(kind));
      };
      if (g.won && g.appeared) {
        const best = [g.mvp && 'team_win_mvp', vars.goals && 'team_win_goals', vars.saves && 'team_win_saves', vars.assists && 'team_win_assists'].filter(Boolean);
        const first = best.length ? best[Math.floor(r() * best.length)] : 'team_win';
        mate(order[0], first);
        if (!day.n) {
          if (order[1] && r() < 0.75) { const rest = best.filter(k => k !== first); mate(order[1], rest.length && r() < 0.5 ? rest[Math.floor(r() * rest.length)] : 'team_win'); }
          if (best.length && r() < 0.6) { const text = V.say(state, s, 'club_you', vars, { r, as: 'club' }); if (text) w.club(text, about('club_you')); }
        }
        day.n++;
      } else if (g.won) { if (!day.n && r() < 0.5) { mate(order[0], 'team_win_bench'); day.n++; } }
      else if (g.appeared && day.lost !== true) { day.lost = true; if (r() < 0.65) mate(order[0], 'team_loss'); }
    }
    return insert(state, w.posts, r, 5);
  }

  // Your garage presets, as the plugin last saw them (garage.json), and the one you picked for your next match.
  let garageText = null;
  function garage(s) {
    let text = null;
    try { text = io && io.read ? io.read('garage.json') : null; } catch { text = null; }
    if (text === garageText && (s.garage || !text)) return s.garage || null;
    garageText = text;
    let g = null;
    try { g = JSON.parse(text); } catch { g = null; }
    if (!g || !Array.isArray(g.presets)) return s.garage || null;
    const list = g.presets.slice(0, 200).map(n => String(n || '').slice(0, 60)), on = Number.isInteger(g.on) ? g.on : -1;
    const pick = s.garage && s.garage.pick;
    s.garage = { list, on };
    if (pick && pick.i !== on && list[pick.i] === pick.n) s.garage.pick = pick; // not put on yet
    return s.garage;
  }
  function pickCar(s, i) {
    const g = garage(s);
    if (!g || !Number.isInteger(i) || g.list[i] == null) return false;
    try { io.write('garage-pick.txt', i === g.on ? '' : (i + ' ' + g.list[i]).trim() + '\n'); } catch { return false; }
    if (i === g.on) delete g.pick; else g.pick = { i, n: g.list[i] };
    return true;
  }

  return { garage, pickCar, calmHub, poll, claim, teamPosts, dropBorrowed, syncName, syncPhoto, parseLines, replyOptionsFor, replyOutcome, deliver, insert, ensureSocial, toast, photoName, dayNum, SHOW,
    rankedPosts, mediaPost, writerFor, writer, postsOf };
}

if (typeof module !== 'undefined') module.exports = { createMoments };
