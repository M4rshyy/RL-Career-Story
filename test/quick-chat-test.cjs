'use strict';
// The team quick chat, switched on by src/story-bots.js: does each of its lines reach your bots?
// Uses the Hub's real Python and real rlbot/career_tactics.py, read only. Everything written goes to a
// temp folder: a test user site (PYTHONUSERBASE) and a test tactics folder. Never the real ones.
// Usage: node test/quick-chat-test.cjs [hub dir]
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const HUB = process.argv[2] || 'C:\\Program Files\\RL Career Hub';
const ROOT = path.resolve(__dirname, '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcs-bots-'));
const python = path.join(HUB, 'resources', 'python', 'python.exe');
const rlbot = path.join(HUB, 'resources', 'rlbot');
const tdir = path.join(T, 'rlcareermode'), data = path.join(T, 'data');
fs.mkdirSync(tdir);
const env = { ...process.env, PYTHONUSERBASE: path.join(T, 'userbase'), RLC_INVENTORY_LAUNCH_TOKEN: 'tok', RLCAREER_TACTICS: path.join(tdir, 'tactics.txt') };
delete env.PYTHONNOUSERSITE;
let failed = 0;
const check = (ok, what, extra) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (extra ? '  ' + extra : '')); if (!ok) failed++; };

const bots = require(path.join(ROOT, 'src', 'story-bots.js')).createBots({ fs, path, cp, hubDir: HUB, source: path.join(ROOT, 'bots'), dataDir: data, env });
const status = bots.install();
check(/quick chat added/.test(status), 'install', status);
check(!/files updated/.test(bots.install()), 'second install changes nothing');

const future = Date.now() + 3600000;
function play(name, { order, enabled = 1, calls = 1, others = 5, until = 60000, script = 'quick-chat-scenario.py', plan } = {}) {
  for (const f of fs.readdirSync(tdir)) fs.unlinkSync(path.join(tdir, f));
  fs.writeFileSync(path.join(tdir, 'inventory-quick-chat.tsv'), ['tok ' + enabled + ' ' + calls + ' ' + future, ...Array(16).fill('\t'), ''].join('\n'));
  fs.writeFileSync(path.join(tdir, 'inventory-cameras.tsv'), 'tok-1330-1 ' + future + ' ' + others + ' 1 5 0 0\n');
  if (order) fs.writeFileSync(path.join(tdir, 'inventory-quick-command.txt'), 'tok-1330-1 ' + (Date.now() + until) + ' ' + order.join(' ') + '\n');
  if (plan) fs.writeFileSync(path.join(tdir, 'kickoff.json'), JSON.stringify({ seed: 7, normal: plan, late: 120, last: 15, teams: {} }));
  const out = cp.execFileSync(python, [path.join(__dirname, script), rlbot, name], { encoding: 'utf8', env, timeout: 60000, windowsHide: true });
  return JSON.parse(out.trim().split(/\r?\n/).pop());
}
const did = r => JSON.stringify(r.did) + ' ' + JSON.stringify(r.call);
const obeys = r => ['Nuqqet', 'Tox'].filter(n => r.did[n] && r.did[n].order);
const quiet = r => Object.values(r.did).every(d => !d.order);

let r = play('play');
check(r.hooked && r.patched && r.module.startsWith(path.join(data, 'bots')), 'the Hub tactics bot has the Overhaul\'s quick chat');
check(quiet(r), 'nothing asked: every bot plays its own game', did(r));
check(r.call && r.call[0] === 'Nuqqet', 'and calls what it is doing, the Overhaul\'s way', did(r));

