import { PAINTS, mix, rgbToHex, hexToRgb, rgbToLab, deltaE00, scoreFromDE, bestHint, colorName } from './color.js';
import { PaintField } from './paint.js';
import { TinScene } from './scene.js';
import { t, num, getLang, setLang, applyDir, translatePage } from './i18n.js';
import { Channel } from './net.js';
import { sfx, pourSound, stirSound } from './audio.js';

const $ = s => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('rangbaz.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('rangbaz.' + k, JSON.stringify(v)); },
};
function hash(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
function rng(seed) { let a = typeof seed === 'string' ? hash(seed) : seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; // local midnight, like the original
const PALETTE = ['#d0271f', '#0072b5', '#2bb673', '#e0a400', '#8e44ad', '#ff6bb5', '#00a6a6', '#ff8c42', '#5a5a5a', '#118ab2'];
const ROUND_MS = 40000, AIM_MS = 30000, MAX_ML = 30, DROP = 0.5;

// ---------- targets: always made from the same five paints, so every colour is reachable ----------
function makeTarget(seed) {
  const r = rng(seed);
  for (let tries = 0; tries < 60; tries++) {
    const amounts = [0, 0, 0, 0, 0];
    const k = 2 + Math.floor(r() * 3); // 2..4 paints
    const pool = [0, 1, 2, 3, 4].sort(() => r() - 0.5).slice(0, k);
    for (const i of pool) amounts[i] = DROP * (1 + Math.floor(r() * (i === 4 ? 2 : i === 3 ? 12 : 6)));
    const rgb = mix(amounts);
    const [L, a, b] = rgbToLab(rgb);
    if (L < 22 || L > 93 || Math.hypot(a, b) < 4) continue;
    // avoid near-pure paints
    if (PAINTS.some(p => deltaE00(rgbToLab(hexToRgb(p.hex)), [L, a, b]) < 8)) continue;
    return { amounts, rgb, hex: rgbToHex(rgb), lab: [L, a, b], name: colorName(rgb, hash(seed) % 97), seed };
  }
  const amounts = [0, 1, 1, 2, 0]; const rgb = mix(amounts);
  return { amounts, rgb, hex: rgbToHex(rgb), lab: rgbToLab(rgb), name: colorName(rgb, 1), seed };
}
const dailySet = day => [0, 1, 2].map(i => makeTarget('daily:' + day + ':' + i));
function verdict(s) { return s >= 97 ? t('perfect') : s >= 90 ? t('great') : s >= 75 ? t('good') : s >= 55 ? t('meh') : t('bad'); }

// ---------- profile ----------
let profile = store.get('profile', null);
if (!profile) {
  const fa = ['نقاش', 'رنگرز', 'هنرمند', 'استاد', 'قلم‌مو'], en = ['Painter', 'Dyer', 'Artist', 'Brush', 'Maestro'];
  const L = getLang() === 'fa' ? fa : en;
  profile = { name: L[Math.floor(Math.random() * L.length)] + ' ' + Math.floor(Math.random() * 90 + 10), color: PALETTE[Math.floor(Math.random() * PALETTE.length)] };
  store.set('profile', profile);
}
const settings = store.get('settings', { hard: false });

// ---------- scene ----------
const field = new PaintField(128);
const tin = new TinScene($('#scene'), field);
function resize() { const r = $('#stage').getBoundingClientRect(); tin.resize(r.width, r.height); }
addEventListener('resize', resize);

// ---------- state ----------
let mode = 'daily', state = 'pour'; // pour | mixing | done
let target = null, dailyIdx = 0, roomCode = null;
let pours = []; // history for undo: [{i, ml}]
let result = null;

function amountsNow() { return field.totals.slice(); }
function setCaption(s) { $('#caption').textContent = s || (field.total() > 0 ? t('hintMix') : t('hintPour')); }
function toast(msg, ms = 2000) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (el.hidden = true), ms); }

