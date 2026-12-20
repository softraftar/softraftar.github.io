/**
 * auroracalc Engine
 * Native offline mathematical calculation and interactive controller.
 */

(function () {
  'use strict';

  // Application State
  const state = {
    currentOperand: '0',
    previousOperand: null,
    operation: null,
    shouldResetScreen: false,
    memory: 0,
    history: [],
    soundEnabled: true
  };

  // DOM Elements
  const mainDisplay = document.getElementById('main-display');
  const equationDisplay = document.getElementById('equation-display');
  const memoryIndicator = document.getElementById('memory-indicator');
  const historyDrawer = document.getElementById('history-drawer');
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');
  const historyBadge = document.getElementById('history-badge');
  const historyToggleBtn = document.getElementById('history-toggle-btn');
  const closeHistoryBtn = document.getElementById('close-history-btn');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const soundBtn = document.getElementById('sound-btn');
  const soundOnIcon = document.getElementById('sound-on-icon');
  const soundOffIcon = document.getElementById('sound-off-icon');
  const scientificToggleBtn = document.getElementById('scientific-toggle-btn');
  const scientificPanel = document.getElementById('scientific-panel');
  const copyBtn = document.getElementById('copy-btn');
  const copyToast = document.getElementById('copy-toast');

  // Web Audio Context for tactile micro-sound synthesis
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
  }

  function playKeyBeep(frequency = 420, type = 'sine', duration = 0.04) {
    if (!state.soundEnabled) return;
    try {
      initAudio();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  // Pure Local Calculation Helpers
  function calculate(a, b, op) {
    const num1 = Number(a);
    const num2 = Number(b);

    if (Number.isNaN(num1) || Number.isNaN(num2)) return '0';

    let result = 0;
    switch (op) {
      case '+':
        result = num1 + num2;
        break;
      case '-':
        result = num1 - num2;
        break;
      case '*':
        result = num1 * num2;
        break;
      case '/':
        if (num2 === 0) return 'Error';
        result = num1 / num2;
        break;
      default:
        return '0';
    }

    return cleanFloatPrecision(result);
  }

  function cleanFloatPrecision(num) {
    if (typeof num === 'string') return num;
    if (!Number.isFinite(num)) return 'Error';
    // Fix JS float inaccuracies like 0.1 + 0.2 = 0.30000000000000004
    const rounded = parseFloat(num.toPrecision(12));
    return String(rounded);
  }

  function formatDisplayNumber(str) {
    if (str === 'Error') return 'Error';
    if (!str) return '0';

    const parts = str.split('.');
    const integerPart = parts[0];
    const decimalPart = parts[1];

    const formattedInteger = Number(integerPart).toLocaleString('en-US');
    if (decimalPart !== undefined) {
      return `${formattedInteger}.${decimalPart}`;
    }
    return formattedInteger;
  }

  function updateDisplay() {
    mainDisplay.textContent = formatDisplayNumber(state.currentOperand);

    // Adjust font size dynamically for long numbers
    const len = state.currentOperand.length;
    if (len > 14) {
      mainDisplay.style.fontSize = '1.35rem';
    } else if (len > 9) {
      mainDisplay.style.fontSize = '1.75rem';
    } else {
      mainDisplay.style.fontSize = '';
    }

    // Update Equation Breadcrumb
    if (state.operation != null && state.previousOperand != null) {
      const opSymbol = getOperatorSymbol(state.operation);
      equationDisplay.textContent = `${formatDisplayNumber(state.previousOperand)} ${opSymbol} ${
        state.shouldResetScreen ? '' : formatDisplayNumber(state.currentOperand)
      }`;
    } else {
      equationDisplay.textContent = '';
    }

    // Operator active highlight
    document.querySelectorAll('[data-action="operator"]').forEach(btn => {
      if (state.operation && btn.getAttribute('data-val') === state.operation && state.shouldResetScreen) {
        btn.classList.add('active-op');
      } else {
        btn.classList.remove('active-op');
      }
    });

    // Memory status
    if (state.memory !== 0) {
      memoryIndicator.classList.remove('hidden');
    } else {
      memoryIndicator.classList.add('hidden');
    }
  }

  function getOperatorSymbol(op) {
    switch (op) {
      case '+': return '+';
      case '-': return '−';
      case '*': return '×';
      case '/': return '÷';
      default: return op;
    }
  }

  // Calculator Actions
  function appendNumber(number) {
    playKeyBeep(520, 'triangle', 0.03);

    if (state.currentOperand === '0' || state.shouldResetScreen || state.currentOperand === 'Error') {
      state.currentOperand = String(number);
      state.shouldResetScreen = false;
    } else {
      if (state.currentOperand.replace(/[-.]/g, '').length >= 15) return; // Prevent excessive overflow
      state.currentOperand += String(number);
    }
    updateDisplay();
  }

  function appendDecimal() {
    playKeyBeep(560, 'triangle', 0.03);
    if (state.shouldResetScreen || state.currentOperand === 'Error') {
      state.currentOperand = '0.';
      state.shouldResetScreen = false;
      updateDisplay();
      return;
    }
    if (!state.currentOperand.includes('.')) {
      state.currentOperand += '.';
    }
    updateDisplay();
  }

  function chooseOperation(op) {
    playKeyBeep(640, 'sine', 0.04);
    if (state.currentOperand === 'Error') return;

    if (state.operation !== null && !state.shouldResetScreen) {
      evaluateResult();
    }

    state.previousOperand = state.currentOperand;
    state.operation = op;
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function evaluateResult() {
    if (state.operation === null || state.previousOperand === null) {
      playKeyBeep(450, 'sine', 0.05);
      return;
    }

    playKeyBeep(750, 'sine', 0.07);

    const prev = state.previousOperand;
    const current = state.currentOperand;
    const op = state.operation;

    const result = calculate(prev, current, op);

    // Save to history list
    if (result !== 'Error') {
      const historyRecord = {
        expression: `${formatDisplayNumber(prev)} ${getOperatorSymbol(op)} ${formatDisplayNumber(current)}`,
        result: result,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      state.history.unshift(historyRecord);
      renderHistory();
    }

    state.currentOperand = result;
    state.operation = null;
    state.previousOperand = null;
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function clearAll() {
    playKeyBeep(360, 'sawtooth', 0.05);
    state.currentOperand = '0';
    state.previousOperand = null;
    state.operation = null;
    state.shouldResetScreen = false;
    updateDisplay();
  }

  function deleteLastDigit() {
    playKeyBeep(420, 'sine', 0.03);
    if (state.shouldResetScreen || state.currentOperand === 'Error') {
      state.currentOperand = '0';
      state.shouldResetScreen = false;
      updateDisplay();
      return;
    }
    if (state.currentOperand.length === 1 || (state.currentOperand.length === 2 && state.currentOperand.startsWith('-'))) {
      state.currentOperand = '0';
    } else {
      state.currentOperand = state.currentOperand.slice(0, -1);
    }
    updateDisplay();
  }

  function toggleSign() {
    playKeyBeep(500, 'sine', 0.03);
    if (state.currentOperand === '0' || state.currentOperand === 'Error') return;
    if (state.currentOperand.startsWith('-')) {
      state.currentOperand = state.currentOperand.slice(1);
    } else {
      state.currentOperand = '-' + state.currentOperand;
    }
    updateDisplay();
  }

  function calculatePercentage() {
    playKeyBeep(580, 'sine', 0.03);
    if (state.currentOperand === 'Error') return;

    const currentVal = Number(state.currentOperand);
    if (state.previousOperand !== null && (state.operation === '+' || state.operation === '-')) {
      // (prev * current) / 100
      const percentVal = (Number(state.previousOperand) * currentVal) / 100;
      state.currentOperand = cleanFloatPrecision(percentVal);
    } else {
      state.currentOperand = cleanFloatPrecision(currentVal / 100);
    }
    updateDisplay();
  }

  // Scientific Extra Operations
  function performSqrt() {
    playKeyBeep(620, 'sine', 0.04);
    const val = Number(state.currentOperand);
    if (val < 0) {
      state.currentOperand = 'Error';
    } else {
      const res = cleanFloatPrecision(Math.sqrt(val));
      logUnaryHistory(`√(${state.currentOperand})`, res);
      state.currentOperand = res;
    }
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function performSquare() {
    playKeyBeep(620, 'sine', 0.04);
    const val = Number(state.currentOperand);
    const res = cleanFloatPrecision(val * val);
    logUnaryHistory(`sqr(${state.currentOperand})`, res);
    state.currentOperand = res;
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function performReciprocal() {
    playKeyBeep(620, 'sine', 0.04);
    const val = Number(state.currentOperand);
    if (val === 0) {
      state.currentOperand = 'Error';
    } else {
      const res = cleanFloatPrecision(1 / val);
      logUnaryHistory(`1/(${state.currentOperand})`, res);
      state.currentOperand = res;
    }
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function insertPi() {
    playKeyBeep(620, 'sine', 0.04);
    state.currentOperand = cleanFloatPrecision(Math.PI);
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function logUnaryHistory(expr, res) {
    if (res === 'Error') return;
    state.history.unshift({
      expression: expr,
      result: res,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
    renderHistory();
  }

  // Memory Registers
  function memoryClear() {
    playKeyBeep(380, 'sine', 0.03);
    state.memory = 0;
    updateDisplay();
  }

  function memoryRecall() {
    playKeyBeep(480, 'sine', 0.03);
    state.currentOperand = cleanFloatPrecision(state.memory);
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function memoryAdd() {
    playKeyBeep(520, 'sine', 0.03);
    if (state.currentOperand === 'Error') return;
    state.memory += Number(state.currentOperand);
    state.shouldResetScreen = true;
    updateDisplay();
  }

  function memorySubtract() {
    playKeyBeep(520, 'sine', 0.03);
    if (state.currentOperand === 'Error') return;
    state.memory -= Number(state.currentOperand);
    state.shouldResetScreen = true;
    updateDisplay();
  }

  // History Drawer Functions
  function renderHistory() {
    historyList.innerHTML = '';
    if (state.history.length === 0) {
      historyEmpty.classList.remove('hidden');
      historyBadge.classList.add('hidden');
      return;
    }

    historyEmpty.classList.add('hidden');
    historyBadge.classList.remove('hidden');

    state.history.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'p-3 rounded-xl bg-white/5 hover:bg-white/10 transition cursor-pointer border border-white/5 group flex items-center justify-between';
      row.innerHTML = `
        <div class="flex-1 min-w-0 pr-2">
          <div class="text-[11px] text-slate-400 font-mono truncate">${item.expression} =</div>
          <div class="text-base font-semibold text-cyan-300 font-mono tracking-tight">${formatDisplayNumber(item.result)}</div>
        </div>
        <div class="text-right">
          <span class="text-[10px] text-slate-500 font-mono block">${item.timestamp}</span>
          <span class="text-[10px] text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity">Recall</span>
        </div>
      `;
      row.addEventListener('click', () => {
        playKeyBeep(540, 'triangle', 0.04);
        state.currentOperand = item.result;
        state.shouldResetScreen = true;
        updateDisplay();
        toggleHistory(false);
      });
      historyList.appendChild(row);
    });
  }

  function toggleHistory(open) {
    if (open) {
      historyDrawer.classList.add('open');
    } else {
      historyDrawer.classList.remove('open');
    }
  }

  // Ripple feedback animation
  function createRipple(event, button) {
    const circle = document.createElement('span');
    const diameter = Math.max(button.clientWidth, button.clientHeight);
    const radius = diameter / 2;

    const rect = button.getBoundingClientRect();
    const x = event.clientX ? event.clientX - rect.left - radius : radius;
    const y = event.clientY ? event.clientY - rect.top - radius : radius;

    circle.style.width = circle.style.height = `${diameter}px`;
    circle.style.left = `${x}px`;
    circle.style.top = `${y}px`;
    circle.classList.add('ripple');

    const rippleExists = button.getElementsByClassName('ripple')[0];
    if (rippleExists) rippleExists.remove();

    button.appendChild(circle);
    setTimeout(() => circle.remove(), 400);
  }

  // Event Listeners Configuration
  document.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', e => {
      createRipple(e, btn);
      const action = btn.getAttribute('data-action');
      const val = btn.getAttribute('data-val');

      switch (action) {
        case 'num':
          appendNumber(val);
          break;
        case 'decimal':
          appendDecimal();
          break;
        case 'operator':
          chooseOperation(val);
          break;
        case 'equals':
          evaluateResult();
          break;
        case 'clear-all':
          clearAll();
          break;
        case 'backspace':
          deleteLastDigit();
          break;
        case 'percent':
          calculatePercentage();
          break;
        case 'negate':
          toggleSign();
          break;
        case 'mc':
          memoryClear();
          break;
        case 'mr':
          memoryRecall();
          break;
        case 'm-plus':
          memoryAdd();
          break;
        case 'm-minus':
          memorySubtract();
          break;
        case 'sqrt':
          performSqrt();
          break;
        case 'pow2':
          performSquare();
          break;
        case 'reciprocal':
          performReciprocal();
          break;
        case 'pi':
          insertPi();
          break;
      }
    });
  });

  // History button toggles
  historyToggleBtn.addEventListener('click', () => toggleHistory(true));
  closeHistoryBtn.addEventListener('click', () => toggleHistory(false));
  clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    renderHistory();
  });

  // Sound feedback toggle
  soundBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    if (state.soundEnabled) {
      soundOnIcon.classList.remove('hidden');
      soundOffIcon.classList.add('hidden');
      playKeyBeep(600, 'sine', 0.04);
    } else {
      soundOnIcon.classList.add('hidden');
      soundOffIcon.classList.remove('hidden');
    }
  });

  // Scientific panel toggle
  scientificToggleBtn.addEventListener('click', () => {
    playKeyBeep(500, 'sine', 0.02);
    scientificPanel.classList.toggle('hidden');
    scientificToggleBtn.classList.toggle('text-cyan-400');
  });

  // Copy to clipboard
  copyBtn.addEventListener('click', async () => {
    if (state.currentOperand === 'Error') return;
    try {
      await navigator.clipboard.writeText(state.currentOperand);
      copyToast.classList.remove('opacity-0');
      setTimeout(() => copyToast.classList.add('opacity-0'), 1500);
      playKeyBeep(800, 'sine', 0.03);
    } catch {
      // Fallback
      const input = document.createElement('input');
      input.value = state.currentOperand;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      copyToast.classList.remove('opacity-0');
      setTimeout(() => copyToast.classList.add('opacity-0'), 1500);
    }
  });

  // Physical Keyboard Support
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      return;
    }

    if (e.key >= '0' && e.key <= '9') {
      highlightKey(`[data-action="num"][data-val="${e.key}"]`);
      appendNumber(e.key);
    } else if (e.key === '.') {
      highlightKey('[data-action="decimal"]');
      appendDecimal();
    } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
      highlightKey(`[data-action="operator"][data-val="${e.key}"]`);
      chooseOperation(e.key);
    } else if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      highlightKey('[data-action="equals"]');
      evaluateResult();
    } else if (e.key === 'Backspace') {
      highlightKey('[data-action="backspace"]');
      deleteLastDigit();
    } else if (e.key === 'Escape') {
      highlightKey('[data-action="clear-all"]');
      clearAll();
    } else if (e.key === '%') {
      highlightKey('[data-action="percent"]');
      calculatePercentage();
    }
  });

  function highlightKey(selector) {
    const btn = document.querySelector(selector);
    if (btn) {
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 120);
    }
  }

  // Initial render
  updateDisplay();
  renderHistory();
})();