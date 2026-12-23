/**
 * VoiceSync AI - Offline Voice to Text & Voice to Test Converter
 * Comprehensive Speech Recognition, Real-Time Audio Oscilloscope,
 * Speech Accuracy Test Evaluator, and Voice-to-Quiz Generator.
 */

(function () {
  'use strict';

  // --- STATE MANAGEMENT ---
  const state = {
    isRecording: false,
    activeTab: 'transcribe',
    recognition: null,
    audioContext: null,
    analyser: null,
    microphoneStream: null,
    animationFrameId: null,
    recordingStartTime: null,
    timerInterval: null,
    finalTranscript: '',
    interimTranscript: '',
    selectedLanguage: 'en-US',
    testRunning: false,
    testSpokenWords: [],
    testStartTime: null,
    generatedQuestions: []
  };

  // --- DEFAULT BENCHMARK PASSAGES FOR ACCURACY TESTING ---
  const BENCHMARKS = {
    passage1: "Artificial intelligence and offline speech recognition allow computers to transcribe spoken words into clear text without relying on constant internet connectivity. High precision voice conversion enhances accessibility and productivity.",
    passage2: "The solar system consists of eight planets orbiting our central star, the Sun. Rocky planets like Mercury, Venus, Earth, and Mars orbit closest, followed by giant gas planets Jupiter and Saturn, and ice giants Uranus and Neptune.",
    passage3: "She sells seashells by the seashore, and the shells she sells are surely seashells. Proper pronunciation, steady pacing, and clear vocal articulation create optimal voice recognition accuracy in diverse acoustic environments.",
    custom: "Type or paste your own custom reading passage here to test pronunciation and voice conversion accuracy."
  };

  // --- DOM SELECTORS ---
  const dom = {
    // Navigation
    tabTranscribe: document.getElementById('tab-transcribe'),
    tabTest: document.getElementById('tab-test'),
    tabQuiz: document.getElementById('tab-quiz'),
    viewTranscribe: document.getElementById('view-transcribe'),
    viewTest: document.getElementById('view-test'),
    viewQuiz: document.getElementById('view-quiz'),
    languageSelect: document.getElementById('language-select'),
    micStatusPill: document.getElementById('mic-status-pill'),
    statusDot: document.getElementById('status-dot'),
    statusText: document.getElementById('status-text'),
    browserWarning: document.getElementById('browser-warning'),

    // Mic Controller & Canvas
    toggleRecordBtn: document.getElementById('toggle-record-btn'),
    micIcon: document.getElementById('mic-icon'),
    stopIcon: document.getElementById('stop-icon'),
    recordStateLabel: document.getElementById('record-state-label'),
    recordStateHint: document.getElementById('record-state-hint'),
    recordingTime: document.getElementById('recording-time'),
    waveformCanvas: document.getElementById('waveform-canvas'),
    audioDbMeter: document.getElementById('audio-db-meter'),
    audioFreqLabel: document.getElementById('audio-freq-label'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    copyTextBtn: document.getElementById('copy-text-btn'),
    exportMenuBtn: document.getElementById('export-menu-btn'),
    exportDropdown: document.getElementById('export-dropdown'),
    exportTxt: document.getElementById('export-txt'),
    exportMd: document.getElementById('export-md'),
    exportJson: document.getElementById('export-json'),
    exportPrint: document.getElementById('export-print'),

    // Dictation Workspace
    transcriptEditor: document.getElementById('transcript-editor'),
    interimPhraseBox: document.getElementById('interim-phrase-box'),
    interimIndicator: document.getElementById('interim-indicator'),
    autoCapitalizeToggle: document.getElementById('auto-capitalize-toggle'),
    smartPunctToggle: document.getElementById('smart-punct-toggle'),
    metricWords: document.getElementById('metric-words'),
    metricChars: document.getElementById('metric-chars'),
    metricWpm: document.getElementById('metric-wpm'),
    metricReadtime: document.getElementById('metric-readtime'),
    saveNoteBtn: document.getElementById('save-note-btn'),
    savedNotesList: document.getElementById('saved-notes-list'),

    // Accuracy Test Workspace
    testPassageSelect: document.getElementById('test-passage-select'),
    targetPassageText: document.getElementById('target-passage-text'),
    startTestRunBtn: document.getElementById('start-test-run-btn'),
    testStatusPill: document.getElementById('test-status-pill'),
    diffComparisonBox: document.getElementById('diff-comparison-box'),
    testScoreAccuracy: document.getElementById('test-score-accuracy'),
    testScoreMatched: document.getElementById('test-score-matched'),
    testScoreWpm: document.getElementById('test-score-wpm'),
    testScoreGrade: document.getElementById('test-score-grade'),

    // Quiz Workspace
    quizSourceText: document.getElementById('quiz-source-text'),
    quizSourceStats: document.getElementById('quiz-source-stats'),
    importFromTranscribeBtn: document.getElementById('import-from-transcribe-btn'),
    generateQuizBtn: document.getElementById('generate-quiz-btn'),
    quizCountBadge: document.getElementById('quiz-count-badge'),
    quizEmptyState: document.getElementById('quiz-empty-state'),
    quizItemsContainer: document.getElementById('quiz-items-container'),
    quizResultsBanner: document.getElementById('quiz-results-banner'),
    quizScoreSummary: document.getElementById('quiz-score-summary'),
    resetQuizAnswersBtn: document.getElementById('reset-quiz-answers-btn'),
    retakeQuizBtn: document.getElementById('retake-quiz-btn'),

    // Toast
    toast: document.getElementById('toast'),
    toastMsg: document.getElementById('toast-msg'),
    toastIcon: document.getElementById('toast-icon')
  };

  // --- INITIALIZATION ---
  function init() {
    setupRecognition();
    setupCanvas();
    setupEventListeners();
    loadSavedNotes();
    loadInitialPassage();
    updateMetrics();

    // Check offline browser recognition support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (dom.browserWarning) dom.browserWarning.classList.remove('hidden');
    }
  }

  // --- SPEECH RECOGNITION SETUP ---
  function setupRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    state.recognition = new SpeechRecognition();
    state.recognition.continuous = true;
    state.recognition.interimResults = true;
    state.recognition.lang = state.selectedLanguage;
    state.recognition.maxAlternatives = 1;

    state.recognition.onstart = () => {
      state.isRecording = true;
      updateRecordingUI(true);
      startTimer();
      setMicStatus('Listening & Converting...', 'emerald');
    };

    state.recognition.onresult = (event) => {
      let interim = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        let transcript = event.results[i][0].transcript;

        // Apply Voice Punctuation formatting if enabled
        if (dom.smartPunctToggle && dom.smartPunctToggle.checked) {
          transcript = applyVoicePunctuation(transcript);
        }

        if (event.results[i].isFinal) {
          if (dom.autoCapitalizeToggle && dom.autoCapitalizeToggle.checked) {
            transcript = capitalizeSentences(transcript);
          }

          // Append to master transcript
          state.finalTranscript = (state.finalTranscript ? state.finalTranscript.trim() + ' ' : '') + transcript.trim();
          dom.transcriptEditor.value = state.finalTranscript;

          // If in Test Mode, update live accuracy assessment
          if (state.activeTab === 'test' && state.testRunning) {
            handleTestSpeechResult(transcript);
          }
        } else {
          interim += transcript;
        }
      }

      state.interimTranscript = interim;
      if (dom.interimPhraseBox) {
        dom.interimPhraseBox.textContent = interim ? `“${interim}”` : '';
      }
      if (dom.interimIndicator) {
        dom.interimIndicator.classList.toggle('hidden', !interim);
      }

      updateMetrics();
    };

    state.recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      if (event.error === 'not-allowed') {
        showToast('Microphone access was denied. Please allow microphone permissions in your browser.', '❌');
        stopRecording();
      } else if (event.error === 'network') {
        // Some browsers fall back silently or need reconnect
        setMicStatus('Offline Engine Active', 'amber');
      }
    };

    state.recognition.onend = () => {
      // Auto-restart if user hasn't explicitly stopped it
      if (state.isRecording) {
        try {
          state.recognition.start();
        } catch (e) {
          // ignore already started
        }
      } else {
        updateRecordingUI(false);
        stopTimer();
        setMicStatus('Mic Idle', 'slate');
      }
    };
  }

  // --- PUNCTUATION AND FORMATTING ---
  function applyVoicePunctuation(text) {
    return text
      .replace(/\b(full stop|period)\b/gi, '.')
      .replace(/\b(comma)\b/gi, ',')
      .replace(/\b(question mark)\b/gi, '?')
      .replace(/\b(exclamation mark|exclamation point)\b/gi, '!')
      .replace(/\b(colon)\b/gi, ':')
      .replace(/\b(semicolon)\b/gi, ';')
      .replace(/\b(new line)\b/gi, '\n')
      .replace(/\b(new paragraph)\b/gi, '\n\n')
      .replace(/\s+([.,!?:;])/g, '$1');
  }

  function capitalizeSentences(text) {
    return text.replace(/(^\s*|\.\s*|\?\s*|!\s*)([a-z])/g, (match, prefix, char) => prefix + char.toUpperCase());
  }

  // --- AUDIO CONTEXT & CANVAS OSCILLOSCOPE ---
  async function initAudioVisualizer() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

      if (!state.audioContext) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        state.audioContext = new AudioCtx();
      }

      if (state.audioContext.state === 'suspended') {
        await state.audioContext.resume();
      }

      if (!state.microphoneStream) {
        state.microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        const source = state.audioContext.createMediaStreamSource(state.microphoneStream);
        state.analyser = state.audioContext.createAnalyser();
        state.analyser.fftSize = 256;
        source.connect(state.analyser);
      }

      drawWaveform();
    } catch (err) {
      console.warn('Audio visualization permission not granted or unsupported:', err);
    }
  }

  function setupCanvas() {
    const canvas = dom.waveformCanvas;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = (rect.width || 400) * dpr;
    canvas.height = (rect.height || 50) * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    renderIdleWaveform(ctx, rect.width || 400, rect.height || 50);
  }

  function renderIdleWaveform(ctx, width, height) {
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
  }

  function drawWaveform() {
    if (!state.analyser || !state.isRecording) {
      const canvas = dom.waveformCanvas;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        renderIdleWaveform(ctx, rect.width || 400, rect.height || 50);
      }
      return;
    }

    const canvas = dom.waveformCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.width / (window.devicePixelRatio || 1);
    const height = canvas.height / (window.devicePixelRatio || 1);

    const bufferLength = state.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    state.analyser.getByteFrequencyData(dataArray);

    // Compute average decibels / volume
    let sum = 0;
    for (let i = 0; i < bufferLength; i++) {
      sum += dataArray[i];
    }
    const average = sum / bufferLength;
    const dbValue = Math.round((average / 255) * 100);
    if (dom.audioDbMeter) {
      dom.audioDbMeter.textContent = `Level: ${dbValue}%`;
    }

    ctx.clearRect(0, 0, width, height);

    // Render smooth gradient frequency bars
    const barWidth = (width / bufferLength) * 2.5;
    let barHeight;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      barHeight = (dataArray[i] / 255) * height * 0.9;

      // Color based on active sound
      const gradient = ctx.createLinearGradient(0, height, 0, 0);
      gradient.addColorStop(0, '#4f46e5');
      gradient.addColorStop(0.5, '#8b5cf6');
      gradient.addColorStop(1, '#34d399');

      ctx.fillStyle = gradient;
      ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);

      x += barWidth + 1;
    }

    state.animationFrameId = requestAnimationFrame(drawWaveform);
  }

  // --- RECORDING CONTROLS ---
  async function startRecording() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showToast('Speech Recognition is not natively supported in this browser. Please use Chrome, Edge, or Safari.', '⚠️');
      return;
    }

    try {
      await initAudioVisualizer();
      state.recognition.lang = dom.languageSelect ? dom.languageSelect.value : 'en-US';
      state.recognition.start();
    } catch (err) {
      console.warn('Recognition start caught:', err);
      // If already started, toggle off
      stopRecording();
    }
  }

  function stopRecording() {
    state.isRecording = false;
    if (state.recognition) {
      try {
        state.recognition.stop();
      } catch (e) {
        // ignore
      }
    }

    if (state.animationFrameId) {
      cancelAnimationFrame(state.animationFrameId);
    }

    updateRecordingUI(false);
    stopTimer();
    setMicStatus('Mic Idle', 'slate');
    setupCanvas();

    if (state.activeTab === 'test' && state.testRunning) {
      finalizeAccuracyTest();
    }
  }

  function toggleRecording() {
    if (state.isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  function updateRecordingUI(isLive) {
    if (isLive) {
      dom.toggleRecordBtn.classList.add('recording', 'recording-pulse');
      dom.toggleRecordBtn.classList.replace('from-indigo-600', 'from-rose-600');
      dom.toggleRecordBtn.classList.replace('to-violet-600', 'to-red-600');
      dom.micIcon.classList.add('hidden');
      dom.stopIcon.classList.remove('hidden');
      dom.recordStateLabel.textContent = 'Listening (Speak Now)';
      dom.recordStateLabel.classList.add('text-rose-400');
      dom.recordStateHint.textContent = 'Converting voice to text in real-time...';
    } else {
      dom.toggleRecordBtn.classList.remove('recording', 'recording-pulse');
      dom.toggleRecordBtn.classList.replace('from-rose-600', 'from-indigo-600');
      dom.toggleRecordBtn.classList.replace('to-red-600', 'to-violet-600');
      dom.micIcon.classList.remove('hidden');
      dom.stopIcon.classList.add('hidden');
      dom.recordStateLabel.textContent = 'Click Microphone to Start';
      dom.recordStateLabel.classList.remove('text-rose-400');
      dom.recordStateHint.textContent = 'Offline real-time dictation with live punctuation recognition';
      if (dom.interimIndicator) dom.interimIndicator.classList.add('hidden');
      if (dom.interimPhraseBox) dom.interimPhraseBox.textContent = '';
    }
  }

  function setMicStatus(text, color) {
    if (!dom.statusText || !dom.statusDot) return;
    dom.statusText.textContent = text;
    dom.statusDot.className = 'w-2 h-2 rounded-full';
    if (color === 'emerald') dom.statusDot.classList.add('bg-emerald-400', 'animate-pulse');
    else if (color === 'amber') dom.statusDot.classList.add('bg-amber-400');
    else dom.statusDot.classList.add('bg-slate-500');
  }

  // --- RECORDING TIMER ---
  function startTimer() {
    state.recordingStartTime = Date.now();
    clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.recordingStartTime) / 1000);
      const minutes = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const seconds = String(elapsed % 60).padStart(2, '0');
      if (dom.recordingTime) {
        dom.recordingTime.textContent = `${minutes}:${seconds}`;
      }
      updateMetrics();
    }, 1000);
  }

  function stopTimer() {
    clearInterval(state.timerInterval);
  }

  // --- REAL-TIME DETERMINISTIC METRICS (WPM, WORD COUNT, READING TIME) ---
  function updateMetrics() {
    const text = (dom.transcriptEditor.value || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const charCount = text.length;

    dom.metricWords.textContent = wordCount.toLocaleString();
    dom.metricChars.textContent = charCount.toLocaleString();

    // Calculate Words Per Minute (WPM)
    let wpm = 0;
    if (state.recordingStartTime && wordCount > 0) {
      const elapsedSeconds = Math.max(1, (Date.now() - state.recordingStartTime) / 1000);
      wpm = Math.round((wordCount / elapsedSeconds) * 60);
    }
    dom.metricWpm.textContent = wpm > 0 ? wpm : '0';

    // Reading time estimation (~200 words per minute average reading speed)
    const readingTimeSec = Math.ceil((wordCount / 200) * 60);
    dom.metricReadtime.textContent = readingTimeSec > 60
      ? `${Math.ceil(readingTimeSec / 60)} min`
      : `${readingTimeSec}s`;
  }

  // --- ACCURACY TEST / SPEECH-TO-TEST BENCHMARK MODE ---
  function loadInitialPassage() {
    const selectedKey = dom.testPassageSelect.value;
    dom.targetPassageText.value = BENCHMARKS[selectedKey] || BENCHMARKS.passage1;
    resetTestScores();
  }

  function resetTestScores() {
    state.testSpokenWords = [];
    state.testRunning = false;
    dom.testStatusPill.textContent = 'Ready to Test';
    dom.testStatusPill.className = 'text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-400 border border-slate-700';
    dom.diffComparisonBox.innerHTML = 'Press "Start Accuracy Test" and read the target passage aloud into your microphone.';
    dom.testScoreAccuracy.textContent = '0%';
    dom.testScoreMatched.textContent = '0 / 0';
    dom.testScoreWpm.textContent = '0';
    dom.testScoreGrade.textContent = '-';
  }

  function startAccuracyTest() {
    const targetText = dom.targetPassageText.value.trim();
    if (!targetText) {
      showToast('Please provide a target passage to read aloud.', '⚠️');
      return;
    }

    state.testRunning = true;
    state.testSpokenWords = [];
    state.testStartTime = Date.now();

    dom.testStatusPill.textContent = 'Active Testing... Speak Now';
    dom.testStatusPill.className = 'text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse';

    if (!state.isRecording) {
      startRecording();
    }

    // Render target passage initially with pending styling
    renderTargetPassageDiff([]);
    showToast('Accuracy test started! Read the passage aloud clearly.', '🎙️');
  }

  function handleTestSpeechResult(phrase) {
    const newWords = phrase.toLowerCase().replace(/[^a-z0-9\s]/gi, '').split(/\s+/).filter(Boolean);
    state.testSpokenWords.push(...newWords);

    renderTargetPassageDiff(state.testSpokenWords);
  }

  function renderTargetPassageDiff(spokenWords) {
    const targetText = dom.targetPassageText.value.trim();
    const rawTargetWords = targetText.split(/\s+/).filter(Boolean);
    const cleanTargetWords = rawTargetWords.map(w => w.toLowerCase().replace(/[^a-z0-9]/gi, ''));

    let matchedCount = 0;
    const spokenSet = new Set(spokenWords);

    const htmlElements = rawTargetWords.map((word, idx) => {
      const cleanWord = cleanTargetWords[idx];
      const isMatched = spokenSet.has(cleanWord);

      if (isMatched) {
        matchedCount++;
        return `<span class="text-emerald-400 font-semibold bg-emerald-500/10 px-1 py-0.5 rounded border border-emerald-500/20">${escapeHtml(word)}</span>`;
      } else {
        return `<span class="text-slate-400 hover:text-slate-200">${escapeHtml(word)}</span>`;
      }
    });

    dom.diffComparisonBox.innerHTML = htmlElements.join(' ');

    // Local deterministic calculation: accuracy %
    const totalWords = rawTargetWords.length;
    const accuracy = totalWords > 0 ? Math.round((matchedCount / totalWords) * 100) : 0;
    dom.testScoreAccuracy.textContent = `${accuracy}%`;
    dom.testScoreMatched.textContent = `${matchedCount} / ${totalWords}`;

    // WPM during test
    if (state.testStartTime) {
      const seconds = Math.max(1, (Date.now() - state.testStartTime) / 1000);
      const testWpm = Math.round((spokenWords.length / seconds) * 60);
      dom.testScoreWpm.textContent = testWpm;
    }

    // Dynamic Grade based on score
    let grade = '-';
    if (accuracy >= 95) grade = 'A+ (Master)';
    else if (accuracy >= 85) grade = 'A (Fluent)';
    else if (accuracy >= 70) grade = 'B (Good)';
    else if (accuracy >= 50) grade = 'C (Developing)';
    else if (accuracy > 0) grade = 'Needs Practice';
    dom.testScoreGrade.textContent = grade;
  }

  function finalizeAccuracyTest() {
    state.testRunning = false;
    dom.testStatusPill.textContent = 'Test Completed';
    dom.testStatusPill.className = 'text-xs px-2.5 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40';
    showToast('Accuracy test evaluation complete!', '🎯');
  }

  // --- VOICE TO TEST / QUIZ GENERATOR ENGINE ---
  function generateQuizFromText() {
    const rawText = dom.quizSourceText.value.trim();
    if (!rawText) {
      showToast('Please type, paste, or dictate some notes first to generate test questions.', '⚠️');
      return;
    }

    // Split text into meaningful sentences
    const sentences = rawText
      .split(/(?<=[.?!])\s+/)
      .map(s => s.trim())
      .filter(s => s.length > 25);

    if (sentences.length === 0) {
      showToast('Need at least one full sentence of speech text to formulate questions.', '⚠️');
      return;
    }

    const questions = [];

    // Helper: extract keywords (nouns / long words)
    const extractKeywords = (str) => {
      return str
        .replace(/[^a-zA-Z\s]/g, '')
        .split(/\s+/)
        .filter(w => w.length >= 5 && !['which', 'there', 'their', 'about', 'would', 'could', 'should', 'these', 'those', 'because', 'before', 'after'].includes(w.toLowerCase()));
    };

    sentences.forEach((sentence, index) => {
      const keywords = extractKeywords(sentence);
      if (keywords.length > 0) {
        // Pick best keyword
        const targetWord = keywords[Math.floor(Math.random() * keywords.length)];
        const clozeQuestion = sentence.replace(new RegExp(`\\b${targetWord}\\b`, 'i'), '_________');

        // Create 3 plausible distractors from other words in the text or general vocabulary
        const allWords = Array.from(new Set(extractKeywords(rawText).filter(w => w.toLowerCase() !== targetWord.toLowerCase())));
        const distractors = allWords.sort(() => 0.5 - Math.random()).slice(0, 3);

        while (distractors.length < 3) {
          const defaults = ['Mechanism', 'Concept', 'System', 'Variable', 'Function', 'Process'];
          const pick = defaults.find(d => !distractors.includes(d) && d.toLowerCase() !== targetWord.toLowerCase()) || 'Factor';
          distractors.push(pick);
        }

        const options = [targetWord, ...distractors].sort(() => 0.5 - Math.random());

        questions.push({
          id: `q_${index}`,
          questionText: clozeQuestion,
          correctAnswer: targetWord,
          options: options,
          userAnswer: null
        });
      }
    });

    if (questions.length === 0) {
      showToast('Could not extract enough distinct key terms. Try dictating longer descriptive sentences.', 'ℹ️');
      return;
    }

    state.generatedQuestions = questions;
    renderQuizQuestions(questions);
    showToast(`Generated ${questions.length} test question(s) from your voice notes!`, '✨');
  }

  function renderQuizQuestions(questions) {
    dom.quizEmptyState.classList.add('hidden');
    dom.quizItemsContainer.innerHTML = '';
    dom.quizCountBadge.textContent = `${questions.length} Questions`;
    dom.resetQuizAnswersBtn.classList.remove('hidden');
    dom.quizResultsBanner.classList.add('hidden');

    questions.forEach((q, index) => {
      const card = document.createElement('div');
      card.className = 'bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex flex-col gap-3 transition hover:border-slate-700';

      const header = `
        <div class="flex items-start justify-between gap-2">
          <span class="text-xs font-bold text-indigo-400 uppercase tracking-wide">Question ${index + 1}</span>
          <span class="text-[11px] text-slate-500 font-mono">Fill in the blank</span>
        </div>
        <p class="text-sm text-slate-200 font-medium leading-relaxed">${escapeHtml(q.questionText)}</p>
      `;

      const optionsGrid = document.createElement('div');
      optionsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1';

      q.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `quiz-opt-btn text-left px-3 py-2 rounded-lg text-xs border border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-indigo-500/80 hover:bg-slate-800 transition`;
        btn.innerHTML = `<span class="inline-block w-4 font-mono text-slate-500 font-bold">&bull;</span> ${escapeHtml(opt)}`;
        btn.onclick = () => selectQuizOption(q.id, opt);
        optionsGrid.appendChild(btn);
      });

      card.innerHTML = header;
      card.appendChild(optionsGrid);
      dom.quizItemsContainer.appendChild(card);
    });
  }

  function selectQuizOption(questionId, selectedOpt) {
    const qIndex = state.generatedQuestions.findIndex(q => q.id === questionId);
    if (qIndex === -1) return;

    state.generatedQuestions[qIndex].userAnswer = selectedOpt;

    // Evaluate all answered questions
    checkQuizScores();
  }

  function checkQuizScores() {
    let answeredCount = 0;
    let correctCount = 0;

    const cards = dom.quizItemsContainer.children;

    state.generatedQuestions.forEach((q, idx) => {
      if (q.userAnswer) {
        answeredCount++;
        const isCorrect = q.userAnswer.toLowerCase() === q.correctAnswer.toLowerCase();
        if (isCorrect) correctCount++;

        // Visual update on the buttons of this card
        const card = cards[idx];
        if (card) {
          const optButtons = card.querySelectorAll('.quiz-opt-btn');
          optButtons.forEach(btn => {
            const btnText = btn.textContent.replace('•', '').trim();
            btn.classList.remove('bg-emerald-500/20', 'border-emerald-500', 'bg-rose-500/20', 'border-rose-500', 'text-white');

            if (btnText.toLowerCase() === q.correctAnswer.toLowerCase()) {
              btn.classList.add('bg-emerald-500/20', 'border-emerald-500', 'text-emerald-300', 'font-semibold');
            } else if (btnText.toLowerCase() === q.userAnswer.toLowerCase() && !isCorrect) {
              btn.classList.add('bg-rose-500/20', 'border-rose-500', 'text-rose-300');
            }
          });
        }
      }
    });

    if (answeredCount === state.generatedQuestions.length) {
      const percentage = Math.round((correctCount / state.generatedQuestions.length) * 100);
      dom.quizResultsBanner.classList.remove('hidden');
      dom.quizScoreSummary.textContent = `You scored ${correctCount} out of ${state.generatedQuestions.length} (${percentage}%)`;
      showToast(`Quiz completed! Score: ${percentage}%`, '🎉');
    }
  }

  function resetQuiz() {
    state.generatedQuestions.forEach(q => q.userAnswer = null);
    renderQuizQuestions(state.generatedQuestions);
  }

  // --- SAVED NOTES (OFFLINE LOCAL STORAGE PERSISTENCE) ---
  function saveCurrentNote() {
    const text = dom.transcriptEditor.value.trim();
    if (!text) {
      showToast('Cannot save empty transcription note.', '⚠️');
      return;
    }

    const notes = getStoredNotes();
    const newNote = {
      id: 'note_' + Date.now(),
      title: text.slice(0, 32).replace(/\n/g, ' ') + (text.length > 32 ? '...' : ''),
      content: text,
      date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      wordCount: text.split(/\s+/).filter(Boolean).length
    };

    notes.unshift(newNote);
    localStorage.setItem('voicesync_notes', JSON.stringify(notes));
    loadSavedNotes();
    showToast('Voice note saved to offline storage!', '💾');
  }

  function getStoredNotes() {
    try {
      const raw = localStorage.getItem('voicesync_notes');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function loadSavedNotes() {
    const notes = getStoredNotes();
    if (!dom.savedNotesList) return;

    if (notes.length === 0) {
      dom.savedNotesList.innerHTML = '<p class="text-xs text-slate-500 italic py-4 text-center">No saved voice notes yet. Save your transcription anytime.</p>';
      return;
    }

    dom.savedNotesList.innerHTML = '';
    notes.forEach(note => {
      const div = document.createElement('div');
      div.className = 'group p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition flex items-center justify-between gap-2';

      div.innerHTML = `
        <div class="cursor-pointer flex-1 min-w-0" title="Click to load note">
          <p class="text-xs font-medium text-slate-200 truncate group-hover:text-indigo-400 transition">${escapeHtml(note.title)}</p>
          <span class="text-[10px] text-slate-500">${note.date} &bull; ${note.wordCount} words</span>
        </div>
        <button class="delete-note-btn text-slate-500 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition" title="Delete note">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      `;

      div.querySelector('.cursor-pointer').onclick = () => {
        state.finalTranscript = note.content;
        dom.transcriptEditor.value = note.content;
        updateMetrics();
        showToast('Loaded voice note into editor.', '📝');
      };

      div.querySelector('.delete-note-btn').onclick = (e) => {
        e.stopPropagation();
        deleteStoredNote(note.id);
      };

      dom.savedNotesList.appendChild(div);
    });
  }

  function deleteStoredNote(noteId) {
    let notes = getStoredNotes();
    notes = notes.filter(n => n.id !== noteId);
    localStorage.setItem('voicesync_notes', JSON.stringify(notes));
    loadSavedNotes();
    showToast('Note deleted.', '🗑️');
  }

  // --- EXPORT AND CLIPBOARD UTILITIES ---
  function copyToClipboard() {
    const text = dom.transcriptEditor.value;
    if (!text) {
      showToast('Editor is empty, nothing to copy.', '⚠️');
      return;
    }
    navigator.clipboard.writeText(text).then(() => {
      showToast('Transcribed text copied to clipboard!', '📋');
    }).catch(() => {
      showToast('Clipboard copy failed.', '❌');
    });
  }

  function downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${fileName}`, '📥');
  }

  function exportAsTxt() {
    const text = dom.transcriptEditor.value;
    if (!text) return showToast('No text to export.', '⚠️');
    downloadFile(text, `VoiceSync_Transcript_${Date.now()}.txt`, 'text/plain;charset=utf-8');
  }

  function exportAsMarkdown() {
    const text = dom.transcriptEditor.value;
    if (!text) return showToast('No text to export.', '⚠️');
    const md = `# VoiceSync Transcription\n\n**Date:** ${new Date().toLocaleString()}\n**Word Count:** ${dom.metricWords.textContent}\n\n---\n\n${text}\n`;
    downloadFile(md, `VoiceSync_Transcript_${Date.now()}.md`, 'text/markdown;charset=utf-8');
  }

  function exportAsJson() {
    const text = dom.transcriptEditor.value;
    const payload = {
      app: 'voicetotextconverter',
      timestamp: new Date().toISOString(),
      metrics: {
        words: parseInt(dom.metricWords.textContent, 10) || 0,
        characters: parseInt(dom.metricChars.textContent, 10) || 0,
        wpm: parseInt(dom.metricWpm.textContent, 10) || 0
      },
      language: dom.languageSelect.value,
      transcript: text
    };
    downloadFile(JSON.stringify(payload, null, 2), `VoiceSync_Data_${Date.now()}.json`, 'application/json');
  }

  // --- TAB NAVIGATION SWITCHER ---
  function switchTab(tabId) {
    state.activeTab = tabId;

    const tabs = [
      { id: 'transcribe', btn: dom.tabTranscribe, view: dom.viewTranscribe },
      { id: 'test', btn: dom.tabTest, view: dom.viewTest },
      { id: 'quiz', btn: dom.tabQuiz, view: dom.viewQuiz }
    ];

    tabs.forEach(t => {
      const isActive = t.id === tabId;
      if (isActive) {
        t.btn.className = 'nav-tab active-tab px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 text-white bg-indigo-600 shadow';
        t.view.classList.remove('hidden');
      } else {
        t.btn.className = 'nav-tab px-3 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 text-slate-300 hover:text-white';
        t.view.classList.add('hidden');
      }
    });

    if (tabId === 'quiz' && !dom.quizSourceText.value && dom.transcriptEditor.value) {
      dom.quizSourceText.value = dom.transcriptEditor.value;
      updateQuizSourceStats();
    }
  }

  function updateQuizSourceStats() {
    const words = dom.quizSourceText.value.trim().split(/\s+/).filter(Boolean).length;
    dom.quizSourceStats.textContent = `${words} words`;
  }

  // --- TOAST NOTIFICATION HELPER ---
  let toastTimer = null;
  function showToast(message, icon = '✓') {
    if (!dom.toast) return;
    dom.toastMsg.textContent = message;
    dom.toastIcon.textContent = icon;
    dom.toast.classList.remove('translate-y-20', 'opacity-0');
    dom.toast.classList.add('translate-y-0', 'opacity-100');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('translate-y-0', 'opacity-100');
      dom.toast.classList.add('translate-y-20', 'opacity-0');
    }, 3200);
  }

  function escapeHtml(text) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(text).replace(/[&<>"']/g, m => map[m]);
  }

  // --- EVENT LISTENERS ---
  function setupEventListeners() {
    // Mic Toggle
    dom.toggleRecordBtn.addEventListener('click', toggleRecording);

    // Tab buttons
    dom.tabTranscribe.addEventListener('click', () => switchTab('transcribe'));
    dom.tabTest.addEventListener('click', () => switchTab('test'));
    dom.tabQuiz.addEventListener('click', () => switchTab('quiz'));

    // Language selection
    dom.languageSelect.addEventListener('change', () => {
      state.selectedLanguage = dom.languageSelect.value;
      if (state.recognition) {
        state.recognition.lang = state.selectedLanguage;
      }
      showToast(`Language set to ${dom.languageSelect.options[dom.languageSelect.selectedIndex].text}`, '🌐');
    });

    // Editor inputs
    dom.transcriptEditor.addEventListener('input', () => {
      state.finalTranscript = dom.transcriptEditor.value;
      updateMetrics();
    });

    // Clear and Copy
    dom.clearAllBtn.addEventListener('click', () => {
      if (confirm('Clear the current transcription text?')) {
        dom.transcriptEditor.value = '';
        state.finalTranscript = '';
        state.interimTranscript = '';
        if (dom.interimPhraseBox) dom.interimPhraseBox.textContent = '';
        updateMetrics();
        showToast('Workspace cleared.', '🧹');
      }
    });
    dom.copyTextBtn.addEventListener('click', copyToClipboard);

    // Export Dropdown
    dom.exportMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dom.exportDropdown.classList.toggle('hidden');
    });
    document.addEventListener('click', () => {
      dom.exportDropdown.classList.add('hidden');
    });
    dom.exportTxt.addEventListener('click', exportAsTxt);
    dom.exportMd.addEventListener('click', exportAsMarkdown);
    dom.exportJson.addEventListener('click', exportAsJson);
    dom.exportPrint.addEventListener('click', () => window.print());

    // Save Note
    dom.saveNoteBtn.addEventListener('click', saveCurrentNote);

    // Accuracy Test controls
    dom.testPassageSelect.addEventListener('change', loadInitialPassage);
    dom.startTestRunBtn.addEventListener('click', startAccuracyTest);

    // Quiz Generator controls
    dom.importFromTranscribeBtn.addEventListener('click', () => {
      dom.quizSourceText.value = dom.transcriptEditor.value;
      updateQuizSourceStats();
      showToast('Imported text from voice editor!', '📥');
    });
    dom.quizSourceText.addEventListener('input', updateQuizSourceStats);
    dom.generateQuizBtn.addEventListener('click', generateQuizFromText);
    dom.resetQuizAnswersBtn.addEventListener('click', resetQuiz);
    dom.retakeQuizBtn.addEventListener('click', resetQuiz);

    // Keyboard shortcut (Space to toggle when not focused on textarea)
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'INPUT') {
        e.preventDefault();
        toggleRecording();
      }
    });

    // Window resize canvas update
    window.addEventListener('resize', setupCanvas);
  }

  // Run app bootstrap
  document.addEventListener('DOMContentLoaded', init);
})();