// ---------- paint dispensers ----------
const potsEl = $('#paints');
PAINTS.forEach((p, i) => {
  const b = document.createElement('button');
  b.className = 'pot'; b.dataset.i = i; b.style.setProperty('--c', p.hex);
  b.innerHTML = `<span class="tube"><span class="kb">${i + 1}</span></span><span class="nm" data-short="${i}"></span><span class="amt" id="amt${i}"></span>`;
  potsEl.appendChild(b);
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); startPour(i); });
  b.addEventListener('pointerup', () => stopPour(i));
  b.addEventListener('pointercancel', () => stopPour(i));
  b.addEventListener('contextmenu', e => e.preventDefault());
});
function labelPots() { document.querySelectorAll('[data-short]').forEach(el => { el.textContent = PAINTS[el.dataset.short].short[getLang()]; }); updateAmounts(); }
function updateAmounts() {
  PAINTS.forEach((p, i) => { const v = field.totals[i]; $('#amt' + i).textContent = v > 0 ? num(v, 1) : ''; });
  $('#volNum').textContent = num(field.total(), 1);
  $('#mixBtn').disabled = !(state === 'pour' && field.total() > 0) || (isArena() && arena.phase !== 'aim');
  $('#freshBtn').disabled = $('#undoBtn').disabled = !(state === 'pour' && field.total() > 0);
}

let pour = null;
function canPour() { return state === 'pour' && !(isArena() && arena.phase !== 'aim'); }
function startPour(i) {
  if (!canPour()) return;
  if (pour) stopPour(pour.i);
  const ang = Math.random() * Math.PI * 2, rad = Math.random() * 0.25;
  pour = { i, t0: performance.now(), poured: 0, x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, acc: 0, wob: Math.random() * 10 };
  document.querySelector(`.pot[data-i="${i}"]`).classList.add('on');
  if (navigator.vibrate) navigator.vibrate(8);
}
function stopPour(i) {
  if (!pour || pour.i !== i) return;
  const held = performance.now() - pour.t0;
  if (pour.acc > 0.01) addPaint(i, pour.acc, pour.x, pour.y);
  if (held < 200 && pour.poured < DROP) addPaint(i, DROP - pour.poured, pour.x, pour.y); // a tap is exactly one drop
  if (pour.poured + (held < 200 ? DROP : 0) > 0) pours.push({ i, ml: Math.max(pour.poured, held < 200 ? DROP : 0) });
  document.querySelector(`.pot[data-i="${i}"]`).classList.remove('on');
  pour = null; tin.setPour(false); pourSound(false);
  updateAmounts(); setCaption(); sendLive();
}
function addPaint(i, ml, x, y) {
  const room = MAX_ML - field.total();
  if (room <= 0.001) { toast(t('full')); return 0; }
  ml = Math.min(ml, room);
  field.drop(i, ml, x, y);
  if (pour) pour.poured += ml;
  return ml;
}
function pourTick(dt, now) {
  if (!pour) return;
  const held = (now - pour.t0) / 1000;
  if (held < 0.2) { pour.last = now; return; } // wait to tell a tap from a hold
  dt = Math.min(0.25, (now - (pour.last || now)) / 1000); pour.last = now; // real time, so slow frames still pour the right amount
  const rate = Math.min(4.5, 0.8 + held * 1.6); // ml per second, grows the longer you hold
  pour.acc += rate * dt;
  pour.wob += dt;
  const x = pour.x + Math.sin(pour.wob * 2.3) * 0.06, y = pour.y + Math.cos(pour.wob * 1.7) * 0.06;
  if (pour.acc >= 0.12) { const got = addPaint(pour.i, pour.acc, x, y); pour.acc = 0; if (!got) { stopPour(pour.i); return; } updateAmounts(); }
  tin.setPour(true, x, y, PAINTS[pour.i].hex, rate, now / 1000);
  pourSound(true, rate);
}
function freshTin() { if (state !== 'pour') return; field.reset(); pours = []; updateAmounts(); setCaption(); sfx.tick(); sendLive(); }
function undo() {
  if (state !== 'pour' || !pours.length) return;
  pours.pop();
  const keep = pours.slice(); field.reset(); pours = [];
  // replay remaining pours into the centre so the colour stays exact
  for (const p of keep) { const a = Math.random() * 6.28, r = Math.random() * 0.3; field.drop(p.i, p.ml, Math.cos(a) * r, Math.sin(a) * r); pours.push(p); }
  updateAmounts(); setCaption(); sfx.tick(); sendLive();
}

