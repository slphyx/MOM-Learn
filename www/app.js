/* MOM Learn
 *
 * The quiz is driven by data.js (built by make_data.py). Each entry in CELLS is
 * one expert-annotated cell: the slide it came from, its box in pixels, and its
 * class. That class is the answer key.
 */

const classes = [
  {
    id: 'Ring',
    name: 'Ring stage',
    short: 'Early intraerythrocytic form',
    note: 'Look for a delicate ring shape and a small chromatin dot.',
  },
  {
    id: 'Troph',
    name: 'Trophozoite stage',
    short: 'Growing parasite with more cytoplasm',
    note: 'Usually larger and more irregular than a ring; pigment becomes more visible.',
  },
  {
    id: 'Schiz',
    name: 'Schizont stage',
    short: 'Mature segmented parasite',
    note: 'Often shows multiple merozoites arranged inside the infected red cell.',
  },
  {
    id: 'ATS',
    name: 'Artesunate-exposed',
    short: 'Condensed / pyknotic morphology',
    note: 'Typical clue is a compact, damaged-looking parasite with disrupted pigment.',
  },
  {
    id: 'QN',
    name: 'Quinine-exposed',
    short: 'Vacuolised and altered morphology',
    note: 'Often shows cytoplasmic vacuolisation and pigment clumping.',
  },
];

const classById = (id) => classes.find((c) => c.id === id);

const atlasItems = [
  { cls: 'Ring', title: 'Typical ring', vibe: 'Clean morphology' },
  { cls: 'Ring', title: 'Small ring', vibe: 'Early infection' },
  { cls: 'Troph', title: 'Growing trophozoite', vibe: 'More cytoplasm' },
  { cls: 'Troph', title: 'Pigmented trophozoite', vibe: 'Distinct pigment' },
  { cls: 'Schiz', title: 'Segmenting schizont', vibe: 'Multiple merozoites' },
  { cls: 'Schiz', title: 'Late schizont', vibe: 'Mature form' },
  { cls: 'ATS', title: 'Condensed exposure', vibe: 'Pyknotic form' },
  { cls: 'ATS', title: 'Damaged parasite', vibe: 'Drug effect' },
  { cls: 'QN', title: 'Vacuolised form', vibe: 'Cytoplasmic vacuoles' },
  { cls: 'QN', title: 'Pigment clumping', vibe: 'Altered morphology' },
  { cls: 'Ring', title: 'Appliqué ring', vibe: 'Peripheral ring' },
  { cls: 'Troph', title: 'Irregular trophozoite', vibe: 'Harder example' },
];

/* ---- quiz drawing constants ---- */
const BOX_COLOR = '#ff3b30';   // the red box marking the cell being asked about
const BOX_WIDTH = 3;
const CROP_PAD = 2.6;          // how much surrounding field to keep around the box
const MIN_CROP = 160;          // px, so a tiny box still gets some context

let activeFilter = 'all';
let selectedOption = null;
let currentQuestion = 0;
const totalQuestions = 10;
let score = 0;
let attempts = Number(localStorage.getItem('mom-learn-attempts') || 0);
let correct = Number(localStorage.getItem('mom-learn-correct') || 0);
let bestStreak = Number(localStorage.getItem('mom-learn-best-streak') || 0);
let streak = Number(localStorage.getItem('mom-learn-current-streak') || 0);
let answered = false;
let showingField = false;

const views = [...document.querySelectorAll('.view')];
const navBtns = [...document.querySelectorAll('.nav-btn')];
const atlasGrid = document.getElementById('atlas-grid');
const filters = document.getElementById('filters');
const quizStage = document.querySelector('.quiz-stage');
const quizCanvas = document.getElementById('quiz-canvas');
const qctx = quizCanvas.getContext('2d');
const contextToggle = document.getElementById('context-toggle');
const quizTitle = document.getElementById('quiz-title');
const quizHint = document.getElementById('quiz-hint');
const quizOptions = document.getElementById('quiz-options');
const quizResult = document.getElementById('quiz-result');
const quizProgress = document.getElementById('quiz-progress');
const quizScore = document.getElementById('quiz-score');
const quizSummary = document.getElementById('quiz-summary');
const summaryLine = document.getElementById('summary-line');
const quizActions = document.getElementById('submit-answer').closest('.hero-actions');
const attemptsEl = document.getElementById('attempts');
const accuracyEl = document.getElementById('accuracy');
const bestStreakEl = document.getElementById('best-streak');

/* ---- cell pool, grouped by class so the quiz stays balanced ---- */
const pools = new Map();

function buildPools() {
  if (typeof CELLS === 'undefined') throw new Error('data.js did not load.');
  CELLS.forEach((cell) => {
    if (!classById(cell.cls)) return;
    if (!pools.has(cell.cls)) pools.set(cell.cls, []);
    pools.get(cell.cls).push(cell);
  });
  if (!pools.size) throw new Error('data.js contains no labelled cells.');
}

