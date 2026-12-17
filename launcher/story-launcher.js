'use strict';
// RL Career Story launcher. Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// Runs on the Hub's own bundled Node (launcher/run.cmd starts it).
//  0. Looks for a newer version on GitHub (launcher/update.js), and goes on as that one if there is.
//  1. Puts the rlcstorymoments plugin in BakkesMod, and the hook for the bots next to the Hub's Python.
//  2. Starts RL Career Hub. If RLCareer Overhaul sits beside the Hub, it starts that instead and the Hub comes with it.
//  3. Loads the Career Story engine and pages into the Hub while it runs. No file of the Hub is changed.
// connect() is based on RLCareer Overhaul 0.10.57 (src/launcher.cjs), Copyright (c) 2026 Ettyg99, MIT License:
// licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt
const fs = require('fs');
const path = require('path');
const os = require('os');
const { randomUUID, randomInt } = require('crypto');
const { spawn, spawnSync, execFileSync } = require('child_process');

const HERE = path.resolve(__dirname, '..');
const LOG = path.join(os.tmpdir(), 'RLCareer-Story.log');
const args = process.argv.slice(2);
const argValue = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const HUB_DIR = argValue('--hub') || process.env.RLC_HUB_DIR || path.dirname(process.execPath);
// For testing: --port <inspector port> loads into that Hub, --data <folder> keeps the story's files elsewhere, --no-plugin
// leaves BakkesMod alone, --no-bots leaves the bots alone, --user-data <folder> gives the Hub another data folder.
// --no-update: don't look for a newer version.
// --no-overhaul: start the Hub without RLCareer Overhaul, even if it is there.
const PORT = Number(argValue('--port')) || null;
const DATA_DIR = argValue('--data');
const NO_PLUGIN = args.includes('--no-plugin');
// The story's own data folder (moments, your name).
const STORY_DATA = DATA_DIR || path.join(process.env.APPDATA || '', 'bakkesmod', 'bakkesmod', 'data', 'rlcstory');
// The local AI (llama.cpp + a Hugging Face model). Optional: without it the built-in replies are used.
const AI_DIR = argValue('--ai') || process.env.RLC_AI_DIR || 'C:\\RL Career Story AI';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function log(...parts) {
  const line = new Date().toISOString() + ' ' + parts.join(' ');
  try { fs.appendFileSync(LOG, line + '\n'); } catch { /* temp not writable */ }
  try { process.stdout.write(parts.join(' ') + '\n'); } catch { /* no console */ }
}

function installPlugin() {
  const source = path.join(HERE, 'plugin', 'rlcstorymoments.dll');
  const appdata = process.env.APPDATA;
  if (!appdata || !fs.existsSync(source)) return 'plugin: skipped (no dll)';
  const root = path.join(appdata, 'bakkesmod', 'bakkesmod');
  // The plugins folder, not just BakkesMod's own: the story's data folder is in there as well.
  if (!fs.existsSync(path.join(root, 'plugins'))) return 'plugin: skipped. BakkesMod is not installed, so the story can\'t see your matches. Install BakkesMod and start again.';
  const target = path.join(root, 'plugins', 'rlcstorymoments.dll');
  let status = 'plugin: up to date';
  try {
    const same = fs.existsSync(target) && fs.readFileSync(target).equals(fs.readFileSync(source));
    if (!same) { fs.copyFileSync(source, target); status = 'plugin: installed'; }
  } catch (error) {
    status = 'plugin: could not update (Rocket League has it loaded; it updates next time RL is closed)';
  }
  try {
    const cfg = path.join(root, 'cfg', 'plugins.cfg');
    const text = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    if (!/^\s*plugin load rlcstorymoments\s*$/im.test(text)) fs.appendFileSync(cfg, '\r\nplugin load rlcstorymoments\r\n', 'utf8');
    fs.mkdirSync(path.join(root, 'data', 'rlcstory'), { recursive: true });
  } catch (error) { status += ' (plugins.cfg not writable: ' + error.message + ')'; }
  return status;
}

