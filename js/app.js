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

  function getWeekKey() {
    const d = new Date();
    const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
    return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function getProfilePrefix(profileId) {
    return `speaklive_${profileId || 'default'}_`;
  }

  function loadSafeVault(profileId) {
    const p = getProfilePrefix(profileId);
    let raw = safeStorage.getJSON(`${p}vault`, null);
    if (raw === null && profileId === 'default') {
      raw = safeStorage.getJSON('speaklive_vault', []);
    }
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => item && typeof item.en === 'string' && item.en.trim())
      .map((item) => ({
        en: item.en.trim(),
        ko: typeof item.ko === 'string' ? item.ko : '',
        intervalDays: Number.isFinite(Number(item.intervalDays)) ? Number(item.intervalDays) : 0,
        nextReviewAt: Number.isFinite(Number(item.nextReviewAt)) ? Number(item.nextReviewAt) : 0
      }))
      .slice(0, 80);
  }

  function loadDailyAndStreak(profileId) {
    const p = getProfilePrefix(profileId);
    const today = getTodayKey();
    const thisWeek = getWeekKey();
    const lastDay = safeStorage.get(`${p}last_day`, profileId === 'default' ? safeStorage.get('speaklive_last_day', '') : '');
    const lastWeek = safeStorage.get(`${p}last_week`, '');
    let daily = safeStorage.getNumber(`${p}daily_sentences`, profileId === 'default' ? safeStorage.getNumber('speaklive_daily_sentences', 0) : 0);
    let streak = Math.max(1, safeStorage.getNumber(`${p}streak_days`, profileId === 'default' ? safeStorage.getNumber('speaklive_streak_days', 1) : 1));
    let weekly = safeStorage.getNumber(`${p}weekly_sentences`, profileId === 'default' ? safeStorage.getNumber('speaklive_weekly_sentences', 0) : 0);
    const savedStrength = safeStorage.get(`${p}feedback_strength`, 'balanced');
    const feedbackStrength = ['soft', 'balanced', 'strict'].includes(savedStrength) ? savedStrength : 'balanced';

    if (lastDay && lastDay !== today) {
      const prev = new Date(lastDay);
      const curr = new Date(today);
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      daily = 0;
      streak = diffDays === 1 ? streak + 1 : 1;
      safeStorage.set(`${p}daily_sentences`, 0);
      safeStorage.set(`${p}streak_days`, streak);
    }
    if (lastWeek && lastWeek !== thisWeek) {
      weekly = 0;
      safeStorage.set(`${p}weekly_sentences`, 0);
    }
    safeStorage.set(`${p}last_day`, today);
    safeStorage.set(`${p}last_week`, thisWeek);
    return { daily, streak, weekly, feedbackStrength };
  }

  const initialProfileId = safeStorage.get('speaklive_active_profile', 'default');
  const initialProgress = loadDailyAndStreak(initialProfileId);

  const state = {
    profileId: initialProfileId,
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
    lipSyncInterval: null,
    sessionId: 0,
    isProcessingTurn: false,
    subtitlesOn: true,
    koreanOn: true,
    hintsOn: true,
    feedbackStrength: initialProgress.feedbackStrength,
    speechRate: 0.85,
    lastTutorEn: '',
    lastTutorKo: '',
    mediaStream: null,
    camEnabled: false,
    isListening: false,
    recognition: null,
    conversationHistory: [],
    sessionWeaknesses: {},
    currentMissions: [],
    geminiApiKey: safeStorage.get('speaklive_gemini_key', ''),
    dailySentences: initialProgress.daily,
    streakDays: initialProgress.streak,
    weeklySentences: initialProgress.weekly,
    handsFreeMode: false,
    subwayMode: false,
    customTopic: null,
    savedVault: loadSafeVault(initialProfileId),
    srsRevealed: false
  };

  function clearAllPendingTimers() {
    clearTimeout(state.pendingTurnTimer);
    clearTimeout(state.pendingReportTimer);
    clearTimeout(state.handsFreeTimer);
    clearInterval(state.lipSyncInterval);
    state.pendingTurnTimer = null;
    state.pendingReportTimer = null;
    state.handsFreeTimer = null;
    state.lipSyncInterval = null;
    setTutorMouthOpen(false);
  }

  function setTutorMouthOpen(open) {
    const mouth = document.getElementById('tutorMouth');
    if (!mouth) return;
    mouth.setAttribute('d', open ? 'M95 120 Q110 144 125 120 Q110 128 95 120 Z' : 'M95 122 Q110 136 125 122');
    mouth.setAttribute('fill', open ? '#9f1239' : 'none');
  }

  function startLipSync() {
    clearInterval(state.lipSyncInterval);
    let toggle = false;
    state.lipSyncInterval = setInterval(() => {
      toggle = !toggle;
      setTutorMouthOpen(toggle);
    }, 155);
  }

  function stopLipSync() {
    clearInterval(state.lipSyncInterval);
    state.lipSyncInterval = null;
    setTutorMouthOpen(false);
  }

  function getDueSrsItems() {
    const now = Date.now();
    return state.savedVault.filter((item) => !item.nextReviewAt || item.nextReviewAt <= now);
  }

  function switchProfile(newProfileId) {
    state.profileId = newProfileId || 'default';
    safeStorage.set('speaklive_active_profile', state.profileId);
    const prog = loadDailyAndStreak(state.profileId);
    state.dailySentences = prog.daily;
    state.streakDays = prog.streak;
    state.weeklySentences = prog.weekly;
    state.feedbackStrength = prog.feedbackStrength;
    state.savedVault = loadSafeVault(state.profileId);

    const fbSel = $('feedbackStrengthSelect');
    if (fbSel) fbSel.value = state.feedbackStrength;

    if (state.profileId === 'elem') state.level = 'elementary';
    else if (state.profileId === 'mid') state.level = 'middle';
    else if (state.profileId === 'adult') state.level = 'high';

    const recTutor = window.SPEAKLIVE_TUTORS.find((t) => t.recommendedLevel === state.level);
    if (recTutor) state.tutorId = recTutor.id;
    state.customTopic = null;

    updateDailyStreakUI();
    renderLobby();
    showMotivationToast('👤 학습 프로필이 전환되었습니다!');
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
      state.savedVault.unshift({
        en: cleanEn,
        ko: String(ko || '미국 원어민 추천 표현').trim(),
        intervalDays: 0,
        nextReviewAt: 0
      });
      state.savedVault = state.savedVault.slice(0, 80);
      safeStorage.set(`${getProfilePrefix(state.profileId)}vault`, JSON.stringify(state.savedVault));
      updateDailyStreakUI();
      showMotivationToast('⭐ 내 미국 영어 표현장에 저장했어요!');
    } else {
      showMotivationToast('✓ 이미 표현장에 저장된 문장이에요!');
    }
  }

  function removeExpressionFromVault(index) {
    if (index < 0 || index >= state.savedVault.length) return;
    state.savedVault.splice(index, 1);
    safeStorage.set(`${getProfilePrefix(state.profileId)}vault`, JSON.stringify(state.savedVault));
    updateDailyStreakUI();
    renderVaultModal();
    renderSrsFlashcard();
  }

  function rateSrsItem(en, days) {
    const target = state.savedVault.find((item) => item.en === en);
    if (!target) return;
    target.intervalDays = days;
    target.nextReviewAt = Date.now() + days * 24 * 60 * 60 * 1000;
    safeStorage.set(`${getProfilePrefix(state.profileId)}vault`, JSON.stringify(state.savedVault));
    state.srsRevealed = false;
    showMotivationToast(`🃏 복습 완료! ${days}일 뒤에 다시 복습할게요.`);
    renderVaultModal();
    renderSrsFlashcard();
  }

  function renderSrsFlashcard() {
    const area = document.getElementById('srsCardArea');
    const dueBadge = document.getElementById('srsDueBadge');
    const due = getDueSrsItems();
    if (dueBadge) dueBadge.textContent = String(due.length);
    if (!area) return;
    area.innerHTML = '';

    if (state.savedVault.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'rep-comment';
      msg.textContent = '표현장에 저장된 문장이 없어요. 먼저 수업 중 ⭐ 표현 저장을 눌러 문장을 모아보세요!';
      area.appendChild(msg);
      return;
    }

    if (due.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'rep-comment';
      msg.textContent = '🎉 오늘 복습할 SRS 카드를 모두 완료했어요! 내일 또는 새 표현을 저장한 뒤 다시 도전하세요.';
      area.appendChild(msg);
      return;
    }

    const current = due[0];
    const card = document.createElement('div');
    card.className = 'srs-card';

    const label = document.createElement('div');
    label.className = 'srs-prompt-label';
    label.textContent = `남은 복습 카드 ${due.length}장 · 영어로 말해보세요!`;
    card.appendChild(label);

    const koPrompt = document.createElement('div');
    koPrompt.className = 'srs-ko-prompt';
    koPrompt.textContent = current.ko || '이 상황을 미국 영어로 어떻게 말할까요?';
    card.appendChild(koPrompt);

    if (!state.srsRevealed) {
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'btn-primary';
      revealBtn.textContent = '🔊 정답 확인 & 미국식 발음 듣기';
      revealBtn.addEventListener('click', () => {
        state.srsRevealed = true;
        speakEnglish(current.en, true, 0.92);
        renderSrsFlashcard();
      });
      card.appendChild(revealBtn);
    } else {
      const ans = document.createElement('div');
      ans.className = 'srs-en-answer';
      ans.textContent = current.en;
      card.appendChild(ans);

      const shadowBtn = document.createElement('button');
      shadowBtn.type = 'button';
      shadowBtn.className = 'btn-ghost-sm';
      shadowBtn.style.marginBottom = '12px';
      shadowBtn.textContent = '🗣️ 0.8x 천천히 따라 말하기';
      shadowBtn.addEventListener('click', () => speakEnglish(current.en, true, 0.78));
      card.appendChild(shadowBtn);

      const rateRow = document.createElement('div');
      rateRow.className = 'srs-rate-row';
      [
        { label: '어려움\n(1일)', days: 1 },
        { label: '보통\n(3일)', days: 3 },
        { label: '쉬움\n(7일)', days: 7 },
        { label: '완벽\n(14일)', days: 14 }
      ].forEach((opt) => {
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = 'srs-rate-btn';
        rb.textContent = opt.label;
        rb.addEventListener('click', () => rateSrsItem(current.en, opt.days));
        rateRow.appendChild(rb);
      });
      card.appendChild(rateRow);
    }

    area.appendChild(card);
  }

  function renderVaultModal() {
    const list = document.getElementById('vaultList');
    const dueBadge = document.getElementById('srsDueBadge');
    if (dueBadge) dueBadge.textContent = String(getDueSrsItems().length);
    if (!list) return;
    list.innerHTML = '';

    if (state.savedVault.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rep-comment';
      empty.textContent = '아직 저장한 표현이 없어요. 화상 수업 중 튜터 문장이나 교정 카드의 ⭐ 저장 버튼을 눌러보세요!';
      list.appendChild(empty);
      return;
    }

    const now = Date.now();
    state.savedVault.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'rep-exp-item';

      const textBtn = document.createElement('button');
      textBtn.type = 'button';
      textBtn.className = 'rep-exp-text-btn';
      textBtn.setAttribute('aria-label', `${item.en} 발음 듣기`);
      const strong = document.createElement('strong');
      strong.textContent = item.en;
      const span = document.createElement('span');
      const dueTxt = !item.nextReviewAt || item.nextReviewAt <= now
        ? ' · 🔔 오늘 복습'
        : ` · ${item.intervalDays}일 주기`;
      span.textContent = `${item.ko}${dueTxt}`;
      textBtn.appendChild(strong);
      textBtn.appendChild(span);
      textBtn.addEventListener('click', () => speakEnglish(item.en, true));

      const actionWrap = document.createElement('div');
      actionWrap.style.display = 'flex';
      actionWrap.style.gap = '6px';
      actionWrap.style.flexShrink = '0';

      const listenBtn = document.createElement('button');
      listenBtn.type = 'button';
      listenBtn.className = 'btn-ghost-sm';
      listenBtn.textContent = '🔊';
      listenBtn.setAttribute('aria-label', '다시 듣기');
      listenBtn.title = '다시 듣기';
      listenBtn.addEventListener('click', () => speakEnglish(item.en, true));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost-sm';
      delBtn.textContent = '🗑️';
      delBtn.setAttribute('aria-label', '표현 삭제');
      delBtn.title = '삭제';
      delBtn.addEventListener('click', () => removeExpressionFromVault(idx));

      actionWrap.appendChild(listenBtn);
      actionWrap.appendChild(delBtn);

      row.appendChild(textBtn);
      row.appendChild(actionWrap);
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

  function speakEnglish(text, forceAudio = false, overrideRate = null) {
    if (state.subwayMode && !forceAudio) {
      tutorStatusText.textContent = '🚇 지하철 무음 모드';
      return;
    }
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    clearTimeout(state.handsFreeTimer);
    stopLipSync();

    const tutor = getCurrentTutor();
    const mySession = state.sessionId;
    const utter = new SpeechSynthesisUtterance(String(text ?? ''));
    utter.lang = 'en-US';
    utter.rate = overrideRate !== null ? overrideRate : state.speechRate;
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
      startLipSync();
      tutorStatusText.textContent = overrideRate !== null
        ? '🗣️ 0.8x 섀도잉 듣기...'
        : (state.handsFreeMode ? '🎧 핸즈프리 말하는 중...' : '말하는 중...');
    };
    utter.onend = () => {
      tutorVideoFrame.classList.remove('speaking');
      stopLipSync();
      if (state.sessionId !== mySession) return;
      tutorStatusText.textContent = '듣는 중';
      if (overrideRate === null && state.handsFreeMode && !state.subwayMode && !classroomView.classList.contains('hidden') && reportModal.classList.contains('hidden')) {
        state.handsFreeTimer = setTimeout(() => {
          if (state.sessionId === mySession && state.handsFreeMode && !state.isListening && !state.isProcessingTurn && state.recognition) {
            toggleVoiceInput();
          }
        }, 450);
      }
    };
    utter.onerror = () => {
      tutorVideoFrame.classList.remove('speaking');
      stopLipSync();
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

  function initMissionsForTopic(topic) {
    state.currentMissions = [
      { id: 1, label: '① 첫인사 및 상황 시작', done: false },
      { id: 2, label: '② 완전한 문장(5단어+) 말하기', done: false },
      { id: 3, label: `③ "${topic.title}" 3턴 이상 완주`, done: false }
    ];
    renderMissionBar();
  }

  function renderMissionBar() {
    const bar = $('missionChecklistBar');
    if (!bar) return;
    bar.innerHTML = '';
    state.currentMissions.forEach((m) => {
      const pill = document.createElement('span');
      pill.className = `mission-pill${m.done ? ' done' : ''}`;
      pill.textContent = `${m.done ? '✓ ' : '○ '}${m.label}`;
      bar.appendChild(pill);
    });
  }

  function updateMissionProgress(wordCount) {
    let changed = false;
    if (!state.currentMissions[0].done && state.totalUserTurns >= 1) {
      state.currentMissions[0].done = true;
      changed = true;
    }
    if (!state.currentMissions[1].done && wordCount >= 5) {
      state.currentMissions[1].done = true;
      changed = true;
      showMotivationToast('🎯 미션 달성: 완전한 영어 문장 말하기!');
    }
    if (!state.currentMissions[2].done && state.totalUserTurns >= 3) {
      state.currentMissions[2].done = true;
      changed = true;
      showMotivationToast('🏆 미션 올클리어! 3턴 이상 대화를 이어갔어요!');
    }
    if (changed) renderMissionBar();
  }

  // ==================== CLASSROOM FLOW & AI FEEDBACK ====================
  function enterClassroom() {
    clearAllPendingTimers();
    stopListeningSafe();
    state.sessionId++;
    state.isProcessingTurn = false;
    state.sessionWeaknesses = {};

    const lvl = getCurrentLevelObj();
    const tutor = getCurrentTutor();
    const topic = getCurrentTopic();

    state.turnIndex = 0;
    state.totalUserTurns = 0;
    state.totalWordsSpoken = 0;
    state.callSeconds = 0;
    state.speechRate = lvl.defaultSpeed;
    state.conversationHistory = [];
    initMissionsForTopic(topic);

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

  function recordWeakness(category) {
    if (!category) return;
    state.sessionWeaknesses[category] = (state.sessionWeaknesses[category] || 0) + 1;
  }

  function analyzeUserEnglish(text) {
    const clean = text.trim();
    const words = clean.split(/\s+/).filter(Boolean);
    const lower = clean.toLowerCase();
    const mode = state.feedbackStrength;

    if (/\bi\s+like\s+play\b/i.test(lower)) {
      recordWeakness('동사 형태 (like + -ing)');
      return {
        tip: '문법 교정 · like 뒤에는 -ing 형태가 자연스러워요!',
        wrong: clean,
        right: clean.replace(/like\s+play/i, 'like playing')
      };
    }
    if (/\bi\s+go\s+to\s+home\b/i.test(lower)) {
      recordWeakness('전치사 습관 (go home)');
      return {
        tip: '미국식 표현 교정 · home 앞에는 to를 빼고 말해요!',
        wrong: clean,
        right: clean.replace(/go\s+to\s+home/i, 'go home')
      };
    }
    if (/\bi\s+am\s+agree\b/i.test(lower)) {
      recordWeakness('be동사 중복 (I agree)');
      return {
        tip: '문법 교정 · agree는 동사라서 am 없이 바로 써요!',
        wrong: clean,
        right: clean.replace(/i\s+am\s+agree/i, 'I agree')
      };
    }
    if (/\b(i want|give me)\s+(?!a\b|an\b|the\b|some\b|to\b|my\b)/i.test(lower) && words.length <= 5) {
      recordWeakness('공손한 요청 / 관사 (a/an)');
      return {
        tip: '미국식 공손 표현 · "Could I get a ...?"가 훨씬 자연스러워요!',
        wrong: clean,
        right: clean.replace(/^(i want|give me)\s+/i, 'Could I get a ')
      };
    }
    if (words.length <= 2) {
      recordWeakness('단답형 답변 (문장 확장)');
      return {
        tip: '스픽 팁 · 한 문장으로 길게 말해보세요!',
        wrong: clean,
        right: state.level === 'elementary'
          ? `Yes, I really like ${clean}!`
          : `I think ${clean} is really great.`
      };
    }
    if (mode === 'strict' && words.length < 8) {
      recordWeakness('원어민 어휘 확장 (Strict)');
      return {
        tip: '엄격 교정 · 미국 원어민처럼 완곡 표현을 덧붙여 보세요!',
        wrong: clean,
        right: `Actually, ${clean.charAt(0).toLowerCase() + clean.slice(1)} — what do you think?`
      };
    }
    if (mode !== 'soft' && state.level === 'high' && words.length < 7) {
      recordWeakness('고급 연결어 활용');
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
    const p = getProfilePrefix(state.profileId);
    safeStorage.set(`${p}daily_sentences`, state.dailySentences);
    safeStorage.set(`${p}weekly_sentences`, state.weeklySentences);
    safeStorage.set(`${p}last_day`, getTodayKey());
    updateDailyStreakUI();
    updateMissionProgress(wordCount);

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
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const lvl = getCurrentLevelObj();
      const prompt = `You are ${getCurrentTutor().name}, a friendly US native English video tutor for a Korean ${lvl.label} student practicing "${topic.enTitle}". Feedback strictness: ${state.feedbackStrength}.
Student just said: "${userText}"
Reply strictly in raw JSON (no markdown fences) with keys: "en" (1-2 natural US English sentences at ${lvl.label} level), "ko" (Korean translation), "hints" (array of 2 objects with "en" and "ko" for student's next reply).`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller ? controller.signal : undefined,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (!res.ok) {
        showMotivationToast('⚠️ Gemini 응답 오류 — 기본 미국 원어민 튜터로 이어갑니다');
        return null;
      }
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) return null;
      const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      return JSON.parse(cleaned);
    } catch (err) {
      const msg = err && err.name === 'AbortError'
        ? '⏱️ Gemini 응답 시간 초과 — 기본 튜터로 자동 전환했어요'
        : '⚠️ Gemini 연결 실패 — 기본 튜터로 자동 전환했어요';
      showMotivationToast(msg);
      return null;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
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

    if (sender === 'tutor') {
      if (koText) {
        const koSpan = document.createElement('span');
        koSpan.className = 'msg-ko';
        koSpan.textContent = koText;
        bubble.appendChild(koSpan);
      }

      const replay = document.createElement('button');
      replay.type = 'button';
      replay.className = 'msg-replay-btn';
      replay.textContent = '🔊 다시 듣기';
      replay.addEventListener('click', () => speakEnglish(enText, true));
      bubble.appendChild(replay);

      const shadowBtn = document.createElement('button');
      shadowBtn.type = 'button';
      shadowBtn.className = 'msg-replay-btn';
      shadowBtn.style.marginLeft = '6px';
      shadowBtn.textContent = '🗣️ 0.8x 섀도잉';
      shadowBtn.addEventListener('click', () => speakEnglish(enText, true, 0.78));
      bubble.appendChild(shadowBtn);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'msg-replay-btn';
      saveBtn.style.marginLeft = '6px';
      saveBtn.textContent = '⭐ 표현 저장';
      saveBtn.addEventListener('click', () => saveExpressionToVault(enText, koText || '미국 원어민 튜터 표현'));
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
          <button type="button" class="fb-mini-btn fb-listen">🔊 1.0x 듣기</button>
          <button type="button" class="fb-mini-btn fb-shadow">🗣️ 0.8x 섀도잉</button>
          <button type="button" class="fb-mini-btn fb-save">⭐ 표현장</button>
        </div>
      `;
      fb.querySelector('.fb-listen').addEventListener('click', () => speakEnglish(cleanRight, true, 1.0));
      fb.querySelector('.fb-shadow').addEventListener('click', () => speakEnglish(cleanRight, true, 0.78));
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
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'rep-exp-item';
      item.setAttribute('aria-label', `${exp.en} 발음 듣기`);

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

    const weaknessBox = $('repWeaknessBox');
    if (weaknessBox) {
      weaknessBox.innerHTML = '';
      const entries = Object.entries(state.sessionWeaknesses);
      if (entries.length === 0) {
        const good = document.createElement('div');
        good.className = 'weakness-item good';
        good.textContent = '✓ 문법·표현 오류 없이 아주 깔끔하게 말했어요! 다음엔 엄격(Strict) 교정 모드에 도전해 보세요.';
        weaknessBox.appendChild(good);
      } else {
        entries.sort((a, b) => b[1] - a[1]).forEach(([cat, cnt]) => {
          const item = document.createElement('div');
          item.className = 'weakness-item';
          const left = document.createElement('span');
          left.textContent = `📌 ${cat}`;
          const right = document.createElement('strong');
          right.textContent = `${cnt}회 감지`;
          item.appendChild(left);
          item.appendChild(right);
          weaknessBox.appendChild(item);
        });
      }
    }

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

  const customScenarioInput = $('customScenarioInput');
  if (customScenarioInput) {
    customScenarioInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        startCustomRoleplay();
      }
    });
  }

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

  const profileSelect = $('profileSelect');
  if (profileSelect) {
    profileSelect.value = state.profileId;
    profileSelect.addEventListener('change', (e) => switchProfile(e.target.value));
  }

  const feedbackStrengthSelect = $('feedbackStrengthSelect');
  if (feedbackStrengthSelect) {
    feedbackStrengthSelect.value = state.feedbackStrength;
    feedbackStrengthSelect.addEventListener('change', (e) => {
      state.feedbackStrength = e.target.value;
      safeStorage.set(`${getProfilePrefix(state.profileId)}feedback_strength`, state.feedbackStrength);
      showMotivationToast(`✨ AI 교정 강도: ${e.target.options[e.target.selectedIndex].text}`);
    });
  }

  const tabVaultList = $('tabVaultList');
  const tabVaultSRS = $('tabVaultSRS');
  const vaultListPane = $('vaultListPane');
  const vaultSrsPane = $('vaultSrsPane');

  if (tabVaultList && tabVaultSRS) {
    tabVaultList.addEventListener('click', () => {
      tabVaultList.classList.add('active');
      tabVaultSRS.classList.remove('active');
      vaultListPane.classList.remove('hidden');
      vaultSrsPane.classList.add('hidden');
      renderVaultModal();
    });
    tabVaultSRS.addEventListener('click', () => {
      tabVaultSRS.classList.add('active');
      tabVaultList.classList.remove('active');
      vaultSrsPane.classList.remove('hidden');
      vaultListPane.classList.add('hidden');
      state.srsRevealed = false;
      renderSrsFlashcard();
    });
  }

  const btnOpenVault = $('btnOpenVault');
  if (btnOpenVault) btnOpenVault.addEventListener('click', () => {
    renderVaultModal();
    renderSrsFlashcard();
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
