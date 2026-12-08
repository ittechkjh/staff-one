/**
 * 프라이스원 (PriceOne) - 쿠팡 vs 네이버 vs 타 쇼핑몰 체감 실구매가 & 단위당 단가 맞대결 계산기
 */

window.PriceOneCalculator = (function () {
  function parseNum(id, fallback = 0) {
    const el = document.getElementById(id);
    if (!el) return fallback;
    const val = parseFloat(String(el.value).replace(/,/g, ''));
    return isNaN(val) ? fallback : Math.max(0, val);
  }

  function computeColumn(prefix) {
    const listPrice = parseNum(`calc-${prefix}-price`, 0);
    const qty = Math.max(1, parseNum(`calc-${prefix}-qty`, 1));
    const couponWon = parseNum(`calc-${prefix}-coupon`, 0);
    const cardPct = Math.min(100, parseNum(`calc-${prefix}-card`, 0));
    const shipping = parseNum(`calc-${prefix}-ship`, 0);
    const pointPct = Math.min(100, parseNum(`calc-${prefix}-point-pct`, 0));
    const pointWon = parseNum(`calc-${prefix}-point-won`, 0);

    const afterCoupon = Math.max(0, listPrice - couponWon);
    const cardDiscount = Math.round(afterCoupon * (cardPct / 100));
    const payAmount = Math.max(0, afterCoupon - cardDiscount) + shipping;
    const earnedPoints = Math.round(afterCoupon * (pointPct / 100)) + pointWon;
    const effectivePrice = Math.max(0, payAmount - earnedPoints);
    const unitEffectivePrice = Math.round(effectivePrice / qty);

    return {
      prefix,
      listPrice,
      qty,
      couponWon,
      cardDiscount,
      shipping,
      payAmount,
      earnedPoints,
      effectivePrice,
      unitEffectivePrice
    };
  }

  function updateComparison() {
    const mallSelect = document.getElementById('calc-other-mall-name');
    const otherMallName = mallSelect ? mallSelect.options[mallSelect.selectedIndex].text : '11번가/G마켓';

    const cols = [
      { ...computeColumn('coupang'), name: '쿠팡', badgeClass: 'mall-coupang' },
      { ...computeColumn('naver'), name: '네이버쇼핑', badgeClass: 'mall-naver' },
      { ...computeColumn('other'), name: otherMallName, badgeClass: 'mall-11st' }
    ];

    // Update each column's summary DOM
    cols.forEach(c => {
      const payEl = document.getElementById(`calc-${c.prefix}-pay-out`);
      const ptEl = document.getElementById(`calc-${c.prefix}-pt-out`);
      const effEl = document.getElementById(`calc-${c.prefix}-eff-out`);
      const unitEl = document.getElementById(`calc-${c.prefix}-unit-out`);
      const cardBox = document.getElementById(`calc-box-${c.prefix}`);

      if (payEl) payEl.textContent = `${c.payAmount.toLocaleString('ko-KR')}원`;
      if (ptEl) ptEl.textContent = c.earnedPoints > 0 ? `-${c.earnedPoints.toLocaleString('ko-KR')}P` : '0P';
      if (effEl) effEl.textContent = `${c.effectivePrice.toLocaleString('ko-KR')}원`;
      if (unitEl) unitEl.textContent = `1단위(개)당 ${c.unitEffectivePrice.toLocaleString('ko-KR')}원`;
      if (cardBox) {
        cardBox.classList.remove('ring-2', 'ring-blue-600', 'ring-emerald-500');
      }
    });

    // Determine winner among active columns (listPrice > 0)
    const active = cols.filter(c => c.listPrice > 0);
    const verdictEl = document.getElementById('calc-verdict-banner');
    if (!verdictEl) return;

    if (active.length < 2) {
      verdictEl.innerHTML = `<span class="text-slate-500 dark:text-slate-400">비교할 쇼핑몰 2곳 이상의 판매가를 입력하면 <strong>단위당 체감 최저가 승자</strong>를 즉시 판정합니다.</span>`;
      return;
    }

    // Compare by unitEffectivePrice so multi-pack differences (e.g., 24병 vs 30병) are fairly ranked!
    const sorted = [...active].sort((a, b) => a.unitEffectivePrice - b.unitEffectivePrice);
    const winner = sorted[0];
    const runnerUp = sorted[1];
    const worst = sorted[sorted.length - 1];

    const winnerBox = document.getElementById(`calc-box-${winner.prefix}`);
    if (winnerBox) {
      winnerBox.classList.add('ring-2', 'ring-blue-600');
    }

    const diffFromSecond = (runnerUp.unitEffectivePrice - winner.unitEffectivePrice) * winner.qty;
    const diffFromWorst = (worst.unitEffectivePrice - winner.unitEffectivePrice) * winner.qty;

    if (diffFromSecond === 0) {
      verdictEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-center gap-2 text-sm sm:text-base">
          <span class="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-extrabold">동률</span>
          <span><strong>${winner.name}</strong>과(와) <strong>${runnerUp.name}</strong>의 단위당 체감 실구매가가 <strong>${winner.unitEffectivePrice.toLocaleString('ko-KR')}원</strong>으로 동일합니다! 빠른 배송 기준으로 선택하세요.</span>
        </div>`;
    } else {
      verdictEl.innerHTML = `
        <div class="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2 text-sm sm:text-base">
            <span class="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold">🏆 최저가 승자</span>
            <span class="mall-badge ${winner.badgeClass}">${winner.name}</span>
            <span>체감 실구매가 <strong class="text-blue-600 dark:text-blue-400 tabular-nums">${winner.effectivePrice.toLocaleString('ko-KR')}원</strong> (개당 ${winner.unitEffectivePrice.toLocaleString('ko-KR')}원)</span>
          </div>
          <div class="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            2위(${runnerUp.name}) 대비 ${diffFromSecond.toLocaleString('ko-KR')}원 절약 · 최고가 대비 ${diffFromWorst.toLocaleString('ko-KR')}원 절약!
          </div>
        </div>`;
    }

    return { cols, active, sorted, winner };
  }

  function init() {
    const inputs = document.querySelectorAll('.calc-live-input');
    inputs.forEach(input => {
      input.addEventListener('input', updateComparison);
      input.addEventListener('change', updateComparison);
    });

    // Preset helper buttons (e.g., 네이버 N+멤버십 5% 적립 원클릭, 무료배송 원클릭)
    document.querySelectorAll('[data-calc-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const val = btn.getAttribute('data-calc-preset');
        const el = document.getElementById(targetId);
        if (el) {
          el.value = val;
          updateComparison();
        }
      });
    });

    // Copy comparison summary button
    const copyBtn = document.getElementById('btn-calc-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const prodTitle = (document.getElementById('calc-product-title')?.value || '비교 상품').trim();
        const res = updateComparison();
        if (!res || !res.sorted || res.sorted.length === 0) return;

        let txt = `[프라이스원 실구매가 비교 결과] ${prodTitle}\n`;
        txt += `------------------------------------\n`;
        res.sorted.forEach((c, i) => {
          txt += `${i + 1}위. ${c.name}: 체감가 ${c.effectivePrice.toLocaleString()}원 (결제가 ${c.payAmount.toLocaleString()}원 / 적립 ${c.earnedPoints.toLocaleString()}P / 개당 ${c.unitEffectivePrice.toLocaleString()}원)\n`;
        });
        txt += `------------------------------------\n`;
        if (res.sorted.length >= 2) {
          const save = (res.sorted[1].unitEffectivePrice - res.sorted[0].unitEffectivePrice) * res.sorted[0].qty;
          txt += `👉 추천: ${res.winner.name} 구매 시 ${save.toLocaleString()}원 절약!`;
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(() => {
            if (window.showAppToast) window.showAppToast('실구매가 비교 결과가 클립보드에 복사되었습니다!');
          });
        }
      });
    }

    // Save calculator deal into main product catalog
    const saveCatalogBtn = document.getElementById('btn-calc-save-catalog');
    if (saveCatalogBtn) {
      saveCatalogBtn.addEventListener('click', () => {
        const titleInput = document.getElementById('calc-product-title');
        const name = (titleInput?.value || '').trim();
        if (!name) {
          if (window.showAppToast) window.showAppToast('상품명을 먼저 입력해 주세요! (예: 오뚜기 진라면 40봉)');
          if (titleInput) titleInput.focus();
          return;
        }

        const otherMallId = document.getElementById('calc-other-mall-name')?.value || '11st';
        const cp = computeColumn('coupang');
        const nv = computeColumn('naver');
        const ot = computeColumn('other');

        if (cp.listPrice <= 0 && nv.listPrice <= 0 && ot.listPrice <= 0) {
          if (window.showAppToast) window.showAppToast('최소 1개 이상의 쇼핑몰 판매가를 입력해 주세요.');
          return;
        }

        window.PriceOneAPI.addCustomProduct({
          name,
          brand: '직접비교',
          category: 'all',
          unitCount: cp.qty || nv.qty || 1,
          unitLabel: '개',
          coupangPrice: cp.listPrice,
          coupangWowDiscount: cp.couponWon,
          coupangShipping: cp.shipping,
          coupangCardRate: parseNum('calc-coupang-card', 0),
          naverPrice: nv.listPrice,
          naverShipping: nv.shipping,
          naverCardRate: parseNum('calc-naver-card', 0),
          otherMall: otherMallId,
          otherPrice: ot.listPrice,
          otherShipping: ot.shipping,
          otherCardRate: parseNum('calc-other-card', 0),
          otherPoints: ot.earnedPoints
        });

        if (window.refreshCatalog) window.refreshCatalog();
        if (window.showAppToast) window.showAppToast(`'${name}' 상품이 상단 가격비교 목록에 추가되었습니다!`);
        document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
      });
    }

    updateComparison();
  }

  return {
    init,
    updateComparison
  };
})();