function processRunning(name) {
  try {
    const out = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq ' + name, '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    return out.toLowerCase().includes(name.toLowerCase());
  } catch { return false; }
}

function hubProcesses() {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='RL Career Hub.exe'\" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress"],
      { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    if (!out.trim()) return [];
    const list = JSON.parse(out);
    return (Array.isArray(list) ? list : [list]).filter(p => p && p.CommandLine && !/--type=/.test(p.CommandLine) &&
      p.ProcessId !== process.pid && !/story-launcher\.js|ELECTRON_RUN_AS_NODE/i.test(p.CommandLine)); // not this launcher (it runs on the Hub exe)
  } catch { return []; }
}

const overhaulRunning = () => processRunning('RLCareer-Overhaul.exe');

// The bots' half of the team quick chat and the bot moves (src/story-bots.js).
function bots() {
  const { createBots } = require(path.join(HERE, 'src', 'story-bots.js'));
  return createBots({ fs, path, cp: require('child_process'), hubDir: HUB_DIR, source: path.join(HERE, 'bots'), dataDir: STORY_DATA });
}
function setupBots() {
  if (NO_PLUGIN || args.includes('--no-bots')) return 'bots: skipped';
  try { return bots().install(); } catch (e) { return 'bots: could not set up: ' + e.message; }
}

const inspectPort = cmd => { const m = /--inspect(?:-brk)?=(?:127\.0\.0\.1:|localhost:)?(\d{2,5})/.exec(cmd || ''); return m ? Number(m[1]) : null; };

