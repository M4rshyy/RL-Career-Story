'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the local AI (llama.cpp's llama-server with a model from Hugging Face).
// Runs in the Hub's main process. The model is only loaded while people are talking to you:
// it starts on the first request, and stops after a few idle minutes or as soon as a match starts,
// so Rocket League gets the graphics card back.

function createAI(opts) {
  const fs = opts.fs, path = opts.path, cp = opts.child_process;
  const log = opts.log || (() => {});
  const HOME = opts.dir;
  const PORT = opts.port || 39561;
  const IDLE_MS = opts.idleMs || 4 * 60 * 1000;
  const BASE = `http://127.0.0.1:${PORT}`;
  let proc = null, starting = null, idleTimer = null, lastError = null, chain = Promise.resolve(), busy = 0, served = 0;
  // How long one reply may wait for the model to load. The load carries on in the background after that,
  // so the next reply finds it ready; a load that never finishes is stopped after LOAD_MAX_MS.
  const WAIT_LOAD_MS = opts.waitLoadMs || 60000;
  const LOAD_MAX_MS = opts.loadMaxMs || 300000;

  function settings() {
    try { return JSON.parse(fs.readFileSync(path.join(HOME, 'settings.json'), 'utf8')) || {}; } catch { return {}; }
  }
  function files() {
    const exe = path.join(HOME, 'bin', 'llama-server.exe');
    const set = settings();
    let model = set.model ? path.join(HOME, 'models', String(set.model)) : null;
    if (!model || !fs.existsSync(model)) {
      try {
        const list = fs.readdirSync(path.join(HOME, 'models')).filter(f => /\.gguf$/i.test(f)).sort();
        model = list.length ? path.join(HOME, 'models', list[0]) : null;
      } catch { model = null; }
    }
    return { exe: fs.existsSync(exe) ? exe : null, model, set };
  }
  function installed() { const f = files(); return !!(f.exe && f.model) && f.set.enabled !== false; }

  async function health(ms = 1500) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), ms);
      const r = await fetch(BASE + '/health', { signal: ctl.signal });
      clearTimeout(t);
      return r.ok;
    } catch { return false; }
  }

  // A server we started before (the Hub was closed or crashed) still holds the graphics card: stop it.
  function killOld() {
    const pidFile = path.join(HOME, 'server.pid');
    try {
      const pid = Number(fs.readFileSync(pidFile, 'utf8'));
      if (pid && (!proc || proc.pid !== pid)) {
        const out = cp.execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
        if (/llama-server\.exe/i.test(out)) cp.execFileSync('taskkill', ['/PID', String(pid), '/F'], { windowsHide: true, timeout: 5000 });
      }
    } catch { /* not running */ }
    try { fs.unlinkSync(pidFile); } catch { /* none */ }
  }

  function start() {
    if (starting) return starting;
    starting = (async () => {
      if (proc && await health()) return true;
      if (proc) stop(); // running but not answering
      const f = files();
      if (!f.exe || !f.model) throw new Error('The local AI is not installed.');
      killOld();
      const margin = Math.max(512, Math.min(6000, Number(f.set.vramMarginMiB) || 1800));
      const args = ['-m', f.model, '--host', '127.0.0.1', '--port', String(PORT), '-c', String(Number(f.set.ctx) || 6144),
        '-np', '1', '--fit', 'on', '--fit-target', String(margin), '-rea', 'off', '--no-webui', '-fa', 'auto'];
      log('ai: starting ' + path.basename(f.model));
      const child = cp.spawn(f.exe, args, { cwd: path.dirname(f.exe), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      proc = child;
      let tail = '';
      child.on('error', e => { if (proc === child) { proc = null; lastError = 'The AI could not start: ' + (e && e.message || e); } });
      if (child.stderr) child.stderr.on('data', d => { tail = (tail + d).slice(-4000); });
      child.on('exit', code => {
        if (proc === child) { proc = null; if (code) lastError = 'The AI stopped (' + code + '): ' + tail.split('\n').filter(Boolean).slice(-2).join(' '); }
      });
      if (child.pid) { try { fs.writeFileSync(path.join(HOME, 'server.pid'), String(child.pid)); } catch { /* read-only */ } }
      const until = Date.now() + LOAD_MAX_MS;
      while (Date.now() < until) {
        if (proc !== child) throw new Error(lastError || 'The AI could not start.');
        if (await health()) { lastError = null; log('ai: ready'); touch(); return true; }
        await new Promise(r => setTimeout(r, 400));
      }
      stop();
      throw new Error('The AI took too long to start.');
    })().finally(() => { starting = null; });
    return starting;
  }

  function stop() {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    const child = proc;
    proc = null;
    if (child) {
      log('ai: stopping');
      try { child.kill(); } catch { /* gone */ }
      try { cp.execFileSync('taskkill', ['/PID', String(child.pid), '/F', '/T'], { windowsHide: true, stdio: 'ignore' }); } catch { /* gone */ }
    }
    try { fs.unlinkSync(path.join(HOME, 'server.pid')); } catch { /* none */ }
  }

  function touch() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!busy) stop(); else touch(); }, IDLE_MS);
  }

  // One request at a time. req: { system, user, schema, maxTokens, temperature }. Returns the parsed JSON.
  function complete(req, timeoutMs = 90000, waitLoadMs = WAIT_LOAD_MS) {
    const run = async () => {
      busy++;
      try {
        let waited;
        const loaded = start();
        loaded.catch(() => {});
        await Promise.race([loaded, new Promise((_, no) => { waited = setTimeout(() => no(new Error('The AI is still loading.')), waitLoadMs); })])
          .finally(() => clearTimeout(waited));
        touch();
        const body = {
          messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }],
          temperature: req.temperature == null ? 0.65 : req.temperature, top_p: 0.9, max_tokens: req.maxTokens || 200,
          chat_template_kwargs: { enable_thinking: false }
        };
        if (req.schema) body.response_format = { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: req.schema } };
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), timeoutMs);
        let res, data;
        try {
          res = await fetch(BASE + '/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
          if (!res.ok) throw new Error('AI error ' + res.status + ': ' + (await res.text()).slice(0, 200));
          data = await res.json();
        } catch (e) {
          // No answer in time: the server may be wedged, so the next reply gets a fresh one.
          if (ctl.signal.aborted) { log('ai: no answer in ' + Math.round(timeoutMs / 1000) + 's; restarting it'); stop(); throw new Error('The AI did not answer in time.'); }
          throw e;
        } finally { clearTimeout(t); }
        const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '';
        served++;
        touch();
        if (!req.schema) return { text };
        const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
        return JSON.parse(json);
      } finally { busy--; }
    };
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  }

  function status() {
    const f = files();
    return { installed: !!(f.exe && f.model), enabled: f.set.enabled !== false, running: !!proc, loading: !!starting, busy: busy > 0, served,
      model: f.model ? path.basename(f.model) : null, error: lastError };
  }

  try { killOld(); } catch { /* nothing left over */ }
  return { installed, start, stop, complete, status, health, HOME };
}

if (typeof module !== 'undefined') module.exports = { createAI };
