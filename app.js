(() => {
'use strict';
const $ = s => document.querySelector(s);
const ic = (name, cls) => { const e = document.createElement('iconify-icon'); e.setAttribute('icon', name); if (cls) e.className = cls; return e; };

/* ---------- أدوات ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const rnd = n => { const a = new Uint32Array(1), lim = 4294967296 - (4294967296 % n); let x;
  do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim); return x % n; };
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => s.trim().replace(/\s+/g, ' ').toLowerCase();

/* ---------- الحالة ---------- */
const state = {
  players: store.get('players', []),
  topics: new Set(store.get('topics', [])),
  imposters: store.get('imposters', 1),
  recent: [],
  round: null   // { word, order:[{name,imposter}], idx, seen }
};
const save = () => { store.set('players', state.players); store.set('topics', [...state.topics]); store.set('imposters', state.imposters); };

/* ---------- الشاشات ---------- */
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}
function ask(msg, ok, no) {
  return new Promise(res => {
    $('#confirmMsg').textContent = msg; $('#confirmOk').textContent = ok; $('#confirmNo').textContent = no;
    $('#confirm').hidden = false;
    const done = v => { $('#confirm').hidden = true; $('#confirmOk').onclick = $('#confirmNo').onclick = null; res(v); };
    $('#confirmOk').onclick = () => done(true);
    $('#confirmNo').onclick = () => done(false);
  });
}
function flash(sel, msg) { const el = $(sel); el.textContent = msg; clearTimeout(flash[sel]); flash[sel] = setTimeout(() => el.textContent = '', 3000); }

/* ---------- الصفحة الرئيسية ---------- */
const maxImposters = () => Math.max(1, state.players.length - 1);

function renderPlayers() {
  const ul = $('#playerList'); ul.textContent = '';
  state.players.forEach((name, i) => {
    const li = document.createElement('li');
    const num = document.createElement('span'); num.className = 'num'; num.textContent = i + 1;
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = name;
    const ed = document.createElement('button'); ed.className = 'ic'; ed.type = 'button'; ed.setAttribute('aria-label', 'تعديل'); ed.append(ic('ph:pencil-simple-bold'));
    const rm = document.createElement('button'); rm.className = 'ic del'; rm.type = 'button'; rm.setAttribute('aria-label', 'حذف'); rm.append(ic('ph:trash-bold'));
    ed.onclick = () => editPlayer(i, li, nm, ed);
    rm.onclick = () => { state.players.splice(i, 1); save(); renderAll(); };
    li.append(num, nm, ed, rm); ul.append(li);
  });
  $('#playerCount').textContent = state.players.length;
  $('#playerHint').style.display = state.players.length < 3 ? '' : 'none';
}
function editPlayer(i, li, nm, ed) {
  const inp = document.createElement('input'); inp.value = state.players[i]; inp.maxLength = 16;
  li.replaceChild(inp, nm); ed.replaceChildren(ic('ph:check-bold')); inp.focus(); inp.select();
  const commit = () => {
    const v = inp.value.trim().replace(/\s+/g, ' ');
    if (!v) return renderPlayers();
    if (state.players.some((p, k) => k !== i && norm(p) === norm(v))) { flash('#nameError', 'هذا الاسم موجود بالفعل'); return renderPlayers(); }
    state.players[i] = v; save(); renderPlayers();
  };
  ed.onclick = commit;
  inp.onkeydown = e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') renderPlayers(); };
}
function addPlayer() {
  const inp = $('#nameInput'), v = inp.value.trim().replace(/\s+/g, ' ');
  if (!v) return;
  if (state.players.some(p => norm(p) === norm(v))) return flash('#nameError', 'هذا الاسم موجود بالفعل');
  if (state.players.length >= 20) return flash('#nameError', 'الحد الأقصى 20 لاعباً');
  state.players.push(v); inp.value = ''; inp.focus(); save(); renderAll();
}

function renderTopics() {
  const g = $('#topicGrid'); g.textContent = '';
  TOPICS.forEach(t => {
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'topic' + (state.topics.has(t.id) ? ' on' : '');
    b.setAttribute('aria-pressed', state.topics.has(t.id));
    const tn = document.createElement('span'); tn.className = 'tn'; tn.textContent = t.name;
    b.append(ic(t.icon), tn);
    b.onclick = () => { state.topics.has(t.id) ? state.topics.delete(t.id) : state.topics.add(t.id); save(); renderTopics(); };
    g.append(b);
  });
  $('#topicCount').textContent = state.topics.size;
}
function renderImposters() {
  state.imposters = Math.min(Math.max(1, state.imposters), maxImposters());
  $('#impVal').textContent = state.imposters;
  $('#impMax').textContent = 'من أصل ' + state.players.length + ' لاعبين';
  $('#impMinus').disabled = state.imposters <= 1;
  $('#impPlus').disabled = state.imposters >= maxImposters();
}
function renderAll() { renderPlayers(); renderTopics(); renderImposters(); }

/* ---------- منطق اللعبة ---------- */
const COLORS = [['#3B3FB8','#1B1F5E'],['#0F766E','#0B3B4A'],['#15803D','#0B3B2A'],['#0369A1','#0C2D5A'],
                ['#6D28D9','#2E1065'],['#475569','#1E293B'],['#0E7490','#083344'],['#4D7C0F','#1A2E05'],['#7E22CE','#3B0764']];
function pickWord() {
  const pool = TOPICS.filter(t => state.topics.has(t.id)).flatMap(t => t.words);
  let fresh = pool.filter(w => !state.recent.includes(w));
  if (!fresh.length) { state.recent = []; fresh = pool; }
  const w = fresh[rnd(fresh.length)];
  state.recent.push(w); if (state.recent.length > 60) state.recent.shift();
  return w;
}
function deal(keepWord) {
  const word = keepWord || pickWord();
  const order = shuffle(state.players), pal = shuffle(COLORS);
  const impSet = new Set(shuffle(order.map((_, i) => i)).slice(0, state.imposters));
  state.round = { word, order: order.map((name, i) => ({ name, imposter: impSet.has(i), color: pal[i % pal.length] })), idx: 0, seen: false };
  showTurn(); show('reveal');
}
function validate() {
  if (state.players.length < 3) return 'أضف 3 لاعبين على الأقل';
  if (!state.topics.size) return 'اختر موضوعاً واحداً على الأقل';
  if (state.imposters >= state.players.length) return 'عدد الدخلاء يجب أن يكون أقل من عدد اللاعبين';
  return '';
}

/* ---------- شاشة الكشف (قلب البطاقة) ---------- */
const card = $('#card'), secret = $('#secret');
const secText = $('#secText'), secLabel = $('#secLabel');
function hide() {                       // يمسح المحتوى فوراً ثم تنقلب البطاقة
  card.classList.remove('open');
  secText.textContent = ''; secLabel.textContent = ''; secret.className = 'face back';
}
function reveal() {
  const r = state.round; if (!r || card.classList.contains('open')) return;
  const p = r.order[r.idx];
  secret.className = 'face back' + (p.imposter ? ' imp' : '');
  secLabel.textContent = p.imposter ? '' : 'الكلمة السرية';
  secText.textContent = p.imposter ? 'أنت الدخيل' : r.word;
  void secret.offsetWidth;              // تجهيز التخطيط قبل بدء الحركة لتجنب التقطيع
  card.classList.add('open'); r.seen = true;
  if (navigator.vibrate) navigator.vibrate(35);
  beep(p.imposter ? 220 : 660);
}
function showTurn() {
  const r = state.round; hide(); r.seen = false;
  card.style.setProperty('--c1', r.order[r.idx].color[0]); card.style.setProperty('--c2', r.order[r.idx].color[1]);
  $('#turnTitle').textContent = 'دورك يا ' + r.order[r.idx].name + '!';
  $('#progress').textContent = 'اللاعب ' + (r.idx + 1) + ' من ' + r.order.length;
  $('#nextText').textContent = r.idx === r.order.length - 1 ? 'إنهاء التوزيع' : 'اللاعب التالي';
}
card.addEventListener('pointerdown', e => { e.preventDefault(); try { card.setPointerCapture(e.pointerId); } catch {} reveal(); });
['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'].forEach(ev => card.addEventListener(ev, hide));
['contextmenu', 'dragstart', 'selectstart'].forEach(ev => card.addEventListener(ev, e => e.preventDefault()));
card.tabIndex = 0;
card.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) reveal(); } });
card.addEventListener('keyup', hide);
window.addEventListener('blur', hide);
document.addEventListener('visibilitychange', hide);

