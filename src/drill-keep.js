// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// Keeps Rocket League open when a training drill ends.
// When a drill is over, the Hub's drill code (resources/app.asar/drills.js) closes the game with an async spawn of
// "taskkill [/F] /IM RocketLeague.exe". The Overhaul only stops that for a drill it attached to its own kept session.
// Here it is stopped for every drill once the drill itself is running: the game goes back to its main menu instead,
// and the drill is ended in the Hub (stop-drill), so the result still counts.
// Only that close is touched. Before a drill, the Hub restarts the game in mod mode with a synchronous taskkill
// (execFileSync): that one must run, or the game stays in normal mode and the drill is cancelled. Every other
// taskkill (match ends, restarts, repairs) runs as before too.
// The Hub itself starts most drills with "--launcher NoLaunch" (the game is already at its menu), so only a NoLaunch
// the Overhaul wrote in place of Steam/Epic means the Overhaul owns the drill.
// Runs in the Hub's main process. Nothing here touches the Hub's files.
function installDrillKeep(o) {
  const { cp, path, log } = o;
  const proto = cp.ChildProcess && cp.ChildProcess.prototype;
  if (!proto || typeof proto.spawn !== 'function') return 'no-spawn';
  // Attaching again replaces the old copy instead of stacking on top of it.
  const base = f => { while (f && f.__rlcDrillKeepInner) f = f.__rlcDrillKeepInner; return f; };
  const inner = base(proto.spawn);
  // An older copy also wrapped the synchronous calls: put the originals back.
  for (const k of ['execFileSync', 'spawnSync']) if (cp[k] && cp[k].__rlcDrillKeepInner) cp[k] = base(cp[k]);
  // Shared by every attached copy, so attaching again during a drill still catches that drill's close.
  //   running: the drill script has started; set back once its close is caught
  //   overhaul: the Overhaul attached this drill to its kept game: it catches the async kill itself
  //   playing: a drill is on the screen (the chats wait for it). The drill's own script ending clears it, so it is right
  //            whoever closes the drill: the Overhaul sends its drills back to the menu without this code seeing it
  //   gen: counts drills, so a timer left from an earlier drill never touches a later one
  const st = (o.state || (globalThis.__rlcDrillKeepState ||= {}));
  const END_MS = o.endMs || 30000; // how long after a caught close the drill counts as over
  st.running ||= false; st.playing ||= false; st.overhaul ||= false; st.endingUntil ||= 0; st.gen ||= 0;

  // The drill code's frames: resources/app.asar/drills.js (setup/drills.js in some builds).
  const fromDrills = () => /app\.asar[\\/](?:setup[\\/])?drills\.js:/i.test(String(new Error().stack || ''));
  const isGameKill = (file, args) => {
    const exe = path.win32.basename(String(file || '')).toLowerCase();
    if (!/^taskkill(\.exe)?$/.test(exe) || !Array.isArray(args)) return false;
    const a = args.map(x => String(x).toLowerCase());
    if (a[0] && /taskkill/.test(a[0])) a.shift(); // spawn() options carry the program as args[0]
    const im = a.indexOf('/im');
    return im >= 0 && a[im + 1] === 'rocketleague.exe' && a.every((x, i) => i === im || i === im + 1 || x === '/f' || x === '/t');
  };

  async function backToMenu() {
    try {
      await o.toMenu();
      log('drill ended: Rocket League kept open, back to the main menu');
    } catch (e) { log('drill ended: could not send the game to the menu (' + (e && e.message || e) + ')'); }
    try { await o.stopDrill(); } catch (e) { log('drill stop: ' + (e && e.message || e)); }
    try { o.restoreDisplay && o.restoreDisplay(); } catch (e) { log('drill display: ' + (e && e.message || e)); }
    try { o.showHub && o.showHub(); } catch (e) { /* window gone */ }
  }
  const caught = how => {
    log('drill close caught (' + how + ')');
    st.playing = false;
    if (Date.now() > st.endingUntil) {
      st.endingUntil = Date.now() + END_MS;
      const gen = st.gen;
      setTimeout(() => void backToMenu(), 0);
      setTimeout(() => { if (st.gen === gen && Date.now() >= st.endingUntil) st.running = false; }, END_MS);
    }
  };

  function keepGameOpen(options) {
    try {
      const args = Array.isArray(options && options.args) ? options.args : [];
      if (args.some(a => /[\\/]start_drill\.py$/i.test(String(a)))) {
        // A drill is starting. The Overhaul attaches it to its kept game by rewriting Steam/Epic to NoLaunch.
        st.endingUntil = 0;
        st.running = true;
        const gen = ++st.gen;
        st.playing = true;
        const over = () => { if (st.gen === gen) st.playing = false; };
        try { this.once('exit', over); this.once('error', over); } catch (e) { st.playing = false; }
        const asked = args.map(String);
        const child = inner.call(this, options);
        const got = (this.spawnargs || []).map(String);
        st.overhaul = !asked.includes('NoLaunch') && got.includes('NoLaunch');
        return child;
      }
      if (o.enabled() && st.running && !st.overhaul && isGameKill(options && options.file, args) && fromDrills()) {
        caught('spawn');
        // Run something harmless in place of the kill so the Hub's code sees a normal child process.
        return inner.call(this, Object.assign({}, options, { file: 'tasklist.exe', args: ['tasklist.exe', '/FI', 'IMAGENAME eq RocketLeague.exe', '/NH'], windowsHide: true }));
      }
    } catch (e) { log('drill keep: ' + (e && e.message || e)); }
    return inner.call(this, options);
  }
  keepGameOpen.__rlcDrillKeepInner = inner;
  proto.spawn = keepGameOpen;

  return 'drill-keep-installed';
}

if (typeof module !== 'undefined') module.exports = { installDrillKeep };
