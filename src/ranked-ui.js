// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story - Ranked: Hub window UI. Injected with webContents.executeJavaScript next to the story UI.
// A "Ranked" tile on the Hub's main menu and a "Ranked" button in a career's nav open a full-window ranked screen.
// Matches are the Hub's own Kick Off matches (window.hub.kickoffStart); the main process builds the line-ups and
// keeps the MMR. Requests to it go through window.__rlcRankedQ, which the main process empties.
(function installRankedUi(version) {
  'use strict';
  if (window.__rlcRankedUi && window.__rlcRankedUi.version === version) return 'ranked-ui-ready';
  try { window.__rlcRankedUi && window.__rlcRankedUi.destroy(); } catch (e) { /* older copy */ }
  if (typeof window.hub?.kickoffStart !== 'function') return 'waiting-renderer';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const career = () => { try { return typeof C === 'function' ? C() : null; } catch (e) { return null; } };
  const snap = () => { try { return typeof S !== 'undefined' ? S : null; } catch (e) { return null; } };
  const rankedState = () => { const c = career(); return c && c.rlcRanked ? c : null; };
  const inCareer = () => { const c = career(); return !!(c && !c.kickoff); };
  const toast = (text, type) => { try { showToast(text, type); } catch (e) { /* no toast */ } };
  const ROMAN = ['I', 'II', 'III', 'IV'];
  const MODE_NAME = { 1: 'Duel', 2: 'Doubles', 3: 'Standard' };

  // ---------- talking to the main process ----------
  window.__rlcRankedQ = window.__rlcRankedQ || [];
  const waiting = new Map();
  let nextId = 1;
  window.__rlcRankedIn = msg => { const w = waiting.get(msg && msg.id); if (w) { waiting.delete(msg.id); w(msg); } };
  const rq = req => new Promise(resolve => {
    const id = nextId++;
    const timer = setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); resolve({ ok: false, error: 'Career Story is not answering. Run "Attach Career Story" again.' }); } }, 8000);
    waiting.set(id, msg => { clearTimeout(timer); if (msg && msg.view) view = msg.view; resolve(msg || { ok: false }); });
    window.__rlcRankedQ.push(Object.assign({ id }, req));
  });

  // ---------- emblems (our own art) ----------
  const COLORS = {
    unranked: ['#4b5361', '#9aa3b2', '#2b3038'], bronze: ['#7a3f1b', '#e09a62', '#4a230c'], silver: ['#66727c', '#eef3f7', '#3b434a'],
    gold: ['#9a6a0b', '#ffd760', '#5c3d02'], platinum: ['#127c87', '#8ff6f8', '#08474e'], diamond: ['#1a43c8', '#8cbcff', '#0c2470'],
    champion: ['#5b22b5', '#d2a8ff', '#33106e'], grandchampion: ['#a80f27', '#ff7b8a', '#5e0613'], ssl: ['#b9bfc9', '#ffffff', '#6e7480']
  };
  let gid = 0;
  // Gradient ids restart at every paint (so an unchanged page is unchanged HTML); the menu tile has its own prefix.
  // Real rank icons when the launcher found them: index 0 = Unranked, 1..21 = Bronze I..Grand Champion III, 22 = SSL.
  const GROUP_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion', 'grandchampion'];
  function iconFor(group, level) {
    const icons = window.__rlcRankIcons;
    if (!Array.isArray(icons) || icons.length < 23) return null;
    if (group === 'ssl') return icons[22];
    const gi = GROUP_ORDER.indexOf(group);
    if (gi < 0 || !level) return icons[0];
    return icons[1 + gi * 3 + Math.min(3, Math.max(1, level)) - 1];
  }
  function emblem(group, level, size, prefix) {
    const real = iconFor(group, level);
    // The icons are 3:2 with the badge centred: widen the box and pull the sides in so the layout stays square.
    if (real) return `<img class="rlcr-emblem real" src="${real}" alt="" width="${Math.round(size * 1.5)}" height="${size}" style="margin-left:${-Math.round(size * 0.25)}px;margin-right:${-Math.round(size * 0.25)}px">`;
    const g = COLORS[group] ? group : 'unranked';
    const [dark, light, deep] = COLORS[g];
    const id = 'rlcr' + (prefix || 'g') + (++gid);
    const defs = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
      <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}" stop-opacity=".9"/><stop offset=".55" stop-color="${dark}"/><stop offset="1" stop-color="${deep}"/></linearGradient></defs>`;
    let body;
    if (g === 'ssl') {
      body = `<path d="M50 4 61 36 95 37 68 58 78 92 50 72 22 92 32 58 5 37 39 36Z" fill="url(#${id}b)" stroke="${light}" stroke-width="2"/>
        <path d="M50 22 56 41 76 41 60 53 66 72 50 60 34 72 40 53 24 41 44 41Z" fill="url(#${id})" opacity=".9"/>
        <circle cx="50" cy="50" r="6" fill="#ffe27a"/>`;
    } else if (g === 'platinum' || g === 'diamond') {
      body = `<path d="M50 4 88 34 50 96 12 34Z" fill="url(#${id}b)" stroke="${light}" stroke-width="2"/>
        <path d="M50 4 66 34 50 96 34 34Z" fill="url(#${id})" opacity=".55"/><path d="M12 34H88" stroke="${light}" stroke-width="2" opacity=".7"/>`;
    } else {
      const crown = g === 'champion' || g === 'grandchampion'
        ? `<path d="M26 14 34 4 42 13 50 2 58 13 66 4 74 14Z" fill="url(#${id})" stroke="${deep}" stroke-width="1.5"/>` : '';
      const wings = g === 'grandchampion'
        ? `<path d="M14 30C2 34-2 52 6 66 9 54 13 46 20 42Z" fill="url(#${id}b)"/><path d="M86 30C98 34 102 52 94 66 91 54 87 46 80 42Z" fill="url(#${id}b)"/>` : '';
      body = wings + `<path d="M50 12 86 24 81 64Q72 84 50 96 28 84 19 64L14 24Z" fill="url(#${id}b)" stroke="${light}" stroke-width="2"/>
        <path d="M50 22 76 31 72 61Q65 76 50 85 35 76 28 61L24 31Z" fill="url(#${id})" opacity=".5"/>` + crown;
    }
    let marks = '';
    if (g === 'unranked') marks = `<text x="50" y="66" text-anchor="middle" font-size="40" font-weight="700" fill="#e9edf3" font-family="Bahnschrift, Segoe UI">?</text>`;
    else if (g !== 'ssl') {
      for (let i = 0; i < (level || 1); i++) {
        const y = 66 - i * 11;
        marks += `<path d="M34 ${y} 50 ${y - 8} 66 ${y}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>`;
      }
    }
    return `<svg class="rlcr-emblem" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${defs}${body}${marks}</svg>`;
  }
  const groupOfName = name => {
    const n = String(name || '').toLowerCase();
    if (n.startsWith('supersonic')) return ['ssl', 0];
    const lvl = /\biii\b/.test(n) ? 3 : /\bii\b/.test(n) ? 2 : 1;
    const g = n.startsWith('grand') ? 'grandchampion' : n.split(' ')[0];
    return [COLORS[g] ? g : 'unranked', lvl];
  };

  // ---------- styles ----------
  const css = `
  .rlcr-root { font-family: "Bahnschrift", "Segoe UI", sans-serif; --rk-bg: #12161e; --rk-panel: #1d2330; --rk-panel2: #262d3c; --rk-rule: rgba(255,255,255,.08);
    --rk-red: #f0313f; --rk-blue: #2f7bff; --rk-orange: #ff8a2a; --rk-win: #3ddc84; --rk-loss: #ff5a64; --rk-dim: #9aa4b4; color: #fff; }
  .rlcr-page { position: fixed; inset: 0; z-index: 58; display: flex; flex-direction: column; overflow: hidden;
    background: radial-gradient(1200px 600px at 75% -10%, rgba(47,123,255,.16), transparent 60%), radial-gradient(900px 500px at 0% 110%, rgba(240,49,63,.12), transparent 60%), var(--rk-bg);
    animation: rlcr-fade .2s ease-out; }
  @keyframes rlcr-fade { from { opacity: 0; } }
  @keyframes rlcr-rise { from { opacity: 0; transform: translateY(16px); } }
  @keyframes rlcr-pop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
  @keyframes rlcr-spin { to { transform: rotate(360deg); } }
  @keyframes rlcr-glow { 50% { filter: drop-shadow(0 0 22px rgba(255,255,255,.45)); } }
  .rlcr-top { display: flex; align-items: center; gap: 18px; padding: 52px 56px 18px; }
  .rlcr-title { font-size: 44px; font-weight: 700; letter-spacing: .02em; text-transform: uppercase; color: var(--rk-red); line-height: 1; }
  .rlcr-season { padding: 6px 12px; background: var(--rk-panel2); font-size: 13px; letter-spacing: .14em; text-transform: uppercase; color: var(--rk-dim); clip-path: polygon(0 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
  .rlcr-me { margin-left: auto; display: flex; align-items: center; gap: 12px; padding: 6px 14px 6px 6px; background: var(--rk-panel); border: 1px solid var(--rk-rule); }
  .rlcr-me img, .rlcr-me .rlcr-noimg { width: 40px; height: 40px; object-fit: cover; background: #0c0f14; }
  .rlcr-me b { font-size: 18px; letter-spacing: .02em; }
  .rlcr-me small { display: block; color: var(--rk-dim); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
  .rlcr-btn { font: inherit; font-size: 14px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #fff; background: var(--rk-panel2);
    border: 1px solid var(--rk-rule); padding: 11px 18px; cursor: pointer; transition: background .12s, transform .12s; }
  .rlcr-btn:hover { background: #313a4d; }
  .rlcr-btn.primary { background: var(--rk-red); border-color: transparent; }
  .rlcr-btn.primary:hover { background: #ff4552; transform: translateY(-1px); }
  .rlcr-btn[disabled] { opacity: .45; cursor: default; transform: none; }
  .rlcr-body { flex: 1; overflow: auto; padding: 4px 56px 40px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(320px, .95fr); gap: 18px; align-content: start; }
  .rlcr-list { background: linear-gradient(180deg, var(--rk-panel2), var(--rk-panel)); border: 1px solid var(--rk-rule); display: flex; flex-direction: column; align-items: center;
    padding: 20px 20px 22px; text-align: center; animation: rlcr-rise .3s ease-out both; position: relative; overflow: hidden; }
  .rlcr-list:nth-child(2) { animation-delay: .05s; } .rlcr-list:nth-child(3) { animation-delay: .1s; }
  .rlcr-list::before { content: ""; position: absolute; inset: 0 0 auto; height: 3px; background: var(--rk-red); }
  .rlcr-mode { align-self: stretch; display: flex; justify-content: space-between; align-items: baseline; text-transform: uppercase; }
  .rlcr-mode b { font-size: 24px; letter-spacing: .04em; } .rlcr-mode span { color: var(--rk-dim); font-size: 15px; letter-spacing: .12em; }
  .rlcr-list .rlcr-emblem { margin: 14px 0 6px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.45)); }
  .rlcr-rank { font-size: 22px; font-weight: 700; letter-spacing: .02em; text-transform: uppercase; min-height: 28px; }
  .rlcr-div { color: var(--rk-dim); font-size: 14px; letter-spacing: .14em; text-transform: uppercase; margin-top: 2px; min-height: 18px; }
  .rlcr-bar { align-self: stretch; height: 8px; background: rgba(255,255,255,.07); margin: 16px 0 6px; position: relative; }
  .rlcr-bar i { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, var(--rk-red), #ff7a85); }
  .rlcr-barlbl { align-self: stretch; display: flex; justify-content: space-between; color: var(--rk-dim); font-size: 12px; letter-spacing: .06em; text-transform: uppercase; }
  .rlcr-dots { display: flex; gap: 6px; margin: 16px 0 6px; } .rlcr-dots i { width: 14px; height: 14px; background: rgba(255,255,255,.1); transform: skewX(-12deg); }
  .rlcr-dots i.w { background: var(--rk-win); } .rlcr-dots i.l { background: var(--rk-loss); }
  .rlcr-stats { align-self: stretch; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 14px 0 16px; }
  .rlcr-stats div { background: rgba(0,0,0,.22); padding: 8px 4px; } .rlcr-stats b { display: block; font-size: 20px; } .rlcr-stats small { color: var(--rk-dim); font-size: 11px; letter-spacing: .12em; text-transform: uppercase; }
  .rlcr-streak { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; margin-top: 8px; min-height: 16px; }
  .rlcr-streak.w { color: var(--rk-win); } .rlcr-streak.l { color: var(--rk-loss); }
  .rlcr-list .rlcr-btn.primary { align-self: stretch; margin-top: auto; font-size: 18px; padding: 15px; }
  .rlcr-duo { align-self: stretch; display: flex; align-items: center; gap: 8px; margin: 0 0 10px; color: var(--rk-dim); font-size: 12px; letter-spacing: .1em; text-transform: uppercase; }
  .rlcr-duo select { flex: 1; min-width: 0; font: inherit; font-size: 14px; letter-spacing: .02em; text-transform: none; color: #fff; background: rgba(0,0,0,.28); border: 1px solid var(--rk-rule); padding: 8px 10px; }
  .rlcr-duo select:focus { outline: none; border-color: var(--rk-red); }
  .rlcr-duo.on select { border-color: var(--rk-win); }
  .rlcr-p.partner b::after { content: "DUO"; margin-left: 8px; padding: 1px 6px; font-size: 10px; letter-spacing: .12em; background: var(--rk-win); color: #08140d; vertical-align: 2px; }
  .rlcr-p.pro b::after { content: "PRO"; margin-left: 8px; padding: 1px 6px; font-size: 10px; letter-spacing: .12em; background: linear-gradient(90deg, #ffd760, #ff9f2e); color: #241a00; vertical-align: 2px; }
  .rlcr-hist { grid-row: span 2; background: var(--rk-panel); border: 1px solid var(--rk-rule); padding: 18px 18px 8px; animation: rlcr-rise .3s .12s ease-out both; min-height: 0; }
  .rlcr-hist h3 { margin: 0 0 12px; font-size: 18px; letter-spacing: .08em; text-transform: uppercase; color: var(--rk-red); }
  .rlcr-row { display: grid; grid-template-columns: 30px 1fr auto; gap: 10px; align-items: center; padding: 9px 0; border-top: 1px solid var(--rk-rule); }
  .rlcr-row .wl { width: 30px; height: 30px; display: grid; place-items: center; font-weight: 700; font-size: 15px; }
  .rlcr-row .wl.w { background: rgba(61,220,132,.16); color: var(--rk-win); } .rlcr-row .wl.l { background: rgba(255,90,100,.16); color: var(--rk-loss); }
  .rlcr-row b { font-size: 15px; } .rlcr-row small { display: block; color: var(--rk-dim); font-size: 12px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
  .rlcr-row .d { text-align: right; font-weight: 700; font-size: 15px; } .rlcr-row .d.w { color: var(--rk-win); } .rlcr-row .d.l { color: var(--rk-loss); }
  .rlcr-row .d small { color: var(--rk-dim); font-weight: 400; }
  .rlcr-empty { color: var(--rk-dim); font-size: 14px; line-height: 1.5; padding: 6px 0 14px; }
  .rlcr-note { grid-column: 1 / 4; color: var(--rk-dim); font-size: 13px; line-height: 1.5; padding: 2px 2px 0; }
  .rlcr-hubstatus { margin: 0 56px 10px; padding: 12px 16px; background: rgba(240,49,63,.12); border-left: 4px solid var(--rk-red); font-size: 14px; }
  .rlcr-modal { position: fixed; inset: 0; z-index: 66; display: grid; place-items: center; background: rgba(5,7,11,.72); backdrop-filter: blur(4px); animation: rlcr-fade .15s ease-out; }
  .rlcr-box { width: min(760px, calc(100vw - 60px)); background: linear-gradient(180deg, var(--rk-panel2), var(--rk-panel)); border: 1px solid var(--rk-rule);
    box-shadow: 0 30px 80px rgba(0,0,0,.55); animation: rlcr-rise .22s ease-out; text-align: center; padding: 30px 34px 28px; position: relative; }
  .rlcr-box::before { content: ""; position: absolute; inset: 0 0 auto; height: 4px; background: var(--rk-red); }
  .rlcr-box h2 { margin: 0; font-size: 34px; letter-spacing: .04em; text-transform: uppercase; }
  .rlcr-box p { color: var(--rk-dim); margin: 8px 0 0; font-size: 15px; line-height: 1.45; }
  .rlcr-ring { width: 86px; height: 86px; margin: 22px auto 10px; border-radius: 50%; border: 6px solid rgba(255,255,255,.08); border-top-color: var(--rk-red); animation: rlcr-spin .9s linear infinite; }
  .rlcr-time { font-size: 28px; font-weight: 700; letter-spacing: .06em; }
  .rlcr-actions { display: flex; gap: 10px; justify-content: center; margin-top: 22px; }
  .rlcr-teams { display: grid; grid-template-columns: 1fr auto 1fr; gap: 16px; align-items: center; margin-top: 22px; text-align: left; }
  .rlcr-team { display: grid; gap: 8px; } .rlcr-team h4 { margin: 0 0 2px; font-size: 14px; letter-spacing: .16em; text-transform: uppercase; }
  .rlcr-team.blue h4 { color: var(--rk-blue); } .rlcr-team.orange h4 { color: var(--rk-orange); text-align: right; }
  .rlcr-p { display: flex; align-items: center; gap: 10px; padding: 8px 10px; background: rgba(0,0,0,.25); border-left: 4px solid var(--rk-blue); animation: rlcr-rise .25s ease-out both; }
  .rlcr-team.orange .rlcr-p { border-left: 0; border-right: 4px solid var(--rk-orange); flex-direction: row-reverse; text-align: right; }
  .rlcr-p b { font-size: 16px; } .rlcr-p small { display: block; color: var(--rk-dim); font-size: 12px; } .rlcr-p.me b { color: #ffd760; }
  .rlcr-vs { font-size: 26px; font-weight: 700; color: var(--rk-dim); }
  .rlcr-result h2 { font-size: 64px; line-height: 1; } .rlcr-result h2.w { color: var(--rk-win); } .rlcr-result h2.l { color: var(--rk-loss); }
  .rlcr-score { font-size: 30px; font-weight: 700; margin-top: 8px; letter-spacing: .06em; } .rlcr-score small { color: var(--rk-dim); font-size: 15px; margin-left: 8px; }
  .rlcr-res { display: flex; align-items: center; justify-content: center; gap: 24px; margin-top: 18px; }
  .rlcr-res .rlcr-emblem { animation: rlcr-pop .55s ease-out both; }
  .rlcr-res .big .rlcr-emblem { animation: rlcr-pop .7s ease-out both, rlcr-glow 1.8s 0.7s ease-in-out 2; }
  .rlcr-res .r { text-align: left; } .rlcr-res .r b { display: block; font-size: 26px; text-transform: uppercase; } .rlcr-res .r span { color: var(--rk-dim); font-size: 14px; letter-spacing: .08em; text-transform: uppercase; }
  .rlcr-delta { font-size: 34px; font-weight: 700; } .rlcr-delta.w { color: var(--rk-win); } .rlcr-delta.l { color: var(--rk-loss); }
  .rlcr-banner { display: inline-block; margin-top: 16px; padding: 7px 16px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; background: var(--rk-red); animation: rlcr-pop .5s .25s ease-out both; }
  .rlcr-banner.down { background: #4b5361; }
  .rlcr-line { display: flex; justify-content: center; gap: 18px; margin-top: 18px; color: var(--rk-dim); font-size: 14px; letter-spacing: .06em; text-transform: uppercase; }
  .rlcr-line b { color: #fff; font-size: 18px; margin-left: 4px; }
  .rlcr-mvp { margin-top: 10px; color: #ffd760; font-size: 14px; letter-spacing: .16em; text-transform: uppercase; }
  .rlcr-name { display: flex; gap: 8px; justify-content: center; margin-top: 16px; }
  .rlcr-name input { font: inherit; font-size: 18px; padding: 10px 12px; width: 280px; color: #fff; background: rgba(0,0,0,.3); border: 1px solid var(--rk-rule); }
  .pm-tiles.rlcr-four { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
  .pm-tile.rlcr-tile { position: relative; overflow: hidden; }
  .pm-tile.rlcr-tile .rlcr-tile-art { position: absolute; right: 6%; bottom: 8%; width: 58%; max-width: 300px; display: grid; place-items: center; pointer-events: none; }
  .pm-tile.rlcr-tile .rlcr-tile-art .rlcr-emblem { width: 100%; height: auto; margin: 0 !important; filter: drop-shadow(0 18px 30px rgba(0,0,0,.5)); }
  .pm-tile.rlcr-tile .rlcr-tile-art .rlcr-emblem + .rlcr-emblem { position: absolute; width: 46%; left: -18%; bottom: -4%; opacity: .9; }
  .nav button[data-rlcr-nav] { }

  /* Ranked match screen (replaces the Hub's loading screen for ranked matches only) */
  .match-lock.rlcr-ml { font-family: "Bahnschrift", "Segoe UI", sans-serif; color: #fff; position: relative; overflow: hidden;
    background: radial-gradient(900px 620px at 8% 55%, rgba(47,123,255,.26), transparent 62%), radial-gradient(900px 620px at 92% 55%, rgba(255,138,42,.22), transparent 62%),
      repeating-linear-gradient(115deg, rgba(255,255,255,.018) 0 2px, transparent 2px 22px), #0d1118; }
  .rlcr-ml-mark { position: absolute; left: 50%; top: 50%; width: 760px; transform: translate(-50%, -54%); opacity: .05; pointer-events: none; filter: grayscale(.3); }
  .rlcr-ml-mark .rlcr-emblem { width: 100% !important; height: auto !important; margin: 0 !important; }
  .rlcr-ml-card { position: relative; width: min(1260px, 94vw); text-align: center; animation: rlcr-fade .25s ease-out; }
  .rlcr-ml-top { display: flex; justify-content: center; align-items: center; gap: 12px; }
  .rlcr-ml-badge { display: inline-flex; align-items: center; gap: 9px; padding: 6px 16px; background: rgba(255,255,255,.08); font-size: 14px; font-weight: 700; letter-spacing: .26em; text-transform: uppercase; color: #c3cbd8; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
  .rlcr-ml-badge i { width: 9px; height: 9px; border-radius: 50%; background: #fff; animation: rlcr-blink 1s ease-in-out infinite; }
  @keyframes rlcr-blink { 50% { opacity: .25; } }
  .rlcr-ml.live .rlcr-ml-badge { background: #d6203a; color: #fff; }
  .rlcr-ml.err .rlcr-ml-badge { background: rgba(255,90,100,.2); color: #ff8a92; }
  .rlcr-ml-season { font-size: 13px; letter-spacing: .2em; text-transform: uppercase; color: var(--rk-dim, #9aa4b4); }
  .rlcr-ml-title { margin-top: 14px; font-size: clamp(44px, 7vh, 84px); font-weight: 700; line-height: .95; letter-spacing: .02em; text-transform: uppercase; font-style: italic; }
  .rlcr-ml-title em { font-style: inherit; color: #f0313f; margin-right: .22em; }
  .rlcr-ml-sub { margin-top: 10px; font-size: clamp(14px, 1.9vh, 20px); letter-spacing: .22em; text-transform: uppercase; color: #9aa4b4; }
  .rlcr-ml-teams { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: clamp(14px, 2vw, 34px); margin: clamp(22px, 4vh, 46px) 0 clamp(16px, 3vh, 30px); }
  .rlcr-ml-team { display: grid; gap: 10px; }
  .rlcr-ml-team h3 { margin: 0 0 2px; font-size: 15px; letter-spacing: .3em; text-transform: uppercase; text-align: left; color: #5d9bff; }
  .rlcr-ml-team.orange h3 { text-align: right; color: #ffa257; }
  .rlcr-mlp { display: flex; align-items: center; gap: 16px; min-height: clamp(70px, 9vh, 92px); padding: 6px 22px 6px 12px; text-align: left; position: relative;
    background: linear-gradient(90deg, rgba(47,123,255,.42), rgba(47,123,255,.10) 70%, rgba(47,123,255,.04)); clip-path: polygon(0 0, 100% 0, calc(100% - 18px) 100%, 0 100%);
    animation: rlcr-slide-l .35s ease-out both; }
  .rlcr-mlp::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; background: #2f7bff; }
  .rlcr-ml-team.orange .rlcr-mlp { flex-direction: row-reverse; text-align: right; padding: 6px 12px 6px 22px; clip-path: polygon(0 0, 100% 0, 100% 100%, 18px 100%);
    background: linear-gradient(270deg, rgba(255,138,42,.40), rgba(255,138,42,.10) 70%, rgba(255,138,42,.04)); animation-name: rlcr-slide-r; }
  .rlcr-ml-team.orange .rlcr-mlp::before { left: auto; right: 0; background: #ff8a2a; }
  @keyframes rlcr-slide-l { from { opacity: 0; transform: translateX(-28px); } }
  @keyframes rlcr-slide-r { from { opacity: 0; transform: translateX(28px); } }
  .rlcr-mlp .em { flex: none; width: 76px; display: grid; place-items: center; }
  .rlcr-mlp .em .rlcr-emblem { filter: drop-shadow(0 6px 12px rgba(0,0,0,.5)); }
  .rlcr-mlp .tx { min-width: 0; flex: 1; }
  .rlcr-mlp b { display: block; font-size: clamp(18px, 2.4vh, 26px); letter-spacing: .01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rlcr-mlp small { display: block; margin-top: 3px; font-size: clamp(12px, 1.5vh, 15px); letter-spacing: .12em; text-transform: uppercase; color: #c3cbd8; }
  .rlcr-mlp small span { color: #8d97a8; margin-left: 6px; }
  .rlcr-mlp.me b { color: #ffd760; }
  .rlcr-tag { display: inline-block; margin-left: 8px; padding: 2px 7px; font-size: 11px; font-weight: 700; letter-spacing: .14em; vertical-align: 4px; font-style: normal; }
  .rlcr-ml-team.orange .rlcr-tag { margin: 0 8px 0 0; }
  .rlcr-tag.you { background: #ffd760; color: #241a00; } .rlcr-tag.duo { background: #3ddc84; color: #08140d; }
  .rlcr-tag.pro { background: linear-gradient(90deg, #ffd760, #ff9f2e); color: #241a00; }
  .rlcr-mlp.pro { box-shadow: inset 0 0 0 1px rgba(255, 196, 80, .55); }
  .rlcr-ml-vs { width: clamp(64px, 8vh, 88px); height: clamp(64px, 8vh, 88px); display: grid; place-items: center; font-size: clamp(24px, 3.4vh, 34px); font-weight: 700; font-style: italic;
    background: #161c27; border: 2px solid rgba(255,255,255,.14); transform: rotate(45deg); box-shadow: 0 0 40px rgba(0,0,0,.5); }
  .rlcr-ml-vs span { transform: rotate(-45deg); }
  .rlcr-ml-stake { display: inline-flex; align-items: center; gap: 14px; padding: 8px 22px 8px 12px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); margin-bottom: clamp(14px, 2.4vh, 24px); }
  .rlcr-ml-stake .rlcr-emblem { filter: drop-shadow(0 4px 8px rgba(0,0,0,.45)); }
  .rlcr-ml-stake div { text-align: left; } .rlcr-ml-stake small { display: block; font-size: 12px; letter-spacing: .2em; text-transform: uppercase; color: #9aa4b4; }
  .rlcr-ml-stake b { font-size: 18px; letter-spacing: .04em; text-transform: uppercase; }
  .rlcr-ml .ml-load { margin: 0 auto; max-width: 980px; }
  .rlcr-ml .ml-load-track { height: clamp(16px, 2.2vh, 24px); border-radius: 0; background: rgba(255,255,255,.07); box-shadow: none; transform: skewX(-18deg); }
  .rlcr-ml .ml-load-fill { border-radius: 0; background: linear-gradient(90deg, #2f7bff, #f0313f 55%, #ff8a2a); }
  .rlcr-ml .ml-load-row { color: #fff; font-size: clamp(13px, 1.7vh, 18px); }
  .rlcr-ml .ml-load-pct { color: #c3cbd8; }
  .rlcr-ml .ml-phase { max-width: 980px; margin: clamp(10px, 2vh, 18px) auto; background: rgba(255,255,255,.05); border-radius: 0; border-left-color: #f0313f; }
  .rlcr-ml .ml-phase .pulse { background: #f0313f; }
  .rlcr-ml-live { margin: 6px auto clamp(12px, 2vh, 20px); font-size: clamp(16px, 2.2vh, 22px); font-weight: 700; letter-spacing: .04em; }
  .rlcr-ml-live span { display: block; margin-top: 4px; font-size: 14px; font-weight: 400; color: #9aa4b4; letter-spacing: .02em; }
  .rlcr-ml .ml-actions .btn { border-radius: 0; }
  .rlcr-ml .ml-foot { color: #7f8a9b; margin-top: 14px; font-size: 12px; }
  `;

  // ---------- state ----------
  let view = null;
  let open = false;
  let from = 'menu';
  let flow = null; // { phase: 'search'|'found'|'starting', list, t0, until, error }
  let resultShown = null;
  let editingName = false;
  let lastHtml = '';
  let scheduled = false;
  let timer = null;
  let busy = false;

  const root = document.createElement('div');
  root.className = 'rlcr-root';
  root.id = 'rlcr-root';
  document.body.appendChild(root);
  const style = document.createElement('style');
  style.id = 'rlcr-style';
  style.textContent = css;
  document.head.appendChild(style);

  // ---------- pieces ----------
  function listCard(l) {
    const placing = l.placing;
    const r = l.rank;
    const [g, lvl] = placing ? ['unranked', 0] : [r.group, r.level];
    const dots = placing ? (() => {
      const mine = (view.history || []).filter(h => h.list === l.key && h.placing !== false).slice(0, l.placed).reverse();
      let html = '';
      for (let i = 0; i < l.placements; i++) html += `<i class="${mine[i] ? (mine[i].won ? 'w' : 'l') : ''}"></i>`;
      return `<div class="rlcr-dots">${html}</div><div class="rlcr-barlbl"><span>Placement matches</span><span>${l.placed} / ${l.placements}</span></div>`;
    })() : `<div class="rlcr-bar"><i style="width:${Math.round((r.progress || 0) * 100)}%"></i></div>
      <div class="rlcr-barlbl"><span>${r.ssl ? 'Top rank' : 'Division ' + ROMAN[r.div - 1]}</span><span>${l.next ? 'Next: ' + esc(l.next) : ''}</span></div>`;
    const streak = l.streak >= 2 ? `<div class="rlcr-streak w">${l.streak} win streak</div>` : l.streak <= -2 ? `<div class="rlcr-streak l">${-l.streak} loss streak</div>` : '<div class="rlcr-streak"></div>';
    return `<div class="rlcr-list">
      <div class="rlcr-mode"><b>${esc(l.name)}</b><span>${esc(l.mode)}</span></div>
      ${emblem(g, lvl, 150)}
      <div class="rlcr-rank">${placing ? 'Unranked' : esc(r.name)}</div>
      <div class="rlcr-div">${placing ? (l.placed ? 'Placements in progress' : 'Play 10 placement matches') : r.ssl ? 'MMR ' + l.mmr : 'Division ' + ROMAN[r.div - 1] + ' · MMR ' + l.mmr}</div>
      ${dots}${streak}
      <div class="rlcr-stats"><div><b>${l.wins}</b><small>Wins</small></div><div><b>${l.losses}</b><small>Losses</small></div><div><b>${l.played ? Math.round(l.wins / l.played * 100) + '%' : '-'}</b><small>Win rate</small></div></div>
      ${duoHtml(l)}
      <button class="rlcr-btn primary" data-rlcr="play" data-list="${l.key}" ${busy || flow ? 'disabled' : ''}>${duo[l.key] != null && partnerOf(duo[l.key]) ? 'Queue with ' + esc(partnerOf(duo[l.key]).name) : 'Play ' + esc(l.mode)}</button>
    </div>`;
  }
  // Duo: people from your career you can queue with (team-mates, and pros you get on with).
  const duo = {};
  document.addEventListener('rlcs-career', () => { for (const k of Object.keys(duo)) delete duo[k]; }); // team-mates of the last career
  const partnerOf = id => (view.partners || []).find(p => p.id === id) || null;
  function duoHtml(l) {
    if (l.key < 2) return '<div class="rlcr-duo" style="visibility:hidden"><select disabled><option>Solo</option></select></div>';
    const list = view.partners || [];
    if (!list.length) return `<div class="rlcr-duo"><select disabled title="Open Ranked from a career to queue with your team-mates"><option>Solo queue</option></select></div>`;
    const cur = duo[l.key] != null && partnerOf(duo[l.key]) ? duo[l.key] : '';
    const opts = ['<option value="">Solo queue</option>'].concat(list.map(p => `<option value="${p.id}"${p.id === cur ? ' selected' : ''}>Duo with ${esc(p.name)} · ${esc(p.mate ? 'teammate' : p.rank)}${p.wait ? ' (busy)' : ''}</option>`));
    return `<div class="rlcr-duo${cur !== '' ? ' on' : ''}"><select data-rlcr-duo="${l.key}">${opts.join('')}</select></div>`;
  }

  function historyBox() {
    const rows = (view.history || []).slice(0, 12).map(h => {
      const opp = (h.opps || []).map(o => o.name + (o.pro ? ' (pro)' : '')).join(', ');
      const what = h.placing ? 'Placement ' + h.placed + '/10' : (h.rank || '');
      return `<div class="rlcr-row"><div class="wl ${h.won ? 'w' : 'l'}">${h.won ? 'W' : 'L'}</div>
        <div><b>${esc(MODE_NAME[h.list] || h.mode)} · ${h.us}-${h.them}${h.ot ? ' OT' : ''}</b><small>${h.partner ? 'with ' + esc(h.partner.name) + ' · ' : ''}vs ${esc(opp)}</small></div>
        <div class="d ${h.delta >= 0 ? 'w' : 'l'}">${h.delta >= 0 ? '+' : ''}${h.delta}<small>${esc(what)}</small></div></div>`;
    }).join('');
    return `<div class="rlcr-hist"><h3>Recent matches</h3>${rows || '<div class="rlcr-empty">No ranked matches yet. Pick a playlist and play your first placement match.</div>'}</div>`;
  }

  function hubStatus() {
    const bar = document.getElementById('statusbar');
    if (!bar || /hidden/.test(bar.className)) return '';
    const text = bar.querySelector('span')?.textContent || '';
    return text ? `<div class="rlcr-hubstatus">${esc(text)}</div>` : '';
  }

  function pageHtml() {
    const v = view;
    const st = rankedState();
    const backs = [];
    if (st) {
      if (v.careerSave) backs.push(`<button class="rlcr-btn" data-rlcr="career">Back to career</button>`);
      backs.push(`<button class="rlcr-btn" data-rlcr="menu">Main menu</button>`);
    } else backs.push(`<button class="rlcr-btn" data-rlcr="close">${from === 'career' ? 'Back to career' : 'Back'}</button>`);
    const photo = v.photo ? `<img src="${esc(v.photo)}" alt="">` : '<div class="rlcr-noimg"></div>';
    return `<div class="rlcr-page">
      <div class="rlcr-top"><div class="rlcr-title">Ranked</div><div class="rlcr-season">Season ${esc(v.season || 1)} · Offline</div>
        <div class="rlcr-me" title="Change your ranked name" data-rlcr="name">${photo}<div><b>${esc(v.name || 'Player')}</b><small>Your ranked name</small></div></div>
        ${backs.join('')}</div>
      ${hubStatus()}
      <div class="rlcr-body">${v.lists.map(listCard).join('')}${historyBox()}
        <div class="rlcr-note">Ranked is offline and played against the Hub's bots: your team-mates and opponents are bots rated from your MMR, and they get tougher as you climb. In 2v2 and 3v3 you can queue with someone from your career; they play as a bot at their own level, and matchmaking looks at your whole party. One game per match, five minutes, overtime if tied. Nothing here touches your real Rocket League rank.${inCareer() ? ' Playing ranked leaves your career for now (it is saved); "Back to career" brings you straight back.' : ''}</div>
      </div></div>`;
  }

  function teamRows(list, me) {
    const p = view.pending;
    if (!p) return '';
    const mine = [{ name: view.name || 'You', rank: me, me: true }].concat(p.mates || []);
    const row = (x, i) => { const [g, l] = groupOfName(x.rank); return `<div class="rlcr-p${x.me ? ' me' : ''}${x.partner ? ' partner' : ''}${x.pro ? ' pro' : ''}" style="animation-delay:${i * 0.08}s">${emblem(g, l, 34)}<div><b>${esc(x.name)}</b><small>${esc(x.rank || 'Unranked')}</small></div></div>`; };
    return `<div class="rlcr-teams"><div class="rlcr-team blue"><h4>Blue</h4>${mine.map(row).join('')}</div><div class="rlcr-vs">VS</div>
      <div class="rlcr-team orange"><h4>Orange</h4>${(p.opps || []).map((x, i) => row(x, i + 1)).join('')}</div></div>`;
  }

  function flowHtml() {
    if (!flow) return '';
    const l = view.lists.find(x => x.key === flow.list) || {};
    if (flow.error) {
      return `<div class="rlcr-modal"><div class="rlcr-box"><h2>${flow.declined ? 'Not right now' : 'Could not start'}</h2><p>${esc(flow.error)}</p>${flow.declined ? '<p class="rlcr-sub">Pick someone else, or queue solo.</p>' : ''}
        <div class="rlcr-actions"><button class="rlcr-btn primary" data-rlcr="flow-close">OK</button></div></div></div>`;
    }
    if (flow.phase === 'search') {
      const secs = Math.floor((Date.now() - flow.t0) / 1000);
      return `<div class="rlcr-modal"><div class="rlcr-box"><h2>Searching</h2><p>Ranked ${esc(l.name || '')} · ${esc(l.mode || '')}</p>
        <div class="rlcr-ring"></div><div class="rlcr-time" data-rlcr-time>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</div>
        <div class="rlcr-actions"><button class="rlcr-btn" data-rlcr="flow-cancel">Cancel</button></div></div></div>`;
    }
    const me = l.placing ? 'Unranked' : (l.rank && l.rank.name);
    return `<div class="rlcr-modal"><div class="rlcr-box"><h2>Match found</h2><p>Ranked ${esc(l.name || '')} · ${esc(l.mode || '')} · ${flow.phase === 'starting' ? 'starting the match…' : 'get ready'}</p>
      ${teamRows(flow.list, me)}
      <div class="rlcr-actions">${flow.phase === 'starting' ? '<div class="rlcr-ring" style="width:40px;height:40px;margin:0;border-width:4px"></div>' : ''}</div></div></div>`;
  }

  // The Hub's match screen, redrawn for a ranked match: playlist, both teams with their ranks, what you are playing for.
  // The Hub's own progress bar, status line and Cancel buttons are kept as they are.
  function rankedMatchHtml() {
    const st = rankedState();
    const p = view && view.pending;
    if (!st || !p || st.pendingMatch == null) return null;
    const fx = (st.fixtures || []).find(x => x.id === st.pendingMatch);
    if (!fx) return null;
    const s = snap() || {};
    const status = s.matchStatus || { phase: 'launching', msg: 'Getting the match ready...' };
    const err = status.phase === 'error', live = status.phase === 'inmatch';
    const l = (view.lists || []).find(x => x.key === p.list) || {};
    const myRank = l.placing ? 'Unranked' : (l.rank && (l.rank.ssl ? l.rank.name : l.rank.name + ' Div ' + ROMAN[(l.rank.div || 1) - 1])) || 'Unranked';
    const split = rank => { const r = String(rank || 'Unranked'); const m = / Div (\w+)$/.exec(r); return [m ? r.slice(0, m.index) : r, m ? 'Div ' + m[1] : '']; };
    const card = (x, i, side) => {
      const [g, lv] = groupOfName(x.rank);
      const [tier, div] = split(x.rank);
      const tags = (x.me ? '<i class="rlcr-tag you">YOU</i>' : '') + (x.partner ? '<i class="rlcr-tag duo">DUO</i>' : '') + (x.pro ? '<i class="rlcr-tag pro">PRO</i>' : '');
      const name = side === 'orange' ? tags + esc(x.name) : esc(x.name) + tags;
      return `<div class="rlcr-mlp${x.me ? ' me' : ''}${x.pro ? ' pro' : ''}" style="animation-delay:${0.08 + i * 0.09}s"><div class="em">${emblem(g, lv, 50)}</div>
        <div class="tx"><b>${name}</b><small>${esc(tier)}${div ? '<span>' + esc(div) + '</span>' : ''}</small></div></div>`;
    };
    const blue = [{ name: view.name || 'You', rank: myRank, me: true }].concat(p.mates || []);
    const orange = p.opps || [];
    const stake = l.placing
      ? `${emblem('unranked', 0, 34)}<div><small>Placement match</small><b>${Math.min((l.placed || 0) + 1, l.placements || 10)} of ${l.placements || 10}</b></div>`
      : (() => { const r = l.rank || {}; return `${emblem(r.group, r.level, 34)}<div><small>Playing for</small><b>${esc(r.name || '')}${r.ssl ? '' : ' · Division ' + ROMAN[(r.div || 1) - 1]} · MMR ${l.mmr}</b></div>`; })();
    const [mg, ml] = l.placing ? ['unranked', 0] : [(l.rank || {}).group, (l.rank || {}).level];
    const bar = live ? '' : (typeof loadBarHtml === 'function' ? loadBarHtml(status, err) : '');
    const phase = live
      ? '<div class="rlcr-ml-live">Being played in Rocket League right now.<span>The result and your MMR come back here the moment it ends.</span></div>'
      : `<div class="ml-phase${err ? ' err' : ''}"><span class="pulse"></span><span>${esc(status.msg || '')}</span></div>`;
    const exit = typeof matchExitHtml === 'function' ? matchExitHtml() : '<div class="ml-actions"><button class="btn danger" data-action="cancel-play">Cancel match</button></div>';
    let note = '';
    try { note = (typeof matchExitIntent !== 'undefined' && matchExitIntent) ? '' : '<div class="ml-foot">An unfinished match does not count for your rank.</div>'; } catch (e) { note = ''; }
    return `<div class="match-lock rlcr-ml${live ? ' live' : ''}${err ? ' err' : ''}">
      <div class="rlcr-ml-mark">${emblem(mg, ml, 400, 'mark')}</div>
      <div class="rlcr-ml-card">
        <div class="rlcr-ml-top"><span class="rlcr-ml-badge">${live ? '<i></i>Live' : err ? 'Stopped' : 'Loading'}</span><span class="rlcr-ml-season">Competitive · Season ${esc(view.season || 1)}</span></div>
        <div class="rlcr-ml-title"><em>Ranked</em>${esc(l.name || MODE_NAME[p.list] || '')}</div>
        <div class="rlcr-ml-sub">${esc(l.mode || '')} · One game · Five minutes</div>
        <div class="rlcr-ml-teams">
          <div class="rlcr-ml-team blue"><h3>Blue</h3>${blue.map((x, i) => card(x, i, 'blue')).join('')}</div>
          <div class="rlcr-ml-vs"><span>VS</span></div>
          <div class="rlcr-ml-team orange"><h3>Orange</h3>${orange.map((x, i) => card(x, i, 'orange')).join('')}</div>
        </div>
        <div class="rlcr-ml-stake">${stake}</div>
        ${bar}${phase}${exit}${note}
      </div></div>`;
  }

  function resultHtml() {
    const h = view && view.last;
    if (!h || h.seen) return '';
    const banner = h.change === 'placed' ? '<div class="rlcr-banner">Placed</div>' : h.change === 'up' ? '<div class="rlcr-banner">Rank up</div>'
      : h.change === 'down' ? '<div class="rlcr-banner down">Rank down</div>' : h.change === 'div-up' ? '<div class="rlcr-banner">Division up</div>'
        : h.change === 'div-down' ? '<div class="rlcr-banner down">Division down</div>' : '';
    const big = h.change === 'placed' || h.change === 'up';
    const emb = h.placing ? emblem('unranked', 0, 110) : emblem(h.group, h.level, big ? 130 : 110);
    const rankText = h.placing ? `<b>Placement ${h.placed} / 10</b><span>Rank shows after ten matches</span>` : `<b>${esc(h.rank)}</b><span>MMR ${h.mmr}</span>`;
    const me = h.me || {};
    return `<div class="rlcr-modal"><div class="rlcr-box rlcr-result"><h2 class="${h.won ? 'w' : 'l'}">${h.won ? 'Victory' : 'Defeat'}</h2>
      <div class="rlcr-score">${h.us} - ${h.them}<small>${esc(MODE_NAME[h.list] || '')} ${esc(h.mode || '')}${h.ot ? ' · overtime' : ''}${h.forfeit ? ' · they forfeited' : ''}</small></div>
      <div class="rlcr-res"><div class="${big ? 'big' : ''}">${emb}</div><div class="r">${rankText}</div><div class="rlcr-delta ${h.delta >= 0 ? 'w' : 'l'}">${h.delta >= 0 ? '+' : ''}${h.delta}</div></div>
      ${banner}
      <div class="rlcr-line"><span>Goals<b>${me.goals || 0}</b></span><span>Assists<b>${me.assists || 0}</b></span><span>Saves<b>${me.saves || 0}</b></span><span>Shots<b>${me.shots || 0}</b></span><span>Score<b>${me.score || 0}</b></span></div>
      ${h.mvp ? `<div class="rlcr-mvp">MVP · ${esc(h.mvp)}</div>` : ''}
      <div class="rlcr-actions"><button class="rlcr-btn primary" data-rlcr="again" data-list="${h.list}">Play again</button><button class="rlcr-btn" data-rlcr="seen">Continue</button></div></div></div>`;
  }

  function nameHtml() {
    if (!editingName) return '';
    return `<div class="rlcr-modal"><div class="rlcr-box"><h2>Ranked name</h2><p>The name your car shows in ranked matches. Starting from a career uses your career player's name.</p>
      <div class="rlcr-name"><input data-rlcr-name maxlength="24" value="${esc(view.name || '')}"><button class="rlcr-btn primary" data-rlcr="name-save">Save</button><button class="rlcr-btn" data-rlcr="name-cancel">Cancel</button></div></div></div>`;
  }

  // ---------- the Hub's own screens ----------
  function syncMenuTile() {
    const tiles = document.querySelector('.pm-tiles');
    const kick = tiles && tiles.querySelector('[data-action="pre-kickoff"]');
    let tile = tiles && tiles.querySelector('.rlcr-tile');
    if (!kick) return;
    if (!tile) {
      tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'pm-tile rlcr-tile';
      tile.dataset.rlcrTile = '1';
      tile.innerHTML = `<span class="pm-art" aria-hidden="true"></span><span class="rlcr-tile-art">${emblem('champion', 2, 200, 'tile')}${emblem('gold', 3, 120, 'tile')}</span>
        <span class="pm-text"><span class="pm-title">Ranked</span><span class="pm-desc">1v1, 2v2 and 3v3. Placements, ranks and MMR, offline against bots that get tougher as you climb</span></span>`;
      kick.after(tile);
    }
    tiles.classList.add('rlcr-four');
  }

  function syncNav() {
    const nav = document.querySelector('#app .navrow .nav') || document.querySelector('#app .nav');
    let btn = nav?.querySelector('button[data-rlcr-nav]');
    if (!inCareer() || !nav) { btn?.remove(); return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.rlcrNav = '1';
      btn.textContent = 'Ranked';
      btn.title = 'Ranked: offline 1v1, 2v2 and 3v3';
      const after = nav.querySelector('[data-rlcs-nav]') || nav.querySelector('[data-tab="socials"]');
      if (after) after.after(btn); else nav.append(btn);
    }
  }

  // ---------- painting ----------
  function paint() {
    try { syncMenuTile(); syncNav(); } catch (e) { /* Hub between screens */ }
    const st = rankedState();
    const playing = !!(st && st.pendingMatch != null);
    // On a ranked match's own screen the ranked page is the screen, except while the match is being played.
    const show = !!view && (open || (st && !playing));
    if (!show) { if (root.innerHTML) { root.innerHTML = ''; lastHtml = ''; } return; }
    gid = 0;
    const html = pageHtml() + flowHtml() + (flow ? '' : resultHtml()) + nameHtml();
    if (html !== lastHtml) {
      const body = root.querySelector('.rlcr-body');
      const keep = body ? body.scrollTop : 0;
      const focusName = !!document.activeElement?.matches?.('[data-rlcr-name]');
      root.innerHTML = html;
      lastHtml = html;
      const b2 = root.querySelector('.rlcr-body');
      if (b2) b2.scrollTop = keep;
      if (editingName) { const input = root.querySelector('[data-rlcr-name]'); if (input && (focusName || !input.dataset.focused)) { input.focus(); input.dataset.focused = '1'; } }
    }
  }
  const schedule = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; paint(); }); };

  async function refresh() {
    const r = await rq({ a: 'view' });
    if (r && r.ok) view = r.view;
    schedule();
  }

  async function openPage(where) {
    from = where || (inCareer() ? 'career' : 'menu');
    open = true;
    if (inCareer()) { const r = await rq({ a: 'partners', partners: partnersFrom(career()) }); if (r && r.ok) view = r.view; }
    await refresh();
    if (!view) toast('Ranked is not ready yet: Career Story is still loading.', 'error');
  }
  function closePage() { open = false; flow = null; editingName = false; schedule(); }

  // ---------- starting a match ----------
  function identity() {
    const c = career();
    if (!c || c.kickoff) return {};
    const p = (c.players || []).find(x => x.id === c.userPlayerId);
    const st = c.rlcStory;
    const photo = st && st.settings && st.settings.photo !== false && typeof st.photoPng === 'string' ? st.photoPng : null;
    const s = snap();
    const club = (c.teams || []).find(t => t.id === c.userTeamId);
    return { name: p && p.name, photo, careerSave: s && s.saveId, careerName: (p ? p.name : '') + (club ? ' · ' + club.name : ''), partners: partnersFrom(c), pros: prosFrom(c) };
  }
  // The best players of your career's world (not your own club): they turn up in Grand Champion lobbies.
  function prosFrom(c) {
    const me = (c.players || []).find(x => x.id === c.userPlayerId);
    return (c.players || []).filter(pl => pl && !pl.isUser && !pl.retired && pl.name && !(me && me.teamId != null && me.teamId >= 0 && pl.teamId === me.teamId))
      .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)).slice(0, 60)
      .map(pl => ({ id: pl.id, name: pl.name, rating: pl.rating }));
  }
  // Team-mates first, then pros you have played with or get on with.
  function partnersFrom(c) {
    const me = (c.players || []).find(x => x.id === c.userPlayerId);
    if (!me) return [];
    const people = (c.rlcStory && c.rlcStory.people) || {};
    const out = [];
    for (const pl of c.players || []) {
      if (!pl || pl.isUser || pl.retired) continue;
      const p = people['p' + pl.id];
      const mate = pl.teamId === me.teamId && me.teamId != null && me.teamId >= 0;
      const aff = p ? Number(p.aff) || 0 : mate ? 15 : 0;
      if (!mate && !(p && (aff >= 30 || (p.duo || 0) > 0))) continue;
      out.push({ id: pl.id, name: pl.name, rating: pl.rating, aff: Math.round(aff), mate });
    }
    return out.sort((a, b) => (b.mate - a.mate) || b.aff - a.aff).slice(0, 10);
  }

  async function play(list) {
    if (flow || busy) return;
    if (rankedState() && rankedState().pendingMatch != null) { toast('A match is still running.', 'error'); return; }
    busy = true;
    flow = { phase: 'search', list, t0: Date.now(), until: Date.now() + 2500 + Math.random() * 4500 };
    schedule();
    const partner = list >= 2 && duo[list] != null ? duo[list] : null;
    const planned = await rq({ a: 'plan', list, me: identity(), partner });
    // Cancelled while the match was being planned: undo it and leave Play usable.
    if (!flow || flow.cancelled) { busy = false; if (planned.ok) await rq({ a: 'cancel' }); schedule(); return; }
    if (!planned.ok) {
      if (planned.declined) { flow.error = planned.error; flow.declined = true; busy = false; await refresh(); return; }
      flow.error = planned.error || 'The match could not be made.'; busy = false; schedule(); return;
    }
    if (planned.partner) toast(planned.partner + ' joined your party.');
    while (flow && !flow.error && Date.now() < flow.until) { await new Promise(r => setTimeout(r, 250)); paintTime(); }
    if (!flow || flow.cancelled) { busy = false; await rq({ a: 'cancel' }); schedule(); return; }
    flow.phase = 'found';
    schedule();
    await new Promise(r => setTimeout(r, 3200));
    if (!flow || flow.cancelled) { busy = false; await rq({ a: 'cancel' }); schedule(); return; }
    flow.phase = 'starting';
    schedule();
    try {
      if (inCareer()) {
        const closed = await window.hub.closeCareer();
        if (!closed || closed.ok === false) throw new Error(closed && closed.error || 'Your career could not be closed.');
        S = closed;
      }
      const started = await window.hub.kickoffStart(planned.opts);
      if (!started || started.ok === false) throw new Error(started && started.error || 'The match could not be started.');
      S = started;
      try { bigList = null; officeOpen = false; } catch (e) { /* not in this Hub version */ }
      const fx = (career()?.fixtures || [])[0];
      try { if (fx) lastPlayFixtureId = fx.id; } catch (e) { /* not in this Hub version */ }
      open = false; // the Hub's match screen and its status take over until the result
      flow = null;
      try { render(); } catch (e) { /* render after */ }
    } catch (e) {
      if (flow) flow.error = e.message || String(e);
      try { render(); } catch (x) { /* Hub between screens */ }
    }
    busy = false;
    await refresh();
  }
  function paintTime() {
    const el = root.querySelector('[data-rlcr-time]');
    if (!el || !flow) return;
    const secs = Math.floor((Date.now() - flow.t0) / 1000);
    el.textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  }

  async function leaveUnplayed() {
    const st = rankedState();
    const fx = st && (st.fixtures || [])[0];
    if (fx && !fx.played) await rq({ a: 'abandon' });
  }
  // The Hub's own windows (its Full time screen after a ranked game) belong to the ranked save: close them
  // before another save is shown, or they look for a match that save doesn't have.
  function closeHubWindows() {
    try { if (typeof bigList !== 'undefined' && bigList) bigList = null; } catch (e) { /* older Hub */ }
    try { if (typeof ftFx !== 'undefined') { ftFx = null; ftGame = 0; } } catch (e) { /* older Hub */ }
  }
  async function backToCareer() {
    const save = view && view.careerSave;
    if (!save) return;
    if (rankedState() && rankedState().pendingMatch != null) { toast('Finish or cancel the match first.', 'error'); return; }
    await leaveUnplayed();
    const r = await window.hub.loadSave(save);
    if (!r || r.ok === false) { toast(r && r.error || 'That career would not open.', 'error'); return; }
    S = r;
    closeHubWindows();
    try { tab = 'home'; } catch (e) { /* older Hub */ }
    open = false;
    try { render(); } catch (e) { /* render after */ }
    schedule();
  }
  async function mainMenu() {
    if (rankedState() && rankedState().pendingMatch != null) { toast('Finish or cancel the match first.', 'error'); return; }
    await leaveUnplayed();
    open = false;
    closeHubWindows();
    if (typeof koLeave === 'function') { await koLeave('door'); schedule(); return; }
    const r = await window.hub.closeCareer();
    if (r && r.ok !== false) { S = r; try { tab = 'home'; render(); } catch (e) { /* render after */ } }
    schedule();
  }

  // ---------- input ----------
  async function onClick(e) {
    const tile = e.target.closest?.('[data-rlcr-tile]');
    if (tile) { e.preventDefault(); e.stopPropagation(); openPage('menu'); return; }
    const navBtn = e.target.closest?.('button[data-rlcr-nav]');
    if (navBtn) { e.preventDefault(); e.stopPropagation(); openPage('career'); return; }
    const el = e.target.closest?.('[data-rlcr]');
    if (!el || !root.contains(el)) return;
    e.preventDefault();
    e.stopPropagation();
    const what = el.dataset.rlcr;
    if (what === 'play') play(Number(el.dataset.list));
    else if (what === 'again') { await rq({ a: 'seen' }); play(Number(el.dataset.list)); }
    else if (what === 'seen') { await rq({ a: 'seen' }); schedule(); }
    else if (what === 'close') closePage();
    else if (what === 'career') backToCareer();
    else if (what === 'menu') mainMenu();
    else if (what === 'flow-cancel') { if (flow) { flow.cancelled = true; flow = null; } schedule(); }
    else if (what === 'flow-close') { flow = null; schedule(); }
    else if (what === 'name') { editingName = true; schedule(); }
    else if (what === 'name-cancel') { editingName = false; schedule(); }
    else if (what === 'name-save') {
      const input = root.querySelector('[data-rlcr-name]');
      const r = await rq({ a: 'name', name: input ? input.value : '' });
      if (!r.ok) toast(r.error || 'That name could not be used.', 'error'); else editingName = false;
      schedule();
    }
  }
  function onKey(e) {
    if (!root.innerHTML) return;
    if (editingName && e.key === 'Enter' && e.target.matches?.('[data-rlcr-name]')) { e.preventDefault(); root.querySelector('[data-rlcr="name-save"]')?.click(); }
    else if (e.key === 'Escape' && open && !flow && !editingName && !rankedState()) { e.preventDefault(); closePage(); }
  }

  // ---------- life cycle ----------
  let lastPlayed = null;
  async function tick() {
    const st = rankedState();
    const fx = st && (st.fixtures || [])[0];
    const playedNow = fx ? fx.id + ':' + !!fx.played + ':' + (st.pendingMatch != null) : null;
    // A result was just recorded (or a ranked screen appeared): fetch the new MMR.
    if (playedNow !== lastPlayed || (open && !view)) { lastPlayed = playedNow; await refresh(); return; }
    if (root.innerHTML) schedule();
  }

  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  const onChange = e => {
    const sel = e.target.closest?.('[data-rlcr-duo]');
    if (!sel || !root.contains(sel)) return;
    duo[Number(sel.dataset.rlcrDuo)] = sel.value === '' ? null : Number(sel.value);
    schedule();
  };
  document.addEventListener('change', onChange, true);
  const observer = new MutationObserver(schedule);
  const app = document.getElementById('app');
  if (app) observer.observe(app, { childList: true, subtree: true });
  const statusEl = document.getElementById('statusbar');
  if (statusEl) observer.observe(statusEl, { childList: true, attributes: true, subtree: true });
  timer = setInterval(tick, 1500);
  // Ranked matches get their own match screen; every other match keeps the Hub's.
  let hubMatchScreen = null;
  try {
    if (typeof matchScreenHtml === 'function') {
      hubMatchScreen = matchScreenHtml.__rlcrOrig || matchScreenHtml;
      const ours = function () {
        try { const html = rankedMatchHtml(); if (html) return html; } catch (e) { /* fall back to the Hub's screen */ }
        return hubMatchScreen.apply(this, arguments);
      };
      ours.__rlcrOrig = hubMatchScreen;
      matchScreenHtml = ours;
    }
  } catch (e) { hubMatchScreen = null; }
  refresh().then(() => { try { const st = rankedState(); if (st && st.pendingMatch != null) render(); } catch (e) { /* not on the match screen */ } });

  window.__rlcRankedUi = {
    version,
    open: openPage,
    paint,
    refresh,
    get view() { return view; },
    previewMatch: rankedMatchHtml,
    destroy() {
      clearInterval(timer);
      try { if (hubMatchScreen) matchScreenHtml = hubMatchScreen; } catch (e) { /* Hub reloaded */ }
      observer.disconnect();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('change', onChange, true);
      document.querySelectorAll('.rlcr-tile, button[data-rlcr-nav]').forEach(b => b.remove());
      document.querySelectorAll('.rlcr-four').forEach(b => b.classList.remove('rlcr-four'));
      root.remove();
      style.remove();
      delete window.__rlcRankedUi;
    }
  };
  return 'ranked-ui-ready';
})
