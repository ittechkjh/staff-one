/**
 * 쿠팡싸다 (CoupangVS) - 쿠팡파트너스 × 네이버·타몰 직관적 최저가 비교 엔진
 */

(function () {
  const STORAGE_CUSTOM_KEY = 'coupangvs_custom_deals_v1';
  const STORAGE_RT_KEY = 'coupangvs_realtime_cfg_v1';

  const CATEGORIES = [
    { id: 'all', name: '전체' },
    { id: 'digital', name: '가전·디지털' },
    { id: 'living', name: '생활·생필품' },
    { id: 'food', name: '식품·생수' },
    { id: 'home', name: '홈·주방' },
    { id: 'beauty', name: '뷰티' }
  ];

  const state = {
    mode: 'sample',
    updatedAt: '',
    notice: '',
    rawItems: [],
    liveItems: [],
    isLoadingLive: false,
    rtConnected: false,
    rtConfiguredKeys: false,
    category: 'all',
    query: '',
    onlyCoupangCheaper: true,
    sortBy: 'savings_desc'
  };

  function getRtConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_RT_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
    return {
      endpoint: isLocal ? location.origin : '',
      cpAk: '',
      cpSk: '',
      nvId: '',
      nvSk: ''
    };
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

  // Toast helper
  window.showToast = function (msg) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  };

  function getVisualSvg(visualType, brand) {
    const map = {
      earbuds: ['#fff1f2', '#f04452', '<rect x="34" y="30" width="52" height="44" rx="16" fill="#fff" stroke="#f04452" stroke-width="3"/><line x1="34" y1="47" x2="86" y2="47" stroke="#f04452" stroke-width="2"/><circle cx="60" cy="60" r="3" fill="#f04452"/>'],
      laptop: ['#f1f5f9', '#1e293b', '<rect x="24" y="25" width="72" height="44" rx="5" fill="#fff" stroke="#1e293b" stroke-width="3"/><path d="M16 71h88l-5 6H21l-5-6z" fill="#1e293b"/>'],
      tissue: ['#ecfdf5', '#059669', '<ellipse cx="60" cy="34" rx="22" ry="8" fill="#fff" stroke="#059669" stroke-width="3"/><path d="M38 34v34c0 5 10 8 22 8s22-3 22-8V34" fill="#fff" stroke="#059669" stroke-width="3"/>'],
      coffee: ['#fffbeb', '#d97706', '<rect x="38" y="22" width="44" height="54" rx="8" fill="#fff" stroke="#d97706" stroke-width="3"/><rect x="48" y="54" width="24" height="16" rx="3" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>'],
      water: ['#ecfeff', '#0891b2', '<rect x="45" y="22" width="30" height="54" rx="7" fill="#fff" stroke="#0891b2" stroke-width="3"/><rect x="53" y="16" width="14" height="6" rx="2" fill="#0891b2"/><line x1="46" y1="44" x2="74" y2="44" stroke="#0891b2" stroke-width="2"/>'],
      cosmetic: ['#fdf2f8', '#db2777', '<rect x="44" y="32" width="32" height="44" rx="8" fill="#fff" stroke="#db2777" stroke-width="3"/><path d="M53 32v-8h14v8M60 17v7" stroke="#db2777" stroke-width="3" stroke-linecap="round"/>'],
      hair: ['#fdf2f8', '#e11d48', '<rect x="53" y="20" width="14" height="58" rx="7" fill="#fff" stroke="#e11d48" stroke-width="3"/><circle cx="60" cy="34" r="3" fill="#e11d48"/>'],
      ramen: ['#fef2f2', '#dc2626', '<rect x="28" y="28" width="64" height="46" rx="8" fill="#fff" stroke="#dc2626" stroke-width="3"/><circle cx="60" cy="51" r="13" fill="#fee2e2" stroke="#dc2626" stroke-width="2"/>'],
      robot: ['#eff6ff', '#2563eb', '<circle cx="60" cy="50" r="26" fill="#fff" stroke="#2563eb" stroke-width="3"/><circle cx="60" cy="40" r="6" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>']
    };
    const [bg, stroke, art] = map[visualType] || map.earbuds;
    const safeBrand = (brand || '').slice(0, 10);
    return `
      <svg viewBox="0 0 120 100" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <rect width="120" height="100" fill="${bg}"/>
        ${art}
        <text x="60" y="92" text-anchor="middle" fill="${stroke}" font-size="9" font-weight="800" opacity="0.85">${safeBrand}</text>
      </svg>
    `;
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

  function enrichItem(item) {
    const cp = Number(item.coupangPrice) || 0;
    const nv = Number(item.naverPrice) || 0;
    const ot = Number(item.otherPrice) || nv;
    const savings = nv - cp; // positive means Coupang is cheaper than Naver
    const savingsPct = nv > 0 ? Math.round((savings / nv) * 1000) / 10 : 0;
    const maxPrice = Math.max(cp, nv, ot, 1);

    return {
      ...item,
      coupangPrice: cp,
      naverPrice: nv,
      otherPrice: ot,
      savings,
      savingsPct,
      isCoupangCheaper: savings > 0,
      cpBarPct: Math.max(18, Math.round((cp / maxPrice) * 100)),
      nvBarPct: Math.max(18, Math.round((nv / maxPrice) * 100)),
      otBarPct: Math.max(18, Math.round((ot / maxPrice) * 100))
    };
  }

  function getFilteredItems() {
    const custom = getCustomItems();
    const baseSource = state.liveItems.length > 0 ? state.liveItems : [...custom, ...state.rawItems];
    const all = baseSource.map(enrichItem);
    const q = state.query.trim().toLowerCase();

    let filtered = all.filter(item => {
      if (state.onlyCoupangCheaper && !item.isCoupangCheaper) return false;
      if (state.liveItems.length === 0 && state.category !== 'all' && item.category !== state.category) return false;
      if (state.liveItems.length === 0 && q) {
        const hay = `${item.title} ${item.brand || ''} ${item.otherMall || ''}`.toLowerCase();
        return q.split(/\s+/).every(tok => hay.includes(tok));
      }
      return true;
    });

    if (state.sortBy === 'savings_desc') {
      filtered.sort((a, b) => b.savings - a.savings);
    } else if (state.sortBy === 'pct_desc') {
      filtered.sort((a, b) => b.savingsPct - a.savingsPct);
    } else if (state.sortBy === 'price_asc') {
      filtered.sort((a, b) => a.coupangPrice - b.coupangPrice);
    }

    return { all, filtered };
  }

  function renderStatusAndSummary(allItems, filteredItems) {
    const badge = document.getElementById('data-mode-badge');
    const headerDot = document.getElementById('header-api-dot');
    const summaryCount = document.getElementById('summary-cheaper-count');
    const summaryAvgPct = document.getElementById('summary-avg-pct');
    const summaryMaxSave = document.getElementById('summary-max-save');
    const listCountEl = document.getElementById('list-count-text');

    const isLiveMode = state.mode === 'live' || state.liveItems.length > 0 || (state.rtConnected && state.rtConfiguredKeys);

    if (headerDot) {
      headerDot.className = `w-2 h-2 rounded-full ${isLiveMode ? 'bg-emerald-500' : 'bg-amber-500'}`;
    }

    if (badge) {
      if (state.liveItems.length > 0) {
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold';
        badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span><span>실시간 검색 비교 결과 (${state.query})</span>`;
      } else if (isLiveMode) {
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold';
        badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>실시간 API 연결됨 · 검색창에 상품명을 입력해 보세요!</span>`;
      } else {
        badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-extrabold';
        badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>샘플 미리보기 (우측 상단 [실시간 API 연결] 시 즉시 검색)</span>`;
      }
    }

    const cheaperItems = allItems.filter(i => i.isCoupangCheaper);
    const avgPct = cheaperItems.length > 0
      ? (cheaperItems.reduce((acc, i) => acc + i.savingsPct, 0) / cheaperItems.length).toFixed(1)
      : '0.0';
    const maxSave = cheaperItems.length > 0
      ? Math.max(...cheaperItems.map(i => i.savings))
      : 0;

    if (summaryCount) summaryCount.textContent = `${cheaperItems.length}건`;
    if (summaryAvgPct) summaryAvgPct.textContent = `${avgPct}%`;
    if (summaryMaxSave) summaryMaxSave.textContent = `${maxSave.toLocaleString('ko-KR')}원`;
    if (listCountEl) listCountEl.textContent = `총 ${filteredItems.length}개 상품`;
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
        renderDeals();
      });
    });
  }

  function renderDeals() {
    const grid = document.getElementById('deals-grid');
    if (!grid) return;

    if (state.isLoadingLive) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-3xl border border-[#e5e8eb] p-12 text-center">
          <div class="w-10 h-10 border-4 border-[#f04452] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <h3 class="text-base font-extrabold text-[#191f28] mb-1">"${state.query}" 실시간 최저가 비교 중...</h3>
          <p class="text-xs text-[#4e5968]">쿠팡파트너스 API와 네이버 쇼핑 API에서 실시간 가격을 조회하고 있습니다.</p>
        </div>
      `;
      return;
    }

    const { all, filtered } = getFilteredItems();
    renderStatusAndSummary(all, filtered);

    if (filtered.length === 0) {
      const qSafe = (state.query || '').replace(/"/g, '&quot;');
      const cpSearch = `https://www.coupang.com/np/search?q=${encodeURIComponent(state.query || '인기상품')}&sorter=priceAsc`;
      const nvSearch = `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(state.query || '인기상품')}&sort=price_asc`;

      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-3xl border border-[#e5e8eb] p-10 text-center">
          <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <i data-lucide="search" class="w-6 h-6"></i>
          </div>
          <h3 class="text-lg font-extrabold text-[#191f28] mb-1">
            ${state.query ? `"${qSafe}" 검색 결과가 없습니다` : '조건에 맞는 상품이 없습니다'}
          </h3>
          <p class="text-sm text-[#4e5968] mb-5">
            아래 버튼으로 쿠팡과 네이버 최저가를 직접 확인하거나, 상품을 등록해 비교해 보세요.
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2.5">
            <a href="${cpSearch}" target="_blank" rel="noopener noreferrer"
              class="px-5 py-2.5 rounded-xl bg-[#f04452] hover:bg-[#d92b3a] text-white text-xs font-extrabold">
              쿠팡에서 최저가 검색 ↗
            </a>
            <a href="${nvSearch}" target="_blank" rel="noopener noreferrer"
              class="px-5 py-2.5 rounded-xl bg-[#03c75a] hover:opacity-90 text-white text-xs font-extrabold">
              네이버에서 최저가 검색 ↗
            </a>
            <button type="button" onclick="window.resetFilters()"
              class="px-4 py-2.5 rounded-xl border border-[#e5e8eb] text-xs font-bold text-[#4e5968]">
              전체 상품 보기
            </button>
          </div>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    grid.innerHTML = filtered.map(item => {
      const thumbHtml = item.image
        ? `<img src="${item.image}" alt="${item.title}" class="w-full h-full object-contain p-3 bg-white" loading="lazy">`
        : getVisualSvg(item.visualType, item.brand);

      const savingsBadge = item.isCoupangCheaper
        ? `<span class="px-2.5 py-1 rounded-lg bg-[#f04452] text-white text-[11px] font-black shadow-sm tabular-nums">쿠팡이 ${item.savings.toLocaleString()}원 저렴</span>`
        : `<span class="px-2.5 py-1 rounded-lg bg-slate-700 text-white text-[11px] font-bold tabular-nums">네이버가 ${Math.abs(item.savings).toLocaleString()}원 저렴</span>`;

      const pctBadge = item.isCoupangCheaper
        ? `<span class="px-2 py-1 rounded-lg bg-rose-50 text-[#f04452] border border-rose-200 text-[11px] font-black tabular-nums">-${item.savingsPct}%</span>`
        : '';

      return `
        <article class="deal-card overflow-hidden flex flex-col justify-between">
          <div>
            <!-- Visual Area -->
            <div class="relative h-44 bg-[#f8fafc] border-b border-[#e5e8eb] cursor-pointer overflow-hidden" onclick="window.openDealDetail('${item.id}')">
              ${thumbHtml}
              <div class="absolute top-3 left-3 flex items-center gap-1.5">
                ${savingsBadge}
                ${pctBadge}
              </div>
              ${item.isCustom ? `
                <button type="button" onclick="event.stopPropagation(); window.deleteCustomDeal('${item.id}')"
                  class="absolute top-3 right-3 p-1.5 rounded-lg bg-white/90 border border-slate-200 text-slate-400 hover:text-[#f04452]" title="삭제">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              ` : ''}
            </div>

            <!-- Content -->
            <div class="p-4 sm:p-5">
              <!-- Tags -->
              <div class="flex items-center gap-1.5 mb-2 flex-wrap">
                ${item.isRocket ? `<span class="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[11px] font-extrabold">🚀 로켓배송</span>` : ''}
                ${item.isFreeShipping ? `<span class="px-2 py-0.5 rounded bg-slate-100 text-[#4e5968] text-[11px] font-bold">무료배송</span>` : ''}
                ${item.isCustom ? `<span class="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[11px] font-bold">직접등록</span>` : ''}
              </div>

              <!-- Title -->
              <h3 onclick="window.openDealDetail('${item.id}')"
                class="text-[15px] font-extrabold text-[#191f28] leading-snug line-clamp-2 min-h-[42px] cursor-pointer hover:text-[#f04452] transition-colors">
                ${item.title}
              </h3>

              <!-- Visual Price Comparison Bars -->
              <div class="mt-4 space-y-3">
                <!-- Coupang Price -->
                <div>
                  <div class="flex items-baseline justify-between mb-1.5">
                    <span class="inline-flex items-center gap-1 text-xs font-black text-[#f04452]">
                      쿠팡 최저가
                    </span>
                    <span class="text-lg font-black text-[#191f28] tabular-nums leading-none">
                      ${item.coupangPrice.toLocaleString('ko-KR')}<span class="text-xs font-bold ml-0.5">원</span>
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill-coupang" style="width: ${item.cpBarPct}%"></div>
                  </div>
                </div>

                <!-- Naver Price -->
                <div>
                  <div class="flex items-baseline justify-between mb-1.5">
                    <span class="text-xs font-bold text-[#03c75a]">네이버 최저가</span>
                    <span class="text-sm font-bold text-[#4e5968] tabular-nums leading-none ${item.isCoupangCheaper ? 'line-through decoration-slate-400' : ''}">
                      ${item.naverPrice.toLocaleString('ko-KR')}원
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill-naver" style="width: ${item.nvBarPct}%"></div>
                  </div>
                </div>

                ${item.otherPrice > 0 ? `
                <div class="flex items-center justify-between text-[11px] text-[#8b95a1] pt-0.5 tabular-nums">
                  <span>${item.otherMall || '타 쇼핑몰'} 최저가</span>
                  <span>${item.otherPrice.toLocaleString('ko-KR')}원</span>
                </div>` : ''}
              </div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 flex items-center gap-2">
            <a href="${item.coupangUrl}" target="_blank" rel="noopener noreferrer"
              class="flex-1 py-3 px-4 rounded-xl bg-[#f04452] hover:bg-[#d92b3a] text-white text-xs sm:text-sm font-extrabold text-center transition-colors shadow-sm shadow-rose-500/20">
              쿠팡에서 최저가 구매 →
            </a>
            <a href="${item.naverUrl}" target="_blank" rel="noopener noreferrer"
              class="py-3 px-3 rounded-xl bg-[#f2f4f7] hover:bg-[#e5e8eb] text-[#4e5968] text-xs font-extrabold transition-colors whitespace-nowrap"
              title="네이버 쇼핑 가격 직접 확인">
              네이버 ↗
            </a>
          </div>
        </article>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
  }

  window.openDealDetail = function (id) {
    const { all } = getFilteredItems();
    const item = all.find(x => x.id === id);
    if (!item) return;

    const modal = document.getElementById('detail-modal');
    const body = document.getElementById('detail-modal-body');
    if (!modal || !body) return;

    const thumb = item.image
      ? `<img src="${item.image}" alt="${item.title}" class="w-full h-full object-contain p-3 bg-white">`
      : getVisualSvg(item.visualType, item.brand);

    body.innerHTML = `
      <div class="flex flex-col sm:flex-row gap-5 items-start pb-5 border-b border-[#e5e8eb]">
        <div class="w-full sm:w-40 h-36 rounded-2xl bg-[#f8fafc] border border-[#e5e8eb] overflow-hidden flex-shrink-0">
          ${thumb}
        </div>
        <div class="flex-1">
          <div class="flex items-center gap-2 mb-1.5 flex-wrap">
            ${item.isRocket ? `<span class="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-xs font-extrabold">🚀 로켓배송</span>` : ''}
            ${item.isCoupangCheaper
              ? `<span class="px-2.5 py-0.5 rounded bg-[#f04452] text-white text-xs font-black">쿠팡이 ${item.savings.toLocaleString()}원 더 저렴 (-${item.savingsPct}%)</span>`
              : `<span class="px-2.5 py-0.5 rounded bg-slate-700 text-white text-xs font-bold">네이버가 ${Math.abs(item.savings).toLocaleString()}원 저렴</span>`}
          </div>
          <h3 class="text-lg sm:text-xl font-black text-[#191f28] leading-snug mb-2">${item.title}</h3>
          <p class="text-xs text-[#4e5968]">쿠팡 파트너스 링크를 통해 안전하게 쿠팡 상품 페이지로 이동합니다.</p>
        </div>
      </div>

      <div class="py-5 space-y-3">
        <div class="p-4 rounded-2xl border-2 border-[#f04452]/30 bg-rose-50/40 flex items-center justify-between">
          <div>
            <span class="text-xs font-black text-[#f04452] block">쿠팡 판매가</span>
            <span class="text-xs text-[#4e5968]">${item.isRocket ? '로켓배송 무료배송' : '쿠팡 바로가기'}</span>
          </div>
          <div class="text-right tabular-nums">
            <span class="text-2xl font-black text-[#191f28]">${item.coupangPrice.toLocaleString()}원</span>
          </div>
        </div>

        <div class="p-4 rounded-2xl border border-[#e5e8eb] bg-[#f8fafc] flex items-center justify-between">
          <div>
            <span class="text-xs font-black text-[#03c75a] block">네이버쇼핑 최저가</span>
            <span class="text-xs text-[#8b95a1]">교차 비교 기준가</span>
          </div>
          <div class="text-right tabular-nums">
            <span class="text-xl font-extrabold text-[#4e5968]">${item.naverPrice.toLocaleString()}원</span>
          </div>
        </div>

        <div class="p-4 rounded-2xl border border-[#e5e8eb] bg-[#f8fafc] flex items-center justify-between">
          <div>
            <span class="text-xs font-bold text-[#4e5968] block">${item.otherMall || '타 오픈마켓'} 최저가</span>
            <span class="text-xs text-[#8b95a1]">오픈마켓 참고가</span>
          </div>
          <div class="text-right tabular-nums">
            <span class="text-lg font-bold text-[#8b95a1]">${item.otherPrice.toLocaleString()}원</span>
          </div>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-2.5 pt-2">
        <a href="${item.coupangUrl}" target="_blank" rel="noopener noreferrer"
          class="flex-1 py-3.5 rounded-2xl bg-[#f04452] hover:bg-[#d92b3a] text-white text-sm font-black text-center transition-colors">
          쿠팡에서 이 가격에 바로 구매하기 →
        </a>
        <a href="${item.naverUrl}" target="_blank" rel="noopener noreferrer"
          class="py-3.5 px-5 rounded-2xl bg-[#f2f4f7] hover:bg-[#e5e8eb] text-[#191f28] text-sm font-extrabold text-center transition-colors">
          네이버 비교 확인 ↗
        </a>
      </div>
    `;

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  };

  window.closeDetailModal = function () {
    document.getElementById('detail-modal')?.classList.add('hidden');
    document.body.style.overflow = '';
  };

  window.resetFilters = function () {
    state.category = 'all';
    state.query = '';
    state.liveItems = [];
    const inp = document.getElementById('search-input');
    const mInp = document.getElementById('mobile-search-input');
    if (inp) inp.value = '';
    if (mInp) mInp.value = '';
    renderCategories();
    renderDeals();
  };

  window.deleteCustomDeal = function (id) {
    const list = getCustomItems().filter(x => x.id !== id);
    saveCustomItems(list);
    renderDeals();
    window.showToast('등록한 상품이 삭제되었습니다.');
  };

  async function checkRtHealth(silent = true) {
    const cfg = getRtConfig();
    if (!cfg.endpoint) {
      state.rtConnected = false;
      state.rtConfiguredKeys = false;
      renderDeals();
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
      renderDeals();
      if (!silent) {
        window.showToast(data.configured ? '실시간 API 서버 및 키 연결 성공!' : '서버 연결됨 (API 키 설정이 필요합니다)');
      }
      return data;
    } catch (err) {
      state.rtConnected = false;
      state.rtConfiguredKeys = false;
      renderDeals();
      return { ok: false, reason: err.message || '서버에 연결할 수 없습니다.' };
    }
  }

  window.triggerRealtimeSearch = async function (query) {
    const q = (query || '').trim();
    state.query = q;

    if (!q) {
      state.liveItems = [];
      renderDeals();
      return;
    }

    const cfg = getRtConfig();
    if (!cfg.endpoint) {
      state.liveItems = [];
      renderDeals();
      window.showToast('실시간 검색 비교를 쓰려면 우측 상단 [실시간 API 연결]을 설정해 주세요.');
      return;
    }

    const base = cfg.endpoint.replace(/\/+$/, '');
    state.isLoadingLive = true;
    renderDeals();

    try {
      const resp = await fetch(`${base}/api/compare?q=${encodeURIComponent(q)}`, {
        headers: buildRtHeaders(cfg)
      });
      const data = await resp.json();
      state.isLoadingLive = false;

      if (!resp.ok || !data.ok) {
        state.liveItems = [];
        renderDeals();
        window.showToast(data.error || '실시간 API 조회 실패 (연결 설정을 확인해 주세요)');
        return;
      }

      state.liveItems = Array.isArray(data.items) ? data.items : [];
      state.rtConnected = true;
      state.rtConfiguredKeys = true;
      renderDeals();
      window.showToast(`"${q}" 실시간 비교 ${state.liveItems.length}건 완료!`);
    } catch (err) {
      state.isLoadingLive = false;
      state.liveItems = [];
      renderDeals();
      window.showToast('실시간 API 서버와 통신할 수 없습니다.');
    }
  };

  async function loadDealsJson() {
    try {
      const resp = await fetch(`data/deals.json?t=${Date.now()}`);
      if (!resp.ok) throw new Error('Failed to load deals.json');
      const data = await resp.json();
      state.mode = data.mode || 'sample';
      state.updatedAt = data.updatedAt || '';
      state.notice = data.notice || '';
      state.rawItems = Array.isArray(data.items) ? data.items : [];
    } catch (err) {
      state.rawItems = [];
      window.showToast('상품 데이터를 불러오지 못했습니다.');
    }
    renderDeals();
  }

  function bindEvents() {
    const searchInput = document.getElementById('search-input');
    const searchForm = document.getElementById('search-form');
    const clearBtn = document.getElementById('btn-clear-search');

    let timer;
    searchInput?.addEventListener('input', (e) => {
      state.query = e.target.value;
      clearBtn?.classList.toggle('hidden', !state.query);
      if (!state.query.trim()) {
        state.liveItems = [];
      }
      clearTimeout(timer);
      timer = setTimeout(renderDeals, 180);
    });

    clearBtn?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      state.query = '';
      state.liveItems = [];
      clearBtn.classList.add('hidden');
      renderDeals();
    });

    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      window.triggerRealtimeSearch(searchInput?.value || '');
    });

    const toggleCheaper = document.getElementById('toggle-cheaper-only');
    toggleCheaper?.addEventListener('change', (e) => {
      state.onlyCoupangCheaper = e.target.checked;
      renderDeals();
    });

    const sortSel = document.getElementById('sort-select');
    sortSel?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderDeals();
    });

    // Modals
    document.getElementById('detail-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'detail-modal') window.closeDetailModal();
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
        category: cat,
        image: imgUrl,
        visualType: 'earbuds',
        brand: '직접등록',
        coupangPrice: cpPrice,
        naverPrice: nvPrice,
        otherPrice: otPrice || nvPrice,
        otherMall: '타몰',
        isRocket,
        isFreeShipping: true,
        isCustom: true,
        coupangUrl: cpUrl || `https://www.coupang.com/np/search?q=${encodeURIComponent(title)}`,
        naverUrl: `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(title)}&sort=price_asc`
      };

      const list = getCustomItems();
      list.unshift(newDeal);
      saveCustomItems(list);

      e.target.reset();
      addModal?.classList.add('hidden');
      renderDeals();
      window.showToast('새 쿠팡파트너스 상품이 등록되었습니다!');
    });

    // Realtime API Settings Modal
    const guideModal = document.getElementById('guide-modal');
    const rtTestBox = document.getElementById('rt-test-result');

    function readRtForm() {
      return {
        endpoint: (document.getElementById('rt-endpoint')?.value || '').trim().replace(/\/+$/, ''),
        cpAk: (document.getElementById('rt-cp-ak')?.value || '').trim(),
        cpSk: (document.getElementById('rt-cp-sk')?.value || '').trim(),
        nvId: (document.getElementById('rt-nv-id')?.value || '').trim(),
        nvSk: (document.getElementById('rt-nv-sk')?.value || '').trim()
      };
    }

    document.getElementById('btn-open-guide')?.addEventListener('click', () => {
      const cfg = getRtConfig();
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
        rtTestBox.className = 'p-2.5 rounded-xl text-[11px] font-bold bg-slate-100 text-slate-700';
        rtTestBox.textContent = '연결 확인 중...';
        rtTestBox.classList.remove('hidden');
      }
      const res = await checkRtHealth(true);
      if (rtTestBox) {
        if (res.ok && res.configured) {
          rtTestBox.className = 'p-2.5 rounded-xl text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
          rtTestBox.textContent = '✓ 서버 연결 및 쿠팡/네이버 API 키 정상 확인됨! 이제 실시간 검색이 가능합니다.';
        } else if (res.ok) {
          rtTestBox.className = 'p-2.5 rounded-xl text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200';
          rtTestBox.textContent = `서버 연결은 성공했으나 API 키가 누락되었습니다. (쿠팡:${res.hasCoupang ? 'OK' : '없음'}, 네이버:${res.hasNaver ? 'OK' : '없음'})`;
        } else {
          rtTestBox.className = 'p-2.5 rounded-xl text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200';
          rtTestBox.textContent = `연결 실패: ${res.reason}`;
        }
      }
    });

    document.getElementById('realtime-api-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cfg = readRtForm();
      saveRtConfig(cfg);
      await checkRtHealth(false);
      guideModal?.classList.add('hidden');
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
