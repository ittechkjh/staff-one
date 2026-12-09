/**
 * 쿠팡다나와 (CoupangVS) - 다나와 스타일 3단 정밀 가격비교 & 실시간 API 엔진
 */

(function () {
  const STORAGE_CUSTOM_KEY = 'coupangvs_custom_deals_v1';
  const STORAGE_RT_KEY = 'coupangvs_realtime_cfg_v1';
  const STORAGE_WISH_KEY = 'coupangvs_wish_ids_v1';

  const CATEGORIES = [
    { id: 'all', name: '전체' },
    { id: 'digital', name: '가전·디지털' },
    { id: 'living', name: '생활·생필품' },
    { id: 'food', name: '식품·생수' },
    { id: 'home', name: '홈·주방' },
    { id: 'beauty', name: '뷰티' }
  ];

  const state = {
    mode: 'live',
    defaultPartnerId: 'AF1949001',
    rawItems: [],
    liveItems: [],
    selectedId: null,
    includeShipping: false,
    includeCardDiscount: false,
    trendPeriod: '1m',
    isLoadingLive: false,
    rtConnected: false,
    rtConfiguredKeys: false,
    category: 'all',
    query: '',
    onlyCoupangCheaper: true,
    sortBy: 'savings_desc'
  };

  window.showToast = function (msg) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  };

  function getRtConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_RT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Clear old auto-filled 127.0.0.1:8787 when running on github.io
        if (location.hostname !== '127.0.0.1' && location.hostname !== 'localhost' && parsed.endpoint === 'http://127.0.0.1:8787') {
          parsed.endpoint = '';
        }
        return parsed;
      }
    } catch (e) {}
    return {
      partnerId: '',
      endpoint: '',
      cpAk: '',
      cpSk: '',
      nvId: '',
      nvSk: ''
    };
  }

  function toCoupangPartnersLink(rawUrl, partnerId) {
    const pid = (partnerId || '').trim().toUpperCase();
    if (!rawUrl) return '';
    if (!pid) return rawUrl;

    // Already a link.coupang.com URL with lptag -> replace lptag with user's partnerId
    if (rawUrl.includes('link.coupang.com/re/AFFSDP')) {
      return rawUrl.replace(/lptag=[A-Za-z0-9]+/, `lptag=${encodeURIComponent(pid)}`);
    }

    // Standard Coupang product detail URL: https://www.coupang.com/vp/products/{pageKey}?itemId={itemId}
    const m = rawUrl.match(/coupang\.com\/vp\/products\/(\d+)/);
    if (m) {
      const pageKey = m[1];
      const itemMatch = rawUrl.match(/[?&]itemId=(\d+)/);
      const itemParam = itemMatch ? `&itemId=${itemMatch[1]}` : '';
      return `https://link.coupang.com/re/AFFSDP?lptag=${encodeURIComponent(pid)}&pageKey=${pageKey}${itemParam}`;
    }

    return rawUrl;
  }

  function saveRtConfig(cfg) {
    localStorage.setItem(STORAGE_RT_KEY, JSON.stringify(cfg));
  }

  function buildRtHeaders(cfg) {
    const h = {};
    if (cfg.cpAk) h['X-Coupang-Access-Key'] = cfg.cpAk;
    if (cfg.cpSk) h['X-Coupang-Secret-Key'] = cfg.cpSk;
    if (cfg.nvId) h['X-Naver-Client-Id'] = cfg.nvId;
    if (cfg.nvSk) h['X-Naver-Client-Secret'] = cfg.nvSk;
    return h;
  }

  function getCustomItems() {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveCustomItems(list) {
    localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(list));
  }

  function getWishIds() {
    try {
      const raw = localStorage.getItem(STORAGE_WISH_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function toggleWishId(id) {
    const list = getWishIds();
    const idx = list.indexOf(id);
    if (idx >= 0) {
      list.splice(idx, 1);
      window.showToast('관심상품에서 해제되었습니다.');
    } else {
      list.push(id);
      window.showToast('관심상품에 추가되었습니다.');
    }
    localStorage.setItem(STORAGE_WISH_KEY, JSON.stringify(list));
    renderDanawaBoard();
  }

  function getVisualSvg(visualType, brand) {
    const map = {
      earbuds: ['#f8fafc', '#1d64f2', '<rect x="34" y="30" width="52" height="44" rx="16" fill="#fff" stroke="#1d64f2" stroke-width="3"/><line x1="34" y1="47" x2="86" y2="47" stroke="#1d64f2" stroke-width="2"/><circle cx="60" cy="60" r="3" fill="#1d64f2"/>'],
      laptop: ['#f8fafc', '#111827', '<rect x="24" y="25" width="72" height="44" rx="5" fill="#fff" stroke="#111827" stroke-width="3"/><path d="M16 71h88l-5 6H21l-5-6z" fill="#111827"/>'],
      tissue: ['#f8fafc', '#059669', '<ellipse cx="60" cy="34" rx="22" ry="8" fill="#fff" stroke="#059669" stroke-width="3"/><path d="M38 34v34c0 5 10 8 22 8s22-3 22-8V34" fill="#fff" stroke="#059669" stroke-width="3"/>'],
      coffee: ['#f8fafc', '#d97706', '<rect x="38" y="22" width="44" height="54" rx="8" fill="#fff" stroke="#d97706" stroke-width="3"/><rect x="48" y="54" width="24" height="16" rx="3" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>'],
      water: ['#f8fafc', '#0891b2', '<rect x="45" y="22" width="30" height="54" rx="7" fill="#fff" stroke="#0891b2" stroke-width="3"/><rect x="53" y="16" width="14" height="6" rx="2" fill="#0891b2"/><line x1="46" y1="44" x2="74" y2="44" stroke="#0891b2" stroke-width="2"/>'],
      hair: ['#f8fafc', '#e11d48', '<rect x="53" y="20" width="14" height="58" rx="7" fill="#fff" stroke="#e11d48" stroke-width="3"/><circle cx="60" cy="34" r="3" fill="#e11d48"/>'],
      robot: ['#f8fafc', '#2563eb', '<circle cx="60" cy="50" r="26" fill="#fff" stroke="#2563eb" stroke-width="3"/><circle cx="60" cy="40" r="6" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>']
    };
    const [bg, stroke, art] = map[visualType] || map.earbuds;
    const safeBrand = (brand || '').slice(0, 12);
    return `
      <svg viewBox="0 0 120 100" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <rect width="120" height="100" fill="${bg}"/>
        ${art}
        <text x="60" y="93" text-anchor="middle" fill="${stroke}" font-size="9" font-weight="800" opacity="0.8">${safeBrand}</text>
      </svg>
    `;
  }

  function getMallWordmarkHtml(mallId, mallName) {
    const labels = {
      coupang: `<span class="mall-wordmark wm-coupang">coupang</span>`,
      naver: `<span class="mall-wordmark wm-naver">NAVER</span>`,
      '11st': `<span class="mall-wordmark wm-11st">11번가</span>`,
      gmarket: `<span class="mall-wordmark wm-gmarket">Gmarket</span>`,
      auction: `<span class="mall-wordmark wm-auction">AUCTION.</span>`,
      ssg: `<span class="mall-wordmark wm-ssg">SSG.COM</span>`,
      lotteon: `<span class="mall-wordmark wm-lotteon">LOTTE ON</span>`
    };
    return labels[mallId] || `<span class="mall-wordmark text-[#374151]">${mallName}</span>`;
  }

  function resolveMallDirectUrl(mallId, existingUrl, item) {
    const q = encodeURIComponent((item.title || '').replace(/[^\w\s가-힣a-zA-Z0-9]/g, ' ').trim());
    const hasBlockedNaverSearch = existingUrl && (
      existingUrl.includes('search.shopping.naver.com') ||
      existingUrl.includes('msearch.shopping.naver.com')
    );

    if (mallId === 'coupang') {
      const cfg = getRtConfig();
      const activePartnerId = cfg.partnerId || state.defaultPartnerId || '';
      const baseCpUrl = existingUrl || item.coupangUrl || `https://www.coupang.com/np/search?q=${q}`;
      return toCoupangPartnersLink(baseCpUrl, activePartnerId);
    }

    if (existingUrl && !hasBlockedNaverSearch) {
      return existingUrl;
    }

    const mallUrlMap = {
      naver: `https://search.naver.com/search.naver?where=nexearch&query=${q}`,
      '11st': `https://search.11st.co.kr/pc/total-search?kwd=${q}`,
      gmarket: `https://www.gmarket.co.kr/n/search?keyword=${q}`,
      auction: `https://www.auction.co.kr/n/search?keyword=${q}`,
      ssg: `https://www.ssg.com/search.ssg?query=${q}`,
      lotteon: `https://www.lotteon.com/csearch/search/search?render=search&platform=pc&q=${q}`
    };

    return mallUrlMap[mallId] || `https://search.naver.com/search.naver?where=nexearch&query=${q}`;
  }

  function buildMallOffers(item) {
    if (Array.isArray(item.malls) && item.malls.length > 0) {
      return item.malls.map(m => {
        const shipAdd = state.includeShipping ? (m.shipping || 0) : 0;
        const cardSub = state.includeCardDiscount ? (m.cardDiscount || 0) : 0;
        const finalPrice = m.isDirectLinkOnly ? 0 : Math.max(0, (m.price || 0) + shipAdd - cardSub);
        return {
          ...m,
          finalPrice,
          url: resolveMallDirectUrl(m.id, m.url, item)
        };
      }).sort((a, b) => {
        if (a.isDirectLinkOnly && !b.isDirectLinkOnly) return 1;
        if (!a.isDirectLinkOnly && b.isDirectLinkOnly) return -1;
        return a.finalPrice - b.finalPrice;
      });
    }

    // Fallback for custom-added items
    const rows = [
      {
        id: 'coupang',
        name: '쿠팡',
        price: Number(item.coupangPrice) || 0,
        finalPrice: Number(item.coupangPrice) || 0,
        shipping: 0,
        shippingText: item.isRocket ? '로켓무료배송' : '무료배송',
        cardDiscount: 0,
        benefit: '쿠팡파트너스',
        url: resolveMallDirectUrl('coupang', item.coupangUrl, item)
      },
      {
        id: 'naver',
        name: '네이버쇼핑',
        price: Number(item.naverPrice) || 0,
        finalPrice: Number(item.naverPrice) || 0,
        shipping: 0,
        shippingText: '무료배송',
        cardDiscount: 0,
        benefit: '네이버 비교가',
        url: resolveMallDirectUrl('naver', item.naverUrl, item)
      }
    ];
    if (item.otherPrice && item.otherPrice > 0) {
      rows.push({
        id: '11st',
        name: item.otherMall || '11번가',
        price: Number(item.otherPrice),
        finalPrice: Number(item.otherPrice),
        shipping: 0,
        shippingText: '무료배송',
        cardDiscount: 0,
        benefit: '오픈마켓',
        url: resolveMallDirectUrl('11st', '', item)
      });
    }
    return rows.sort((a, b) => a.finalPrice - b.finalPrice);
  }

  function enrichItem(item) {
    const cp = Number(item.coupangPrice) || 0;
    const nv = Number(item.naverPrice) || 0;
    const savings = nv - cp;
    const savingsPct = nv > 0 ? Math.round((savings / nv) * 1000) / 10 : 0;
    const evaluatedMalls = buildMallOffers(item);
    const bestMall = evaluatedMalls[0];
    const cfg = getRtConfig();
    const activePartnerId = cfg.partnerId || state.defaultPartnerId || '';
    return {
      ...item,
      coupangUrl: toCoupangPartnersLink(item.coupangUrl, activePartnerId),
      coupangPrice: cp,
      naverPrice: nv,
      savings,
      savingsPct,
      isCoupangCheaper: savings > 0,
      evaluatedMalls,
      bestMall
    };
  }

  const SYNONYM_GROUPS = [
    ['휴지', '화장지', '롤화장지', '두루마리', '롤티슈', '각티슈', '키친타올', '키친타월', '티슈'],
    ['물티슈', '아기물티슈', '유아물티슈', '베베숲'],
    ['물', '생수', '먹는샘물', '삼다수', '석수', '탐사수', '무라벨생수'],
    ['밥', '즉석밥', '햇반', '오뚜기밥', '흰밥'],
    ['청소기', '로봇청소기', '무선청소기', '진공청소기', '물걸레청소기', '로보락'],
    ['이어폰', '블루투스이어폰', '무선이어폰', '유선이어폰', '에어팟', '이어팟', 'earpods', '갤럭시버즈', '버즈'],
    ['마우스', '무선마우스', '게이밍마우스', '블루투스마우스', '로지텍'],
    ['모니터', '게이밍모니터', '울트라기어', '27인치'],
    ['외장하드', '외장ssd', 'ssd', 'usb메모리'],
    ['커피', '커피머신', '캡슐커피', '네스프레소', '커피믹스', '믹스커피', '맥심', '카누', '아메리카노'],
    ['전자레인지', '전자렌지', '렌지'],
    ['밥솥', '전기밥솥', '압력밥솥', '전기압력밥솥'],
    ['전기포트', '커피포트', '전기주전자', '주전자'],
    ['프라이팬', '후라이팬', '인덕션팬', '냄비', '테팔'],
    ['라면', '봉지라면', '컵라면', '신라면', '멀티팩'],
    ['김치', '맛김치', '포기김치', '배추김치', '종가', '종가집'],
    ['세제', '세탁세제', '액체세제', '빨래세제', '퍼실'],
    ['섬유유연제', '유연제', '다우니'],
    ['샴푸', '린스', '트리트먼트', '헤어케어'],
    ['유산균', '락토핏', '프로바이오틱스', '영양제', '비타민'],
    ['로션', '바디로션', '수분크림', '보습크림', '세타필'],
    ['선크림', '썬크림', '자외선차단제', '라운드랩']
  ];

  function expandQueryToken(tok) {
    const clean = tok.trim().toLowerCase();
    if (!clean) return [];
    const variants = new Set([clean]);
    for (const grp of SYNONYM_GROUPS) {
      if (grp.some(w => w.includes(clean) || clean.includes(w))) {
        grp.forEach(w => variants.add(w));
      }
    }
    return Array.from(variants);
  }

  function matchesSearchQuery(item, q) {
    if (!q) return true;
    const hay = `${item.title} ${item.brand || ''} ${item.specs || ''} ${item.searchTags || ''}`.toLowerCase();
    const hayCompact = hay.replace(/\s+/g, '');
    const tokens = q.split(/\s+/).filter(Boolean);
    return tokens.every(tok => {
      const variants = expandQueryToken(tok);
      return variants.some(v => hay.includes(v) || hayCompact.includes(v));
    });
  }

  function getFilteredItems() {
    const custom = getCustomItems();
    const baseSource = state.liveItems.length > 0 ? state.liveItems : [...custom, ...state.rawItems];
    const all = baseSource.map(enrichItem);
    const q = state.query.trim().toLowerCase();

    let filtered = all.filter(item => {
      if (state.onlyCoupangCheaper && !item.isCoupangCheaper && !item.coupangOnlyLive) return false;
      // 검색어가 입력된 경우에는 현재 선택된 카테고리 탭에 가려지지 않도록 전체 카테고리에서 검색
      if (!q && state.liveItems.length === 0 && state.category !== 'all' && item.category !== state.category) return false;
      if (state.liveItems.length === 0 && q) {
        return matchesSearchQuery(item, q);
      }
      return true;
    });

    // 검색어를 명시적으로 입력했는데 '쿠팡이 더 싼 상품만' 필터 때문에 0건이면 타몰 우위 비교상품도 함께 표시
    if (q && filtered.length === 0 && state.onlyCoupangCheaper && state.liveItems.length === 0) {
      filtered = all.filter(item => matchesSearchQuery(item, q));
    }

    if (state.sortBy === 'savings_desc') {
      filtered.sort((a, b) => b.savings - a.savings);
    } else if (state.sortBy === 'pct_desc') {
      filtered.sort((a, b) => b.savingsPct - a.savingsPct);
    } else if (state.sortBy === 'price_asc') {
      filtered.sort((a, b) => a.coupangPrice - b.coupangPrice);
    }

    return { all, filtered };
  }

  function buildDanawaTrendSvg(item) {
    if (!item.trend || !item.trend[state.trendPeriod]) {
      return `
        <div class="h-32 flex flex-col items-center justify-center bg-[#f9fafb] rounded-xl border border-[#e5e7eb] text-center px-3">
          <span class="text-xs font-bold text-[#374151]">실시간 API 조회 상품</span>
          <span class="text-[11px] text-[#6b7280] mt-1">현재 쿠팡가 ${item.coupangPrice.toLocaleString()}원 / 네이버 ${item.naverPrice.toLocaleString()}원</span>
        </div>
      `;
    }

    const pts = item.trend[state.trendPeriod];
    const W = 280;
    const H = 115;
    const padL = 16;
    const padR = 16;
    const padT = 22;
    const padB = 22;
    const minP = Math.min(...pts) * 0.985;
    const maxP = Math.max(...pts) * 1.015;
    const range = Math.max(1, maxP - minP);

    const coords = pts.map((v, i) => ({
      val: v,
      x: padL + (i / (pts.length - 1)) * (W - padL - padR),
      y: padT + (H - padT - padB) - ((v - minP) / range) * (H - padT - padB)
    }));

    // Smooth SVG curve
    let d = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C ${cx},${prev.y.toFixed(1)} ${cx},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
    }

    const peak = coords.reduce((a, b) => (b.val > a.val ? b : a), coords[0]);
    const last = coords[coords.length - 1];
    const labels = state.trendPeriod === '1m'
      ? ['4주전', '3주전', '2주전', '1주전', '현재']
      : state.trendPeriod === '3m'
      ? ['3개월전', '2개월전', '1개월전', '2주전', '현재']
      : ['6개월전', '4개월전', '2개월전', '1개월전', '현재'];

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none">
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#e5e7eb" stroke-width="1"/>
        <path d="${d}" fill="none" stroke="#1d64f2" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="${peak.x.toFixed(1)}" cy="${peak.y.toFixed(1)}" r="3.5" fill="#ef4444"/>
        <text x="${Math.min(W - 42, Math.max(42, peak.x)).toFixed(1)}" y="${Math.max(12, peak.y - 7).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="#ef4444">${peak.val.toLocaleString()}원</text>
        <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4.5" fill="#1d64f2" stroke="#ffffff" stroke-width="1.5"/>
        ${coords.map((c, idx) => (idx === 0 || idx === 2 || idx === coords.length - 1)
          ? `<text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#6b7280">${labels[idx]}</text>`
          : '').join('')}
      </svg>
    `;
  }

  function renderStatusBadges(filteredCount) {
    const badge = document.getElementById('data-mode-badge');
    const headerDot = document.getElementById('header-api-dot');
    const headerLabel = document.getElementById('header-partner-label');
    const listCountEl = document.getElementById('list-count-text');

    const cfg = getRtConfig();
    const activePartnerId = (cfg.partnerId || state.defaultPartnerId || '').trim().toUpperCase();
    const isLiveMode = state.mode === 'live' || state.liveItems.length > 0 || (state.rtConnected && state.rtConfiguredKeys);
    const isPartnerConnected = Boolean(activePartnerId || isLiveMode);

    if (headerDot) {
      headerDot.className = `w-2 h-2 rounded-full ${isPartnerConnected ? 'bg-emerald-500' : 'bg-amber-500'}`;
    }

    if (headerLabel) {
      headerLabel.textContent = activePartnerId ? `파트너스 연결됨 (${activePartnerId})` : '쿠팡파트너스 연결';
    }

    if (badge) {
      if (state.liveItems.length > 0) {
        badge.className = 'hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold whitespace-nowrap';
        badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span><span>실시간 API 검색: ${state.query}</span>`;
      } else if (state.mode === 'live' && activePartnerId) {
        badge.className = 'hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold whitespace-nowrap';
        badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>공식 API 연동됨 (${activePartnerId})</span>`;
      } else if (activePartnerId) {
        badge.className = 'hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold whitespace-nowrap';
        badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>수익링크 적용됨 (${activePartnerId})</span>`;
      } else if (isLiveMode) {
        badge.className = 'hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold whitespace-nowrap';
        badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>실시간 API 연결됨</span>`;
      } else {
        badge.className = 'hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-extrabold whitespace-nowrap';
        badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span><span>파트너스 ID 미설정</span>`;
      }
    }

    if (listCountEl) {
      listCountEl.textContent = `${filteredCount}개`;
    }
  }

  function renderDanawaBoard() {
    const board = document.getElementById('danawa-board');
    if (!board) return;

    if (state.isLoadingLive) {
      board.innerHTML = `
        <div class="py-16 text-center">
          <div class="w-10 h-10 border-4 border-[#1d64f2] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <div class="text-base font-extrabold text-[#111827]">"${state.query}" 실시간 가격비교 중...</div>
          <p class="text-xs text-[#6b7280] mt-1">쿠팡파트너스 API와 네이버 쇼핑 API를 동시 조회하고 있습니다.</p>
        </div>
      `;
      return;
    }

    const { all, filtered } = getFilteredItems();
    const hasQuery = Boolean(state.query.trim());

    if (hasQuery && filtered.length === 0) {
      const qSafe = state.query.trim().replace(/[<>"']/g, '');
      const cfg = getRtConfig();
      const pid = (cfg.partnerId || state.defaultPartnerId || 'AF1949001').trim();
      const cpSearchUrl = `https://link.coupang.com/re/AFFSRP?lptag=${encodeURIComponent(pid)}&pageKey=${encodeURIComponent(qSafe)}`;
      const quickTags = ['휴지', '물티슈', '생수', '라면', '즉석밥', '커피', '세제', '샴푸', '청소기', '전자레인지', '이어폰', '마우스', '선크림', '유산균'];
      board.innerHTML = `
        <div class="py-10 px-4 text-center max-w-xl mx-auto">
          <div class="text-lg font-black text-[#111827] mb-1.5">"${qSafe}" 비교 상품 안내</div>
          <p class="text-xs text-[#6b7280] leading-relaxed mb-5">
            현재 자동 수집된 비교 목록에 일치하는 상품이 없습니다. 아래 쿠팡 실시간 특가 검색으로 바로 이동하거나 인기 비교 키워드를 선택해 보세요.
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2.5 mb-6">
            <a href="https://www.coupang.com/np/search?q=${encodeURIComponent(qSafe)}" target="_blank" rel="noopener noreferrer"
              onclick="this.href='${cpSearchUrl}'"
              class="px-4 py-2.5 rounded-lg bg-[#1d64f2] hover:bg-blue-700 text-white text-xs font-extrabold">
              쿠팡에서 "${qSafe}" 최저가 바로 검색 →
            </a>
            <button type="button" onclick="window.resetFilters()"
              class="px-4 py-2.5 rounded-lg border border-[#d1d5db] hover:border-[#111827] text-xs font-bold text-[#374151]">
              전체 비교상품 보기
            </button>
          </div>
          <div class="pt-4 border-t border-[#f3f4f6]">
            <div class="text-[11px] font-extrabold text-[#6b7280] mb-2">인기 최저가 비교 키워드</div>
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              ${quickTags.map(t => `
                <button type="button" onclick="window.quickKeyword('${t}')"
                  class="px-2.5 py-1 rounded-full bg-[#f3f4f6] hover:bg-[#eff6ff] hover:text-[#1d64f2] text-[11px] font-bold text-[#374151]">
                  #${t}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      return;
    }

    const pool = filtered.length > 0 ? filtered : all;
    if (pool.length === 0) {
      board.innerHTML = `<div class="py-10 text-center text-sm text-[#6b7280]">표시할 상품이 없습니다.</div>`;
      return;
    }

    let selected = pool.find(x => x.id === state.selectedId);
    if (!selected) {
      selected = pool[0];
      state.selectedId = selected.id;
    }

    const best = selected.bestMall;
    const isWished = getWishIds().includes(selected.id);
    const otherProducts = pool.filter(x => x.id !== selected.id).slice(0, 3);
    const compMallLabel = selected.competitorMall || '타 쇼핑몰';

    const thumbHtml = selected.image
      ? `<img src="${selected.image}" alt="${selected.title}" class="w-full h-full object-contain p-4 bg-white">`
      : getVisualSvg(selected.visualType, selected.brand);

    const diagText = selected.coupangOnlyLive
      ? `쿠팡파트너스 실시간 Open API 조회 상품입니다 (<strong class="text-[#1d64f2]">${selected.coupangPrice.toLocaleString()}원</strong>). 아래 쇼핑몰을 클릭해 타몰 실시간 가격과 비교해 보세요.`
      : selected.isCoupangCheaper
      ? `${compMallLabel} 최저가(${selected.naverPrice.toLocaleString()}원) 대비 <strong class="text-[#1d64f2]">${selected.savings.toLocaleString()}원(-${selected.savingsPct}%)</strong> 더 저렴합니다!`
      : `현재 ${compMallLabel} 최저가(${selected.naverPrice.toLocaleString()}원)가 쿠팡보다 ${Math.abs(selected.savings).toLocaleString()}원 저렴합니다.`;

    board.innerHTML = `
      <!-- Top Product Title & Utility Icons (Danawa Header) -->
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 mb-6 border-b border-[#e5e7eb]">
        <div>
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            <h1 class="text-xl sm:text-[23px] font-black text-[#111827] tracking-tight leading-snug">${selected.title}</h1>
            <span class="px-2.5 py-0.5 rounded-full bg-[#00b493] text-white text-[11px] font-extrabold whitespace-nowrap">
              ${selected.isCoupangCheaper ? '쿠팡 최저가 우위' : '가격비교'}
            </span>
          </div>
          <p class="text-xs text-[#6b7280] leading-relaxed">${selected.specs || `${selected.brand} · 로켓배송 및 오픈마켓 최저가 비교`}</p>
        </div>

        <div class="flex items-center gap-4 text-xs text-[#6b7280] flex-shrink-0 pt-1">
          <button type="button" onclick="window.handleToggleWish('${selected.id}')" class="flex flex-col items-center gap-0.5 hover:text-[#e60023]">
            <i data-lucide="heart" class="w-4 h-4 ${isWished ? 'text-[#e60023] fill-current' : ''}"></i>
            <span class="text-[11px] font-bold">관심</span>
          </button>
          <button type="button" onclick="window.copyCurrentCompare('${selected.id}')" class="flex flex-col items-center gap-0.5 hover:text-[#1d64f2]">
            <i data-lucide="share-2" class="w-4 h-4"></i>
            <span class="text-[11px] font-bold">공유</span>
          </button>
        </div>
      </div>

      <!-- 3-Column Danawa Main Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        
        <!-- Left Col (4/12): Product Image & Metadata -->
        <div class="lg:col-span-4">
          <div class="aspect-square w-full rounded-xl border border-[#e5e7eb] bg-white overflow-hidden flex items-center justify-center">
            ${thumbHtml}
          </div>
          <div class="mt-3 flex items-center justify-center gap-2 text-[11px] text-[#6b7280]">
            <span>등록: ${selected.regDate || '2026.'}</span>
            <span>·</span>
            <span>제조사: ${selected.brand || '공식'}</span>
            <span>·</span>
            <span>비교: 쿠팡×네이버</span>
          </div>
        </div>

        <!-- Center Col (5/12): Lowest Price, Diagnostic Box & Shopping Mall Table -->
        <div class="lg:col-span-5">
          <!-- Big Lowest Price Row -->
          <div class="flex items-center justify-between gap-3 mb-4">
            <span class="text-sm font-extrabold text-[#111827]">최저가</span>
            <div class="flex items-center gap-3">
              <span class="text-2xl sm:text-[28px] font-black text-[#1d64f2] tabular-nums tracking-tight">
                ${best.finalPrice.toLocaleString('ko-KR')}<span class="text-lg font-bold">원</span>
              </span>
              <a href="${best.url}" target="_blank" rel="noopener noreferrer"
                class="px-4 py-2.5 rounded-md bg-[#111827] hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold whitespace-nowrap transition-colors">
                최저가 구매하기
              </a>
            </div>
          </div>

          <!-- Diagnostic Box -->
          <div class="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fcfcfd] mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="text-xs leading-relaxed">
              <div class="font-extrabold text-[#111827] mb-0.5">[가격 진단] 쿠팡 vs 네이버 실시간 비교</div>
              <div class="text-[#4b5563]">${diagText}</div>
            </div>
            <a href="${selected.coupangUrl}" target="_blank" rel="noopener noreferrer"
              class="px-3 py-1.5 rounded-full border border-[#1d64f2] text-[#1d64f2] hover:bg-[#eff6ff] text-[11px] font-extrabold whitespace-nowrap self-start sm:self-center">
              쿠팡 바로가기 →
            </a>
          </div>

          <!-- Mall Comparison Table Header with Toggles -->
          <div class="flex items-center justify-between pb-2.5 border-b border-[#111827]">
            <h3 class="text-sm font-black text-[#111827]">쇼핑몰별 최저가</h3>
            <div class="flex items-center gap-3 text-xs font-bold text-[#374151]">
              <button type="button" id="btn-toggle-shipping" class="inline-flex items-center gap-1.5">
                <span>배송비 포함</span>
                <span class="dnw-switch ${state.includeShipping ? 'on' : ''}">
                  <span class="dnw-switch-text">${state.includeShipping ? 'ON' : 'OFF'}</span>
                  <span class="dnw-switch-knob"></span>
                </span>
              </button>
              <button type="button" id="btn-toggle-card" class="inline-flex items-center gap-1.5">
                <span>카드할인</span>
                <span class="dnw-switch ${state.includeCardDiscount ? 'on' : ''}">
                  <span class="dnw-switch-text">${state.includeCardDiscount ? 'ON' : 'OFF'}</span>
                  <span class="dnw-switch-knob"></span>
                </span>
              </button>
            </div>
          </div>

          <!-- Mall Rows -->
          <div class="divide-y divide-[#f3f4f6]">
            ${selected.evaluatedMalls.map((m, idx) => `
              <a href="${m.url}" target="_blank" rel="noopener noreferrer"
                class="flex items-center justify-between gap-2 py-3 px-1 hover:bg-[#f8fbff] transition-colors group">
                <div class="w-24 flex-shrink-0">
                  ${getMallWordmarkHtml(m.id, m.name)}
                </div>
                <div class="flex items-center justify-end gap-1.5 w-28 flex-shrink-0 tabular-nums">
                  ${m.isDirectLinkOnly
                    ? `<span class="text-xs font-extrabold text-[#4b5563] group-hover:text-[#1d64f2] group-hover:underline">가격확인 →</span>`
                    : `${idx === 0 ? `<span class="text-[11px] font-extrabold text-[#1d64f2]">최저가</span>` : ''}
                       <span class="text-sm font-black ${idx === 0 ? 'text-[#1d64f2]' : 'text-[#111827]'} group-hover:underline">
                         ${m.finalPrice.toLocaleString('ko-KR')}원
                       </span>`}
                </div>
                <div class="text-[11px] text-[#6b7280] w-20 text-center hidden sm:block whitespace-nowrap">
                  ${m.shippingText || '무료배송'}
                </div>
                <div class="text-[11px] text-[#6b7280] flex-1 text-right truncate">
                  ${m.benefit || ''}
                </div>
              </a>
            `).join('')}
          </div>
        </div>

        <!-- Right Col (3/12): Price Trend Chart, Rating & Related Products -->
        <div class="lg:col-span-3 space-y-5 lg:border-l lg:border-[#f3f4f6] lg:pl-6">
          
          <!-- Price Trend Chart -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-sm font-black text-[#111827]">최저가 추이</h3>
              <span class="text-[11px] text-[#6b7280]">단위: 원</span>
            </div>
            ${buildDanawaTrendSvg(selected)}
            <div class="flex items-center justify-center gap-1.5 mt-2">
              <button type="button" data-period="1m" class="period-tab ${state.trendPeriod === '1m' ? 'active' : ''}">1개월</button>
              <button type="button" data-period="3m" class="period-tab ${state.trendPeriod === '3m' ? 'active' : ''}">3개월</button>
              <button type="button" data-period="6m" class="period-tab ${state.trendPeriod === '6m' ? 'active' : ''}">6개월</button>
            </div>
          </div>

          <!-- Rating & Key Highlights -->
          <div class="pt-4 border-t border-[#f3f4f6]">
            <div class="flex items-center gap-1.5 mb-2">
              <span class="text-sm font-black text-[#111827]">상품만족도</span>
              <span class="text-sm font-black text-[#1d64f2]">${selected.rating || '4.9'}점</span>
              <span class="text-xs text-[#6b7280]">(${(selected.reviewCount || 0).toLocaleString()})</span>
            </div>
            <div class="text-xs text-[#4b5563] space-y-1.5 leading-relaxed">
              <p class="flex items-center gap-1.5">
                <span class="text-amber-400">★★★★★</span>
                <span>${selected.isRocket ? '로켓배송 빠른 도착 지원' : '무료배송 최저가 상품'}</span>
              </p>
              <p class="text-[11px] text-[#6b7280]">
                ${selected.isCoupangCheaper
                  ? `네이버 최저가 대비 ${selected.savings.toLocaleString()}원 절약 가능`
                  : '쇼핑몰별 배송비·카드할인 조건을 꼭 비교해 보세요.'}
              </p>
            </div>
          </div>

          <!-- Other Products Switcher -->
          ${otherProducts.length > 0 ? `
          <div class="pt-4 border-t border-[#f3f4f6]">
            <h4 class="text-xs font-black text-[#111827] mb-2.5">다른 비교 추천 상품</h4>
            <div class="grid grid-cols-3 gap-2">
              ${otherProducts.map(op => {
                const opImg = op.image
                  ? `<img src="${op.image}" alt="${op.title}" class="w-full h-full object-contain p-1">`
                  : getVisualSvg(op.visualType, op.brand);
                return `
                  <button type="button" onclick="window.selectBoardProduct('${op.id}')"
                    class="text-left group" title="${op.title}">
                    <div class="aspect-square rounded-lg border border-[#e5e7eb] group-hover:border-[#1d64f2] overflow-hidden bg-white mb-1">
                      ${opImg}
                    </div>
                    <div class="text-[10px] font-bold text-[#374151] truncate">${op.title}</div>
                    <div class="text-[11px] font-black text-[#1d64f2] tabular-nums">${op.coupangPrice.toLocaleString()}원</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>` : ''}

        </div>

      </div>
    `;

    // Bind toggles inside board
    document.getElementById('btn-toggle-shipping')?.addEventListener('click', () => {
      state.includeShipping = !state.includeShipping;
      renderDanawaBoard();
    });
    document.getElementById('btn-toggle-card')?.addEventListener('click', () => {
      state.includeCardDiscount = !state.includeCardDiscount;
      renderDanawaBoard();
    });
    board.querySelectorAll('[data-period]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.trendPeriod = btn.getAttribute('data-period');
        renderDanawaBoard();
      });
    });

    if (window.lucide) window.lucide.createIcons();
  }

  function renderDealsList() {
    const listEl = document.getElementById('deals-list');
    if (!listEl) return;

    const { filtered } = getFilteredItems();
    renderStatusBadges(filtered.length);

    if (filtered.length === 0) {
      const qSafe = (state.query || '').replace(/"/g, '&quot;');
      listEl.innerHTML = `
        <div class="bg-white rounded-xl border border-[#e5e7eb] p-8 text-center">
          <p class="text-sm font-bold text-[#111827] mb-2">"${qSafe || '선택한 조건'}"에 해당하는 상품이 없습니다.</p>
          <button type="button" onclick="window.resetFilters()" class="px-4 py-2 rounded-lg bg-[#1d64f2] text-white text-xs font-extrabold">
            전체 상품 보기
          </button>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map(item => {
      const isSelected = item.id === state.selectedId;
      const thumbHtml = item.image
        ? `<img src="${item.image}" alt="${item.title}" class="w-full h-full object-contain p-1.5 bg-white">`
        : getVisualSvg(item.visualType, item.brand);

      return `
        <div onclick="window.selectBoardProduct('${item.id}')"
          class="dnw-list-row p-4 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 ${isSelected ? 'selected' : ''}">
          
          <div class="flex items-start gap-3.5 min-w-0 flex-1">
            <div class="w-20 h-20 rounded-lg border border-[#e5e7eb] bg-white overflow-hidden flex-shrink-0">
              ${thumbHtml}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5 mb-1">
                ${item.coupangOnlyLive
                  ? `<span class="px-2 py-0.5 rounded bg-[#1d64f2] text-white text-[10px] font-black">쿠팡 실시간 API</span>`
                  : item.isCoupangCheaper
                  ? `<span class="px-2 py-0.5 rounded bg-[#e60023] text-white text-[10px] font-black tabular-nums">쿠팡이 ${item.savings.toLocaleString()}원 저렴 (-${item.savingsPct}%)</span>`
                  : `<span class="px-2 py-0.5 rounded bg-slate-600 text-white text-[10px] font-bold">${item.competitorMall || '타몰'} 우위</span>`}
                ${item.isRocket ? `<span class="px-2 py-0.5 rounded bg-blue-50 text-[#1d64f2] text-[10px] font-extrabold">로켓배송</span>` : ''}
                ${item.isCustom ? `<span class="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">직접등록</span>` : ''}
              </div>
              <h3 class="text-sm sm:text-[15px] font-extrabold text-[#111827] leading-snug mb-1">${item.title}</h3>
              <p class="text-[11px] text-[#6b7280] line-clamp-1">${item.specs || ''}</p>
            </div>
          </div>

          <div class="flex items-center justify-between md:justify-end gap-4 sm:gap-6 flex-shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#f3f4f6]">
            <div class="text-left md:text-right tabular-nums">
              <div class="text-[11px] text-[#6b7280]">
                ${item.coupangOnlyLive
                  ? `타몰 바로비교 지원`
                  : `${item.competitorMall || '타몰 최저'} <span class="line-through">${item.naverPrice.toLocaleString()}원</span>`}
              </div>
              <div class="text-base sm:text-lg font-black text-[#1d64f2]">
                쿠팡 ${item.coupangPrice.toLocaleString()}원
              </div>
            </div>

            <div class="flex items-center gap-1.5" onclick="event.stopPropagation()">
              <button type="button" onclick="window.selectBoardProduct('${item.id}')"
                class="px-3 py-2 rounded-lg border border-[#d1d5db] hover:border-[#1d64f2] text-xs font-bold text-[#374151] whitespace-nowrap">
                상세비교
              </button>
              <a href="${item.coupangUrl}" target="_blank" rel="noopener noreferrer"
                class="px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-slate-800 text-white text-xs font-extrabold whitespace-nowrap">
                구매하기
              </a>
              ${item.isCustom ? `<button type="button" onclick="window.deleteCustomDeal('${item.id}')" class="p-2 text-slate-400 hover:text-rose-500" title="삭제"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
            </div>
          </div>

        </div>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
  }

  function renderAll() {
    renderDanawaBoard();
    renderDealsList();
  }

  function renderCategories() {
    const strip = document.getElementById('category-strip');
    if (!strip) return;
    strip.innerHTML = CATEGORIES.map(c => `
      <button type="button" data-cat="${c.id}" class="cat-tab ${c.id === state.category ? 'active' : ''}">
        ${c.name}
      </button>
    `).join('');

    strip.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.category = btn.getAttribute('data-cat');
        renderCategories();
        renderAll();
      });
    });
  }

  window.selectBoardProduct = function (id) {
    state.selectedId = id;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.handleToggleWish = toggleWishId;

  window.copyCurrentCompare = function (id) {
    const { all } = getFilteredItems();
    const item = all.find(x => x.id === id);
    if (!item) return;
    const text = `[쿠팡다나와 가격비교] ${item.title}\n쿠팡가: ${item.coupangPrice.toLocaleString()}원 vs 네이버 최저가: ${item.naverPrice.toLocaleString()}원\n구매링크: ${item.coupangUrl}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => window.showToast('비교 정보가 클립보드에 복사되었습니다!'));
    }
  };

  window.resetFilters = function () {
    state.category = 'all';
    state.query = '';
    state.selectedId = null;
    state.liveItems = [];
    const inp = document.getElementById('search-input');
    const mInp = document.getElementById('mobile-search-input');
    const clearBtn = document.getElementById('btn-clear-search');
    if (inp) inp.value = '';
    if (mInp) mInp.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    renderCategories();
    renderAll();
  };

  window.quickKeyword = function (kw) {
    const inp = document.getElementById('search-input');
    const mInp = document.getElementById('mobile-search-input');
    const clearBtn = document.getElementById('btn-clear-search');
    if (inp) inp.value = kw;
    if (mInp) mInp.value = kw;
    if (clearBtn) clearBtn.classList.toggle('hidden', !kw);
    state.selectedId = null;
    window.triggerRealtimeSearch(kw);
  };

  window.deleteCustomDeal = function (id) {
    const list = getCustomItems().filter(x => x.id !== id);
    saveCustomItems(list);
    renderAll();
    window.showToast('등록한 상품이 삭제되었습니다.');
  };

  async function checkRtHealth(silent = true) {
    const cfg = getRtConfig();
    if (!cfg.endpoint) {
      state.rtConnected = false;
      state.rtConfiguredKeys = false;
      renderAll();
      return { ok: false, reason: 'API 서버 주소가 비어 있습니다.' };
    }

    const base = cfg.endpoint.replace(/\/+$/, '');
    try {
      const resp = await fetch(`${base}/api/health`, {
        headers: buildRtHeaders(cfg)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.rtConnected = Boolean(data.ok);
      state.rtConfiguredKeys = Boolean(data.configured);
      renderAll();
      if (!silent) {
        window.showToast(data.configured ? '실시간 API 서버 및 키 연결 성공!' : '서버 연결됨 (API 키 설정이 필요합니다)');
      }
      return data;
    } catch (err) {
      state.rtConnected = false;
      state.rtConfiguredKeys = false;
      renderAll();
      return { ok: false, reason: err.message || '서버에 연결할 수 없습니다.' };
    }
  }

  window.triggerRealtimeSearch = async function (query) {
    const q = (query || '').trim();
    state.query = q;

    if (!q) {
      state.liveItems = [];
      renderAll();
      return;
    }

    const cfg = getRtConfig();
    if (!cfg.endpoint) {
      state.liveItems = [];
      state.selectedId = null;
      renderAll();
      return;
    }

    const base = cfg.endpoint.replace(/\/+$/, '');
    state.isLoadingLive = true;
    renderDanawaBoard();

    try {
      const resp = await fetch(`${base}/api/compare?q=${encodeURIComponent(q)}`, {
        headers: buildRtHeaders(cfg)
      });
      const data = await resp.json();
      state.isLoadingLive = false;

      if (!resp.ok || !data.ok) {
        state.liveItems = [];
        renderAll();
        window.showToast(data.error || '실시간 API 조회 실패 (연결 설정을 확인해 주세요)');
        return;
      }

      state.liveItems = Array.isArray(data.items) ? data.items : [];
      state.selectedId = state.liveItems[0]?.id || null;
      state.rtConnected = true;
      state.rtConfiguredKeys = true;
      renderAll();
      window.showToast(`"${q}" 실시간 비교 ${state.liveItems.length}건 완료!`);
    } catch (err) {
      state.isLoadingLive = false;
      state.liveItems = [];
      renderAll();
      window.showToast('실시간 API 서버와 통신할 수 없습니다.');
    }
  };

  async function loadDealsJson() {
    try {
      const resp = await fetch(`data/deals.json?t=${Date.now()}`);
      if (!resp.ok) throw new Error('Failed to load deals.json');
      const data = await resp.json();
      state.mode = data.mode || 'sample';
      state.defaultPartnerId = (data.partnerId || '').trim();
      state.rawItems = Array.isArray(data.items) ? data.items : [];
    } catch (err) {
      state.rawItems = [];
      window.showToast('상품 데이터를 불러오지 못했습니다.');
    }
    renderAll();
  }

  function bindEvents() {
    const searchInput = document.getElementById('search-input');
    const searchForm = document.getElementById('search-form');
    const clearBtn = document.getElementById('btn-clear-search');

    let timer;
    searchInput?.addEventListener('input', (e) => {
      state.query = e.target.value;
      state.selectedId = null;
      clearBtn?.classList.toggle('hidden', !state.query);
      if (!state.query.trim()) {
        state.liveItems = [];
      }
      clearTimeout(timer);
      timer = setTimeout(renderAll, 180);
    });

    clearBtn?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      state.query = '';
      state.liveItems = [];
      clearBtn.classList.add('hidden');
      renderAll();
    });

    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      window.triggerRealtimeSearch(searchInput?.value || '');
    });

    document.getElementById('toggle-cheaper-only')?.addEventListener('change', (e) => {
      state.onlyCoupangCheaper = e.target.checked;
      renderAll();
    });

    document.getElementById('sort-select')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderAll();
    });

    // Add Deal Modal
    const addModal = document.getElementById('add-deal-modal');
    document.getElementById('btn-open-add-deal')?.addEventListener('click', () => addModal?.classList.remove('hidden'));
    document.getElementById('btn-close-add-deal')?.addEventListener('click', () => addModal?.classList.add('hidden'));
    addModal?.addEventListener('click', (e) => {
      if (e.target === addModal) addModal.classList.add('hidden');
    });

    document.getElementById('add-deal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = document.getElementById('add-title').value.trim();
      const cpPrice = parseInt(document.getElementById('add-cp-price').value, 10) || 0;
      const nvPrice = parseInt(document.getElementById('add-nv-price').value, 10) || 0;
      const otPrice = parseInt(document.getElementById('add-ot-price').value, 10) || 0;
      const cpUrl = document.getElementById('add-cp-url').value.trim();
      const imgUrl = document.getElementById('add-img-url').value.trim();
      const cat = document.getElementById('add-category').value;
      const isRocket = document.getElementById('add-rocket').checked;

      if (!title || cpPrice <= 0 || nvPrice <= 0) {
        window.showToast('상품명, 쿠팡 가격, 네이버 가격을 입력해 주세요.');
        return;
      }

      const newDeal = {
        id: 'custom-' + Date.now(),
        title,
        specs: '사용자 직접 등록 비교 상품',
        category: cat,
        image: imgUrl,
        visualType: 'earbuds',
        brand: '직접등록',
        regDate: '오늘',
        coupangPrice: cpPrice,
        naverPrice: nvPrice,
        otherPrice: otPrice || nvPrice,
        otherMall: '타몰',
        isRocket,
        isFreeShipping: true,
        isCustom: true,
        coupangUrl: cpUrl || `https://www.coupang.com/np/search?q=${encodeURIComponent(title)}`,
        naverUrl: `https://search.naver.com/search.naver?where=nexearch&query=${encodeURIComponent(title)}`
      };

      const list = getCustomItems();
      list.unshift(newDeal);
      saveCustomItems(list);
      state.selectedId = newDeal.id;

      e.target.reset();
      addModal?.classList.add('hidden');
      renderAll();
      window.showToast('새 쿠팡파트너스 상품이 등록되었습니다!');
    });

    // Coupang Partners ID & Realtime API Settings Modal
    const guideModal = document.getElementById('guide-modal');
    const rtTestBox = document.getElementById('rt-test-result');

    function readRtForm() {
      return {
        partnerId: (document.getElementById('rt-partner-id')?.value || '').trim().toUpperCase(),
        endpoint: (document.getElementById('rt-endpoint')?.value || '').trim().replace(/\/+$/, ''),
        cpAk: (document.getElementById('rt-cp-ak')?.value || '').trim(),
        cpSk: (document.getElementById('rt-cp-sk')?.value || '').trim(),
        nvId: (document.getElementById('rt-nv-id')?.value || '').trim(),
        nvSk: (document.getElementById('rt-nv-sk')?.value || '').trim()
      };
    }

    document.getElementById('btn-open-guide')?.addEventListener('click', () => {
      const cfg = getRtConfig();
      if (document.getElementById('rt-partner-id')) document.getElementById('rt-partner-id').value = cfg.partnerId || state.defaultPartnerId || '';
      if (document.getElementById('rt-endpoint')) document.getElementById('rt-endpoint').value = cfg.endpoint || '';
      if (document.getElementById('rt-cp-ak')) document.getElementById('rt-cp-ak').value = cfg.cpAk || '';
      if (document.getElementById('rt-cp-sk')) document.getElementById('rt-cp-sk').value = cfg.cpSk || '';
      if (document.getElementById('rt-nv-id')) document.getElementById('rt-nv-id').value = cfg.nvId || '';
      if (document.getElementById('rt-nv-sk')) document.getElementById('rt-nv-sk').value = cfg.nvSk || '';
      if (rtTestBox) rtTestBox.classList.add('hidden');
      guideModal?.classList.remove('hidden');
    });

    document.getElementById('btn-close-guide')?.addEventListener('click', () => guideModal?.classList.add('hidden'));
    guideModal?.addEventListener('click', (e) => {
      if (e.target === guideModal) guideModal.classList.add('hidden');
    });

    document.getElementById('btn-test-rt-api')?.addEventListener('click', async () => {
      const cfg = readRtForm();
      saveRtConfig(cfg);
      if (rtTestBox) {
        rtTestBox.className = 'p-2.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700';
        rtTestBox.textContent = '연결 확인 중...';
        rtTestBox.classList.remove('hidden');
      }
      const res = await checkRtHealth(true);
      if (rtTestBox) {
        if (res.ok && res.hasCoupang && res.hasNaver) {
          rtTestBox.className = 'p-2.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
          rtTestBox.textContent = '✓ 쿠팡파트너스 + 네이버 쇼핑 API 모두 확인됨! 실시간 다중 쇼핑몰 가격비교 검색이 동작합니다.';
        } else if (res.ok && res.hasCoupang) {
          rtTestBox.className = 'p-2.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
          rtTestBox.textContent = '✓ 쿠팡파트너스 API 연결 성공! 실시간 쿠팡 검색이 가능합니다. (네이버 API 추가 시 타몰 가격 숫자까지 자동 비교)';
        } else if (res.ok) {
          rtTestBox.className = 'p-2.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200';
          rtTestBox.textContent = `서버 연결됨 — 쿠팡파트너스 API 키를 입력해 주세요.`;
        } else {
          rtTestBox.className = 'p-2.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200';
          rtTestBox.textContent = `연결 실패: ${res.reason}`;
        }
      }
    });

    document.getElementById('realtime-api-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cfg = readRtForm();
      saveRtConfig(cfg);
      if (cfg.endpoint) {
        await checkRtHealth(true);
      }
      renderAll();
      guideModal?.classList.add('hidden');
      if (cfg.partnerId) {
        window.showToast(`✓ 쿠팡파트너스 ID (${cfg.partnerId}) 수익 링크가 전 상품에 적용되었습니다!`);
      } else {
        window.showToast('설정이 저장되었습니다.');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderCategories();
    bindEvents();
    loadDealsJson();
    checkRtHealth(true);
    if (window.lucide) window.lucide.createIcons();
  });
})();
