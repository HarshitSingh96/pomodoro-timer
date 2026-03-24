/* ========================================
   POMODORO TIMER — JavaScript Logic
   ======================================== */

'use strict';

// ─── Constants ───────────────────────────────────────────────────────────────
const RING_RADIUS = 130;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS; // ≈ 816.81

const MODES = {
  focus: { duration: 25 * 60, label: 'Focus Time',      bodyClass: 'mode-focus' },
  short: { duration:  5 * 60, label: 'Short Break 🍵',  bodyClass: 'mode-short' },
  long:  { duration: 15 * 60, label: 'Long Break 😴',   bodyClass: 'mode-long'  },
};

const MESSAGES = {
  idle:    ['Ready to focus? Hit start!', 'Deep work begins now.', 'Stay in the zone! 🎯'],
  running: ['Stay focused, you got this!', 'Deep work mode 🚀', 'Flow state activated ⚡', 'No distractions!'],
  paused:  ['Timer paused. Take a breath.', 'Paused – resume when ready.'],
  break:   ['Take a well-deserved break! ☕', 'Relax and recharge 🌿', 'Good job! Rest up.'],
  done:    ['Session complete! 🎉', 'Amazing focus! 🏆', 'You crushed it! 🔥'],
};

// ─── State ───────────────────────────────────────────────────────────────────
let state = {
  mode:        'focus',
  timeLeft:    MODES.focus.duration,
  totalTime:   MODES.focus.duration,
  running:     false,
  intervalId:  null,
  sessions:    0,
  focusedMins: 0,
  streak:      loadStreak(),
  toastTimer:  null,
};

// ─── DOM Refs ────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const timerTime    = $('timerTime');
const timerLabel   = $('timerLabel');
const ringProgress = $('ringProgress');
const progressBar  = $('progressBar');
const btnStart     = $('btnStartPause');
const btnReset     = $('btnReset');
const btnSkip      = $('btnSkip');
const playIcon     = $('playIcon');
const pauseIcon    = $('pauseIcon');
const statusMsg    = $('statusMessage');
const sessionDots  = $('sessionDots');
const statFocus    = $('statFocus');
const statSessions = $('statSessions');
const statStreak   = $('statStreak');
const toast        = $('toast');
const tabs         = document.querySelectorAll('.tab');
const timerCard    = document.querySelector('.timer-card');

// ─── Initialization ───────────────────────────────────────────────────────────
function init() {
  // Set ring CSS variable
  document.documentElement.style.setProperty('--ring-circumference', `${RING_CIRCUMFERENCE}px`);
  ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE;

  // Wire up tabs
  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchMode(tab.dataset.mode));
  });

  // Wire up buttons
  btnStart.addEventListener('click', toggleStartPause);
  btnReset.addEventListener('click', resetTimer);
  btnSkip.addEventListener('click', skipSession);

  // Keyboard shortcuts
  document.addEventListener('keydown', onKeyDown);

  // Initial render
  updateDisplay();
  updateStats();
  updateSessionDots();
  setStatus('idle');
  statStreak.textContent = state.streak;
}