$('#nextBtn').onclick = async () => {
  const r = state.round; hide();
  if (!r.seen && !(await ask('لم تكشف بطاقتك بعد. هل تريد تخطي هذا اللاعب؟', 'تخطي', 'رجوع'))) return;
  if (r.idx >= r.order.length - 1) { show('done'); return; }
  r.idx++; showTurn();
};
$('#revealHome').onclick = async () => { hide(); if (await ask('سيتم إنهاء الجولة الحالية. هل تريد العودة؟', 'نعم', 'لا')) goHome(); };

/* ---------- نهاية التوزيع والجولة ---------- */
function goHome() { hide(); state.round = null; show('home'); }
$('#redeal').onclick = () => deal(state.round.word);
$('#doneHome').onclick = goHome;
$('#roundHome').onclick = goHome;
$('#newRound').onclick = () => deal();
$('#startRound').onclick = async () => {
  const c = $('#countdown'); c.hidden = false;
  for (let n = 3; n >= 1; n--) {
    const el = $('#count'); el.textContent = n; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    beep(440 + (3 - n) * 110, 0.12); await new Promise(r => setTimeout(r, 800));
  }
  beep(880, 0.25); c.hidden = true; show('round');
};

/* ---------- الصوت ---------- */
let actx;
function warm() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} }
function beep(freq = 600, dur = 0.1) {
  try {
    warm();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = freq; g.gain.value = 0.08;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}

/* ---------- الأحداث ---------- */
$('#addBtn').onclick = addPlayer;
$('#nameInput').onkeydown = e => { if (e.key === 'Enter') addPlayer(); };
$('#selAll').onclick = () => { TOPICS.forEach(t => state.topics.add(t.id)); save(); renderTopics(); };
$('#selNone').onclick = () => { state.topics.clear(); save(); renderTopics(); };
$('#impMinus').onclick = () => { state.imposters--; save(); renderImposters(); };
$('#impPlus').onclick = () => { state.imposters++; save(); renderImposters(); };
$('#startBtn').onclick = () => { const err = validate(); if (err) return flash('#startError', err); warm(); beep(520); deal(); };

/* ---------- التثبيت (PWA) ---------- */
let deferred = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const modal = $('#installModal');
const IOS_TXT = 'في Safari اضغط زر المشاركة ثم اختر «إضافة إلى الشاشة الرئيسية» لتلعب بدون إنترنت.';

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e });
window.addEventListener('appinstalled', () => { modal.hidden = true; store.set('installAsked', true); });
function openInstall() { if (isIOS) $('#installText').textContent = IOS_TXT; modal.hidden = false; }
async function doInstall() {
  if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; modal.hidden = true; }
  else $('#installText').textContent = isIOS ? IOS_TXT : 'افتح قائمة المتصفح (⋮) ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
}
$('#installYes').onclick = doInstall;
$('#installNo').onclick = () => { modal.hidden = true; store.set('installAsked', true); };

if (!isStandalone()) {
  if (!store.get('installAsked', false)) setTimeout(openInstall, 700);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

renderAll();
})();