// ---------- mixing ----------
let stirT = 0;
function startMix() {
  if (state !== 'pour' || field.total() <= 0) return;
  if (pour) stopPour(pour.i);
  state = 'mixing'; stirT = 0; stirLast = 0; field.stir = 0.0001;
  updateAmounts(); setCaption(t('mixing')); stirSound(2.6);
  if (navigator.vibrate) navigator.vibrate([10, 60, 10, 60, 10]);
}
let stirLast = 0;
function mixTick(dt, now) {
  if (state !== 'mixing') return;
  stirT += Math.min(0.25, (now - (stirLast || now)) / 1000); stirLast = now; const s = Math.min(1, stirT / 2.6);
  field.stir = s; field.paddleAngle = stirT * 7.5;
  tin.setPaddle(true, stirT * 7.5, s);
  if (s >= 1) { field.stir = 0; field.homogenise(); tin.setPaddle(false); finishMix(); }
}
function finishMix() {
  state = 'done';
  const amounts = amountsNow();
  const rgb = mix(amounts);
  const de = deltaE00(rgbToLab(rgb), target.lab);
  const score = scoreFromDE(de);
  result = { amounts, rgb, hex: rgbToHex(rgb), de, score, hint: score < 95 ? bestHint(amounts, target.lab, DROP) : null };
  if (mode === 'daily') recordDaily();
  if (mode === 'practice') { const b = store.get('practiceBest', 0); if (score > b) store.set('practiceBest', score); }
  if (isArena()) arenaSubmit();
  showSheet();
}