// Every line of the Overhaul's menu (group 0 orders, 2 requests, 3 support), in open play.
for (const [group, action, name] of [[0, 'got'], [0, 'go'], [0, 'center'], [0, 'leave'], [0, 'demo', 'demo'], [2, 'defend'], [2, 'attack'],
  [2, 'receive'], [2, 'pass-mid', 'ahead'], [2, 'pass', 'ahead'], [3, 'rotate']]) {
  r = play(name || 'play', { order: [group, action] });
  check(obeys(r).length > 0, '"' + action + '": ' + (obeys(r).join(' and ') || 'nobody') + ' does it', did(r));
  check(!r.did.Mech.order, '"' + action + '": an opponent does not');
}
// The kickoff lines (group 1).
for (const action of ['got', 'hold', 'follow', 'boost']) {
  r = play('kickoff', { order: [1, action] });
  check(obeys(r).length > 0, 'kickoff "' + action + '": ' + (obeys(r).join(' and ') || 'nobody') + ' does it', did(r));
  check(!r.did.Mech.order, 'kickoff "' + action + '": an opponent does not');
}
// This Hub plans every kickoff itself. Its real plan (a kickoff.json like the one it writes), you or a bot going for the ball.
const kickoff = (who, plan, order, more) => play(who, { order: order && [1, order], plan, script: 'quick-chat-kickoff.py', ...more });
const at = x => JSON.stringify(x.at), says = x => x.said.map(s => s.join(': '));
for (const who of ['you', 'bot']) {
  const name = who === 'you' ? 'you take it' : 'a bot takes it';
  for (const plan of ['cheat', 'delay']) {
    const silent = kickoff(who, plan);
    check(Object.values(silent.call).every(c => c === plan) && Object.values(silent.did).some(d => d.drive), name + ', plan "' + plan + '", nothing asked: the Hub\'s plan is played', JSON.stringify(silent.did));
    const off = kickoff(who, plan, 'hold', { enabled: 0 });
    check(at(off) === at(silent), name + ', plan "' + plan + '": with quick chat off the plan is the same to the last key', off.said.length ? JSON.stringify(off.said) : '');
    for (const action of ['got', 'hold', 'follow', 'boost']) {
      const r = kickoff(who, plan, action);
      const changed = Object.keys(r.at).filter(k => JSON.stringify(r.at[k]) !== JSON.stringify(silent.at[k]) || r.did[k].drive !== silent.did[k].drive);
      check(changed.length > 0, name + ', plan "' + plan + '", "' + action + '": ' + (changed.join(' and ') || 'nobody') + ' listens', JSON.stringify(r.did) + ' ' + JSON.stringify(says(r)));
    }
    if (who === 'bot') check(says(silent).includes('Nuqqet: I got kickoff!') && !says(silent).some(s => s === 'Nuqqet: Following kickoff!' || s === 'Tox: I got kickoff!'), name + ': they call it right', JSON.stringify(says(silent)));
  }
}
check(quiet(play('play', { order: [1, 'hold'] })), 'a kickoff line does nothing in open play');
check(quiet(play('play', { order: [0, 'leave'], until: -1 })), 'an order that has run out does nothing');
r = play('play', { order: [0, 'leave'], enabled: 0 });
check(quiet(r) && !r.call, '"Enable team coordination" unticked: no orders, no calls', did(r));
r = play('play', { calls: 0 });
check(quiet(r) && !r.call, '"Bot callouts" unticked: no calls', did(r));
r = play('2v2', { order: [0, 'leave'], others: 3 });
check(quiet(r) && !r.call, 'a 2v2: nothing at all', did(r));

fs.writeFileSync(path.join(data, 'bots', 'off'), '');
r = play('play', { order: [0, 'leave'] });
check(!r.hooked && !r.patched && quiet(r), 'an "off" file in the bots folder turns the hook off');
fs.unlinkSync(path.join(data, 'bots', 'off'));

// The change on its own: already there, and a reshaped Hub file.
const p = cp.execFileSync(python, ['-c', [
  'import rlc_story_bots as h',
  'src=open(r"' + path.join(rlbot, 'career_tactics.py') + '","rb").read()',
  'once,_=h.patch(src)',
  'print(h.patch(once)[1]); print(h.patch(src.replace(b"if not keepers or not packet.balls", b"if not packet.balls or not keepers"))[1])',
  'print(once.count(b"# RLC Quick Chat v2"))'].join('\n')], { encoding: 'utf8', env, windowsHide: true }).trim().split(/\r?\n/);
check(p[0] === 'already has quick chat', 'a file the Overhaul already changed is left alone');
check(/changed shape/.test(p[1]), 'a reshaped Hub file is left alone (bots still start)');
check(p[2] === '1', 'the change goes in once');

// Other Pythons on this PC read the same user site: the hook must do nothing there.
const own = [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe')].find(f => fs.existsSync(f));
if (own) {
  const o = cp.execFileSync(own, ['-c', 'import sys;print(any(type(f).__name__=="Finder" for f in sys.meta_path), "rlc_story_bots" in sys.modules)'], { encoding: 'utf8', env, windowsHide: true }).trim();
  check(o === 'False True', 'another Python 3.12 loads the hook file but does nothing', o);
}

check(/removed/.test(bots.remove()) && !fs.existsSync(path.join(T, 'userbase', 'Python312', 'site-packages', 'rlc_story_bots.pth')), 'remove takes the hook out');
fs.rmSync(T, { recursive: true, force: true });
console.log(failed ? failed + ' FAILED' : 'all quick chat checks passed');
process.exit(failed ? 1 : 0);
