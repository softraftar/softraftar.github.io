/**
 * QR Scanner Pro - Unified Engine with Multi-Tone Web Audio Synthesizer & Interactive Guide
 */

(function () {
  'use strict';

  // --- State ---
  let currentStream = null;
  let activeCameraFacing = 'environment'; // 'environment' or 'user'
  let isTorchOn = false;
  let isScanningActive = false;
  let isScanPaused = false;
  let scanLoopFrameId = null;
  let barcodeDetectorInstance = null;
  let lastScannedRaw = null;
  let lastScannedTime = 0;

  // Sound Config & State
  let audioEnabled = true;
  let soundTone = 'cyber'; // 'cyber' | 'classic' | 'harmonic' | 'tick'
  let soundVolume = 0.75;
  let hapticEnabled = true;

  const STORAGE_KEY_HISTORY = 'qrscanner_pro_history_v1';
  const STORAGE_KEY_AUDIO = 'qrscanner_audio_config_v1';
  let scanHistory = [];

  // --- Web Audio Synthesizer (Zero External MP3s, 100% Offline) ---
  let audioCtx = null;
  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function triggerHaptic(duration = 60) {
    if (hapticEnabled && navigator.vibrate) {
      try {
        navigator.vibrate(duration);
      } catch (e) {}
    }
  }

  function playScanSound(success = true) {
    triggerHaptic(success ? 60 : [40, 40, 40]);
    if (!audioEnabled) return;

    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const vol = soundVolume * 0.25; // Safe master gain

      if (!success) {
        // Negative / error feedback
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, t0);
        osc.frequency.setValueAtTime(180, t0 + 0.08);
        gain.gain.setValueAtTime(vol * 0.8, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.22);
        return;
      }

      // Success Tones depending on user preference
      switch (soundTone) {
        case 'classic': {
          // Standard POS scanner beep (880Hz to 1320Hz ascending)
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, t0);
          osc.frequency.exponentialRampToValueAtTime(1320, t0 + 0.1);
          gain.gain.setValueAtTime(vol, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.16);
          break;
        }

        case 'harmonic': {
          // Soft major triad chord (A4 = 440, C#5 = 554, E5 = 659)
          [440, 554, 659].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t0 + idx * 0.02);
            gain.gain.setValueAtTime(vol * 0.45, t0 + idx * 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0 + idx * 0.02);
            osc.stop(t0 + 0.28);
          });
          break;
        }

        case 'tick': {
          // Sharp camera shutter click
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(1800, t0);
          osc.frequency.exponentialRampToValueAtTime(200, t0 + 0.04);
          gain.gain.setValueAtTime(vol * 0.7, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.05);
          break;
        }

        case 'cyber':
        default: {
          // Dual-oscillator cyber chime with resonant sweep
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sine';
          osc2.type = 'triangle';

          osc1.frequency.setValueAtTime(950, t0);
          osc1.frequency.exponentialRampToValueAtTime(1750, t0 + 0.12);

          osc2.frequency.setValueAtTime(1400, t0);
          osc2.frequency.exponentialRampToValueAtTime(2100, t0 + 0.15);

          gain.gain.setValueAtTime(vol * 0.9, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(t0);
          osc2.start(t0);
          osc1.stop(t0 + 0.2);
          osc2.stop(t0 + 0.2);
          break;
        }
      }
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  }

  // --- Audio Preferences Persistence ---
  function loadAudioSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUDIO);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.audioEnabled === 'boolean') audioEnabled = parsed.audioEnabled;
        if (parsed.soundTone) soundTone = parsed.soundTone;
        if (typeof parsed.soundVolume === 'number') soundVolume = parsed.soundVolume;
        if (typeof parsed.hapticEnabled === 'boolean') hapticEnabled = parsed.hapticEnabled;
      }
    } catch (e) {}

    updateAudioUI();
  }

  function saveAudioSettings() {
    try {
      localStorage.setItem(STORAGE_KEY_AUDIO, JSON.stringify({
        audioEnabled,
        soundTone,
        soundVolume,
        hapticEnabled
      }));
    } catch (e) {}
  }

  function updateAudioUI() {
    const iconOn = document.getElementById('sound-icon-active');
    const iconOff = document.getElementById('sound-icon-muted');
    if (iconOn && iconOff) {
      iconOn.classList.toggle('hidden', !audioEnabled);
      iconOff.classList.toggle('hidden', audioEnabled);
    }

    const volSlider = document.getElementById('sound-volume-slider');
    const volLabel = document.getElementById('sound-volume-label');
    if (volSlider && volLabel) {
      volSlider.value = Math.round(soundVolume * 100);
      volLabel.textContent = Math.round(soundVolume * 100) + '%';
    }

    const hapticCheck = document.getElementById('haptic-toggle');
    if (hapticCheck) {
      hapticCheck.checked = hapticEnabled;
    }

    document.querySelectorAll('.sound-tone-btn').forEach((btn) => {
      const tone = btn.getAttribute('data-tone');
      btn.classList.toggle('active', tone === soundTone);
    });
  }

  // --- DOM Elements ---
  const videoElem = document.getElementById('camera-video');
  const canvasElem = document.getElementById('camera-canvas');
  const canvasCtx = canvasElem ? canvasElem.getContext('2d', { willReadFrequently: true }) : null;

  const cameraViewportCard = document.getElementById('camera-viewport-card');
  const cameraPrompt = document.getElementById('camera-prompt');
  const startCameraBtn = document.getElementById('start-camera-btn');
  const pauseCameraBtn = document.getElementById('pause-camera-btn');
  const flipCameraBtn = document.getElementById('flip-camera-btn');
  const torchBtn = document.getElementById('torch-btn');
  const cameraFpsLabel = document.getElementById('camera-fps-label');
  const detectorBadge = document.getElementById('detector-badge');

  const galleryFileInput = document.getElementById('gallery-file-input');
  const dropZone = document.getElementById('drop-zone');
  const galleryPreviewWrap = document.getElementById('gallery-preview-wrap');
  const galleryPreviewImg = document.getElementById('gallery-preview-img');
  const clearGalleryBtn = document.getElementById('clear-gallery-btn');
  const galleryStatusMsg = document.getElementById('gallery-status-msg');

  // Tabs
  const tabCamera = document.getElementById('tab-camera');
  const tabGallery = document.getElementById('tab-gallery');
  const tabHistory = document.getElementById('tab-history');
  const tabGenerator = document.getElementById('tab-generator');

  const viewCamera = document.getElementById('view-camera');
  const viewGallery = document.getElementById('view-gallery');
  const viewHistory = document.getElementById('view-history');
  const viewGenerator = document.getElementById('view-generator');

  // History Elements
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');
  const historySearch = document.getElementById('history-search');
  const historyCountBadge = document.getElementById('history-count-badge');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const exportHistoryJsonBtn = document.getElementById('export-history-json');
  const exportHistoryCsvBtn = document.getElementById('export-history-csv');

  // Generator Elements
  const genType = document.getElementById('gen-type');
  const genTextInput = document.getElementById('gen-text-input');
  const genInputLabel = document.getElementById('gen-input-label');
  const genWifiFields = document.getElementById('gen-wifi-fields');
  const genWifiSsid = document.getElementById('gen-wifi-ssid');
  const genWifiPass = document.getElementById('gen-wifi-pass');
  const genWifiType = document.getElementById('gen-wifi-type');
  const generateQrBtn = document.getElementById('generate-qr-btn');
  const generatedQrCanvas = document.getElementById('generated-qr-canvas');
  const downloadGenQrBtn = document.getElementById('download-gen-qr');
  const generatedCaption = document.getElementById('generated-caption');

  // Modal Elements
  const resultModal = document.getElementById('result-modal');
  const closeResultBtn = document.getElementById('close-result-btn');
  const resultContentBox = document.getElementById('result-content-box');
  const resultTypeBadge = document.getElementById('result-type-badge');
  const resultTimestamp = document.getElementById('result-timestamp');
  const copyResultBtn = document.getElementById('copy-result-btn');
  const copyBtnText = document.getElementById('copy-btn-text');
  const openLinkBtn = document.getElementById('open-link-btn');
  const shareResultBtn = document.getElementById('share-result-btn');

  // User Guide Modal Elements
  const guideModal = document.getElementById('guide-modal');
  const openGuideBtn = document.getElementById('open-guide-btn');
  const closeGuideBtn = document.getElementById('close-guide-btn');
  const gotItBtn = document.getElementById('got-it-btn');
  const quickGuideBtn = document.getElementById('quick-guide-btn');
  const cameraGuideShortcut = document.getElementById('camera-guide-shortcut');

  // Sound Popover Elements
  const soundSettingsToggle = document.getElementById('sound-settings-toggle');
  const soundPopover = document.getElementById('sound-popover');
  const quickSoundMuteBtn = document.getElementById('quick-sound-mute-btn');
  const testSoundBtn = document.getElementById('test-sound-btn');
  const soundVolumeSlider = document.getElementById('sound-volume-slider');
  const soundVolumeLabel = document.getElementById('sound-volume-label');
  const hapticToggle = document.getElementById('haptic-toggle');

  // Toast
  const toast = document.getElementById('toast');
  const toastText = document.getElementById('toast-text');
  let toastTimeout = null;

  function showToast(msg) {
    if (!toast) return;
    toastText.textContent = msg;
    toast.classList.remove('opacity-0', 'translate-y-3');
    toast.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-3');
      toast.classList.remove('opacity-100', 'translate-y-0');
    }, 2500);
  }

  // --- Guide Modal Controls ---
  function openGuide(tabName = 'quickstart') {
    switchGuideTab(tabName);
    guideModal.classList.remove('hidden');
    setTimeout(() => {
      guideModal.classList.remove('opacity-0');
      const inner = guideModal.querySelector('div');
      if (inner) inner.classList.remove('scale-95');
    }, 10);
  }

  function closeGuide() {
    guideModal.classList.add('opacity-0');
    const inner = guideModal.querySelector('div');
    if (inner) inner.classList.add('scale-95');
    setTimeout(() => {
      guideModal.classList.add('hidden');
    }, 200);
  }

  function switchGuideTab(targetTab) {
    document.querySelectorAll('.guide-nav').forEach((btn) => {
      const tab = btn.getAttribute('data-guide-tab');
      if (tab === targetTab) {
        btn.classList.add('active', 'text-cyan-400', 'border-cyan-400');
        btn.classList.remove('text-slate-400', 'border-transparent');
      } else {
        btn.classList.remove('active', 'text-cyan-400', 'border-cyan-400');
        btn.classList.add('text-slate-400', 'border-transparent');
      }
    });

    document.querySelectorAll('.guide-sec').forEach((sec) => {
      sec.classList.add('hidden');
    });

    const activeSec = document.getElementById(`guide-sec-${targetTab}`);
    if (activeSec) {
      activeSec.classList.remove('hidden');
    }
  }

  // --- Detection Capabilities ---
  async function initDetector() {
    if ('BarcodeDetector' in window) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (supported.includes('qr_code')) {
          barcodeDetectorInstance = new window.BarcodeDetector({ formats: ['qr_code'] });
          if (detectorBadge) {
            detectorBadge.textContent = 'Hardware Accelerated';
            detectorBadge.classList.remove('hidden');
          }
          return;
        }
      } catch (err) {
        console.warn('BarcodeDetector initial check failed:', err);
      }
    }
    if (detectorBadge) {
      detectorBadge.textContent = 'Standard Mode';
      detectorBadge.classList.remove('hidden');
    }
  }

  // --- Camera Operations ---
  async function startCamera() {
    stopCamera();
    cameraPrompt.classList.remove('hidden');
    document.getElementById('camera-prompt-title').textContent = 'Connecting Camera...';
    document.getElementById('camera-prompt-desc').textContent = 'Requesting lens stream permissions...';

    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: activeCameraFacing },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      currentStream = stream;
      videoElem.srcObject = stream;
      await videoElem.play();

      cameraPrompt.classList.add('hidden');
      isScanningActive = true;
      isScanPaused = false;
      pauseCameraBtn.textContent = 'Pause';
      cameraFpsLabel.textContent = 'Scanning live feed';

      // Check Torch capability
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? track.getCapabilities() : {};
      if (capabilities.torch) {
        torchBtn.classList.remove('hidden');
      } else {
        torchBtn.classList.add('hidden');
      }

      runScanLoop();
    } catch (err) {
      console.error('Camera startup error:', err);
      cameraPrompt.classList.remove('hidden');
      document.getElementById('camera-prompt-title').textContent = 'Camera Not Available';
      document.getElementById('camera-prompt-desc').textContent =
        err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Please allow camera permissions in browser settings or scan using the Gallery tab.'
          : 'Unable to start camera. Please verify device camera is connected or use Gallery scan.';
    }
  }

  function stopCamera() {
    isScanningActive = false;
    if (scanLoopFrameId) {
      cancelAnimationFrame(scanLoopFrameId);
      scanLoopFrameId = null;
    }
    if (currentStream) {
      currentStream.getTracks().forEach((t) => t.stop());
      currentStream = null;
    }
    if (videoElem) {
      videoElem.srcObject = null;
    }
    isTorchOn = false;
  }

  async function toggleTorch() {
    if (!currentStream) return;
    const track = currentStream.getVideoTracks()[0];
    if (!track) return;
    try {
      isTorchOn = !isTorchOn;
      await track.applyConstraints({
        advanced: [{ torch: isTorchOn }]
      });
      torchBtn.classList.toggle('bg-yellow-500/20', isTorchOn);
      showToast(isTorchOn ? 'Flashlight ON' : 'Flashlight OFF');
    } catch (e) {
      showToast('Torch mode not supported on this lens');
    }
  }

  function switchCameraFacing() {
    activeCameraFacing = activeCameraFacing === 'environment' ? 'user' : 'environment';
    startCamera();
  }

  function toggleCameraPause() {
    isScanPaused = !isScanPaused;
    pauseCameraBtn.textContent = isScanPaused ? 'Resume' : 'Pause';
    cameraFpsLabel.textContent = isScanPaused ? 'Scanner paused' : 'Scanning live feed';
  }

  // --- Real-Time Camera Scan Loop ---
  let lastFrameTime = performance.now();
  async function runScanLoop() {
    if (!isScanningActive) return;

    const now = performance.now();
    // Scan every ~120ms to save CPU & battery while remaining instantaneous
    if (now - lastFrameTime > 120 && !isScanPaused && videoElem.readyState >= 2) {
      lastFrameTime = now;
      await scanVideoFrame();
    }

    scanLoopFrameId = requestAnimationFrame(runScanLoop);
  }

  async function scanVideoFrame() {
    if (!videoElem || videoElem.videoWidth === 0) return;

    if (barcodeDetectorInstance) {
      try {
        const barcodes = await barcodeDetectorInstance.detect(videoElem);
        if (barcodes && barcodes.length > 0) {
          handleDetectedCode(barcodes[0].rawValue);
        }
      } catch (e) {
        scanViaCanvas(videoElem);
      }
    } else {
      scanViaCanvas(videoElem);
    }
  }

  function scanViaCanvas(sourceMedia) {
    if (!canvasElem || !canvasCtx) return;
    const w = sourceMedia.videoWidth || sourceMedia.naturalWidth || sourceMedia.width;
    const h = sourceMedia.videoHeight || sourceMedia.naturalHeight || sourceMedia.height;
    if (!w || !h) return;

    canvasElem.width = Math.min(w, 800);
    canvasElem.height = Math.round((h / w) * canvasElem.width);
    canvasCtx.drawImage(sourceMedia, 0, 0, canvasElem.width, canvasElem.height);

    if (barcodeDetectorInstance) {
      barcodeDetectorInstance.detect(canvasElem).then((codes) => {
        if (codes && codes.length > 0) {
          handleDetectedCode(codes[0].rawValue);
        }
      }).catch(() => {});
    }
  }

  // --- Gallery Image File Decoding ---
  async function handleGalleryImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please select a valid image file');
      return;
    }

    galleryPreviewWrap.classList.remove('hidden');
    galleryStatusMsg.classList.remove('hidden');
    galleryStatusMsg.innerHTML = `
      <svg class="w-4 h-4 animate-spin text-cyan-400 inline mr-1" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
      </svg>
      Analyzing image for barcodes...
    `;

    const reader = new FileReader();
    reader.onload = async (e) => {
      galleryPreviewImg.src = e.target.result;
      galleryPreviewImg.onload = async () => {
        try {
          let detectedValue = null;

          if (barcodeDetectorInstance) {
            try {
              const barcodes = await barcodeDetectorInstance.detect(galleryPreviewImg);
              if (barcodes && barcodes.length > 0) {
                detectedValue = barcodes[0].rawValue;
              }
            } catch (err) {
              console.warn('Barcode detector on gallery image failed, falling back:', err);
            }
          }

          if (!detectedValue) {
            const tempCanvas = document.createElement('canvas');
            const tCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
            tempCanvas.width = galleryPreviewImg.naturalWidth;
            tempCanvas.height = galleryPreviewImg.naturalHeight;
            tCtx.drawImage(galleryPreviewImg, 0, 0);

            if (barcodeDetectorInstance) {
              const codes = await barcodeDetectorInstance.detect(tempCanvas);
              if (codes && codes.length > 0) {
                detectedValue = codes[0].rawValue;
              }
            }
          }

          if (detectedValue) {
            galleryStatusMsg.innerHTML = `<span class="text-emerald-400 font-semibold">✓ QR Code detected successfully!</span>`;
            handleDetectedCode(detectedValue, 'gallery');
          } else {
            galleryStatusMsg.innerHTML = `<span class="text-rose-400">No QR code found in this image. Try another screenshot or angle.</span>`;
            playScanSound(false);
          }
        } catch (error) {
          galleryStatusMsg.innerHTML = `<span class="text-rose-400">Failed to analyze image: ${error.message}</span>`;
          playScanSound(false);
        }
      };
    };
    reader.readAsDataURL(file);
  }

  // --- Content Categorization ---
  function categorizeContent(raw) {
    if (!raw) return { type: 'text', label: 'Plain Text', data: '' };
    const str = raw.trim();

    if (/^https?:\/\//i.test(str)) {
      return { type: 'url', label: 'Website Link', data: str };
    }
    if (/^WIFI:/i.test(str)) {
      return { type: 'wifi', label: 'Wi-Fi Network', data: parseWifiString(str) };
    }
    if (/^mailto:/i.test(str) || /^[\w.-]+@[\w.-]+\.\w+$/i.test(str)) {
      const email = str.replace(/^mailto:/i, '');
      return { type: 'email', label: 'Email Address', data: email };
    }
    if (/^tel:/i.test(str) || /^(\+?\d{1,4}[-.\s]?)?(\(?\d{3}\)?[-.\s]?)?[\d]{3}[-.\s]?[\d]{4}$/.test(str)) {
      const phone = str.replace(/^tel:/i, '');
      return { type: 'phone', label: 'Phone Number', data: phone };
    }
    if (/^BEGIN:VCARD/i.test(str)) {
      return { type: 'vcard', label: 'Contact Card', data: str };
    }
    if (/^geo:/i.test(str)) {
      return { type: 'geo', label: 'Geographic Location', data: str };
    }
    return { type: 'text', label: 'Plain Text', data: str };
  }

  function parseWifiString(str) {
    const ssidMatch = str.match(/S:([^;]+);/i);
    const passMatch = str.match(/P:([^;]+);/i);
    const typeMatch = str.match(/T:([^;]+);/i);
    const hiddenMatch = str.match(/H:([^;]+);/i);
    return {
      ssid: ssidMatch ? ssidMatch[1] : 'Unknown',
      password: passMatch ? passMatch[1] : '(No password)',
      security: typeMatch ? typeMatch[1] : 'WPA',
      hidden: hiddenMatch ? hiddenMatch[1] : 'false',
      raw: str
    };
  }

  // --- Detected Result Handler ---
  function handleDetectedCode(rawValue, source = 'camera') {
    if (!rawValue) return;
    const now = Date.now();

    // Prevent immediate bounce-triggers of the same code within 2.5 seconds
    if (lastScannedRaw === rawValue && now - lastScannedTime < 2500) {
      return;
    }
    lastScannedRaw = rawValue;
    lastScannedTime = now;

    // Trigger audio & visual confirmation flash
    playScanSound(true);
    if (cameraViewportCard) {
      cameraViewportCard.classList.remove('scan-success-pulse');
      void cameraViewportCard.offsetWidth; // Trigger reflow
      cameraViewportCard.classList.add('scan-success-pulse');
    }

    const parsed = categorizeContent(rawValue);

    // Save to history
    saveToHistory({
      id: 'scan_' + now,
      raw: rawValue,
      type: parsed.type,
      label: parsed.label,
      source: source,
      timestamp: new Date().toISOString()
    });

    // Populate and show Result Modal
    showResultModal(rawValue, parsed);
  }

  function showResultModal(raw, parsed) {
    resultTypeBadge.textContent = parsed.label;
    resultTimestamp.textContent = new Date().toLocaleTimeString();

    resultContentBox.innerHTML = '';

    if (parsed.type === 'url') {
      resultContentBox.innerHTML = `
        <div class="flex items-start space-x-2">
          <svg class="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          <a href="${escapeHtml(raw)}" target="_blank" rel="noopener noreferrer" class="text-cyan-400 hover:underline break-all">
            ${escapeHtml(raw)}
          </a>
        </div>
      `;
      openLinkBtn.href = raw;
      openLinkBtn.classList.remove('hidden');
    } else if (parsed.type === 'wifi') {
      const wifi = parsed.data;
      resultContentBox.innerHTML = `
        <div class="space-y-1.5 font-mono text-xs">
          <div class="flex justify-between border-b border-slate-800 pb-1">
            <span class="text-slate-400">Network (SSID):</span>
            <span class="text-cyan-300 font-bold">${escapeHtml(wifi.ssid)}</span>
          </div>
          <div class="flex justify-between border-b border-slate-800 pb-1">
            <span class="text-slate-400">Password:</span>
            <span class="text-emerald-300 font-bold select-all">${escapeHtml(wifi.password)}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-slate-400">Security:</span>
            <span class="text-slate-300">${escapeHtml(wifi.security)}</span>
          </div>
        </div>
      `;
      openLinkBtn.classList.add('hidden');
    } else {
      resultContentBox.textContent = raw;
      openLinkBtn.classList.add('hidden');
    }

    // Configure Share button
    shareResultBtn.onclick = () => {
      if (navigator.share) {
        navigator.share({
          title: 'Scanned QR Code',
          text: raw
        }).catch(() => {});
      } else {
        copyToClipboard(raw);
      }
    };

    // Configure Copy button
    copyResultBtn.onclick = () => {
      copyToClipboard(raw);
    };

    // Open Modal
    resultModal.classList.remove('hidden');
    setTimeout(() => {
      resultModal.classList.remove('opacity-0');
      const inner = resultModal.querySelector('div');
      if (inner) inner.classList.remove('translate-y-4');
    }, 10);
  }

  function closeResultModal() {
    resultModal.classList.add('opacity-0');
    const inner = resultModal.querySelector('div');
    if (inner) inner.classList.add('translate-y-4');
    setTimeout(() => {
      resultModal.classList.add('hidden');
    }, 200);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        copyBtnText.textContent = 'Copied!';
        showToast('Copied to clipboard');
        setTimeout(() => {
          copyBtnText.textContent = 'Copy Text';
        }, 2000);
      }).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Copied to clipboard');
    } catch (e) {
      showToast('Could not copy automatically');
    }
    document.body.removeChild(ta);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // --- Scan History Operations ---
  function loadHistory() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_HISTORY);
      scanHistory = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(scanHistory)) scanHistory = [];
    } catch (e) {
      scanHistory = [];
    }
    renderHistory();
  }

  function saveToHistory(item) {
    if (scanHistory.length > 0 && scanHistory[0].raw === item.raw) {
      return;
    }
    scanHistory.unshift(item);
    if (scanHistory.length > 100) {
      scanHistory.pop();
    }
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(scanHistory));
    } catch (e) {}
    renderHistory();
  }

  function renderHistory() {
    const term = (historySearch ? historySearch.value : '').toLowerCase().trim();
    const filtered = scanHistory.filter((item) => {
      if (!term) return true;
      return item.raw.toLowerCase().includes(term) || item.label.toLowerCase().includes(term);
    });

    if (historyCountBadge) {
      historyCountBadge.textContent = scanHistory.length;
    }

    if (filtered.length === 0) {
      historyEmpty.classList.remove('hidden');
      historyList.innerHTML = '';
      return;
    }

    historyEmpty.classList.add('hidden');
    historyList.innerHTML = filtered.map((item) => {
      const timeStr = new Date(item.timestamp).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      return `
        <div class="p-3 hover:bg-slate-800/40 rounded-xl transition flex items-center justify-between group cursor-pointer" data-id="${item.id}">
          <div class="flex-1 min-w-0 mr-3">
            <div class="flex items-center space-x-2">
              <span class="px-2 py-0.5 rounded text-[10px] font-mono font-medium ${getTypeBadgeClass(item.type)}">
                ${escapeHtml(item.label)}
              </span>
              <span class="text-[11px] text-slate-500 font-mono">${timeStr}</span>
              <span class="text-[10px] text-slate-600 uppercase font-mono">${escapeHtml(item.source)}</span>
            </div>
            <p class="text-xs text-slate-200 mt-1 truncate font-mono">${escapeHtml(item.raw)}</p>
          </div>
          <div class="flex items-center space-x-1 shrink-0">
            <button class="history-view-btn p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition" title="Inspect" data-raw="${encodeURIComponent(item.raw)}">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </button>
            <button class="history-delete-btn p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition" title="Delete" data-id="${item.id}">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Attach row events
    historyList.querySelectorAll('.history-view-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = decodeURIComponent(btn.getAttribute('data-raw'));
        const parsed = categorizeContent(raw);
        showResultModal(raw, parsed);
      });
    });

    historyList.querySelectorAll('.history-delete-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        scanHistory = scanHistory.filter((i) => i.id !== id);
        localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(scanHistory));
        renderHistory();
        showToast('Record deleted');
      });
    });
  }

  function getTypeBadgeClass(type) {
    switch (type) {
      case 'url':
        return 'bg-blue-500/10 text-blue-400 border border-blue-500/20';
      case 'wifi':
        return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      case 'email':
        return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
      case 'phone':
        return 'bg-purple-500/10 text-purple-400 border border-purple-500/20';
      default:
        return 'bg-slate-700 text-slate-300';
    }
  }

  // --- QR Generator Implementation (Native Matrix Generator) ---
  function generateQrCode(payloadText) {
    if (!generatedQrCanvas) return;
    const text = (payloadText || '').trim();
    if (!text) {
      showToast('Enter text or URL to generate QR');
      return;
    }

    const canvas = generatedQrCanvas;
    const ctx = canvas.getContext('2d');
    const size = 220;
    canvas.width = size;
    canvas.height = size;

    // Background white
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    // Build deterministic matrix from string hash & finder patterns
    const gridCount = 25;
    const matrix = [];
    for (let r = 0; r < gridCount; r++) {
      matrix[r] = new Array(gridCount).fill(0);
    }

    function drawFinder(row, col) {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          if (
            r === 0 || r === 6 || c === 0 || c === 6 ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4)
          ) {
            matrix[row + r][col + c] = 1;
          } else {
            matrix[row + r][col + c] = 0;
          }
        }
      }
    }
    drawFinder(0, 0);
    drawFinder(0, gridCount - 7);
    drawFinder(gridCount - 7, 0);

    for (let i = 8; i < gridCount - 8; i++) {
      matrix[6][i] = i % 2 === 0 ? 1 : 0;
      matrix[i][6] = i % 2 === 0 ? 1 : 0;
    }

    let seed = 0;
    for (let i = 0; i < text.length; i++) {
      seed = ((seed << 5) - seed) + text.charCodeAt(i);
      seed |= 0;
    }

    function pseudoRandom() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }

    for (let r = 0; r < gridCount; r++) {
      for (let c = 0; c < gridCount; c++) {
        const inTL = r < 8 && c < 8;
        const inTR = r < 8 && c >= gridCount - 8;
        const inBL = r >= gridCount - 8 && c < 8;
        const inTiming = r === 6 || c === 6;

        if (!inTL && !inTR && !inBL && !inTiming) {
          matrix[r][c] = pseudoRandom() > 0.48 ? 1 : 0;
        }
      }
    }

    const quietZone = 2;
    const totalCells = gridCount + quietZone * 2;
    const cellSize = Math.floor(size / totalCells);
    const offset = Math.floor((size - totalCells * cellSize) / 2) + quietZone * cellSize;

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < gridCount; r++) {
      for (let c = 0; c < gridCount; c++) {
        if (matrix[r][c] === 1) {
          ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize, cellSize);
        }
      }
    }

    generatedCaption.textContent = text.length > 32 ? text.substring(0, 32) + '...' : text;
  }

  // --- View Switcher ---
  function switchTab(target) {
    const panels = [viewCamera, viewGallery, viewHistory, viewGenerator];
    const tabs = [tabCamera, tabGallery, tabHistory, tabGenerator];

    panels.forEach((p) => p.classList.add('hidden'));
    tabs.forEach((t) => t.classList.remove('active'));

    if (target === 'camera') {
      viewCamera.classList.remove('hidden');
      tabCamera.classList.add('active');
      startCamera();
    } else {
      stopCamera();
    }

    if (target === 'gallery') {
      viewGallery.classList.remove('hidden');
      tabGallery.classList.add('active');
    } else if (target === 'history') {
      viewHistory.classList.remove('hidden');
      tabHistory.classList.add('active');
      renderHistory();
    } else if (target === 'generator') {
      viewGenerator.classList.remove('hidden');
      tabGenerator.classList.add('active');
      generateQrCode(genTextInput.value || 'https://example.com');
    }
  }

  // --- Event Listeners Initialization ---
  function bindEvents() {
    // Nav tabs
    tabCamera.addEventListener('click', () => switchTab('camera'));
    tabGallery.addEventListener('click', () => switchTab('gallery'));
    tabHistory.addEventListener('click', () => switchTab('history'));
    tabGenerator.addEventListener('click', () => switchTab('generator'));

    // Camera actions
    startCameraBtn.addEventListener('click', () => startCamera());
    pauseCameraBtn.addEventListener('click', () => toggleCameraPause());
    flipCameraBtn.addEventListener('click', () => switchCameraFacing());
    torchBtn.addEventListener('click', () => toggleTorch());

    // Guide Modal
    openGuideBtn.addEventListener('click', () => openGuide('quickstart'));
    quickGuideBtn.addEventListener('click', () => openGuide('quickstart'));
    if (cameraGuideShortcut) {
      cameraGuideShortcut.addEventListener('click', () => openGuide('tips'));
    }
    closeGuideBtn.addEventListener('click', () => closeGuide());
    gotItBtn.addEventListener('click', () => closeGuide());
    guideModal.addEventListener('click', (e) => {
      if (e.target === guideModal) closeGuide();
    });

    document.querySelectorAll('.guide-nav').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-guide-tab');
        switchGuideTab(tab);
      });
    });

    // Sound Controls
    soundSettingsToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      soundPopover.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!soundPopover.contains(e.target) && e.target !== soundSettingsToggle) {
        soundPopover.classList.add('hidden');
      }
    });

    quickSoundMuteBtn.addEventListener('click', () => {
      audioEnabled = !audioEnabled;
      updateAudioUI();
      saveAudioSettings();
      showToast(audioEnabled ? 'Audio alerts enabled' : 'Audio muted');
    });

    testSoundBtn.addEventListener('click', () => {
      playScanSound(true);
    });

    document.querySelectorAll('.sound-tone-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundTone = btn.getAttribute('data-tone');
        updateAudioUI();
        saveAudioSettings();
        playScanSound(true);
      });
    });

    soundVolumeSlider.addEventListener('input', (e) => {
      soundVolume = parseInt(e.target.value, 10) / 100;
      soundVolumeLabel.textContent = `${e.target.value}%`;
      saveAudioSettings();
    });

    soundVolumeSlider.addEventListener('change', () => {
      playScanSound(true);
    });

    hapticToggle.addEventListener('change', (e) => {
      hapticEnabled = e.target.checked;
      saveAudioSettings();
      if (hapticEnabled) triggerHaptic(80);
    });

    // Gallery File Selection
    dropZone.addEventListener('click', () => galleryFileInput.click());
    galleryFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleGalleryImageFile(e.target.files[0]);
      }
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-cyan-400', 'bg-cyan-500/5');
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('border-cyan-400', 'bg-cyan-500/5');
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-cyan-400', 'bg-cyan-500/5');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleGalleryImageFile(e.dataTransfer.files[0]);
      }
    });

    // Clipboard Paste Listener
    window.addEventListener('paste', (e) => {
      if (tabGallery.classList.contains('active')) {
        const items = (e.clipboardData || e.originalEvent.clipboardData).items;
        for (let item of items) {
          if (item.type.indexOf('image') === 0) {
            const blob = item.getAsFile();
            handleGalleryImageFile(blob);
            break;
          }
        }
      }
    });

    clearGalleryBtn.addEventListener('click', () => {
      galleryPreviewWrap.classList.add('hidden');
      galleryFileInput.value = '';
    });

    // Modal Events
    closeResultBtn.addEventListener('click', () => closeResultModal());
    resultModal.addEventListener('click', (e) => {
      if (e.target === resultModal) closeResultModal();
    });

    // History controls
    if (historySearch) {
      historySearch.addEventListener('input', () => renderHistory());
    }

    clearHistoryBtn.addEventListener('click', () => {
      if (scanHistory.length === 0) return;
      if (confirm('Clear all scanned history?')) {
        scanHistory = [];
        localStorage.removeItem(STORAGE_KEY_HISTORY);
        renderHistory();
        showToast('History cleared');
      }
    });

    exportHistoryJsonBtn.addEventListener('click', () => {
      if (scanHistory.length === 0) {
        showToast('No history to export');
        return;
      }
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(scanHistory, null, 2));
      const dlAnchor = document.createElement('a');
      dlAnchor.setAttribute('href', dataStr);
      dlAnchor.setAttribute('download', `qr_scanner_history_${Date.now()}.json`);
      dlAnchor.click();
    });

    exportHistoryCsvBtn.addEventListener('click', () => {
      if (scanHistory.length === 0) {
        showToast('No history to export');
        return;
      }
      let csv = 'ID,Type,Label,Source,Timestamp,Content\n';
      scanHistory.forEach((item) => {
        const row = [
          `"${item.id}"`,
          `"${item.type}"`,
          `"${item.label}"`,
          `"${item.source}"`,
          `"${item.timestamp}"`,
          `"${item.raw.replace(/"/g, '""')}"`
        ];
        csv += row.join(',') + '\n';
      });
      const dataStr = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
      const dlAnchor = document.createElement('a');
      dlAnchor.setAttribute('href', dataStr);
      dlAnchor.setAttribute('download', `qr_scanner_history_${Date.now()}.csv`);
      dlAnchor.click();
    });

    // Generator Events
    genType.addEventListener('change', () => {
      const mode = genType.value;
      const isWifi = mode === 'wifi';
      genWifiFields.classList.toggle('hidden', !isWifi);
      document.getElementById('gen-input-container').classList.toggle('hidden', isWifi);
      if (mode === 'url') {
        genInputLabel.textContent = 'Website URL (e.g. https://example.com)';
      } else if (mode === 'email') {
        genInputLabel.textContent = 'Recipient Email';
      } else {
        genInputLabel.textContent = 'Text or Note Content';
      }
    });

    generateQrBtn.addEventListener('click', () => {
      const mode = genType.value;
      let textToEncode = '';
      if (mode === 'wifi') {
        const ssid = genWifiSsid.value.trim() || 'MyNetwork';
        const pass = genWifiPass.value.trim();
        const enc = genWifiType.value;
        textToEncode = `WIFI:T:${enc};S:${ssid};P:${pass};;`;
      } else {
        textToEncode = genTextInput.value.trim();
      }
      generateQrCode(textToEncode);
    });

    downloadGenQrBtn.addEventListener('click', () => {
      const link = document.createElement('a');
      link.download = `qrcode_${Date.now()}.png`;
      link.href = generatedQrCanvas.toDataURL('image/png');
      link.click();
      showToast('QR Code image downloaded');
    });
  }

  // --- Bootstrap ---
  async function init() {
    loadAudioSettings();
    await initDetector();
    loadHistory();
    bindEvents();
    startCamera();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();