// ---------- result sheet ----------
function recipeHTML(a) {
  return PAINTS.map((p, i) => a[i] > 0 ? `<span><i style="background:${p.hex}"></i>${num(a[i] / DROP)} ${p.short[getLang()]}</span>` : '').filter(Boolean).join(' + ');
}
function showSheet() {
  const r = result;
  $('#sheet').hidden = false;
  $('#cmpT').style.background = target.hex; $('#cmpTn').textContent = target.name[getLang()];
  $('#cmpY').style.background = r.hex; $('#cmpYn').textContent = colorName(r.rgb, 3)[getLang()];
  $('#chipYours').hidden = false; $('#chipYours').style.background = r.hex;
  $('#verdict').textContent = verdict(r.score);
  $('#deText').textContent = 'ΔE ' + r.de.toFixed(1);
  let c0 = performance.now();
  const tick = now => { const k = Math.min(1, (now - c0) / 900); $('#scoreNum').textContent = num(Math.round(r.score * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  $('#hintLine').textContent = r.hint ? t(r.hint.more ? 'hintMore' : 'hintLess', { p: PAINTS[r.hint.i].short[getLang()] }) : '';
  $('#recipeLine').innerHTML = `${t('recipe')}: ${recipeHTML(target.amounts)} <span class="muted">(${t('perDrop', { v: num(DROP, 1) })})</span>`;
  $('#sheetExtra').innerHTML = '';
  $('#nextBtn').hidden = isArena();
  $('#shareBtn').hidden = mode !== 'daily';
  $('#nextBtn').textContent = mode === 'daily' && dailyIdx >= 2 ? t('finish') : t('next');
  if (isArena()) $('#sheetExtra').innerHTML = `<p class="muted" style="text-align:center;margin:8px 0 0">${t('waitReveal')}</p>`;
  if (r.score >= 95) { sfx.win(); burst(r.hex); } else sfx.done();
}
$('#nextBtn').addEventListener('click', () => {
  sfx.tick();
  if (mode === 'daily') { if (dailyIdx >= 3) return switchMode('practice'); if (dailyIdx < 2) { dailyIdx++; startDaily(); } else showDailySummary(); }
  else if (mode === 'practice') startPractice();
});

function burst(hex) { // small confetti of paint drops
  const n = 26;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i');
    Object.assign(d.style, { position: 'fixed', left: '50%', top: '45%', width: '10px', height: '10px', borderRadius: '50%', background: i % 3 ? hex : target.hex, zIndex: 50, pointerEvents: 'none', transition: 'transform 1s cubic-bezier(.2,.8,.3,1), opacity 1s' });
    document.body.appendChild(d);
    const a = Math.random() * 6.28, r = 120 + Math.random() * 160;
    requestAnimationFrame(() => { d.style.transform = `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r - 60}px) scale(${0.5 + Math.random()})`; d.style.opacity = '0'; });
    setTimeout(() => d.remove(), 1100);
  }
}

// ---------- loading a colour ----------
function loadTarget(tg, sub) {
  target = tg; result = null; state = 'pour'; pours = [];
  field.reset(); tin.setPaddle(false); tin.setPour(false);
  $('#chipSw').style.background = tg.hex;
  $('#chipYours').hidden = true;
  $('#chipName').textContent = tg.name[getLang()];
  $('#chipHex').textContent = settings.hard ? '#••••••' : tg.hex.toUpperCase();
  $('#chipSub').textContent = sub || '';
  $('#sheet').hidden = true;
  updateAmounts(); setCaption(); renderDots();
}

// ---------- daily ----------
const dailyData = () => store.get('daily', {});
function recordDaily() {
  const d = dailyData(); const k = dayKey();
  d[k] = d[k] || { c: [] };
  d[k].c[dailyIdx] = { s: result.score, h: result.hex, t: target.hex };
  store.set('daily', d); lobbyHello();
}
const dailyProgress = (k = dayKey()) => (dailyData()[k]?.c || []).filter(Boolean).length;
const dailyTotal = (k = dayKey()) => (dailyData()[k]?.c || []).filter(Boolean).reduce((a, c) => a + c.s, 0);
function puzzleNo() { const start = new Date(2026, 11, 29); const d = new Date(); d.setHours(0, 0, 0, 0); return Math.round((d - start) / 864e5) + 1; }
function dateLabel() { try { return new Intl.DateTimeFormat(getLang() === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US', { day: 'numeric', month: 'long' }).format(new Date()); } catch { return dayKey(); } }
function renderDots() {
  const el = $('#dots'); el.innerHTML = '';
  if (mode !== 'daily') return;
  for (let i = 0; i < 3; i++) { const d = document.createElement('i'); const c = dailyData()[dayKey()]?.c?.[i]; if (c) d.style.background = c.h; if (i === dailyIdx && !c) d.className = 'now'; el.appendChild(d); }
}
function startDaily() {
  const set = dailySet(dayKey()); const prog = dailyProgress();
  if (prog >= 3) { dailyIdx = 3; loadTarget(set[2], dateLabel()); showDailySummary(); return; }
  dailyIdx = prog;
  loadTarget(set[dailyIdx], `#${num(puzzleNo())} · ${dateLabel()} · ${t('colorN', { n: num(dailyIdx + 1), t: num(3) })}`);
}
function streakInfo() {
  const d = dailyData(); let streak = 0; const day = new Date();
  const k = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (dailyProgress(k(day)) < 3) day.setDate(day.getDate() - 1);
  while (dailyProgress(k(day)) >= 3) { streak++; day.setDate(day.getDate() - 1); }
  const totals = Object.keys(d).map(x => dailyTotal(x));
  return { streak, best: totals.length ? Math.max(...totals) : 0, played: Object.keys(d).length };
}
function nextIn() { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const s = Math.floor((m - n) / 1000); return `${num(Math.floor(s / 3600))}:${num(Math.floor((s % 3600) / 60)).padStart(2, getLang() === 'fa' ? '۰' : '0')}`; }
function showDailySummary() {
  const cs = dailyData()[dayKey()]?.c || []; const si = streakInfo();
  $('#sheet').hidden = false;
  $('#cmpT').style.background = 'transparent'; $('#cmpY').style.background = 'transparent'; $('#cmpTn').textContent = ''; $('#cmpYn').textContent = '';
  $('#verdict').textContent = t('totalToday'); $('#scoreNum').textContent = num(dailyTotal()); $('#deText').textContent = '/ ' + num(300);
  $('#hintLine').textContent = ''; $('#recipeLine').textContent = '';
  $('#sheetExtra').innerHTML = `<div class="daily-sum"><div class="chips">${cs.map(c => `<div><i style="background:${c.t}"><em style="background:${c.h}"></em></i><b>${num(c.s)}</b></div>`).join('')}</div>
    <div class="row"><span>${t('streak')}: <b>${num(si.streak)}</b></span><span>${t('best')}: <b>${num(si.best)}</b></span></div>
    <p class="muted">${t('nextIn')} ${nextIn()}</p></div>`;
  $('#nextBtn').hidden = false; $('#nextBtn').textContent = t('practice'); $('#shareBtn').hidden = false;
  dailyIdx = 3;
}
function emojiFor(hex) {
  const E = [['🔴', '#d0271f'], ['🟠', '#f07c1e'], ['🟡', '#f7d218'], ['🟢', '#3aa64a'], ['🔵', '#2a6fd0'], ['🟣', '#8a4bc0'], ['🟤', '#7a4a26'], ['⚫', '#222222'], ['⚪', '#f2f2f2']];
  const lab = rgbToLab(hexToRgb(hex)); let best = E[0], bd = 1e9;
  for (const e of E) { const d = deltaE00(lab, rgbToLab(hexToRgb(e[1]))); if (d < bd) { bd = d; best = e; } }
  return best[0];
}
$('#shareBtn').addEventListener('click', async () => {
  const cs = (dailyData()[dayKey()]?.c || []).filter(Boolean);
  const text = `${t('shareText', { d: '#' + num(puzzleNo()), s: num(dailyTotal()) })}\n${cs.map(c => `${emojiFor(c.t)}→${emojiFor(c.h)} ${num(c.s)}`).join('\n')}\n${location.href.split('#')[0]}`;
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast(t('copied')); } } catch { }
});

// ---------- practice ----------
function startPractice() { loadTarget(makeTarget('p:' + Math.random()), `${t('practice')} · ${t('best')} ${num(store.get('practiceBest', 0))}`); }

// ---------- multiplayer ----------
let lobby = null; const peers = { map: new Map() };
const arena = { round: -1, phase: 'aim', results: new Map(), live: new Map(), board: new Map(), submitted: false };
const isArena = () => mode === 'arena' || mode === 'room';
const roomId = () => (mode === 'room' ? 'room:' + roomCode : 'arena');
function lobbyHello() { lobby?.hello({ name: profile.name, color: profile.color, daily: dailyTotal(), dp: dailyProgress(), where: isArena() ? roomId() : mode }); }
function startLobby() {
  lobby = new Channel('lobby', {
    onPeers: m => { peers.map = m; updateOnline(); },
    onUpdate: () => updateOnline(),
    onMsg: onNet,
    onFail: () => $('#onlineBtn').classList.remove('live'),
  });
  lobby.ready.then(() => { if (!lobby.failed) $('#onlineBtn').classList.add('live'); });
  lobbyHello(); setInterval(lobbyHello, 15000);
}
function updateOnline() { $('#onlineCount').textContent = num(peers.map.size + 1); renderRivals(); }
function onNet(d, id) {
  if (!d || d.room !== roomId()) return;
  const p = peers.map.get(id) || {};
  if (d.t === 'live' && d.round === arena.round) { arena.live.set(id, { hex: d.hex, name: d.name || p.name, color: d.color || p.color }); renderRivals(); }
  if (d.t === 'res') {
    if (d.round === arena.round) { arena.results.set(id, { ...d }); arena.live.set(id, { hex: d.hex, name: d.name, color: d.color, done: true }); if (arena.phase === 'reveal') renderReveal(); }
    addBoard(id, d.name, d.color, d.score, d.round); renderRivals();
  }
}
function addBoard(id, name, color, pts, round) { const b = arena.board.get(id) || { name, color, pts: 0, rounds: new Set() }; if (b.rounds.has(round)) return; b.rounds.add(round); b.pts += pts; b.name = name; b.color = color; arena.board.set(id, b); }
let liveT = 0;
function sendLive() {
  if (!isArena() || state !== 'pour') return;
  const now = performance.now(); if (now - liveT < 600) return; liveT = now;
  const c = mix(amountsNow());
  lobby?.send({ t: 'live', room: roomId(), round: arena.round, hex: c ? rgbToHex(c) : '#ffffff', name: profile.name, color: profile.color });
}
function arenaSubmit() {
  if (arena.submitted) return; arena.submitted = true;
  const msg = { t: 'res', room: roomId(), round: arena.round, score: result ? result.score : 0, hex: result ? result.hex : '#ffffff', name: profile.name, color: profile.color };
  arena.results.set('me', msg); addBoard('me', profile.name, profile.color, msg.score, arena.round);
  lobby?.send(msg); renderRivals();
}
function arenaTick() {
  const now = Date.now(), round = Math.floor(now / ROUND_MS), into = now % ROUND_MS, phase = into < AIM_MS ? 'aim' : 'reveal';
  if (round !== arena.round) {
    arena.round = round; arena.results = new Map(); arena.live = new Map(); arena.submitted = false; arena.phase = 'aim';
    loadTarget(makeTarget('arena:' + roomId() + ':' + round), mode === 'room' ? t('roomCode') + ': ' + roomCode : t('arena'));
    $('#timer').classList.remove('reveal'); sfx.round(); renderRivals();
  }
  if (phase !== arena.phase) {
    arena.phase = phase;
    if (phase === 'reveal') {
      if (pour) stopPour(pour.i);
      if (state === 'pour') { if (field.total() > 0) { field.stir = 0; field.homogenise(); finishMix(); } else { arenaSubmit(); state = 'done'; setCaption(t('timeUp')); } }
      if (state === 'mixing') { field.stir = 0; field.homogenise(); tin.setPaddle(false); finishMix(); }
      $('#timer').classList.add('reveal'); setTimeout(renderReveal, 300);
      updateAmounts();
    }
  }
  const left = phase === 'aim' ? AIM_MS - into : ROUND_MS - into, total = phase === 'aim' ? AIM_MS : ROUND_MS - AIM_MS;
  $('#timerNum').textContent = num(Math.ceil(left / 1000));
  $('#timerArc').style.strokeDashoffset = String(119.4 * (1 - left / total));
  if (phase === 'aim' && left < 4000 && Math.ceil(left / 1000) !== arena._b) { arena._b = Math.ceil(left / 1000); sfx.beep(); }
  if (state === 'pour' && pour) sendLive();
}
function renderRivals() {
  const el = $('#rivals');
  if (!isArena()) { el.hidden = true; return; }
  const here = [...peers.map.values()].filter(p => p.where === roomId());
  const rows = [{ id: 'me', name: profile.name, color: profile.color }, ...here].map(p => {
    const lv = p.id === 'me' ? { hex: result ? result.hex : (mix(amountsNow()) ? rgbToHex(mix(amountsNow())) : '#ffffff'), done: !!result } : arena.live.get(p.id) || {};
    return { ...p, hex: lv.hex || '#ffffff', done: lv.done || arena.results.has(p.id), pts: arena.board.get(p.id)?.pts || 0 };
  }).sort((a, b) => b.pts - a.pts);
  el.hidden = false;
  el.innerHTML = rows.map(r => `<span class="rival ${r.done ? 'done' : ''}" title="${esc(r.name)}"><i style="background:${r.hex}"></i>${esc(r.name)}${r.id === 'me' ? ' (' + t('you') + ')' : ''} · <b>${num(r.pts)}</b></span>`).join('');
}
function renderReveal() {
  const list = [...arena.results.entries()].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.score - a.score);
  if ($('#sheet').hidden) {
    if (result) showSheet();
    else { $('#sheet').hidden = false; $('#cmpT').style.background = target.hex; $('#cmpTn').textContent = target.name[getLang()]; $('#cmpY').style.background = 'transparent'; $('#cmpYn').textContent = '–'; $('#verdict').textContent = t('timeUp'); $('#scoreNum').textContent = num(0); $('#deText').textContent = ''; $('#hintLine').textContent = ''; $('#recipeLine').innerHTML = `${t('recipe')}: ${recipeHTML(target.amounts)}`; $('#nextBtn').hidden = true; $('#shareBtn').hidden = true; }
  }
  $('#sheetExtra').innerHTML = `<p class="muted" style="margin:10px 0 0;text-align:center">${t('roundResults')} · ${t('roundIn')} <b id="revLeft"></b></p>` +
    (list.length ? `<div class="gallery">${list.map((r, i) => `<div class="${r.id === 'me' ? 'me' : ''}"><i style="background:${r.hex}"></i><b>${num(i + 1)}. ${esc(r.name)}</b><span>${num(r.score)}</span></div>`).join('')}</div>` : `<p class="muted">${t('noOne')}</p>`);
  const upd = () => { const e = $('#revLeft'); if (!e) return; e.textContent = num(Math.ceil((ROUND_MS - (Date.now() % ROUND_MS)) / 1000)); if (arena.phase === 'reveal') setTimeout(upd, 250); };
  upd(); renderRivals();
}

// ---------- modes ----------
function switchMode(m) {
  if (m === 'room' && !roomCode) { openRoom(); return; }
  if (pour) stopPour(pour.i);
  mode = m;
  document.querySelectorAll('.mode').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#timer').hidden = !isArena(); $('#dots').hidden = isArena();
  arena.round = -1; arena.board = new Map();
  if (m === 'daily') startDaily();
  if (m === 'practice') startPractice();
  if (isArena()) { arenaTick(); toast(t('arenaInfo'), 3500); }
  renderRivals(); lobbyHello();
  history.replaceState(null, '', m === 'room' ? '#room=' + roomCode : m === 'daily' ? location.pathname : '#' + m);
}
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { sfx.tick(); switchMode(b.dataset.mode); }));