/* ---- images ---- */
const imageCache = new Map();
function loadImage(file) {
  if (!imageCache.has(file)) {
    imageCache.set(file, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Cannot load images/${file}`));
      img.src = `images/${file}`;
    }));
  }
  return imageCache.get(file);
}

function showView(name) {
  views.forEach((view) => view.classList.toggle('active', view.id === name));
  navBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.view === name));
  if (name === 'quiz') requestAnimationFrame(() => drawQuiz().catch(console.error));
}

function setProgressCard() {
  attemptsEl.textContent = attempts;
  const acc = attempts ? Math.round((correct / attempts) * 100) : 0;
  accuracyEl.textContent = `${acc}%`;
  bestStreakEl.textContent = bestStreak;
  quizScore.textContent = `Score ${score}`;
}

/* ---- atlas ---- */
function makeAtlasCard(item) {
  const cls = classById(item.cls);
  return `
    <article class="card sample-card">
      <div class="sample-image">${cls.name.split(' ')[0]}</div>
      <span class="tag">${item.vibe}</span>
      <h3>${item.title}</h3>
      <p class="muted"><strong>${cls.name}.</strong> ${cls.note}</p>
    </article>
  `;
}

function renderAtlas() {
  const filtered = activeFilter === 'all' ? atlasItems : atlasItems.filter((item) => item.cls === activeFilter);
  atlasGrid.innerHTML = filtered.map(makeAtlasCard).join('');
}

function renderFilters() {
  const buttons = [
    { id: 'all', label: 'All' },
    ...classes.map((c) => ({ id: c.id, label: c.name })),
  ];
  filters.innerHTML = buttons.map((btn) => `<button class="filter-btn ${btn.id === activeFilter ? 'active' : ''}" data-filter="${btn.id}">${btn.label}</button>`).join('');
  filters.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter;
    renderFilters();
    renderAtlas();
  }));
}

/* ---- quiz ---- */
let current = null;   // { cell, answer, options }

function nextQuestionData() {
  // Pick a class first, then a cell inside it — otherwise a class with many
  // boxes would crowd out the rare ones.
  const codes = [...pools.keys()];
  const code = codes[Math.floor(Math.random() * codes.length)];
  const pool = pools.get(code);
  let cell = pool[Math.floor(Math.random() * pool.length)];
  if (current && pool.length > 1) {
    while (cell === current.cell) cell = pool[Math.floor(Math.random() * pool.length)];
  }
  const answer = classById(code);
  const distractors = classes.filter((c) => c.id !== code).sort(() => Math.random() - 0.5).slice(0, 3);
  return { cell, answer, options: [answer, ...distractors].sort(() => Math.random() - 0.5) };
}

// The region of the slide to show: the cell plus a margin of surrounding field.
function cropWindow(cell) {
  const cx = (cell.x1 + cell.x2) / 2;
  const cy = (cell.y1 + cell.y2) / 2;
  const want = Math.max(cell.x2 - cell.x1, cell.y2 - cell.y1) * CROP_PAD;
  const side = Math.min(Math.max(want, MIN_CROP), cell.w, cell.h);
  return {
    left: Math.min(Math.max(cx - side / 2, 0), cell.w - side),
    top: Math.min(Math.max(cy - side / 2, 0), cell.h - side),
    w: side,
    h: side,
  };
}

// Draw the slide region plus the red box. The box is visible from the start: a
// field holds many red cells, so the question has to say which one it means.
async function drawQuiz() {
  if (!current) return;
  const cell = current.cell;
  const img = await loadImage(cell.img);
  const src = showingField
    ? { left: 0, top: 0, w: cell.w, h: cell.h }
    : cropWindow(cell);

  const dpr = window.devicePixelRatio || 1;
  const cssW = quizCanvas.clientWidth || 640;
  const cssH = Math.round(cssW * (src.h / src.w));
  quizCanvas.width = Math.round(cssW * dpr);
  quizCanvas.height = Math.round(cssH * dpr);
  quizCanvas.style.height = `${cssH}px`;
  qctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  qctx.imageSmoothingQuality = 'high';
  qctx.clearRect(0, 0, cssW, cssH);
  qctx.drawImage(img, src.left, src.top, src.w, src.h, 0, 0, cssW, cssH);

  const k = cssW / src.w;
  qctx.lineWidth = BOX_WIDTH;
  qctx.strokeStyle = BOX_COLOR;
  qctx.strokeRect(
    (cell.x1 - src.left) * k,
    (cell.y1 - src.top) * k,
    (cell.x2 - cell.x1) * k,
    (cell.y2 - cell.y1) * k,
  );
}

function renderQuiz() {
  current = nextQuestionData();
  selectedOption = null;
  answered = false;
  showingField = false;

  quizSummary.classList.add('hidden');
  quizStage.classList.remove('hidden');
  quizOptions.classList.remove('hidden');
  quizActions.classList.remove('hidden');

  contextToggle.textContent = 'Show whole field';
  quizTitle.textContent = 'Which class is the cell in the red box?';
  quizHint.textContent = 'Choose the best label, then submit to see the expert annotation.';
  quizProgress.textContent = `Question ${currentQuestion + 1} of ${totalQuestions}`;
  quizScore.textContent = `Score ${score}`;

  quizOptions.innerHTML = current.options.map((opt) => `
    <button class="option" data-option="${opt.id}">
      <strong>${opt.name}</strong><br /><span class="muted">${opt.short}</span>
    </button>
  `).join('');

  quizResult.classList.add('hidden');
  quizResult.textContent = '';

  quizOptions.querySelectorAll('.option').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (answered) return;
      quizOptions.querySelectorAll('.option').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedOption = btn.dataset.option;
    });
  });

  drawQuiz().catch(showDataError);
}

function submitAnswer() {
  if (answered || !selectedOption) return;
  attempts += 1;
  localStorage.setItem('mom-learn-attempts', String(attempts));
  const correctAnswer = current.answer.id;
  const isCorrect = selectedOption === correctAnswer;
  if (isCorrect) {
    score += 1;
    correct += 1;
    streak += 1;
    bestStreak = Math.max(bestStreak, streak);
    localStorage.setItem('mom-learn-correct', String(correct));
    localStorage.setItem('mom-learn-current-streak', String(streak));
    localStorage.setItem('mom-learn-best-streak', String(bestStreak));
  } else {
    streak = 0;
    localStorage.setItem('mom-learn-current-streak', String(streak));
  }

  quizOptions.querySelectorAll('.option').forEach((btn) => {
    if (btn.dataset.option === correctAnswer) btn.classList.add('correct');
    if (btn.dataset.option === selectedOption && !isCorrect) btn.classList.add('wrong');
  });

  const from = `<span class="muted">from ${current.cell.img}</span>`;
  quizResult.classList.remove('hidden');
  quizResult.className = `result ${isCorrect ? 'good' : 'bad'}`;
  quizResult.innerHTML = isCorrect
    ? `<strong>Correct.</strong> ${current.answer.note} ${from}`
    : `<strong>Not quite.</strong> The correct answer is <strong>${current.answer.name}</strong>. ${current.answer.note} ${from}`;
  answered = true;
  setProgressCard();
}

function nextQuiz() {
  if (!answered) {
    quizHint.textContent = 'Pick a class and submit first — then you can move on.';
    return;
  }
  if (currentQuestion + 1 >= totalQuestions) {
    finishRound();
    return;
  }
  currentQuestion += 1;
  renderQuiz();
}

function finishRound() {
  quizStage.classList.add('hidden');
  quizOptions.classList.add('hidden');
  quizResult.classList.add('hidden');
  quizActions.classList.add('hidden');
  quizTitle.textContent = '';
  quizHint.textContent = '';
  quizProgress.textContent = `Question ${totalQuestions} of ${totalQuestions}`;
  summaryLine.textContent = `You got ${score} out of ${totalQuestions} right this round.`;
  quizSummary.classList.remove('hidden');
}

function startRound() {
  currentQuestion = 0;
  score = 0;
  current = null;
  renderQuiz();
  setProgressCard();
}

function resetProgress() {
  attempts = 0;
  correct = 0;
  streak = 0;
  bestStreak = 0;
  localStorage.removeItem('mom-learn-attempts');
  localStorage.removeItem('mom-learn-correct');
  localStorage.removeItem('mom-learn-current-streak');
  localStorage.removeItem('mom-learn-best-streak');
  setProgressCard();
}

function showDataError(err) {
  console.error(err);
  const box = document.getElementById('data-error');
  box.classList.remove('hidden');
  box.innerHTML = `
    <h3>The quiz has no images</h3>
    <p>${err.message}</p>
    <p class="muted">
      Put your slides in <code>images/</code> and their YOLO labels in <code>labels/</code> (same base name,
      e.g. <code>ATS_570.jpg</code> and <code>ATS_570.txt</code>), then run <code>python make_data.py</code>
      to regenerate <code>data.js</code>.
    </p>`;
}

navBtns.forEach((btn) => btn.addEventListener('click', () => showView(btn.dataset.view)));
document.querySelectorAll('[data-goto]').forEach((btn) => btn.addEventListener('click', () => showView(btn.dataset.goto)));
document.getElementById('submit-answer').addEventListener('click', submitAnswer);
document.getElementById('next-question').addEventListener('click', nextQuiz);
document.getElementById('restart-round').addEventListener('click', startRound);
document.getElementById('reset-progress').addEventListener('click', resetProgress);
contextToggle.addEventListener('click', () => {
  showingField = !showingField;
  contextToggle.textContent = showingField ? 'Back to the cell' : 'Show whole field';
  drawQuiz().catch(console.error);
});
window.addEventListener('resize', () => drawQuiz().catch(console.error));

renderFilters();
renderAtlas();
setProgressCard();
showView('home');

try {
  buildPools();
  startRound();
} catch (err) {
  showDataError(err);
}

/* =====================================================================
   Advanced mode — variant B: an explicit Scroll / Draw mode switch
   ---------------------------------------------------------------------
   The mobile problem is that a finger on the canvas is ambiguous: it could mean
   "scroll the page" or "draw a box", and the drawing code was swallowing every
   touch. Variant B resolves that ambiguity by asking outright.

   Scroll mode (the default): the canvas is inert, a finger scrolls the page.
   Draw mode: the canvas takes the touch — drag to box a parasite, pinch to zoom.

   The cost of this design is a mode the learner has to remember they are in, so
   the mode is stated in words above the slide, the canvas is visibly outlined
   while it is armed, and the cursor changes on desktop.
   ===================================================================== */

const ADV_ROUND = 5;          // slides per advanced round
const IOU_HIT = 0.25;         // generous: a rough box still counts
const MAX_SLOP = 8;           // a mark may be at most 8x the area of the cell it claims
const TAP_SLOP = 10;          // px of finger movement still counted as a tap, not a drag
const TAP_BOX = 0.055;        // a tapped box is this fraction of the slide width

const CLASS_COLOR = {
  Ring: '#79c7ff',
  Troph: '#c79bff',
  Schiz: '#8dffbf',
  ATS: '#ff6b62',
  QN: '#f0d07a',
};
const TRUTH_COLOR = '#8dffbf';

const advCanvas = document.getElementById('adv-canvas');
const actx = advCanvas.getContext('2d');
const advStage = document.querySelector('.adv-stage');
const advPicker = document.getElementById('adv-picker');
const advList = document.getElementById('adv-list');
const advResult = document.getElementById('adv-result');
const advKey = document.getElementById('adv-key');
const advProgress = document.getElementById('adv-progress');
const advScoreEl = document.getElementById('adv-score');
const advSummary = document.getElementById('adv-summary');
const advSummaryLine = document.getElementById('adv-summary-line');
const advActions = document.getElementById('adv-actions');
const advSubmit = document.getElementById('adv-submit');
const advNextBtn = document.getElementById('adv-next');
const advClear = document.getElementById('adv-clear');
const advUndo = document.getElementById('adv-undo');
const toolBar = document.querySelector('.adv-tools');

// Before checking: mark, undo, clear, check. After: nothing to do but move on.
// Leaving the dead buttons on screen just invites clicks that do nothing.
function setPhase(checked) {
  advSubmit.classList.toggle('hidden', checked);
  advClear.classList.toggle('hidden', checked);
  advUndo.classList.toggle('hidden', checked);
  advNextBtn.classList.toggle('hidden', !checked);
  toolBar.classList.toggle('locked', checked);
  toolDraw.disabled = checked;
}
const advTip = document.getElementById('adv-tip');
const toolScroll = document.getElementById('tool-scroll');
const toolDraw = document.getElementById('tool-draw');

const slidePool = [];

function buildSlidePool() {
  const byImage = new Map();
  CELLS.forEach((cell) => {
    if (!byImage.has(cell.img)) byImage.set(cell.img, { img: cell.img, w: cell.w, h: cell.h, truths: [] });
    byImage.get(cell.img).truths.push(cell);
  });
  slidePool.push(...byImage.values());
}

let advIdx = 0;
let advSlide = null;
let advImage = null;
let userBoxes = [];
let pending = null;
let advChecked = false;
let advMatches = null;
let advRound = { hits: 0, truths: 0 };
let advFinished = false;
let marking = false;          // true in Draw mode: the canvas owns the touch

/* ---- geometry ---- */
const area = (b) => Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);

function iou(a, b) {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / (area(a) + area(b) - inter);
}

function contains(box, target) {
  const cx = (target.x1 + target.x2) / 2;
  const cy = (target.y1 + target.y2) / 2;
  return cx >= box.x1 && cx <= box.x2 && cy >= box.y1 && cy <= box.y2;
}

function overlapScore(mark, truth) {
  const score = iou(mark, truth);
  if (score >= IOU_HIT) return score;
  if (contains(mark, truth) && area(mark) <= area(truth) * MAX_SLOP) return score + 0.01;
  return 0;
}

/* ---- the view: image pixels <-> canvas pixels ----
   One transform serves both the small inline preview and the zoomed overlay. */
const view = { base: 1, zoom: 1, x: 0, y: 0 };

function fitView() {
  if (!advSlide) return;
  const { cw, ch } = sizeCanvas();
  if (!cw || !ch) return;
  view.base = Math.min(cw / advSlide.w, ch / advSlide.h);
  view.zoom = 1;
  view.x = (cw - advSlide.w * view.base) / 2;
  view.y = (ch - advSlide.h * view.base) / 2;
}

// On a phone the slide is landscape and the overlay is portrait, so "fit the
// whole slide" leaves each parasite about ten pixels wide — useless. Opening at
// cover (filling the short side) and panning sideways is what makes it readable.
function coverView() {
  if (!advSlide) return;
  const { cw, ch } = sizeCanvas();
  if (!cw || !ch) return;
  view.base = Math.min(cw / advSlide.w, ch / advSlide.h);
  const cover = Math.max(cw / (advSlide.w * view.base), ch / (advSlide.h * view.base));
  view.zoom = Math.min(cover, 12);
  view.x = (cw - advSlide.w * view.base * view.zoom) / 2;
  view.y = (ch - advSlide.h * view.base * view.zoom) / 2;
}

const k = () => view.base * view.zoom;
const sx = (x) => x * k() + view.x;
const sy = (y) => y * k() + view.y;

function toImage(clientX, clientY) {
  const r = advCanvas.getBoundingClientRect();
  return {
    x: Math.min(Math.max((clientX - r.left - view.x) / k(), 0), advSlide.w),
    y: Math.min(Math.max((clientY - r.top - view.y) / k(), 0), advSlide.h),
  };
}

function zoomAt(cx, cy, factor) {
  const next = Math.min(12, Math.max(1, view.zoom * factor));
  const ratio = next / view.zoom;
  view.x = cx - (cx - view.x) * ratio;
  view.y = cy - (cy - view.y) * ratio;
  view.zoom = next;
}

/* ---- drawing ---- */
let dragStart = null;
let dragNow = null;

function sizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const host = advCanvas.parentElement;
  // Measure the container, never the canvas itself: setting canvas.width in
  // device pixels would otherwise feed back into its own layout width and the
  // image-to-screen mapping would drift on every redraw (badly, at dpr 3).
  const cw = Math.floor(host.clientWidth);
  const ch = marking
    ? Math.floor(host.clientHeight)
    : Math.round(cw * (advSlide.h / advSlide.w));

  advCanvas.style.width = `${cw}px`;
  advCanvas.style.height = `${ch}px`;
  advCanvas.width = Math.round(cw * dpr);
  advCanvas.height = Math.round(ch * dpr);
  actx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { cw, ch };
}

function drawAdv() {
  if (!advSlide || !advImage) return;
  const { cw, ch } = sizeCanvas();
  actx.clearRect(0, 0, cw, ch);
  actx.imageSmoothingQuality = 'high';
  actx.drawImage(advImage, view.x, view.y, advSlide.w * k(), advSlide.h * k());

  if (advChecked) {
    advSlide.truths.forEach((t, ti) => {
      const x = sx(t.x1);
      const y = sy(t.y1);
      const w = (t.x2 - t.x1) * k();
      const h = (t.y2 - t.y1) * k();
      const missed = advMatches && advMatches.truths[ti].status === 'missed';
      actx.setLineDash([6, 5]);
      actx.lineWidth = missed ? 2.5 : 2;
      actx.strokeStyle = TRUTH_COLOR;
      actx.strokeRect(x, y, w, h);
      actx.setLineDash([]);

      const label = missed ? `${t.cls} (missed)` : t.cls;
      actx.font = '600 11px Inter, system-ui, sans-serif';
      const tw = actx.measureText(label).width;
      const ly = y + h + 18 <= ch ? y + h + 2 : y - 16;
      actx.fillStyle = TRUTH_COLOR;
      actx.fillRect(x, ly, tw + 8, 16);
      actx.fillStyle = '#06111f';
      actx.textBaseline = 'middle';
      actx.fillText(label, x + 4, ly + 8);
    });
  }

  userBoxes.forEach((b, i) => {
    let colour = CLASS_COLOR[b.cls] || '#ffffff';
    if (advChecked && advMatches) {
      const v = advMatches.marks[i];
      colour = v === 'hit' ? '#8dffbf' : v === 'mislabelled' ? '#f0d07a' : '#ff6b62';
    }
    const x = sx(b.x1);
    const y = sy(b.y1);
    const w = (b.x2 - b.x1) * k();
    const h = (b.y2 - b.y1) * k();
    actx.lineWidth = 2.5;
    actx.strokeStyle = colour;
    actx.strokeRect(x, y, w, h);

    actx.font = '600 12px Inter, system-ui, sans-serif';
    const tw = actx.measureText(b.cls).width;
    const ly = y - 18 > 0 ? y - 18 : y + h;
    actx.fillStyle = colour;
    actx.fillRect(x, ly, tw + 10, 18);
    actx.fillStyle = '#06111f';
    actx.textBaseline = 'middle';
    actx.fillText(b.cls, x + 5, ly + 9);
  });

  if (dragStart && dragNow) {
    actx.setLineDash([4, 4]);
    actx.lineWidth = 2;
    actx.strokeStyle = '#ffffff';
    actx.strokeRect(
      sx(Math.min(dragStart.x, dragNow.x)),
      sy(Math.min(dragStart.y, dragNow.y)),
      Math.abs(dragNow.x - dragStart.x) * k(),
      Math.abs(dragNow.y - dragStart.y) * k(),
    );
    actx.setLineDash([]);
  }
}

/* ---- input ----
   Outside the overlay the canvas is inert, so a finger scrolls the page.
   Inside it: one finger marks, two fingers pinch and pan. */
const active = new Map();
let pinch = null;
let downAt = null;

advCanvas.addEventListener('pointerdown', (e) => {
  if (!marking || !advSlide || advChecked || pending) return;
  // A touch fires a compatibility mouse click after pointerup. Since the picker
  // opens under the finger on a tap, that phantom click would land straight on
  // whichever class button happened to be there and answer for the learner.
  // Cancelling the default on pointerdown is what stops the browser emitting it.
  if (e.pointerType !== 'mouse') e.preventDefault();
  advCanvas.setPointerCapture(e.pointerId);
  active.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (active.size === 2) {
    dragStart = null;
    dragNow = null;
    const [a, b] = [...active.values()];
    pinch = {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
    return;
  }
  downAt = { x: e.clientX, y: e.clientY };
  dragStart = toImage(e.clientX, e.clientY);
  dragNow = dragStart;
});

advCanvas.addEventListener('pointermove', (e) => {
  if (!marking || !active.has(e.pointerId)) return;
  active.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (active.size === 2 && pinch) {
    const [a, b] = [...active.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const r = advCanvas.getBoundingClientRect();
    // Pan by how far the two fingers moved together, zoom by how far apart.
    view.x += mid.x - pinch.mid.x;
    view.y += mid.y - pinch.mid.y;
    if (pinch.dist > 0) zoomAt(mid.x - r.left, mid.y - r.top, dist / pinch.dist);
    pinch = { dist, mid };
    drawAdv();
    return;
  }

  if (!dragStart) return;
  dragNow = toImage(e.clientX, e.clientY);
  drawAdv();
});

function endPointer(e) {
  if (!marking) return;
  pickerFromTouch = e.pointerType !== 'mouse';
  const wasDrawing = active.size === 1 && dragStart;
  active.delete(e.pointerId);
  if (active.size < 2) pinch = null;

  if (!wasDrawing) {
    dragStart = null;
    dragNow = null;
    drawAdv();
    return;
  }

  const moved = downAt ? Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) : 0;
  const end = toImage(e.clientX, e.clientY);
  const start = dragStart;
  dragStart = null;
  dragNow = null;
  downAt = null;

  let box;
  if (moved < TAP_SLOP) {
    // A tap: drop a standard box centred on the finger. Matching is centre-based,
    // so this is a real answer, not a shortcut.
    const side = advSlide.w * TAP_BOX;
    box = {
      x1: Math.max(end.x - side / 2, 0),
      y1: Math.max(end.y - side / 2, 0),
      x2: Math.min(end.x + side / 2, advSlide.w),
      y2: Math.min(end.y + side / 2, advSlide.h),
    };
  } else {
    box = {
      x1: Math.min(start.x, end.x),
      y1: Math.min(start.y, end.y),
      x2: Math.max(start.x, end.x),
      y2: Math.max(start.y, end.y),
    };
    if (box.x2 - box.x1 < 6 || box.y2 - box.y1 < 6) {
      drawAdv();
      return;
    }
  }

  pending = box;
  showPicker(box);
  drawAdv();
}

advCanvas.addEventListener('pointerup', endPointer);
advCanvas.addEventListener('pointercancel', (e) => {
  active.delete(e.pointerId);
  pinch = null;
  dragStart = null;
  dragNow = null;
  drawAdv();
});

advCanvas.addEventListener('wheel', (e) => {
  if (!marking || !advSlide) return;
  e.preventDefault();
  const r = advCanvas.getBoundingClientRect();
  zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  drawAdv();
}, { passive: false });

/* ---- class picker ---- */
let pickerOpenedAt = 0;
let pickerFromTouch = false;

function showPicker(box) {
  advPicker.innerHTML = classes.map((c) => `
    <button class="pick" data-cls="${c.id}">
      <span class="dot" style="background:${CLASS_COLOR[c.id]}"></span>${c.name}
    </button>`).join('') + '<button class="pick cancel" data-cls="">Cancel</button>';

  advPicker.classList.remove('hidden');
  pickerOpenedAt = performance.now();

  const ph = advPicker.offsetHeight || 220;
  const pw = advPicker.offsetWidth || 200;
  const ch = advCanvas.clientHeight;
  const cw = advCanvas.clientWidth;
  const below = sy(box.y2) + 8;
  const top = below + ph <= ch ? below : Math.max(0, sy(box.y1) - ph - 8);
  advPicker.style.top = `${Math.max(0, Math.min(top, ch - ph))}px`;
  advPicker.style.left = `${Math.max(0, Math.min(sx(box.x1), cw - pw - 8))}px`;

  advPicker.querySelectorAll('.pick').forEach((btn) => btn.addEventListener('click', (e) => {
    // Belt and braces, and only where the danger is: a phantom click can only
    // follow a touch. Guarding mouse clicks too would just make the desktop feel
    // sticky for no reason.
    if (pickerFromTouch && performance.now() - pickerOpenedAt < 350) {
      e.preventDefault();
      return;
    }
    const cls = btn.dataset.cls;
    if (cls) userBoxes.push({ ...pending, cls });
    pending = null;
    advPicker.classList.add('hidden');
    renderMarks();
    drawAdv();
  }));
}

/* ---- Scroll / Draw mode ---- */
function setTool(tool) {
  // The whole design rests on this line: in Scroll mode the canvas declines the
  // touch (touch-action: auto) and the browser scrolls the page as usual.
  marking = tool === 'draw' && !advChecked;
  toolDraw.classList.toggle('active', marking);
  toolScroll.classList.toggle('active', !marking);
  advCanvas.classList.toggle('armed', marking);
  if (!marking) {
    advPicker.classList.add('hidden');
    pending = null;
    drawAdv();
  }
}

/* ---- marks list ---- */
function renderMarks() {
  if (!userBoxes.length) {
    advList.innerHTML = '<p class="muted small">Nothing marked yet. Open the slide and tap each parasite you can find.</p>';
  } else {
    advList.innerHTML = userBoxes.map((b, i) => {
      const cls = classById(b.cls);
      const verdict = advChecked && advMatches ? advMatches.marks[i] : null;
      const tag = verdict === 'hit' ? '<span class="verdict good">correct</span>'
        : verdict === 'mislabelled' ? '<span class="verdict warn">wrong class</span>'
        : verdict ? '<span class="verdict bad">nothing there</span>' : '';
      return `
        <div class="mark">
          <span class="dot" style="background:${CLASS_COLOR[b.cls]}"></span>
          <span class="mark-name">${cls.name} ${tag}</span>
          ${advChecked ? '' : `<button class="mark-del" data-i="${i}" title="Remove">×</button>`}
        </div>`;
    }).join('');
    advList.querySelectorAll('.mark-del').forEach((btn) => btn.addEventListener('click', () => {
      userBoxes.splice(Number(btn.dataset.i), 1);
      renderMarks();
      drawAdv();
    }));
  }
  advScoreEl.textContent = `${userBoxes.length} marked`;
}

/* ---- checking ---- */
function checkSlide() {
  if (advChecked || !advSlide) return;

  const pairs = [];
  userBoxes.forEach((mark, mi) => {
    advSlide.truths.forEach((truth, ti) => {
      const score = overlapScore(mark, truth);
      if (score > 0) pairs.push({ mi, ti, score });
    });
  });
  pairs.sort((a, b) => b.score - a.score);

  const markVerdict = new Array(userBoxes.length).fill('false-positive');
  const truthStatus = advSlide.truths.map(() => ({ status: 'missed', said: null }));
  const usedMark = new Set();
  const usedTruth = new Set();

  pairs.forEach(({ mi, ti }) => {
    if (usedMark.has(mi) || usedTruth.has(ti)) return;
    usedMark.add(mi);
    usedTruth.add(ti);
    const right = userBoxes[mi].cls === advSlide.truths[ti].cls;
    markVerdict[mi] = right ? 'hit' : 'mislabelled';
    truthStatus[ti] = { status: right ? 'found' : 'wrong', said: userBoxes[mi].cls };
  });

  const hits = markVerdict.filter((v) => v === 'hit').length;
  const mislabelled = markVerdict.filter((v) => v === 'mislabelled').length;
  const falsePos = markVerdict.filter((v) => v === 'false-positive').length;
  const missed = truthStatus.filter((t) => t.status === 'missed').length;

  advMatches = { marks: markVerdict, truths: truthStatus, hits, mislabelled, falsePos, missed };
  advChecked = true;
  setPhase(true);
  setTool('scroll');   // the slide is answered; nothing left to draw

  advRound.hits += hits;
  advRound.truths += advSlide.truths.length;
  attempts += advSlide.truths.length;
  correct += hits;
  localStorage.setItem('mom-learn-attempts', String(attempts));
  localStorage.setItem('mom-learn-correct', String(correct));
  setProgressCard();

  const total = advSlide.truths.length;
  const clean = hits === total && mislabelled === 0 && falsePos === 0;
  advResult.className = `result ${clean ? 'good' : 'bad'}`;
  advResult.innerHTML = `
    <strong>${hits} of ${total} found and named correctly.</strong>
    <ul class="score-list">
      ${mislabelled ? `<li><span class="verdict warn">wrong class</span> ${mislabelled} — you spotted the parasite but read it wrong.</li>` : ''}
      ${missed ? `<li><span class="verdict bad">missed</span> ${missed} — the dashed boxes show what you did not mark.</li>` : ''}
      ${falsePos ? `<li><span class="verdict bad">false positive</span> ${falsePos} — nothing annotated there.</li>` : ''}
      ${clean ? '<li>Clean slide: nothing missed, nothing invented.</li>' : ''}
    </ul>
    <span class="muted small">${advSlide.img}</span>`;
  advResult.classList.remove('hidden');

  renderAnswerKey();
  renderMarks();
  drawAdv();
}

function renderAnswerKey() {
  const rows = advSlide.truths.map((truth, i) => {
    const cls = classById(truth.cls);
    const v = advMatches.truths[i];
    const colour = CLASS_COLOR[truth.cls];
    const verdict = v.status === 'found'
      ? '<span class="verdict good">you got it</span>'
      : v.status === 'wrong'
        ? `<span class="verdict warn">you said ${classById(v.said).name}</span>`
        : '<span class="verdict bad">you missed it</span>';
    return `
      <div class="key-row">
        <canvas class="key-thumb" data-truth="${i}" style="border-color:${colour}"></canvas>
        <div class="key-body">
          <div class="key-head"><strong>${cls.name}</strong> ${verdict}</div>
          <p class="muted small">${cls.note}</p>
        </div>
      </div>`;
  }).join('');

  const legend = advMatches.falsePos
    ? `<p class="muted small key-foot">Your ${advMatches.falsePos === 1 ? 'red box marks a spot' : `${advMatches.falsePos} red boxes mark spots`} with nothing annotated in ${advSlide.img}.</p>`
    : '';

  advKey.innerHTML = `
    <h4>Answer key — ${advSlide.truths.length} annotated ${advSlide.truths.length === 1 ? 'cell' : 'cells'}</h4>
    <p class="muted small key-foot">Dashed boxes on the slide show where they are.</p>
    ${rows}
    ${legend}`;
  advKey.classList.remove('hidden');

  advKey.querySelectorAll('.key-thumb').forEach((cv) => {
    drawThumb(cv, advSlide.truths[Number(cv.dataset.truth)]);
  });
}

function drawThumb(canvas, cell) {
  const size = 92;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.imageSmoothingQuality = 'high';

  const src = cropWindow(cell);
  c.drawImage(advImage, src.left, src.top, src.w, src.h, 0, 0, size, size);
  const s = size / src.w;
  c.lineWidth = 2;
  c.strokeStyle = CLASS_COLOR[cell.cls] || '#ffffff';
  c.strokeRect((cell.x1 - src.left) * s, (cell.y1 - src.top) * s, (cell.x2 - cell.x1) * s, (cell.y2 - cell.y1) * s);
}

/* ---- round flow ---- */
async function loadAdvSlide() {
  advSlide = slidePool[Math.floor(Math.random() * slidePool.length)];
  advImage = await loadImage(advSlide.img);
  userBoxes = [];
  pending = null;
  advChecked = false;
  advMatches = null;
  setPhase(false);
  setTool('scroll');   // every new slide starts scrollable, never armed by surprise
  advPicker.classList.add('hidden');
  advResult.classList.add('hidden');
  advKey.classList.add('hidden');
  advProgress.textContent = `Slide ${advIdx + 1} of ${ADV_ROUND}`;
  renderMarks();
  requestAnimationFrame(() => { fitView(); drawAdv(); });
}

function advNext() {
  if (!advChecked) {
    advResult.className = 'result';
    advResult.innerHTML = 'Check the slide first — then you can move on.';
    advResult.classList.remove('hidden');
    return;
  }
  if (advIdx + 1 >= ADV_ROUND) return advFinishRound();
  advIdx += 1;
  loadAdvSlide().catch(showDataError);
}

function advFinishRound() {
  advFinished = true;
  advStage.classList.add('hidden');
  advList.classList.add('hidden');
  advResult.classList.add('hidden');
  advKey.classList.add('hidden');
  advActions.classList.add('hidden');
  const pct = advRound.truths ? Math.round((advRound.hits / advRound.truths) * 100) : 0;
  advSummaryLine.textContent =
    `You found and correctly named ${advRound.hits} of ${advRound.truths} annotated cells (${pct}%).`;
  advSummary.classList.remove('hidden');
}

function advStartRound() {
  advIdx = 0;
  advRound = { hits: 0, truths: 0 };
  advFinished = false;
  advSummary.classList.add('hidden');
  advStage.classList.remove('hidden');
  advList.classList.remove('hidden');
  advActions.classList.remove('hidden');
  loadAdvSlide().catch(showDataError);
}

document.getElementById('adv-submit').addEventListener('click', checkSlide);
document.getElementById('adv-next').addEventListener('click', advNext);
document.getElementById('adv-restart').addEventListener('click', advStartRound);
document.getElementById('adv-clear').addEventListener('click', () => {
  if (advChecked) return;
  userBoxes = [];
  pending = null;
  advPicker.classList.add('hidden');
  renderMarks();
  drawAdv();
});
toolScroll.addEventListener('click', () => setTool('scroll'));
toolDraw.addEventListener('click', () => setTool('draw'));
document.getElementById('adv-undo').addEventListener('click', () => {
  userBoxes.pop();
  renderMarks();
  drawAdv();
});
document.getElementById('adv-fit').addEventListener('click', () => { fitView(); drawAdv(); });
window.addEventListener('resize', () => { fitView(); drawAdv(); });

/* ---- mode switch ---- */
const BLURB = {
  normal: 'A red box marks one annotated cell. Name its class. Ten cells per round.',
  advanced: 'No boxes. Switch touch to Draw, box every parasite you can find and name it. '
          + 'Missed cells and false positives both count against you.',
};

function setMode(mode) {
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  document.getElementById('mode-normal').classList.toggle('hidden', mode !== 'normal');
  document.getElementById('mode-advanced').classList.toggle('hidden', mode !== 'advanced');
  document.getElementById('mode-blurb').textContent = BLURB[mode];
  if (mode === 'advanced') {
    if (!advSlide && !advFinished) advStartRound();
    else requestAnimationFrame(() => { fitView(); drawAdv(); });
  } else {
    requestAnimationFrame(() => drawQuiz().catch(console.error));
  }
}

document.querySelectorAll('.mode-btn').forEach((btn) =>
  btn.addEventListener('click', () => setMode(btn.dataset.mode)));

try {
  buildSlidePool();
  document.getElementById('mode-blurb').textContent = BLURB.normal;
} catch (err) {
  /* data.js already reported the problem */
}