async function connect(port) {
  const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2000) });
  const targets = await response.json();
  if (!Array.isArray(targets) || !targets.length) throw new Error('no inspector target');
  const url = new URL(targets[0].webSocketDebuggerUrl);
  if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') throw new Error('unexpected inspector address');
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { try { socket.close(); } catch {} reject(new Error('inspector timeout')); }, 3000);
    socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('inspector refused')); }, { once: true });
  });
  let id = 0;
  const evaluate = expression => new Promise((resolve, reject) => {
    const myId = ++id + 1000;
    const timer = setTimeout(() => { socket.removeEventListener('message', onMessage); reject(new Error('evaluate timeout')); }, 90000);
    function onMessage(event) {
      const reply = JSON.parse(event.data);
      if (reply.id !== myId) return;
      clearTimeout(timer);
      socket.removeEventListener('message', onMessage);
      if (reply.error) return reject(new Error(reply.error.message));
      if (reply.result.exceptionDetails) return reject(new Error((reply.result.exceptionDetails.exception && reply.result.exceptionDetails.exception.description) || reply.result.exceptionDetails.text));
      resolve(reply.result.result.value);
    }
    socket.addEventListener('message', onMessage);
    socket.send(JSON.stringify({ id: myId, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  return { socket, evaluate, close: () => { try { socket.close(); } catch {} } };
}

// The real rank icons (Unranked, Bronze I ... Grand Champion III, SSL) from the InGameRank plugin already on this PC.
// A copy is kept in the story's data folder, so Ranked keeps them if that plugin is ever removed.
function rankIcons() {
  const dataDir = DATA_DIR || path.join(process.env.APPDATA || '', 'bakkesmod', 'bakkesmod', 'data', 'rlcstory');
  const keep = path.join(dataDir, 'rank-icons');
  const sources = [path.join(process.env.APPDATA || '', 'Chroma', 'plugins', 'ingame_rank', 'assets', 'tiers'), keep];
  const complete = dir => { try { for (let i = 0; i <= 22; i++) if (!fs.statSync(path.join(dir, i + '.png')).size) return false; return true; } catch { return false; } };
  const dir = sources.find(complete);
  if (!dir) return null;
  if (dir !== keep) {
    try { fs.mkdirSync(keep, { recursive: true }); for (let i = 0; i <= 22; i++) fs.copyFileSync(path.join(dir, i + '.png'), path.join(keep, i + '.png')); } catch {}
  }
  const icons = [];
  for (let i = 0; i <= 22; i++) icons.push('data:image/png;base64,' + fs.readFileSync(path.join(dir, i + '.png')).toString('base64'));
  return icons;
}

function buildInjection() {
  const read = file => fs.readFileSync(path.join(HERE, 'src', file), 'utf8');
  const b64 = text => Buffer.from(text, 'utf8').toString('base64');
  const engine = b64(read('story-engine.js'));
  const events = b64(read('story-events.js'));
  const moments = b64(read('story-moments.js'));
  const ranked = b64(read('story-ranked.js'));
  const people = b64(read('story-people.js'));
  const staffCode = b64(read('story-staff.js'));
  const voiceCode = b64(read('story-voice.js'));
  const aiCode = b64(read('story-ai.js'));
  const buildupCode = b64(read('story-buildup.js'));
  const reviewCode = b64(read('story-review.js'));
  const transferCode = b64(read('story-transfers.js'));
  const squadCode = b64(read('story-squad.js'));
  const roundsCode = b64(read('story-rounds.js'));
  const clubCode = b64(read('story-club.js'));
  const clubEvents = b64(read('story-events-club.js'));
  const simCode = b64(read('story-sim.js'));
  const repliesCode = b64(read('story-replies.js'));
  const drillKeep = b64(read('drill-keep.js'));
  const seriesFresh = b64(read('series-fresh.js'));
  const teamChat = b64(read('quick-chat.js'));
  // The UI build id changes whenever any source file changes, so attaching again swaps in the new UI.
  const icons = rankIcons();
  const build = require(path.join(HERE, 'package.json')).version + '+' + require('crypto').createHash('sha1')
    .update(['story-engine.js', 'story-events.js', 'story-moments.js', 'story-ranked.js', 'story-people.js', 'story-staff.js', 'story-voice.js', 'story-ai.js', 'story-buildup.js', 'story-review.js', 'story-transfers.js', 'story-squad.js', 'story-rounds.js', 'story-club.js', 'story-events-club.js', 'story-sim.js', 'story-replies.js', 'drill-keep.js', 'series-fresh.js', 'quick-chat.js', 'story-ui.js', 'ranked-ui.js', 'talk-ui.js'].map(read).join('\n') + (icons ? 'icons' : '')).digest('hex').slice(0, 8);
  // Ranked first (it works on the main menu too), then the story; the story's 'story-ui-ready' is the result.
  const call = file => '(' + read(file).trim().replace(/;?\s*$/, '') + ')(' + JSON.stringify(build) + ')';
  // The extra questions for your staff (the window shows them as buttons; the answers are worked out in the main process).
  const staffQs = require(path.join(HERE, 'src', 'story-staff.js')).createStaff(null).labels();
  const ui = b64('window.__rlcRankIcons = ' + JSON.stringify(icons) + ';\nwindow.__rlcStaffQs = ' + JSON.stringify(staffQs) + ';\ntry { ' + call('ranked-ui.js') + ' } catch (e) { console.warn("[career story] ranked ui", e); }\n' +
    'try { ' + call('talk-ui.js') + ' } catch (e) { console.warn("[career story] talk ui", e); }\n' + call('story-ui.js'));
  // Everything below runs inside the Hub's main process.
  return `(async () => {
    const electron = process.mainModule && process.mainModule.require('electron');
    if (!electron || !electron.BrowserWindow) return 'waiting-electron';
    const win = electron.BrowserWindow.getAllWindows().find(w => /^file:.*\\/resources\\/app\\.asar\\/renderer\\/index\\.html(?:[?#]|$)/i.test(w.webContents.getURL()));
    if (!win) return 'waiting-window';
    const cache = process.getBuiltinModule('module')._cache;
    const find = file => { const m = Object.values(cache).find(x => x.filename && x.filename.split(String.fromCharCode(92)).join('/').endsWith('/app.asar/' + file)); return m && m.exports; };
    const league = find('engine/league.js');
    if (!league || typeof league.advance !== 'function') return 'waiting-engine';
    const load = b64 => { const module = { exports: {} }; new Function('module', 'exports', Buffer.from(b64, 'base64').toString('utf8'))(module, module.exports); return module.exports; };
    const fs = process.getBuiltinModule('fs'), path = process.getBuiltinModule('path');
    const dir = ${DATA_DIR ? JSON.stringify(DATA_DIR) : "path.join(process.env.APPDATA || '', 'bakkesmod', 'bakkesmod', 'data', 'rlcstory')"};
    const io = {
      dir,
      read: file => { const p = path.join(dir, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; },
      write: (file, text) => { if (!fs.existsSync(path.dirname(dir))) throw new Error('no bakkesmod data'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, file), text, 'utf8'); },
      // The Hub's in-game player pictures (photos/<name>.png). Only used when the Hub has made that folder.
      photo: (() => {
        const photos = path.join(dir, '..', 'rlcareermode', 'photos');
        const safe = name => { if (!/^[a-z0-9]+[.]png$/.test(name)) throw new Error('bad photo name'); return path.join(photos, name); };
        return {
          write: (name, bytes) => { if (!fs.existsSync(photos)) throw new Error('no photos folder'); fs.writeFileSync(safe(name), bytes); },
          size: name => { const p = safe(name); return fs.existsSync(p) ? fs.statSync(p).size : -1; },
          remove: name => { const p = safe(name); if (fs.existsSync(p)) fs.unlinkSync(p); }
        };
      })()
    };
    const { installStory } = load(${JSON.stringify(engine)});
    const { storyCatalogue } = load(${JSON.stringify(events)});
    const { createMoments } = load(${JSON.stringify(moments)});
    const { createRanked } = load(${JSON.stringify(ranked)});
    const { createPeople } = load(${JSON.stringify(people)});
    const { createStaff } = load(${JSON.stringify(staffCode)});
    const { createVoice } = load(${JSON.stringify(voiceCode)});
    const { createAI } = load(${JSON.stringify(aiCode)});
    const { createBuildup } = load(${JSON.stringify(buildupCode)});
    const { createReview } = load(${JSON.stringify(reviewCode)});
    const { createTransfers } = load(${JSON.stringify(transferCode)});
    const { createSquad } = load(${JSON.stringify(squadCode)});
    const { createRounds } = load(${JSON.stringify(roundsCode)});
    const { createClub } = load(${JSON.stringify(clubCode)});
    const { clubCatalogue } = load(${JSON.stringify(clubEvents)});
    const club = createClub(league);
    const { createReplies } = load(${JSON.stringify(repliesCode)});
    const { createSim } = load(${JSON.stringify(simCode)});
    const simModel = find('engine/sim-model.js');
    // Training drills: keep Rocket League open when one ends (the Hub would close it).
    try {
      const { installDrillKeep } = load(${JSON.stringify(drillKeep)});
      const rcon = find('setup/rcon.js'), display = find('setup/rl-display.js'), disc = find('setup/discover.js');
      const bmRoot = () => { try { const d = disc && disc.bakkesModDir && disc.bakkesModDir(); if (d) return d; } catch (e) { /* fall back */ } return path.join(process.env.APPDATA || '', 'bakkesmod', 'bakkesmod'); };
      const r = installDrillKeep({
        cp: process.getBuiltinModule('child_process'), path,
        log: t => console.log('[career story] ' + t),
        enabled: () => true,
        toMenu: async () => {
          if (!rcon || !rcon.readConfig || !rcon.send) throw new Error('no rcon');
          const cfg = rcon.readConfig(path.join(bmRoot(), 'cfg', 'config.cfg'));
          await rcon.send(['rcon_refresh_allowed', 'unreal_command "disconnect"'], Object.assign({}, cfg, { timeoutMs: 5000 }));
        },
        stopDrill: async () => { const h = electron.ipcMain._invokeHandlers && electron.ipcMain._invokeHandlers.get('stop-drill'); if (h) await h({ sender: null }); },
        restoreDisplay: () => { if (display && display.create && display.iniPath) display.create({ ini: display.iniPath(electron.app.getPath('documents')), marker: path.join(electron.app.getPath('userData'), 'drill-display.json') }).restore(); },
        showHub: () => { if (!win.isDestroyed()) { win.show(); win.focus(); } }
      });
      console.log('[career story] ' + r);
    } catch (e) { console.log('[career story] drill keep: ' + (e && e.message || e)); }
    const status = installStory(league, storyCatalogue().concat(clubCatalogue(club)), createMoments(league, io), createPeople(league, createStaff(league)), createVoice(), { buildup: createBuildup(league), review: createReview(league), transfers: createTransfers(league), squad: createSquad(league), club, rounds: createRounds(league, find('engine/events.js')), replies: createReplies(), sim: simModel ? createSim(league, simModel, find('engine/team-talk.js')) : null });
    if (status !== 'story-installed') return status;
    const G = globalThis.__rlcStory;
    // The local AI. Re-attaching replaces it (and stops a model the old copy was running).
    try { if (G.ai) G.ai.stop(); } catch (e) { /* old copy */ }
    G.ai = createAI({ dir: ${JSON.stringify(AI_DIR)}, fs, path, child_process: process.getBuiltinModule('child_process'), log: t => console.log('[career story] ' + t) });
    if (!G.quitHooked) { G.quitHooked = true; electron.app.on('will-quit', () => { try { globalThis.__rlcStory.ai.stop(); } catch (e) { /* gone */ } }); }
    // Conversations: one at a time, never while a match is being played (the game needs the graphics card).
    if (G.talkTimer) clearInterval(G.talkTimer);
    G.talkTimer = setInterval(async () => {
      const g = globalThis.__rlcStory;
      if (g.talkBusy) return;
      const state = g.liveState;
      if (!state) return;
      let playing = state.pendingMatch != null;
      try { playing = playing || !!(g.ranked && g.ranked.isRankedTime(Date.now())); } catch (e) { /* older ranked */ }
      playing = playing || !!(globalThis.__rlcDrillKeepState && globalThis.__rlcDrillKeepState.playing); // a training drill
      if (playing) {
        const st = g.ai.status(); if (st.running && !st.busy) g.ai.stop();
        try { const late = g.core.overdueTalk(state, Date.now(), state.pendingMatch != null); if (late) g.core.finishTalk(state, late, null); } catch (e) { g.lastError = String(e && e.stack || e); }
        return;
      }
      if (!state.rlcStory) return;
      const next = g.core.nextTalk(state);
      if (!next) return;
      g.talkBusy = true;
      try {
        let res = null;
        if (next.req && g.ai.installed()) {
          // While the model is still loading the reply waits (they are "typing"), but never more than about two
          // and a half minutes: after that the built-in reply goes out, so a chat can never stay stuck.
          g.talkFirst ||= {};
          const first = g.talkFirst[next.job.id] ||= Date.now();
          try { res = await g.ai.complete(next.req, 90000); } catch (e) {
            g.lastAiError = String(e && e.message || e);
            if (/still loading/.test(g.lastAiError) && Date.now() - first < 150000) return;
          }
          delete g.talkFirst[next.job.id];
        }
        // A match may have started while the AI was busy: the result still belongs to this career.
        g.core.finishTalk(state, next.job, res);
      } catch (e) { g.lastError = String(e && e.stack || e); } finally { g.talkBusy = false; }
    }, 700);
    // Requests from the window that need the AI (typed Socials replies, status).
    G.talk = async req => {
      const g = globalThis.__rlcStory;
      const state = g.liveState;
      if (req.a === 'status') {
        const s = state && state.rlcStory;
        return { ok: true, ai: g.ai.status(), rev: s ? s.talkRev || 0 : null, jobs: s && s.talkJobs ? s.talkJobs.length : 0, error: g.lastAiError || null };
      }
      if (req.a === 'ai-set') {
        const file = path.join(g.ai.HOME, 'settings.json');
        let set = {}; try { set = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { set = {}; }
        set.enabled = req.enabled !== false;
        try { fs.writeFileSync(file, JSON.stringify(set, null, 2)); } catch (e) { return { ok: false, error: 'Could not save the AI setting.' }; }
        if (!set.enabled) g.ai.stop();
        return { ok: true, ai: g.ai.status() };
      }
      if (req.a === 'social') {
        if (!state) return { ok: false, error: 'No career open.' };
        const text = String(req.text || '').slice(0, 280);
        const plan = g.core.socialPlan(state, Number(req.postId), text);
        if (!plan) return { ok: false, error: 'No such post.' };
        let res = null;
        if (g.ai.installed() && state.pendingMatch == null) { try { res = await g.ai.complete(plan.req, 18000, 3000); } catch (e) { g.lastAiError = String(e && e.message || e); } }
        const P = g.people;
        const tone = res && P.TONES.includes(res.tone) ? res.tone : plan.tone;
        g.replyPlans[plan.postId] = { text, tone, ai: !!res, answer: !!(res && res.answer), reply: res && res.reply || '', feeling: res ? res.feeling : 0, remember: res && res.remember || '', fit: res ? res.fit : null };
        return { ok: true, tone: P.SOCIAL_TONE[tone] || 'respect', raw: tone, word: P.TONE_WORD[tone] || tone, ai: !!res };
      }
      return { ok: false, error: 'Unknown request.' };
    };
    // Ranked: Kick Off matches with ranked line-ups. Its matches stay out of the career's Socials.
    const kickoff = find('engine/kickoff.js');
    if (kickoff && typeof kickoff.createMatch === 'function') {
      G.ranked = createRanked({ L: league, K: kickoff, io, log: t => console.log('[career story] ' + t) });
      G.ranked.install();
      io.isRankedTime = t => !!(globalThis.__rlcStory.ranked && globalThis.__rlcStory.ranked.isRankedTime(t));
      io.isKickOffTime = t => !!(globalThis.__rlcStory.ranked && globalThis.__rlcStory.ranked.isKickOffTime(t));
      io.careerOpen = () => { const r = globalThis.__rlcStory.ranked; if (r) r.careerOpen(); };
      // The window asks through a queue that this side empties (the Hub's own messages cannot carry it
      // when no career is open).
      if (G.rankedTimer) clearInterval(G.rankedTimer);
      G.rankedTimer = setInterval(async () => {
        if (G.rankedBusy || win.isDestroyed()) return;
        G.rankedBusy = true;
        try {
          const queue = await win.webContents.executeJavaScript('(window.__rlcRankedQ || []).splice(0)');
          for (const req of Array.isArray(queue) ? queue : []) {
            const reply = out => { out = out || { ok: false }; out.id = req && req.id; const fn = req && req.svc === 'talk' ? 'window.__rlcTalkIn' : 'window.__rlcRankedIn'; return win.webContents.executeJavaScript(fn + ' && ' + fn + '(' + JSON.stringify(out) + ')').catch(() => {}); };
            if (req && req.svc === 'talk') {
              Promise.resolve().then(() => globalThis.__rlcStory.talk(req)).catch(e => ({ ok: false, error: String(e && e.message || e) })).then(reply);
              continue;
            }
            let out;
            try { out = globalThis.__rlcStory.ranked.request(req); } catch (e) { out = { ok: false, error: String(e && e.message || e) }; }
            await reply(out);
          }
        } catch (e) { /* window reloading */ } finally { G.rankedBusy = false; }
      }, 250);
    }
    // Only with the Overhaul, which keeps Rocket League open between series: a fresh one for each new series
    // (after the ranked wrapper, so re-attaching never stacks them).
    try {
      const { installSeriesFresh } = load(${JSON.stringify(seriesFresh)});
      console.log('[career story] ' + installSeriesFresh({ ipcMain: electron.ipcMain, L: league, G, cp: process.getBuiltinModule('child_process'), enabled: () => process.env.RLC_SESSION_TEST === '1', log: t => console.log('[career story] ' + t) }));
    } catch (e) { console.log('[career story] series fresh: ' + (e && e.message || e)); }
    // The team quick chat, when there is no Overhaul that brings its own.
    try {
      const { installTeamChat } = load(${JSON.stringify(teamChat)});
      console.log('[career story] ' + await installTeamChat({ L: league, fs, path, G, token: process.env.RLC_INVENTORY_LAUNCH_TOKEN, overhaul: process.env.RLC_SESSION_TEST != null, run: code => win.webContents.executeJavaScript(code), log: t => console.log('[career story] ' + t) }));
    } catch (e) { console.log('[career story] team quick chat: ' + (e && e.message || e)); }
    G.ui = Buffer.from(${JSON.stringify(ui)}, 'base64').toString('utf8');
    const inject = async () => { if (G.teamChatUi) await win.webContents.executeJavaScript(G.teamChatUi).catch(e => console.log('[career story] team quick chat page: ' + e.message)); for (let i = 0; i < 40; i++) { const r = await win.webContents.executeJavaScript(G.ui).catch(e => 'ui-error:' + e.message); if (r === 'story-ui-ready') return r; await new Promise(r => setTimeout(r, 500)); } return 'ui-timeout'; };
    if (!G.reloadHooked) {
      G.reloadHooked = true;
      win.webContents.on('did-finish-load', () => { setTimeout(() => { globalThis.__rlcStory.injectUi && globalThis.__rlcStory.injectUi(); }, 1500); });
    }
    G.injectUi = inject;
    const ui = await inject();
    return ui === 'story-ui-ready' ? 'installed' : ui;
  })()`;
}

async function waitForOverhaul(hub, deadline) {
  // The Overhaul exits after it has loaded; also accept its version badge being on screen.
  while (Date.now() < deadline) {
    if (!overhaulRunning()) return 'overhaul-exited';
    try {
      const c = await connect(hub.port);
      try {
        const ready = await c.evaluate(`(async () => { const e = process.mainModule && process.mainModule.require('electron'); const w = e && e.BrowserWindow.getAllWindows()[0];
          return !!(w && await w.webContents.executeJavaScript("!!(window.__rlcInventoryUi || document.querySelector('.mod-version-label'))").catch(() => false)); })()`);
        if (ready) { await sleep(2500); return 'overhaul-ready'; }
      } finally { c.close(); }
    } catch { /* not up yet */ }
    await sleep(1500);
  }
  return 'overhaul-timeout';
}

async function findHub(deadline) {
  while (Date.now() < deadline) {
    const hub = hubProcesses().map(p => ({ pid: p.ProcessId, port: inspectPort(p.CommandLine) })).find(p => p.port);
    if (hub) return hub;
    await sleep(1000);
  }
  return null;
}

// The Hub on its own, with Node's inspector on a random port of this PC only. It is closed again once the story is in.
function startHub() {
  const port = randomInt(30000, 60000);
  const env = { ...process.env, RLC_INVENTORY_LAUNCH_TOKEN: randomUUID() }; // the bots know this start of the Hub by it
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  delete env.RLC_SESSION_TEST;
  const userData = argValue('--user-data');
  const child = spawn(path.join(HUB_DIR, 'RL Career Hub.exe'), ['--inspect=127.0.0.1:' + port, ...(userData ? ['--user-data-dir=' + userData] : [])],
    { cwd: HUB_DIR, env, detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return { pid: child.pid, port, ours: true };
}

function startOverhaul(exe) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  spawn(exe, [], { cwd: HUB_DIR, env, detached: true, stdio: 'ignore', windowsHide: false }).unref();
}

// Takes out everything the launcher put on this PC outside its own folder. The story's data (ranked, your name and
// picture) only goes with --data-too. Careers are never touched.
function uninstall() {
  if (hubProcesses().length || processRunning('RocketLeague.exe')) throw new Error('Close RL Career Hub and Rocket League first, then run Uninstall again.');
  try { log(bots().remove()); } catch (e) { log('bots: could not remove: ' + e.message); }
  const root = path.join(process.env.APPDATA || '', 'bakkesmod', 'bakkesmod');
  const dll = path.join(root, 'plugins', 'rlcstorymoments.dll'), cfg = path.join(root, 'cfg', 'plugins.cfg');
  try { if (fs.existsSync(dll)) fs.unlinkSync(dll); log('plugin: removed'); } catch (e) { log('plugin: could not remove ' + dll + ': ' + e.message); }
  try {
    const text = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
    const left = text.replace(/^[ \t]*plugin load rlcstorymoments[ \t]*(\r?\n|$)/gim, '');
    if (left !== text) fs.writeFileSync(cfg, left, 'utf8');
  } catch (e) { log('plugin: could not change plugins.cfg: ' + e.message); }
  if (args.includes('--data-too')) { fs.rmSync(STORY_DATA, { recursive: true, force: true }); log('story data: removed'); }
  else log('story data: kept in ' + STORY_DATA);
  log('Done. You can delete this folder now.');
}

// A newer version on GitHub: put it here and start again as that one. Not while the Hub or the game is open: the new
// plugin could not be put in place then.
async function updated() {
  if (PORT || args.includes('--no-update')) return false;
  if (hubProcesses().length || processRunning('RocketLeague.exe')) { log('update: not checked (the Hub or Rocket League is open)'); return false; }
  const r = await require('./update.js').update({ root: HERE, log });
  if (!r.updated) { log('update: ' + r.status); return false; }
  log('Updated to ' + r.updated + '.');
  const again = spawnSync(process.execPath, ['--experimental-websocket', __filename, ...args, '--no-update'], { stdio: 'inherit', env: process.env });
  process.exit(again.status === null ? 1 : again.status);
}

async function main() {
  if (args.includes('--uninstall')) return uninstall();
  log('RL Career Story ' + require(path.join(HERE, 'package.json')).version);
  if (!fs.existsSync(path.join(HUB_DIR, 'RL Career Hub.exe'))) throw new Error('RL Career Hub.exe is not in ' + HUB_DIR);
  await updated();
  log(NO_PLUGIN ? 'plugin: skipped (--no-plugin)' : installPlugin());
  log(setupBots());
  const deadline = Date.now() + 180000;
  const running = PORT ? [] : hubProcesses();
  let hub = PORT ? { pid: '?', port: PORT } : running.map(p => ({ pid: p.ProcessId, port: inspectPort(p.CommandLine) })).find(p => p.port) || null;
  if (hub) {
    try { (await connect(hub.port)).close(); } catch { throw new Error('RL Career Hub is already open. If you don\'t see STORY in its top bar, close the Hub and start again.'); }
  } else if (running.length) throw new Error('RL Career Hub is already open. Close it, then start Career Story again.');
  const overhaul = path.join(HUB_DIR, 'RLCareer-Overhaul.exe');
  if (!hub && fs.existsSync(overhaul) && !args.includes('--no-overhaul')) {
    startOverhaul(overhaul);
    log('RLCareer Overhaul is here too: starting it, and the Hub with it...');
    hub = await findHub(deadline);
    if (!hub) throw new Error('The Overhaul did not open the Hub.');
  }
  if (!hub) { hub = startHub(); log('Starting RL Career Hub...'); }
  if (!PORT && !hub.ours) log(await waitForOverhaul(hub, deadline));
  let last = '';
  while (Date.now() < deadline) {
    try {
      const c = await connect(hub.port);
      try {
        last = await c.evaluate(buildInjection());
        if (last === 'installed' && hub.ours) await c.evaluate("setTimeout(() => { try { process.getBuiltinModule('inspector').close(); } catch (e) { /* stays open on this PC only */ } }, 1500).unref(); 'closing'");
      } finally { c.close(); }
      if (last === 'installed') {
        log('Career Story loaded. Look for STORY and RANKED in the top bar of a career, and Ranked on the main menu.');
        return;
      }
    } catch (error) { last = error.message; }
    await sleep(1000);
  }
  throw new Error('Career Story did not load. Last state: ' + last);
}

main().then(() => setTimeout(() => process.exit(0), 1500)).catch(error => {
  log('ERROR: ' + error.message);
  log('Log file: ' + LOG);
  setTimeout(() => process.exit(1), 8000);
});