// ---------- modals ----------
const modal = $('#modal');
function openModal(html) { $('#modalBody').innerHTML = html; translatePage(); modal.showModal(); }
$('#helpBtn').addEventListener('click', () => openModal(`<h2>${t('howTo')}</h2><p>${t('howToBody')}</p>`));
$('#statsBtn').addEventListener('click', () => {
  const si = streakInfo();
  const days = [...Array(7)].map((_, i) => { const x = new Date(); x.setDate(x.getDate() - (6 - i)); const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; return { v: dailyTotal(k), l: new Intl.DateTimeFormat(getLang() === 'fa' ? 'fa-IR' : 'en-US', { weekday: 'narrow' }).format(x) }; });
  openModal(`<h2>${t('best')}</h2><div class="stat-grid"><div><b>${num(si.played)}</b><span>${t('played')}</span></div><div><b>${num(si.streak)}</b><span>${t('streak')}</span></div><div><b>${num(si.best)}</b><span>${t('best')}</span></div></div>
    <div class="hist">${days.map(d => `<div style="height:${Math.max(3, d.v / 3)}%"><span>${d.l}</span></div>`).join('')}</div>`);
});
$('#setBtn').addEventListener('click', () => {
  openModal(`<h2>${t('settings')}</h2>
    <label class="sw-row"><span>${t('sound')}</span><input type="checkbox" id="sSound" ${localStorage.getItem('rangbaz.mute') === '1' ? '' : 'checked'}></label>
    <label class="sw-row"><span>${t('hardMode')}</span><input type="checkbox" id="sHard" ${settings.hard ? 'checked' : ''}></label>
    <label class="muted">${t('nickname')}</label><div class="field"><input id="nickIn" maxlength="20" value="${esc(profile.name)}"></div>`);
  $('#sSound').onchange = e => localStorage.setItem('rangbaz.mute', e.target.checked ? '0' : '1');
  $('#sHard').onchange = e => { settings.hard = e.target.checked; store.set('settings', settings); if (target) $('#chipHex').textContent = settings.hard ? '#••••••' : target.hex.toUpperCase(); };
  $('#nickIn').onchange = e => { profile.name = e.target.value.trim().slice(0, 20) || profile.name; store.set('profile', profile); lobbyHello(); renderRivals(); };
});
$('#onlineBtn').addEventListener('click', () => {
  const all = [{ name: profile.name + ' (' + t('you') + ')', color: profile.color, daily: dailyTotal(), dp: dailyProgress(), where: isArena() ? roomId() : mode }, ...peers.map.values()].sort((a, b) => (b.daily || 0) - (a.daily || 0));
  const wl = w => (w === 'arena' ? t('arena') : String(w).startsWith('room:') ? t('room') : t(w));
  openModal(`<h2>${num(all.length)} ${t('online')}</h2><p class="muted">${t('worldToday')}</p>
    <ul class="plist">${all.map(p => `<li><span class="av" style="background:${p.color}">${esc((p.name || '?').trim()[0])}</span><span class="nm">${esc(p.name)}<br><small>${wl(p.where)}</small></span><b>${p.dp ? num(p.daily) : '–'}</b></li>`).join('')}</ul>
    ${lobby?.failed ? `<p class="muted">${t('p2pOff')}</p>` : ''}<button type="button" class="ghost" id="goArena">${t('arena')}</button>`);
  $('#goArena').onclick = () => { modal.close(); switchMode('arena'); };
});
function openRoom() {
  const code = roomCode || Math.random().toString(36).slice(2, 7).toUpperCase();
  openModal(`<h2>${t('room')}</h2><p>${t('roomInfo')}</p><div class="room-code">${code}</div>
    <div class="field"><input id="codeIn" maxlength="8" placeholder="${t('roomCode')}" style="direction:ltr;text-transform:uppercase"><button type="button" class="ghost" id="joinBtn">${t('joinRoom')}</button></div>
    <button type="button" class="cta" id="createBtn">${t('createRoom')} · ${t('copyLink')}</button>`);
  $('#createBtn').onclick = async () => { roomCode = code; try { await navigator.clipboard.writeText(location.href.split('#')[0] + '#room=' + code); toast(t('copied')); } catch { } modal.close(); switchMode('room'); };
  $('#joinBtn').onclick = () => { const v = $('#codeIn').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!v) return; roomCode = v; modal.close(); switchMode('room'); };
}

