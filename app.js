(() => {
'use strict';
/* ====== Konstansok ====== */
const LEN = 5, TRIES = 6, MATCH_WORDS = 5, WORD_TIME = 180000, COUNTDOWN = 3000, REVEAL_TIME = 10000;
const BASE = [0, 100, 80, 60, 45, 30, 20], SPEED = 30;
const STAG = 110, FLIP = 420, REVEAL_MS = (LEN - 1) * STAG + FLIP;   // csempe-felfordulás üteme (ms)
const STATE_TXT = ['nincs a szóban', 'máshol van', 'jó helyen'];
const SFX = window.SFX || new Proxy({}, {get: () => () => {}});
const PEER_PREFIX = 'betuvadasz-hu-';
/* Elutasított szavak névtelen naplója (Google űrlap → táblázat); naponta Claude nézi át */
const LOG_FORM = {id: '__LOG_FORM_ID__', entry: '__LOG_FORM_ENTRY__'}; // a GitHub Actions telepítéskor tölti ki titkos beállításból
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ABC = 'aábcdeéfghiíjklmnoóöőpqrstuúüűvwxyz';
const KEYFIX = {'õ': 'ő', 'ô': 'ő', 'ò': 'ó', 'û': 'ű', 'ũ': 'ű', 'ù': 'ú'};
const SOL = (window.BV_SOL || '').split(' ').filter(Boolean);
const GUESS = new Set((window.BV_GUESS || '').split(' ').filter(Boolean));

/* ====== Segédek ====== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = n => Array.from({length: n}, () => CODE_ABC[Math.random() * CODE_ABC.length | 0]).join('');
let toastT;
function toast(msg, ms = 2600) {
  const t = $('toast'); t.textContent = msg; t.hidden = false; void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.classList.remove('show'); toastT = setTimeout(() => { t.hidden = true; }, 220); }, ms);
}
function show(v) { for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== 'v-' + v; $('app').classList.toggle('playing', v === 'game'); window.scrollTo(0, 0); if (v === 'home') playDemo(); }
function setMsg(id, t, err) { const e = $(id); e.textContent = t; e.classList.toggle('err', !!err); }
const myPid = (() => { try { let p = sessionStorage.getItem('bv_pid'); if (!p) { p = rid(10); sessionStorage.setItem('bv_pid', p); } return p; } catch { return rid(10); } })();

/* ====== Kiértékelés: 2 = jó helyen, 1 = máshol van, 0 = nincs ====== */
function evaluate(g, s) {
  g = [...g]; s = [...s];
  const res = Array(LEN).fill(0), left = {};
  for (let i = 0; i < LEN; i++) { if (g[i] === s[i]) res[i] = 2; else left[s[i]] = (left[s[i]] || 0) + 1; }
  for (let i = 0; i < LEN; i++) if (res[i] !== 2 && left[g[i]] > 0) { res[i] = 1; left[g[i]]--; }
  return res.join('');
}
const isWordShape = w => [...w].length === LEN && [...w].every(c => ABC.includes(c));

/* ====== Szókészlet – eszközönként ismétlődés nélkül ====== */
function pickWords(n, exclude = []) {
  const used = new Set([...store.get('bv_used', []), ...exclude]);
  let fresh = shuffle(SOL.filter(w => !used.has(w)));
  if (fresh.length < n) {
    toast('Minden szón végigmentél ezen az eszközön! A szókészlet újraindul.', 5000);
    store.set('bv_used', []);
    fresh = fresh.concat(shuffle(SOL.filter(w => !fresh.includes(w) && !exclude.includes(w))));
  }
  return fresh.slice(0, n);
}
function markUsed(words) {
  const used = new Set(store.get('bv_used', [])); words.forEach(w => used.add(w));
  if (used.size >= SOL.length) { used.clear(); words.forEach(w => used.add(w)); }
  store.set('bv_used', [...used]);
}
function poolInfo() {
  const used = new Set(store.get('bv_used', []));
  $('poolinfo').textContent = SOL.length
    ? `${SOL.length} kitalálandó szó és ${GUESS.size.toLocaleString('hu-HU')} elfogadott tipp · ezen az eszközön még ${SOL.filter(w => !used.has(w)).length} új szó vár rád`
    : 'A szólista nem töltődött be. Frissítsd az oldalt.';
}

/* ====== Elutasított szavak naplózása ====== */
let rejected = new Set();
function logReject(w) { if (rejected.size < 40) rejected.add(w); }
function sendRejected() {
  if (!rejected.size || !LOG_FORM.id || LOG_FORM.id.startsWith('__')) { rejected.clear(); return; }
  const body = new URLSearchParams();
  body.append(LOG_FORM.entry, [...rejected].join('\n'));
  rejected.clear();
  try { fetch(`https://docs.google.com/forms/d/e/${LOG_FORM.id}/formResponse`, {method: 'POST', mode: 'no-cors', body, keepalive: true}).catch(() => {}); } catch {}
}

/* ====== Tábla és billentyűzet ====== */
const B = {rows: [], cur: '', locked: true, done: false, pending: false, keys: {}, wi: -1, match: -1, word: null, gen: 0};
function buildBoard() {
  let h = '';
  for (let r = 0; r < TRIES; r++) h += `<div class="row" role="row">${'<div class="tile" role="gridcell"></div>'.repeat(LEN)}</div>`;
  $('board').innerHTML = h;
}
function drawRow(r, anim) {
  const row = $('board').children[r]; if (!row) return;
  const data = B.rows[r], txt = data ? [...data.w] : (r === B.rows.length && !B.done ? [...B.cur] : []);
  const gen = B.gen;
  [...row.children].forEach((t, i) => {
    t.textContent = txt[i] || '';
    t.className = 'tile' + (txt[i] ? ' filled' : '');
    t.setAttribute('aria-label', txt[i] ? txt[i] + (data ? ', ' + STATE_TXT[data.p[i]] : '') : 'üres');
    if (data) {
      const st = +data.p[i];
      if (anim) {
        t.style.setProperty('--d', (i * STAG) + 'ms'); t.classList.add('flip');
        /* a szín és a hang a felfordulás felénél jön, amikor a csempe élre fordul */
        setTimeout(() => { if (gen !== B.gen) return; t.classList.add('s' + st); SFX.flip(st); }, i * STAG + FLIP / 2);
      } else { t.style.removeProperty('--d'); t.className = 'tile s' + st; }
    }
  });
}
function drawBoard() { for (let r = 0; r < TRIES; r++) drawRow(r, false); drawKeys(false); }
function resetBoard() { B.gen++; B.rows = []; B.cur = ''; B.done = false; B.pending = false; B.keys = {}; buildBoard(); drawBoard(); setMsg('g-fb', ''); }

const KROWS = ['áéíóöőúüű', 'qwertzuiop', 'asdfghjkl', ['enter', ...'yxcvbnm', 'back']];
function buildKbd() {
  $('kbd').innerHTML = KROWS.map(r => `<div class="krow">${[...r].map(k =>
    k === 'enter' ? '<button class="key wide" data-k="enter" aria-label="Beküldés">Beküld</button>'
    : k === 'back' ? '<button class="key wide" data-k="back" aria-label="Törlés">⌫</button>'
    : `<button class="key" data-k="${k}">${k}</button>`).join('')}</div>`).join('');
  $('kbd').addEventListener('click', e => { const b = e.target.closest('.key'); if (b) { onKey(b.dataset.k); b.blur(); } });
}
function drawKeys(anim) {
  const best = {};
  B.rows.forEach(({w, p}) => [...w].forEach((c, i) => { best[c] = Math.max(best[c] ?? -1, +p[i]); }));
  for (const b of $('kbd').querySelectorAll('.key[data-k]')) {
    const st = best[b.dataset.k];
    const cls = 'key' + (b.dataset.k.length > 1 ? ' wide' : '') + (st != null ? ' s' + st : '');
    const changed = b.className.replace(' chg', '') !== cls;
    b.className = cls;
    if (anim && changed) { void b.offsetWidth; b.classList.add('chg'); }
  }
}
function shake() {
  const row = $('board').children[B.rows.length]; if (!row) return;
  if (!row._sh) { row._sh = true; row.addEventListener('animationend', e => { if (e.target === row) row.classList.remove('shake'); }); }
  row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake');
  SFX.bad(); SFX.haptic(40);
}

function onKey(k) {
  if (B.locked || B.done || B.pending) return;
  if (k === 'enter') return submit();
  if (k === 'back') { if (B.cur) SFX.del(); B.cur = [...B.cur].slice(0, -1).join(''); return drawRow(B.rows.length); }
  if ([...B.cur].length < LEN && ABC.includes(k)) { B.cur += k; SFX.key(); drawRow(B.rows.length); }
}
document.addEventListener('keydown', e => {
  if ($('v-game').hidden || e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState?.('AltGraph'))) return;
  if (document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (e.key === 'Enter') { e.preventDefault(); if (role === 'solo' && B.done && !$('g-after').hidden) startSolo(); else onKey('enter'); return; }
  if (e.key === 'Backspace') { e.preventDefault(); onKey('back'); return; }
  if (e.key.length === 1) { let k = e.key.toLowerCase(); k = KEYFIX[k] || k; if (ABC.includes(k)) { e.preventDefault(); onKey(k); } }
});

function submit() {
  const w = B.cur;
  if ([...w].length < LEN) { shake(); return toast('Öt betű kell.'); }
  if (!GUESS.has(w)) { shake(); logReject(w); return toast('Ezt a szót nem ismerem. Feljegyeztem, naponta átnézzük.', 3200); }
  if (B.rows.some(r => r.w === w)) { shake(); return toast('Ezt már tippelted.'); }
  if (role === 'solo') addRow(w, evaluate(w, B.word));
  else if (role === 'host') { const p = hostGuess(myPid, w); if (p) addRow(w, p); else { shake(); toast('Ez a tipp már nem fér bele.'); } }
  else if (role === 'guest') { B.pending = true; try { hostConn.send({t: 'guess', wi: B.wi, w}); } catch { B.pending = false; } setTimeout(() => { B.pending = false; }, 4000); }
}
function addRow(w, p) {
  B.rows.push({w, p}); B.cur = ''; B.pending = false;
  const r = B.rows.length - 1, gen = B.gen;
  drawRow(r, true); drawRow(r + 1);
  setTimeout(() => { if (gen === B.gen) drawKeys(true); }, REVEAL_MS);
  if (p === '2'.repeat(LEN)) { B.done = true; setTimeout(() => { if (gen === B.gen) $('board').children[r].classList.add('win'); }, REVEAL_MS); finish(true); }
  else if (B.rows.length >= TRIES) { B.done = true; finish(false); }
}
function finish(won, quiet) {
  const gen = B.gen;
  if (!quiet) setTimeout(() => {
    if (gen !== B.gen) return;
    if (won) { SFX.win(); SFX.haptic([30, 40, 30, 40, 60]); } else { SFX.lose(); SFX.haptic(80); }
  }, REVEAL_MS + 60);
  if (role === 'solo') return setTimeout(() => soloEnd(won), REVEAL_MS + (won ? 900 : 600));
  setMsg('g-fb', won ? `Megvan ${B.rows.length}. tippre! Várjuk a többieket…` : 'Elfogytak a tippek. Várjuk a többieket…');
}

/* ====== Egyjátékos mód ====== */
function startSolo() {
  role = 'solo';
  B.word = pickWords(1)[0]; markUsed([B.word]);
  B.locked = false; resetBoard();
  $('g-after').hidden = true; $('g-timer').hidden = true; $('g-who').hidden = true; $('g-count').hidden = true; $('kbd').hidden = false;
  const st = store.get('bv_stats', null);
  $('g-prog').textContent = 'Egyjátékos';
  $('g-score').textContent = st && st.streak ? `Sorozat: ${st.streak}` : '';
  show('game');
}
function soloEnd(won) {
  const st = store.get('bv_stats', {played: 0, won: 0, streak: 0, max: 0, dist: [0, 0, 0, 0, 0, 0]});
  st.played++;
  if (won) { st.won++; st.streak++; st.max = Math.max(st.max, st.streak); st.dist[B.rows.length - 1]++; } else st.streak = 0;
  store.set('bv_stats', st);
  sendRejected();
  const msgs = ['Zseniális!', 'Lenyűgöző!', 'Remek!', 'Szép munka!', 'Megvan!', 'Hajszál híján!'];
  $('a-title').textContent = won ? msgs[B.rows.length - 1] : 'Most elúszott…';
  $('a-word').textContent = B.word;
  const mx = Math.max(1, ...st.dist);
  $('a-stats').innerHTML = `<div><b>${st.played}</b><span>játék</span></div><div><b>${Math.round(100 * st.won / st.played)}%</b><span>nyert</span></div><div><b>${st.streak}</b><span>sorozat</span></div><div><b>${st.max}</b><span>leghosszabb</span></div>` +
    `<div class="dist">${st.dist.map((n, i) => `<div>${i + 1}<i class="${won && i === B.rows.length - 1 ? 'cur' : ''}" style="width:${8 + 92 * n / mx}%">${n}</i></div>`).join('')}</div>`;
  $('g-score').textContent = st.streak ? `Sorozat: ${st.streak}` : '';
  $('kbd').hidden = true; $('g-after').hidden = false;
  setTimeout(() => $('b-new').focus(), 50);
}

/* ====== Hálózat ====== */
let peer = null, conns = new Map(), hostConn = null;
let role = null;   // 'solo' | 'host' | 'guest'
let S = null;      // a gazda hiteles állapota
let V = null;      // amit a kliens lát (pillanatkép)
let clockOff = 0, tick = null, lastNudge = 0, wake = null;

function newState(code) {
  return {code, phase: 'lobby', match: 0, words: [], wi: 0, endsAt: 0, players: {}, boards: {}, results: [], matches: [], usedInSession: []};
}
function addPlayer(pid, name) {
  const p = S.players[pid];
  if (p) { p.online = true; p.name = name || p.name; }
  else S.players[pid] = {name: name || 'Játékos', online: true, total: 0, matches: 0, wins: 0, best: 0};
}
/* Pillanatkép: a szót és mások betűit csak a szó végén árulja el */
function snapshot() {
  const play = S.phase === 'countdown' || S.phase === 'play';
  return {code: S.code, phase: S.phase, match: S.match, wi: S.wi, n: S.words.length, endsAt: S.endsAt, now: Date.now(),
    players: Object.entries(S.players).map(([pid, p]) => {
      const b = S.boards[pid];
      return {pid, name: p.name, online: p.online, total: p.total, matches: p.matches, wins: p.wins, best: p.best,
        pats: b ? b.rows.map(r => r.p) : [], done: !!(b && b.done), solved: !!(b && b.solved)};
    }),
    results: S.results.slice(0, play ? S.wi : S.wi + 1),
    last: S.matches.slice(-1), session: sessionTable()};
}
function broadcast() {
  const snap = snapshot();
  for (const c of conns.values()) if (c.open) try { c.send({t: 'snap', s: snap}); } catch {}
  onSnap(snap, true);
}
function hostMessage(conn, msg) {
  const pid = conn.metadata && conn.metadata.pid;
  if (!pid || !msg) return;
  if (msg.t === 'guess') {
    const w = String(msg.w || '').toLowerCase().slice(0, 12);
    const p = S.phase === 'play' && msg.wi === S.wi ? hostGuess(pid, w) : null;
    try { conn.send({t: 'res', wi: msg.wi, w, p}); } catch {}
  }
  hostLoop();
}
function hostGuess(pid, w) {
  if (!S || S.phase !== 'play' || !S.players[pid] || !isWordShape(w)) return null;
  const sol = S.words[S.wi];
  if (!GUESS.has(w) && w !== sol) return null;
  const b = S.boards[pid] || (S.boards[pid] = {rows: [], done: false, solved: false, n: 0, pts: 0});
  if (b.done || b.rows.length >= TRIES || b.rows.some(r => r.w === w)) return null;
  const p = evaluate(w, sol);
  b.rows.push({w, p});
  if (p === '2'.repeat(LEN)) { b.solved = b.done = true; b.n = b.rows.length; b.pts = BASE[b.n] + Math.round(SPEED * Math.max(0, S.endsAt - Date.now()) / WORD_TIME); }
  else if (b.rows.length >= TRIES) b.done = true;
  S.lastAt = Date.now();
  broadcast();
  return p;
}

function startHosting(name) {
  role = 'host';
  const tryOpen = attempt => {
    const code = rid(5);
    setMsg('home-msg', 'Szoba létrehozása…');
    peer = new Peer(PEER_PREFIX + code, {debug: 0});
    peer.on('open', () => { S = newState(code); addPlayer(myPid, name); location.hash = code; show('lobby'); broadcast(); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && attempt < 4) { peer.destroy(); tryOpen(attempt + 1); return; }
      if (!S) { setMsg('home-msg', 'Nem sikerült kapcsolódni a szobaszerverhez. Ellenőrizd az internetet, és próbáld újra.', true); role = null; }
      else toast('Hálózati hiba: ' + e.type);
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
    peer.on('connection', conn => {
      conn.on('open', () => {
        const {pid, name: nm} = conn.metadata || {};
        if (!pid) return conn.close();
        const old = conns.get(pid); if (old && old !== conn) try { old.close(); } catch {}
        conns.set(pid, conn); addPlayer(pid, String(nm || '').slice(0, 16));
        const b = S.boards[pid];
        if (b && (S.phase === 'play' || S.phase === 'countdown')) try { conn.send({t: 'mine', match: S.match, wi: S.wi, rows: b.rows}); } catch {}
        broadcast();
      });
      conn.on('data', m => hostMessage(conn, m));
      conn.on('close', () => {
        const pid = conn.metadata && conn.metadata.pid;
        if (conns.get(pid) === conn) { conns.delete(pid); if (S && S.players[pid]) S.players[pid].online = false; broadcast(); }
      });
    });
  };
  tryOpen(0);
}
function joinRoom(code, name) {
  role = 'guest';
  setMsg('home-msg', 'Csatlakozás a(z) ' + code + ' szobához…');
  peer = new Peer(undefined, {debug: 0});
  let opened = false, signal = false;
  const fail = txt => { setMsg('home-msg', txt, true); role = null; try { peer.destroy(); } catch {} show('home'); };
  const to = setTimeout(() => { if (!opened) fail(signal
    ? 'A szoba megvan, de a közvetlen kapcsolat nem jött létre. Próbáld újra, vagy válts hálózatot (pl. wifi helyett mobilnet).'
    : 'A szobaszerver nem érhető el ezen a hálózaton. Ellenőrizd az internetet, és próbáld újra.'); }, 15000);
  peer.on('open', () => {
    signal = true;
    hostConn = peer.connect(PEER_PREFIX + code, {reliable: true, metadata: {pid: myPid, name}});
    hostConn.on('open', () => { opened = true; clearTimeout(to); location.hash = code; });
    hostConn.on('data', m => {
      if (!m) return;
      if (m.t === 'snap') onSnap(m.s, false);
      else if (m.t === 'res' && m.wi === B.wi) {
        B.pending = false;
        if (m.p) addRow(m.w, m.p); else { shake(); toast('A tipp nem ment át (lejárt az idő?).'); }
      } else if (m.t === 'mine') { pendingMine = m; applyMine(); }
    });
    hostConn.on('close', () => { if (role === 'guest') { toast('A kapcsolat a szobával megszakadt. A gazda kiléphetett.', 6000); leave(); } });
  });
  peer.on('error', e => {
    if (e.type === 'peer-unavailable') { clearTimeout(to); fail('Nem található ilyen szoba, vagy a gazda már bezárta. Ellenőrizd a kódot.'); }
    else if (!opened) { clearTimeout(to); fail('Nem sikerült kapcsolódni a szobaszerverhez. Próbáld újra.'); }
  });
}
function leave() {
  clearInterval(tick); try { wake && wake.release(); } catch {} wake = null;
  sendRejected();
  try { hostConn && hostConn.close(); } catch {}
  try { peer && peer.destroy(); } catch {}
  peer = null; hostConn = null; conns.clear(); role = null; S = null; V = null; B.locked = true; B.wi = -1; B.match = -1; lastRev = ''; lastEnd = 0; lastPhase = null;
  history.replaceState(null, '', location.pathname + location.search);
  show('home'); poolInfo();
}

/* ====== Meccs menete (gazda) ====== */
function startMatch() {
  S.match++; S.words = pickWords(MATCH_WORDS, S.usedInSession); S.usedInSession.push(...S.words);
  S.wi = 0; S.results = [];
  beginWord();
}
function beginWord() { S.phase = 'countdown'; S.endsAt = Date.now() + COUNTDOWN; S.boards = {}; broadcast(); }
function hostLoop() {
  if (!S || role !== 'host') return;
  const now = Date.now();
  if (S.phase === 'countdown' && now >= S.endsAt) { S.phase = 'play'; S.endsAt = now + WORD_TIME; broadcast(); }
  else if (S.phase === 'play') {
    const online = Object.entries(S.players).filter(([, p]) => p.online).map(([pid]) => pid);
    const all = online.length && online.every(pid => S.boards[pid] && S.boards[pid].done) && now - (S.lastAt || 0) > 1800;
    if (now >= S.endsAt || all) endWord();
  }
  else if (S.phase === 'reveal' && now >= S.endsAt) nextWord();
}
function endWord() {
  const rows = Object.keys(S.players).map(pid => {
    const b = S.boards[pid];
    return {pid, words: b ? b.rows.map(r => r.w) : [], pats: b ? b.rows.map(r => r.p) : [], solved: !!(b && b.solved), n: b ? b.n : 0, pts: b && b.solved ? b.pts : 0};
  });
  S.results[S.wi] = {word: S.words[S.wi], rows};
  S.phase = 'reveal'; S.endsAt = Date.now() + REVEAL_TIME;
  broadcast();
}
function nextWord() {
  if (!S || S.phase !== 'reveal') return;
  if (S.wi + 1 < S.words.length) { S.wi++; beginWord(); } else endMatch();
}
function endMatch() {
  const per = {};
  Object.keys(S.players).forEach(pid => per[pid] = S.results.map(r => (r.rows.find(x => x.pid === pid) || {pts: 0}).pts));
  const totals = Object.entries(per).map(([pid, a]) => [pid, a.reduce((x, y) => x + y, 0)]);
  const top = Math.max(0, ...totals.map(t => t[1]));
  totals.forEach(([pid, t]) => { const p = S.players[pid]; p.total += t; p.matches++; p.best = Math.max(p.best, t); if (t === top && top > 0 && totals.length > 1) p.wins++; });
  S.matches.push({match: S.match, per, names: Object.fromEntries(Object.entries(S.players).map(([k, p]) => [k, p.name]))});
  S.phase = 'end';
  broadcast();
}
function sessionTable() {
  return Object.entries(S.players).map(([pid, p]) => ({pid, name: p.name, total: p.total, matches: p.matches, wins: p.wins, best: p.best, online: p.online}))
    .sort((a, b) => b.total - a.total);
}

/* ====== Megjelenítés (mindenki) ====== */
const hostNow = () => Date.now() + clockOff;
function onSnap(s, local) {
  clockOff = local ? 0 : s.now - Date.now();
  V = s;
  if (s.phase === 'lobby') renderLobby(s);
  else if (s.phase === 'countdown' || s.phase === 'play') renderPlay(s);
  else if (s.phase === 'reveal') renderReveal(s);
  else if (s.phase === 'end') renderEnd(s);
}
function renderLobby(s) {
  show('lobby');
  $('l-code').textContent = s.code;
  $('l-link').value = location.origin + location.pathname + '#' + s.code;
  $('l-players').innerHTML = s.players.map(p => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}${p.pid === myPid ? '<span class="you">te</span>' : ''}</li>`).join('');
  $('b-start').hidden = role !== 'host';
  const n = s.players.filter(p => p.online).length;
  setMsg('l-msg', role === 'host'
    ? (n < 2 ? 'Várakozás a többi játékosra… (egyedül is indíthatsz)' : `${n} játékos a szobában. Indulhat a meccs!`) + ' Te vagy a szoba gazdája: játék közben tartsd ezt az oldalt nyitva, előtérben.'
    : 'Várakozás, hogy a gazda elindítsa a meccset…');
}
const mini = pats => `<span class="mini">${Array.from({length: TRIES}, (_, r) => [...(pats[r] || '     ')].map(c => `<i class="${c === ' ' ? '' : 's' + c}"></i>`).join('')).join('')}</span>`;
/* újracsatlakozás után a gazda visszaküldi a vendég korábbi tippjeit */
let pendingMine = null, lastWarn = 0, prevSolved = new Set(), lastPhase = null, lastRev = '', lastEnd = 0;
function applyMine() {
  const m = pendingMine;
  if (!m || m.wi !== B.wi || m.match !== B.match) return;
  pendingMine = null;
  if (B.rows.length || !(m.rows || []).length) return;
  B.rows = m.rows; B.cur = '';
  B.done = B.rows.length >= TRIES || B.rows.some(r => r.p === '2'.repeat(LEN));
  drawBoard();
  if (B.done) finish(B.rows[B.rows.length - 1].p === '2'.repeat(LEN), true);
}
function myMatchPts(s) { let t = 0; (s.results || []).forEach(r => { if (r) t += (r.rows.find(x => x.pid === myPid) || {pts: 0}).pts; }); return t; }
function renderPlay(s) {
  const fresh = B.wi !== s.wi || B.match !== s.match;
  if (fresh) { B.wi = s.wi; B.match = s.match; resetBoard(); lastWarn = 0; prevSolved = new Set(); lastPhase = null; }
  if (!fresh && lastPhase === 'countdown' && s.phase === 'play') SFX.go();
  lastPhase = s.phase;
  applyMine();
  if ($('v-game').hidden) show('game');
  $('g-after').hidden = true; $('g-timer').hidden = false; $('g-who').hidden = false; $('kbd').hidden = false;
  $('g-prog').textContent = `${s.match}. meccs · ${s.wi + 1}/${s.n}. szó`;
  $('g-score').textContent = `${myMatchPts(s)} pont`;
  $('g-count').hidden = s.phase !== 'countdown';
  const me = s.players.find(p => p.pid === myPid);
  if (me && me.done && !B.done && role === 'guest' && B.rows.length) B.done = true;
  B.locked = s.phase !== 'play';
  const others = s.players.filter(p => p.pid !== myPid);
  const solvedNow = new Set(others.filter(p => p.solved).map(p => p.pid));
  for (const pid of solvedNow) if (!prevSolved.has(pid) && !fresh) SFX.other();
  prevSolved = solvedNow;
  $('g-who').innerHTML = others.map(p => `<li class="${p.online ? '' : 'off'}"><span class="nm ${p.done ? 'done' : ''}">${esc(p.name)}</span>${mini(p.pats)}</li>`).join('');
  startTick();
}
function renderReveal(s) {
  show('reveal');
  const r = s.results[s.wi];
  if (r) markUsed([r.word]);
  const rk = s.match + '-' + s.wi; if (rk !== lastRev) { lastRev = rk; SFX.reveal(); }
  $('r-prog').textContent = `${s.match}. meccs · ${s.wi + 1}/${s.n}. szó`;
  $('r-word').textContent = r ? r.word.toUpperCase() : '';
  const names = Object.fromEntries(s.players.map(p => [p.pid, p.name]));
  const rows = r ? [...r.rows].sort((a, b) => b.pts - a.pts || (a.n || 9) - (b.n || 9)) : [];
  $('r-list').innerHTML = rows.map(x => `<li><span class="nm">${esc(names[x.pid] || '?')}${x.pid === myPid ? ' (te)' : ''}</span>${mini(x.pats)}
    <span class="res">${x.solved ? `${x.n}. tippre` : (x.pats.length ? 'nem találta ki' : 'nem tippelt')}${x.words.length ? `<br><small>${x.words.map(esc).join(' · ')}</small>` : ''}</span>
    <span class="pts">${x.pts} p</span></li>`).join('');
  $('b-next').hidden = role !== 'host';
  $('b-next').textContent = s.wi + 1 < s.n ? 'Következő szó' : 'Meccs eredménye';
  startTick();
}
function renderEnd(s) {
  clearInterval(tick);
  sendRejected();
  show('end');
  const last = s.last[s.last.length - 1]; if (!last) return;
  $('e-title').textContent = `A(z) ${last.match}. meccs eredménye`;
  const rows = Object.entries(last.per).map(([pid, a]) => ({pid, a, t: a.reduce((x, y) => x + y, 0)})).sort((x, y) => y.t - x.t);
  if (lastEnd !== last.match) { lastEnd = last.match; if (rows[0] && rows[0].pid === myPid && rows[0].t > 0) { SFX.win(); SFX.haptic([30, 40, 30, 40, 60]); } else SFX.end(); }
  $('e-round').innerHTML = `<thead><tr><th>#</th><th>Játékos</th>${last.per[rows[0]?.pid]?.map((_, i) => `<th>${i + 1}.</th>`).join('') || ''}<th>Pont</th></tr></thead><tbody>` +
    rows.map((r, i) => `<tr class="${r.pid === myPid ? 'me' : ''} ${i === 0 && rows.length > 1 && r.t > 0 ? 'first' : ''}"><td>${i + 1}.</td><td>${esc(last.names[r.pid] || '?')}</td>${r.a.map(x => `<td>${x}</td>`).join('')}<td class="b">${r.t}</td></tr>`).join('') + '</tbody>';
  $('e-sess').innerHTML = '<thead><tr><th>#</th><th>Játékos</th><th>Meccs</th><th>Győz.</th><th>Legjobb</th><th>Össz.</th></tr></thead><tbody>' +
    s.session.map((p, i) => `<tr class="${p.pid === myPid ? 'me' : ''}"><td>${i + 1}.</td><td>${esc(p.name)}${p.online ? '' : ' (kilépett)'}</td><td>${p.matches}</td><td>${p.wins}</td><td>${p.best}</td><td class="b">${p.total} p</td></tr>`).join('') + '</tbody>';
  $('b-again').hidden = role !== 'host';
  setMsg('e-msg', role === 'guest' ? 'A gazda indíthatja a következő meccset.' : '');
}
function startTick() {
  clearInterval(tick);
  const draw = () => {
    if (!V) return;
    if (role === 'host') hostLoop();
    else if (role === 'guest' && ['countdown', 'play', 'reveal'].includes(V.phase) && hostNow() > V.endsAt + 300 && Date.now() - lastNudge > 1000) {
      lastNudge = Date.now(); try { hostConn.send({t: 'tick'}); } catch {}
    }
    if (!V) return;
    const left = Math.max(0, V.endsAt - hostNow());
    if (V.phase === 'countdown') {
      const n = String(Math.ceil(left / 1000) || ''), c = $('g-count');
      if (c.textContent !== n) { c.textContent = n; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); if (n) SFX.tick(); }
      $('g-bar').style.transform = 'scaleX(1)';
    }
    else if (V.phase === 'play') {
      const f = left / WORD_TIME; $('g-bar').style.transform = `scaleX(${f})`; $('g-bar').classList.toggle('low', f < .2);
      if (!B.done && !$('g-fb').textContent.startsWith('Megvan')) { const sec = Math.ceil(left / 1000); $('g-fb').textContent = sec <= 30 ? `Még ${sec} mp!` : ''; if (sec <= 5 && sec > 0 && sec !== lastWarn) { lastWarn = sec; SFX.warn(); } }
    }
    else if (V.phase === 'reveal') $('r-auto').textContent = `Továbblépés ${Math.ceil(left / 1000)} mp múlva…`;
  };
  draw(); tick = setInterval(draw, 200);
}

/* ====== Megjelenés: minta-sor, téma, hang ====== */
let demoT = [];
function playDemo() {
  demoT.forEach(clearTimeout); demoT = [];
  const tiles = [...document.querySelectorAll('#demo-row .tile')];
  tiles.forEach(t => { t.className = 'tile filled'; });
  tiles.forEach((t, i) => demoT.push(setTimeout(() => {
    if ($('v-home').hidden) return;
    t.classList.add('flip');
    demoT.push(setTimeout(() => t.classList.add('s' + t.dataset.s), FLIP / 2));
  }, 450 + i * STAG)));
}
function sndUi() { $('b-snd').setAttribute('aria-pressed', String(SFX.on)); $('snd-l').textContent = SFX.on ? 'Hang' : 'Néma'; }
$('b-snd').onclick = () => { SFX.toggle(); sndUi(); };
$('b-theme').onclick = () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  store.set('bv_theme', root.dataset.theme);
};
{ const th = store.get('bv_theme', null); if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th; }
sndUi();

/* ====== Események ====== */
function getName() {
  const n = $('name').value.trim().slice(0, 16);
  if (!n) { setMsg('home-msg', 'Add meg a neved!', true); $('name').focus(); return null; }
  store.set('bv_name', n); return n;
}
function needPeer() { if (!window.Peer) { setMsg('home-msg', 'A többjátékos modul nem töltődött be. Ellenőrizd az internetkapcsolatot és frissítsd az oldalt.', true); return false; } return true; }
$('b-solo').onclick = () => { setMsg('home-msg', ''); const n = $('name').value.trim(); if (n) store.set('bv_name', n.slice(0, 16)); startSolo(); };
$('b-host').onclick = () => { const n = getName(); if (n && needPeer()) startHosting(n); };
$('b-join').onclick = () => {
  const n = getName(); if (!n || !needPeer()) return;
  const c = $('joincode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 5) return setMsg('home-msg', 'A szobakód 5 karakter.', true);
  joinRoom(c, n);
};
$('joincode').addEventListener('keydown', e => { if (e.key === 'Enter') $('b-join').click(); });
$('b-start').onclick = () => { if (role === 'host' && S && S.phase === 'lobby') startMatch(); };
$('b-again').onclick = () => { if (role === 'host' && S && S.phase === 'end') startMatch(); };
$('b-next').onclick = () => { if (role === 'host') nextWord(); };
$('b-leave').onclick = leave;
$('b-home').onclick = leave;
$('b-quit').onclick = leave;
$('b-home2').onclick = leave;
$('b-new').onclick = startSolo;
$('b-copy').onclick = async () => {
  const l = $('l-link');
  try { await navigator.clipboard.writeText(l.value); toast('Link vágólapra másolva!'); }
  catch { l.select(); toast('Jelöld ki és másold ki a linket.'); }
};

/* ====== Képernyő ébren tartása, háttérbe kerülés ====== */
async function keepAwake() { try { if (!wake && navigator.wakeLock && role && role !== 'solo') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { keepAwake(); if (S && role === 'host') hostLoop(); }
  else sendRejected();
});
document.addEventListener('click', keepAwake);

/* ====== Indulás ====== */
buildKbd(); buildBoard();
$('name').value = store.get('bv_name', '');
const hash = location.hash.replace('#', '').toUpperCase();
if (/^[A-Z0-9]{5}$/.test(hash)) { $('joincode').value = hash; setMsg('home-msg', 'Meghívtak egy szobába! Add meg a neved, és nyomd meg a Csatlakozás gombot.'); }
poolInfo(); show('home');
window.__bv = {evaluate, GUESS, SOL};
})();
