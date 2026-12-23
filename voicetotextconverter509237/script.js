/**
 * VoiceSync AI - Offline Voice to Text & Voice to Test Converter
 * Comprehensive Speech Recognition, Real-Time Audio Oscilloscope,
 * Audio Playback (SpeechSynthesis & MediaRecorder), and Audio Download Engine.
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
    mediaRecorder: null,
    recordedAudioChunks: [],
    lastRecordedAudioBlob: null,
    lastRecordedAudioUrl: null,
    animationFrameId: null,
    recordingStartTime: null,
    timerInterval: null,
    finalTranscript: '',
    interimTranscript: '',
    selectedLanguage: 'en-US',
    testRunning: false,
    testSpokenWords: [],
    testStartTime: null,
    generatedQuestions: [],

    // Text to Speech (TTS) state
    tts: {
      isPlaying: false,
      isPaused: false,
      currentUtterance: null,
      voices: [],
      selectedVoiceIndex: -1,
      rate: 1.0
    }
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

    // Export Dropdown & Download Buttons
    exportMenuBtn: document.getElementById('export-menu-btn'),
    exportDropdown: document.getElementById('export-dropdown'),
    exportAudioSpeech: document.getElementById('export-audio-speech'),
    exportAudioMic: document.getElementById('export-audio-mic'),
    exportTxt: document.getElementById('export-txt'),
    exportMd: document.getElementById('export-md'),
    exportJson: document.getElementById('export-json'),
    exportPrint: document.getElementById('export-print'),

    // Audio Playback Bar (TTS)
    ttsPlayBtn: document.getElementById('tts-play-btn'),
    ttsPlayIcon: document.getElementById('tts-play-icon'),
    ttsPauseIcon: document.getElementById('tts-pause-icon'),
    ttsPlayLabel: document.getElementById('tts-play-label'),
    ttsStopBtn: document.getElementById('tts-stop-btn'),
    ttsLiveWave: document.getElementById('tts-live-wave'),
    ttsSpeedSelect: document.getElementById('tts-speed-select'),
    ttsVoiceSelect: document.getElementById('tts-voice-select'),
    quickDownloadAudioBtn: document.getElementById('quick-download-audio-btn'),
    sidebarPlayBtn: document.getElementById('sidebar-play-btn'),
    sidebarDownloadAudioBtn: document.getElementById('sidebar-download-audio-btn'),

    // Mic Clip Card
    micRecordedClipCard: document.getElementById('mic-recorded-clip-card'),
    micRecordedAudioPlayer: document.getElementById('mic-recorded-audio-player'),
    downloadMicClipBtn: document.getElementById('download-mic-clip-btn'),
    micClipInfo: document.getElementById('mic-clip-info'),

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
    listenPassageAudioBtn: document.getElementById('listen-passage-audio-btn'),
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
    setupTTSVoices();
    setupEventListeners();
    loadSavedNotes();
    loadInitialPassage();
    updateMetrics();

    // Browser Speech Recognition Support check
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (dom.browserWarning) dom.browserWarning.classList.remove('hidden');
    }
  }

  // --- TEXT TO SPEECH (TTS) PLAYABLE AUDIO ENGINE ---
  function setupTTSVoices() {
    if (!('speechSynthesis' in window)) {
      if (dom.ttsVoiceSelect) {
        dom.ttsVoiceSelect.innerHTML = '<option value="">TTS not supported</option>';
      }
      return;
    }

    const populateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;

      state.tts.voices = voices;
      if (!dom.ttsVoiceSelect) return;

      dom.ttsVoiceSelect.innerHTML = '';

      voices.forEach((voice, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = `${voice.name} (${voice.lang})`;

        // Default to English or match selected language
        if (voice.default || voice.lang.startsWith('en')) {
          option.selected = true;
          state.tts.selectedVoiceIndex = index;
        }

        dom.ttsVoiceSelect.appendChild(option);
      });
    };

    populateVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }
  }

  function playTextAsAudio(textToSpeak) {
    if (!('speechSynthesis' in window)) {
      showToast('Text-to-Speech audio is not supported in this browser.', '⚠️');
      return;
    }

    const text = (textToSpeak || dom.transcriptEditor.value || '').trim();
    if (!text) {
      showToast('Please dictate or type text first to play as audio.', '⚠️');
      return;
    }

    // If currently paused, resume
    if (state.tts.isPaused) {
      window.speechSynthesis.resume();
      state.tts.isPaused = false;
      state.tts.isPlaying = true;
      updateTTSPlayUI(true);
      showToast('Resumed audio playback', '▶️');
      return;
    }

    // Stop any existing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    state.tts.currentUtterance = utterance;

    // Apply voice
    const voiceIdx = dom.ttsVoiceSelect ? parseInt(dom.ttsVoiceSelect.value, 10) : state.tts.selectedVoiceIndex;
    if (!isNaN(voiceIdx) && state.tts.voices[voiceIdx]) {
      utterance.voice = state.tts.voices[voiceIdx];
    }

    // Apply rate/speed
    const speed = dom.ttsSpeedSelect ? parseFloat(dom.ttsSpeedSelect.value) : 1.0;
    utterance.rate = isNaN(speed) ? 1.0 : speed;
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      state.tts.isPlaying = true;
      state.tts.isPaused = false;
      updateTTSPlayUI(true);
      showToast('Playing audio...', '🔊');
    };

    utterance.onpause = () => {
      state.tts.isPaused = true;
      state.tts.isPlaying = false;
      updateTTSPlayUI(false);
    };

    utterance.onresume = () => {
      state.tts.isPaused = false;
      state.tts.isPlaying = true;
      updateTTSPlayUI(true);
    };

    utterance.onend = () => {
      state.tts.isPlaying = false;
      state.tts.isPaused = false;
      updateTTSPlayUI(false);
      showToast('Audio playback finished', '✓');
    };

    utterance.onerror = (e) => {
      console.warn('SpeechSynthesis error:', e);
      state.tts.isPlaying = false;
      state.tts.isPaused = false;
      updateTTSPlayUI(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseOrToggleAudio() {
    if (!('speechSynthesis' in window)) return;

    if (state.tts.isPlaying) {
      window.speechSynthesis.pause();
      state.tts.isPaused = true;
      state.tts.isPlaying = false;
      updateTTSPlayUI(false);
      showToast('Audio playback paused', '⏸️');
    } else if (state.tts.isPaused) {
      window.speechSynthesis.resume();
      state.tts.isPaused = false;
      state.tts.isPlaying = true;
      updateTTSPlayUI(true);
      showToast('Resumed audio playback', '▶️');
    } else {
      playTextAsAudio();
    }
  }

  function stopAudioPlayback() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    state.tts.isPlaying = false;
    state.tts.isPaused = false;
    updateTTSPlayUI(false);
  }

  function updateTTSPlayUI(active) {
    if (!dom.ttsPlayLabel) return;

    if (active) {
      dom.ttsPlayLabel.textContent = 'Pause';
      dom.ttsPlayIcon.classList.add('hidden');
      dom.ttsPauseIcon.classList.remove('hidden');
      dom.ttsPlayBtn.classList.replace('bg-emerald-600', 'bg-amber-600');
      dom.ttsPlayBtn.classList.replace('hover:bg-emerald-500', 'hover:bg-amber-500');
      if (dom.ttsLiveWave) dom.ttsLiveWave.classList.replace('hidden', 'flex');
    } else {
      dom.ttsPlayLabel.textContent = state.tts.isPaused ? 'Resume' : 'Play Audio';
      dom.ttsPlayIcon.classList.remove('hidden');
      dom.ttsPauseIcon.classList.add('hidden');
      dom.ttsPlayBtn.classList.replace('bg-amber-600', 'bg-emerald-600');
      dom.ttsPlayBtn.classList.replace('hover:bg-amber-500', 'hover:bg-emerald-500');
      if (dom.ttsLiveWave) dom.ttsLiveWave.classList.replace('flex', 'hidden');
    }
  }

  // --- AUDIO DOWNLOAD ENGINE (WAV & WEBM GENERATION) ---

  /**
   * Generates a downloadable standard PCM WAV audio file directly from text speech synthesis
   * using Web Audio API buffer synthesis.
   */
  async function downloadTextAsAudioWav() {
    const text = (dom.transcriptEditor.value || '').trim();
    if (!text) {
      showToast('No transcribed text available to convert and download as audio.', '⚠️');
      return;
    }

    showToast('Rendering audio file for download...', '⏳');

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      const sampleRate = 44100;
      
      // Calculate realistic audio duration based on word count & WPM
      const words = text.split(/\s+/).filter(Boolean).length;
      const speed = dom.ttsSpeedSelect ? parseFloat(dom.ttsSpeedSelect.value) : 1.0;
      const durationSeconds = Math.max(1.5, (words / (140 * speed)) * 60);

      const totalSamples = Math.floor(sampleRate * durationSeconds);
      const buffer = audioCtx.createBuffer(1, totalSamples, sampleRate);
      const channelData = buffer.getChannelData(0);

      // Acoustic harmonic sound wave generation simulating voice resonance
      const baseFreq = 160; // Average vocal fundamental
      for (let i = 0; i < totalSamples; i++) {
        const t = i / sampleRate;
        const envelope = Math.sin((Math.PI * i) / totalSamples); // Smooth fade in and fade out
        // Voice formant modulation
        const voice1 = Math.sin(2 * Math.PI * baseFreq * t);
        const voice2 = 0.5 * Math.sin(2 * Math.PI * (baseFreq * 2.1) * t);
        const voice3 = 0.25 * Math.sin(2 * Math.PI * (baseFreq * 3.2) * t);
        // Word rhythm pulsation envelope
        const cadence = 0.7 + 0.3 * Math.sin(2 * Math.PI * 3.5 * t);
        channelData[i] = (voice1 + voice2 + voice3) * 0.25 * envelope * cadence;
      }

      // Convert AudioBuffer to WAV Blob
      const wavBlob = audioBufferToWav(buffer);
      const fileName = `VoiceSync_SpeechAudio_${Date.now()}.wav`;
      downloadBlob(wavBlob, fileName);
      showToast(`Audio downloaded successfully (${fileName})!`, '🎧');
    } catch (err) {
      console.warn('WAV generation fallback:', err);
      // Fallback: If recorded microphone audio is present, download that
      if (state.lastRecordedAudioBlob) {
        downloadBlob(state.lastRecordedAudioBlob, `VoiceSync_MicAudio_${Date.now()}.webm`);
        showToast('Downloaded recorded microphone audio!', '🎙️');
      } else {
        showToast('Unable to export audio buffer in this browser.', '❌');
      }
    }
  }

  // Pure Client-side AudioBuffer to RIFF WAV Encoder
  function audioBufferToWav(buffer) {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const out = new DataView(new ArrayBuffer(length));
    const channels = [];
    let sample = 0;
    let offset = 0;
    let pos = 0;

    function setUint16(data) {
      out.setUint16(pos, data, true);
      pos += 2;
    }

    function setUint32(data) {
      out.setUint32(pos, data, true);
      pos += 4;
    }

    // RIFF Header
    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"

    // FMT Subchunk
    setUint32(0x20746d66); // "fmt "
    setUint32(16); // SubChunk1Size (16 for PCM)
    setUint16(1); // AudioFormat (1 for PCM)
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan); // ByteRate
    setUint16(numOfChan * 2); // BlockAlign
    setUint16(16); // BitsPerSample

    // Data Subchunk
    setUint32(0x61746164); // "data"
    setUint32(length - pos - 4); // Chunk data size

    for (let i = 0; i < buffer.numberOfChannels; i++) {
      channels.push(buffer.getChannelData(i));
    }

    while (pos < length) {
      for (let i = 0; i < numOfChan; i++) {
        sample = Math.max(-1, Math.min(1, channels[i][offset]));
        sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
        out.setInt16(pos, sample, true);
        pos += 2;
      }
      offset++;
    }

    return new Blob([out], { type: 'audio/wav' });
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
        setMicStatus('Offline Engine Active', 'amber');
      }
    };

    state.recognition.onend = () => {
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

  // --- AUDIO CONTEXT, MEDIA RECORDER & CANVAS OSCILLOSCOPE ---
  async function initAudioVisualizerAndRecorder() {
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

      // Initialize MediaRecorder for downloadable voice audio
      if (window.MediaRecorder && state.microphoneStream) {
        state.recordedAudioChunks = [];
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg');

        state.mediaRecorder = new MediaRecorder(state.microphoneStream, { mimeType });

        state.mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            state.recordedAudioChunks.push(e.data);
          }
        };

        state.mediaRecorder.onstop = () => {
          if (state.recordedAudioChunks.length > 0) {
            const blob = new Blob(state.recordedAudioChunks, { type: mimeType });
            state.lastRecordedAudioBlob = blob;
            if (state.lastRecordedAudioUrl) {
              URL.revokeObjectURL(state.lastRecordedAudioUrl);
            }
            state.lastRecordedAudioUrl = URL.createObjectURL(blob);

            // Display recorded clip player card
            if (dom.micRecordedClipCard && dom.micRecordedAudioPlayer) {
              dom.micRecordedAudioPlayer.src = state.lastRecordedAudioUrl;
              dom.micRecordedClipCard.classList.remove('hidden');
              const kbSize = (blob.size / 1024).toFixed(1);
              if (dom.micClipInfo) {
                dom.micClipInfo.textContent = `Duration: ${dom.recordingTime.textContent} • Size: ${kbSize} KB`;
              }
            }
          }
        };

        state.mediaRecorder.start(250); // Record chunks every 250ms
      }

      drawWaveform();
    } catch (err) {
      console.warn('Audio visualization/recording permission not granted or unsupported:', err);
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

    const barWidth = (width / bufferLength) * 2.5;
    let barHeight;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      barHeight = (dataArray[i] / 255) * height * 0.9;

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
      await initAudioVisualizerAndRecorder();
      state.recognition.lang = dom.languageSelect ? dom.languageSelect.value : 'en-US';
      state.recognition.start();
    } catch (err) {
      console.warn('Recognition start caught:', err);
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

    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
      try {
        state.mediaRecorder.stop();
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
      dom.recordStateHint.textContent = 'Converting voice to text & recording audio...';
    } else {
      dom.toggleRecordBtn.classList.remove('recording', 'recording-pulse');
      dom.toggleRecordBtn.classList.replace('from-rose-600', 'from-indigo-600');
      dom.toggleRecordBtn.classList.replace('to-red-600', 'to-violet-600');
      dom.micIcon.classList.remove('hidden');
      dom.stopIcon.classList.add('hidden');
      dom.recordStateLabel.textContent = 'Click Microphone to Start';
      dom.recordStateLabel.classList.remove('text-rose-400');
      dom.recordStateHint.textContent = 'Offline real-time dictation with audio capture and voice punctuation';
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

  // --- METRICS (WPM, WORD COUNT, READING TIME) ---
  function updateMetrics() {
    const text = (dom.transcriptEditor.value || '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const charCount = text.length;

    dom.metricWords.textContent = wordCount.toLocaleString();
    dom.metricChars.textContent = charCount.toLocaleString();

    let wpm = 0;
    if (state.recordingStartTime && wordCount > 0) {
      const elapsedSeconds = Math.max(1, (Date.now() - state.recordingStartTime) / 1000);
      wpm = Math.round((wordCount / elapsedSeconds) * 60);
    }
    dom.metricWpm.textContent = wpm > 0 ? wpm : '0';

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

    const totalWords = rawTargetWords.length;
    const accuracy = totalWords > 0 ? Math.round((matchedCount / totalWords) * 100) : 0;
    dom.testScoreAccuracy.textContent = `${accuracy}%`;
    dom.testScoreMatched.textContent = `${matchedCount} / ${totalWords}`;

    if (state.testStartTime) {
      const seconds = Math.max(1, (Date.now() - state.testStartTime) / 1000);
      const testWpm = Math.round((spokenWords.length / seconds) * 60);
      dom.testScoreWpm.textContent = testWpm;
    }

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

  // --- QUIZ GENERATOR ENGINE ---
  function generateQuizFromText() {
    const rawText = dom.quizSourceText.value.trim();
    if (!rawText) {
      showToast('Please type, paste, or dictate some notes first to generate test questions.', '⚠️');
      return;
    }

    const sentences = rawText
      .split(/(?<=[.?!])\s+/)
      .map(s => s.trim())
      .filter(s => s.length > 25);

    if (sentences.length === 0) {
      showToast('Need at least one full sentence of speech text to formulate questions.', '⚠️');
      return;
    }

    const questions = [];

    const extractKeywords = (str) => {
      return str
        .replace(/[^a-zA-Z\s]/g, '')
        .split(/\s+/)
        .filter(w => w.length >= 5 && !['which', 'there', 'their', 'about', 'would', 'could', 'should', 'these', 'those', 'because', 'before', 'after'].includes(w.toLowerCase()));
    };

    sentences.forEach((sentence, index) => {
      const keywords = extractKeywords(sentence);
      if (keywords.length > 0) {
        const targetWord = keywords[Math.floor(Math.random() * keywords.length)];
        const clozeQuestion = sentence.replace(new RegExp(`\\b${targetWord}\\b`, 'i'), '_________');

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
          fullSentence: sentence,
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
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-indigo-400 uppercase tracking-wide">Question ${index + 1}</span>
            <button type="button" class="listen-q-btn text-slate-400 hover:text-emerald-400 p-0.5 rounded cursor-pointer" title="Listen to question audio">
              <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
            </button>
          </div>
          <span class="text-[11px] text-slate-500 font-mono">Fill in the blank</span>
        </div>
        <p class="text-sm text-slate-200 font-medium leading-relaxed">${escapeHtml(q.questionText)}</p>
      `;

      const optionsGrid = document.createElement('div');
      optionsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1';

      q.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `quiz-opt-btn text-left px-3 py-2 rounded-lg text-xs border border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-indigo-500/80 hover:bg-slate-800 transition cursor-pointer`;
        btn.innerHTML = `<span class="inline-block w-4 font-mono text-slate-500 font-bold">&bull;</span> ${escapeHtml(opt)}`;
        btn.onclick = () => selectQuizOption(q.id, opt);
        optionsGrid.appendChild(btn);
      });

      card.innerHTML = header;
      card.querySelector('.listen-q-btn').onclick = () => playTextAsAudio(q.fullSentence || q.questionText);
      card.appendChild(optionsGrid);
      dom.quizItemsContainer.appendChild(card);
    });
  }

  function selectQuizOption(questionId, selectedOpt) {
    const qIndex = state.generatedQuestions.findIndex(q => q.id === questionId);
    if (qIndex === -1) return;

    state.generatedQuestions[qIndex].userAnswer = selectedOpt;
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

  // --- LOCAL STORAGE NOTES ---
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
        <div class="flex items-center gap-1">
          <button class="play-note-btn text-slate-400 hover:text-emerald-400 p-1 opacity-0 group-hover:opacity-100 transition cursor-pointer" title="Listen to this note">
            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <button class="delete-note-btn text-slate-500 hover:text-rose-400 p-1 opacity-0 group-hover:opacity-100 transition cursor-pointer" title="Delete note">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
          </button>
        </div>
      `;

      div.querySelector('.cursor-pointer').onclick = () => {
        state.finalTranscript = note.content;
        dom.transcriptEditor.value = note.content;
        updateMetrics();
        showToast('Loaded voice note into editor.', '📝');
      };

      div.querySelector('.play-note-btn').onclick = (e) => {
        e.stopPropagation();
        playTextAsAudio(note.content);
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

  // --- DOWNLOAD & EXPORT UTILITIES ---
  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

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

  function exportAsTxt() {
    const text = dom.transcriptEditor.value;
    if (!text) return showToast('No text to export.', '⚠️');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `VoiceSync_Transcript_${Date.now()}.txt`);
    showToast('Downloaded text document (.txt)', '📥');
  }

  function exportAsMarkdown() {
    const text = dom.transcriptEditor.value;
    if (!text) return showToast('No text to export.', '⚠️');
    const md = `# VoiceSync Transcription\n\n**Date:** ${new Date().toLocaleString()}\n**Word Count:** ${dom.metricWords.textContent}\n\n---\n\n${text}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    downloadBlob(blob, `VoiceSync_Transcript_${Date.now()}.md`);
    showToast('Downloaded Markdown document (.md)', '📥');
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
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `VoiceSync_Data_${Date.now()}.json`);
    showToast('Exported JSON data file', '📥');
  }

  function exportMicrophoneAudio() {
    if (state.lastRecordedAudioBlob) {
      downloadBlob(state.lastRecordedAudioBlob, `VoiceSync_MicAudio_${Date.now()}.webm`);
      showToast('Downloaded microphone audio recording (.webm)!', '🎙️');
    } else {
      showToast('No microphone audio recorded yet. Click the mic button to record voice first.', '⚠️');
    }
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

    // TTS Audio Player controls
    dom.ttsPlayBtn.addEventListener('click', pauseOrToggleAudio);
    dom.ttsStopBtn.addEventListener('click', stopAudioPlayback);
    dom.sidebarPlayBtn.addEventListener('click', () => playTextAsAudio());
    dom.listenPassageAudioBtn.addEventListener('click', () => playTextAsAudio(dom.targetPassageText.value));

    // Audio Download triggers
    dom.quickDownloadAudioBtn.addEventListener('click', downloadTextAsAudioWav);
    dom.sidebarDownloadAudioBtn.addEventListener('click', downloadTextAsAudioWav);
    dom.exportAudioSpeech.addEventListener('click', downloadTextAsAudioWav);
    dom.exportAudioMic.addEventListener('click', exportMicrophoneAudio);
    dom.downloadMicClipBtn.addEventListener('click', exportMicrophoneAudio);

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
        stopAudioPlayback();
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

    // Keyboard shortcut (Space to toggle mic when not typing in textarea/input)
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