// ---------- wiring ----------
$('#mixBtn').addEventListener('click', startMix);
$('#freshBtn').addEventListener('click', freshTin);
$('#undoBtn').addEventListener('click', undo);
$('#langBtn').addEventListener('click', () => {
  setLang(getLang() === 'fa' ? 'en' : 'fa'); translatePage(); labelPots();
  if (target) $('#chipName').textContent = target.name[getLang()];
  if (mode === 'daily' && dailyIdx < 3) $('#chipSub').textContent = `#${num(puzzleNo())} · ${dateLabel()} · ${t('colorN', { n: num(dailyIdx + 1), t: num(3) })}`;
  setCaption(state === 'mixing' ? t('mixing') : undefined); updateOnline();
  if (!$('#sheet').hidden && result && !isArena()) showSheet();
});
const KEYS = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, r: 0, y: 1, b: 2, w: 3, k: 4, '۱': 0, '۲': 1, '۳': 2, '۴': 3, '۵': 4 };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || modal.open || e.repeat) return;
  const i = KEYS[e.key.toLowerCase()];
  if (i !== undefined) { startPour(i); document.querySelector(`.pot[data-i="${i}"]`).classList.add('on'); }
  if (e.key === 'm' || e.key === 'M' || e.key === 'Enter') { if (state === 'pour') startMix(); else if (state === 'done' && !$('#nextBtn').hidden) $('#nextBtn').click(); }
  if (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) undo();
});
addEventListener('keyup', e => { const i = KEYS[e.key.toLowerCase()]; if (i !== undefined) stopPour(i); });

// ---------- loop ----------
let last = performance.now(), simAcc = 0;
function loop(now) {
  window.__frames = (window.__frames || 0) + 1;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  pourTick(dt, now);
  mixTick(dt, now);
  simAcc += dt;
  if (simAcc >= 1 / 40) { field.step(Math.min(simAcc, 0.05)); simAcc = 0; }
  if (isArena()) arenaTick();
  tin.render();
  requestAnimationFrame(loop);
}

applyDir(); translatePage(); labelPots(); resize(); startLobby();
const h = location.hash;
if (h.startsWith('#room=')) { roomCode = h.slice(6).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); switchMode('room'); }
else if (h === '#arena') switchMode('arena');
else if (h === '#practice') switchMode('practice');
else switchMode('daily');
requestAnimationFrame(loop);
if (!store.get('seenHelp', false)) { store.set('seenHelp', true); setTimeout(() => $('#helpBtn').click(), 700); }
