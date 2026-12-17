// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: Hub window UI. Injected into the Hub renderer with webContents.executeJavaScript.
// Uses the Hub's globals (C, S, render, showToast, window.hub) and its theme CSS variables.
(function installStoryUi(version) {
  'use strict';
  if (window.__rlcStoryUi && window.__rlcStoryUi.version === version) return 'story-ui-ready';
  try { window.__rlcStoryUi && window.__rlcStoryUi.destroy(); } catch (e) { /* older copy */ }
  if (typeof window.hub?.setDayNote !== 'function') return 'waiting-renderer';

  const NOTE = 'rlc-story/v1';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const career = () => { try { return typeof C === 'function' ? C() : null; } catch (e) { return null; } };
  const story = () => career()?.rlcStory || null;
  const playerMode = () => career()?.mode === 'player';
  const HINT = { trust: 'Trust', morale: 'Morale', fans: 'Fans', money: 'Money', standing: 'Standing', form: 'Form', move: 'Transfer' };
  const CAT_ICON = { Captain: 'C', Promise: '❝', RLCS: '★', 'Your event': '✎', Form: '◆', Squad: '▣', Rivalry: '⚔', Club: '◎', Transfer: '⇄', Media: '◉', Personal: '♥', 'Big stage': '★', Milestone: '▲', Season: '◷', Arc: '↻', Story: '•' };
  const fmtDate = iso => {
    try { return typeof window.fmtDate === 'function' ? window.fmtDate(iso) : new Date(iso + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
    catch (e) { return iso; }
  };

  const css = `
  /* Home: the big standings as two boards side by side, like the groups of an event. */
  .grid-home.event-on .home-right .stand-clip:has(.rlcs-boards) { min-height: 430px; container-type: inline-size; overflow: hidden; }
  .rlcs-boards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; height: 100%; align-items: stretch; }
  .rlcs-boards.one { grid-template-columns: 1fr; align-items: start; }
  .rlcs-boards > .tbl { height: 100%; }
  .rlcs-boards.one > .tbl { height: auto; }
  .rlcs-boards .tbl thead th { height: 18px; padding: 2px 6px; background: var(--accent, #22c6d8); color: var(--accent-ink, #10262a); border-bottom: 0; letter-spacing: .08em; width: 52px; }
  .rlcs-boards .tbl thead th.pos { width: 34px; padding: 2px 0; }
  .rlcs-boards .tbl thead th.l { width: auto; }
  .rlcs-boards .tbl tbody td { height: 40px; padding: 4px 6px; }
  .rlcs-boards .tbl tbody td.rlcs-l { text-align: left; color: var(--text-dim); }
  .rlcs-boards .tbl tbody tr.cutline td { height: 26px; padding: 0; }
  .rlcs-boards .tbl .teamcell { gap: 10px; }
  .grid-home.event-on .home-left > .adv-card:first-child { min-height: 234px; }
  .rlcs-next { display: flex; align-items: baseline; gap: 10px; min-width: 0; padding: 0 16px 12px; white-space: nowrap; overflow: hidden; color: var(--text-dim); font-size: var(--f-small, 14px); }
  .rlcs-next b { color: var(--text); font-size: 1.15em; }
  .rlcs-next span:last-child { overflow: hidden; text-overflow: ellipsis; }
  .rlcs-foot { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
  .rlcs-foot .rlcs-next { padding: 0; }
  .rlcs-foot > .btn { flex: none; }
  .grid-home.event-on .home-pair > .news-panel { min-height: 360px; }
  @container (max-width: 760px) { .rlcs-boards .rlcs-x { display: none; } }
  /* A lower window: everything gets shorter first, and what still doesn't fit can be scrolled to. Never cut off. */
  #app > .content:has(> .grid-home.event-on) { overflow-y: auto; scrollbar-width: thin; }
  @media (max-height: 940px) {
    .grid-home.event-on .home-left > .adv-card:first-child { min-height: 0; }
    .grid-home.event-on .home-right .stand-clip:has(.rlcs-boards) { min-height: 330px; max-height: none; }
    .rlcs-boards .tbl tbody td { height: 33px; padding-top: 2px; padding-bottom: 2px; }
    .rlcs-boards .tbl .teamcell .crest, .rlcs-boards .tbl .teamcell .chat-face.tiny { width: 22px; height: 22px; }
    .grid-home.event-on .home-right > .tile.tall { min-height: 104px; }
  }
  @media (max-height: 780px) {
    .grid-home.event-on .home-pair > .news-panel { min-height: 300px; }
    .grid-home.event-on .adv-card .adv-num { font-size: 34px; padding: 8px 0 6px; }
    .grid-home.event-on .adv-card .card-b { padding-top: 6px; padding-bottom: 8px; }
  }
  .nav button[data-rlcs-nav] .nav-badge { animation: rlcs-pulse 1.6s ease-in-out infinite; }
  @keyframes rlcs-pulse { 50% { filter: brightness(1.35); } }
  body.rlcs-page-open #app > .content { visibility: hidden; }
  .rlcs-scrim { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; background: rgba(4,6,10,.62); backdrop-filter: blur(3px);
    animation: rlcs-fade .18s ease-out; font-family: "Bahnschrift", "Segoe UI", sans-serif; }
  @keyframes rlcs-fade { from { opacity: 0; } }
  @keyframes rlcs-rise { from { opacity: 0; transform: translateY(14px) scale(.985); } }
  .rlcs-card { width: min(640px, calc(100vw - 48px)); max-height: calc(100vh - 60px); overflow: auto; color: var(--text, #fff);
    background: linear-gradient(180deg, var(--navy-3, #16181c), var(--navy-1, #0a0a0b)); border: 1px solid var(--rule, rgba(255,255,255,.08));
    border-radius: 4px; box-shadow: 0 30px 80px rgba(0,0,0,.6); animation: rlcs-rise .22s cubic-bezier(.2,.8,.2,1); }
  .rlcs-band { display: flex; align-items: center; gap: 10px; padding: 12px 22px; background: var(--panel-2, #000); border-bottom: 3px solid var(--accent, #2ec9d3);
    font: 800 12px/1 "Bahnschrift SemiCondensed", "Bahnschrift", sans-serif; letter-spacing: .28em; text-transform: uppercase; }
  .rlcs-band b { color: var(--accent, #2ec9d3); }
  .rlcs-band small { margin-left: auto; color: var(--text-dim, #999); letter-spacing: .12em; font-weight: 600; }
  .rlcs-main { padding: 22px 26px 8px; }
  .rlcs-title { margin: 0 0 12px; font: 800 28px/1.08 "Bahnschrift SemiCondensed", "Bahnschrift", Impact, sans-serif; letter-spacing: .01em; }
  .rlcs-main p { margin: 0 0 11px; color: var(--text, #fff); opacity: .9; font-size: 14px; line-height: 1.55; }
  .rlcs-choices { display: grid; gap: 9px; padding: 8px 26px 22px; }
  .rlcs-choice { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 13px 16px; cursor: pointer;
    background: var(--panel, #111); color: var(--text, #fff); border: 1px solid var(--rule, rgba(255,255,255,.08)); border-radius: 4px;
    font: 600 14px/1.3 "Bahnschrift", "Segoe UI", sans-serif; transition: border-color .12s, transform .12s, background .12s; }
  .rlcs-choice:hover, .rlcs-choice:focus-visible { border-color: var(--accent, #2ec9d3); transform: translateX(3px); outline: none; }
  .rlcs-choice:disabled { opacity: .5; cursor: progress; transform: none; }
  .rlcs-choice .rlcs-key { flex: none; width: 24px; height: 24px; border-radius: 3px; display: grid; place-items: center; font-size: 12px;
    background: var(--panel-2, #000); color: var(--accent, #2ec9d3); border: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-choice .rlcs-lbl { flex: 1; }
  .rlcs-hints { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
  .rlcs-hint { font: 700 10px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .08em; text-transform: uppercase; padding: 4px 6px; border-radius: 4px;
    background: var(--panel-2, #000); color: var(--text-dim, #aaa); white-space: nowrap; }
  .rlcs-hint.up { color: var(--green, #4ade80); } .rlcs-hint.down { color: #ff6b6b; }
  .rlcs-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 0 26px 18px; color: var(--text-dim, #999); font-size: 12px; }
  .rlcs-link { background: none; border: 0; color: var(--text-dim, #999); cursor: pointer; font: inherit; text-decoration: underline; text-underline-offset: 3px; padding: 4px 0; }
  .rlcs-link:hover { color: var(--text, #fff); }
  .rlcs-outcome { margin: 4px 26px 14px; padding: 14px 16px; border-left: 3px solid var(--accent, #2ec9d3); background: var(--panel, #111); border-radius: 0 8px 8px 0; }
  .rlcs-outcome .rlcs-said { font: 700 12px/1.2 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--accent, #2ec9d3); margin-bottom: 7px; }
  .rlcs-outcome p { margin: 0; font-size: 14px; line-height: 1.55; }
  .rlcs-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .rlcs-chip { font: 700 11px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .06em; padding: 5px 8px; border-radius: 999px; background: var(--panel-2, #000); border: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-chip.up { color: var(--green, #4ade80); border-color: color-mix(in srgb, var(--green, #4ade80) 45%, transparent); }
  .rlcs-chip.down { color: #ff7b7b; border-color: rgba(255,107,107,.45); }
  .rlcs-btn { padding: 10px 22px; border-radius: 4px; border: 0; cursor: pointer; background: var(--accent, #2ec9d3); color: var(--accent-ink, #06181a);
    font: 800 12px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .2em; text-transform: uppercase; }
  .rlcs-btn.ghost { background: var(--panel, #111); color: var(--text, #fff); border: 1px solid var(--rule, rgba(255,255,255,.08)); }
  /* Story page: sits where the Hub draws its tab content, below the nav bar */
  .rlcs-page { position: fixed; left: 0; right: 0; bottom: 0; top: 215px; z-index: 40; display: grid; grid-template-columns: minmax(290px, 360px) 1fr; gap: 18px;
    padding: 11px 26px 24px; color: var(--text, #fff); animation: rlcs-fade .15s ease-out; font-family: Bahnschrift, "Segoe UI", Arial, sans-serif; }
  .rlcs-side { overflow: auto; display: grid; align-content: start; grid-auto-rows: max-content; gap: 14px; padding-right: 4px; }
  .rlcs-side > .card { flex: none; height: auto; }
  .rlcs-feedcard { min-height: 0; display: flex; flex-direction: column; }
  .rlcs-feedcard > .card-h { display: flex; align-items: baseline; gap: 12px; }
  .rlcs-feed { flex: 1; min-height: 0; overflow: auto; padding: 4px 22px 26px 18px; }
  .rlcs-box .card-b { padding: 2px 18px 16px; }
  .rlcs-box h3, .rlcs-feedcard h3 { margin: 0; }
  .rlcs-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .rlcs-stat { background: var(--panel-2, #000); border-radius: 3px; padding: 9px 8px; text-align: center; }
  .rlcs-stat b { display: block; font: 800 22px/1 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-stat span { display: block; margin-top: 4px; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--text-dim, #999); }
  .rlcs-rival { display: flex; align-items: center; gap: 12px; }
  .rlcs-rival .rlcs-vs { font: 800 26px/1 "Bahnschrift SemiCondensed", sans-serif; color: var(--accent, #2ec9d3); }
  .rlcs-rival .rlcs-rname { font: 800 18px/1.1 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-rival small, .rlcs-muted { color: var(--text-dim, #999); font-size: 12px; line-height: 1.45; }
  .rlcs-pend { display: grid; gap: 8px; }
  .rlcs-pend button { text-align: left; display: grid; gap: 4px; padding: 11px 12px; border-radius: 4px; cursor: pointer; color: var(--text, #fff);
    background: var(--panel-2, #000); border: 1px solid var(--accent, #2ec9d3); font: inherit; }
  .rlcs-pend button small { color: var(--accent, #2ec9d3); font: 700 10px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .2em; text-transform: uppercase; }
  .rlcs-pend button b { font-size: 14px; }
  .rlcs-set { display: grid; gap: 10px; font-size: 13px; }
  .rlcs-set label { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .rlcs-set select { background: var(--panel-2, #000); color: var(--text, #fff); border: 1px solid var(--rule, rgba(255,255,255,.08)); border-radius: 3px; padding: 5px 8px; font: inherit; }
  .rlcs-tog { appearance: none; width: 38px; height: 22px; border-radius: 999px; background: var(--panel-2, #000); border: 1px solid var(--rule, rgba(255,255,255,.08)); position: relative; cursor: pointer; flex: none; }
  .rlcs-tog::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--text-dim, #999); transition: left .15s, background .15s; }
  .rlcs-tog:checked { background: color-mix(in srgb, var(--accent, #2ec9d3) 35%, transparent); border-color: var(--accent, #2ec9d3); }
  .rlcs-tog:checked::after { left: 18px; background: var(--accent, #2ec9d3); }
  .rlcs-filters { flex: none; padding: 0 12px; flex-wrap: wrap; }
  .rlcs-season { margin: 24px 0 12px; font: 800 12px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .3em; text-transform: uppercase; color: var(--text-dim, #999);
    display: flex; align-items: center; gap: 12px; }
  .rlcs-season::after { content: ''; flex: 1; height: 1px; background: var(--rule, var(--rule, rgba(255,255,255,.08))); }
  .rlcs-season:first-child { margin-top: 0; }
  .rlcs-entry { position: relative; margin: 0 0 12px 18px; padding: 14px 16px 14px 18px; background: var(--panel-2, #111); border: 1px solid var(--rule, rgba(255,255,255,.08)); border-radius: 4px; }
  .rlcs-entry::before { content: ''; position: absolute; left: -18px; top: 0; bottom: -12px; width: 2px; background: var(--rule, var(--rule, rgba(255,255,255,.08))); }
  .rlcs-entry::after { content: attr(data-icon); position: absolute; left: -29px; top: 14px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
    font-size: 11px; background: var(--navy-3, #16181c); border: 2px solid var(--accent, #2ec9d3); color: var(--accent, #2ec9d3); }
  .rlcs-entry.new { border-color: var(--accent, #2ec9d3); }
  .rlcs-entry .rlcs-meta { display: flex; gap: 10px; align-items: baseline; font: 700 10px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .2em; text-transform: uppercase; color: var(--accent, #2ec9d3); }
  .rlcs-entry .rlcs-meta span { color: var(--text-dim, #999); letter-spacing: .08em; }
  .rlcs-entry h4 { margin: 7px 0 6px; font: 800 19px/1.15 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-entry p { margin: 0 0 6px; font-size: 13px; line-height: 1.5; opacity: .85; }
  .rlcs-entry .rlcs-pick { margin-top: 8px; font-size: 13px; line-height: 1.5; }
  .rlcs-entry .rlcs-pick b { color: var(--accent, #2ec9d3); }
  .rlcs-photo { display: flex; gap: 14px; align-items: center; }
  .rlcs-photo img, .rlcs-photo .rlcs-nopic { width: 72px; height: 72px; border-radius: 4px; flex: none; object-fit: cover; background: var(--panel-2, #000);
    border: 1px solid var(--rule, rgba(255,255,255,.08)); display: grid; place-items: center; color: var(--text-dim, #999); font-size: 11px; text-align: center; }
  .rlcs-photo .rlcs-pbtns { display: grid; gap: 7px; flex: 1; }
  .rlcs-photo .rlcs-btn { padding: 8px 12px; font-size: 11px; letter-spacing: .14em; }
  .rlcs-beefs { display: grid; gap: 6px; margin-top: 10px; }
  .rlcs-beefs div { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 7px 9px; background: var(--panel-2, #000); border-radius: 3px; }
  .rlcs-beefs b { color: var(--accent, #2ec9d3); }
  .rlcs-stats.four { grid-template-columns: repeat(4, 1fr); }
  /* Season review: one page, its own scroll */
  .rlcs-page.review { grid-template-columns: minmax(0, 1fr); padding-right: 14px; }
  .rlcs-rev { overflow: auto; min-height: 0; padding-right: 12px; display: grid; align-content: start; grid-auto-rows: max-content; gap: 14px; }
  .rlcs-rev .card { height: auto; margin: 0; }
  .rlcs-rev h3, .rlcs-rev h4, .rlcs-rev p { margin: 0; }
  .rlcs-rhead { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 14px 18px; }
  .rlcs-rhead img { width: 76px; height: 76px; border-radius: 4px; object-fit: cover; border: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-rhead .rlcs-kick { font: 700 12px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .24em; text-transform: uppercase; color: var(--accent, #2ec9d3); }
  .rlcs-rhead h2 { margin: 6px 0 5px; font: 800 40px/.95 "Bahnschrift SemiCondensed", Bahnschrift, Impact, sans-serif; }
  .rlcs-rhead .rlcs-sub { color: var(--text-dim, #999); font-size: 13px; }
  .rlcs-rhead .rlcs-ract { margin-left: auto; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .rlcs-verdict { display: grid; grid-template-columns: 190px minmax(0, 1fr); }
  .rlcs-grade { display: grid; place-content: center; justify-items: center; gap: 8px; padding: 18px 12px; background: var(--accent, #2ec9d3); color: var(--accent-ink, #06181a); text-align: center; }
  .rlcs-grade b { font: 800 88px/.8 "Bahnschrift SemiCondensed", Impact, sans-serif; letter-spacing: -.02em; }
  .rlcs-grade span { font: 700 12px/1.25 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .12em; text-transform: uppercase; }
  .rlcs-words { padding: 20px 30px; display: grid; align-content: center; gap: 10px; }
  .rlcs-words p { font-size: clamp(15px, 1.12vw, 22px); line-height: 1.5; max-width: 96ch; text-wrap: pretty; }
  .rlcs-words footer { color: var(--text-dim, #999); font-size: 13px; }
  .rlcs-tiles { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 8px; }
  .rlcs-tile { background: var(--card, #16181c); border: 1px solid var(--rule, rgba(255,255,255,.08)); border-radius: 3px; padding: 12px 14px 11px; }
  .rlcs-tile span { display: block; font: 700 11px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .14em; text-transform: uppercase; color: var(--text-dim, #999); }
  .rlcs-tile b { display: block; margin: 8px 0 5px; font: 800 30px/.9 "Bahnschrift SemiCondensed", sans-serif; font-variant-numeric: tabular-nums; }
  .rlcs-tile small { color: var(--text-dim, #999); font-size: 12px; }
  .rlcs-tile small i, .rlcs-up { font-style: normal; color: var(--green, #4ade80); } .rlcs-tile small u, .rlcs-down { text-decoration: none; color: #ff7b7b; }
  .rlcs-cols { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .rlcs-col { display: grid; gap: 14px; align-content: start; }
  .rlcs-rev .card-b { padding: 4px 18px 18px; }
  .rlcs-mom { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 12px; padding: 11px 0; border-top: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-mom:first-child { border-top: 0; padding-top: 4px; }
  .rlcs-mom time { font: 700 12px/1.3 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .04em; color: var(--accent, #2ec9d3); text-transform: uppercase; }
  .rlcs-mom h4 { font: 800 17px/1.15 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-mom p { margin-top: 3px; font-size: 13px; line-height: 1.45; color: var(--text-dim, #aaa); }
  .rlcs-mom.bad time { color: #ff7b7b; }
  .rlcs-bname { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .rlcs-bname h4 { font: 800 34px/1 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-bname b { font: 800 34px/1 "Bahnschrift SemiCondensed", sans-serif; color: var(--accent, #2ec9d3); font-variant-numeric: tabular-nums; }
  .rlcs-beefcard p { margin-top: 8px; font-size: 13px; line-height: 1.5; }
  .rlcs-bubble { margin-top: 12px; padding: 11px 13px; background: var(--panel-2, #000); border-radius: 3px 12px 12px 12px; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
  .rlcs-bubble small { display: block; margin-top: 6px; color: var(--text-dim, #999); font-size: 12px; }
  .rlcs-rank { padding: 9px 0; } .rlcs-rank:first-child { padding-top: 2px; }
  .rlcs-rank > div { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; }
  .rlcs-rank b { font: 800 15px/1 "Bahnschrift SemiCondensed", sans-serif; font-variant-numeric: tabular-nums; }
  .rlcs-bar { position: relative; height: 8px; margin: 7px 0 6px; background: var(--panel-2, #000); border-radius: 2px; overflow: hidden; }
  .rlcs-bar i { position: absolute; inset: 0 auto 0 0; background: var(--accent, #2ec9d3); border-radius: 2px; }
  .rlcs-rank small { color: var(--text-dim, #999); font-size: 12px; }
  .rlcs-aw { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 12px; align-items: center; padding: 9px 0; border-top: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-aw:first-child { border-top: 0; padding-top: 2px; }
  .rlcs-aw > span { width: 38px; height: 38px; display: grid; place-items: center; font-size: 20px; background: var(--panel-2, #000); border-radius: 3px; }
  .rlcs-aw h4 { font: 800 16px/1.15 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-aw p, .rlcs-dec p { margin-top: 3px; font-size: 13px; line-height: 1.4; color: var(--text-dim, #aaa); }
  .rlcs-dec { padding: 9px 0; border-top: 1px solid var(--rule, rgba(255,255,255,.08)); font-size: 14px; } .rlcs-dec:first-child { border-top: 0; padding-top: 2px; }
  .rlcs-dec b { color: var(--accent, #2ec9d3); font-weight: 600; }
  .rlcs-evs { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(92px, 1fr); gap: 8px; overflow-x: auto; }
  .rlcs-ev { padding: 10px 12px; background: var(--panel-2, #000); border-radius: 3px; border-bottom: 3px solid transparent; }
  .rlcs-ev b { display: block; font: 800 24px/1 "Bahnschrift SemiCondensed", sans-serif; font-variant-numeric: tabular-nums; }
  .rlcs-ev span { display: block; margin-top: 6px; font-size: 12px; line-height: 1.3; color: var(--text-dim, #999); }
  .rlcs-ev.top { border-bottom-color: var(--accent, #2ec9d3); } .rlcs-ev.won { background: #e0a41c; color: #1d1400; } .rlcs-ev.won span { color: #3b2a00; }
  /* the chance to win, on the Sim match tile and on the Hub's sim screen */
  .mc-sim .rlcs-tag { display: inline-flex; align-items: baseline; gap: 6px; margin-top: 4px; font-weight: 700; color: var(--text, #fff); }
  .rlc-match-action .rlcs-tag { margin-left: 11px; padding-left: 11px; border-left: 1px solid var(--raise-line, rgba(255,255,255,.25)); font-weight: 600; }
  .rlc-match-action .rlcs-tag b { font-weight: 800; color: var(--accent, #2ec9d3); }
  .mc-sim .rlcs-tag b { font-size: 1.25em; color: var(--head, var(--accent, #2ec9d3)); }
  .rlcs-odds { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 6px 14px; max-width: 640px; margin: 20px auto 0; text-align: left; }
  .rlcs-odds > b { font: 800 26px/1 "Bahnschrift SemiCondensed", sans-serif; color: var(--teal-deep, var(--accent, #2ec9d3)); min-width: 2.6em; }
  .rlcs-odds > b.them { color: var(--red, #ff5a5f); text-align: right; }
  .rlcs-odds .bar { height: 8px; border-radius: 4px; overflow: hidden; background: var(--red, #ff5a5f); }
  .rlcs-odds .bar i { display: block; height: 100%; background: var(--teal-deep, var(--accent, #2ec9d3)); box-shadow: 2px 0 0 var(--panel, #111); transition: width .5s ease; }
  .rlcs-odds p { grid-column: 1 / -1; margin: 0; text-align: center; font-size: 13px; color: var(--text-dim, #999); }
  .rlcs-odds.done { display: block; } .rlcs-odds.done p { font-size: 15px; font-weight: 600; color: var(--text, #fff); }
  /* transfer talk */
  .rlcs-tx { display: grid; gap: 10px; }
  .rlcs-tx .dots { display: flex; gap: 5px; align-items: center; } .rlcs-tx .dots i { width: 11px; height: 11px; border-radius: 50%; border: 1px solid var(--text-dim, #999); box-sizing: border-box; }
  .rlcs-tx .dots i.ok { background: var(--accent, #2ec9d3); border-color: var(--accent, #2ec9d3); }
  .rlcs-tx .club { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; padding: 7px 9px; border-radius: 3px; background: var(--panel-2, #000); }
  .rlcs-tx .club small { color: var(--text-dim, #999); text-align: right; } .rlcs-tx .club.hot small { color: var(--accent, #2ec9d3); }
  .rlcs-rlinks { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .rlcs-squad { display: grid; gap: 6px; }
  .rlcs-squad .lab { margin: 8px 0 1px; color: var(--text-dim, #999); font: 700 10px/1 "Bahnschrift SemiCondensed", sans-serif; letter-spacing: .2em; text-transform: uppercase; }
  .rlcs-squad .lab:first-child { margin-top: 2px; }
  .rlcs-mate { border-radius: 4px; background: var(--panel-2, #000); border: 1px solid transparent; overflow: hidden; }
  .rlcs-mate.on { border-color: var(--rule, rgba(255,255,255,.14)); }
  .rlcs-mate > button { width: 100%; display: grid; grid-template-columns: 1fr auto; gap: 3px 10px; align-items: baseline; padding: 9px 11px; border: 0; background: none; color: var(--text, #fff); font: inherit; text-align: left; cursor: pointer; }
  .rlcs-mate > button:hover b { color: var(--accent, #2ec9d3); }
  .rlcs-mate > button:focus-visible, .rlcs-sqbtn:focus-visible { outline: 2px solid var(--accent, #2ec9d3); outline-offset: -2px; }
  .rlcs-mate b { font-size: 14px; } .rlcs-mate .r { font: 800 16px/1 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-mate small { grid-column: 1 / -1; color: var(--text-dim, #999); font-size: 12px; line-height: 1.35; }
  .rlcs-mate small i { font-style: normal; color: var(--accent, #2ec9d3); }
  .rlcs-mate .do { padding: 2px 11px 11px; display: grid; gap: 8px; }
  .rlcs-mate .do p { margin: 0; color: var(--text-dim, #999); font-size: 12px; line-height: 1.4; }
  .rlcs-sqbtns { display: flex; flex-wrap: wrap; gap: 6px; }
  .rlcs-sqbtn { padding: 7px 10px; border-radius: 4px; border: 1px solid var(--rule, rgba(255,255,255,.14)); background: var(--panel, #111); color: var(--text, #fff); font: 600 12px/1.2 inherit; font-family: inherit; cursor: pointer; }
  .rlcs-sqbtn:hover:not(:disabled), .rlcs-sqbtn.on { border-color: var(--accent, #2ec9d3); color: var(--accent, #2ec9d3); }
  .rlcs-sqbtn:disabled { opacity: .45; cursor: default; }
  .rlcs-thanks { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 14px; margin: 8px 0; border: 1px solid rgba(255,255,255,.12); font-size: 13px; }
  .mp-bar { position: relative; }
  .rlcs-carpop { position: absolute; bottom: calc(100% + 8px); left: 8px; z-index: 5; width: min(420px, calc(100vw - 32px)); padding: 14px; border: 1px solid var(--rule, rgba(255,255,255,.14)); background: var(--panel, #161a24); color: var(--text, #fff); font-size: 13px; text-align: left; }
  .rlcs-carpop p { margin: 10px 0 0; opacity: .7; }
  .rlcs-carlist { display: flex; flex-wrap: wrap; gap: 6px; max-height: 220px; overflow: auto; margin-top: 10px; }
  .rlcs-car .mp-tile-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rlcs-tosquad { display: block; margin-top: 10px; }
  /* the wheel before a sim */
  .rlcs-odds .spun { color: var(--text, #fff); font-weight: 600; } .rlcs-odds .spun i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 7px; background: var(--wh); }
  .rlcs-wheelpop { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; padding: 20px; overflow: auto; background: rgba(0,0,0,.72); --wh-none: #39414f; --wh-small: #1f8f99; --wh-good: #35d0dc; --wh-jackpot: #f2b632; --wh-bad: #d9484d; }
  .rlcs-wheel { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 34px; align-items: center; width: min(800px, 100%); box-sizing: border-box; padding: 30px 34px; background: var(--panel, #161a24); color: var(--text, #fff); border: 1px solid var(--rule, rgba(255,255,255,.14)); }
  .rlcs-wheel .disc { position: relative; width: 100%; max-width: 340px; aspect-ratio: 1; margin: 0 auto; }
  .rlcs-wheel .disc svg { display: block; width: 100%; height: 100%; }
  .rlcs-wheel .turn { transform-origin: 200px 200px; }
  .rlcs-wheel .turn path { stroke: var(--panel, #161a24); stroke-width: 2; transition: opacity .35s ease; }
  .rlcs-wheel .turn text { font: 800 17px/1 "Bahnschrift SemiCondensed", sans-serif; fill: #0d1418; text-anchor: middle; dominant-baseline: central; transition: opacity .35s ease; }
  .rlcs-wheel .turn text.light { fill: #fff; }
  .rlcs-wheel.done .turn :is(path, text):not(.hit) { opacity: .28; }
  .rlcs-wheel h3 { margin: 0; font: 800 30px/1.1 "Bahnschrift SemiCondensed", sans-serif; }
  .rlcs-wheel p { margin: 8px 0 0; color: var(--text-dim, #999); font-size: 14px; line-height: 1.45; }
  .rlcs-wheel .odds { list-style: none; margin: 18px 0 0; padding: 0; font-size: 14px; }
  .rlcs-wheel .odds li { display: grid; grid-template-columns: 12px 1fr auto 46px; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px solid var(--rule, rgba(255,255,255,.08)); }
  .rlcs-wheel .odds i { width: 12px; height: 12px; border-radius: 50%; } .rlcs-wheel .odds span:last-child { text-align: right; color: var(--text-dim, #999); }
  .rlcs-wheel .odds li.hit { font-weight: 700; } .rlcs-wheel.done .odds li:not(.hit) { opacity: .45; }
  .rlcs-wheel .go { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
  .rlcs-wheel .from { margin-top: 10px; font: 800 24px/1.1 "Bahnschrift SemiCondensed", sans-serif; color: var(--text, #fff); }
  @media (max-width: 760px) { .rlcs-wheel { grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 22px; } .rlcs-wheel .disc { max-width: 270px; } }
  @media (max-height: 560px) { .rlcs-wheel { padding: 16px 22px; } .rlcs-wheel .disc { max-width: 260px; } .rlcs-wheel .odds li { padding: 4px 0; } }
  /* your part in the club, your own events, the trophy cabinet */
  .rlcs-tabs { flex: none; padding: 0 12px; flex-wrap: wrap; }
  .rlcs-panes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 26px 34px; padding: 18px 4px 10px; align-items: start; }
  .rlcs-panes .wide { grid-column: 1 / -1; }
  .rlcs-panes h3 { font: 800 21px/1.1 "Bahnschrift SemiCondensed", sans-serif; margin: 0 0 4px; }
  .rlcs-panes p { margin: 0 0 12px; max-width: 68ch; color: var(--text-dim, #999); font-size: 13px; line-height: 1.5; }
  .rlcs-needs { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
  .rlcs-needs li { display: grid; grid-template-columns: 20px 1fr auto; gap: 8px; align-items: baseline; padding: 8px 0; border-top: 1px solid var(--rule, rgba(255,255,255,.08)); font-size: 14px; line-height: 1.35; }
  .rlcs-needs li:first-child { border-top: 0; }
  .rlcs-needs i { font-style: normal; font-weight: 800; color: var(--text-dim, #999); } .rlcs-needs .ok i { color: var(--accent, #2ec9d3); }
  .rlcs-needs small { color: var(--text-dim, #999); font-size: 12px; } .rlcs-needs li > small:last-child { text-align: right; }
  .rlcs-needs li div small { display: block; margin-top: 2px; }
  .rlcs-word { padding: 11px 14px; background: var(--panel-2, #000); border-radius: 4px; margin-bottom: 8px; font-size: 14px; line-height: 1.4; }
  .rlcs-word small { display: block; margin-top: 5px; color: var(--text-dim, #999); font-size: 12px; }
  .rlcs-buys { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; } @media (min-width: 1560px) { .rlcs-buys { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .rlcs-buy { display: flex; flex-direction: column; gap: 8px; padding: 14px; background: var(--panel-2, #000); border-radius: 4px; }
  .rlcs-buy b { font-size: 15px; line-height: 1.25; } .rlcs-buy span { flex: 1; color: var(--text-dim, #999); font-size: 13px; line-height: 1.45; }
  .rlcs-buy .rlcs-btn { align-self: start; } .rlcs-btn:disabled { opacity: .45; cursor: default; }
  .rlcs-hist { display: grid; gap: 6px; margin-top: 14px; font-size: 13px; line-height: 1.4; } .rlcs-hist div { display: grid; grid-template-columns: 56px 1fr; gap: 10px; } .rlcs-hist time { color: var(--text-dim, #999); }
  .rlcs-own { display: grid; gap: 14px; }
  .rlcs-own label { display: grid; gap: 5px; font-size: 13px; color: var(--text-dim, #999); }
  .rlcs-own input[type=text], .rlcs-own textarea, .rlcs-own select { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 4px; border: 1px solid var(--rule, rgba(255,255,255,.14)); background: var(--panel-2, #000); color: var(--text, #fff); font: 14px/1.45 inherit; font-family: inherit; }
  .rlcs-own textarea { min-height: 96px; resize: vertical; }
  .rlcs-own :is(input, textarea, select):focus-visible { outline: 2px solid var(--accent, #2ec9d3); outline-offset: -1px; }
  .rlcs-own .pick { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 150px; gap: 8px; align-items: end; }
  .rlcs-own .again { display: flex; align-items: center; gap: 10px; }
  .rlcs-own .when { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: end; } .rlcs-own .when > label:first-child { min-width: 210px; }
  .rlcs-mine { display: grid; gap: 8px; }
  .rlcs-mine article { padding: 12px 14px; background: var(--panel-2, #000); border-radius: 4px; display: grid; gap: 7px; }
  .rlcs-mine b { font-size: 14px; } .rlcs-mine small { color: var(--text-dim, #999); font-size: 12px; line-height: 1.4; }
  .rlcs-cups { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
  .rlcs-cup { padding: 14px; background: var(--panel-2, #000); border-radius: 4px; display: grid; gap: 4px; align-content: start; }
  .rlcs-cup i { font-style: normal; font-size: 26px; line-height: 1; margin-bottom: 4px; } .rlcs-cup b { font-size: 15px; line-height: 1.25; } .rlcs-cup small { color: var(--text-dim, #999); font-size: 12px; line-height: 1.4; }
  .rlcs-cup.big { box-shadow: inset 0 0 0 1px #e0a41c; }
  @media (max-width: 1080px) { .rlcs-panes { grid-template-columns: minmax(0, 1fr); } .rlcs-own .pick { grid-template-columns: minmax(0, 1fr); } }
  .rlcs-said { padding: 9px 11px; border-radius: 4px; background: var(--panel-2, #000); border-left: 3px solid var(--text-dim, #999); font-size: 13px; line-height: 1.4; }
  .rlcs-said.yes { border-left-color: var(--accent, #2ec9d3); } .rlcs-said.no { border-left-color: #e2574c; }
  .rlcs-said small { display: block; margin-bottom: 3px; color: var(--text-dim, #999); font-size: 11px; }
  .rlcs-rlinks .rlcs-btn { padding: 9px 12px; font-size: 11px; letter-spacing: .12em; flex: 1 1 auto; }
  @media (max-width: 1260px) { .rlcs-tiles { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
  @media (max-width: 1180px) { .rlcs-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 760px) { .rlcs-cols, .rlcs-verdict { grid-template-columns: minmax(0, 1fr); } }
  .rlcs-empty { padding: 60px 20px; text-align: center; color: var(--text-dim, #999); line-height: 1.6; }
  .rlcs-empty b { display: block; font: 800 22px/1.2 "Bahnschrift SemiCondensed", sans-serif; color: var(--text, #fff); margin-bottom: 6px; }
  `;

  const style = document.createElement('style');
  style.id = 'rlcs-style';
  style.textContent = css;
  document.head.append(style);

  let toastSeen = null, photoBusy = false, returnToPage = false, scheduled = false, busy = false, openCardId = null, dismissed = new Set(), page = false, review = null, reviewAuto = false, reviewBusy = false, filter = 'All', lastShown = 0, timer = null, syncing = false;
  const root = document.createElement('div');
  root.id = 'rlcs-root';
  document.body.append(root);

  // A redraw of the Hub rebuilds its pages: unsaved ticks and choices in an open settings form (the Overhaul's
  // Quick Chat, for one) would go back to their saved values. Keep what is on screen across the redraw.
  const keepForms = draw => {
    const kept = [...document.querySelectorAll('form[id]')].map(f => [f.id, [...f.elements].filter(e => e.name && e.type !== 'submit' && e.type !== 'button')
      .map(e => [e.name, e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value, e.type])]);
    const active = document.activeElement && document.activeElement.form && document.activeElement.name ? [document.activeElement.form.id, document.activeElement.name] : null;
    draw();
    for (const [id, values] of kept) {
      const f = document.getElementById(id);
      if (!f || f.tagName !== 'FORM') continue;
      for (const [name, value, type] of values) {
        const e = f.elements[name];
        if (!e || e.type !== type) continue;
        if (type === 'checkbox' || type === 'radio') e.checked = value; else if (e.value !== value) e.value = value;
      }
    }
    if (active) { const f = document.getElementById(active[0]); const e = f && f.elements && f.elements[active[1]]; if (e && e.focus) try { e.focus({ preventScroll: true }); } catch (x) { /* gone */ } }
  };
  async function send(action) {
    const saveId = window.S?.saveId ?? (typeof S !== 'undefined' ? S.saveId : null);
    const result = await window.hub.setDayNote({ day: NOTE, text: JSON.stringify(action) });
    if (result?.ok && result.career && (typeof S === 'undefined' || S.saveId === saveId)) {
      // eslint-disable-next-line no-global-assign
      S = { ...S, ...result };
      try { keepForms(() => render()); } catch (e) { /* Hub redraw */ }
    }
    return result;
  }

  function hintsHtml(hints) {
    return (hints || []).map(([k, d]) => `<span class="rlcs-hint ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${esc(HINT[k] || k)} ${d > 0 ? '▲' : d < 0 ? '▼' : '•'}</span>`).join('');
  }
  function chipsHtml(chips) {
    return (chips || []).length ? `<div class="rlcs-chips">${chips.map(c => `<span class="rlcs-chip ${c.d > 0 ? 'up' : c.d < 0 ? 'down' : ''}">${esc(String(c.t).replace(/\d+\.\d{2,}/g, m => String(Math.round(Number(m)))))}</span>`).join('')}</div>` : '';
  }

  function cardHtml(card) {
    return `<div class="rlcs-scrim" data-rlcs-scrim><div class="rlcs-card" role="dialog" aria-modal="true" aria-labelledby="rlcs-t">
      <div class="rlcs-band"><b>${esc(CAT_ICON[card.cat] || '•')}</b>${esc(card.kicker)}<small>${esc(fmtDate(card.date))}</small></div>
      <div class="rlcs-main"><h2 class="rlcs-title" id="rlcs-t">${esc(card.title)}</h2>${card.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="rlcs-choices">${card.choices.map((c, i) => `<button class="rlcs-choice" data-rlcs-choose="${card.id}" data-i="${i}">
        <span class="rlcs-key">${i + 1}</span><span class="rlcs-lbl">${esc(c.label)}</span><span class="rlcs-hints">${hintsHtml(c.hint)}</span></button>`).join('')}</div>
      <div class="rlcs-foot"><span>Career Story · your choice is remembered</span><button class="rlcs-link" data-rlcs-later="${card.id}">Decide later</button></div>
    </div></div>`;
  }

  function outcomeHtml(card, entry) {
    return `<div class="rlcs-scrim" data-rlcs-scrim><div class="rlcs-card" role="dialog" aria-modal="true">
      <div class="rlcs-band"><b>${esc(CAT_ICON[card.cat] || '•')}</b>${esc(card.kicker)}<small>${esc(fmtDate(card.date))}</small></div>
      <div class="rlcs-main"><h2 class="rlcs-title">${esc(card.title)}</h2></div>
      <div class="rlcs-outcome"><div class="rlcs-said">${esc(entry.choice || '')}</div><p>${esc(entry.outcome)}</p>${chipsHtml(entry.chips)}</div>
      <div class="rlcs-foot"><span></span><button class="rlcs-btn" data-rlcs-close autofocus>Continue</button></div>
    </div></div>`;
  }

  // The Hub's own sim screen and the full-time screen after it: nothing of ours may give the result away before you have seen it.
  const watching = () => !!document.querySelector('#office-root .ow-seriessim, #office-root [class*="fulltime"]');
  function modalOpenElsewhere() {
    if (watching()) return true;
    const modal = document.getElementById('modal-root');
    if (modal && modal.childElementCount > 0) return true;
    const ranked = document.getElementById('rlcr-root');
    if (ranked && ranked.childElementCount > 0) return true; // Ranked is showing (or its search / match found box)
    return !!document.querySelector('.ow-full, .match-screen, .drill-overlay, .kickoff-screen, .series-sim, .fulltime');
  }

  // A native "Story" button in the Hub's own nav bar. The Hub rebuilds the nav on every render, so it is re-added each time.
  function syncNav(st) {
    const nav = document.querySelector('#app .navrow .nav') || document.querySelector('#app .nav');
    let btn = nav?.querySelector('button[data-rlcs-nav]');
    if (!st) { btn?.remove(); return; }
    if (!nav) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.rlcsNav = '1';
      btn.title = 'Career Story';
      const after = nav.querySelector('[data-tab="socials"]');
      if (after) after.after(btn); else nav.append(btn);
    }
    const n = st.queue.length + (st.reviewNew != null ? 1 : 0);
    const html = `Story${n ? ` <span class="nav-badge">${n}</span>` : ''}`;
    if (btn.innerHTML !== html) btn.innerHTML = html;
    for (const b of nav.querySelectorAll('button')) {
      if (b === btn) { if (b.classList.contains('active') !== page) b.classList.toggle('active', page); continue; }
      if (page && b.classList.contains('active')) { b.classList.remove('active'); b.dataset.rlcsWasActive = '1'; }
      else if (!page && b.dataset.rlcsWasActive) { b.classList.add('active'); delete b.dataset.rlcsWasActive; }
    }
  }

  function placePage() {
    const pg = root.querySelector('.rlcs-page');
    const row = document.querySelector('#app .navrow');
    if (pg && row) pg.style.top = Math.round(row.getBoundingClientRect().bottom) + 'px';
  }

  let lastPageHtml = '';
  // ---------- the chance to win a sim ----------
  const pct = p => p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : Math.round(p * 100) + '%';
  function verdictOf(v) {
    const p = pct(v.start);
    if (v.w > v.l) return v.start < 0.15 ? `You were given ${p}. You won it anyway.` : v.start < 0.45 ? `An upset: you were given ${p}.` : v.start < 0.6 ? `It was a coin flip at ${p}, and it landed your way.` : `You were favourites at ${p}, and you played like it.`;
    return v.start < 0.15 ? `It was a long shot at ${p}. No shame in this one.` : v.start < 0.45 ? `You were outsiders at ${p}.` : v.start < 0.6 ? `It could have gone either way: you had ${p}.` : `An upset: you were favourites at ${p}.`;
  }
  function oddsHtml(v) {
    const spun = v.spin ? `<p class="spun" style="--wh:${WHEEL_COLOUR[v.spin.k]}"><i></i>${esc(spunText(v.spin))}</p>` : '';
    if (v.over) return `<div class="rlcs-odds done"><p>${esc(verdictOf(v))}</p></div>`;
    const why = `Strength today ${v.us} against ${v.them}`;
    const now = v.w + v.l > 0 ? `${pct(v.start)} before the first game` : (v.bestOf === 1 ? 'One match' : `Best of ${v.bestOf}`);
    return `<div class="rlcs-odds" title="Rating, form and morale of both line-ups. Either team can have a good or a bad day."><b>${esc(pct(v.now))}</b><div class="bar"><i style="width:${Math.round(v.now * 100)}%"></i></div><b class="them">${esc(v.now < 0.01 || v.now > 0.99 ? pct(1 - v.now) : 100 - Math.round(v.now * 100) + '%')}</b>
      <p>${esc(why)} · ${esc(pct(v.game))} to win the next game · ${esc(now)}</p>${spun}</div>`;
  }
  const simLive = () => { try { return !!(typeof seriesSim !== 'undefined' && seriesSim && (seriesSim.busy || (typeof ssRunLive === 'function' && ssRunLive()))); } catch (e) { return false; } };
  const oddsKept = {}; // what was on screen when a game started: the result must not show in the odds before the game has been seen
  // ---------- the wheel: one spin before the first simmed game ----------
  const WHEEL_COLOUR = { none: '#39414f', small: '#1f8f99', good: '#35d0dc', jackpot: '#f2b632', bad: '#d9484d' };
  const WHEEL_NAME = { none: 'Nothing', small: 'Small boost', good: 'Good boost', jackpot: 'Jackpot', bad: 'Bad luck' };
  const WHEEL_ROWS = [['none', 'no change', 65], ['small', 'about +3%', 17], ['good', 'about +6%', 8], ['jackpot', 'about +12%', 3], ['bad', 'about -3%', 7]];
  // The slices, each as big as its share: together they are exactly the chances in the list beside the wheel.
  const SLICES = [['none', 8], ['small', 6], ['none', 8], ['bad', 4], ['none', 8], ['good', 4], ['none', 8], ['small', 6], ['none', 8], ['jackpot', 3], ['none', 8], ['bad', 3], ['none', 8], ['small', 5], ['none', 9], ['good', 4]];
  const SLICE_TEXT = { small: '+3%', good: '+6%', jackpot: '+12%', bad: '-3%' };
  const spunText = p => p.k === 'none' ? 'Wheel: nothing this time' : `Wheel: ${WHEEL_NAME[p.k].toLowerCase()}, ${pct(p.from)} to ${pct(p.to)}`;
  const WHEEL_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8.5"/><path d="M12 13V4.5M12 13l7.4 4.2M12 13l-7.4 4.2"/><path d="M10 1.2h4L12 4.4z" fill="currentColor" stroke="none"/></svg>';
  let wheel = null; // { id, opp, state: 'ready' | 'asking' | 'turning' | 'done', spin }
  const wheelOdds = id => wheel && wheel.id === id && (wheel.state === 'asking' || wheel.state === 'turning'); // the new odds wait until it has stopped
  function wheelSvg() {
    const at = (a, r) => [200 + r * Math.sin(a), 200 - r * Math.cos(a)].map(n => n.toFixed(2)).join(' ');
    let sum = 0;
    const parts = SLICES.map(([k, n], i) => {
      const a = sum / 100 * 2 * Math.PI, b = (sum + n) / 100 * 2 * Math.PI, mid = (sum + n / 2) * 3.6; sum += n;
      return `<path data-i="${i}" d="M200 200L${at(a, 188)}A188 188 0 0 1 ${at(b, 188)}Z" fill="${WHEEL_COLOUR[k]}"/>` + (SLICE_TEXT[k] ? `<text data-i="${i}" class="${k === 'bad' || k === 'small' ? 'light' : ''}" transform="rotate(${mid.toFixed(2)} 200 200) translate(200 50) rotate(90)">${SLICE_TEXT[k]}</text>` : '');
    }).join('');
    return `<svg viewBox="0 0 400 400" role="img" aria-label="The wheel"><circle cx="200" cy="200" r="197" fill="var(--panel-2, #0b0e14)"/><g class="turn">${parts}</g><circle cx="200" cy="200" r="30" fill="var(--panel, #161a24)"/><circle cx="200" cy="200" r="9" fill="var(--text, #fff)"/><path d="M184 0h32l-16 34z" fill="var(--text, #fff)" stroke="var(--panel, #161a24)" stroke-width="3"/></svg>`;
  }
  function wheelSide() {
    const w = wheel, p = w.spin, done = w.state === 'done';
    const said = !done ? '' : p.k === 'none' ? `Your chance stays at ${pct(p.from)}.` : p.k === 'bad' ? 'Not your day. It can still go your way.' : p.k === 'jackpot' ? 'The best one on the wheel. Go and use it.' : 'That helps. It counts for the whole series.';
    return `<h3 id="rlcs-wheel-t" aria-live="polite">${done ? esc(WHEEL_NAME[p.k]) : 'Spin the wheel'}</h3>
      ${done && p.k !== 'none' ? `<div class="from">${esc(pct(p.from))} to ${esc(pct(p.to))}</div>` : ''}
      <p>${done ? esc(said) : `One spin for your series against ${esc(w.opp || 'them')}. It changes your chance in sims, not in games you play yourself.`}</p>
      <ul class="odds">${WHEEL_ROWS.map(([k, what, n]) => `<li class="${done && p.k === k ? 'hit' : ''}"><i style="background:${WHEEL_COLOUR[k]}"></i><span>${WHEEL_NAME[k]}</span><span>${what}</span><span>${n}%</span></li>`).join('')}</ul>
      <div class="go">${done ? '<button type="button" class="rlcs-btn" data-rlcs-wheel="close">Back to the match</button>' : `<button type="button" class="rlcs-btn" data-rlcs-wheel="spin"${w.state === 'ready' ? '' : ' disabled'}>${w.state === 'ready' ? 'Spin' : 'Spinning'}</button>${w.state === 'ready' ? '<button type="button" class="rlcs-btn ghost" data-rlcs-wheel="close">Not now</button>' : ''}`}</div>`;
  }
  function openWheel(id, opp) {
    closeWheel();
    wheel = { id, opp, state: 'ready', spin: null };
    const pop = document.createElement('div');
    pop.className = 'rlcs-wheelpop';
    pop.innerHTML = `<div class="rlcs-wheel" role="dialog" aria-modal="true" aria-labelledby="rlcs-wheel-t"><div class="disc">${wheelSvg()}</div><div class="side">${wheelSide()}</div></div>`;
    document.body.append(pop);
    pop.querySelector('[data-rlcs-wheel="spin"]').focus({ preventScroll: true });
  }
  function closeWheel() {
    if (wheel?.timer) clearTimeout(wheel.timer);
    wheel = null;
    document.querySelectorAll('.rlcs-wheelpop').forEach(e => e.remove());
    try { placeOdds(playerMode() ? story() : null); } catch (e) { /* the sim screen is gone */ }
  }
  function drawWheel() {
    const box = document.querySelector('.rlcs-wheel');
    if (!box || !wheel) return;
    box.classList.toggle('done', wheel.state === 'done');
    box.querySelector('.side').innerHTML = wheelSide();
    box.querySelector('[data-rlcs-wheel]:not(:disabled)')?.focus({ preventScroll: true });
  }
  async function spinWheel() {
    const w = wheel;
    if (!w || w.state !== 'ready') return;
    w.state = 'asking'; drawWheel();
    let r = null;
    try { r = await send({ a: 'spin', id: w.id }); } catch (e) { /* the Hub is busy */ }
    if (wheel !== w) return;
    w.spin = story()?.simView?.[w.id]?.spin || null;
    if (!r?.ok || !w.spin) { closeWheel(); return void showToast(r?.rlcStoryError || 'The wheel is stuck. Try again.', 'error'); }
    const places = SLICES.map(([k], i) => [k, i]).filter(x => x[0] === w.spin.k).map(x => x[1]), hit = places[Math.floor(Math.random() * places.length)];
    const before = SLICES.slice(0, hit).reduce((a, x) => a + x[1], 0), spot = before + SLICES[hit][1] * (0.18 + Math.random() * 0.64);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, time = still ? 0 : 4600, turn = document.querySelector('.rlcs-wheel .turn');
    w.state = 'turning';
    if (turn) {
      turn.getBoundingClientRect(); // from where it stands
      turn.style.transition = time ? `transform ${time}ms cubic-bezier(.12,.7,.1,1)` : 'none';
      turn.style.transform = `rotate(${(360 * 6 - spot * 3.6).toFixed(2)}deg)`;
    }
    w.timer = setTimeout(() => {
      if (wheel !== w) return;
      w.timer = null; w.state = 'done';
      document.querySelectorAll(`.rlcs-wheel .turn [data-i="${hit}"]`).forEach(e => e.classList.add('hit'));
      drawWheel();
      try { placeOdds(story()); } catch (e) { /* the sim screen is gone */ }
    }, time + 120);
  }
  // The button in the bar under the sim screen, next to "Sim game 1".
  function placeWheel(st) {
    const bar = document.querySelector('.mp.ss .mp-bar');
    let tile = document.querySelector('.rlcs-spin'), id = null;
    try { id = typeof seriesSim !== 'undefined' && seriesSim ? seriesSim.fxId : null; } catch (e) { /* another build of the Hub */ }
    if (wheel && (!bar || wheel.id !== id)) closeWheel();
    const v = st && st.settings?.enabled !== false && id != null ? (st.simView || {})[id] : null;
    if (!bar || !v || !v.wheel || simLive()) { tile?.remove(); return; }
    if (tile && tile.parentElement === bar) return;
    tile?.remove();
    tile = document.createElement('button');
    tile.type = 'button'; tile.className = 'mp-tile rlcs-spin';
    tile.innerHTML = `<span class="mp-tile-label">Spin the wheel</span><span class="mp-tile-icon">${WHEEL_ICON}</span>`;
    const first = bar.querySelector('[data-action="ss-play"]') || bar.querySelector('[data-action="ss-sim"]');
    if (first) first.after(tile); else bar.prepend(tile);
  }
  // On the Hub's own Squad tab, under "The manager picks the side": the way to what you can ask about your team-mates.
  function placeSquad(st) {
    const on = !!(st && st.squadView && st.settings?.enabled !== false), note = document.querySelector('#app [data-action="squad-view"]')?.closest('.panel-body')?.querySelector('.panel-note');
    const old = document.querySelector('.rlcs-tosquad');
    if (!on || !note) { old?.remove(); return; }
    if (note.querySelector('.rlcs-tosquad')) return;
    old?.remove();
    const b = document.createElement('button');
    b.className = 'rlcs-tosquad rlcs-sqbtn'; b.type = 'button'; b.textContent = 'Bench, start, sell or sign: ask the manager';
    note.append(b);
  }
  // The match preview: which of your garage presets you drive. The plugin puts it on (garage-pick.txt).
  let carOpen = false;
  const CAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 15l1.6-5.2A2.4 2.4 0 0 1 6.9 8h8.2a3 3 0 0 1 2.2 1l2.6 3 1.3.6c.5.2.8.7.8 1.2V16H3z"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.8" cy="16.5" r="2"/></svg>';
  function placeCar(st) {
    const bar = document.querySelector('.mp .mp-bar'), me = document.querySelector('.mp [data-action="launch-match"]');
    let tile = document.querySelector('.rlcs-car'), pop = document.querySelector('.rlcs-carpop');
    if (!bar || !me || !st || st.settings?.enabled === false) { tile?.remove(); pop?.remove(); carOpen = false; return; }
    const g = st.garage, names = (g?.list || []).map((n, i) => n || `Preset ${i + 1}`), now = g ? (g.pick ? g.pick.i : g.on) : -1;
    const label = names[now] ? `Car: ${names[now]}` : 'Your car';
    if (!tile || tile.parentElement !== bar) { tile?.remove(); tile = document.createElement('button'); tile.type = 'button'; tile.className = 'mp-tile rlcs-car'; me.after(tile); }
    if (tile.dataset.v !== label) { tile.dataset.v = label; tile.innerHTML = `<span class="mp-tile-label">${esc(label)}</span><span class="mp-tile-icon">${CAR}</span>`; }
    tile.setAttribute('aria-expanded', String(carOpen));
    if (!carOpen) { pop?.remove(); return; }
    const html = names.length
      ? `<b>Your garage presets</b><div class="rlcs-carlist">${names.map((n, i) => `<button type="button" class="rlcs-sqbtn${i === now ? ' on' : ''}" data-rlcs-car="${i}" aria-pressed="${i === now}">${esc(n)}</button>`).join('')}</div><p>${g.pick ? 'It goes on as soon as Rocket League is open.' : 'Make or change presets in the garage in Rocket League. They show up here by themselves.'}</p>`
      : '<b>Your garage presets</b><p>They are not here yet. Play one match from here and they show up by themselves.</p>';
    if (!pop || pop.parentElement !== bar) { pop?.remove(); pop = document.createElement('div'); pop.className = 'rlcs-carpop'; bar.append(pop); }
    if (pop.dataset.v !== html) { pop.dataset.v = html; pop.innerHTML = html; }
    const box = bar.getBoundingClientRect(), at = tile.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(box.width - pop.offsetWidth - 8, at.left - box.left + at.width / 2 - pop.offsetWidth / 2)) + 'px';
  }
  // On Socials, when people wrote to you: answer them all in one go. On the tab itself, and in the big window on Home and
  // Notifications.
  function placeThanks(st) {
    const mine = C()?.userPlayerId, posts = C()?.social?.posts || [];
    const open = st && st.settings?.enabled !== false ? posts.filter(p => p.mention && !p.answered && !p.mine && p.targetId === mine && (p.tone !== 'callout' || !p.seen)).length : 0;
    const spots = [];
    if (open >= 2) {
      const list = document.querySelector('#app .x-post')?.parentElement;
      if (list && list.classList.contains('clip-feed')) spots.push(list);
      const feed = document.querySelector('#office-root .xs-feed'), navs = [...document.querySelectorAll('#office-root .xs-nav')];
      if (feed && [0, 2].includes(navs.findIndex(n => n.classList.contains('on')))) spots.push(feed);
    }
    for (const old of document.querySelectorAll('.rlcs-thanks')) if (!spots.includes(old.nextElementSibling)) old.remove();
    for (const spot of spots) {
      let box = spot.previousElementSibling;
      if (!box || !box.classList.contains('rlcs-thanks')) { box = document.createElement('div'); box.className = 'rlcs-thanks'; spot.before(box); }
      if (box.dataset.n === String(open)) continue;
      box.dataset.n = String(open);
      box.innerHTML = `<span>${open} people wrote to you</span><button type="button" class="rlcs-sqbtn" data-rlcs-thanks>Thank everyone</button>`;
    }
  }
  function placeOdds(st) {
    const view = (st && st.settings?.enabled !== false && st.simView) || {};
    for (const b of document.querySelectorAll('[data-action="sim-my"][data-id]')) {
      const v = view[b.dataset.id], text = v && !v.over ? pct(v.now) : '';
      let tag = b.querySelector('.rlcs-tag');
      if (!text) { tag?.remove(); continue; }
      if (!tag) { tag = document.createElement('span'); tag.className = 'rlcs-tag'; const at = b.querySelector('.mc-sub') || b.querySelector('.mc-when') || b.lastElementChild; if (at) at.after(tag); else b.append(tag); }
      const html = `<b>${esc(text)}</b> chance to win`;
      if (tag.dataset.v !== text) { tag.innerHTML = html; tag.dataset.v = text; }
    }
    const pane = document.querySelector('.mp.ss .ft-board') || document.querySelector('.mp.ss');
    if (!pane) return;
    let id = null;
    try { id = typeof seriesSim !== 'undefined' && seriesSim ? seriesSim.fxId : null; } catch (e) { /* another build of the Hub */ }
    const v = id == null ? null : view[id];
    const html = simLive() || wheelOdds(id) ? oddsKept[id] || '' : v ? (oddsKept[id] = oddsHtml(v)) : '';
    let box = document.querySelector('.mp.ss .rlcs-oddsbox');
    if (!html) { box?.remove(); return; }
    const after = document.querySelector('.mp.ss .ss-pills');
    if (!box) { box = document.createElement('div'); box.className = 'rlcs-oddsbox'; if (after) after.after(box); else pane.append(box); }
    if (box.dataset.v !== html) { box.innerHTML = html; box.dataset.v = html; }
  }

  // ---------- transfer talk ----------
  let sureBack = 0;
  function transferBox(c, st, box) {
    const v = st.txView;
    if (!v || st.settings?.enabled === false) return '';
    const day = iso => dayMonth(iso), good = v.streak;
    const rows = [];
    if (v.loan) rows.push(`<div><b>On loan at ${esc(v.loan.club)}</b><div class="rlcs-muted">From ${esc(v.loan.parent)}, until ${esc(day(v.loan.until))} (${esc(v.loan.events)}). ${v.loan.games ? `${esc(v.loan.w)}-${esc(v.loan.l)} in series, ${esc(v.loan.good)} good game${v.loan.good === 1 ? '' : 's'} out of ${esc(v.loan.games)}. Keep it up and they'll want to sign you.` : 'You haven\'t played for them yet.'}</div></div>`);
    if (v.last.length) rows.push(`<div><div class="dots" title="Your last games: filled means good">${v.last.map(x => `<i class="${x ? 'ok' : ''}"></i>`).join('')}</div>
      <div class="rlcs-muted" style="margin-top:5px">${v.loan ? (good > 1 ? `${esc(good)} good games in a row.` : 'Your last games.') : good >= 3 ? `${esc(good)} good games in a row. People are calling ${esc(v.agent)}.` : good === 2 ? 'Two good games in a row. One more and somebody calls.' : good === 1 ? 'One good game. Three in a row gets you noticed.' : 'Three good games in a row get you noticed.'}</div></div>`);
    if (!v.loan && v.watch.length) rows.push(v.watch.map(w => `<div class="club ${w.hot ? 'hot' : ''}"><b>${esc(w.name)}</b><small>${esc(w.hot ? 'very interested' : 'watching')} · ${esc(w.rank)}</small></div>`).join(''));
    else if (!v.loan) rows.push('<div class="rlcs-muted">Nobody is watching you right now.</div>');
    if (v.talk) rows.push(`<div class="rlcs-muted">Waiting for ${esc(v.club)} to answer about the loan to ${esc(v.talk)}.</div>`);
    if (v.search) rows.push(`<div class="rlcs-muted">${esc(v.agent)} is looking for a loan.</div>`);
    const w = v.window;
    if (w.open ? w.closes : w.opens) rows.push(`<div class="rlcs-muted">${w.open ? 'Clubs can buy until ' + esc(day(w.closes)) : 'The transfer window opens on ' + esc(day(w.opens)) + '. Loans are possible any time there are matches left'}.</div>`);
    if (!v.loan && v.region === 'home') rows.push('<div class="rlcs-muted">Only clubs from your own region may bid for you. You can change that under Agency, Contract.</div>');
    const btn = (what, label) => `<button class="rlcs-btn ghost" data-rlcs-tx="${what}">${esc(label)}</button>`;
    const btns = [v.can.loan && btn('loan', 'Ask for a loan'), v.can.release && btn('release', 'Ask to be released'), v.can.back && btn('back', Date.now() - sureBack < 6000 ? 'Sure? Click again' : 'End the loan early')].filter(Boolean).join('');
    if (btns) rows.push(`<div class="rlcs-rlinks" style="margin-top:2px">${btns}</div>`);
    return box('Transfer talk', `<div class="rlcs-tx">${rows.join('')}</div>`, w.open ? 'Window open' : 'Window closed');
  }
  // ---------- your squad ----------
  // Everybody in your team with what they have been doing, and what you can ask about them. Opened one at a time.
  let sqOpen = null, sqKind = '', sqMarket = false, sqBusy = false;
  const FEEL = { beef: 'bad blood', close: 'close friends', friendly: 'you get on well', warm: 'you get on', cold: 'a bit cold', hostile: 'can\'t stand you' };
  function squadBox(c, st, box) {
    const v = st.squadView;
    if (!v || !v.list || st.settings?.enabled === false) return '';
    const day = iso => dayMonth(iso), btn = (act, label, off) => `<button class="rlcs-sqbtn${sqKind === act ? ' on' : ''}" data-rlcs-sq="${esc(act)}"${off || sqBusy ? ' disabled' : ''}>${esc(label)}</button>`;
    const starters = v.list.filter(x => x.start && !x.me), out = [];
    if (v.last) out.push(`<div class="rlcs-said ${v.last.ans === 'yes' ? 'yes' : v.last.ans === 'no' ? 'no' : ''}"><small>${esc([v.last.by, v.last.by === v.last.name ? '' : 'about ' + v.last.name, day(v.last.date)].filter(Boolean).join(' · ').replace(/^about/, 'About'))}</small>${esc(v.last.text)}</div>`);
    const row = x => {
      const on = sqOpen === x.id && !x.me, bits = [];
      if (x.away) bits.push('can\'t play right now');
      if (x.bench) bits.push(`<i>benched because you asked${x.bench.n ? ` (${esc(x.bench.w)}-${esc(x.bench.n - x.bench.w)} since)` : ''}</i>`);
      if (x.sale) bits.push('<i>for sale</i>');
      if (x.games) bits.push(`${esc(x.g)} goals, ${esc(x.a)} assists, ${esc(x.v)} saves a game`); else if (!x.bench) bits.push('no games lately');
      if (x.form) bits.push(`form ${x.form > 0 ? '+' : ''}${esc(x.form)}`);
      if (!x.me && FEEL[x.feel]) bits.push(FEEL[x.feel]);
      const head = `<b>${esc(x.name)}${x.me ? ' (you)' : ''}</b><span class="r">${esc(x.rating)}</span><small>${bits.join(' · ')}</small>`;
      if (x.me) return `<div class="rlcs-mate"><button tabindex="-1" style="cursor:default">${head}</button></div>`;
      const can = x.can || {}, acts = [can.bench && btn('bench', 'Ask to bench'), can.start && btn('start', 'Ask to start'), can.back && btn('back', 'Ask to bring back'), can.sell && btn('sell', 'Ask to sell'),
        btn('train', 'Practise together', !can.train), btn('word', 'Have a word', !can.word), btn('chat', 'Message')].filter(Boolean);
      let more = '';
      if (on && sqKind === 'start' && starters.length) more = `<p>In place of:</p><div class="rlcs-sqbtns">${starters.map(m => btn('go:start:' + m.id, m.name)).join('')}</div>`;
      else if (on && ['bench', 'sell', 'word'].includes(sqKind)) more = `<p>${sqKind === 'word' ? 'What about?' : 'What do you tell ' + esc(v.mgr || 'the manager') + '?'}</p><div class="rlcs-sqbtns">${Object.entries(v.why || {}).map(([k, label]) => btn('go:' + sqKind + ':' + k, label)).join('')}</div>`;
      return `<div class="rlcs-mate ${on ? 'on' : ''}"><button data-rlcs-sqopen="${esc(x.id)}" aria-expanded="${on}">${head}</button>${on ? `<div class="do"><div class="rlcs-sqbtns">${acts.join('')}</div>${more}</div>` : ''}</div>`;
    };
    out.push('<div class="lab">Starting</div>', ...v.list.filter(x => x.start).map(row));
    const rest = v.list.filter(x => !x.start);
    if (rest.length) out.push('<div class="lab">On the bench</div>', ...rest.map(row));
    const plans = [], when = v.opens ? ' on ' + day(v.opens) : '';
    if (v.deal) plans.push(`Win the next series and outplay ${v.deal.name}, and ${v.deal.inName} takes that place.`);
    if (v.sale) plans.push(v.sale.ready || !when ? `${v.mgr} is looking for a club for ${v.sale.name}.` : `${v.sale.name} can be sold when the window opens${when}.`);
    if (v.sign) plans.push(v.sign.ready || !when ? `${v.mgr} is trying to sign ${v.sign.name}.` : `${v.mgr} goes for ${v.sign.name} when the window opens${when}.`);
    if (v.scout) plans.push(`${v.mgr} is having ${v.scout.name} watched.`);
    if (plans.length) out.push('<div class="lab">Going on</div>', ...plans.map(t => `<div class="rlcs-muted">${esc(t)}</div>`));
    if (v.loan) out.push('<div class="rlcs-muted">You are here on loan, so buying and selling is not up for discussion.</div>');
    else if (v.mgr && v.market && v.market.length && !v.sign && !v.scout) {
      out.push(`<div class="rlcs-sqbtns" style="margin-top:8px"><button class="rlcs-sqbtn${sqMarket ? ' on' : ''}" data-rlcs-sq="market" aria-expanded="${sqMarket}">Suggest a signing</button></div>`);
      if (sqMarket) out.push(...v.market.map(x => `<div class="rlcs-mate on"><button data-rlcs-sq="go:sign:${esc(x.id)}"${sqBusy ? ' disabled' : ''} title="Suggest ${esc(x.name)} to ${esc(v.mgr)}"><b>${esc(x.name)}</b><span class="r">${esc(x.rating)}</span><small>${esc(x.club ? x.club + ' · about ' + x.fee : 'No club, no fee')}${x.friend ? ' · you get on' : ''}</small></button></div>`),
        '<div class="rlcs-muted">Somebody else in mind? Tell your manager in Chats: "sign" and the name.</div>');
    }
    return box('Your squad', `<div class="rlcs-squad">${out.join('')}</div>`, v.mgr ? esc('Manager: ' + v.mgr) : '');
  }
  async function squadDo(act) {
    if (sqBusy) return;
    if (act === 'market') { sqMarket = !sqMarket; return void paint(); }
    if (act === 'chat') {
      const key = 'p' + sqOpen, talk = window.__rlcTalkUi;
      if (!talk) return;
      page = false; document.body.classList.remove('rlcs-page-open'); lastShown = Date.now(); paint();
      try { if (!(story()?.dms || {})[key]) await send({ a: 'dm-start', key }); talk.open(key); } catch (e) { /* the Hub is busy */ }
      return;
    }
    if (['bench', 'sell', 'word', 'start'].includes(act)) { sqKind = sqKind === act ? '' : act; return void paint(); }
    const [, kind, x] = /^go:(\w+):(\w+)$/.exec(act) || [null, act, null];
    const ask = { a: 'squad', what: kind, id: kind === 'sign' ? Number(x) : sqOpen };
    if (kind === 'start') ask.forId = Number(x); else if (kind !== 'sign' && x) ask.why = x;
    sqBusy = true; paint();
    try {
      const r = await send(ask);
      if (!r?.ok) showToast(r?.rlcStoryError || 'Not now.', 'error');
      else { sqKind = ''; if (kind === 'sign') sqMarket = false; }
    } catch (e) { /* the Hub is busy */ } finally { sqBusy = false; }
    lastPageHtml = ''; paint();
    const said = root.querySelector('.rlcs-said'), side = root.querySelector('.rlcs-side');
    if (said && side && said.getBoundingClientRect().top < side.getBoundingClientRect().top) said.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  // ---------- your part in the club, your own events, the trophy cabinet ----------
  let pageTab = 'story', clubBusy = false, kitPick = '', draft = { rows: 2 }, sureDel = null, ideaNo = 0;
  const TABS = [['story', 'Story'], ['club', 'Your club'], ['own', 'Your events'], ['cups', 'Trophies']];
  const WHENS = [['any', 'Some day soon'], ['win', 'After a win'], ['loss', 'After a loss'], ['big', 'Before a big match'], ['event', 'After a tournament']];
  const EFFECTS = [['none', 'Nothing'], ['fansUp', 'More fans'], ['fansDown', 'Fewer fans'], ['moraleUp', 'Better mood'], ['moraleDown', 'Worse mood'], ['formUp', 'Better form'], ['formDown', 'Worse form'], ['moneyUp', 'Earn money'], ['moneyDown', 'Costs money'], ['matesUp', 'Team likes it'], ['matesDown', 'Team hates it']];
  const NAMES = [['mate', 'team-mate'], ['mate2', 'other team-mate'], ['manager', 'manager'], ['opponent', 'opponent'], ['rival', 'rival'], ['club', 'club']];
  const IDEAS = [
    { title: 'The food bet', text: '{mate} bets you a week of dinners that you can\'t score in the next series. {mate2} is already writing down what to order.', when: 'any', c: [['Take the bet', 'You shake on it. Now you really have to score.', 'formUp'], ['Laugh it off', '"I don\'t take money from friends." {mate} calls you scared for the rest of the day.', 'matesUp']] },
    { title: 'The {opponent} handshake', text: 'You beat {opponent}, and one of them walks past your hand without looking. The cameras got all of it.', when: 'win', c: [['Say nothing', 'You shrug and walk on. The clip does the talking.', 'fansUp'], ['Post the clip', 'Two million views by midnight. They are not happy with you.', 'fansUp'], ['Go and talk to them', 'They say sorry. They had a bad day. You know the feeling.', 'moraleUp']] },
    { title: 'A quiet drive home', text: 'Nobody says anything in the car. Then {manager} turns the radio off and asks who wants to go first.', when: 'loss', c: [['"That was me."', 'It goes quiet again, but a better kind of quiet.', 'matesUp'], ['Look out of the window', '{mate} talks instead. You wish you had.', 'moraleDown']] },
    { title: 'Lucky socks', text: 'It\'s an hour until the match, and your lucky socks are at home. {mate} thinks this is the funniest thing that has ever happened.', when: 'big', c: [['Send somebody to get them', 'A taxi brings one pair of socks across the city. Worth it.', 'moneyDown'], ['Play without them', 'You keep looking at your feet for the first two minutes, and then you forget about it.', 'formUp']] }
  ];
  const typingOwn = () => { const a = document.activeElement; return !!(a && root.contains(a) && a.form && a.form.id === 'rlcs-own' && a.matches('input, textarea, select')); };
  // What you have written so far is kept here, so drawing the page again never eats it.
  function fillOwn() {
    const f = root.querySelector('#rlcs-own');
    if (!f) return;
    for (const e of f.elements) if (e.name) { if (e.type === 'checkbox') e.checked = !!draft[e.name]; else if (draft[e.name] != null) e.value = draft[e.name]; }
  }
  function onInput(event) {
    const e = event.target;
    if (!e || !e.form || e.form.id !== 'rlcs-own' || !e.name) return;
    draft[e.name] = e.type === 'checkbox' ? e.checked : e.value; draft.dirty = true; // yours now
    if (e.type === 'text' || e.tagName === 'TEXTAREA') draft.at = e.name;
  }
  const clubAct = (a, label, off, ghost) => `<button type="button" class="rlcs-btn${ghost ? ' ghost' : ''}" data-rlcs-fund="${esc(a)}"${off || clubBusy ? ' disabled' : ''}>${esc(label)}</button>`;
  function clubPane(c, st) {
    const v = st.clubView;
    if (!v) return '<div class="rlcs-empty"><b>You need a club for this</b>Sign for one and this page fills up.</div>';
    const cap = v.captain, w = v.words, f = v.fund, mgr = ((c.teams || []).find(t => t.id === c.userTeamId) || {}).manager?.name || 'your manager';
    const needs = cap.needs.map(n => `<li class="${n.ok ? 'ok' : ''}"><i aria-label="${n.ok ? 'Done' : 'Not yet'}">${n.ok ? '✓' : '○'}</i><div>${esc(n.t)}${n.tip && !n.ok ? `<small>${esc(n.tip)}</small>` : ''}</div><small>${esc(n.now || '')}</small></li>`).join('');
    const captain = cap.on
      ? `<h3>You are the captain</h3><p>${cap.since ? `Captain of ${esc(cap.club)} since ${esc(dayMonthYear(cap.since))}.` : ''}${cap.vice ? ` ${esc(cap.vice)} is your vice-captain.` : ''} You give the talk before quarterfinals, semifinals and finals. The right words put your team-mates in better form, and the wrong ones do the opposite.</p>
        ${cap.warned ? `<div class="rlcs-word"><b>${esc(mgr)} is thinking about taking it away.</b><small>You have about three weeks to fix it. Look at what is missing here.</small></div>` : ''}
        ${cap.talks ? `<div class="rlcs-stats"><div class="rlcs-stat"><b>${esc(cap.talks)}</b><span>Team talks</span></div><div class="rlcs-stat"><b>${esc(cap.talkWins)}</b><span>Won after</span></div></div>` : ''}
        ${cap.warned ? `<ul class="rlcs-needs" style="margin-top:10px">${needs}</ul>` : ''}`
      : `<h3>Captain</h3><p>${cap.old ? `${esc(cap.old)} is the captain of ${esc(cap.club)}. ` : ''}When all of this is true, ${esc(mgr)} will ask you.</p><ul class="rlcs-needs">${needs}</ul>`;
    const words = `<h3>Your word</h3><p>${w.open.length || w.done.length ? 'What you promised in public. It comes back when the tournament is over.' : 'Say "we\'re winning the Major" in an interview or in a post of yours, and it\'s written down here. People will come back to it.'}</p>
      ${w.open.map(x => `<div class="rlcs-word">"${esc(x.quote)}"<small>${esc(x.event)} · you promised to ${esc(x.what)}${x.now ? ' · ' + esc(x.now) : ''}</small></div>`).join('')}
      ${w.done.length ? `<ul class="rlcs-needs">${w.done.map(x => `<li class="${x.ok ? 'ok' : ''}"><i>${x.ok ? '✓' : '✗'}</i><div>${esc(x.what[0].toUpperCase() + x.what.slice(1))}, ${esc(x.event)}</div><small>${x.ok ? 'kept' : 'broken'}</small></li>`).join('')}</ul>` : ''}
      ${w.kept + w.broken > 0 ? `<div class="rlcs-muted" style="margin-top:8px">${esc(w.kept)} kept, ${esc(w.broken)} broken.</div>` : ''}`;
    const buys = !f ? '' : `<h3>Your money in the club</h3><p>You have ${esc(f.balance)}. This is your own money, and you see here what came of it.</p>
      <div class="rlcs-buys">${f.items.map(x => `<div class="rlcs-buy"><b>${esc(x.title)}</b><span>${esc(x.text)}</span>
        ${x.pick && !x.why ? `<div class="rlcs-sqbtns">${Object.entries(x.pick).map(([k, t]) => `<button type="button" class="rlcs-sqbtn${kitPick === k ? ' on' : ''}" aria-pressed="${kitPick === k}" data-rlcs-fund="look:${esc(k)}">${esc(t.split(',')[0])}</button>`).join('')}</div>` : ''}
        ${x.why ? `<small class="rlcs-muted">${esc(x.why)}</small>` : ''}${clubAct('buy:' + x.k, 'Pay ' + x.money, !!x.why || x.pick && !kitPick, !!x.why)}</div>`).join('')}</div>
      ${f.log.length ? `<div class="rlcs-hist">${f.log.map(x => `<div><time>${esc(dayMonth(x.date))}</time><span>${esc(x.t)}</span></div>`).join('')}</div>` : ''}`;
    return `<div class="rlcs-panes"><section>${captain}</section><section>${words}</section><section class="wide">${buys}</section></div>`;
  }
  function ownPane(st) {
    const list = ((st.own || {}).list || []).slice().reverse(), opt = (all, name, label) => `<select name="${name}" aria-label="${label}">${all.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>`;
    const b = (a, label) => `<button type="button" class="rlcs-sqbtn" data-rlcs-own="${esc(a)}"${clubBusy ? ' disabled' : ''}>${esc(label)}</button>`;
    const row = i => `<div class="pick"><label>Choice ${i + 1}<input type="text" name="c${i}t" maxlength="90" autocomplete="off" placeholder="${i ? 'Another thing you could do' : 'What you could do'}"></label>
      <label>What happens then<input type="text" name="c${i}then" maxlength="300" autocomplete="off" placeholder="You can leave this empty"></label><label>What it does${opt(EFFECTS, `c${i}fx`, `What choice ${i + 1} does`)}</label></div>`;
    const form = `<h3>${draft.id ? 'Change your event' : 'Write your own event'}</h3><p>Write what happens and what you could do about it. It turns up in your career later, like any other story card.</p>
      <form id="rlcs-own" class="rlcs-own" autocomplete="off">
        <label>Title<input type="text" name="title" maxlength="70" placeholder="The food bet"></label>
        <label>What happens<textarea name="text" maxlength="700" placeholder="{mate} bets you a week of dinners that you can't score in the next series."></textarea></label>
        <div><div class="rlcs-muted" style="margin-bottom:6px">Put in a name from your career:</div><div class="rlcs-sqbtns">${NAMES.map(([k, t]) => b('ins:' + k, t)).join('')}</div></div>
        ${Array.from({ length: draft.rows }, (_, i) => row(i)).join('')}
        ${draft.rows < 4 ? `<div class="rlcs-sqbtns">${b('more', 'Add another choice')}</div>` : ''}
        <div class="when"><label>When${opt(WHENS, 'when', 'When it turns up')}</label><label class="again"><input type="checkbox" class="rlcs-tog" name="again">It can happen again</label></div>
        <div class="rlcs-rlinks"><button type="submit" class="rlcs-btn" style="flex:none"${clubBusy ? ' disabled' : ''}>${draft.id ? 'Save the change' : 'Save this event'}</button><button type="button" class="rlcs-btn ghost" style="flex:none" data-rlcs-own="${draft.id ? 'cancel' : 'idea'}">${draft.id ? 'Cancel' : 'Show me an example'}</button>${draft.id ? '' : '<button type="button" class="rlcs-btn ghost" style="flex:none" data-rlcs-own="cancel">Clear</button>'}</div>
      </form>`;
    const plain = x => String(x).replace(/\{(\w+)\}/g, (m, k) => { const n = NAMES.find(v => v[0] === k.toLowerCase()); return n ? `[${n[1]}]` : m; });
    const mine = list.length ? list.map(e => `<article><b>${esc(plain(e.title))}</b><small>${esc(plain(e.text).length > 130 ? plain(e.text).slice(0, 127) + '...' : plain(e.text))}</small><small>${esc((WHENS.find(x => x[0] === e.when) || WHENS[0])[1])}${e.again ? ', can happen again' : ''} · ${e.n ? `happened ${e.n === 1 ? 'once' : esc(e.n) + ' times'}` : 'hasn\'t happened yet'}</small>
        <div class="rlcs-sqbtns">${b('now:' + e.id, 'Play it now')}${b('edit:' + e.id, 'Change')}${b('del:' + e.id, sureDel === e.id ? 'Really delete it?' : 'Delete')}</div></article>`).join('') : '<p>Nothing here yet. Once you save an event, you can play it, change it or delete it here.</p>';
    return `<div class="rlcs-panes"><section class="wide">${form}</section><section class="wide"><h3>Your events</h3><div class="rlcs-mine">${mine}</div></section></div>`;
  }
  function cupsPane(st) {
    const list = (st.cabinet || []).slice().reverse(), ICON = { title: '🏆', final: '🥈', award: '⭐', season: '🏅' };
    if (!list.length) return '<div class="rlcs-empty"><b>The cabinet is still empty</b>Win a tournament, reach a final or take an award, and it stands here for the rest of your career.</div>';
    const seasons = [...new Set(list.map(x => x.season))].sort((a, b) => b - a);
    const what = x => x.k === 'title' ? 'Champion' : x.k === 'final' ? 'Runner-up' : x.k === 'award' ? [x.at, x.value].filter(Boolean).join(' · ') : 'RLCS Awards';
    return seasons.map(s => `<div class="rlcs-season">Season ${esc(s)}</div><div class="rlcs-cups">${list.filter(x => x.season === s).map(x => `<div class="rlcs-cup ${x.big && x.k !== 'final' ? 'big' : ''}"><i>${ICON[x.k] || '🏅'}</i><b>${esc(x.name)}</b><small>${esc(what(x))}</small><small>${esc([x.club, x.date ? dayMonthYear(x.date) : ''].filter(Boolean).join(' · '))}${x.goals != null ? `<br>${esc(x.goals)} goal${x.goals === 1 ? '' : 's'}, ${esc(x.saves)} save${x.saves === 1 ? '' : 's'}` : ''}</small></div>`).join('')}</div>`).join('');
  }
  async function clubDo(ask, done) {
    if (clubBusy) return null;
    clubBusy = true; lastPageHtml = ''; paint();
    let r = null;
    try { r = await send(ask); if (!r?.ok) showToast(r?.rlcStoryError || 'Not now.', 'error'); else if (done) done(); }
    catch (e) { /* the Hub is busy */ } finally { clubBusy = false; }
    lastPageHtml = ''; paint();
    return r;
  }
  const redrawPage = () => { lastPageHtml = ''; paint(); };
  function fundClick(act) {
    const [k, x] = act.split(':');
    if (k === 'look') { kitPick = kitPick === x ? '' : x; return redrawPage(); }
    return void clubDo({ a: 'club', what: x, pick: x === 'kit' ? kitPick : '' }, () => { if (x === 'kit') kitPick = ''; });
  }
  function ownClick(act) {
    const [k, x] = act.split(':'), list = (story()?.own || {}).list || [];
    if (k === 'more') { draft.rows = Math.min(4, draft.rows + 1); return redrawPage(); }
    if (k === 'cancel') { draft = { rows: 2 }; return redrawPage(); }
    if ((k === 'idea' || k === 'edit') && draft.dirty) { root.querySelector('.rlcs-feed')?.scrollTo({ top: 0 }); return void showToast('You have something unsaved. Save it or clear it first.', 'error'); }
    const load = (e, id) => { draft = { rows: Math.max(2, Math.min(4, e.choices.length)), id, title: e.title, text: e.text, when: e.when, again: !!e.again }; e.choices.forEach((c, i) => { draft[`c${i}t`] = c.t; draft[`c${i}then`] = c.then; draft[`c${i}fx`] = c.fx; }); redrawPage(); };
    if (k === 'idea') {
      const e = IDEAS[ideaNo++ % IDEAS.length];
      load({ title: e.title, text: e.text, when: e.when, choices: e.c.map(([t, then, fx]) => ({ t, then, fx })) }); return;
    }
    if (k === 'ins') {
      const f = root.querySelector('#rlcs-own'), name = f && f.elements[draft.at] ? draft.at : 'text', e = f && f.elements[name];
      if (!e) return;
      const a = e.selectionStart ?? e.value.length, z = e.selectionEnd ?? a, put = `{${x}}`;
      e.value = e.value.slice(0, a) + put + e.value.slice(z); draft[name] = e.value; draft.dirty = true;
      e.focus(); e.setSelectionRange(a + put.length, a + put.length);
      return;
    }
    const e = list.find(v => v.id === Number(x));
    if (!e) return;
    if (k === 'edit') { load(e, e.id); root.querySelector('.rlcs-feed')?.scrollTo({ top: 0 }); return; }
    if (k === 'del') {
      if (sureDel !== e.id) { sureDel = e.id; redrawPage(); setTimeout(() => { if (sureDel === e.id) { sureDel = null; if (page && pageTab === 'own' && !typingOwn()) redrawPage(); } }, 6000); return; }
      sureDel = null; if (draft.id === e.id) draft = { rows: 2 };
      return void clubDo({ a: 'own', what: 'del', id: e.id });
    }
    if (k === 'now') clubDo({ a: 'own', what: 'now', id: e.id }).then(r => {
      const card = r?.ok && (story()?.queue || []).find(v => v.key === 'own_event');
      if (card) { dismissed.delete(card.id); returnToPage = page; page = false; document.body.classList.remove('rlcs-page-open'); showCard(card); }
    });
  }
  function ownSave() {
    const choices = Array.from({ length: draft.rows }, (_, i) => ({ t: draft[`c${i}t`] || '', then: draft[`c${i}then`] || '', fx: draft[`c${i}fx`] || 'none' }));
    clubDo({ a: 'own', what: 'add', id: draft.id, title: draft.title || '', text: draft.text || '', when: draft.when || 'any', again: !!draft.again, choices },
      () => { const changed = draft.id; draft = { rows: 2 }; showToast(changed ? 'Changed.' : 'Saved. It will turn up later, or play it now.'); });
  }
  function onSubmit(event) {
    if (!event.target || event.target.id !== 'rlcs-own') return;
    event.preventDefault(); event.stopPropagation();
    ownSave();
  }

  let txBusy = false;
  async function transferAsk(what) {
    if (txBusy) return;
    if (what === 'back' && Date.now() - sureBack >= 6000) { sureBack = Date.now(); lastPageHtml = ''; paint(); setTimeout(() => { if (Date.now() - sureBack >= 5900) { lastPageHtml = ''; paint(); } }, 6100); return; }
    sureBack = 0; txBusy = true;
    try {
      const r = await send({ a: 'transfer', what });
      if (!r?.ok) showToast(r?.rlcStoryError || 'Not now.', 'error');
      else {
        const card = (story()?.queue || []).find(x => x.key === (what === 'release' ? 'ask_release' : what === 'back' ? 'loan_end' : ''));
        if (card) { dismissed.delete(card.id); returnToPage = page; page = false; document.body.classList.remove('rlcs-page-open'); showCard(card); return; }
      }
    } catch (e) { /* the Hub is busy */ } finally { txBusy = false; }
    lastPageHtml = ''; paint();
  }

  // Another career is open: nothing this window remembers about the last one (cards put off, which messages were shown, the
  // page you were on) may be taken for the new one, whose cards and messages count from 1 again.
  let careerShown = null;
  function newCareer(c, st) {
    if (!c || !st) return;
    const now = { save: typeof S !== 'undefined' && S ? S.saveId : null, id: st.careerId || null }, was = careerShown;
    careerShown = now;
    if (!was || (was.save === now.save && (!was.id || !now.id || was.id === now.id))) return;
    dismissed = new Set(); toastSeen = null; openCardId = null; returnToPage = false; page = false;
    pageTab = 'story'; draft = { rows: 2 }; kitPick = ''; sureDel = null; review = null; reviewAuto = false; filter = 'All'; sureBack = 0; sqOpen = null; sqKind = ''; sqMarket = false; lastPageHtml = ''; root.innerHTML = '';
    for (const k of Object.keys(oddsKept)) delete oddsKept[k];
    closeWheel();
    document.dispatchEvent(new Event('rlcs-career'));
  }
  function paint() {
    const st = story();
    const c = career();
    newCareer(c, st);
    try { placeOdds(playerMode() ? st : null); } catch (e) { /* the Hub drew something else */ }
    try { placeCar(playerMode() ? st : null); } catch (e) { /* the Hub drew something else */ }
    try { placeWheel(playerMode() ? st : null); } catch (e) { /* the Hub drew something else */ }
    try { placeThanks(playerMode() ? st : null); } catch (e) { /* the Hub drew something else */ }
    try { placeSquad(playerMode() ? st : null); } catch (e) { /* the Hub drew something else */ }
    const ok = !!(c && playerMode() && st && document.querySelector('#app .navrow'));
    syncNav(ok ? st : null);
    document.body.classList.toggle('rlcs-page-open', ok && page);
    if (!ok) { root.innerHTML = ''; lastPageHtml = ''; page = false; review = null; openCardId = null; return; }
    if (openCardId != null) return; // a card or outcome is on screen
    if (page) {
      // You are writing an event of your own: nothing is drawn again under your hands.
      if (lastPageHtml && review == null && typingOwn() && root.querySelector('.rlcs-page')) return void placePage();
      const shown = review == null ? null : review === 'live' ? st.reviewLive : (st.reviews || {})[review];
      if (review != null && !shown) review = null;
      const html = shown ? reviewHtml(c, st, shown) : pageHtml(c, st);
      if (html !== lastPageHtml || !root.querySelector('.rlcs-page')) {
        const feed = root.querySelector('.rlcs-feed'), side = root.querySelector('.rlcs-side'), rev = root.querySelector('.rlcs-rev');
        const keep = [feed?.scrollTop || 0, side?.scrollTop || 0, rev && rev.dataset.season === String(review) ? rev.scrollTop : 0];
        // Drawn again after a click: no fade, and the keyboard stays on the button you were on.
        const again = !!root.querySelector('.rlcs-page'), at = root.contains(document.activeElement) ? document.activeElement : null;
        const key = at && [...at.attributes].find(x => x.name.startsWith('data-rlcs-') && x.value);
        root.innerHTML = html;
        lastPageHtml = html;
        fillOwn();
        if (again) root.querySelector('.rlcs-page').style.animation = 'none';
        if (key) try { root.querySelector(`[${key.name}="${CSS.escape(key.value)}"]`)?.focus({ preventScroll: true }); } catch (e) { /* gone */ }
        const f2 = root.querySelector('.rlcs-feed'), s2 = root.querySelector('.rlcs-side'), r2 = root.querySelector('.rlcs-rev');
        if (r2) r2.scrollTop = keep[2];
        if (f2) f2.scrollTop = keep[0];
        if (s2) s2.scrollTop = keep[1];
      }
      placePage();
      return;
    }
    if (root.innerHTML) { root.innerHTML = ''; lastPageHtml = ''; }
    if (st.settings?.popups !== false && !busy && !modalOpenElsewhere() && c.pendingMatch == null && !c.liveGame && Date.now() - lastShown > 1500) {
      // A season has just ended: its review first, then the new season's first decision.
      if (st.reviewNew != null && (st.reviews || {})[st.reviewNew]) { page = true; review = st.reviewNew; reviewAuto = true; return void paint(); }
      const next = st.queue.find(card => !dismissed.has(card.id));
      if (next) showCard(next);
    }
  }

  function showCard(card) {
    openCardId = card.id;
    root.innerHTML = cardHtml(card);
    root.querySelector('.rlcs-choice')?.focus({ preventScroll: true });
  }

  function closeCard() {
    openCardId = null;
    lastShown = Date.now();
    if (returnToPage) { returnToPage = false; page = true; }
    paint();
  }

  function matchesBox(c, st, box) {
    const season = ((st.rl || {}).season || {})[c.season];
    if (!season || !season.m) return '';
    return box('Your matches', `<div class="rlcs-stats four">
      <div class="rlcs-stat"><b>${esc(season.m)}</b><span>Played</span></div>
      <div class="rlcs-stat"><b>${esc(season.g)}</b><span>Goals</span></div>
      <div class="rlcs-stat"><b>${esc(season.a)}</b><span>Assists</span></div>
      <div class="rlcs-stat"><b>${esc(season.mech)}</b><span>Mechs</span></div></div>
      ${season.mi ? `<div class="rlcs-muted" style="margin-top:8px">${esc(season.mi)} goal${season.mi === 1 ? '' : 's'} conceded off your mistakes this season.</div>` : ''}`, 'Season ' + esc(c.season));
  }

  function beefsHtml(c, st) {
    const list = Object.values(st.beefs || {});
    if (!list.length) return '';
    return `<div class="rlcs-beefs">${list.map(b => `<div><span><b>Beef</b> with ${esc(b.name)}</span><span class="rlcs-muted">${esc(((c.teams || []).find(t => t.id === b.teamId) || {}).name || '')}</span></div>`).join('')}</div>`;
  }

  function photoBox(c, st, box) {
    const set = st.settings || {};
    const pic = st.photoPng || c.profile?.avatar || '';
    const custom = st.photoSrc === 'custom';
    return box('Your picture in matches', `<div class="rlcs-set" style="margin-bottom:12px"><label>Show my picture in-game <input type="checkbox" class="rlcs-tog" data-rlcs-set="photo" ${set.photo !== false ? 'checked' : ''}></label></div>
      <div class="rlcs-photo">${pic ? `<img src="${esc(pic)}" alt="">` : '<div class="rlcs-nopic">No picture</div>'}
        <div class="rlcs-pbtns"><button class="rlcs-btn ghost" data-rlcs-photo="pick">Choose image…</button>
        ${custom ? '<button class="rlcs-btn ghost" data-rlcs-photo="socials">Use my Socials picture</button>' : ''}</div></div>
      <div class="rlcs-muted" style="margin-top:9px">${custom ? 'Using an image you chose.' : c.profile?.avatar ? 'Using your Socials profile picture.' : 'Set a Socials profile picture, or choose an image.'} Shows on the scoreboard and goal replays, like the pros.</div>`);
  }

  function pageHtml(c, st) {
    const me = (c.players || []).find(p => p.id === c.userPlayerId) || {};
    const season = (st.seasons || {})[c.season] || { w: 0, l: 0, goals: 0, cards: 0 };
    const rival = st.rival ? (c.players || []).find(p => p.id === st.rival.id) : null;
    const rivalClub = rival ? (c.teams || []).find(t => t.id === rival.teamId) : null;
    const cats = ['All', ...new Set(st.log.map(e => e.cat))];
    const shown = st.log.filter(e => filter === 'All' || e.cat === filter);
    const bySeason = new Map();
    for (const e of shown) { if (!bySeason.has(e.season)) bySeason.set(e.season, []); bySeason.get(e.season).push(e); }
    const flags = st.flags || {};
    const threads = [];
    if (flags.comebackArmed) threads.push('A comeback is waiting to be written.');
    if (flags.talkedBig) threads.push('You called yourselves the best team in the region. People remember.');
    if (flags.recallPromised) threads.push(`${c.teams?.find(t => t.id === me.teamId)?.manager?.name || 'The manager'} promised you your spot back.`);
    if (flags.feud) threads.push(`Things are still cold with ${flags.feudWith || 'a teammate'}.`);
    if (flags.promisedTrophies) threads.push('You promised trophies when you arrived.');
    if (flags.promisedResponse) threads.push('You promised a response next series.');
    if (flags.bogeyPlan) threads.push(`You have a special game plan for ${flags.bogeyPlan}.`);
    if (flags.shotcaller) threads.push('You are the team\'s shot-caller.');
    const lastMoment = (st.moments || [])[0];
    const set = st.settings || {};
    const box = (title, inner, meta = '') => `<div class="card fifa rlcs-box"><div class="card-h">${title}${meta ? `<span class="card-meta">${meta}</span>` : ''}</div><div class="card-b">${inner}</div></div>`;
    return `<div class="rlcs-page" role="region" aria-label="Career Story">
        <aside class="rlcs-side">
          ${st.queue.length ? box('Waiting on you', `<div class="rlcs-pend">${st.queue.map(card => `<button data-rlcs-show="${card.id}"><small>${esc(card.kicker)}</small><b>${esc(card.title)}</b></button>`).join('')}</div>`, esc(st.queue.length)) : ''}
          ${box(`Season ${esc(c.season)}`, `<div class="rlcs-stats">
            <div class="rlcs-stat"><b>${esc(season.w)}-${esc(season.l)}</b><span>Team series</span></div>
            <div class="rlcs-stat"><b>${esc(season.goals)}</b><span>Goals</span></div>
            <div class="rlcs-stat"><b>${esc(c.trust == null ? '–' : Math.round(c.trust))}</b><span>Trust</span></div></div>
            <div class="rlcs-rlinks"><button class="rlcs-btn ghost" data-rlcs-review="live">Season so far</button>${Object.values(st.reviews || {}).filter(r => r.season !== c.season || !st.reviewLive).sort((a, b) => b.season - a.season)
              .map(r => `<button class="rlcs-btn ${st.reviewNew === r.season ? '' : 'ghost'}" data-rlcs-review="${esc(r.season)}">Season ${esc(r.season)} review · ${esc(r.verdict?.grade || '')}</button>`).join('')}</div>`, esc(me.name || ''))}
          ${squadBox(c, st, box)}
          ${box('Rival', (rival ? `<div class="rlcs-rival"><div class="rlcs-vs">VS</div><div><div class="rlcs-rname">${esc(rival.name)}</div>
            <small>${esc(rivalClub?.name || '')} · ${esc(st.rival.w || 0)}-${esc(st.rival.l || 0)} in club series${st.rival.tone ? ' · ' + esc({ respect: 'respectful', beef: 'bad blood', study: 'studying them' }[st.rival.tone] || '') : ''}</small></div></div>`
            : '<div class="rlcs-muted">No rival yet. Lose badly to the same player twice and you will have one.</div>') + beefsHtml(c, st))}
          ${transferBox(c, st, box)}
          ${threads.length ? box('Open threads', `<div class="rlcs-muted">${threads.map(t => esc(t)).join('<br>')}</div>`) : ''}
          ${matchesBox(c, st, box)}
          ${box('In-game moments', `<div class="rlcs-muted">${lastMoment
            ? `Last match: ${esc(lastMoment.goals)} goal${lastMoment.goals === 1 ? '' : 's'}${lastMoment.best ? ', best a ' + esc(lastMoment.best) : ''}${lastMoment.mistakes ? `, ${esc(lastMoment.mistakes)} costly mistake${lastMoment.mistakes === 1 ? '' : 's'}` : ''}. ${esc(lastMoment.posts)} social post${lastMoment.posts === 1 ? '' : 's'} about it.`
            : 'Play a career match in Rocket League and Socials will react to your goals, mechanics and mistakes.'}</div>`)}
          ${photoBox(c, st, box)}
          ${box('Settings', `<div class="rlcs-set">
            <label>Story events <input type="checkbox" class="rlcs-tog" data-rlcs-set="enabled" ${set.enabled !== false ? 'checked' : ''}></label>
            <label>Pop up decisions <input type="checkbox" class="rlcs-tog" data-rlcs-set="popups" ${set.popups !== false ? 'checked' : ''}></label>
            <label>Career name in matches <input type="checkbox" class="rlcs-tog" data-rlcs-set="careerName" ${set.careerName !== false ? 'checked' : ''}></label>
            <label title="How well your team-mates play in Rocket League. The difficulty slows them down too, so on Professional an 87 plays like a 73. Opponents and sims stay the same. Counts from the next match.">Team-mates play at <select data-rlcs-set="mates">${[['full', 'Own rating'], ['half', 'A bit better'], ['off', 'Hub\'s level']].map(([k, t]) => `<option value="${k}" ${(set.mates || 'full') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label title="Groups and the upper and lower bracket: one match. From the quarterfinals on your own series length counts.">Early rounds <select data-rlcs-set="rounds">${[['one', 'One match'], ['hub', 'Full series']].map(([k, t]) => `<option value="${k}" ${(set.rounds || 'one') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label title="How many posts a day wait for an answer from you. The others are just on the timeline.">Posts to answer <select data-rlcs-set="posts">${[['few', 'Only a few'], ['normal', 'Normal'], ['lots', 'Lots']].map(([k, t]) => `<option value="${k}" ${(set.posts || 'few') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label title="One spin before the first game of a match you sim. Off: the button is gone. A spin you already had still counts.">Wheel before sims <input type="checkbox" class="rlcs-tog" data-rlcs-set="wheel" ${set.wheel !== false ? 'checked' : ''}></label>
            <label>How often <select data-rlcs-set="freq">${['low', 'normal', 'high'].map(f => `<option value="${f}" ${set.freq === f ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></label>
          </div>`)}
        </aside>
        <section class="card fifa rlcs-feedcard"><div class="card-h">Career Story<span class="card-meta">${esc(st.log.length)} chapter${st.log.length === 1 ? '' : 's'} written</span></div>
          <div class="ptabs rlcs-tabs">${TABS.map(([k, t]) => `<button type="button" class="ptab ${pageTab === k ? 'active' : ''}" data-rlcs-tab="${k}">${t}</button>`).join('')}</div>
          ${pageTab === 'story' && cats.length > 2 ? `<div class="ptabs rlcs-filters">${cats.map(k => `<button type="button" class="ptab ${filter === k ? 'active' : ''}" data-rlcs-filter="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
          <div class="rlcs-feed">${pageTab === 'club' ? clubPane(c, st) : pageTab === 'own' ? ownPane(st) : pageTab === 'cups' ? cupsPane(st) : shown.length ? [...bySeason].map(([season, list]) => `<div class="rlcs-season">Season ${esc(season)}</div>${list.map(e => entryHtml(e, st)).join('')}`).join('')
            : `<div class="rlcs-empty"><b>Your story starts now</b>Results, rivals, the bench, transfers and the media will all write chapters here.<br>Every decision you make is remembered.</div>`}</div>
        </section>
      </div>`;
  }

  // ---------- season review ----------
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const big = n => { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K' : n.toLocaleString('en-GB'); };
  const dayMonth = iso => { try { return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch (e) { return iso || ''; } };
  const dayMonthYear = iso => dayMonth(iso) + ' ' + String(iso || '').slice(0, 4);
  function reviewHtml(c, st, r) {
    const card = (title, inner, meta = '') => `<section class="card fifa"><div class="card-h">${title}${meta ? `<span class="card-meta">${meta}</span>` : ''}</div><div class="card-b">${inner}</div></section>`;
    const move = (from, to, unit = '') => from == null ? '' : to === from ? 'no change' : to > from ? `<i>▲ ${big(to - from)}${unit}</i> from ${big(from)}` : `<u>▼ ${big(from - to)}${unit}</u> from ${big(from)}`;
    const avg = n => r.games ? (n / r.games).toFixed(2) + ' a game' : '';
    const sub = k => [avg(r[k]), r.last ? `${esc(r.last[k])} last season` : ''].filter(Boolean).join(', ');
    const tile = (name, value, sub) => `<div class="rlcs-tile"><span>${name}</span><b>${value}</b><small>${sub || '&nbsp;'}</small></div>`;
    const n = r.w + r.l;
    const pic = st.photoPng || c.profile?.avatar || '';
    const own = r.clubs.filter(x => !x.loan), away = [...new Set(r.clubs.filter(x => x.loan).map(x => x.name))];
    const clubs = (own.length ? own.map(x => esc(x.name)).join(' → ') : esc(r.club)) + (away.length ? ' · on loan at ' + away.map(esc).join(' and ') : '');
    const v = r.verdict || {}, b = r.beef;
    const others = [...Object.values(st.reviews || {}).filter(x => x.season !== c.season).map(x => x.season)].sort((x, y) => x - y);
    const tabs = others.length ? `<div class="ptabs">${others.map(s => `<button type="button" class="ptab ${review === s ? 'active' : ''}" data-rlcs-review="${esc(s)}">Season ${esc(s)}</button>`).join('')}<button type="button" class="ptab ${review === 'live' ? 'active' : ''}" data-rlcs-review="live">Season ${esc(c.season)} so far</button></div>` : '';
    const moments = (r.moments || []).map(m => `<article class="rlcs-mom"><time>${esc(dayMonth(m.date))}</time><div><h4>${esc(m.title)}</h4><p>${esc(m.text)}</p></div></article>`).join('');
    const worst = r.worst ? `<article class="rlcs-mom bad"><time>${esc(dayMonth(r.worst.date))}</time><div><h4>${esc(r.worst.title)}</h4><p>${esc(r.worst.text)}</p></div></article>` : '';
    const ranks = (r.charts || []).map(x => `<div class="rlcs-rank"><div><span>${esc(x.name)}</span><b>${esc(x.v.toFixed(2))}</b></div><div class="rlcs-bar"><i style="width:${Math.max(3, Math.min(100, Math.round(x.v / Math.max(x.topV, .01) * 100)))}%"></i></div><small>${x.rank === 1 ? `Best of ${esc(x.of)}. Nobody does it better.` : `${esc(ordinal(x.rank))} of ${esc(x.of)}. Best: ${esc(x.top)}, ${esc(x.topV.toFixed(2))}`}</small></div>`).join('');
    const real = r.rl ? `<div class="rlcs-stats">
        <div class="rlcs-stat"><b>${esc(r.rl.m)}</b><span>Played</span></div><div class="rlcs-stat"><b>${esc(r.rl.g)}</b><span>Goals</span></div><div class="rlcs-stat"><b>${esc(r.rl.a)}</b><span>Assists</span></div></div>
        <p class="rlcs-muted" style="margin-top:9px">${esc(r.rl.sv)} big save${r.rl.sv === 1 ? '' : 's'}, ${esc(r.rl.mech)} mechanic goal${r.rl.mech === 1 ? '' : 's'}, ${esc(r.rl.mi)} goal${r.rl.mi === 1 ? '' : 's'} conceded off your own touch.</p>` : '';
    return `<div class="rlcs-page review" role="region" aria-label="Season review"><div class="rlcs-rev" data-season="${esc(review)}">
      <header class="card rlcs-rhead">${pic ? `<img src="${esc(pic)}" alt="">` : ''}<div><div class="rlcs-kick">Season ${esc(r.season)} ${r.live ? 'so far' : 'review'}</div><h2>${esc(r.name)}</h2>
        <div class="rlcs-sub">${clubs}${r.from ? ` · ${esc(dayMonthYear(r.from))} to ${esc(dayMonthYear(r.date))}` : ''}${r.status ? ' · ' + esc(r.status) : ''}</div></div>
        <div class="rlcs-ract">${tabs}<button class="rlcs-btn ${reviewAuto ? '' : 'ghost'}" data-rlcs-reviewback>${reviewAuto ? 'Start season ' + esc(c.season) : 'Back to the story'}</button></div></header>
      <section class="card rlcs-verdict"><div class="rlcs-grade"><b>${esc(v.grade || '–')}</b><span>${v.grade === '–' ? 'No grade yet' : r.live ? 'Grade so far' : 'Final grade'}</span></div>
        <div class="rlcs-words">${(v.text || []).length ? `<p>${v.text.map(esc).join(' ')}</p>` : ''}<footer>${esc(v.by || '')}, ${esc(v.role || 'manager')}${v.club ? ' of ' + esc(v.club) : ''}</footer></div></section>
      <div class="rlcs-tiles">
        ${tile('Series', `${esc(r.w)}-${esc(r.l)}`, n ? Math.round(r.w / n * 100) + '% won with you in' : 'None played')}
        ${tile('Goals', esc(r.goals), sub('goals'))}
        ${tile('Assists', esc(r.assists), sub('assists'))}
        ${tile('Saves', esc(r.saves), sub('saves'))}
        ${tile('Shooting', r.shots ? Math.round(r.goals / r.shots * 100) + '%' : '–', `${esc(r.shots)} shots`)}
        ${tile('Series MVPs', esc(r.mvps), r.last ? esc(r.last.mvps) + ' last season' : `${esc(r.games)} games played`)}
        ${tile('Rating', esc(r.rating.to), move(r.rating.from, r.rating.to))}
        ${tile('Trust', esc(r.trust.to), move(r.trust.from, r.trust.to))}
        ${tile('Followers', esc(big(r.followers.to)), move(r.followers.from, r.followers.to))}
      </div>
      ${(r.events || []).length ? card('Results', `<div class="rlcs-evs">${r.events.map(e => `<div class="rlcs-ev ${e.champion ? 'won' : e.place <= 4 ? 'top' : ''}"><b>${esc(ordinal(e.place))}</b><span>${esc(e.name)}${r.clubs.length > 1 ? '<br>' + esc(e.club) : ''}</span></div>`).join('')}</div>`,
        r.world ? `World champions: ${esc(r.world.champion)}${r.world.mvp ? ' · Season MVP: ' + esc(r.world.mvp) : ''}` : '') : ''}
      <div class="rlcs-cols">
        <div class="rlcs-col">${card('Best moments', moments || '<div class="rlcs-muted">Nothing to frame yet. The next match could change that.</div>')}
          ${worst ? card('One to forget', worst) : ''}
          ${real ? card('On the sticks', real, 'Your Rocket League matches') : ''}</div>
        <div class="rlcs-col">${card('Biggest beef', b ? `<div class="rlcs-beefcard"><div class="rlcs-bname"><h4>${esc(b.name)}</h4>${b.w + b.l ? `<b title="Series won and lost against them">${esc(b.w)}-${esc(b.l)}</b>` : ''}</div>
            <p class="rlcs-muted">${esc(b.kind)} · ${esc(b.club)}</p><p>${esc(b.line)} ${esc(b.sum)}</p>
            ${b.start ? `<p class="rlcs-muted">Where it began, ${esc(dayMonth(b.start.date))}: "${esc(b.start.text)}"</p>` : ''}
            ${b.quote ? `<div class="rlcs-bubble">${esc(b.quote.text)}<small>${esc(b.name)} on Socials, ${esc(dayMonth(b.quote.date))}${b.count > 1 ? `. One of ${esc(b.count)} posts aimed at you` : ''}</small></div>` : ''}</div>`
            : '<div class="rlcs-muted">No beef this season. Either everybody likes you, or nobody has noticed you yet.</div>')}
          ${ranks ? card('Where you rank', ranks, 'In your region') : ''}</div>
        <div class="rlcs-col">${(r.awards || []).length ? card('Awards', r.awards.map(a => `<div class="rlcs-aw"><span aria-hidden="true">${esc(a.icon)}</span><div><h4>${esc(a.name)}</h4><p>${esc(a.why)}</p></div></div>`).join('')) : ''}
          ${r.ambition || (r.choices || []).length ? card('Decisions people remember', (r.ambition ? `<div class="rlcs-dec">What you wanted: <b>${esc(r.ambition.want.toLowerCase())}</b><p>${esc(r.ambition.text)}</p></div>` : '') + r.choices.map(x => `<div class="rlcs-dec"><b>${esc(x.choice)}</b><p>${esc(x.title)}, ${esc(dayMonth(x.date))}</p></div>`).join('')) : ''}</div>
      </div>
    </div></div>`;
  }
  async function openReview(which) {
    if (reviewBusy) return;
    reviewAuto = false;
    if (which === 'live') {
      // Made fresh from the career each time you open it.
      reviewBusy = true;
      try { const r = await send({ a: 'review' }); if (!r?.ok || !story()?.reviewLive) { try { showToast(r?.rlcStoryError || 'The review could not be made.', 'error'); } catch (e) { /* no toast */ } return; } }
      finally { reviewBusy = false; }
    }
    page = true; review = which;
    lastPageHtml = '';
    paint();
    if (which !== 'live' && story()?.reviewNew === which) seenReview();
  }
  function seenReview() { if (story()?.reviewNew != null) send({ a: 'review-seen' }).catch(() => {}); }
  // Leaving the review: back to the story, or on with the new season when it opened by itself.
  function leaveReview() {
    const auto = reviewAuto;
    review = null; reviewAuto = false; lastPageHtml = '';
    if (auto) { page = false; lastShown = Date.now() - 1000; }
    seenReview();
    paint();
  }

  function entryHtml(e, st) {
    const isNew = e.id > (st.seenLogShown ?? st.seenLog ?? 0);
    return `<article class="rlcs-entry ${isNew ? 'new' : ''}" data-icon="${esc(CAT_ICON[e.cat] || '•')}">
      <div class="rlcs-meta">${esc(e.kicker)} <span>${esc(fmtDate(e.date))}</span></div>
      <h4>${esc(e.title)}</h4>${(e.body || []).slice(0, 2).map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="rlcs-pick">${e.choice ? `<b>${esc(e.choice)}</b> ` : ''}${esc(e.outcome)}</div>${chipsHtml(e.chips)}</article>`;
  }

  async function choose(id, index, button) {
    if (busy) return;
    const st = story();
    const card = st?.queue.find(x => x.id === id);
    if (!card) { closeCard(); return; }
    busy = true;
    root.querySelectorAll('.rlcs-choice').forEach(b => { b.disabled = true; });
    try {
      const result = await send({ a: 'choose', id, c: index });
      const after = story();
      const entry = result?.rlcStoryResult ||
        (result?.ok && after?.lastResult?.card === id ? after.log.find(e => e.id === after.lastResult.log) : null);
      if (entry) {
        openCardId = id;
        root.innerHTML = outcomeHtml(card, entry);
        root.querySelector('[data-rlcs-close]')?.focus();
      } else {
        try { showToast(result?.rlcStoryError || 'Could not save that decision.', 'error'); } catch (e) { /* no toast */ }
        closeCard();
      }
    } catch (e) {
      try { showToast('Could not save that decision.', 'error'); } catch (x) { /* no toast */ }
      closeCard();
    } finally { busy = false; }
  }

  async function openPage() {
    page = true;
    review = null; reviewAuto = false;
    openCardId = null;
    const st = story();
    if (st) st.seenLogShown = st.seenLog || 0;
    paint();
    try { if (!story()?.txView || story()?.clubView === undefined) { await send({ a: 'sync' }); paint(); } await send({ a: 'seen' }); } catch (e) { /* not critical */ }
  }

  function onClick(event) {
    const wh = event.target.closest?.('[data-rlcs-wheel], .rlcs-spin');
    if (wh) {
      event.preventDefault(); event.stopPropagation();
      if (wh.dataset.rlcsWheel === 'spin') return void spinWheel();
      if (wh.dataset.rlcsWheel === 'close') return void closeWheel();
      const id = seriesSim.fxId;
      return void openWheel(id, story()?.simView?.[id]?.opp || '');
    }
    if (event.target.closest?.('.rlcs-wheelpop')) { event.stopPropagation(); if (event.target.classList.contains('rlcs-wheelpop') && (wheel?.state === 'ready' || wheel?.state === 'done')) closeWheel(); return; }
    const car = event.target.closest?.('[data-rlcs-car]');
    if (car) {
      event.preventDefault(); event.stopPropagation();
      return void send({ a: 'car', i: Number(car.dataset.rlcsCar) }).then(r => { if (!r?.ok) showToast(r?.rlcStoryError || 'Not now.', 'error'); else { carOpen = false; placeCar(story()); } }).catch(() => { /* next click */ });
    }
    if (event.target.closest?.('.rlcs-car')) { event.preventDefault(); event.stopPropagation(); carOpen = !carOpen; placeCar(story()); if (carOpen) send({ a: 'sync' }).catch(() => { /* shows what it has */ }); return; }
    if (carOpen && !event.target.closest?.('.rlcs-carpop')) { carOpen = false; placeCar(story()); }
    if (event.target.closest?.('[data-rlcs-thanks]')) {
      event.preventDefault(); event.stopPropagation();
      return void send({ a: 'thank-all' }).then(r => { if (!r?.ok) showToast(r?.rlcStoryError || 'Not now.', 'error'); }).catch(() => { /* next click */ });
    }
    if (event.target.closest?.('.rlcs-tosquad')) {
      event.preventDefault(); event.stopPropagation();
      return void openPage().then(() => { const side = root.querySelector('.rlcs-side'), box = root.querySelector('.rlcs-squad')?.closest('.card'); if (side && box) side.scrollTop = box.offsetTop - side.offsetTop; });
    }
    const navBtn = event.target.closest?.("#app .nav button");
    if (navBtn) {
      if (navBtn.dataset.rlcsNav) { event.preventDefault(); event.stopPropagation(); if (!page) openPage(); else if (review != null) { reviewAuto = false; leaveReview(); } return; }
      if (page) { if (review != null && reviewAuto) seenReview(); page = false; review = null; reviewAuto = false; lastShown = Date.now(); paint(); } // let the Hub handle its own tab
      return;
    }
    const t = event.target.closest('[data-rlcs-tab],[data-rlcs-fund],[data-rlcs-own],[data-rlcs-sq],[data-rlcs-sqopen],[data-rlcs-tx],[data-rlcs-review],[data-rlcs-reviewback],[data-rlcs-photo],[data-rlcs-choose],[data-rlcs-later],[data-rlcs-close],[data-rlcs-open],[data-rlcs-closepage],[data-rlcs-show],[data-rlcs-filter]');
    if (!t || !root.contains(t)) return;
    event.preventDefault();
    event.stopPropagation();
    if (t.hasAttribute('data-rlcs-reviewback')) return void leaveReview();
    if (t.dataset.rlcsTab) { pageTab = t.dataset.rlcsTab; redrawPage(); const feed = root.querySelector('.rlcs-feed'); if (feed) feed.scrollTop = 0; return; }
    if (t.dataset.rlcsFund) return void fundClick(t.dataset.rlcsFund);
    if (t.dataset.rlcsOwn) return void ownClick(t.dataset.rlcsOwn);
    if (t.dataset.rlcsSqopen) { const id = Number(t.dataset.rlcsSqopen); sqOpen = sqOpen === id ? null : id; sqKind = ''; return void paint(); }
    if (t.dataset.rlcsSq) return void squadDo(t.dataset.rlcsSq);
    if (t.dataset.rlcsTx) return void transferAsk(t.dataset.rlcsTx);
    if (t.dataset.rlcsReview) return void openReview(t.dataset.rlcsReview === 'live' ? 'live' : Number(t.dataset.rlcsReview));
    if (t.dataset.rlcsPhoto === 'pick') return void pickPhoto();
    if (t.dataset.rlcsPhoto === 'socials') return void socialsPhoto(true);
    if (t.dataset.rlcsChoose) return void choose(Number(t.dataset.rlcsChoose), Number(t.dataset.i), t);
    if (t.dataset.rlcsLater) { dismissed.add(Number(t.dataset.rlcsLater)); return void closeCard(); }
    if (t.hasAttribute('data-rlcs-close')) { if (page) { openCardId = null; paint(); } else closeCard(); return; }
    if (t.hasAttribute('data-rlcs-open')) return void openPage();
    if (t.hasAttribute('data-rlcs-closepage')) { page = false; lastShown = Date.now(); return void paint(); }
    if (t.dataset.rlcsShow) {
      const card = story()?.queue.find(x => x.id === Number(t.dataset.rlcsShow));
      if (card) { dismissed.delete(card.id); returnToPage = page; page = false; document.body.classList.remove("rlcs-page-open"); showCard(card); }
      return;
    }
    if (t.dataset.rlcsFilter) { filter = t.dataset.rlcsFilter; paint(); }
  }

  async function onChange(event) {
    const t = event.target.closest('[data-rlcs-set]');
    if (!t || !root.contains(t)) return;
    const key = t.dataset.rlcsSet;
    const value = t.type === 'checkbox' ? t.checked : t.value;
    try { await send({ a: 'settings', [key]: value }); } catch (e) { /* ignore */ }
    paint();
  }

  function onKey(event) {
    if (wheel) {
      // Only the wheel listens while it is open.
      const tabs = [...document.querySelectorAll('.rlcs-wheel button:not(:disabled)')];
      if (event.key === 'Escape') { event.preventDefault(); if (wheel.state === 'ready' || wheel.state === 'done') closeWheel(); }
      else if (event.key === 'Tab') { event.preventDefault(); if (tabs.length) tabs[(tabs.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1) + tabs.length) % tabs.length].focus(); }
      event.stopPropagation();
      return;
    }
    if (openCardId == null) {
      if (event.key === 'Escape' && page && typingOwn()) { event.stopPropagation(); document.activeElement.blur(); } // you were writing
      else if (event.key === 'Escape' && page && review != null) leaveReview();
      else if (event.key === 'Escape' && page) { page = false; paint(); }
      return;
    }
    if (/^[1-4]$/.test(event.key)) {
      const b = root.querySelector(`.rlcs-choice[data-i="${Number(event.key) - 1}"]`);
      if (b) { event.preventDefault(); event.stopPropagation(); b.click(); }
    } else if (event.key === 'Escape') {
      const later = root.querySelector('[data-rlcs-later]');
      event.preventDefault(); event.stopPropagation();
      if (later) later.click(); else closeCard();
    } else if (event.key === 'Enter' && root.querySelector('[data-rlcs-close]')) {
      event.preventDefault(); root.querySelector('[data-rlcs-close]').click();
    }
  }

  // ---------- your in-game picture ----------
  // Any image -> 128x128 PNG (centre crop), the size the Hub uses for every player's in-game picture.
  function toPng(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 128, canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const g = canvas.getContext('2d');
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          if (!side) return reject(new Error('empty image'));
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error('unreadable image'));
      img.src = src;
    });
  }
  const keyOf = src => src ? src.length + ':' + src.slice(-32) : '';

  async function socialsPhoto(force) {
    const c = career(), st = story();
    if (!c || !st || photoBusy) return;
    const avatar = c.profile?.avatar || '';
    const key = 'socials:' + keyOf(avatar);
    if (!force && (st.photoSrc === 'custom' || st.photoKey === key)) return;
    photoBusy = true;
    try {
      const png = avatar ? await toPng(avatar) : null;
      await send({ a: 'photo', png, src: 'socials', key });
    } catch (e) { /* keep the last picture */ } finally { photoBusy = false; }
  }

  function pickPhoto() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) { try { showToast('That image is too big (15 MB max).', 'error'); } catch (e) { /* no toast */ } return; }
      const reader = new FileReader();
      reader.onload = () => usePhoto(String(reader.result));
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async function usePhoto(dataUrl) {
    photoBusy = true;
    let ok = false;
    try {
      const png = await toPng(dataUrl);
      const result = await send({ a: 'photo', png, src: 'custom', key: 'custom:' + keyOf(png) });
      ok = !!result?.ok;
      try { showToast(ok ? 'Your in-game picture is set.' : (result?.rlcStoryError || 'That picture could not be used.'), ok ? undefined : 'error'); } catch (e) { /* no toast */ }
    } catch (e) {
      try { showToast('That image could not be read.', 'error'); } catch (x) { /* no toast */ }
    } finally { photoBusy = false; lastPageHtml = ''; paint(); }
    return ok;
  }

  function showToasts() {
    const st = story();
    if (!st || watching()) return;
    const list = st.toasts || [];
    const top = list.length ? list[0].id : 0;
    if (toastSeen == null) { toastSeen = top; return; } // not the ones from before this window opened
    for (const t of list.filter(x => x.id > toastSeen).reverse()) { try { showToast('Story: ' + t.text); } catch (e) { /* no toast */ } }
    toastSeen = Math.max(toastSeen, top);
  }

  async function tick() {
    try {
      const c = career();
      const onSettings = (() => { try { return typeof tab !== 'undefined' && tab === 'rlc-quick-chat'; } catch (e) { return false; } })();
      if (c && playerMode() && !syncing && !onSettings && document.visibilityState === 'visible' && openCardId == null && !page &&
          !document.activeElement?.matches?.('input, textarea, select, [contenteditable]')) {
        syncing = true;
        try { await send({ a: 'sync' }); } finally { syncing = false; }
      }
      if (c && playerMode()) { showToasts(); if (openCardId == null) await socialsPhoto(false); }
    } catch (e) { /* the Hub may be between screens */ }
    paint();
  }

  // ---------- the home screen ----------
  // The Hub has two arrangements of its home: while an event is on, the standings get the big panel and the news picture
  // sits next to the notifications; on any other day it is the other way round and the standings are cut off. This keeps the
  // first one all the time. Only panels move: what is in them, and what they do when you click, is the Hub's.
  const hubHome = typeof window.homeHtml === 'function' ? window.homeHtml : null;
  function boards(clip) {
    const table = clip.querySelector(':scope > table.tbl'), body = table && table.tBodies[0], head = table && table.tHead && table.tHead.rows[0];
    if (!body || !head) return;
    const cols = [...head.cells];
    for (const row of [head, ...body.rows]) {
      if (row.cells.length !== cols.length) continue; // the qualification line
      [...row.cells].forEach((cell, i) => {
        if (i === 2 && cols[2].classList.contains('l') && cell.tagName === 'TD') cell.classList.add('rlcs-l');
        if (i > 1 && i < cols.length - 1) cell.classList.add('rlcs-x');
      });
    }
    const wrap = document.createElement('div'), rows = [...body.rows], real = rows.filter(r => r.cells.length === cols.length);
    wrap.className = 'rlcs-boards';
    table.replaceWith(wrap); wrap.append(table);
    if (real.length < 11) { wrap.classList.add('one'); return; }
    const second = table.cloneNode(true), from = rows.indexOf(real[Math.ceil(real.length / 2)]);
    rows.slice(from).forEach(r => r.remove());
    [...second.tBodies[0].rows].slice(0, from).forEach(r => r.remove());
    wrap.append(second);
  }
  // Between events the Advance panel says what is coming: your next match, or the next event before its draw.
  function nextMatch(card) {
    if (!card) return;
    const day = iso => new Date(iso + 'T12:00:00'), today = C().currentDate;
    const fixture = nextUserFixture(), event = fixture ? compOf(fixture) : nextEvent();
    const date = fixture ? fixture.date : event && event.startDate;
    if (!date || date < today) return;
    const days = Math.round((day(date) - day(today)) / 864e5);
    const mine = fixture && mySideTeam(fixture), other = fixture && teamById(mine && fixture.homeId === mine.id ? fixture.awayId : fixture.homeId);
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days';
    const line = document.createElement('div');
    line.className = 'rlcs-next';
    const add = (tag, text) => { const e = document.createElement(tag); e.textContent = text; line.append(e); };
    add('span', fixture ? 'Next match' : 'Next event');
    add('b', fixture && other ? 'vs ' + other.name : event ? event.name : '');
    add('span', [fixture && event ? event.name : '', day(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), when].filter(Boolean).join(' \u00b7 '));
    const foot = card.querySelector('.rlc-qol-advance-footer');
    if (foot) { foot.classList.add('rlcs-foot'); foot.prepend(line); } else card.append(line);
  }
  function homeLayout() {
    const html = hubHome.apply(this, arguments);
    try {
      const t = document.createElement('template');
      t.innerHTML = html;
      const grid = t.content.querySelector('.grid-home'), pair = grid && grid.querySelector('.home-left .home-pair'), right = grid && grid.querySelector('.home-right');
      const stand = grid && grid.querySelector('.stand-card'), news = grid && grid.querySelector('.news-panel');
      if (!pair || !right || !stand || !news) return html;
      if (grid.classList.contains('rlc-home-preview')) return html; // one of the Overhaul's own looks: it has its own arrangement
      if (pair.contains(stand) && right.contains(news)) {
        const spot = document.createComment('');
        stand.replaceWith(spot); news.replaceWith(stand); spot.replaceWith(news);
        grid.classList.add('event-on');
      }
      nextMatch(grid.querySelector('.home-left > .adv-card'));
      const clip = stand.querySelector('.stand-clip');
      if (clip && !clip.querySelector('.stand-event')) { clip.innerHTML = standBodyHtml(BOARD_ROWS); boards(clip); }
      return t.innerHTML;
    } catch (e) { console.warn('[career story] home layout', e); return html; }
  }
  const BOARD_ROWS = 16;
  if (hubHome) { window.homeHtml = homeLayout; redrawHome(); }
  function redrawHome() { try { if (document.querySelector('#app .grid-home') && typeof render === 'function') render(); } catch (e) { /* the Hub redraws it by itself */ } }

  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('input', onInput, true);
  document.addEventListener('submit', onSubmit, true);
  document.addEventListener('keydown', onKey, true);
  // Re-add the nav button after every Hub render; batched to one paint per frame.
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; paint(); });
  });
  const app = document.getElementById('app');
  if (app) observer.observe(app, { childList: true, subtree: true });
  const office = document.getElementById('office-root'); // the Hub's windows, the sim screen among them
  if (office && !app?.contains(office)) observer.observe(office, { childList: true, subtree: true });
  const onResize = () => placePage();
  window.addEventListener('resize', onResize);
  timer = setInterval(tick, 4000);
  paint();

  window.__rlcStoryUi = {
    version,
    open: openPage,
    usePhoto,
    paint,
    destroy() {
      clearInterval(timer);
      if (wheel?.timer) clearTimeout(wheel.timer);
      if (hubHome && window.homeHtml === homeLayout) window.homeHtml = hubHome;
      observer.disconnect();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('change', onChange, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
      document.querySelectorAll('button[data-rlcs-nav], .rlcs-tag, .rlcs-oddsbox, .rlcs-tosquad, .rlcs-thanks, .rlcs-car, .rlcs-carpop, .rlcs-spin, .rlcs-wheelpop').forEach(b => b.remove());
      document.querySelectorAll('[data-rlcs-was-active]').forEach(b => { b.classList.add('active'); delete b.dataset.rlcsWasActive; });
      document.body.classList.remove('rlcs-page-open');
      root.remove();
      style.remove();
      delete window.__rlcStoryUi;
    }
  };
  return 'story-ui-ready';
})
