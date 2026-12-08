/**
 * 프라이스원 (PriceOne) - 메인 프론트엔드 애플리케이션 컨트롤러
 * 멀티 쇼핑몰 체감가 동적 산출, 90일 가격 추이 SVG 차트, 원클릭 쇼핑몰 통합 검색, 관심상품 관리
 */

(function () {
  const STORAGE_BENEFITS = 'priceone_benefits_v1';
  const STORAGE_WISHLIST = 'priceone_wishlist_v1';
  const STORAGE_THEME = 'priceone_theme_v1';

  const state = {
    query: '',
    category: 'all',
    sortBy: 'effective_asc',
    mallWinnerFilter: 'all',
    benefits: loadBenefits(),
    wishlist: loadWishlist(),
    liveProducts: [],
    isSearchingLive: false,
    liveApiError: ''
  };

  function loadBenefits() {
    try {
      const raw = localStorage.getItem(STORAGE_BENEFITS);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      coupangWow: true,
      naverPlus: true,
      includeShipping: true,
      cardDiscount: true
    };
  }

  function saveBenefits() {
    localStorage.setItem(STORAGE_BENEFITS, JSON.stringify(state.benefits));
  }

  function loadWishlist() {
    try {
      const raw = localStorage.getItem(STORAGE_WISHLIST);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveWishlist() {
    localStorage.setItem(STORAGE_WISHLIST, JSON.stringify(state.wishlist));
    updateWishlistBadge();
  }

  // Global Toast
  window.showAppToast = function (msg) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.innerHTML = `<span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500 text-white text-xs font-black flex-shrink-0">✓</span><span>${msg}</span>`;
    el.classList.add('show');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
  };

  // All available products (Custom + Live API + Built-in Curated Catalog)
  function getAllProducts() {
    const custom = window.PriceOneAPI.getCustomProducts();
    return [...state.liveProducts, ...custom, ...window.INITIAL_PRODUCTS];
  }

  /**
   * 사용자 멤버십/카드/배송비 설정에 따른 쇼핑몰별 실구매 체감가 계산
   */
  function evaluateProduct(product) {
    const b = state.benefits;
    const evaluatedOffers = (product.offers || []).map(offer => {
      const mallMeta = window.MALL_META[offer.mall] || {
        id: offer.mall,
        name: offer.seller || '기타 쇼핑몰',
        shortName: offer.seller || '기타몰',
        badgeClass: 'mall-other',
        buildSearchUrl: (q) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}`
      };

      const wowSaved = (offer.mall === 'coupang' && b.coupangWow) ? (offer.wowDiscount || 0) : 0;
      const afterMembership = Math.max(0, offer.listPrice - wowSaved);
      const cardSaved = b.cardDiscount ? Math.round(afterMembership * (offer.cardDiscountRate || 0)) : 0;

      let appliedShipping = 0;
      if (b.includeShipping) {
        const isFreeByMembership =
          offer.freeShippingWithMembership &&
          ((offer.mall === 'coupang' && b.coupangWow) || (offer.mall === 'naver' && b.naverPlus));
        appliedShipping = isFreeByMembership ? 0 : (offer.shippingFee || 0);
      }

      const payPrice = Math.max(0, afterMembership - cardSaved) + appliedShipping;
      const earnedPoints =
        (offer.basePoints || 0) +
        ((offer.mall === 'naver' && b.naverPlus) ? (offer.membershipPoints || 0) : 0);

      const effectivePrice = Math.max(0, payPrice - earnedPoints);
      const unitPrice = Math.round(effectivePrice / Math.max(1, product.unitCount || 1));
      const targetUrl = offer.directUrl || mallMeta.buildSearchUrl(product.searchKeyword || product.name);

      return {
        ...offer,
        mallMeta,
        wowSaved,
        cardSaved,
        appliedShipping,
        payPrice,
        earnedPoints,
        effectivePrice,
        unitPrice,
        targetUrl
      };
    });

    evaluatedOffers.sort((a, b) => a.effectivePrice - b.effectivePrice);

    const bestOffer = evaluatedOffers[0];
    const secondOffer = evaluatedOffers[1] || bestOffer;
    const worstOffer = evaluatedOffers[evaluatedOffers.length - 1] || bestOffer;

    const maxSavings = worstOffer ? Math.max(0, worstOffer.effectivePrice - bestOffer.effectivePrice) : 0;
    const gapNext = secondOffer ? Math.max(0, secondOffer.effectivePrice - bestOffer.effectivePrice) : 0;

    const coupangOffer = evaluatedOffers.find(o => o.mall === 'coupang');
    const naverOffer = evaluatedOffers.find(o => o.mall === 'naver');

    const avg90 = product.avgPrice90d || bestOffer.effectivePrice;
    const diffFromAvgPct = avg90 > 0 ? Math.round(((bestOffer.effectivePrice - avg90) / avg90) * 100) : 0;
    const isAllTimeLow = bestOffer.effectivePrice <= (product.allTimeLow || bestOffer.effectivePrice) * 1.025;

    return {
      ...product,
      evaluatedOffers,
      bestOffer,
      secondOffer,
      worstOffer,
      maxSavings,
      gapNext,
      coupangOffer,
      naverOffer,
      diffFromAvgPct,
      isAllTimeLow
    };
  }

  /**
   * 필터링 및 정렬된 상품 목록 반환
   */
  function getFilteredProducts() {
    const q = state.query.trim().toLowerCase();
    let list = getAllProducts().map(evaluateProduct);

    if (state.category !== 'all') {
      list = list.filter(p => p.category === state.category);
    }

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      list = list.filter(p => {
        const hay = `${p.name} ${p.brand} ${p.modelCode} ${p.searchKeyword}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      });
    }

    if (state.mallWinnerFilter !== 'all') {
      if (state.mallWinnerFilter === 'other') {
        list = list.filter(p => p.bestOffer.mall !== 'coupang' && p.bestOffer.mall !== 'naver');
      } else {
        list = list.filter(p => p.bestOffer.mall === state.mallWinnerFilter);
      }
    }

    if (state.sortBy === 'effective_asc') {
      list.sort((a, b) => a.bestOffer.effectivePrice - b.bestOffer.effectivePrice);
    } else if (state.sortBy === 'savings_desc') {
      list.sort((a, b) => b.maxSavings - a.maxSavings);
    } else if (state.sortBy === 'low_gap') {
      list.sort((a, b) => a.diffFromAvgPct - b.diffFromAvgPct);
    } else if (state.sortBy === 'popular') {
      list.sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0));
    }

    return list;
  }

  /**
   * 상단 통계 요약 배너 업데이트 (쿠팡 우세 vs 네이버 우세 vs 타몰 우세 & 평균 절약액)
   */
  function renderMarketPulseStats(evaluatedList) {
    const source = evaluatedList.length > 0 ? evaluatedList : getAllProducts().map(evaluateProduct);
    let cpWins = 0;
    let nvWins = 0;
    let otWins = 0;
    let totalSave = 0;

    source.forEach(p => {
      if (!p.bestOffer) return;
      if (p.bestOffer.mall === 'coupang') cpWins++;
      else if (p.bestOffer.mall === 'naver') nvWins++;
      else otWins++;
      totalSave += p.maxSavings;
    });

    const avgSave = source.length > 0 ? Math.round(totalSave / source.length) : 0;

    const elCp = document.getElementById('stat-coupang-wins');
    const elNv = document.getElementById('stat-naver-wins');
    const elOt = document.getElementById('stat-other-wins');
    const elSv = document.getElementById('stat-avg-savings');

    if (elCp) elCp.textContent = `${cpWins}개 상품`;
    if (elNv) elNv.textContent = `${nvWins}개 상품`;
    if (elOt) elOt.textContent = `${otWins}개 상품`;
    if (elSv) elSv.textContent = `${avgSave.toLocaleString('ko-KR')}원`;
  }

  /**
   * 원클릭 멀티 쇼핑몰 다이렉트 검색 런처 렌더링
   */
  function renderDirectSearchLauncher() {
    const container = document.getElementById('direct-mall-launcher');
    const keywordLabel = document.getElementById('launcher-keyword-label');
    if (!container) return;

    const activeQuery = state.query.trim() || '에어팟 프로 2';
    if (keywordLabel) {
      keywordLabel.textContent = `"${activeQuery}"`;
    }

    const mallsOrder = ['coupang', 'naver', '11st', 'gmarket', 'auction', 'ssg', 'danawa', 'aliexpress'];
    container.innerHTML = mallsOrder.map(mId => {
      const m = window.MALL_META[mId];
      const url = m.buildSearchUrl(activeQuery);
      return `
        <a href="${url}" target="_blank" rel="noopener noreferrer"
           class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/90 hover:border-blue-500 hover:-translate-y-0.5 transition-all text-xs font-bold shadow-sm">
          <span class="mall-badge ${m.badgeClass}">${m.shortName}</span>
          <span class="text-slate-700 dark:text-slate-200">최저가 검색</span>
          <i data-lucide="external-link" class="w-3 h-3 text-slate-400"></i>
        </a>
      `;
    }).join('');
  }

  /**
   * 상품 가격비교 그리드 렌더링
   */
  function renderProductGrid() {
    const grid = document.getElementById('product-grid');
    const countLabel = document.getElementById('result-count-label');
    if (!grid) return;

    const products = getFilteredProducts();
    renderMarketPulseStats(products);
    renderDirectSearchLauncher();

    if (countLabel) {
      countLabel.textContent = `총 ${products.length}개 상품 비교 중`;
    }

    if (products.length === 0) {
      const qEsc = (state.query || '').replace(/"/g, '&quot;');
      grid.innerHTML = `
        <div class="col-span-full surface-card p-8 sm:p-12 text-center">
          <div class="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <i data-lucide="search" class="w-7 h-7"></i>
          </div>
          <h3 class="text-lg sm:text-xl font-extrabold mb-2">
            "${qEsc}" 내장 비교 카탈로그 검색 결과가 없습니다
          </h3>
          <p class="text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto mb-6">
            걱정 마세요! 아래 버튼으로 <strong>쿠팡·네이버·11번가·G마켓·다나와 실시간 최저가순 검색 페이지</strong>를 바로 열거나, 직접 실구매가 계산기로 비교할 수 있습니다.
          </p>
          <div class="flex flex-wrap items-center justify-center gap-2.5 mb-6">
            ${['coupang', 'naver', '11st', 'gmarket', 'danawa', 'aliexpress'].map(id => {
              const m = window.MALL_META[id];
              return `<a href="${m.buildSearchUrl(state.query)}" target="_blank" rel="noopener noreferrer"
                class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-xs font-extrabold transition-colors inline-flex items-center gap-1.5">
                <span>${m.name} 최저가 열기</span>
                <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>
              </a>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap items-center justify-center gap-3">
            <button type="button" onclick="window.prefillCalculatorWithQuery('${qEsc}')"
              class="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5">
              <i data-lucide="calculator" class="w-4 h-4"></i>
              <span>이 상품명으로 실구매가 계산기 열기</span>
            </button>
            <button type="button" onclick="window.resetAllFilters()"
              class="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">
              전체 인기상품 다시 보기
            </button>
          </div>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    const wishedIds = new Set(state.wishlist.map(w => w.id));

    grid.innerHTML = products.map(p => {
      const best = p.bestOffer;
      const topOffers = p.evaluatedOffers.slice(0, 4);
      const isWished = wishedIds.has(p.id);

      // 쿠팡 vs 네이버 맞대결 뱃지 문구
      let vsBadgeHtml = '';
      if (p.coupangOffer && p.naverOffer) {
        const diff = p.coupangOffer.effectivePrice - p.naverOffer.effectivePrice;
        if (diff < 0) {
          vsBadgeHtml = `<span class="text-[11px] font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">쿠팡이 ${Math.abs(diff).toLocaleString()}원 더 저렴</span>`;
        } else if (diff > 0) {
          vsBadgeHtml = `<span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">네이버가 ${diff.toLocaleString()}원 더 저렴</span>`;
        } else {
          vsBadgeHtml = `<span class="text-[11px] font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">쿠팡·네이버 체감가 동일</span>`;
        }
      }

      // 시세 상태 뱃지
      let trendBadge = '';
      if (p.isAllTimeLow) {
        trendBadge = `<span class="badge-hot-low px-2 py-0.5 rounded-md bg-rose-500 text-white text-[11px] font-extrabold whitespace-nowrap">🔥 역대 최저가급</span>`;
      } else if (p.diffFromAvgPct <= -5) {
        trendBadge = `<span class="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold whitespace-nowrap">📉 평균대비 ${p.diffFromAvgPct}%</span>`;
      } else {
        trendBadge = `<span class="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold whitespace-nowrap">평균 시세권</span>`;
      }

      const visualHtml = p.imageUrl
        ? `<img src="${p.imageUrl}" alt="${p.name}" class="w-full h-full object-contain p-2 bg-white rounded-xl" loading="lazy">`
        : window.getProductVisualSVG(p.visualType, p.brand);

      const unitInfoHtml = (p.unitCount && p.unitCount > 1)
        ? `<span class="text-[11px] text-slate-500 dark:text-slate-400 font-semibold tabular-nums">(1${p.unitLabel || '개'}당 ${best.unitPrice.toLocaleString('ko-KR')}원)</span>`
        : '';

      return `
        <article class="surface-card product-card p-5 flex flex-col justify-between relative">
          <div>
            <!-- Top Row: Status Badges & Wishlist -->
            <div class="flex items-center justify-between gap-2 mb-3">
              <div class="flex items-center gap-1.5 flex-wrap">
                ${trendBadge}
                ${p.isLiveApi ? `<span class="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-extrabold">LIVE API</span>` : ''}
                ${p.isCustom ? `<span class="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-extrabold">직접등록</span>` : ''}
                ${p.maxSavings > 0 ? `<span class="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-300 text-[11px] font-extrabold tabular-nums">최대 ${p.maxSavings.toLocaleString()}원 절약</span>` : ''}
              </div>
              <div class="flex items-center gap-1">
                ${p.isCustom ? `<button type="button" onclick="window.removeCustomItem('${p.id}')" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500" title="삭제"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
                <button type="button" onclick="window.toggleWish('${p.id}')"
                  class="p-1.5 rounded-lg border ${isWished ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/50 text-rose-500' : 'border-transparent text-slate-400 hover:text-rose-500'} transition-colors"
                  aria-label="관심상품 찜하기" title="관심상품 저장">
                  <i data-lucide="heart" class="w-4 h-4 ${isWished ? 'fill-current' : ''}"></i>
                </button>
              </div>
            </div>

            <!-- Product Thumbnail + Title -->
            <div class="flex items-start gap-3.5 mb-4 cursor-pointer" onclick="window.openProductDetail('${p.id}')">
              <div class="w-24 h-20 flex-shrink-0 rounded-xl overflow-hidden border border-slate-200/70 dark:border-slate-800">
                ${visualHtml}
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-[11px] font-bold text-slate-400 dark:text-slate-500 mb-0.5">${p.brand} · ${p.modelCode}</div>
                <h3 class="text-sm sm:text-[15px] font-extrabold leading-snug text-slate-900 dark:text-white line-clamp-2 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                  ${p.name}
                </h3>
                <div class="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span class="inline-flex items-center gap-0.5 text-amber-500 font-bold">★ ${p.rating}</span>
                  <span>리뷰 ${(p.reviewCount || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>

            <!-- Best Effective Price Highlight Box -->
            <div class="p-3.5 rounded-xl offer-row-best mb-3.5">
              <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-1.5">
                <div class="flex items-center gap-1.5 whitespace-nowrap">
                  <span class="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 whitespace-nowrap">체감 최저가 1위</span>
                  <span class="mall-badge ${best.mallMeta.badgeClass}">${best.mallMeta.name}</span>
                </div>
                ${vsBadgeHtml}
              </div>
              <div class="flex items-baseline justify-between gap-2 flex-wrap">
                <div class="flex items-baseline gap-1.5 flex-wrap">
                  <span class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                    ${best.effectivePrice.toLocaleString('ko-KR')}<span class="text-sm font-bold">원</span>
                  </span>
                  ${unitInfoHtml}
                </div>
                <a href="${best.targetUrl}" target="_blank" rel="noopener noreferrer"
                   class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-1 transition-colors whitespace-nowrap flex-shrink-0">
                  <span>최저가 이동</span>
                  <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                </a>
              </div>
              <div class="mt-1 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                <span>판매가 ${best.listPrice.toLocaleString()}원</span>
                ${best.wowSaved > 0 ? `<span class="text-rose-600 dark:text-rose-400 font-semibold">· 와우 -${best.wowSaved.toLocaleString()}원</span>` : ''}
                ${best.cardSaved > 0 ? `<span class="text-blue-600 dark:text-blue-400 font-semibold">· 카드 -${best.cardSaved.toLocaleString()}원</span>` : ''}
                ${best.earnedPoints > 0 ? `<span class="text-emerald-600 dark:text-emerald-400 font-semibold">· 적립 -${best.earnedPoints.toLocaleString()}P</span>` : ''}
                <span>· ${best.appliedShipping === 0 ? '무료배송' : `배송비 +${best.appliedShipping.toLocaleString()}원`}</span>
              </div>
            </div>

            <!-- Multi-Mall Mini Ranking Table -->
            <div class="space-y-1.5 mb-4">
              ${topOffers.map((o, idx) => `
                <a href="${o.targetUrl}" target="_blank" rel="noopener noreferrer"
                   class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${idx === 0 ? 'bg-slate-100/90 dark:bg-slate-800/90 font-bold' : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/50'}">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="w-4 text-[11px] font-extrabold ${idx === 0 ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}">${idx + 1}</span>
                    <span class="mall-badge ${o.mallMeta.badgeClass}">${o.mallMeta.shortName}</span>
                    <span class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${o.deliveryBadge || o.seller}</span>
                  </div>
                  <div class="flex items-center gap-1.5 flex-shrink-0 tabular-nums">
                    ${o.earnedPoints > 0 ? `<span class="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">-${o.earnedPoints.toLocaleString()}P</span>` : ''}
                    <span class="${idx === 0 ? 'text-blue-600 dark:text-blue-400 font-extrabold' : 'text-slate-700 dark:text-slate-200 font-semibold'}">
                      ${o.effectivePrice.toLocaleString('ko-KR')}원
                    </span>
                  </div>
                </a>
              `).join('')}
            </div>
          </div>

          <!-- Card Footer Buttons -->
          <div class="pt-3 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-2 gap-2">
            <button type="button" onclick="window.openProductDetail('${p.id}')"
              class="py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
              <i data-lucide="trending-down" class="w-3.5 h-3.5 text-blue-600 dark:text-blue-400"></i>
              <span>시세 추이 & 상세비교</span>
            </button>
            <button type="button" onclick="window.loadProductIntoCalculator('${p.id}')"
              class="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
              <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"></i>
              <span>내 조건 계산기</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * 90일 시세 추이 멀티라인 SVG 차트 생성 (쿠팡 vs 네이버 vs 타몰 평균)
   */
  function buildPriceHistorySVG(product, currentBestPrice) {
    const hist = product.history90d || [];
    if (hist.length < 2) return '<div class="text-xs text-slate-400 py-8 text-center">시세 이력 데이터가 충분하지 않습니다.</div>';

    const W = 620;
    const H = 220;
    const padL = 62;
    const padR = 22;
    const padT = 22;
    const padB = 34;

    const allVals = [];
    hist.forEach(d => {
      if (d.coupang) allVals.push(d.coupang);
      if (d.naver) allVals.push(d.naver);
      if (d.other) allVals.push(d.other);
    });
    if (product.allTimeLow) allVals.push(product.allTimeLow);
    if (currentBestPrice) allVals.push(currentBestPrice);

    const minV = Math.floor(Math.min(...allVals) * 0.97);
    const maxV = Math.ceil(Math.max(...allVals) * 1.03);
    const range = Math.max(1, maxV - minV);

    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const getX = (i) => padL + (i / (hist.length - 1)) * plotW;
    const getY = (v) => padT + plotH - ((v - minV) / range) * plotH;

    const makePath = (key) =>
      hist.map((d, i) => `${i === 0 ? 'M' : 'L'}${getX(i).toFixed(1)},${getY(d[key]).toFixed(1)}`).join(' ');

    // Horizontal grid lines (4 ticks)
    let gridHtml = '';
    for (let t = 0; t <= 3; t++) {
      const val = Math.round(minV + (range * t) / 3);
      const y = getY(val).toFixed(1);
      gridHtml += `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.6">${(val / 1000 >= 100 ? (val / 10000).toFixed(1) + '만' : val.toLocaleString())}</text>
      `;
    }

    // All-time low reference line
    let lowLineHtml = '';
    if (product.allTimeLow) {
      const ly = getY(product.allTimeLow).toFixed(1);
      lowLineHtml = `
        <line x1="${padL}" y1="${ly}" x2="${W - padR}" y2="${ly}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 4"/>
        <text x="${W - padR - 4}" y="${Number(ly) - 5}" text-anchor="end" font-size="10" font-weight="700" fill="#d97706">역대최저 ${product.allTimeLow.toLocaleString()}원</text>
      `;
    }

    // X-axis labels
    const xLabels = hist.map((d, i) => `
      <text x="${getX(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.65">${d.label}</text>
    `).join('');

    // Dots for Coupang & Naver
    const cpDots = hist.map((d, i) => `<circle cx="${getX(i).toFixed(1)}" cy="${getY(d.coupang).toFixed(1)}" r="3.5" fill="#e11d48"><title>쿠팡 (${d.label}): ${d.coupang.toLocaleString()}원</title></circle>`).join('');
    const nvDots = hist.map((d, i) => `<circle cx="${getX(i).toFixed(1)}" cy="${getY(d.naver).toFixed(1)}" r="3.5" fill="#03c75a"><title>네이버 (${d.label}): ${d.naver.toLocaleString()}원</title></circle>`).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto text-slate-700 dark:text-slate-300 select-none">
        ${gridHtml}
        ${lowLineHtml}
        <path d="${makePath('other')}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
        <path d="${makePath('coupang')}" fill="none" stroke="#e11d48" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${makePath('naver')}" fill="none" stroke="#03c75a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        ${cpDots}
        ${nvDots}
        ${xLabels}
      </svg>
    `;
  }

  /**
   * 상세 비교 & 90일 시세 모달 열기
   */
  window.openProductDetail = function (productId) {
    const raw = getAllProducts().find(x => x.id === productId);
    if (!raw) return;
    const p = evaluateProduct(raw);
    const modal = document.getElementById('detail-modal');
    const body = document.getElementById('detail-modal-body');
    if (!modal || !body) return;

    const best = p.bestOffer;
    const timingAdvice = p.isAllTimeLow
      ? '🔥 현재 체감가가 최근 90일 역대 최저가 수준입니다! 망설이지 않고 구매하기 가장 좋은 타이밍입니다.'
      : p.diffFromAvgPct <= -4
      ? `📉 90일 평균 시세(${p.avgPrice90d.toLocaleString()}원) 대비 ${Math.abs(p.diffFromAvgPct)}% 하락한 좋은 가격대입니다.`
      : `⚖️ 현재 평균 시세 부근입니다. 카드 즉시할인 또는 멤버십 적립이 가장 큰 [${best.mallMeta.name}] 구매를 추천합니다.`;

    body.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div class="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">${p.brand} · ${p.modelCode}</div>
          <h3 class="text-lg sm:text-xl font-black text-slate-900 dark:text-white">${p.name}</h3>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button type="button" onclick="window.loadProductIntoCalculator('${p.id}'); window.closeDetailModal();"
            class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-xs font-bold transition-colors">
            계산기로 불러오기
          </button>
          <a href="${best.targetUrl}" target="_blank" rel="noopener noreferrer"
            class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold">
            1위 ${best.mallMeta.shortName} 최저가 이동 →
          </a>
        </div>
      </div>

      <!-- AI Buying Timing Box -->
      <div class="my-4 p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
          ${timingAdvice}
        </div>
        <div class="flex items-center gap-4 text-xs font-bold flex-shrink-0 tabular-nums">
          <div><span class="text-slate-400 block text-[10px]">90일 평균가</span><span>${(p.avgPrice90d || 0).toLocaleString()}원</span></div>
          <div><span class="text-amber-500 block text-[10px]">역대 최저가</span><span class="text-amber-600 dark:text-amber-400">${(p.allTimeLow || 0).toLocaleString()}원</span></div>
          <div><span class="text-blue-500 block text-[10px]">현재 체감최저</span><span class="text-blue-600 dark:text-blue-400 text-sm font-black">${best.effectivePrice.toLocaleString()}원</span></div>
        </div>
      </div>

      <!-- 90-Day Price Chart -->
      <div class="mb-6 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h4 class="text-xs sm:text-sm font-extrabold">최근 90일 쇼핑몰별 가격 변동 추이</h4>
          <div class="flex items-center gap-3 text-[11px] font-bold">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#e11d48]"></span>쿠팡</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#03c75a]"></span>네이버</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-0.5 bg-slate-400"></span>타몰 평균</span>
          </div>
        </div>
        ${buildPriceHistorySVG(p, best.effectivePrice)}
      </div>

      <!-- Full Mall Comparison Table -->
      <div>
        <h4 class="text-xs sm:text-sm font-extrabold mb-3">전체 쇼핑몰별 체감 실구매가 상세 비교 (내 멤버십/카드 설정 반영)</h4>
        <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 font-bold">
                <th class="py-3 px-3">순위</th>
                <th class="py-3 px-3">쇼핑몰 / 판매처</th>
                <th class="py-3 px-3 text-right">판매가</th>
                <th class="py-3 px-3 text-right">즉시할인</th>
                <th class="py-3 px-3 text-right">배송비</th>
                <th class="py-3 px-3 text-right">적립금</th>
                <th class="py-3 px-3 text-right">체감 실구매가</th>
                <th class="py-3 px-3 text-center">이동</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200/70 dark:divide-slate-800 tabular-nums">
              ${p.evaluatedOffers.map((o, i) => {
                const totalDisc = o.wowSaved + o.cardSaved;
                return `
                  <tr class="${i === 0 ? 'bg-blue-50/50 dark:bg-blue-950/30 font-bold' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}">
                    <td class="py-3 px-3 font-black ${i === 0 ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}">${i + 1}위</td>
                    <td class="py-3 px-3">
                      <div class="flex items-center gap-1.5">
                        <span class="mall-badge ${o.mallMeta.badgeClass}">${o.mallMeta.shortName}</span>
                        <span class="font-bold text-slate-800 dark:text-slate-100">${o.seller}</span>
                      </div>
                      <div class="text-[11px] text-slate-500 mt-0.5">${o.deliveryBadge || ''} ${o.cardName ? `· ${o.cardName}` : ''}</div>
                    </td>
                    <td class="py-3 px-3 text-right">${o.listPrice.toLocaleString()}원</td>
                    <td class="py-3 px-3 text-right text-rose-600 dark:text-rose-400">${totalDisc > 0 ? `-${totalDisc.toLocaleString()}원` : '-'}</td>
                    <td class="py-3 px-3 text-right">${o.appliedShipping === 0 ? '무료' : `+${o.appliedShipping.toLocaleString()}원`}</td>
                    <td class="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400">${o.earnedPoints > 0 ? `-${o.earnedPoints.toLocaleString()}P` : '-'}</td>
                    <td class="py-3 px-3 text-right text-sm font-black ${i === 0 ? 'text-blue-600 dark:text-blue-400' : ''}">${o.effectivePrice.toLocaleString()}원</td>
                    <td class="py-3 px-3 text-center">
                      <a href="${o.targetUrl}" target="_blank" rel="noopener noreferrer"
                        class="inline-block px-3 py-1.5 rounded-lg ${i === 0 ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'} font-bold whitespace-nowrap">
                        사러가기
                      </a>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Direct Other Malls Quick Check -->
      <div class="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-bold text-slate-500">다른 오픈마켓 실시간 검색으로 교차 검증:</span>
        <div class="flex flex-wrap gap-1.5">
          ${['coupang', 'naver', '11st', 'gmarket', 'ssg', 'danawa', 'aliexpress'].map(mId => {
            const m = window.MALL_META[mId];
            return `<a href="${m.buildSearchUrl(p.searchKeyword || p.name)}" target="_blank" rel="noopener noreferrer"
              class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-blue-500">${m.shortName} ↗</a>`;
          }).join('')}
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    if (window.lucide) window.lucide.createIcons();
  };

  window.closeDetailModal = function () {
    const modal = document.getElementById('detail-modal');
    if (modal) modal.classList.add('hidden');
    document.body.style.overflow = '';
  };

  /**
   * 선택한 상품 데이터를 하단 실구매가 맞대결 계산기에 즉시 로드
   */
  window.loadProductIntoCalculator = function (productId) {
    const raw = getAllProducts().find(x => x.id === productId);
    if (!raw) return;

    const cp = raw.offers.find(o => o.mall === 'coupang');
    const nv = raw.offers.find(o => o.mall === 'naver');
    const ot = raw.offers.find(o => o.mall !== 'coupang' && o.mall !== 'naver');

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };

    setVal('calc-product-title', raw.name);
    const unitQty = raw.unitCount || 1;

    // Coupang
    setVal('calc-coupang-price', cp ? cp.listPrice : 0);
    setVal('calc-coupang-qty', unitQty);
    setVal('calc-coupang-coupon', cp && state.benefits.coupangWow ? (cp.wowDiscount || 0) : 0);
    setVal('calc-coupang-card', cp && state.benefits.cardDiscount ? Math.round((cp.cardDiscountRate || 0) * 100) : 0);
    setVal('calc-coupang-ship', cp ? (state.benefits.coupangWow && cp.freeShippingWithMembership ? 0 : cp.shippingFee) : 0);
    setVal('calc-coupang-point-pct', 0);
    setVal('calc-coupang-point-won', cp ? (cp.basePoints || 0) : 0);

    // Naver
    setVal('calc-naver-price', nv ? nv.listPrice : 0);
    setVal('calc-naver-qty', unitQty);
    setVal('calc-naver-coupon', 0);
    setVal('calc-naver-card', nv && state.benefits.cardDiscount ? Math.round((nv.cardDiscountRate || 0) * 100) : 0);
    setVal('calc-naver-ship', nv ? (state.benefits.naverPlus && nv.freeShippingWithMembership ? 0 : nv.shippingFee) : 0);
    setVal('calc-naver-point-pct', 0);
    setVal('calc-naver-point-won', nv ? ((nv.basePoints || 0) + (state.benefits.naverPlus ? (nv.membershipPoints || 0) : 0)) : 0);

    // Other
    if (ot) {
      const sel = document.getElementById('calc-other-mall-name');
      if (sel && window.MALL_META[ot.mall]) sel.value = ot.mall;
      setVal('calc-other-price', ot.listPrice);
      setVal('calc-other-qty', unitQty);
      setVal('calc-other-coupon', 0);
      setVal('calc-other-card', state.benefits.cardDiscount ? Math.round((ot.cardDiscountRate || 0) * 100) : 0);
      setVal('calc-other-ship', ot.shippingFee || 0);
      setVal('calc-other-point-pct', 0);
      setVal('calc-other-point-won', ot.basePoints || 0);
    }

    window.PriceOneCalculator.updateComparison();
    document.getElementById('calculator-section')?.scrollIntoView({ behavior: 'smooth' });
    window.showAppToast(`'${raw.name}' 가격 조건이 계산기에 로드되었습니다!`);
  };

  window.prefillCalculatorWithQuery = function (q) {
    const el = document.getElementById('calc-product-title');
    if (el) el.value = q;
    document.getElementById('calculator-section')?.scrollIntoView({ behavior: 'smooth' });
    el?.focus();
  };

  window.resetAllFilters = function () {
    state.query = '';
    state.category = 'all';
    state.mallWinnerFilter = 'all';
    const searchInput = document.getElementById('main-search-input');
    if (searchInput) searchInput.value = '';
    syncCategoryUI();
    renderProductGrid();
  };

  window.removeCustomItem = function (id) {
    window.PriceOneAPI.deleteCustomProduct(id);
    renderProductGrid();
    window.showAppToast('직접 등록한 비교 상품이 삭제되었습니다.');
  };

  /**
   * 관심상품(찜) 토글 및 드로어 렌더링
   */
  window.toggleWish = function (productId) {
    const idx = state.wishlist.findIndex(w => w.id === productId);
    if (idx >= 0) {
      state.wishlist.splice(idx, 1);
      window.showAppToast('관심상품에서 제거되었습니다.');
    } else {
      const prod = getAllProducts().find(p => p.id === productId);
      if (prod) {
        const ev = evaluateProduct(prod);
        state.wishlist.unshift({
          id: productId,
          addedAt: Date.now(),
          savedPrice: ev.bestOffer.effectivePrice
        });
        window.showAppToast(`관심상품에 저장되었습니다! (현재 최저 체감가 ${ev.bestOffer.effectivePrice.toLocaleString()}원)`);
      }
    }
    saveWishlist();
    renderProductGrid();
    renderWishlistDrawer();
  };

  function updateWishlistBadge() {
    const badge = document.getElementById('wishlist-count-badge');
    if (badge) {
      badge.textContent = state.wishlist.length;
      badge.classList.toggle('hidden', state.wishlist.length === 0);
    }
  }

  function renderWishlistDrawer() {
    const listEl = document.getElementById('wishlist-items-container');
    if (!listEl) return;

    if (state.wishlist.length === 0) {
      listEl.innerHTML = `
        <div class="py-16 text-center text-slate-400 text-xs space-y-2">
          <i data-lucide="heart" class="w-8 h-8 mx-auto opacity-40"></i>
          <p class="font-bold">저장한 관심상품이 없습니다.</p>
          <p>상품 카드 우측 상단 하트(♡)를 눌러 최저가를 추적해 보세요.</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    const all = getAllProducts();
    listEl.innerHTML = state.wishlist.map(w => {
      const raw = all.find(p => p.id === w.id);
      if (!raw) return '';
      const p = evaluateProduct(raw);
      const best = p.bestOffer;
      return `
        <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 mb-1">
              <span class="mall-badge ${best.mallMeta.badgeClass}">${best.mallMeta.shortName} 최저</span>
              <span class="text-[11px] text-slate-400">${p.brand}</span>
            </div>
            <button type="button" onclick="window.openProductDetail('${p.id}')" class="text-left text-xs font-extrabold hover:text-blue-600 line-clamp-2">
              ${p.name}
            </button>
            <div class="mt-1.5 flex items-baseline gap-2 tabular-nums">
              <span class="text-sm font-black text-blue-600 dark:text-blue-400">${best.effectivePrice.toLocaleString()}원</span>
              <a href="${best.targetUrl}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold text-emerald-600 hover:underline">바로 구매 ↗</a>
            </div>
          </div>
          <button type="button" onclick="window.toggleWish('${p.id}')" class="p-1 text-slate-400 hover:text-rose-500" title="제거">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>
      `;
    }).join('');
    if (window.lucide) window.lucide.createIcons();
  }

  /**
   * UI 초기화 및 이벤트 바인딩
   */
  function syncBenefitChipsUI() {
    const map = {
      'chip-coupang-wow': ['coupangWow', 'active-coupang'],
      'chip-naver-plus': ['naverPlus', 'active-naver'],
      'chip-include-shipping': ['includeShipping', 'active'],
      'chip-card-discount': ['cardDiscount', 'active']
    };

    Object.entries(map).forEach(([id, [key, cls]]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle(cls, Boolean(state.benefits[key]));
      const chk = el.querySelector('.chip-indicator');
      if (chk) chk.textContent = state.benefits[key] ? '✓' : '○';
    });
  }

  function syncCategoryUI() {
    document.querySelectorAll('[data-cat-id]').forEach(btn => {
      const isAct = btn.getAttribute('data-cat-id') === state.category;
      btn.classList.toggle('active', isAct);
    });
  }

  async function triggerSearch(qStr) {
    state.query = qStr;
    renderProductGrid();

    // 실시간 네이버 쇼핑 API가 활성화된 경우 백그라운드 조회 후 병합
    const cfg = window.PriceOneAPI.getConfig();
    const apiStatusBadge = document.getElementById('live-api-status-pill');

    if (cfg.enabled && qStr.trim().length >= 2) {
      if (apiStatusBadge) {
        apiStatusBadge.textContent = '실시간 API 조회 중...';
        apiStatusBadge.classList.remove('hidden');
      }
      const res = await window.PriceOneAPI.searchLiveNaverShopping(qStr.trim());
      if (res.ok && res.products.length > 0) {
        state.liveProducts = res.products;
        if (apiStatusBadge) apiStatusBadge.textContent = `LIVE API ${res.products.length}건 연동됨`;
        renderProductGrid();
      } else if (!res.ok) {
        state.liveProducts = [];
        if (apiStatusBadge) apiStatusBadge.textContent = `API 오프라인 (내장 DB 모드)`;
      }
    } else {
      state.liveProducts = [];
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME);
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    }
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const isDark = document.documentElement.classList.toggle('dark');
        localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
      });
    }
  }

  function initCategoriesAndKeywords() {
    const catContainer = document.getElementById('category-strip');
    if (catContainer) {
      catContainer.innerHTML = window.CATEGORIES.map(c => `
        <button type="button" data-cat-id="${c.id}" class="cat-pill inline-flex items-center gap-1.5 ${c.id === state.category ? 'active' : ''}">
          <i data-lucide="${c.icon}" class="w-3.5 h-3.5"></i>
          <span>${c.name}</span>
        </button>
      `).join('');

      catContainer.querySelectorAll('[data-cat-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.category = btn.getAttribute('data-cat-id');
          syncCategoryUI();
          renderProductGrid();
        });
      });
    }

    const kwContainer = document.getElementById('trending-keywords-strip');
    if (kwContainer) {
      kwContainer.innerHTML = window.TRENDING_KEYWORDS.map(kw => `
        <button type="button" data-kw="${kw}"
          class="px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap">
          #${kw}
        </button>
      `).join('');

      kwContainer.querySelectorAll('[data-kw]').forEach(btn => {
        btn.addEventListener('click', () => {
          const kw = btn.getAttribute('data-kw');
          const input = document.getElementById('main-search-input');
          if (input) input.value = kw;
          state.category = 'all';
          syncCategoryUI();
          triggerSearch(kw);
        });
      });
    }
  }

  function initSearchAndFilters() {
    const form = document.getElementById('main-search-form');
    const input = document.getElementById('main-search-input');
    const clearBtn = document.getElementById('btn-clear-search');

    let debounceTimer;
    if (input) {
      input.addEventListener('input', (e) => {
        const val = e.target.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !val);
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => triggerSearch(val), 220);
      });
    }

    if (clearBtn && input) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        clearBtn.classList.add('hidden');
        triggerSearch('');
      });
    }

    if (form && input) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        triggerSearch(input.value);
      });
    }

    // Dual Coupang + Naver simultaneous launch button
    const dualBtn = document.getElementById('btn-open-coupang-naver');
    if (dualBtn) {
      dualBtn.addEventListener('click', () => {
        const q = (input?.value || '').trim() || '에어팟 프로 2';
        window.open(window.MALL_META.coupang.buildSearchUrl(q), '_blank', 'noopener');
        window.open(window.MALL_META.naver.buildSearchUrl(q), '_blank', 'noopener');
      });
    }

    // Benefit toggle chips
    const chipBindings = [
      ['chip-coupang-wow', 'coupangWow'],
      ['chip-naver-plus', 'naverPlus'],
      ['chip-include-shipping', 'includeShipping'],
      ['chip-card-discount', 'cardDiscount']
    ];
    chipBindings.forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          state.benefits[key] = !state.benefits[key];
          saveBenefits();
          syncBenefitChipsUI();
          renderProductGrid();
        });
      }
    });

    // Sort & Mall Winner filter selects
    const sortSel = document.getElementById('sort-select');
    if (sortSel) {
      sortSel.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderProductGrid();
      });
    }

    const mallFilterSel = document.getElementById('mall-winner-select');
    if (mallFilterSel) {
      mallFilterSel.addEventListener('change', (e) => {
        state.mallWinnerFilter = e.target.value;
        renderProductGrid();
      });
    }
  }

  function initModalsAndDrawers() {
    // Detail modal backdrop close
    const detailModal = document.getElementById('detail-modal');
    if (detailModal) {
      detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) window.closeDetailModal();
      });
    }

    // Wishlist Drawer
    const wishOpen = document.getElementById('btn-open-wishlist');
    const wishClose = document.getElementById('btn-close-wishlist');
    const wishDrawer = document.getElementById('wishlist-drawer');
    const wishBackdrop = document.getElementById('wishlist-backdrop');

    const toggleWishDrawer = (open) => {
      if (!wishDrawer || !wishBackdrop) return;
      if (open) {
        renderWishlistDrawer();
        wishBackdrop.classList.remove('hidden');
        wishDrawer.classList.remove('translate-x-full');
      } else {
        wishBackdrop.classList.add('hidden');
        wishDrawer.classList.add('translate-x-full');
      }
    };

    wishOpen?.addEventListener('click', () => toggleWishDrawer(true));
    wishClose?.addEventListener('click', () => toggleWishDrawer(false));
    wishBackdrop?.addEventListener('click', () => toggleWishDrawer(false));

    // API Settings Modal
    const apiModal = document.getElementById('api-settings-modal');
    const btnOpenApi = document.getElementById('btn-open-api-modal');
    const btnCloseApi = document.getElementById('btn-close-api-modal');
    const apiForm = document.getElementById('api-config-form');

    const updateHeaderApiIndicator = () => {
      const cfg = window.PriceOneAPI.getConfig();
      const dot = document.getElementById('api-active-dot');
      if (dot) {
        dot.className = `w-2 h-2 rounded-full ${cfg.enabled ? 'bg-emerald-500' : 'bg-slate-400'}`;
      }
    };

    btnOpenApi?.addEventListener('click', () => {
      const cfg = window.PriceOneAPI.getConfig();
      document.getElementById('api-enabled-chk').checked = cfg.enabled;
      document.getElementById('api-client-id').value = cfg.naverClientId;
      document.getElementById('api-client-secret').value = cfg.naverClientSecret;
      document.getElementById('api-proxy-url').value = cfg.proxyUrl;
      apiModal?.classList.remove('hidden');
    });

    btnCloseApi?.addEventListener('click', () => apiModal?.classList.add('hidden'));
    apiModal?.addEventListener('click', (e) => {
      if (e.target === apiModal) apiModal.classList.add('hidden');
    });

    apiForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const saved = window.PriceOneAPI.saveConfig({
        enabled: document.getElementById('api-enabled-chk').checked,
        naverClientId: document.getElementById('api-client-id').value,
        naverClientSecret: document.getElementById('api-client-secret').value,
        proxyUrl: document.getElementById('api-proxy-url').value
      });
      updateHeaderApiIndicator();
      apiModal?.classList.add('hidden');
      window.showAppToast(saved.enabled ? '네이버 쇼핑 실시간 API 연동이 활성화되었습니다!' : '기본 하이브리드 카탈로그 모드로 저장되었습니다.');
      if (saved.enabled && state.query) {
        triggerSearch(state.query);
      }
    });

    updateHeaderApiIndicator();
  }

  window.refreshCatalog = renderProductGrid;

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initCategoriesAndKeywords();
    initSearchAndFilters();
    initModalsAndDrawers();
    syncBenefitChipsUI();
    updateWishlistBadge();
    renderProductGrid();
    window.PriceOneCalculator.init();
    if (window.lucide) window.lucide.createIcons();
  });
})();
