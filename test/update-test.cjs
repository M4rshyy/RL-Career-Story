'use strict';
// The updater (launcher/update.js) against pretend GitHub answers, in temp folders. Nothing goes over the internet.
// Usage: node test/update-test.cjs
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), { createHash } = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const { update, newer, repoOf } = require(path.join(ROOT, 'launcher', 'update.js'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), repo = repoOf(pkg);
let failed = 0;
const check = (ok, what, extra) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (extra ? '  ' + extra : '')); if (!ok) failed++; };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcs-update-test-'));
const put = (dir, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } };
const read = (dir, f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } };
const version = v => ({ 'package.json': JSON.stringify({ ...pkg, version: v }), LICENSE: 'MIT', 'Start Career Story.bat': 'start ' + v, 'launcher/run.cmd': 'run ' + v, 'launcher/story-launcher.js': '// ' + v,
  'src/story-engine.js': '// ' + v, 'src/story-ui.js': '// ' + v, 'plugin/rlcstorymoments.dll': 'dll ' + v });
let n = 0;
const fresh = (more = {}) => { const d = path.join(T, 'here' + ++n); put(d, { ...version('1.0.0'), 'hub-folder.txt': 'mine', ...more }); return d; };
function zipOf(files) {
  const d = path.join(T, 'zip' + ++n); put(path.join(d, 'RL-Career-Story'), files);
  cp.execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', path.join(d, 'a.zip'), '-C', d, 'RL-Career-Story']);
  return fs.readFileSync(path.join(d, 'a.zip'));
}
function github(tag, zip, change = {}) {
  const asked = [];
  const asset = { name: 'RL-Career-Story-' + tag.slice(1) + '.zip', size: zip.length, digest: 'sha256:' + createHash('sha256').update(zip).digest('hex'), browser_download_url: 'https://github.com/' + repo + '/releases/download/' + tag + '/a.zip', ...change };
  const get = async url => { asked.push(url); return url.startsWith('https://api.github.com/') ? { ok: true, json: async () => ({ tag_name: tag, assets: [asset] }) } : { ok: true, arrayBuffer: async () => zip }; };
  return { get, asked };
}
(async () => {
  check(newer('v1.0.1', '1.0.0') && newer('1.10.0', '1.9.9') && newer('2.0.0', '1.99.99') && !newer('1.0.0', '1.0.0') && !newer('1.0.0', '1.0.1') && !newer('1.1.0-beta', '1.0.0') && !newer('', '1.0.0'), 'which version is newer');
  check(/^[\w.-]+\/[\w.-]+$/.test(repo || ''), 'package.json names the project', repo);
  const good = zipOf({ ...version('1.0.1'), 'src/new-file.js': 'new' });
  let d = fresh(), g = github('v1.0.1', good), r = await update({ root: d, get: g.get });
  check(r.updated === '1.0.1' && read(d, 'src/story-engine.js') === '// 1.0.1' && read(d, 'plugin/rlcstorymoments.dll') === 'dll 1.0.1' && read(d, 'src/new-file.js') === 'new', 'a newer version goes in', JSON.stringify(r));
  check(read(d, 'hub-folder.txt') === 'mine', 'your own files stay');
  r = await update({ root: d, get: g.get });
  check(r.status === 'up to date', 'and it is up to date after that', r.status);
  const same = async (what, how, more, want) => { const d = fresh(more), g = how, r = await update({ root: d, get: g.get }); check(!r.updated && want.test(r.status) && read(d, 'src/story-engine.js') === '// 1.0.0' && read(d, 'launcher/run.cmd') === 'run 1.0.0' && read(d, 'src/new-file.js') === null, what, r.status); return g; };
  await same('an older version on GitHub', github('v0.9.0', good), {}, /up to date/);
  await same('a damaged download', github('v1.0.1', good, { digest: 'sha256:' + '0'.repeat(64) }), {}, /damaged/);
  await same('no checksum', github('v1.0.1', good, { digest: null }), {}, /not complete/);
  await same('a download from somewhere else', github('v1.0.1', good, { browser_download_url: 'https://example.com/a.zip' }), {}, /not complete/);
  await same('no zip yet', github('v1.0.1', good, { name: 'notes.txt' }), {}, /not complete/);
  const half = version('1.0.1'); delete half['src/story-ui.js'];
  await same('a zip with a file missing', github('v1.0.1', zipOf(half)), {}, /misses src\/story-ui\.js/);
  await same('a zip with another version in it', github('v1.0.2', good), {}, /another version/);
  await same('not a zip', github('v1.0.1', Buffer.from('hello')), {}, /did not work/);
  await same('no internet', { get: async () => { throw new TypeError('fetch failed'); } }, {}, /could not reach GitHub/);
  await same('GitHub says no', { get: async () => ({ ok: false, status: 403 }) }, {}, /403/);
  check((await same('a no-update file', github('v1.0.1', good), { 'no-update': '' }, /switched off/)).asked.length === 0, 'and then GitHub is not even asked');
  await same('a git checkout', github('v1.0.1', good), { '.git/HEAD': 'x' }, /git checkout/);
  // One file that cannot be replaced: everything goes back.
  d = fresh(); fs.rmSync(path.join(d, 'src/story-ui.js')); fs.mkdirSync(path.join(d, 'src/story-ui.js'));
  r = await update({ root: d, get: github('v1.0.1', good).get });
  check(!r.updated && /did not work/.test(r.status) && read(d, 'src/story-engine.js') === '// 1.0.0' && read(d, 'launcher/run.cmd') === 'run 1.0.0' && JSON.parse(read(d, 'package.json')).version === '1.0.0' && read(d, 'src/new-file.js') === null, 'stuck halfway: everything is put back', r.status);
  check(!fs.readdirSync(os.tmpdir()).some(f => /^rlcs-update-(?!test)/.test(f)), 'nothing is left in the temp folder');
  fs.rmSync(T, { recursive: true, force: true });
  console.log(failed ? failed + ' FAILED' : 'OK update test');
  process.exit(failed ? 1 : 0);
})();
