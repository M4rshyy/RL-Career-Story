'use strict';
// The team quick chat without RLCareer Overhaul (src/quick-chat.js): what the Hub's side writes for the plugin and the bots,
// and whether the bots' own code reads it. A pretend Hub, the real Hub's Python (read only), a temp folder for everything.
// Usage: node test/team-chat-test.cjs [hub dir]
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), vm = require('vm');
const { installTeamChat, tidySettings, menuText, CATALOG } = require('../src/quick-chat.js');
const HUB = process.argv[2] || 'C:\\Program Files\\RL Career Hub';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcs-chat-')), dir = path.join(T, 'data', 'rlcareermode');
fs.mkdirSync(dir, { recursive: true });
let failed = 0;
const check = (ok, what, extra) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || extra === undefined ? '' : '  ' + JSON.stringify(extra))); if (!ok) failed++; };
const read = n => { try { return fs.readFileSync(path.join(dir, n), 'utf8'); } catch { return null; } };

const names = { 1: 'You Player', 2: 'Mate; One', 3: 'Mate Two', 4: 'Rival "A"', 5: 'Rival B', 6: 'Rival C', 7: 'Mate Two' };
const state = { userPlayerId: 1, pendingMatch: null };
const L = {
  userSideId: (s, f) => f.homeId === 10 || f.awayId === 10 ? 10 : null,
  teamById: (s, id) => ({ id }), playerById: (s, id) => ({ name: names[id], rating: 70 + id }),
  sideLineup: (s, f) => f.mine || [1, 2, 3], lineupFor: (s, t, f) => f.theirs || [4, 5, 6],
  setDayNote: (s, day) => ({ ok: true, hub: day })
};
const launch = f => { L.sideLineup(state, f); fs.writeFileSync(path.join(dir, 'locker.txt'), 'x'); return read('inventory-cameras.tsv'); };
(async () => {
  const s = tidySettings({ enabled: true, groups: [true, false], bindings: ['demo', 'nonsense'] });
  check(s.lines[0][0] === 'demo' && s.lines[1][0] === 'go' && s.lines.length === 16 && s.groups.join() === 'true,false,true,true' && s.botCalls, 'half-filled settings are made whole', s);
  check(menuText(s, 'tok', 0).split('\n').slice(5, 9).every(l => l === '\t'), 'a group that is off is empty for the plugin');
  check(tidySettings('x').enabled === false, 'it is off until you switch it on');

  const G = {}, base = { L, fs, path, G, token: 'tok', log: t => console.log('     ' + t), run: async () => ({ enabled: true }) };
  check(/Overhaul/.test(await installTeamChat({ ...base, G: {}, overhaul: true })) && !read('inventory-quick-chat.tsv'), 'with the Overhaul it stays out of the way');
  check(/off/.test(await installTeamChat({ ...base, G: {}, token: undefined })), 'a Hub opened some other way: off');
  check(/ready$/.test(await installTeamChat(base)), 'ready');
  const inner = L.sideLineup;
  await installTeamChat(base);
  check(L.sideLineup === inner, 'loading the story again does not stack it');

  const f = { id: 77, homeId: 10, awayId: 20, bestOf: 5, homeWins: 1, awayWins: 0, games: [{}] };
  const row = launch(f).split('\n');
  check(/^tok-77-1 \d{13} 5 2 5 1 0$/.test(row[0]) && row.slice(1, 6).join() === 'Mate  One,Mate Two,Rival  A,Rival B,Rival C', 'a 3v3 you play: the five others', row);
  check(/^tok 1 1 \d{13}\ngot\tI got it!/.test(read('inventory-quick-chat.tsv')), 'and your lines');
  const styles = JSON.parse(read('rlc-bot-styles.json'));
  check(styles.token === 'tok-77-1' && styles.players.length === 5 && styles.players[0].mechanics === 72, 'the bot moves get their ratings');
  check(/ 0 1$/.test(launch({ ...f, homeId: 20, awayId: 10, games: [] }).split('\n')[0]), 'away: your wins come first');
  check(/^tok-77-1 \d{13} 6 /.test(launch({ ...f, spectating: true, mine: [2, 3, 7].map((x, i) => i === 2 ? 8 : x) })) === false, 'a player without a name: nothing');
  names[8] = 'Sub';
  check(/^tok-77-1 \d{13} 6 /.test(launch({ ...f, spectating: true, mine: [2, 3, 8] })), 'a match you watch: all six');
  launch(f);
  check(launch({ ...f, mine: [1, 2], theirs: [4, 5] }) === '', 'a 2v2: nothing, and the old match is gone');
  launch(f);
  check(launch({ ...f, mine: [1, 2, 7], theirs: [3, 5, 6] }) === '', 'two players with the same name: nothing');
  launch(f);
  check(launch({ ...f, played: true }) === '', 'a match that is over: nothing');

  check(L.setDayNote(state, '2027-01-01', 'hi').hub === '2027-01-01', 'other notes go to the Hub as always');
  check(L.setDayNote(state, 'rlc-quick-chat/v1', 'no json').ok === false && L.setDayNote(state, 'rlc-quick-chat/v1', JSON.stringify({ enabled: false })).ok && /^tok 0 /.test(read('inventory-quick-chat.tsv')), 'saving on the page counts at once');
  L.setDayNote(state, 'rlc-quick-chat/v1', JSON.stringify({ enabled: true }));
  launch(f);

  // The page itself, in a pretend window.
  const win = { document: { createElement: () => ({}), head: { append() {} }, addEventListener() {} }, localStorage: { getItem: () => null }, window: {}, tab: 'x',
    topbarHtml: place => '<button type="button" data-action="tab" data-tab="' + place + '">x</button>', tabInnerHtml: () => 'hub' };
  vm.runInNewContext(G.teamChatUi + ';' + G.teamChatUi + ';out={top:topbarHtml("agency"),manager:topbarHtml("inbox"),other:tabInnerHtml()};tab="rlc-quick-chat";out.page=tabInnerHtml()', win);
  check(win.out.top.split('Quick Chat').length === 2 && win.out.manager.split('Quick Chat').length === 2 && win.out.other === 'hub' && win.out.page.split('<select').length === 17 && !/ checked> Team quick/.test(win.out.page), 'one Quick Chat tab, for a player and for a manager, with sixteen lines');

  // The bots' code reads it.
  const python = path.join(HUB, 'resources', 'python', 'python.exe');
  if (!fs.existsSync(python)) console.log('skip RL Career Hub is not here');
  else {
    const id = f.id + '-1';
    fs.writeFileSync(path.join(dir, 'inventory-quick-command.txt'), 'tok-' + id + ' ' + (Date.now() + 60000) + ' 0 go\n');
    const out = cp.execFileSync(python, ['-c', 'import sys;sys.path.insert(0,sys.argv[1]);import rlc_quick_chat as q,rlc_bot_style as b;print(q._refresh());p=b._profiles();print(p[0],sorted(p[1]))', path.join(__dirname, '..', 'bots')],
      { encoding: 'utf8', windowsHide: true, env: { ...process.env, RLC_INVENTORY_LAUNCH_TOKEN: 'tok', RLCAREER_TACTICS: path.join(dir, 'tactics.txt'), PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1' } }).trim().split(/\r?\n/);
    check(out[0] === "(True, ('0', 'go'), 'tok-" + id + "')", 'the bots get the order', out);
    check(out[1] === "tok-" + id + " ['mateone', 'matetwo', 'rivala', 'rivalb', 'rivalc']", 'and who is who', out);
  }
  fs.rmSync(T, { recursive: true, force: true });
  console.log(failed ? 'FAILED ' + failed : 'OK team chat test');
  process.exit(failed ? 1 : 0);
})();
