/* =====================================================================
 * SpeakLive — 1:1 화상 영어 메인 앱 (웹캠 PiP + 원어민 TTS + 음성인식 STT + AI 피드백)
 * ===================================================================== */

(() => {
  const state = {
    level: 'elementary',
    tutorId: 'emma',
    topicId: 'elem-intro',
    turnIndex: 0,
    totalUserTurns: 0,
    totalWordsSpoken: 0,
    callSeconds: 0,
    timerInterval: null,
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
    geminiApiKey: localStorage.getItem('speaklive_gemini_key') || '',
    dailySentences: Number(localStorage.getItem('speaklive_daily_sentences') || 0)
  };

  function updateDailyStreakUI() {
    const el = document.getElementById('dailyStreakPill');
    if (el) el.textContent = `🔥 오늘 ${state.dailySentences}문장 발화`;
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
  const geminiKeyInput = $('geminiKeyInput');

  // ==================== HELPERS ====================
  function getCurrentLevelObj() {
    return window.SPEAKLIVE_LEVELS[state.level];
  }
  function getCurrentTutor() {
    return window.SPEAKLIVE_TUTORS.find((t) => t.id === state.tutorId) || window.SPEAKLIVE_TUTORS[0];
  }
  function getCurrentTopic() {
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
        <!-- Shoulders -->
        <path d="M35 225 C40 165, 180 165, 185 225 Z" fill="${tutor.shirt}"/>
        <!-- Neck -->
        <rect x="94" y="138" width="32" height="32" rx="12" fill="${tutor.skin}"/>
        <!-- Back Hair -->
        <ellipse cx="110" cy="96" rx="58" ry="62" fill="${tutor.hair}"/>
        <!-- Face -->
        <ellipse cx="110" cy="102" rx="44" ry="50" fill="${tutor.skin}"/>
        <!-- Front Hair -->
        <path d="M65 92 C70 46, 150 46, 155 92 C142 74, 122 68, 110 68 C92 68, 76 76, 65 92 Z" fill="${tutor.hair}"/>
        <!-- Eyes -->
        <circle cx="93" cy="98" r="5" fill="#1e293b"/>
        <circle cx="127" cy="98" r="5" fill="#1e293b"/>
        <circle cx="95" cy="96" r="1.6" fill="#fff"/>
        <circle cx="129" cy="96" r="1.6" fill="#fff"/>
        <!-- Cheeks -->
        <ellipse cx="81" cy="112" rx="8" ry="4.5" fill="#f43f5e" opacity="0.22"/>
        <ellipse cx="139" cy="112" rx="8" ry="4.5" fill="#f43f5e" opacity="0.22"/>
        <!-- Headset Mic -->
        <path d="M62 100 C62 56, 158 56, 158 100" fill="none" stroke="#334155" stroke-width="5"/>
        <rect x="57" y="92" width="10" height="22" rx="5" fill="#334155"/>
        <rect x="153" y="92" width="10" height="22" rx="5" fill="#334155"/>
        <path d="M155 110 Q145 130 124 128" fill="none" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
        <circle cx="122" cy="128" r="4" fill="#0f172a"/>
        <!-- Smile Mouth -->
        <path id="tutorMouth" d="M95 122 Q110 136 125 122" fill="none" stroke="#9f1239" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `;
  }

  // ==================== LOBBY RENDERING ====================
  function renderLobby() {
    // Levels
    levelGrid.querySelectorAll('.level-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.level === state.level);
    });

    // Tutors
    tutorGrid.innerHTML = window.SPEAKLIVE_TUTORS.map((t) => `
      <button class="tutor-card ${t.id === state.tutorId ? 'active' : ''}" data-tutor="${t.id}">
        <div class="tutor-thumb" style="background:${t.accentBg}">${t.emoji}</div>
        <div class="tutor-info">
          <h4>${t.name}</h4>
          <span class="tutor-accent">${t.country}</span>
          <p>${t.bio}</p>
        </div>
      </button>
    `).join('');

    tutorGrid.querySelectorAll('.tutor-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tutorId = btn.dataset.tutor;
        renderLobby();
      });
    });

    // Topics for selected level
    const lvl = getCurrentLevelObj();
    topicSectionTitle.textContent = `${lvl.emoji} ${lvl.label} 일상 회화 주제를 선택하세요`;
    if (!lvl.topics.some((t) => t.id === state.topicId)) {
      state.topicId = lvl.topics[0].id;
    }

    topicGrid.innerHTML = lvl.topics.map((tp) => `
      <button class="topic-card ${tp.id === state.topicId ? 'active' : ''}" data-topic="${tp.id}">
        <span class="topic-icon">${tp.icon}</span>
        <h4>${tp.title}</h4>
        <span class="topic-en">${tp.enTitle}</span>
        <p>${tp.desc}</p>
      </button>
    `).join('');

    topicGrid.querySelectorAll('.topic-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.topicId = btn.dataset.topic;
        renderLobby();
      });
    });

    const tutor = getCurrentTutor();
    const topic = getCurrentTopic();
    selectedSummaryText.textContent = `${lvl.emoji} ${lvl.label} · ${tutor.name} (${tutor.country}) · ${topic.title}`;
  }

  // ==================== WEBCAM & SPEECH SYNTHESIS (TTS) ====================
  async function startWebcam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      updateCameraUI(false);
      return;
    }
    try {
      state.mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      localVideo.srcObject = state.mediaStream;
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

  function speakEnglish(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const tutor = getCurrentTutor();
    const utter = new SpeechSynthesisUtterance(text);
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
      tutorVideoFrame.classList.add('speaking');
      tutorStatusText.textContent = '말하는 중...';
    };
    utter.onend = () => {
      tutorVideoFrame.classList.remove('speaking');
      tutorStatusText.textContent = '듣는 중';
    };
    utter.onerror = () => {
      tutorVideoFrame.classList.remove('speaking');
      tutorStatusText.textContent = '대기 중';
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
      const transcript = e.results[0][0].transcript.trim();
      if (transcript) {
        handleUserReply(transcript);
      }
    };

    rec.onerror = () => {
      stopListeningUI();
    };

    rec.onend = () => {
      stopListeningUI();
    };

    state.recognition = rec;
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
      state.recognition.stop();
      stopListeningUI();
    } else {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      try {
        state.recognition.start();
      } catch {
        stopListeningUI();
      }
    }
  }

  // ==================== CLASSROOM FLOW & AI FEEDBACK ====================
  function enterClassroom() {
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
    hintTray.classList.toggle('hidden', !state.hintsOn || hints.length === 0);
    hintChips.innerHTML = hints.map((h, i) => `
      <button class="hint-chip" data-idx="${i}">
        <strong>${h.en}</strong>
        <span>${h.ko}</span>
      </button>
    `).join('');

    hintChips.querySelectorAll('.hint-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const chosen = hints[Number(chip.dataset.idx)];
        if (chosen) handleUserReply(chosen.en);
      });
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
    const clean = text.trim();
    if (!clean) return;

    const wordCount = clean.split(/\s+/).filter(Boolean).length;
    state.totalUserTurns++;
    state.totalWordsSpoken += wordCount;
    state.dailySentences++;
    localStorage.setItem('speaklive_daily_sentences', String(state.dailySentences));
    updateDailyStreakUI();

    const feedback = analyzeUserEnglish(clean);
    appendChatMessage('user', clean, null, feedback);
    state.conversationHistory.push({ role: 'user', text: clean });

    const topic = getCurrentTopic();
    const nextIdx = state.turnIndex + 1;

    // Optional Gemini Free-Talk Mode if user provided their own API Key
    if (state.geminiApiKey) {
      tutorStatusText.textContent = '답변 생각 중...';
      const aiReply = await tryGeminiTutorReply(clean, topic);
      if (aiReply) {
        state.turnIndex = nextIdx;
        turnCounter.textContent = `프리토킹 ${state.totalUserTurns}턴`;
        state.lastTutorEn = aiReply.en;
        state.lastTutorKo = aiReply.ko;
        updateSubtitles();
        appendChatMessage('tutor', aiReply.en, aiReply.ko);
        renderHints(aiReply.hints || []);
        speakEnglish(aiReply.en);
        return;
      }
    }

    // Built-in Curriculum Flow
    if (nextIdx < topic.turns.length) {
      state.turnIndex = nextIdx;
      setTimeout(() => deliverTutorTurn(nextIdx), 550);
    } else {
      // Completed all turns -> show lesson report
      setTimeout(() => showLessonReport(), 900);
    }
  }

  async function tryGeminiTutorReply(userText, topic) {
    try {
      const lvl = getCurrentLevelObj();
      const prompt = `You are ${getCurrentTutor().name}, a friendly native English video tutor for a Korean ${lvl.label} student practicing "${topic.enTitle}".
Student just said: "${userText}"
Reply strictly in JSON with keys: "en" (1-2 natural sentences at ${lvl.label} level), "ko" (Korean translation), "hints" (array of 2 objects with "en" and "ko" for student's next reply).`;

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
    bubble.innerHTML = `<div>${escapeHtml(enText)}</div>`;

    if (sender === 'tutor' && koText) {
      const koSpan = document.createElement('span');
      koSpan.className = 'msg-ko';
      koSpan.textContent = koText;
      bubble.appendChild(koSpan);

      const replay = document.createElement('button');
      replay.className = 'msg-replay-btn';
      replay.textContent = '🔊 다시 듣기';
      replay.addEventListener('click', () => speakEnglish(enText));
      bubble.appendChild(replay);
    }

    row.appendChild(bubble);

    if (feedback) {
      const fb = document.createElement('div');
      fb.className = 'feedback-card';
      fb.innerHTML = `
        <div class="fb-head">✨ ${escapeHtml(feedback.tip)}</div>
        ${feedback.wrong ? `<div class="fb-diff-wrong">${escapeHtml(feedback.wrong)}</div>` : ''}
        <div class="fb-diff-right">${escapeHtml(feedback.right)}</div>
      `;
      row.appendChild(fb);
    }

    chatLog.appendChild(row);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ==================== LESSON REPORT ====================
  function showLessonReport() {
    clearInterval(state.timerInterval);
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
    expBox.innerHTML = topic.keyExpressions.map((exp, i) => `
      <div class="rep-exp-item" data-idx="${i}">
        <div>
          <strong>${exp.en}</strong>
          <span>${exp.ko}</span>
        </div>
        <span>🔊</span>
      </div>
    `).join('');

    expBox.querySelectorAll('.rep-exp-item').forEach((item) => {
      item.addEventListener('click', () => {
        const exp = topic.keyExpressions[Number(item.dataset.idx)];
        if (exp) speakEnglish(exp.en);
      });
    });

    $('repTutorComment').textContent =
      state.totalUserTurns >= 3
        ? `${tutor.name} 튜터: 오늘 총 ${state.totalWordsSpoken}개의 영어 단어를 막힘없이 말했어요! 오늘 배운 핵심 표현을 소리 내어 3번만 더 복습하면 실전에서 바로 쓸 수 있어요.`
        : `${tutor.name} 튜터: 첫 시작이 정말 좋아요! 다음에는 추천 답변 힌트를 보면서 3턴 이상 끝까지 대화해 보면 실력이 훨씬 빨리 늘 거예요.`;

    reportModal.classList.remove('hidden');
  }

  function exitToLobby() {
    clearInterval(state.timerInterval);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    stopWebcam();
    reportModal.classList.add('hidden');
    classroomView.classList.add('hidden');
    lobbyView.classList.remove('hidden');
  }

  // ==================== EVENT BINDINGS ====================
  levelGrid.querySelectorAll('.level-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.level = btn.dataset.level;
      const recTutor = window.SPEAKLIVE_TUTORS.find((t) => t.recommendedLevel === state.level);
      if (recTutor) state.tutorId = recTutor.id;
      renderLobby();
    });
  });

  $('btnStartCall').addEventListener('click', enterClassroom);
  const btnHeroStart = $('btnHeroStart');
  if (btnHeroStart) btnHeroStart.addEventListener('click', enterClassroom);
  $('btnReplayTutor').addEventListener('click', () => speakEnglish(state.lastTutorEn));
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
    localStorage.setItem('speaklive_gemini_key', state.geminiApiKey);
    settingsModal.classList.add('hidden');
  });
  $('btnClearKey').addEventListener('click', () => {
    state.geminiApiKey = '';
    geminiKeyInput.value = '';
    localStorage.removeItem('speaklive_gemini_key');
  });

  // Init
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {};
  }
  initSpeechRecognition();
  updateDailyStreakUI();
  renderLobby();
})();
