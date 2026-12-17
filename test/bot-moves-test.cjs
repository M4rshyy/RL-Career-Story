'use strict';
// The bot moves, switched on by src/story-bots.js: do the Hub's bots get exactly what its own installer gives them?
// Uses the Hub's real Python and bot scripts, read only. Everything written goes to a temp folder. No game, no match.
// Usage: node test/bot-moves-test.cjs [hub dir]
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');

const HUB = process.argv[2] || 'C:\\Program Files\\RL Career Hub';
const ROOT = path.resolve(__dirname, '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcs-moves-'));
const python = path.join(HUB, 'resources', 'python', 'python.exe'), rlbot = path.join(HUB, 'resources', 'rlbot');
const data = path.join(T, 'data'), hubData = path.join(process.env.APPDATA, 'rl-career-hub', 'rlbot');
const env = { ...process.env, PYTHONUSERBASE: path.join(T, 'userbase'), PYTHONDONTWRITEBYTECODE: '1', RLC_INVENTORY_LAUNCH_TOKEN: 'tok', RLCAREER_TACTICS: path.join(T, 'tactics.txt'),
  RLCAREER_DEPS: path.join(hubData, 'nexto-deps'), RLCAREER_TORCH: path.join(hubData, 'botpack', 'torch-archive'),
  RLCAREER_RIPPLE: path.join(hubData, 'ripple-upstream'), RLCAREER_RIPPLE_DEPS: path.join(hubData, 'ripple-deps') };
delete env.PYTHONNOUSERSITE;
let failed = 0;
const check = (ok, what, extra) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (extra ? '  ' + extra : '')); if (!ok) failed++; };
const run = (args, e = env) => cp.execFileSync(python, args, { encoding: 'utf8', env: e, timeout: 120000, windowsHide: true }).trim();
const FILES = ['nexto/v5/bot_strength.py', 'nexto/v5/bot.py', 'ripple/ripple_strength.py', 'calibrate/relay.py'];

const bots = require(path.join(ROOT, 'src', 'story-bots.js')).createBots({ fs, path, cp, hubDir: HUB, source: path.join(ROOT, 'bots'), dataDir: data, env });
const status = bots.install();
check(/; bot moves added/.test(status), 'install', status);

// 1. Byte for byte what the Overhaul's own installer makes of the same files (on a copy).
const copy = path.join(T, 'rlbot'), before = {};
for (const f of FILES) { before[f] = fs.readFileSync(path.join(rlbot, f)); fs.mkdirSync(path.dirname(path.join(copy, f)), { recursive: true }); fs.writeFileSync(path.join(copy, f), before[f]); }
const theirs = path.join(T, 'overhaul');
fs.mkdirSync(path.join(theirs, 'src'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'bots', 'install-bot-style.py'), path.join(theirs, 'install-bot-style.py'));
for (const f of ['rlc_bot_style.py', 'rlc_advanced_moves.py']) fs.copyFileSync(path.join(ROOT, 'bots', f), path.join(theirs, 'src', f));
console.log('     ' + run([path.join(theirs, 'install-bot-style.py'), copy]));
const ours = JSON.parse(run(['-c', 'import sys,json,hashlib,rlc_story_bots as h\nprint(json.dumps({r:hashlib.sha1(h.restyle(r,open(sys.argv[1]+"/"+r,"rb").read())[0]).hexdigest() for r in ' + JSON.stringify(FILES) + '}))', rlbot]));
const sha = b => require('crypto').createHash('sha1').update(b).digest('hex');
for (const f of FILES) {
  const t = fs.readFileSync(path.join(copy, f));
  check(sha(t) === ours[f] && !t.equals(before[f]), f + ': the same file as the Overhaul\'s installer writes');
  check(fs.readFileSync(path.join(rlbot, f)).equals(before[f]), f + ': the Hub\'s own file is untouched');
}

// 2. Started the way the Hub starts them (runpy.run_path out of "python -c").
const scripts = { Nexto: ['nexto/v5/bot_strength.py'], Ripple: ['ripple/ripple_strength.py', '--variant', 'v1.1'], 'the botpack bots': ['calibrate/relay.py'] };
const start = list => JSON.parse(run(['-c', fs.readFileSync(path.join(__dirname, 'bot-moves-scenario.py'), 'utf8'), path.join(rlbot, list[0]), ...list.slice(1)]).split(/\r?\n/).pop());
for (const [name, list] of Object.entries(scripts)) {
  const r = start(list);
  check(r.adjust && r.module.startsWith(path.join(data, 'bots')), name + ': loaded with the bot moves', r.module && path.basename(r.module));
}
console.log('     ' + fs.readFileSync(path.join(data, 'bots', 'hook.log'), 'utf8').trim().split(/\r?\n/).filter(l => /moves/.test(l)).map(l => l.replace(/^.*pid \d+ /, '')).join('\n     '));

// 3. The switches, and a Hub update that changes a file.
fs.writeFileSync(path.join(data, 'bots', 'moves-off'), '');
check(!start(scripts.Nexto).adjust && !start(scripts['the botpack bots']).adjust, '"moves-off": the bots play without them');
check(/switched off/.test(bots.install()), 'and the start says so');
fs.unlinkSync(path.join(data, 'bots', 'moves-off'));
const odd = run(['-c', 'import rlc_story_bots as h\nd=b"# a new file\\n"\nprint(all(h.restyle(r,d)[0]==d and "left out" in h.restyle(r,d)[1] for r in ' + JSON.stringify(FILES) + '))\np=h.style_patches()["calibrate/relay.py"]\nhalf=p[0][0].encode()\nprint(h.restyle("calibrate/relay.py",half)[0]==half)']);
check(odd.split(/\r?\n/).join() === 'True,True', 'a Hub file that changed shape is left as it is, never half changed');
check(/quick chat added/.test(status), 'the quick chat is still there');
bots.remove();
check(!start(scripts.Nexto).adjust, 'removed: the Hub\'s own bots again') ;
fs.rmSync(T, { recursive: true, force: true });
console.log(failed ? failed + ' FAILED' : 'OK bot moves test');
process.exit(failed ? 1 : 0);