// ─── Timer Core ───────────────────────────────────────────────────────────────
function toggleStartPause() {
  if (state.running) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function startTimer() {
  state.running = true;
  playIcon.classList.add('hidden');
  pauseIcon.classList.remove('hidden');
  btnStart.classList.add('running');
  timerTime.classList.add('ticking');
  setStatus('running');

  state.intervalId = setInterval(() => {
    if (state.timeLeft <= 0) {
      onTimerComplete();
      return;
    }
    state.timeLeft--;
    if (state.mode === 'focus') {
      // Accumulate focused time (in seconds; convert to mins for display)
      state.focusedMins = Math.round((state.totalTime - state.timeLeft) / 60);
      statFocus.textContent = Math.floor((MODES.focus.duration * state.sessions + (state.totalTime - state.timeLeft)) / 60);
    }
    updateDisplay();
  }, 1000);
}

function pauseTimer() {
  clearInterval(state.intervalId);
  state.running = false;
  playIcon.classList.remove('hidden');
  pauseIcon.classList.add('hidden');
  btnStart.classList.remove('running');
  timerTime.classList.remove('ticking');
  setStatus('paused');
}

function resetTimer() {
  clearInterval(state.intervalId);
  state.running    = false;
  state.timeLeft   = state.totalTime;
  playIcon.classList.remove('hidden');
  pauseIcon.classList.add('hidden');
  btnStart.classList.remove('running');
  timerTime.classList.remove('ticking');
  setStatus('idle');
  updateDisplay();
}

function onTimerComplete() {
  clearInterval(state.intervalId);
  state.running = false;
  state.timeLeft = 0;
  playIcon.classList.remove('hidden');
  pauseIcon.classList.add('hidden');
  btnStart.classList.remove('running');
  timerTime.classList.remove('ticking');

  // Flash card
  timerCard.classList.add('complete');
  setTimeout(() => timerCard.classList.remove('complete'), 700);

  // Play sound
  playChime();

  // Handle session logic
  if (state.mode === 'focus') {
    state.sessions++;
    bumpStat(statSessions, state.sessions);
    updateSessionDots();
    saveStreak();
    showToast(`🎉 Focus session #${state.sessions} complete!`);
    setStatus('done');
    // Auto-switch to break
    setTimeout(() => {
      const nextMode = state.sessions % 4 === 0 ? 'long' : 'short';
      switchMode(nextMode);
      setStatus('break');
    }, 1500);
  } else {
    showToast('Break over! Ready for another focus session?');
    setTimeout(() => {
      switchMode('focus');
      setStatus('idle');
    }, 1500);
  }

  updateDisplay();
  updateStats();
}

function skipSession() {
  if (!state.running && state.timeLeft === state.totalTime) return; // Nothing to skip
  clearInterval(state.intervalId);
  onTimerComplete();
}

// ─── Mode Switching ───────────────────────────────────────────────────────────
function switchMode(modeName) {
  if (!MODES[modeName]) return;

  // Reset if running
  if (state.running) {
    clearInterval(state.intervalId);
    state.running = false;
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
    btnStart.classList.remove('running');
    timerTime.classList.remove('ticking');
  }

  state.mode      = modeName;
  state.totalTime = MODES[modeName].duration;
  state.timeLeft  = state.totalTime;

  // Update tab UI
  tabs.forEach(tab => {
    const isActive = tab.dataset.mode === modeName;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', isActive);
  });

  // Update body class for theming
  document.body.classList.remove('mode-focus', 'mode-short', 'mode-long');
  document.body.classList.add(MODES[modeName].bodyClass);

  // Update gradient
  updateRingGradient(modeName);

  timerLabel.textContent = MODES[modeName].label;
  setStatus(modeName === 'focus' ? 'idle' : 'break');
  updateDisplay();
}

function updateRingGradient(mode) {
  const gradStart = document.querySelector('#ringGradient stop:first-child');
  const gradEnd   = document.querySelector('#ringGradient stop:last-child');
  const midStop   = document.querySelector('#ringGradient stop:nth-child(2)');

  const colors = {
    focus: ['#ff6b6b', '#ee5a24', '#ff9f43'],
    short: ['#48dbfb', '#00d2d3', '#48dbfb'],
    long:  ['#a29bfe', '#6c5ce7', '#a29bfe'],
  };

  const [c1, c2, c3] = colors[mode];
  gradStart.style.stopColor = c1;
  if (midStop) midStop.style.stopColor = c2;
  gradEnd.style.stopColor = c3;

  // Also update progress bar gradient via CSS variable
  const progressColors = {
    focus: '#ff6b6b',
    short: '#48dbfb',
    long:  '#a29bfe',
  };
  document.documentElement.style.setProperty('--ring-color-start', progressColors[mode]);
}

// ─── Display Update ───────────────────────────────────────────────────────────
function updateDisplay() {
  // Format time
  const m = Math.floor(state.timeLeft / 60).toString().padStart(2, '0');
  const s = (state.timeLeft % 60).toString().padStart(2, '0');
  timerTime.textContent = `${m}:${s}`;

  // Update document title
  document.title = `${m}:${s} — Pomodoro`;

  // Progress (0 → 1)
  const progress = 1 - state.timeLeft / state.totalTime;

  // Ring arc
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  ringProgress.style.strokeDashoffset = offset;

  // Linear progress bar
  progressBar.style.width = `${progress * 100}%`;
}

function updateStats() {
  const totalFocus = Math.floor((MODES.focus.duration * state.sessions) / 60);
  statFocus.textContent    = totalFocus;
  statSessions.textContent = state.sessions;
}

function updateSessionDots() {
  sessionDots.innerHTML = '';
  const displayCount = Math.min(Math.max(state.sessions + 1, 4), 8);
  for (let i = 0; i < displayCount; i++) {
    const dot = document.createElement('div');
    dot.className = 'session-dot' + (i < state.sessions ? ' filled' : '');
    sessionDots.appendChild(dot);
  }
}

function bumpStat(el, value) {
  el.textContent = value;
  el.classList.remove('bump');
  void el.offsetWidth; // reflow
  el.classList.add('bump');
  setTimeout(() => el.classList.remove('bump'), 400);
}

// ─── Status Messages ──────────────────────────────────────────────────────────
function setStatus(key) {
  const msgs = MESSAGES[key] || MESSAGES.idle;
  statusMsg.textContent = msgs[Math.floor(Math.random() * msgs.length)];
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function showToast(message) {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.add('show');
  state.toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ─── Chime Sound (Web Audio API) ─────────────────────────────────────────────
function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6

    notes.forEach((freq, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type      = 'sine';
      osc.frequency.value = freq;

      const start = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);

      osc.start(start);
      osc.stop(start + 0.65);
    });

    setTimeout(() => ctx.close(), 2000);
  } catch (e) {
    // Audio not available, silently skip
  }
}

// ─── Keyboard Shortcuts ───────────────────────────────────────────────────────
function onKeyDown(e) {
  // Only when no input is focused
  if (e.target !== document.body) return;

  switch (e.code) {
    case 'Space':
      e.preventDefault();
      toggleStartPause();
      break;
    case 'KeyR':
      resetTimer();
      break;
    case 'Digit1':
      switchMode('focus');
      break;
    case 'Digit2':
      switchMode('short');
      break;
    case 'Digit3':
      switchMode('long');
      break;
  }
}

// ─── Streak Persistence ───────────────────────────────────────────────────────
function loadStreak() {
  try {
    const data = JSON.parse(localStorage.getItem('pomodoro_streak') || '{}');
    const today = new Date().toDateString();
    if (data.lastDate === today) return data.streak || 0;
    if (data.lastDate === new Date(Date.now() - 86400000).toDateString()) {
      return data.streak || 0; // Continue existing streak
    }
    return 0; // Streak broken
  } catch {
    return 0;
  }
}

function saveStreak() {
  try {
    const today = new Date().toDateString();
    const existing = JSON.parse(localStorage.getItem('pomodoro_streak') || '{}');
    let streak = existing.streak || 0;

    if (existing.lastDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toDateString();
      streak = existing.lastDate === yesterday ? streak + 1 : 1;
    }

    localStorage.setItem('pomodoro_streak', JSON.stringify({ streak, lastDate: today }));
    state.streak = streak;
    bumpStat(statStreak, streak + ' 🔥');
  } catch {
    // localStorage not available
  }
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
