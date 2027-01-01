/* =====================================================================
 * SpeakLive — 1:1 화상 영어 메인 앱 (웹캠 PiP + 미국 영어 TTS/STT + 실시간 AI 교정)
 * ===================================================================== */

(() => {
  // ==================== SAFE STORAGE & XSS HELPERS ====================
  const safeStorage = {
    get(key, fallback = '') {
      try {
        const v = window.localStorage.getItem(key);
        return v === null ? fallback : v;
      } catch {
        return fallback;
      }
    },
    set(key, val) {
      try {
        window.localStorage.setItem(key, String(val));
      } catch {
        // Ignore quota / private-browsing storage restrictions
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    },
    getNumber(key, fallback = 0) {
      const n = Number(this.get(key, String(fallback)));
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
    },
    getJSON(key, fallback) {
      try {
        const raw = this.get(key, '');
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed ?? fallback;
      } catch {
        return fallback;
      }
    }
  };

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadSafeVault() {
    const raw = safeStorage.getJSON('speaklive_vault', []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => item && typeof item.en === 'string' && item.en.trim())
      .map((item) => ({ en: item.en.trim(), ko: typeof item.ko === 'string' ? item.ko : '' }))
      .slice(0, 60);
  }

  function loadDailyAndStreak() {
    const today = getTodayKey();
    const lastDay = safeStorage.get('speaklive_last_day', '');
    let daily = safeStorage.getNumber('speaklive_daily_sentences', 0);
    let streak = Math.max(1, safeStorage.getNumber('speaklive_streak_days', 1));

    if (lastDay && lastDay !== today) {
      const prev = new Date(lastDay);
      const curr = new Date(today);
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      daily = 0;
      streak = diffDays === 1 ? streak + 1 : 1;
      safeStorage.set('speaklive_daily_sentences', 0);
      safeStorage.set('speaklive_streak_days', streak);
    }
    safeStorage.set('speaklive_last_day', today);
    return { daily, streak };
  }

  const initialProgress = loadDailyAndStreak();

  const state = {
    level: 'elementary',
    tutorId: 'emma',
    topicId: 'elem-intro',
    turnIndex: 0,
    totalUserTurns: 0,
    totalWordsSpoken: 0,
    callSeconds: 0,
    timerInterval: null,
    pendingTurnTimer: null,
    pendingReportTimer: null,
    handsFreeTimer: null,
    sessionId: 0,
    isProcessingTurn: false,
    subtitlesOn: true,
    koreanOn: true,
    hintsOn: true,
    speechRate: 0.85,
    lastTutorEn: '',
    lastTutorKo: '',
    mediaStream: null,
    camEnabled: false,
    isListening: false,
    recognition: null,
    conversationHistory: [],
    geminiApiKey: safeStorage.get('speaklive_gemini_key', ''),
    dailySentences: initialProgress.daily,
    streakDays: initialProgress.streak,
    weeklySentences: safeStorage.getNumber('speaklive_weekly_sentences', 0),
    handsFreeMode: false,
    subwayMode: false,
    customTopic: null,
    savedVault: loadSafeVault()
  };

  function clearAllPendingTimers() {
    clearTimeout(state.pendingTurnTimer);
    clearTimeout(state.pendingReportTimer);
    clearTimeout(state.handsFreeTimer);
    state.pendingTurnTimer = null;
    state.pendingReportTimer = null;
    state.handsFreeTimer = null;
  }

  function updateDailyStreakUI() {
    const el = document.getElementById('dailyStreakPill');
    if (el) el.textContent = `🔥 오늘 ${state.dailySentences}문장`;

    const wText = document.getElementById('weeklyCountText');
    const wFill = document.getElementById('weeklyBarFill');
    const wStreak = document.getElementById('wtStreakText');
    const wNext = document.getElementById('wtNextBadge');
    const vBadge = document.getElementById('vaultCountBadge');

    if (wText) wText.textContent = state.weeklySentences.toLocaleString();
    if (wFill) wFill.style.width = `${Math.max(2, Math.min(100, (state.weeklySentences / 1100) * 100))}%`;
    if (wStreak) wStreak.textContent = `연속 학습 ${state.streakDays}일차 · 오늘 ${state.dailySentences}문장 발화`;
    if (wNext) {
      const nextMilestone = Math.ceil((state.weeklySentences + 1) / 10) * 10;
      const remain = nextMilestone - state.weeklySentences;
      wNext.textContent = `다음 배지(${nextMilestone}문장)까지 ${remain}문장!`;
    }
    if (vBadge) vBadge.textContent = String(state.savedVault.length);
  }

  function showMotivationToast(msg) {
    const toast = document.getElementById('motivationToast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add('hidden'), 2800);
  }

  function saveExpressionToVault(en, ko) {
    const cleanEn = String(en ?? '').trim();
    if (!cleanEn) return;
    if (!state.savedVault.some((item) => item.en === cleanEn)) {
      state.savedVault.unshift({ en: cleanEn, ko: String(ko || '미국 원어민 추천 표현').trim() });
      state.savedVault = state.savedVault.slice(0, 60);
      safeStorage.set('speaklive_vault', JSON.stringify(state.savedVault));
      updateDailyStreakUI();
      showMotivationToast('⭐ 내 미국 영어 표현장에 저장했어요!');
    } else {
      showMotivationToast('✓ 이미 표현장에 저장된 문장이에요!');
    }
  }

  function removeExpressionFromVault(index) {
    if (index < 0 || index >= state.savedVault.length) return;
    state.savedVault.splice(index, 1);
    safeStorage.set('speaklive_vault', JSON.stringify(state.savedVault));
    updateDailyStreakUI();
    renderVaultModal();
  }

  function renderVaultModal() {
    const list = document.getElementById('vaultList');
    if (!list) return;
    list.innerHTML = '';

    if (state.savedVault.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rep-comment';
      empty.textContent = '아직 저장한 표현이 없어요. 화상 수업 중 튜터 문장이나 교정 카드의 ⭐ 저장 버튼을 눌러보세요!';
      list.appendChild(empty);
      return;
    }

    state.savedVault.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'rep-exp-item';

      const textWrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = item.en;
      const span = document.createElement('span');
      span.textContent = item.ko;
      textWrap.appendChild(strong);
      textWrap.appendChild(span);

      const actionWrap = document.createElement('div');
      actionWrap.style.display = 'flex';
      actionWrap.style.gap = '6px';
      actionWrap.style.flexShrink = '0';

      const listenBtn = document.createElement('button');
      listenBtn.type = 'button';
      listenBtn.className = 'btn-ghost-sm';
      listenBtn.textContent = '🔊';
      listenBtn.title = '다시 듣기';
      listenBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        speakEnglish(item.en, true);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost-sm';
      delBtn.textContent = '🗑️';
      delBtn.title = '삭제';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeExpressionFromVault(idx);
      });

      actionWrap.appendChild(listenBtn);
      actionWrap.appendChild(delBtn);

      row.appendChild(textWrap);
      row.appendChild(actionWrap);
      row.addEventListener('click', () => speakEnglish(item.en, true));
      list.appendChild(row);
    });
  }

  // DOM References
  const $ = (id) => document.getElementById(id);
  const lobbyView = $('lobbyView');
  const classroomView = $('classroomView');
  const levelGrid = $('levelGrid');
  const tutorGrid = $('tutorGrid');
  const topicGrid = $('topicGrid');
  const topicSectionTitle = $('topicSectionTitle');
  const selectedSummaryText = $('selectedSummaryText');

  const tutorVideoFrame = $('tutorVideoFrame');
  const tutorPortrait = $('tutorPortrait');
  const tutorVideoName = $('tutorVideoName');
  const tutorStatusText = $('tutorStatusText');
  const subtitleOverlay = $('subtitleOverlay');
  const subtitleEn = $('subtitleEn');
  const subtitleKo = $('subtitleKo');

  const localVideo = $('localVideo');
  const camOffFallback = $('camOffFallback');
  const micLiveIndicator = $('micLiveIndicator');

  const classLevelPill = $('classLevelPill');
  const classTopicTitle = $('classTopicTitle');
  const callTimer = $('callTimer');
  const turnCounter = $('turnCounter');
  const speedSelect = $('speedSelect');

  const chatLog = $('chatLog');
  const hintTray = $('hintTray');
  const hintChips = $('hintChips');
  const userTextInput = $('userTextInput');
  const btnSpeakMic = $('btnSpeakMic');
  const micBtnLabel = $('micBtnLabel');
  const sttSupportBadge = $('sttSupportBadge');

  const reportModal = $('reportModal');
  const settingsModal = $('settingsModal');
  const vaultModal = $('vaultModal');
  const geminiKeyInput = $('geminiKeyInput');

  // ==================== HELPERS ====================
  function getCurrentLevelObj() {
    return window.SPEAKLIVE_LEVELS[state.level] || window.SPEAKLIVE_LEVELS.elementary;
  }
  function getCurrentTutor() {
    return window.SPEAKLIVE_TUTORS.find((t) => t.id === state.tutorId) || window.SPEAKLIVE_TUTORS[0];
  }
  function getCurrentTopic() {
    if (state.customTopic) return state.customTopic;
    const lvl = getCurrentLevelObj();
    return lvl.topics.find((t) => t.id === state.topicId) || lvl.topics[0];
  }
  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  // ==================== SVG STUDIO TUTOR PORTRAIT ====================
  function renderTutorSVG(tutor) {
    return `
      <svg viewBox="0 0 220 220" width="230" height="230" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bgG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e0f2fe"/>
            <stop offset="100%" stop-color="#bfdbfe"/>
          </linearGradient>
        </defs>
        <rect width="220" height="220" fill="url(#bgG)"/>
        <path d="M35 225 C40 165, 180 165, 185 225 Z" fill="${escapeHtml(tutor.shirt)}"/>
        <rect x="94" y="138" width="32" height="32" rx="12" fill="${escapeHtml(tutor.skin)}"/>
        <ellipse cx="110" cy="96" rx="58" ry="62" fill="${escapeHtml(tutor.hair)}"/>
        <ellipse cx="110" cy="102" rx="44" ry="50" fill="${escapeHtml(tutor.skin)}"/>
        <path d="M65 92 C70 46, 150 46, 155 92 C142 74, 122 68, 110 68 C92 68, 76 76, 65 92 Z" fill="${escapeHtml(tutor.hair)}"/>
        <circle cx="93" cy="98" r="5" fill="#1e293b"/>
        <circle cx="127" cy="98" r="5" fill="#1e293b"/>
        <circle cx="95" cy="96" r="1.6" fill="#fff"/>
        <circle cx="129" cy="96" r="1.6" fill="#fff"/>
        <ellipse cx="81" cy="112" rx="8" ry="4.5" fill="#f43f5e" opacity="0.22"/>
        <ellipse cx="139" cy="112" rx="8" ry="4.5" fill="#f43f5e" opacity="0.22"/>
        <path d="M62 100 C62 56, 158 56, 158 100" fill="none" stroke="#334155" stroke-width="5"/>
        <rect x="57" y="92" width="10" height="22" rx="5" fill="#334155"/>
        <rect x="153" y="92" width="10" height="22" rx="5" fill="#334155"/>
        <path d="M155 110 Q145 130 124 128" fill="none" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
        <circle cx="122" cy="128" r="4" fill="#0f172a"/>
        <path id="tutorMouth" d="M95 122 Q110 136 125 122" fill="none" stroke="#9f1239" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `;
  }

  // ==================== LOBBY RENDERING ====================
  function renderLobby() {
    levelGrid.querySelectorAll('.level-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.level === state.level);
    });

    tutorGrid.innerHTML = window.SPEAKLIVE_TUTORS.map((t) => `
      <button class="tutor-card ${t.id === state.tutorId ? 'active' : ''}" data-tutor="${escapeHtml(t.id)}">
        <div class="tutor-thumb" style="background:${escapeHtml(t.accentBg)}">${escapeHtml(t.emoji)}</div>
        <div class="tutor-info">
          <h4>${escapeHtml(t.name)}</h4>
          <span class="tutor-accent">${escapeHtml(t.country)}</span>
          <p>${escapeHtml(t.bio)}</p>
        </div>
      </button>
    `).join('');

    tutorGrid.querySelectorAll('.tutor-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tutorId = btn.dataset.tutor;
        renderLobby();
      });
    });

    const lvl = getCurrentLevelObj();
    topicSectionTitle.textContent = `${lvl.emoji} ${lvl.label} 일상 회화 주제를 선택하세요`;
    if (!lvl.topics.some((t) => t.id === state.topicId)) {
      state.topicId = lvl.topics[0].id;
    }

    topicGrid.innerHTML = lvl.topics.map((tp) => `
      <button class="topic-card ${tp.id === state.topicId ? 'active' : ''}" data-topic="${escapeHtml(tp.id)}">
        <span class="topic-icon">${escapeHtml(tp.icon)}</span>
        <h4>${escapeHtml(tp.title)}</h4>
        <span class="topic-en">${escapeHtml(tp.enTitle)}</span>
        <p>${escapeHtml(tp.desc)}</p>
      </button>
    `).join('');

    topicGrid.querySelectorAll('.topic-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.customTopic = null;
        state.topicId = btn.dataset.topic;
        renderLobby();
      });
    });

    const tutor = getCurrentTutor();
    const selectedLobbyTopic = lvl.topics.find((t) => t.id === state.topicId) || lvl.topics[0];
    selectedSummaryText.textContent = `${lvl.emoji} ${lvl.label} · ${tutor.name} (${tutor.country}) · ${selectedLobbyTopic.title}`;
  }

  // ==================== WEBCAM & SPEECH SYNTHESIS (TTS) ====================
  async function startWebcam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      updateCameraUI(false);
      return;
    }
    try {
      const mySession = state.sessionId;
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (state.sessionId !== mySession || classroomView.classList.contains('hidden')) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      state.mediaStream = stream;
      localVideo.srcObject = stream;
      state.camEnabled = true;
      updateCameraUI(true);
    } catch {
      state.camEnabled = false;
      updateCameraUI(false);
    }
  }

  function stopWebcam() {
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((tr) => tr.stop());
      state.mediaStream = null;
    }
    localVideo.srcObject = null;
    state.camEnabled = false;
    updateCameraUI(false);
  }

  function updateCameraUI(isOn) {
    camOffFallback.classList.toggle('hidden', isOn);
    $('btnToggleCam').classList.toggle('active', isOn);
  }

  function speakEnglish(text, forceAudio = false) {
    if (state.subwayMode && !forceAudio) {
      tutorStatusText.textContent = '🚇 지하철 무음 모드';
      return;
    }
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    clearTimeout(state.handsFreeTimer);

    const tutor = getCurrentTutor();
    const mySession = state.sessionId;
    const utter = new SpeechSynthesisUtterance(String(text ?? ''));
    utter.lang = 'en-US';
    utter.rate = state.speechRate;
    utter.pitch = tutor.pitch;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((v) => v.lang === 'en-US' && /Google US English|Samantha|Aria|Jenny|Zira|Natural/i.test(v.name))
      || voices.find((v) => v.lang === 'en-US')
      || voices.find((v) => v.lang.startsWith('en-US'))
      || voices.find((v) => v.lang.startsWith('en'));
    if (preferred) utter.voice = preferred;

    utter.onstart = () => {
      if (state.sessionId !== mySession) return;
      tutorVideoFrame.classList.add('speaking');
      tutorStatusText.textContent = state.handsFreeMode ? '🎧 핸즈프리 말하는 중...' : '말하는 중...';
    };
    utter.onend = () => {
      tutorVideoFrame.classList.remove('speaking');
      if (state.sessionId !== mySession) return;
      tutorStatusText.textContent = '듣는 중';
      if (state.handsFreeMode && !state.subwayMode && !classroomView.classList.contains('hidden') && reportModal.classList.contains('hidden')) {
        state.handsFreeTimer = setTimeout(() => {
          if (state.sessionId === mySession && state.handsFreeMode && !state.isListening && !state.isProcessingTurn && state.recognition) {
            toggleVoiceInput();
          }
        }, 450);
      }
    };
    utter.onerror = () => {
      tutorVideoFrame.classList.remove('speaking');
      if (state.sessionId === mySession) tutorStatusText.textContent = '대기 중';
    };

    window.speechSynthesis.speak(utter);
  }

  // ==================== SPEECH RECOGNITION (STT) ====================
  function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      sttSupportBadge.textContent = '텍스트 입력 모드';
      sttSupportBadge.style.background = 'rgba(245, 158, 11, 0.2)';
      sttSupportBadge.style.color = '#fcd34d';
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      state.isListening = true;
      btnSpeakMic.classList.add('listening');
      micLiveIndicator.classList.add('listening');
      micBtnLabel.textContent = '듣는 중...';
    };

    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        handleUserReply(transcript);
      }
    };

    rec.onerror = () => stopListeningUI();
    rec.onend = () => stopListeningUI();

    state.recognition = rec;
  }

  function stopListeningSafe() {
    if (state.recognition && state.isListening) {
      try {
        state.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    stopListeningUI();
  }

  function stopListeningUI() {
    state.isListening = false;
    btnSpeakMic.classList.remove('listening');
    micLiveIndicator.classList.remove('listening');
    micBtnLabel.textContent = '말하기';
  }

  function toggleVoiceInput() {
    if (!state.recognition) {
      userTextInput.focus();
      return;
    }
    if (state.isListening) {
      stopListeningSafe();
    } else {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      clearTimeout(state.handsFreeTimer);
      try {
        state.recognition.start();
      } catch {
        stopListeningUI();
      }
    }
  }

  // ==================== CLASSROOM FLOW & AI FEEDBACK ====================
  function enterClassroom() {
    clearAllPendingTimers();
    stopListeningSafe();
    state.sessionId++;
    state.isProcessingTurn = false;

    const lvl = getCurrentLevelObj();
    const tutor = getCurrentTutor();
    const topic = getCurrentTopic();

    state.turnIndex = 0;
    state.totalUserTurns = 0;
    state.totalWordsSpoken = 0;
    state.callSeconds = 0;
    state.speechRate = lvl.defaultSpeed;
    state.conversationHistory = [];

    speedSelect.value = String(state.speechRate);
    classLevelPill.textContent = `${lvl.emoji} ${lvl.label}`;
    classTopicTitle.textContent = topic.title;
    tutorVideoName.textContent = `${tutor.name} · ${tutor.country} 튜터`;
    tutorPortrait.innerHTML = renderTutorSVG(tutor);
    chatLog.innerHTML = '';

    lobbyView.classList.add('hidden');
    classroomView.classList.remove('hidden');
    reportModal.classList.add('hidden');
    syncModeButtonsUI();

    startWebcam();
    clearInterval(state.timerInterval);
    callTimer.textContent = '00:00';
    state.timerInterval = setInterval(() => {
      state.callSeconds++;
      callTimer.textContent = formatTime(state.callSeconds);
    }, 1000);

    deliverTutorTurn(0);
  }

  function deliverTutorTurn(index) {
    const topic = getCurrentTopic();
    const turn = topic.turns[Math.min(index, topic.turns.length - 1)];
    turnCounter.textContent = `대화 ${Math.min(index + 1, topic.turns.length)} / ${topic.turns.length}턴`;

    state.lastTutorEn = turn.tutorEn;
    state.lastTutorKo = turn.tutorKo;
    updateSubtitles();

    appendChatMessage('tutor', turn.tutorEn, turn.tutorKo);
    renderHints(turn.hints || []);
    speakEnglish(turn.tutorEn);

    state.conversationHistory.push({ role: 'tutor', text: turn.tutorEn });
  }

  function updateSubtitles() {
    subtitleOverlay.classList.toggle('hidden', !state.subtitlesOn);
    subtitleEn.textContent = state.lastTutorEn;
    subtitleKo.textContent = state.lastTutorKo;
    subtitleKo.classList.toggle('hidden', !state.koreanOn);
  }

  function renderHints(hints) {
    const safeHints = Array.isArray(hints)
      ? hints.filter((h) => h && typeof h.en === 'string' && h.en.trim())
      : [];

    hintTray.classList.toggle('hidden', !state.hintsOn || safeHints.length === 0);
    hintChips.innerHTML = '';

    safeHints.forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hint-chip';

      const strong = document.createElement('strong');
      strong.textContent = h.en;
      const span = document.createElement('span');
      span.textContent = h.ko || '';

      btn.appendChild(strong);
      btn.appendChild(span);
      btn.addEventListener('click', () => handleUserReply(h.en));
      hintChips.appendChild(btn);
    });
  }

  function analyzeUserEnglish(text) {
    const clean = text.trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const lower = clean.toLowerCase();

    if (/\bi\s+like\s+play\b/i.test(lower)) {
      return {
        tip: '문법 교정 · like 뒤에는 -ing 형태가 자연스러워요!',
        wrong: clean,
        right: clean.replace(/like\s+play/i, 'like playing')
      };
    }
    if (/\bi\s+go\s+to\s+home\b/i.test(lower)) {
      return {
        tip: '미국식 표현 교정 · home 앞에는 to를 빼고 말해요!',
        wrong: clean,
        right: clean.replace(/go\s+to\s+home/i, 'go home')
      };
    }
    if (/\bi\s+am\s+agree\b/i.test(lower)) {
      return {
        tip: '문법 교정 · agree는 동사라서 am 없이 바로 써요!',
        wrong: clean,
        right: clean.replace(/i\s+am\s+agree/i, 'I agree')
      };
    }
    if (words.length <= 2) {
      return {
        tip: '스픽 팁 · 한 문장으로 길게 말해보세요!',
        wrong: clean,
        right: state.level === 'elementary'
          ? `Yes, I really like ${clean}!`
          : `I think ${clean} is really great.`
      };
    }
    if (state.level === 'high' && words.length < 7) {
      return {
        tip: '미국 원어민 업그레이드 표현',
        wrong: clean,
        right: `Honestly, ${clean.charAt(0).toLowerCase() + clean.slice(1)}`
      };
    }
    return {
      tip: '완벽한 미국식 문장이에요! 자연스럽게 잘 말했어요 👏',
      wrong: '',
      right: `${clean} ✓`
    };
  }

  async function handleUserReply(text) {
    const clean = String(text ?? '').trim();
    if (!clean || state.isProcessingTurn || classroomView.classList.contains('hidden')) return;

    state.isProcessingTurn = true;
    clearAllPendingTimers();
    stopListeningSafe();

    const mySession = state.sessionId;
    const wordCount = clean.split(/\s+/).filter(Boolean).length;
    state.totalUserTurns++;
    state.totalWordsSpoken += wordCount;
    state.dailySentences++;
    state.weeklySentences++;
    safeStorage.set('speaklive_daily_sentences', state.dailySentences);
    safeStorage.set('speaklive_weekly_sentences', state.weeklySentences);
    safeStorage.set('speaklive_last_day', getTodayKey());
    updateDailyStreakUI();

    if (state.weeklySentences % 5 === 0) {
      showMotivationToast(`🏆 누적 ${state.weeklySentences}문장 돌파! 정말 잘하고 있어요!`);
    }

    const feedback = analyzeUserEnglish(clean);
    appendChatMessage('user', clean, null, feedback);
    state.conversationHistory.push({ role: 'user', text: clean });

    const topic = getCurrentTopic();
    const nextIdx = state.turnIndex + 1;

    // Optional Gemini Free-Talk Mode
    if (state.geminiApiKey) {
      tutorStatusText.textContent = '답변 생각 중...';
      const aiReply = await tryGeminiTutorReply(clean, topic);
      if (state.sessionId !== mySession) return;
      if (aiReply && typeof aiReply.en === 'string' && aiReply.en.trim()) {
        state.turnIndex = nextIdx;
        turnCounter.textContent = `프리토킹 ${state.totalUserTurns}턴`;
        state.lastTutorEn = aiReply.en.trim();
        state.lastTutorKo = typeof aiReply.ko === 'string' ? aiReply.ko.trim() : '';
        updateSubtitles();
        appendChatMessage('tutor', state.lastTutorEn, state.lastTutorKo);
        renderHints(aiReply.hints || []);
        speakEnglish(state.lastTutorEn);
        state.isProcessingTurn = false;
        return;
      }
    }

    // Built-in Curriculum Flow with tracked cancellable timers
    if (nextIdx < topic.turns.length) {
      state.turnIndex = nextIdx;
      state.pendingTurnTimer = setTimeout(() => {
        if (state.sessionId !== mySession) return;
        deliverTutorTurn(nextIdx);
        state.isProcessingTurn = false;
      }, 550);
    } else {
      state.pendingReportTimer = setTimeout(() => {
        if (state.sessionId !== mySession) return;
        state.isProcessingTurn = false;
        showLessonReport();
      }, 900);
    }
  }

  async function tryGeminiTutorReply(userText, topic) {
    try {
      const lvl = getCurrentLevelObj();
      const prompt = `You are ${getCurrentTutor().name}, a friendly US native English video tutor for a Korean ${lvl.label} student practicing "${topic.enTitle}".
Student just said: "${userText}"
Reply strictly in JSON with keys: "en" (1-2 natural US English sentences at ${lvl.label} level), "ko" (Korean translation), "hints" (array of 2 objects with "en" and "ko" for student's next reply).`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function appendChatMessage(sender, enText, koText, feedback) {
    const row = document.createElement('div');
    row.className = `msg-row ${sender}`;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    const enDiv = document.createElement('div');
    enDiv.textContent = enText;
    bubble.appendChild(enDiv);

    if (sender === 'tutor' && koText) {
      const koSpan = document.createElement('span');
      koSpan.className = 'msg-ko';
      koSpan.textContent = koText;
      bubble.appendChild(koSpan);

      const replay = document.createElement('button');
      replay.type = 'button';
      replay.className = 'msg-replay-btn';
      replay.textContent = '🔊 다시 듣기';
      replay.addEventListener('click', () => speakEnglish(enText, true));
      bubble.appendChild(replay);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'msg-replay-btn';
      saveBtn.style.marginLeft = '6px';
      saveBtn.textContent = '⭐ 표현 저장';
      saveBtn.addEventListener('click', () => saveExpressionToVault(enText, koText));
      bubble.appendChild(saveBtn);
    }

    row.appendChild(bubble);

    if (feedback) {
      const score = Math.min(99, 82 + Math.min(16, enText.split(/\s+/).length * 2));
      const cleanRight = feedback.right.replace(/\s*✓$/, '');
      const fb = document.createElement('div');
      fb.className = 'feedback-card';
      fb.innerHTML = `
        <div class="fb-head">✨ ${escapeHtml(feedback.tip)} <span class="fb-score-pill">전달력 ${score}%</span></div>
        ${feedback.wrong ? `<div class="fb-diff-wrong">${escapeHtml(feedback.wrong)}</div>` : ''}
        <div class="fb-diff-right">${escapeHtml(feedback.right)}</div>
        <div class="fb-actions">
          <button type="button" class="fb-mini-btn fb-listen">🔊 교정 문장 듣기</button>
          <button type="button" class="fb-mini-btn fb-save">⭐ 표현장에 저장</button>
        </div>
      `;
      fb.querySelector('.fb-listen').addEventListener('click', () => speakEnglish(cleanRight, true));
      fb.querySelector('.fb-save').addEventListener('click', () => saveExpressionToVault(cleanRight, feedback.tip));
      row.appendChild(fb);
    }

    chatLog.appendChild(row);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  // ==================== LESSON REPORT ====================
  function showLessonReport() {
    clearAllPendingTimers();
    clearInterval(state.timerInterval);
    stopListeningSafe();
    state.isProcessingTurn = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopWebcam();

    const lvl = getCurrentLevelObj();
    const topic = getCurrentTopic();
    const tutor = getCurrentTutor();

    const baseScore = Math.min(100, 74 + state.totalUserTurns * 4 + Math.min(12, Math.floor(state.totalWordsSpoken / 4)));

    $('reportSubtitle').textContent = `${lvl.emoji} ${lvl.label} · ${topic.title} (${tutor.name} 튜터)`;
    $('repTime').textContent = formatTime(state.callSeconds);
    $('repTurns').textContent = `${state.totalUserTurns}회`;
    $('repWords').textContent = `${state.totalWordsSpoken}단어`;
    $('repScore').textContent = `${baseScore}점`;

    const expBox = $('repExpressions');
    expBox.innerHTML = '';
    (topic.keyExpressions || []).forEach((exp) => {
      const item = document.createElement('div');
      item.className = 'rep-exp-item';

      const wrap = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = exp.en;
      const span = document.createElement('span');
      span.textContent = exp.ko;
      wrap.appendChild(strong);
      wrap.appendChild(span);

      const ico = document.createElement('span');
      ico.textContent = '🔊';

      item.appendChild(wrap);
      item.appendChild(ico);
      item.addEventListener('click', () => speakEnglish(exp.en, true));
      expBox.appendChild(item);
    });

    $('repTutorComment').textContent =
      state.totalUserTurns >= 3
        ? `${tutor.name} 튜터: 오늘 총 ${state.totalWordsSpoken}개의 영어 단어를 막힘없이 말했어요! 오늘 배운 핵심 표현을 소리 내어 3번만 더 복습하면 실전에서 바로 쓸 수 있어요.`
        : `${tutor.name} 튜터: 첫 시작이 정말 좋아요! 다음에는 추천 답변 힌트를 보면서 3턴 이상 끝까지 대화해 보면 실력이 훨씬 빨리 늘 거예요.`;

    reportModal.classList.remove('hidden');
  }

  function exitToLobby() {
    clearAllPendingTimers();
    clearInterval(state.timerInterval);
    stopListeningSafe();
    state.sessionId++;
    state.isProcessingTurn = false;
    state.customTopic = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopWebcam();
    reportModal.classList.add('hidden');
    classroomView.classList.add('hidden');
    lobbyView.classList.remove('hidden');
    renderLobby();
  }

  // ==================== EVENT BINDINGS ====================
  levelGrid.querySelectorAll('.level-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customTopic = null;
      state.level = btn.dataset.level;
      const recTutor = window.SPEAKLIVE_TUTORS.find((t) => t.recommendedLevel === state.level);
      if (recTutor) state.tutorId = recTutor.id;
      renderLobby();
    });
  });

  function syncModeButtonsUI() {
    const chkHF = $('chkHandsFreeLobby');
    const chkSub = $('chkSubwayLobby');
    const btnHF = $('btnModeHandsFree');
    const btnSub = $('btnModeSubway');
    if (chkHF) chkHF.checked = state.handsFreeMode;
    if (chkSub) chkSub.checked = state.subwayMode;
    if (btnHF) btnHF.classList.toggle('active', state.handsFreeMode);
    if (btnSub) btnSub.classList.toggle('active', state.subwayMode);
  }

  function startCustomRoleplay() {
    const input = $('customScenarioInput');
    const scenario = input ? input.value.trim() : '';
    if (!scenario) {
      showMotivationToast('✨ 연습하고 싶은 상황을 입력해 주세요! (예: 뉴욕 카페 주문)');
      if (input) input.focus();
      return;
    }
    state.customTopic = {
      id: 'custom-roleplay',
      icon: '✨',
      title: scenario,
      enTitle: `Custom Roleplay: ${scenario}`,
      desc: '나만의 맞춤형 미국 영어 롤플레이',
      keyExpressions: [
        { en: 'Excuse me, could you help me with this?', ko: '실례합니다, 이것 좀 도와주실 수 있나요?' },
        { en: "I'd really appreciate it!", ko: '정말 감사하겠습니다!' },
        { en: 'Could you say that one more time, please?', ko: '한 번만 다시 말씀해 주시겠어요?' }
      ],
      turns: [
        {
          tutorEn: `Hi! Welcome to our custom US English roleplay! Today we're practicing: "${scenario}". How would you like to start?`,
          tutorKo: `안녕! 나만의 미국 영어 롤플레이에 온 걸 환영해! 오늘 상황은 "${scenario}"이야. 어떻게 시작해 볼까?`,
          hints: [
            { en: 'Hi there! Excuse me, could you help me for a second?', ko: '안녕하세요! 실례지만 잠시 도와주실 수 있나요?' },
            { en: "Hello! I'm ready to practice this situation in English.", ko: '안녕하세요! 이 상황을 영어로 연습할 준비가 됐어요.' }
          ]
        },
        {
          tutorEn: "Of course! I'd be happy to help. Could you tell me a bit more about what you need?",
          tutorKo: '물론이죠! 기꺼이 도와드릴게요. 어떤 게 필요하신지 조금 더 말씀해 주시겠어요?',
          hints: [
            { en: "Sure! I'm looking for the best option for today.", ko: '네! 오늘 가장 좋은 옵션을 찾고 있어요.' },
            { en: "Actually, it's my first time here. What do you recommend?", ko: '사실 여기 처음 왔어요. 어떤 걸 추천하시나요?' }
          ]
        },
        {
          tutorEn: "That makes total sense! Let me take care of that for you right away. Is there anything else you'd like to ask?",
          tutorKo: '완전 이해했어요! 바로 처리해 드릴게요. 더 궁금하거나 요청하실 게 있나요?',
          hints: [
            { en: "No, that's everything! Thank you so much for your help.", ko: '아니요, 그게 다예요! 도와주셔서 정말 감사합니다.' },
            { en: 'Yes, how long will it take from here?', ko: '네, 여기서 얼마나 걸릴까요?' }
          ]
        },
        {
          tutorEn: 'Awesome! You handled this custom scenario like a true native speaker. Great job!',
          tutorKo: '멋져요! 직접 만든 상황을 진짜 원어민처럼 매끄럽게 해냈어요. 정말 잘했어요!',
          hints: [
            { en: 'Thank you! Practicing my own situation was super helpful!', ko: '감사합니다! 제 상황을 직접 연습하니 정말 도움이 됐어요!' }
          ]
        }
      ]
    };
    enterClassroom();
  }

  $('btnStartCall').addEventListener('click', () => { state.customTopic = null; enterClassroom(); });
  const btnHeroStart = $('btnHeroStart');
  if (btnHeroStart) btnHeroStart.addEventListener('click', () => { state.customTopic = null; enterClassroom(); });

  const btnStartCustom = $('btnStartCustomRoleplay');
  if (btnStartCustom) btnStartCustom.addEventListener('click', startCustomRoleplay);

  const chkHF = $('chkHandsFreeLobby');
  if (chkHF) chkHF.addEventListener('change', (e) => {
    state.handsFreeMode = e.target.checked;
    if (state.handsFreeMode) state.subwayMode = false;
    syncModeButtonsUI();
    if (state.handsFreeMode) showMotivationToast('🎧 핸즈프리 모드 ON — 튜터 발화 후 마이크가 자동 켜집니다');
  });

  const chkSub = $('chkSubwayLobby');
  if (chkSub) chkSub.addEventListener('change', (e) => {
    state.subwayMode = e.target.checked;
    if (state.subwayMode) state.handsFreeMode = false;
    syncModeButtonsUI();
    if (state.subwayMode) showMotivationToast('🚇 지하철 무음 모드 ON — 소리 없이 터치로 연습합니다');
  });

  const btnModeHF = $('btnModeHandsFree');
  if (btnModeHF) btnModeHF.addEventListener('click', () => {
    state.handsFreeMode = !state.handsFreeMode;
    if (state.handsFreeMode) state.subwayMode = false;
    syncModeButtonsUI();
    showMotivationToast(state.handsFreeMode ? '🎧 핸즈프리 ON (자동 마이크 전환)' : '🎧 핸즈프리 OFF');
  });

  const btnModeSub = $('btnModeSubway');
  if (btnModeSub) btnModeSub.addEventListener('click', () => {
    state.subwayMode = !state.subwayMode;
    if (state.subwayMode) {
      state.handsFreeMode = false;
      clearTimeout(state.handsFreeTimer);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }
    syncModeButtonsUI();
    showMotivationToast(state.subwayMode ? '🚇 지하철 무음 모드 ON (자막+힌트 연습)' : '🚇 지하철 모드 OFF (음성 복원)');
  });

  const btnOpenVault = $('btnOpenVault');
  if (btnOpenVault) btnOpenVault.addEventListener('click', () => {
    renderVaultModal();
    if (vaultModal) vaultModal.classList.remove('hidden');
  });
  const btnCloseVault = $('btnCloseVault');
  if (btnCloseVault) btnCloseVault.addEventListener('click', () => {
    if (vaultModal) vaultModal.classList.add('hidden');
  });

  $('btnReplayTutor').addEventListener('click', () => speakEnglish(state.lastTutorEn, true));
  $('btnSpeakMic').addEventListener('click', toggleVoiceInput);
  $('btnToggleCam').addEventListener('click', () => {
    if (state.camEnabled) stopWebcam();
    else startWebcam();
  });

  $('btnToggleSub').addEventListener('click', (e) => {
    state.subtitlesOn = !state.subtitlesOn;
    e.currentTarget.classList.toggle('active', state.subtitlesOn);
    e.currentTarget.textContent = state.subtitlesOn ? '자막' : '자막 꺼짐';
    updateSubtitles();
  });

  $('btnToggleKo').addEventListener('click', (e) => {
    state.koreanOn = !state.koreanOn;
    e.currentTarget.classList.toggle('active', state.koreanOn);
    e.currentTarget.textContent = state.koreanOn ? '해석' : '해석 꺼짐';
    updateSubtitles();
  });

  $('btnToggleHints').addEventListener('click', (e) => {
    state.hintsOn = !state.hintsOn;
    e.currentTarget.classList.toggle('active', state.hintsOn);
    hintTray.classList.toggle('hidden', !state.hintsOn);
  });

  speedSelect.addEventListener('change', (e) => {
    state.speechRate = parseFloat(e.target.value) || 1.0;
  });

  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = userTextInput.value.trim();
    if (!val) return;
    userTextInput.value = '';
    handleUserReply(val);
  });

  $('btnEndCall').addEventListener('click', showLessonReport);
  $('btnEndCallTop').addEventListener('click', showLessonReport);
  $('btnRetryLesson').addEventListener('click', enterClassroom);
  $('btnBackToLobby').addEventListener('click', exitToLobby);

  // Settings Modal
  $('btnOpenSettings').addEventListener('click', () => {
    geminiKeyInput.value = state.geminiApiKey;
    settingsModal.classList.remove('hidden');
  });
  $('btnCloseSettings').addEventListener('click', () => settingsModal.classList.add('hidden'));
  $('btnSaveSettings').addEventListener('click', () => {
    state.geminiApiKey = geminiKeyInput.value.trim();
    safeStorage.set('speaklive_gemini_key', state.geminiApiKey);
    settingsModal.classList.add('hidden');
    showMotivationToast('⚙️ 설정이 저장되었습니다.');
  });
  $('btnClearKey').addEventListener('click', () => {
    state.geminiApiKey = '';
    geminiKeyInput.value = '';
    safeStorage.remove('speaklive_gemini_key');
    showMotivationToast('⚙️ API 키가 초기화되었습니다.');
  });

  // Backdrop click & ESC key to close utility modals
  [settingsModal, vaultModal].forEach((modal) => {
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (settingsModal) settingsModal.classList.add('hidden');
      if (vaultModal) vaultModal.classList.add('hidden');
    }
  });

  // Init
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {};
  }
  initSpeechRecognition();
  updateDailyStreakUI();
  renderLobby();
})();
