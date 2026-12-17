'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: gets a newer version from the project's GitHub releases and puts it over this folder.
// Which project: "repository" in package.json. Only a release zip whose SHA-256 is the one GitHub lists for it is used.
// Every file is copied aside first, and put back if anything goes wrong. Files of your own in this folder stay.
// Off: an empty file called no-update next to "Start Career Story.bat". Never runs in a git checkout.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { createHash } = require('crypto');
const { execFileSync } = require('child_process');

const MAX_SIZE = 50 * 1024 * 1024;
// Without these a download is not Career Story.
const MUST_HAVE = ['package.json', 'LICENSE', 'Start Career Story.bat', 'launcher/run.cmd', 'launcher/story-launcher.js', 'src/story-engine.js', 'src/story-ui.js', 'plugin/rlcstorymoments.dll'];

const parts = v => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? m.slice(1).map(Number) : null; };
function newer(a, b) {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const repoOf = pkg => { const m = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec((pkg.repository && pkg.repository.url) || ''); return m ? m[1] : null; };

function filesIn(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) throw new Error('a link in the download');
    if (e.isDirectory()) filesIn(p, base, out); else if (e.isFile()) out.push(path.relative(base, p));
  }
  return out;
}
function unpack(zip, to) {
  execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', to], { windowsHide: true, timeout: 60000, stdio: 'ignore' });
}
// Puts the new files over the old ones. All of them, or none.
function putOver(from, root, backup) {
  const done = [];
  try {
    for (const f of filesIn(from)) {
      const to = path.join(root, f), old = path.join(backup, f);
      const had = fs.existsSync(to);
      if (had) { fs.mkdirSync(path.dirname(old), { recursive: true }); fs.copyFileSync(to, old); }
      done.push({ to, old, had });
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(from, f), to);
    }
  } catch (error) {
    for (const d of done.reverse()) try { if (d.had) fs.copyFileSync(d.old, d.to); else fs.rmSync(d.to, { force: true }); } catch { /* the next start tries again */ }
    throw error;
  }
}

// Resolves to { updated: '1.0.1' } or { status: 'why not' }. Never throws.
async function update({ root, log = () => {}, get = fetch }) {
  let temp = null;
  try {
    if (fs.existsSync(path.join(root, 'no-update'))) return { status: 'switched off (no-update file)' };
    if (fs.existsSync(path.join(root, '.git'))) return { status: 'skipped (git checkout)' };
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const repo = repoOf(pkg);
    if (!repo) return { status: 'skipped (no repository in package.json)' };
    const headers = { 'user-agent': 'rl-career-story', accept: 'application/vnd.github+json' };
    const res = await get('https://api.github.com/repos/' + repo + '/releases/latest', { headers, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return { status: 'could not check (GitHub says ' + res.status + ')' };
    const release = await res.json();
    if (!newer(release.tag_name, pkg.version)) return { status: 'up to date' };
    const version = parts(release.tag_name).join('.');
    const asset = (release.assets || []).find(a => /^RL-Career-Story-[\d.]+\.zip$/.test(a.name));
    const sum = asset && /^sha256:([0-9a-f]{64})$/.exec(asset.digest || '');
    if (!sum || !String(asset.browser_download_url).startsWith('https://github.com/' + repo + '/releases/download/')) return { status: version + ' is out, but its download is not complete. Trying again next time' };
    if (asset.size > MAX_SIZE) throw new Error('the download is too big');
    log('Updating Career Story to ' + version + '...');
    const file = await get(asset.browser_download_url, { headers: { 'user-agent': 'rl-career-story' }, signal: AbortSignal.timeout(90000) });
    if (!file.ok) throw new Error('GitHub says ' + file.status);
    const body = Buffer.from(await file.arrayBuffer());
    if (createHash('sha256').update(body).digest('hex') !== sum[1]) throw new Error('the download is damaged');
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcs-update-'));
    const zip = path.join(temp, 'new.zip'), out = path.join(temp, 'new');
    fs.writeFileSync(zip, body);
    fs.mkdirSync(out);
    unpack(zip, out);
    const tops = fs.readdirSync(out);
    const from = tops.length === 1 ? path.join(out, tops[0]) : out;
    const missing = MUST_HAVE.filter(f => !fs.existsSync(path.join(from, f)));
    if (missing.length) throw new Error('the download misses ' + missing[0]);
    if (JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8')).version !== version) throw new Error('the download is another version');
    putOver(from, root, path.join(temp, 'old'));
    return { updated: version };
  } catch (error) {
    return { status: (error.name === 'TimeoutError' || /fetch failed/.test(error.message) ? 'could not reach GitHub' : 'did not work (' + error.message + ')') + '. Starting the version you have' };
  } finally {
    if (temp) try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* the temp folder is cleaned by Windows */ }
  }
}

module.exports = { update, newer, repoOf };
