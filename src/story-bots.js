'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the bots' half of the team quick chat, and the bot moves.
//
// A small hook in the Hub Python's user site-packages (%APPDATA%\Python\Python312\site-packages, outside the Hub) makes
// the changes in memory when a bot loads (bots/rlc_story_bots.py). The code in bots/ is RLCareer Overhaul's, from version
// 0.10.57, unchanged: Copyright (c) 2026 Ettyg99, MIT License, licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt.
// The Hub's own files are never changed. Where an installed Overhaul has put its own version in them, that one is used.

const FILES = ['rlc_quick_chat.py', 'rlc_bot_style.py', 'rlc_advanced_moves.py', 'install-bot-style.py'];
// Where the bot moves go (the files install-bot-style.py lists).
const MOVES = ['nexto/v5/bot_strength.py', 'nexto/v5/bot.py', 'ripple/ripple_strength.py', 'calibrate/relay.py'];
function createBots({ fs, path, cp, hubDir, source, dataDir, env }) {
  const python = path.join(hubDir, 'resources', 'python', 'python.exe');
  const tactics = path.join(hubDir, 'resources', 'rlbot', 'career_tactics.py');
  const botsDir = path.join(dataDir, 'bots');
  const run = code => cp.execFileSync(python, ['-c', code], { encoding: 'utf8', stdio: 'pipe', windowsHide: true, timeout: 30000, env: env || process.env }).trim();
  const put = (file, data) => {
    const same = fs.existsSync(file) && fs.readFileSync(file).equals(Buffer.from(data));
    if (!same) fs.writeFileSync(file, data);
    return !same;
  };

  function siteDir() { return run('import site;print(site.getusersitepackages())'); }

  function install() {
    if (!fs.existsSync(python) || !fs.existsSync(tactics)) return 'bots: Hub files not found';
    try {
      fs.mkdirSync(botsDir, { recursive: true });
      let changed = 0;
      FILES.forEach(name => { changed += put(path.join(botsDir, name), fs.readFileSync(path.join(source, name))); });
      const hook = fs.readFileSync(path.join(source, 'rlc_story_bots.py'), 'utf8').replace('__BOTS_DIR__', botsDir);
      const site = siteDir();
      fs.mkdirSync(site, { recursive: true });
      changed += put(path.join(site, 'rlc_story_bots.py'), hook);
      changed += put(path.join(site, 'rlc_story_bots.pth'), 'import rlc_story_bots\n');
      // Check it with the Hub's own Python: the hook loads, and the Hub's tactics take the change.
      const check = run('import sys,rlc_story_bots as h;print(any(type(f).__name__=="Finder" for f in sys.meta_path));' +
        'print(h.patch(open(' + JSON.stringify(tactics) + ',"rb").read())[1]);' +
        'p=h.style_patches();print("; ".join(sorted({h.restyle(r,open(' + JSON.stringify(path.join(hubDir, 'resources', 'rlbot')) + '+"/"+r,"rb").read(),p)[1] for r in ' + JSON.stringify(MOVES) + '})))').split(/\r?\n/);
      if (check[0] !== 'True') return 'bots: hook did not load in the Hub Python';
      const off = fs.existsSync(path.join(botsDir, 'off')) ? ' (switched off: bots/off)' : fs.existsSync(path.join(botsDir, 'moves-off')) ? ' (bot moves switched off: bots/moves-off)' : '';
      return 'bots: ' + check[1] + '; ' + check[2] + off + (changed ? ' (files updated)' : '');
    } catch (e) { return 'bots: could not set up: ' + e.message; }
  }

  function remove() {
    try {
      const site = siteDir();
      for (const name of ['rlc_story_bots.pth', 'rlc_story_bots.py']) {
        const file = path.join(site, name);
        if (fs.existsSync(file)) fs.unlinkSync(file);
      }
      return 'bots: hook removed';
    } catch (e) { return 'bots: could not remove: ' + e.message; }
  }

  return { install, remove, botsDir };
}

module.exports = { createBots };
