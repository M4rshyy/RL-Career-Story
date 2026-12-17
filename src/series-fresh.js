// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// A fresh Rocket League for each new series.
// The Overhaul keeps Rocket League open when a series ends (its kept session), and the Hub then starts the next
// series in that same game, reusing the bot server from the series before. Loads like that can hang: the bot server
// asks for the map and the game never opens it (stuck at about 91-93%). A game the Hub opened fresh never did.
// So once a series is over (or a match was cancelled or failed to start), the next "play-match" first closes Rocket League; the Hub
// finds no game running and opens a fresh one, as it did before the kept session. Games inside a series are untouched.
// The same goes for a game opened without a match (the Overhaul's "Start RL"): the first match in it hung too.
// Runs in the Hub's main process. Nothing here touches the Hub's files.
function installSeriesFresh(o) {
  const { ipcMain, L, cp, log } = o;
  const G = o.G;
  const handlers = ipcMain && ipcMain._invokeHandlers;
  if (!handlers || typeof handlers.get !== 'function') return 'no-handlers';
  const base = f => { while (f && f.__rlcFreshInner) f = f.__rlcFreshInner; return f; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const mark = why => { G.freshNext = why; log('fresh game: Rocket League will be reopened before the next match (' + why + ')'); };

  // Asked without blocking: the Hub's main thread keeps answering the window while the game closes.
  const gamePids = () => new Promise(resolve => {
    try {
      cp.execFile('tasklist.exe', ['/FI', 'IMAGENAME eq RocketLeague.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 8000 }, (err, out) => {
        if (err) return resolve([]);
        resolve(String(out).split(/\r?\n/).map(l => l.match(/^"RocketLeague\.exe","(\d+)"/i)).filter(Boolean).map(m => Number(m[1])));
      });
    } catch (e) { resolve([]); }
  });
  async function closeGame() {
    const pids = await gamePids();
    if (!pids.length) { log('fresh game: Rocket League is not running, nothing to close'); return; }
    for (const pid of pids) { try { process.kill(pid); } catch (e) { log('fresh game: could not close ' + pid + ' (' + (e && e.message || e) + ')'); } }
    const until = Date.now() + 15000;
    while (Date.now() < until && (await gamePids()).length) await sleep(400);
    const left = (await gamePids()).length;
    log(left ? 'fresh game: Rocket League is still running after 15 s' : 'fresh game: closed Rocket League (' + pids.join(', ') + ') so the Hub opens it fresh');
    if (!left) await sleep(1500); // let the Hub's own checks see it gone
  }

  // play-match: close the kept game first when a series ended (or a match was cancelled) since the last one.
  const play = base(handlers.get('play-match'));
  if (typeof play !== 'function') return 'no-play-match';
  let inFlight = 0;
  const playWrapped = async function (...args) {
    // Nothing on screen changes while the old game closes, so Play gets clicked again: that is the same match, not a second one.
    if (G.freshClosing && G.freshPlay) return G.freshPlay;
    const run = start.apply(this, args);
    if (G.freshClosing) {
      G.freshPlay = run;
      const done = () => { if (G.freshPlay === run) G.freshPlay = null; };
      run.then(done, done);
    }
    return run;
  };
  const start = async function (...args) {
    if (o.enabled() && G.freshNext && !G.freshClosing) {
      const why = G.freshNext;
      G.freshNext = null;
      log('fresh game: new match after ' + why);
      G.freshClosing = closeGame().catch(e => log('fresh game: ' + (e && e.message || e))).finally(() => { G.freshClosing = null; });
    }
    if (G.freshClosing) await G.freshClosing;
    const alone = inFlight === 0; // a click while a match is already starting is refused by the Hub: not a failed start
    inFlight++;
    let out;
    try { out = await play.apply(this, args); } catch (e) { if (alone) mark('a match that failed to start'); throw e; } finally { inFlight--; }
    if (!alone) return out;
    // The Hub's own give-up ("took too long to start") comes back as an error: the retry gets a fresh game too.
    try { if (out && typeof out === 'object' && (out.ok === false || out.error)) mark('a match that failed to start'); } catch (e) { /* ignore */ }
    return out;
  };
  playWrapped.__rlcFreshInner = play;
  handlers.set('play-match', playWrapped);

  const cancel = base(handlers.get('cancel-play'));
  if (typeof cancel === 'function') {
    const cancelWrapped = async function (...args) {
      const out = await cancel.apply(this, args);
      try { mark('a cancelled match'); } catch (e) { /* ignore */ }
      return out;
    };
    cancelWrapped.__rlcFreshInner = cancel;
    handlers.set('cancel-play', cancelWrapped);
  }

  // "Start RL": the Overhaul says so when the game is open at its menu.
  if (L && typeof L.setDayNote === 'function') {
    const inner = base(L.setDayNote);
    const noteWrapped = function (state, day) {
      const out = inner.apply(this, arguments);
      try { if (day === 'rlc-session/v1' && out && out.warmupReady) mark('opening the game without a match'); } catch (e) { /* ignore */ }
      return out;
    };
    for (const k of Object.keys(L.setDayNote)) if (k !== '__rlcFreshInner') noteWrapped[k] = L.setDayNote[k];
    noteWrapped.__rlcFreshInner = inner;
    L.setDayNote = noteWrapped;
  }

  // The series result. Kept apart from other wrappers by its own marker; a newer copy replaces the older one.
  if (L && typeof L.applyUserResult === 'function') {
    const inner = base(L.applyUserResult);
    const resultWrapped = function (state, fx, result) {
      const out = inner.apply(this, arguments);
      try { if (out && out.seriesOver && !out.alreadyPlayed && !out.error) mark('the end of a series'); } catch (e) { /* ignore */ }
      return out;
    };
    resultWrapped.__rlcFreshInner = inner;
    // Other wrappers (ranked) mark themselves; carry their markers so they do not wrap a second time.
    for (const k of Object.keys(L.applyUserResult)) if (k !== '__rlcFreshInner') resultWrapped[k] = L.applyUserResult[k];
    L.applyUserResult = resultWrapped;
  }
  return 'series-fresh-installed';
}

if (typeof module !== 'undefined') module.exports = { installSeriesFresh };
