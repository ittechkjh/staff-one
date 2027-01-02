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

  function loadApiUsage() {
    const today = getTodayKey();
    const raw = safeStorage.getJSON('speaklive_api_usage', null);
    const base = {
      day: today,
      todayReq: 0,
      todayInputTokens: 0,
      todayOutputTokens: 0,
      todayTotalTokens: 0,
      totalReq: 0,
      totalTokens: 0
    };
    if (!raw || typeof raw !== 'object') return base;
    const isSameDay = raw.day === today;
    return {
      day: today,
      todayReq: isSameDay ? Math.max(0, Number(raw.todayReq) || 0) : 0,
      todayInputTokens: isSameDay ? Math.max(0, Number(raw.todayInputTokens) || 0) : 0,
      todayOutputTokens: isSameDay ? Math.max(0, Number(raw.todayOutputTokens) || 0) : 0,
      todayTotalTokens: isSameDay ? Math.max(0, Number(raw.todayTotalTokens) || 0) : 0,
      totalReq: Math.max(0, Number(raw.totalReq) || 0),
      totalTokens: Math.max(0, Number(raw.totalTokens) || 0)
    };
  }

  function saveApiUsage() {
    safeStorage.set('speaklive_api_usage', JSON.stringify(state.apiUsage));
  }

  function recordGeminiUsage(usageMeta, promptLen, replyLen) {
    const today = getTodayKey();
    if (state.apiUsage.day !== today) {
      state.apiUsage.day = today;
      state.apiUsage.todayReq = 0;
      state.apiUsage.todayInputTokens = 0;
      state.apiUsage.todayOutputTokens = 0;
      state.apiUsage.todayTotalTokens = 0;
    }
    const inTok = Number(usageMeta?.promptTokenCount) || Math.ceil((promptLen || 0) / 4);
    const outTok = Number(usageMeta?.candidatesTokenCount) || Math.ceil((replyLen || 0) / 4);
    const totTok = Number(usageMeta?.totalTokenCount) || (inTok + outTok);

    state.apiUsage.todayReq += 1;
    state.apiUsage.todayInputTokens += inTok;
    state.apiUsage.todayOutputTokens += outTok;
    state.apiUsage.todayTotalTokens += totTok;
    state.apiUsage.totalReq += 1;
    state.apiUsage.totalTokens += totTok;
    saveApiUsage();
    updateApiUsageUI();
    updateAiModeNotice();
  }

  function updateApiUsageUI() {
    const u = state.apiUsage;
    const elTodayReq = $('usageTodayReq');
    const elTodayTok = $('usageTodayTok');
    const elTotalReq = $('usageTotalReq');
    const elTotalTok = $('usageTotalTok');
    const elBreak = $('usageTokenBreakdown');
    const elQuota = $('usageQuotaNote');
    const elBar = $('usageBarFill');

    if (elTodayReq) elTodayReq.textContent = `${u.todayReq.toLocaleString()}회`;
    if (elTodayTok) elTodayTok.textContent = u.todayTotalTokens.toLocaleString();
    if (elTotalReq) elTotalReq.textContent = `${u.totalReq.toLocaleString()}회`;
    if (elTotalTok) elTotalTok.textContent = u.totalTokens.toLocaleString();
    if (elBreak) elBreak.textContent = `오늘 입력 ${u.todayInputTokens.toLocaleString()} · 출력 ${u.todayOutputTokens.toLocaleString()} 토큰`;

    // 모델별 Google AI Studio 무료 티어 일일 참고치 (앱 자체 제한 없음)
    const refLimit = /lite/i.test(state.geminiModel) ? 1000 : 250;
    const pct = Math.min(100, Math.round((u.todayReq / refLimit) * 100));
    if (elQuota) elQuota.textContent = `앱 제한 없음 · 무료 참고(${refLimit.toLocaleString()}회) ${pct}%`;
    if (elBar) elBar.style.width = `${pct}%`;
  }

  const ALLOWED_GEMINI_MODELS = [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite'
  ];
  const savedGeminiModel = safeStorage.get('speaklive_gemini_model', 'gemini-4-hydrogen');
  // Migrate retired gemini-2.x models automatically to working gemini-4-hydrogen
  const initialGeminiModel = ALLOWED_GEMINI_MODELS.includes(savedGeminiModel) ? savedGeminiModel : 'gemini-4-hydrogen';
  if (savedGeminiModel && !ALLOWED_GEMINI_MODELS.includes(savedGeminiModel)) {
    safeStorage.set('speaklive_gemini_model', initialGeminiModel);
  }

  const savedGeminiKey = safeStorage.get('speaklive_gemini_key', '');
  const savedAiAudioPref = safeStorage.get('speaklive_ai_audio_mode', '');
  const initialAiAudioMode = savedAiAudioPref === ''
    ? Boolean(savedGeminiKey)
    : savedAiAudioPref === '1';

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
    sttSilenceTimer: null,
    sttBufferFinal: '',
    sttBufferInterim: '',
    lipSyncInterval: null,
    micMeterRaf: null,
    micAudioCtx: null,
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
    geminiApiKey: savedGeminiKey,
    geminiModel: initialGeminiModel,
    lastLatencyMs: 0,
    apiUsage: loadApiUsage(),
    dailySentences: initialProgress.daily,
    streakDays: initialProgress.streak,
    weeklySentences: initialProgress.weekly,
    handsFreeMode: false,
    subwayMode: false,
    aiAudioMode: initialAiAudioMode,
    aiAudioRecorder: null,
    aiAudioStream: null,
    aiAudioChunks: [],
    reverseRoleplay: false,
    hintStep: 3,
    currentTurnHints: [],
    consecutiveStruggles: 0,
    consecutiveFluency: 0,
    abRecording: false,
    customTopic: null,
    savedVault: loadSafeVault(initialProfileId),
    srsRevealed: false
  };

  function clearAllPendingTimers() {
    clearTimeout(state.pendingTurnTimer);
    clearTimeout(state.pendingReportTimer);
    clearTimeout(state.handsFreeTimer);
    clearTimeout(state.sttSilenceTimer);
    clearInterval(state.lipSyncInterval);
    state.pendingTurnTimer = null;
    state.pendingReportTimer = null;
    state.handsFreeTimer = null;
    state.sttSilenceTimer = null;
    state.lipSyncInterval = null;
    setTutorMouthOpen(false);
    stopMicMeter();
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
  const geminiModelSelect = $('geminiModelSelect');
  const aiModeNotice = $('aiModeNotice');

  function updateAiModeNotice() {
    if (!aiModeNotice) return;
    if (state.geminiApiKey) {
      const u = state.apiUsage;
      const latTxt = state.lastLatencyMs > 0 ? ` · ⚡ ${(state.lastLatencyMs / 1000).toFixed(1)}초` : '';
      aiModeNotice.textContent = `🤖 Gemini (${state.geminiModel}${latTxt}) · 오늘 ${u.todayReq}회 / ${u.todayTotalTokens.toLocaleString()}토큰`;
    } else {
      aiModeNotice.textContent = '💡 API 키 미설정: 고정 대본 모드로 진행 중 (⚙️ 설정에서 Gemini 키 입력 시 질문·자유응답 활성화)';
    }
  }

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
        <img class="tutor-thumb-img" src="${escapeHtml(t.avatar || 'assets/tutor-emma.jpg')}" alt="${escapeHtml(t.name)} 미국 원어민 튜터" />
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

  // ==================== SPEECH RECOGNITION (STT — Interim Live + Silence Auto-Send) ====================
  function flushSttTranscript() {
    clearTimeout(state.sttSilenceTimer);
    state.sttSilenceTimer = null;
    const combined = `${state.sttBufferFinal} ${state.sttBufferInterim}`.trim();
    state.sttBufferFinal = '';
    state.sttBufferInterim = '';
    stopListeningSafe();
    if (combined) {
      handleUserReply(combined);
    }
  }

  function updateLiveSttBar(show, text) {
    const bar = $('liveSttBar');
    const txt = $('liveSttText');
    if (bar) bar.classList.toggle('hidden', !show);
    if (txt && text !== undefined) txt.textContent = text;
  }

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
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    rec.onstart = () => {
      state.isListening = true;
      state.sttBufferFinal = '';
      state.sttBufferInterim = '';
      btnSpeakMic.classList.add('listening');
      micLiveIndicator.classList.add('listening');
      micBtnLabel.textContent = '말하는 중...';
      updateLiveSttBar(true, '🎙️ 듣고 있어요... 편하게 영어로 말씀하세요 (말 끝나면 자동 전송)');
    };

    rec.onresult = (e) => {
      // Rebuild cleanly from index 0 to prevent Android Chrome duplicate-word bugs
      let finalAll = '';
      let interimAll = '';
      for (let i = 0; i < e.results.length; i++) {
        const resList = e.results[i];
        let best = resList[0];
        for (let a = 1; a < resList.length; a++) {
          if ((resList[a].confidence || 0) > (best.confidence || 0) && /[a-zA-Z]/.test(resList[a].transcript)) {
            best = resList[a];
          }
        }
        const seg = best ? best.transcript.trim() : '';
        if (!seg) continue;
        if (resList.isFinal) finalAll += `${seg} `;
        else interimAll += `${seg} `;
      }
      state.sttBufferFinal = finalAll.trim();
      state.sttBufferInterim = interimAll.trim();

      const preview = `${state.sttBufferFinal} ${state.sttBufferInterim}`.trim();
      if (preview) {
        updateLiveSttBar(true, `🎙️ "${preview}"`);
        clearTimeout(state.sttSilenceTimer);
        state.sttSilenceTimer = setTimeout(() => {
          flushSttTranscript();
        }, 1400);
      }
    };

    rec.onerror = (e) => {
      const code = e && e.error ? e.error : '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        showMotivationToast('🎙️ 마이크 권한이 차단되어 있어요. 브라우저 주소창 자물쇠에서 마이크를 허용해 주세요!');
      } else if (code === 'audio-capture') {
        showMotivationToast('🎙️ 연결된 마이크를 찾을 수 없어요. 하단 텍스트 입력창으로도 대화할 수 있어요!');
      } else if (code === 'no-speech') {
        showMotivationToast('🎙️ 목소리가 잘 안 들렸어요. 마이크 가까이에서 한 번 더 말씀해 보세요!');
      }
      stopListeningUI();
    };

    rec.onend = () => {
      const leftover = `${state.sttBufferFinal} ${state.sttBufferInterim}`.trim();
      if (leftover && !state.isProcessingTurn && !classroomView.classList.contains('hidden')) {
        flushSttTranscript();
      } else {
        stopListeningUI();
      }
    };

    state.recognition = rec;
  }

  function stopListeningSafe() {
    clearTimeout(state.sttSilenceTimer);
    state.sttSilenceTimer = null;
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
    micBtnLabel.textContent = '탭해서 영어로 말하기';
    updateLiveSttBar(false);
  }

  // ==================== GEMINI NATIVE AUDIO DIRECT RECOGNITION (HIGH ACCURACY) ====================
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function stopMicMeter() {
    if (state.micMeterRaf) {
      cancelAnimationFrame(state.micMeterRaf);
      state.micMeterRaf = null;
    }
    if (state.micAudioCtx) {
      try { state.micAudioCtx.close(); } catch { /* ignore */ }
      state.micAudioCtx = null;
    }
    const fill = $('micMeterFill');
    if (fill) fill.style.width = '8%';
  }

  function playStartBeep(freq = 880, durMs = 65) {
    if (state.subwayMode) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durMs / 1000);
      setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, durMs + 80);
    } catch { /* ignore */ }
  }

  function startMicMeterWithVAD(stream, onAutoSilenceStop) {
    stopMicMeter();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      state.micAudioCtx = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const fill = $('micMeterFill');
      let heardSpeech = false;
      let silenceStart = 0;

      const tick = () => {
        if (!state.isListening) {
          stopMicMeter();
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const pct = Math.min(100, Math.max(8, Math.round(rms * 420)));
        if (fill) fill.style.width = `${pct}%`;

        // Allow natural mid-sentence thinking pauses (3.5s silence after speech -> auto send)
        if (rms > 0.025) {
          heardSpeech = true;
          silenceStart = 0;
        } else if (heardSpeech) {
          if (!silenceStart) silenceStart = performance.now();
          else if (performance.now() - silenceStart > 3500) {
            stopMicMeter();
            if (onAutoSilenceStop) onAutoSilenceStop();
            return;
          }
        }
        state.micMeterRaf = requestAnimationFrame(tick);
      };
      state.micMeterRaf = requestAnimationFrame(tick);
    } catch {
      // ignore AudioContext restriction
    }
  }

  async function toggleAiAudioRecording() {
    if (state.aiAudioRecorder && state.aiAudioRecorder.state === 'recording') {
      stopMicMeter();
      state.aiAudioRecorder.stop();
      return;
    }
    if (!state.geminiApiKey) {
      showMotivationToast('✨ AI 고정밀 음성은 ⚙️ 설정에서 Gemini API 키를 먼저 입력해야 사용할 수 있어요!');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showMotivationToast('⚠️ 이 브라우저는 오디오 녹음을 지원하지 않아요.');
      return;
    }

    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      clearTimeout(state.handsFreeTimer);
      // Wait 180ms after cancelling TTS so speaker echo does not bleed into the microphone
      await new Promise((r) => setTimeout(r, 180));
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : ''));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      state.aiAudioStream = stream;
      state.aiAudioRecorder = recorder;
      state.aiAudioChunks = [];
      state.aiRecordStartTime = performance.now();
      state.isListening = true;
      btnSpeakMic.classList.add('listening');
      micLiveIndicator.classList.add('listening');
      micBtnLabel.textContent = '말 끝남 · 전송';
      playStartBeep(880, 60);
      updateLiveSttBar(true, '✨ 삐 소리 후 천천히 말하고 [지금 전송]을 누르세요 (3.5초 대기 자동전송)');

      startMicMeterWithVAD(stream, () => {
        if (state.aiAudioRecorder && state.aiAudioRecorder.state === 'recording') {
          state.aiAudioRecorder.stop();
        }
      });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) state.aiAudioChunks.push(e.data);
      };

      recorder.onstop = async () => {
        stopMicMeter();
        const recSec = ((performance.now() - (state.aiRecordStartTime || performance.now())) / 1000).toFixed(1);
        if (state.aiAudioStream) {
          state.aiAudioStream.getTracks().forEach((t) => t.stop());
          state.aiAudioStream = null;
        }
        state.aiAudioRecorder = null;
        stopListeningUI();

        const blob = new Blob(state.aiAudioChunks, { type: recorder.mimeType || 'audio/webm' });
        state.aiAudioChunks = [];
        if (blob.size < 400) {
          showMotivationToast('🎙️ 녹음된 소리가 없어요. 마이크 권한과 볼륨을 확인해 주세요!');
          return;
        }
        updateLiveSttBar(true, `✨ ${recSec}초 음성 분석 중...`);
        await sendAudioDirectlyToGemini(blob);
        updateLiveSttBar(false);
      };

      // 250ms timeslice ensures Android Chrome / Safari always flush audio chunks reliably
      recorder.start(250);
    } catch {
      stopMicMeter();
      stopListeningUI();
      showMotivationToast('🎙️ 마이크 권한을 허용해 주세요!');
    }
  }

  // Convert any mobile MediaRecorder blob -> 16kHz Mono Volume-Normalized PCM WAV (highest accuracy for Gemini Audio!)
  async function convertToNormalized16kWav(inputBlob) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AudioCtx || !OfflineCtx) return inputBlob;

    let tempCtx = null;
    try {
      const arrayBuf = await inputBlob.arrayBuffer();
      tempCtx = new AudioCtx();
      const decoded = await tempCtx.decodeAudioData(arrayBuf.slice(0));
      const targetRate = 16000;
      const targetLen = Math.max(1, Math.ceil(decoded.duration * targetRate));

      const offline = new OfflineCtx(1, targetLen, targetRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      // 85Hz high-pass filter removes low-frequency room hum, fan noise & phone handling rumble
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 85;
      src.connect(hp);
      hp.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      const samples = rendered.getChannelData(0);

      // Detect silence/empty mic before sending to Gemini (prevents hallucinated English!)
      let maxAbs = 0;
      for (let i = 0; i < samples.length; i++) {
        const a = Math.abs(samples[i]);
        if (a > maxAbs) maxAbs = a;
      }
      if (maxAbs < 0.008) {
        return null; // Too quiet / silent mic
      }
      const gain = Math.min(6.0, 0.88 / maxAbs);

      // Write standard 44-byte PCM WAV header + Int16 samples
      const wavBuffer = new ArrayBuffer(44 + samples.length * 2);
      const view = new DataView(wavBuffer);
      const writeStr = (off, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + samples.length * 2, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, targetRate, true);
      view.setUint32(28, targetRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, samples.length * 2, true);

      let offset = 44;
      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i] * gain));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
      return new Blob([wavBuffer], { type: 'audio/wav' });
    } catch {
      return inputBlob;
    } finally {
      if (tempCtx) {
        try { tempCtx.close(); } catch { /* ignore */ }
      }
    }
  }

  async function sendAudioDirectlyToGemini(audioBlob) {
    if (state.isProcessingTurn || classroomView.classList.contains('hidden')) return;
    state.isProcessingTurn = true;
    const mySession = state.sessionId;
    tutorStatusText.textContent = '✨ 16kHz 고음질 AI 인식 중...';

    try {
      const cleanBlob = await convertToNormalized16kWav(audioBlob);
      if (cleanBlob === null) {
        showMotivationToast('🎙️ 마이크에 목소리가 거의 안 들어왔어요! 조금 더 크게 가까이서 말씀해 주세요.');
        state.isProcessingTurn = false;
        return;
      }
      const b64 = await blobToBase64(cleanBlob);
      const rawMime = (cleanBlob.type || 'audio/wav').split(';')[0].trim();
      const cleanMime = /^(audio\/wav|audio\/webm|audio\/mp4|audio\/ogg|audio\/mpeg)$/i.test(rawMime)
        ? rawMime
        : 'audio/wav';
      const topic = getCurrentTopic();
      const lvl = getCurrentLevelObj();
      const recentHistory = state.conversationHistory
        .slice(-6)
        .map((m) => `${m.role === 'tutor' ? 'T' : 'S'}: ${m.text}`)
        .join('\n');

      const prompt = `You are ${getCurrentTutor().name}, an expert US English tutor who is a specialist in understanding Korean-accented English speech.
Level: ${lvl.label}. Topic: "${topic.enTitle}".
Tutor just asked: "${state.lastTutorEn}"
Recent history:
${recentHistory || '(start)'}

CRITICAL SPEECH RECOGNITION RULES:
1) Listen VERY carefully to the audio. Account for Korean English pronunciation patterns (R/L, F/P, V/B, Z/J, TH/S, added final vowels) and use the Tutor's question above to disambiguate words (e.g. "copy"->"coffee" in a cafe, "lice"->"rice" for food, "pork"->"park" for weekend).
2) ANTI-HALLUCINATION: If the audio contains ONLY background noise, silence, or unintelligible mumble with NO real speech, return {"heard":"","en":"","ko":"","hints":[]}. NEVER invent a sentence the student did not say.
3) If the student spoke, put their exact intended English in "heard", answer any question they asked directly first in "en" (1-2 natural US English sentences), provide natural Korean in "ko", and 2 helpful "hints".
Return raw JSON only: {"heard":"...","en":"...","ko":"...","hints":[{"en":"...","ko":"..."},{"en":"...","ko":"..."}]}`;

      // Use the user's active working model first, then live 2027 Gemini fallbacks
      const audioModels = [state.geminiModel, 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']
        .filter((m, idx, arr) => m && arr.indexOf(m) === idx);
      const t0 = performance.now();
      let res = null;
      let usedModel = audioModels[0];
      for (const model of audioModels) {
        usedModel = model;
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), 14000) : null;
        try {
          res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: ctrl ? ctrl.signal : undefined,
              body: JSON.stringify({
                contents: [{
                  parts: [
                    { inlineData: { mimeType: cleanMime, data: b64 } },
                    { text: prompt }
                  ]
                }],
                generationConfig: {
                  responseMimeType: 'application/json',
                  temperature: 0.2,
                  maxOutputTokens: 1024
                }
              })
            }
          );
        } finally {
          if (tid) clearTimeout(tid);
        }
        if (res && res.ok) {
          if (usedModel !== state.geminiModel) {
            state.geminiModel = usedModel;
            safeStorage.set('speaklive_gemini_model', usedModel);
            updateAiModeNotice();
          }
          break;
        }
        if (res && res.status !== 404 && res.status !== 429 && res.status !== 400) break;
      }

      if (state.sessionId !== mySession) return;
      if (!res || !res.ok) {
        let errDetail = '';
        try {
          const ej = await res.json();
          errDetail = ej?.error?.message ? `: ${String(ej.error.message).slice(0, 50)}` : '';
        } catch { /* ignore */ }
        showMotivationToast(`⚠️ AI 음성 오류 (HTTP ${res ? res.status : 'NET'}${errDetail})`);
        state.isProcessingTurn = false;
        return;
      }

      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) {
        showMotivationToast('⚠️ 음성이 비어 있거나 인식되지 않았어요. 조금 더 크게 말씀해 보세요!');
        state.isProcessingTurn = false;
        return;
      }
      state.lastLatencyMs = Math.round(performance.now() - t0);
      recordGeminiUsage(data?.usageMetadata, prompt.length + 300, raw.length);
      const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        // Recover partial JSON if needed
        const mHeard = cleaned.match(/"heard"\s*:\s*"([^"]+)"/);
        const mEn = cleaned.match(/"en"\s*:\s*"([^"]+)"/);
        const mKo = cleaned.match(/"ko"\s*:\s*"([^"]+)"/);
        parsed = { heard: mHeard?.[1] || '', en: mEn?.[1] || '', ko: mKo?.[1] || '', hints: [] };
      }

      const heard = String(parsed.heard || '').trim();
      const en = String(parsed.en || '').trim();
      const ko = String(parsed.ko || '').trim();

      if (!heard && !en) {
        showMotivationToast('🎙️ 목소리가 잘 안 들렸어요. 마이크 가까이에서 한 문장 말씀해 주세요!');
        state.isProcessingTurn = false;
        return;
      }

      if (heard) {
        const wc = heard.split(/\s+/).filter(Boolean).length;
        state.totalUserTurns++;
        state.totalWordsSpoken += wc;
        state.dailySentences++;
        state.weeklySentences++;
        const p = getProfilePrefix(state.profileId);
        safeStorage.set(`${p}daily_sentences`, state.dailySentences);
        safeStorage.set(`${p}weekly_sentences`, state.weeklySentences);
        safeStorage.set(`${p}last_day`, getTodayKey());
        updateDailyStreakUI();
        updateMissionProgress(wc);
        const fb = analyzeUserEnglish(heard);
        appendChatMessage('user', heard, null, fb);
        state.conversationHistory.push({ role: 'user', text: heard });
      }

      if (en) {
        state.turnIndex++;
        turnCounter.textContent = `AI고정밀 ${state.totalUserTurns}턴`;
        state.lastTutorEn = en;
        state.lastTutorKo = ko;
        updateSubtitles();
        appendChatMessage('tutor', en, ko);
        state.conversationHistory.push({ role: 'tutor', text: en });
        renderHints(parsed.hints || []);
        speakEnglish(en);
      }
    } catch {
      showMotivationToast('⚠️ AI 오디오 처리 중 오류가 발생했어요. 다시 시도해 주세요.');
    } finally {
      state.isProcessingTurn = false;
    }
  }

  function toggleVoiceInput() {
    if (state.aiAudioMode && state.geminiApiKey) {
      toggleAiAudioRecording();
      return;
    }
    if (!state.recognition) {
      showMotivationToast('🎙️ 이 브라우저는 음성 인식을 지원하지 않아요. 크롬/사파리에서 열거나 텍스트로 입력해 보세요!');
      userTextInput.focus();
      return;
    }
    if (state.isListening) {
      const hasText = `${state.sttBufferFinal} ${state.sttBufferInterim}`.trim();
      if (hasText) flushSttTranscript();
      else stopListeningSafe();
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
    state.consecutiveStruggles = 0;
    state.consecutiveFluency = 0;
    initMissionsForTopic(topic);
    if (state.reverseRoleplay) {
      classTopicTitle.textContent = `🔄 [역할반전] ${topic.title}`;
    }

    speedSelect.value = String(state.speechRate);
    classLevelPill.textContent = `${lvl.emoji} ${lvl.label}`;
    classTopicTitle.textContent = topic.title;
    tutorVideoName.textContent = `${tutor.name} · ${tutor.country} 튜터`;
    const tutorVideoImg = $('tutorVideoImg');
    if (tutorVideoImg) {
      tutorVideoImg.src = tutor.avatar || 'assets/tutor-emma.jpg';
      tutorVideoImg.alt = `${tutor.name} 미국 원어민 AI 튜터 화상 화면`;
    }
    chatLog.innerHTML = '';

    lobbyView.classList.add('hidden');
    classroomView.classList.remove('hidden');
    reportModal.classList.add('hidden');
    syncModeButtonsUI();
    updateAiModeNotice();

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

    let en = turn.tutorEn;
    let ko = turn.tutorKo;
    let hints = turn.hints || [];

    // 🔄 역할 바꾸기 (리버스 롤플레이): 사용자가 점원/가이드/질문자, AI가 손님/학생 역할!
    if (state.reverseRoleplay) {
      const reverseTurns = [
        {
          en: `Hi! I'm visiting for "${topic.enTitle}" today. Could you greet me and ask how you can help?`,
          ko: `안녕하세요! 오늘 "${topic.title}" 상황의 손님으로 왔어요. 먼저 인사하고 무엇을 도와드릴지 물어봐 주세요!`,
          hints: [
            { en: 'Welcome! How can I help you today?', ko: '어서 오세요! 오늘 무엇을 도와드릴까요?' },
            { en: 'Hi there! What are you looking for today?', ko: '안녕하세요! 오늘 어떤 걸 찾고 계세요?' }
          ]
        },
        {
          en: "Thanks! I'm not sure what the best choice is here. What would you recommend for me?",
          ko: '감사해요! 여기서 제일 좋은 선택이 뭔지 잘 모르겠어요. 저한테 뭘 추천해 주실래요?',
          hints: [
            { en: 'I really recommend our most popular option. Would you like to try it?', ko: '저희 제일 인기 메뉴를 추천드려요. 한번 시도해 보시겠어요?' },
            { en: 'Sure! Let me show you the best one right over here.', ko: '물론이죠! 바로 이쪽에서 제일 좋은 걸 보여드릴게요.' }
          ]
        },
        {
          en: 'That sounds amazing! Could you also tell me how long it takes or if there is anything else I should know?',
          ko: '정말 좋네요! 얼마나 걸리는지, 아니면 제가 알아야 할 게 더 있는지 알려주실 수 있나요?',
          hints: [
            { en: 'It only takes about five minutes! Just let me know if you need anything else.', ko: '딱 5분 정도밖에 안 걸려요! 더 필요하신 게 있으면 말씀해 주세요.' },
            { en: 'Everything is ready for you. Have a wonderful day!', ko: '모든 준비가 끝났습니다. 멋진 하루 보내세요!' }
          ]
        }
      ];
      const rt = reverseTurns[Math.min(index, reverseTurns.length - 1)];
      en = rt.en;
      ko = rt.ko;
      hints = rt.hints;
    }

    state.lastTutorEn = en;
    state.lastTutorKo = ko;
    updateSubtitles();

    appendChatMessage('tutor', en, ko);
    renderHints(hints);
    speakEnglish(en);

    state.conversationHistory.push({ role: 'tutor', text: en });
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
    state.currentTurnHints = safeHints;

    hintTray.classList.toggle('hidden', !state.hintsOn || safeHints.length === 0);
    hintChips.innerHTML = '';

    safeHints.forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hint-chip';

      const strong = document.createElement('strong');
      strong.textContent = formatProgressiveHint(h.en, state.hintStep);
      const span = document.createElement('span');
      span.textContent = state.hintStep === 3
        ? (h.ko || '')
        : `${h.ko || ''} (탭하면 다음 단계/발화)`;

      btn.appendChild(strong);
      btn.appendChild(span);
      btn.addEventListener('click', () => {
        if (state.hintStep < 3) {
          state.hintStep++;
          syncHintStepTabs();
          renderHints(state.currentTurnHints);
          state.consecutiveStruggles++;
          checkAdaptiveDifficulty();
        } else {
          handleUserReply(h.en);
        }
      });
      hintChips.appendChild(btn);
    });
  }

  function formatProgressiveHint(sentence, step) {
    const words = String(sentence || '').trim().split(/\s+/).filter(Boolean);
    if (step >= 3 || words.length <= 2) return sentence;
    if (step === 1) {
      const keyWords = words
        .map((w) => w.replace(/[^a-zA-Z'-]/g, ''))
        .filter((w) => w.length >= 3 && !/^(the|and|for|you|are|this|that|with|have|from)$/i.test(w))
        .slice(0, 3);
      return `🔑 핵심 단어: ${(keyWords.length ? keyWords : words.slice(0, 2)).join(' · ')}`;
    }
    // step === 2: Sentence frame (blank out every 3rd content word)
    const framed = words.map((w, idx) => (idx > 0 && idx % 3 === 1 ? '____' : w)).join(' ');
    return `🧩 문장 뼈대: ${framed}`;
  }

  function syncHintStepTabs() {
    document.querySelectorAll('.hint-step-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.step) === state.hintStep);
    });
  }

  function checkAdaptiveDifficulty() {
    if (state.consecutiveStruggles >= 2) {
      state.consecutiveStruggles = 0;
      state.speechRate = Math.max(0.75, Number((state.speechRate - 0.08).toFixed(2)));
      speedSelect.value = state.speechRate <= 0.78 ? '0.75' : '0.85';
      state.koreanOn = true;
      updateSubtitles();
      showMotivationToast('🌱 실시간 난이도 적응: 조금 더 천천히·쉽게 도와드릴게요!');
    } else if (state.consecutiveFluency >= 2) {
      state.consecutiveFluency = 0;
      state.speechRate = Math.min(1.08, Number((state.speechRate + 0.06).toFixed(2)));
      speedSelect.value = state.speechRate >= 1.04 ? '1.08' : '0.98';
      showMotivationToast('🚀 실시간 난이도 적응: 유창해요! 원어민 속도로 업그레이드!');
    }
  }

  // ==================== A/B VOICE COMPARE (MediaRecorder, Serverless) ====================
  async function runABVoiceCompare() {
    const abBtn = $('btnABCompare');
    const abLabel = $('abBtnLabel');
    if (state.abRecording) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showMotivationToast('⚠️ 이 브라우저는 음성 녹음(MediaRecorder)을 지원하지 않아요.');
      return;
    }

    const targetEn = state.lastTutorEn || 'Nice to meet you!';
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      state.abRecording = true;
      if (abBtn) abBtn.classList.add('active');
      if (abLabel) abLabel.textContent = '녹음중(4s)';
      showMotivationToast('🎙️ 4초간 영어로 따라 말해보세요! (내 목소리 → 원어민 A/B 비교)');

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        state.abRecording = false;
        if (abBtn) abBtn.classList.remove('active');
        if (abLabel) abLabel.textContent = 'A/B비교';

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        showMotivationToast('🔊 ① 내 목소리 재생 중...');
        audio.onended = () => {
          URL.revokeObjectURL(url);
          showMotivationToast('🇺🇸 ② 미국 원어민 발음 비교 재생!');
          speakEnglish(targetEn, true, 0.95);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          speakEnglish(targetEn, true, 0.95);
        };
        audio.play().catch(() => {
          URL.revokeObjectURL(url);
          speakEnglish(targetEn, true, 0.95);
        });
      };

      recorder.start();
      setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 4000);
    } catch {
      state.abRecording = false;
      if (abBtn) abBtn.classList.remove('active');
      if (abLabel) abLabel.textContent = 'A/B비교';
      showMotivationToast('⚠️ 마이크 권한이 필요해요. 브라우저 마이크를 허용해 주세요.');
    }
  }

  // ==================== CANVAS PNG WEEKLY SHARE CARD ====================
  function downloadWeeklyShareCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Gradient Background (Speak Electric Blue)
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1c49ff');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Inner Card
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.roundRect(70, 90, 940, 1170, 44);
    ctx.fill();

    // Header
    ctx.fillStyle = '#1c49ff';
    ctx.font = '800 42px sans-serif';
    ctx.fillText('SpeakLive · 미국 영어 성장 리포트', 130, 185);

    const profileSel = $('profileSelect');
    const profileLabel = profileSel ? profileSel.options[profileSel.selectedIndex].text : '기본 프로필';
    ctx.fillStyle = '#526071';
    ctx.font = '700 30px sans-serif';
    ctx.fillText(`${profileLabel}  |  ${getTodayKey()}`, 130, 238);

    // Big Weekly Stat Box
    ctx.fillStyle = '#eef2ff';
    ctx.beginPath();
    ctx.roundRect(130, 285, 820, 230, 28);
    ctx.fill();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 28px sans-serif';
    ctx.fillText('🔥 이번 주 미국 영어 발화량', 175, 345);

    ctx.fillStyle = '#1c49ff';
    ctx.font = '900 84px sans-serif';
    ctx.fillText(`${state.weeklySentences}문장`, 175, 445);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 30px sans-serif';
    ctx.fillText(`연속 학습 ${state.streakDays}일차 · 오늘 ${state.dailySentences}문장`, 175, 492);

    // Top 3 Key Expressions
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 34px sans-serif';
    ctx.fillText('✨ 오늘의 미국 원어민 핵심 표현 TOP 3', 130, 600);

    const topic = getCurrentTopic();
    const exps = (state.savedVault.length > 0 ? state.savedVault : (topic.keyExpressions || [])).slice(0, 3);
    exps.forEach((exp, idx) => {
      const y = 640 + idx * 145;
      ctx.fillStyle = '#f7f8fa';
      ctx.beginPath();
      ctx.roundRect(130, y, 820, 122, 22);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 28px sans-serif';
      ctx.fillText(`${idx + 1}. ${exp.en.slice(0, 44)}`, 165, y + 52);

      ctx.fillStyle = '#526071';
      ctx.font = '600 24px sans-serif';
      ctx.fillText((exp.ko || '').slice(0, 42), 165, y + 95);
    });

    // Footer
    ctx.fillStyle = '#1c49ff';
    ctx.font = '800 26px sans-serif';
    ctx.fillText('ittechkjh.github.io/staff-one · 100% 미국 영어 AI 화상 회화', 130, 1200);

    const link = document.createElement('a');
    link.download = `SpeakLive_Report_${getTodayKey()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showMotivationToast('📸 가족·부모님 공유용 성장 리포트 카드(PNG)를 저장했어요!');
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

    // 실시간 난이도 자동 적응 카운터 업데이트
    if (wordCount <= 3) {
      state.consecutiveStruggles++;
      state.consecutiveFluency = 0;
    } else if (wordCount >= 8) {
      state.consecutiveFluency++;
      state.consecutiveStruggles = 0;
    }
    checkAdaptiveDifficulty();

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
        state.conversationHistory.push({ role: 'tutor', text: state.lastTutorEn });
        renderHints(aiReply.hints || []);
        speakEnglish(state.lastTutorEn);
        state.isProcessingTurn = false;
        return;
      }
    }

    // Smart Built-in Q&A / Free-Talk Reply before scripted turn
    const smartReply = generateSmartFreeTalkReply(clean, topic);
    if (smartReply) {
      state.pendingTurnTimer = setTimeout(() => {
        if (state.sessionId !== mySession) return;
        turnCounter.textContent = topic.id === 'free-talk'
          ? `자유 프리토킹 ${state.totalUserTurns}턴`
          : `대화 ${Math.min(state.turnIndex + 1, topic.turns.length)} / ${topic.turns.length}턴`;
        state.lastTutorEn = smartReply.en;
        state.lastTutorKo = smartReply.ko;
        updateSubtitles();
        appendChatMessage('tutor', smartReply.en, smartReply.ko);
        state.conversationHistory.push({ role: 'tutor', text: smartReply.en });
        renderHints(smartReply.hints || []);
        speakEnglish(smartReply.en);
        state.isProcessingTurn = false;
      }, 480);
      return;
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

  function generateSmartFreeTalkReply(userText, topic) {
    const lower = userText.toLowerCase();
    const tutor = getCurrentTutor();

    if (/\b(how are you|how's it going|how do you do)\b/i.test(lower)) {
      return {
        en: "I'm doing awesome today, thanks for asking! How about you? Did anything fun happen today?",
        ko: '오늘 정말 컨디션 좋아요, 물어봐 줘서 고마워요! 당신은 어때요? 오늘 재미있는 일 있었나요?',
        hints: [
          { en: "I'm doing great! Today was a pretty good day.", ko: '아주 좋아요! 오늘 꽤 좋은 하루였어요.' },
          { en: "I'm a little busy, but happy to talk with you.", ko: '조금 바쁘지만 대화해서 기뻐요.' }
        ]
      };
    }
    if (/\b(what is your name|who are you|your name)\b/i.test(lower)) {
      return {
        en: `I'm ${tutor.name} from the US! I'm your personal English speaking partner. What should I call you?`,
        ko: `저는 미국에서 온 ${tutor.name}예요! 당신의 1:1 영어 회화 파트너죠. 어떻게 불러드리면 될까요?`,
        hints: [
          { en: 'Nice to meet you! You can call me Jin.', ko: '만나서 반가워요! 진이라고 불러주세요.' }
        ]
      };
    }
    if (/\b(where are you from|where do you live)\b/i.test(lower)) {
      return {
        en: `I'm from ${tutor.country.replace(/\s*\(US\)/, '')}! Have you ever visited the United States, or is there a city you want to visit?`,
        ko: `저는 ${tutor.country} 출신이에요! 미국에 가본 적 있나요, 아니면 가보고 싶은 도시가 있나요?`,
        hints: [
          { en: 'I really want to visit New York and California someday!', ko: '언젠가 뉴욕이랑 캘리포니아에 꼭 가보고 싶어요!' },
          { en: "Not yet, but I'd love to travel there with my family.", ko: '아직 없지만 가족들과 꼭 여행 가고 싶어요.' }
        ]
      };
    }
    if (/\b(repeat|again|say that|didn't understand|pardon|sorry\?)\b/i.test(lower)) {
      return {
        en: `No problem at all! Let me say that more slowly: "${state.lastTutorEn}" Take your time!`,
        ko: `전혀 괜찮아요! 더 천천히 다시 말해 줄게요: "${state.lastTutorKo}" 천천히 대답해 보세요!`,
        hints: state.currentTurnHints
      };
    }
    if (/\b(food|eat|hungry|pizza|chicken|coffee|cafe|lunch|dinner)\b/i.test(lower)) {
      return {
        en: "Ooh, now you're making me hungry! Korean food and American comfort food are both amazing. What do you feel like eating today?",
        ko: '우와, 배고파지는데요! 한국 음식도 미국 음식도 다 최고죠. 오늘은 어떤 음식이 제일 당기세요?',
        hints: [
          { en: 'I really feel like eating spicy food or pasta today.', ko: '오늘은 매운 음식이나 파스타가 당겨요.' },
          { en: 'I just want a cool iced drink and a snack.', ko: '시원한 음료랑 간식이 먹고 싶어요.' }
        ]
      };
    }
    if (/\b(movie|music|game|kpop|youtube|hobby|weekend|sport|soccer)\b/i.test(lower)) {
      return {
        en: "That sounds super fun! I love hearing about hobbies. How often do you get to enjoy that?",
        ko: '정말 재미있겠네요! 취미 이야기 듣는 걸 좋아해요. 그건 보통 얼마나 자주 즐기시나요?',
        hints: [
          { en: 'I usually do it every weekend with my friends.', ko: '보통 주말마다 친구들이랑 같이 해요.' },
          { en: 'Almost every day after I finish my work or study!', ko: '공부나 일 끝나고 거의 매일 해요!' }
        ]
      };
    }
    if (userText.includes('?')) {
      return {
        en: `That's a really great question! Honestly, I think it depends on the situation, and practicing a little every day makes a huge difference. What do you think about it?`,
        ko: '정말 좋은 질문이에요! 솔직히 상황에 따라 다르겠지만, 매일 조금씩 연습하는 게 정말 큰 차이를 만든다고 생각해요. 당신 생각은 어때요?',
        hints: [
          { en: 'I totally agree! Consistency is the most important part.', ko: '완전 동의해요! 꾸준함이 제일 중요하죠.' },
          { en: 'That makes sense. Can we talk more about this?', ko: '일리가 있네요. 이 주제로 더 이야기해 볼까요?' }
        ]
      };
    }

    // Free-talk continuation when in free-talk mode
    if (topic && topic.id === 'free-talk') {
      const followUps = [
        {
          en: "Oh, that's really interesting! Tell me more—what made you think of that today?",
          ko: '오, 정말 흥미롭네요! 더 들려주세요—오늘 어떻게 그 생각을 하게 되셨어요?',
          hints: [
            { en: 'Actually, it happened earlier today and I wanted to share it.', ko: '사실 오늘 있었던 일이라 공유하고 싶었어요.' },
            { en: "I've been curious about it for a while!", ko: '예전부터 궁금했거든요!' }
          ]
        },
        {
          en: "I love that! You expressed yourself really naturally in English. What else is on your mind today?",
          ko: '너무 좋아요! 영어로 정말 자연스럽게 잘 표현하셨어요. 오늘 또 나누고 싶은 이야기가 있나요?',
          hints: [
            { en: 'Let me tell you about my plans for this weekend.', ko: '이번 주말 계획을 들려드릴게요.' },
            { en: 'Can you ask me a fun random question in English?', ko: '영어로 재미있는 랜덤 질문 하나 해주시겠어요?' }
          ]
        }
      ];
      return followUps[state.totalUserTurns % followUps.length];
    }
    return null;
  }

  async function tryGeminiTutorReply(userText, topic) {
    const lvl = getCurrentLevelObj();
    const recentHistory = state.conversationHistory
      .slice(-6)
      .map((m) => `${m.role === 'tutor' ? 'T' : 'S'}: ${m.text}`)
      .join('\n');

    const prompt = `Role: ${getCurrentTutor().name} (US English tutor). Level: ${lvl.label}. Topic: "${topic.enTitle}"${state.reverseRoleplay ? ' (Reverse Roleplay: student leads)' : ''}.
History:
${recentHistory || '(start)'}
Student: "${userText}"
Rule: If student asked a question, answer it directly first, then continue naturally in 1-2 short US English sentences.
Return raw JSON only: {"en":"...","ko":"...","hints":[{"en":"...","ko":"..."},{"en":"...","ko":"..."}]}`;

    const primaryModel = ALLOWED_GEMINI_MODELS.includes(state.geminiModel) ? state.geminiModel : 'gemini-4-hydrogen';
    const candidateModels = [primaryModel, 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']
      .filter((m, idx, arr) => arr.indexOf(m) === idx);

    let lastStatus = 0;
    let lastErrMsg = '';

    for (const model of candidateModels) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
      const t0 = performance.now();
      try {
        const genConfig = {
          responseMimeType: 'application/json',
          temperature: 0.6,
          maxOutputTokens: 1024
        };

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(state.geminiApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller ? controller.signal : undefined,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: genConfig
            })
          }
        );

        if (!res.ok) {
          lastStatus = res.status;
          lastErrMsg = res.statusText || '요청 실패';
          try {
            const errJson = await res.json();
            if (errJson?.error?.message) lastErrMsg = String(errJson.error.message).slice(0, 60);
          } catch {
            // ignore
          }
          if (res.status === 404) continue;
          showMotivationToast(`⚠️ Gemini 오류 (HTTP ${res.status}): ${lastErrMsg}`);
          return null;
        }

        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!raw) return null;
        state.lastLatencyMs = Math.round(performance.now() - t0);
        recordGeminiUsage(data?.usageMetadata, prompt.length, raw.length);
        const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        if (model !== state.geminiModel) {
          state.geminiModel = model;
          safeStorage.set('speaklive_gemini_model', model);
          updateAiModeNotice();
        }
        return JSON.parse(cleaned);
      } catch (err) {
        const msg = err && err.name === 'AbortError'
          ? '⏱️ Gemini 응답 시간 초과 (12초) — 내장 자유 대화로 이어가요'
          : '⚠️ Gemini 연결 실패 — 내장 자유 대화로 이어가요';
        showMotivationToast(msg);
        return null;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    if (lastStatus) {
      showMotivationToast(`⚠️ Gemini 오류 (HTTP ${lastStatus}): ${lastErrMsg}`);
    }
    return null;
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
    const chkRev = $('chkReverseLobby');
    const btnHF = $('btnModeHandsFree');
    const btnSub = $('btnModeSubway');
    const btnRev = $('btnModeReverse');
    const btnAiAud = $('btnModeAiAudio');
    if (chkHF) chkHF.checked = state.handsFreeMode;
    if (chkSub) chkSub.checked = state.subwayMode;
    if (chkRev) chkRev.checked = state.reverseRoleplay;
    if (btnHF) btnHF.classList.toggle('active', state.handsFreeMode);
    if (btnSub) btnSub.classList.toggle('active', state.subwayMode);
    if (btnRev) btnRev.classList.toggle('active', state.reverseRoleplay);
    if (btnAiAud) btnAiAud.classList.toggle('active', state.aiAudioMode);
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

  function startFreeTalkSession() {
    const tutor = getCurrentTutor();
    state.customTopic = {
      id: 'free-talk',
      icon: '💬',
      title: '자유 프리토킹 (무제한)',
      enTitle: 'Open Everyday Free-Talk',
      desc: '정해진 대본 없이 미국 원어민 튜터와 자유롭게 대화하기',
      keyExpressions: [
        { en: 'How has your day been so far?', ko: '오늘 하루 지금까지 어땠어요?' },
        { en: 'By the way, what do you think about ...?', ko: '그런데 ...에 대해 어떻게 생각해요?' },
        { en: 'That sounds awesome! Tell me more.', ko: '정말 멋지네요! 더 들려주세요.' }
      ],
      turns: [
        {
          tutorEn: `Hey! I'm ${tutor.name}! We can talk about anything you want today—your day, hobbies, travel, or ask me any question in English! What's on your mind?`,
          tutorKo: `안녕! 나는 ${tutor.name}야! 오늘은 정해진 대본 없이 네 하루, 취미, 여행, 궁금한 질문 뭐든 영어로 편하게 이야기해 보자! 무슨 이야기부터 해볼까?`,
          hints: [
            { en: 'Hi! How are you doing today? Where are you from?', ko: '안녕! 오늘 어때? 어디 출신이야?' },
            { en: "Today was pretty busy, so I'm happy to chat in English!", ko: '오늘 꽤 바빠서 영어로 수다 떨게 돼서 좋아!' },
            { en: 'Can we talk about delicious food or travel?', ko: '맛있는 음식이나 여행 이야기를 해볼까요?' }
          ]
        }
      ]
    };
    enterClassroom();
  }

  $('btnStartCall').addEventListener('click', () => { state.customTopic = null; enterClassroom(); });
  const btnHeroStart = $('btnHeroStart');
  if (btnHeroStart) btnHeroStart.addEventListener('click', () => { state.customTopic = null; enterClassroom(); });
  const btnHeroFreeTalk = $('btnHeroFreeTalk');
  if (btnHeroFreeTalk) btnHeroFreeTalk.addEventListener('click', startFreeTalkSession);
  const btnSendSttNow = $('btnSendSttNow');
  if (btnSendSttNow) btnSendSttNow.addEventListener('click', () => {
    if (state.aiAudioRecorder && state.aiAudioRecorder.state === 'recording') {
      state.aiAudioRecorder.stop();
    } else {
      flushSttTranscript();
    }
  });

  const btnModeAiAudio = $('btnModeAiAudio');
  if (btnModeAiAudio) btnModeAiAudio.addEventListener('click', () => {
    if (!state.geminiApiKey) {
      showMotivationToast('✨ AI 고정밀 음성은 ⚙️ 설정에서 Gemini API 키를 넣으면 켜져요!');
      return;
    }
    state.aiAudioMode = !state.aiAudioMode;
    safeStorage.set('speaklive_ai_audio_mode', state.aiAudioMode ? '1' : '0');
    syncModeButtonsUI();
    showMotivationToast(state.aiAudioMode
      ? '✨ AI 고정밀 음성 ON — Gemini가 내 목소리를 직접 들어 인식률이 대폭 올라가요!'
      : '✨ AI 고정밀 음성 OFF (브라우저 기본 음성 인식)');
  });

  const customScenarioForm = $('customScenarioForm');
  if (customScenarioForm) {
    customScenarioForm.addEventListener('submit', (e) => {
      e.preventDefault();
      startCustomRoleplay();
    });
  }

  document.querySelectorAll('.cr-preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const input = $('customScenarioInput');
      if (input) input.value = chip.dataset.preset || '';
      startCustomRoleplay();
    });
  });

  document.querySelectorAll('.hint-step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hintStep = Number(btn.dataset.step) || 3;
      syncHintStepTabs();
      renderHints(state.currentTurnHints);
    });
  });

  const chkRev = $('chkReverseLobby');
  if (chkRev) chkRev.addEventListener('change', (e) => {
    state.reverseRoleplay = e.target.checked;
    syncModeButtonsUI();
    if (state.reverseRoleplay) showMotivationToast('🔄 역할 바꾸기 ON — 내가 질문하고 대화를 주도해요!');
  });

  const btnModeRev = $('btnModeReverse');
  if (btnModeRev) btnModeRev.addEventListener('click', () => {
    state.reverseRoleplay = !state.reverseRoleplay;
    syncModeButtonsUI();
    showMotivationToast(state.reverseRoleplay ? '🔄 역할 바꾸기 ON (다음 턴부터 반영)' : '🔄 역할 바꾸기 OFF');
  });

  const btnABCompare = $('btnABCompare');
  if (btnABCompare) btnABCompare.addEventListener('click', runABVoiceCompare);

  const btnShareWeeklyCard = $('btnShareWeeklyCard');
  if (btnShareWeeklyCard) btnShareWeeklyCard.addEventListener('click', downloadWeeklyShareCard);

  const btnDownloadReportCard = $('btnDownloadReportCard');
  if (btnDownloadReportCard) btnDownloadReportCard.addEventListener('click', downloadWeeklyShareCard);

  const btnClearVault = $('btnClearVault');
  if (btnClearVault) btnClearVault.addEventListener('click', () => {
    if (state.savedVault.length === 0) return;
    if (!window.confirm('저장된 미국 영어 표현을 모두 비울까요?')) return;
    state.savedVault = [];
    safeStorage.set(`${getProfilePrefix(state.profileId)}vault`, '[]');
    updateDailyStreakUI();
    renderVaultModal();
    renderSrsFlashcard();
    showMotivationToast('🗑️ 표현장을 모두 비웠습니다.');
  });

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

  const btnMobileOptions = $('btnMobileOptions');
  const classOptionsBar = $('classOptionsBar');
  if (btnMobileOptions && classOptionsBar) {
    btnMobileOptions.addEventListener('click', () => {
      const isOpen = classOptionsBar.classList.toggle('mobile-open');
      btnMobileOptions.classList.toggle('open', isOpen);
      btnMobileOptions.textContent = isOpen ? '🎛️ 닫기' : '🎛️ 옵션';
    });
  }

  const btnEndCallMobile = $('btnEndCallMobile');
  if (btnEndCallMobile) btnEndCallMobile.addEventListener('click', showLessonReport);

  const btnToggleCamOpt = $('btnToggleCamOpt');
  if (btnToggleCamOpt) btnToggleCamOpt.addEventListener('click', () => {
    if (state.camEnabled) stopWebcam();
    else startWebcam();
  });

  const btnABCompareOpt = $('btnABCompareOpt');
  if (btnABCompareOpt) btnABCompareOpt.addEventListener('click', runABVoiceCompare);

  $('btnEndCall').addEventListener('click', showLessonReport);
  $('btnEndCallTop').addEventListener('click', showLessonReport);
  $('btnRetryLesson').addEventListener('click', enterClassroom);
  $('btnBackToLobby').addEventListener('click', exitToLobby);

  // Settings Modal
  $('btnOpenSettings').addEventListener('click', () => {
    geminiKeyInput.value = state.geminiApiKey;
    if (geminiModelSelect) geminiModelSelect.value = state.geminiModel;
    updateApiUsageUI();
    settingsModal.classList.remove('hidden');
  });
  const btnTestApiConn = $('btnTestApiConn');
  const apiTestResult = $('apiTestResult');
  function showInlineApiResult(ok, msg) {
    if (apiTestResult) {
      apiTestResult.className = `api-test-result ${ok ? 'ok' : 'err'}`;
      apiTestResult.textContent = msg;
      apiTestResult.classList.remove('hidden');
    }
    showMotivationToast(msg);
  }

  if (btnTestApiConn) {
    btnTestApiConn.addEventListener('click', async () => {
      const key = geminiKeyInput.value.trim();
      const chosenModel = geminiModelSelect ? geminiModelSelect.value : state.geminiModel;
      if (!key) {
        showInlineApiResult(false, '⚠️ 먼저 Google Gemini API 키를 입력해 주세요!');
        return;
      }
      btnTestApiConn.textContent = '확인 중...';
      btnTestApiConn.disabled = true;
      if (apiTestResult) apiTestResult.classList.add('hidden');
      const t0 = performance.now();

      try {
        // Step 1: Query Google AI Studio for the actual live models available on this API key (8s timeout)
        const listCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const listTid = listCtrl ? setTimeout(() => listCtrl.abort(), 8000) : null;
        let discoveredModels = [];
        try {
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
            { signal: listCtrl ? listCtrl.signal : undefined }
          );
          if (listRes.ok) {
            const listData = await listRes.json();
            discoveredModels = (listData.models || [])
              .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
              .map((m) => String(m.name || '').replace(/^models\//, ''))
              .filter((n) => /gemini/i.test(n) && !/embedding|imagen|veo|tts|robotics/i.test(n));
          } else if (listRes.status === 400 || listRes.status === 403) {
            let reason = listRes.statusText || '인증 오류';
            try {
              const ej = await listRes.json();
              if (ej?.error?.message) reason = String(ej.error.message).slice(0, 80);
            } catch { /* ignore */ }
            showInlineApiResult(false, `❌ API 키 오류 (HTTP ${listRes.status}): ${reason}`);
            return;
          }
        } finally {
          if (listTid) clearTimeout(listTid);
        }

        // Prioritize fast flash models from discovered list
        const fastDiscovered = discoveredModels
          .filter((n) => /flash/i.test(n))
          .sort((a, b) => (a.includes('lite') ? -1 : 0) - (b.includes('lite') ? -1 : 0));

        const tryList = [chosenModel, ...fastDiscovered, 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', ...discoveredModels]
          .filter((m, idx, arr) => m && arr.indexOf(m) === idx)
          .slice(0, 6);

        let okModel = null;
        let lastStatus = 0;
        let lastReason = '';

        for (const m of tryList) {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const tid = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
          try {
            const r = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: ctrl ? ctrl.signal : undefined,
                body: JSON.stringify({
                  contents: [{ parts: [{ text: 'Say OK' }] }],
                  generationConfig: { maxOutputTokens: 16 }
                })
              }
            );
            if (r.ok) {
              okModel = m;
              const d = await r.json();
              recordGeminiUsage(d?.usageMetadata, 6, 2);
              break;
            }
            lastStatus = r.status;
            try {
              const ej = await r.json();
              if (ej?.error?.message) lastReason = String(ej.error.message).slice(0, 70);
            } catch { /* ignore */ }
            if (r.status !== 404 && r.status !== 400) break;
          } finally {
            if (tid) clearTimeout(tid);
          }
        }

        const sec = ((performance.now() - t0) / 1000).toFixed(1);
        if (okModel) {
          if (!ALLOWED_GEMINI_MODELS.includes(okModel)) ALLOWED_GEMINI_MODELS.unshift(okModel);
          if (geminiModelSelect && !Array.from(geminiModelSelect.options).some((o) => o.value === okModel)) {
            const opt = document.createElement('option');
            opt.value = okModel;
            opt.textContent = `${okModel} (자동 감지됨 ✓)`;
            geminiModelSelect.insertBefore(opt, geminiModelSelect.firstChild);
          }
          state.geminiApiKey = key;
          state.geminiModel = okModel;
          state.aiAudioMode = true;
          safeStorage.set('speaklive_gemini_key', key);
          safeStorage.set('speaklive_gemini_model', okModel);
          safeStorage.set('speaklive_ai_audio_mode', '1');
          if (geminiModelSelect) geminiModelSelect.value = okModel;
          syncModeButtonsUI();
          updateAiModeNotice();
          updateApiUsageUI();
          showInlineApiResult(true, `✅ 연결 성공! [${okModel}] (⚡ ${sec}초) · 이제 창을 닫고 바로 영어로 대화하세요!`);
        } else {
          showInlineApiResult(false, `❌ 연결 실패 (HTTP ${lastStatus || 'TIMEOUT'})${lastReason ? ': ' + lastReason : ''} — Google AI Studio에서 키를 다시 확인해 주세요.`);
        }
      } catch (err) {
        const msg = err && err.name === 'AbortError'
          ? '⏱️ 응답 시간 초과 (8초) — 네트워크 상태를 확인해 주세요.'
          : '❌ 네트워크 연결 오류 — 인터넷 연결을 확인해 주세요.';
        showInlineApiResult(false, msg);
      } finally {
        btnTestApiConn.textContent = '🔌 연결 테스트';
        btnTestApiConn.disabled = false;
      }
    });
  }

  const btnResetApiUsage = $('btnResetApiUsage');
  if (btnResetApiUsage) {
    btnResetApiUsage.addEventListener('click', () => {
      state.apiUsage = {
        day: getTodayKey(),
        todayReq: 0,
        todayInputTokens: 0,
        todayOutputTokens: 0,
        todayTotalTokens: 0,
        totalReq: 0,
        totalTokens: 0
      };
      saveApiUsage();
      updateApiUsageUI();
      updateAiModeNotice();
      showMotivationToast('📊 API 사용량 기록을 초기화했습니다.');
    });
  }
  $('btnCloseSettings').addEventListener('click', () => settingsModal.classList.add('hidden'));
  $('btnSaveSettings').addEventListener('click', () => {
    state.geminiApiKey = geminiKeyInput.value.trim();
    if (state.geminiApiKey) {
      state.aiAudioMode = true;
      safeStorage.set('speaklive_ai_audio_mode', '1');
    }
    if (geminiModelSelect && ALLOWED_GEMINI_MODELS.includes(geminiModelSelect.value)) {
      state.geminiModel = geminiModelSelect.value;
    }
    safeStorage.set('speaklive_gemini_key', state.geminiApiKey);
    safeStorage.set('speaklive_gemini_model', state.geminiModel);
    syncModeButtonsUI();
    updateAiModeNotice();
    settingsModal.classList.add('hidden');
    showMotivationToast(`⚙️ 설정 저장 완료 (✨ AI 고정밀 음성 자동 활성화!)`);
  });
  $('btnClearKey').addEventListener('click', () => {
    state.geminiApiKey = '';
    geminiKeyInput.value = '';
    safeStorage.remove('speaklive_gemini_key');
    updateAiModeNotice();
    showMotivationToast('⚙️ API 키가 초기화되었습니다 (고정 대본 모드).');
  });

  // Backdrop click & ESC key to close all modals (including reportModal)
  [settingsModal, vaultModal, reportModal].forEach((modal) => {
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (settingsModal) settingsModal.classList.add('hidden');
      if (vaultModal) vaultModal.classList.add('hidden');
      if (reportModal) reportModal.classList.add('hidden');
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
