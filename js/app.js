/**
 * BTC QUANT PRO - Interactive Terminal UI & Chart Controller
 */

(function () {
  const state = {
    interval: '1d',
    overlays: {
      targets: true,
      ema: true,
      bb: false,
      fib: false
    },
    selectedFractalIdx: 0,
    marketData: null,
    analysis: null,
    chart: null,
    resizeObserver: null
  };

  function showToast(msg) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__btcToastTimer);
    window.__btcToastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function fmtUsd(val, decimals = 0) {
    if (val === null || val === undefined || isNaN(val)) return '--';
    return '$' + Number(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function fmtKrw(val) {
    if (!val || isNaN(val)) return '--';
    return Math.round(val).toLocaleString('ko-KR') + '원';
  }

  function usdToKrw(usd) {
    const rate = state.marketData?.derivatives?.usdtKrw || 1380;
    const kimpMult = 1 + ((state.marketData?.derivatives?.kimchiPremium || 0) / 100);
    return usd * rate * kimpMult;
  }

  function renderHeader() {
    const { ticker, derivatives, fetchedAt } = state.marketData;
    const usdEl = document.getElementById('hdr-btc-usd');
    const chgEl = document.getElementById('hdr-btc-chg');
    const krwEl = document.getElementById('hdr-btc-krw');
    const kimpEl = document.getElementById('hdr-kimp');
    const fundEl = document.getElementById('hdr-funding');
    const btcdEl = document.getElementById('hdr-btcd');
    const syncEl = document.getElementById('hdr-sync-time');

    if (usdEl) usdEl.textContent = fmtUsd(ticker.lastPrice, 1);
    if (chgEl) {
      const pct = ticker.priceChangePercent;
      chgEl.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      chgEl.className = `font-mono-num text-xs font-extrabold ${pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
    }
    if (krwEl) krwEl.textContent = derivatives.krwPrice ? fmtKrw(derivatives.krwPrice) : fmtKrw(usdToKrw(ticker.lastPrice));
    if (kimpEl) {
      const k = derivatives.kimchiPremium;
      kimpEl.textContent = `김프 ${k >= 0 ? '+' : ''}${k.toFixed(2)}%`;
      kimpEl.className = `font-mono-num text-[11px] font-bold ${k > 4 ? 'text-rose-400' : k < 0 ? 'text-emerald-400' : 'text-cyan-400'}`;
    }
    if (fundEl) {
      const fp = derivatives.fundingRate * 100;
      fundEl.textContent = `펀딩 ${fp >= 0 ? '+' : ''}${fp.toFixed(4)}%`;
      fundEl.className = fp > 0.03 ? 'text-rose-400' : fp <= 0 ? 'text-emerald-400' : 'text-slate-200';
    }
    if (btcdEl) {
      btcdEl.textContent = derivatives.btcDominance ? `BTC.D ${derivatives.btcDominance.toFixed(1)}%` : '';
    }
    if (syncEl && fetchedAt) {
      const hh = String(fetchedAt.getHours()).padStart(2, '0');
      const mm = String(fetchedAt.getMinutes()).padStart(2, '0');
      const ss = String(fetchedAt.getSeconds()).padStart(2, '0');
      syncEl.textContent = `${hh}:${mm}:${ss}`;
    }
  }

  function renderHeroAndTargets() {
    const a = state.analysis;
    if (!a) return;

    const tfLabels = { '1h': '1H 단타/스캘핑', '4h': '4H 단기 스윙', '1d': '1D 일봉 스윙', '1w': '1W 주봉 거시' };
    const tfBadge = document.getElementById('hero-tf-badge');
    if (tfBadge) tfBadge.textContent = `기준봉: ${tfLabels[state.interval] || state.interval.toUpperCase()}`;

    // Circular Gauge
    const circumference = 2 * Math.PI * 48; // 301.59
    const ring = document.getElementById('quant-gauge-ring');
    const scoreEl = document.getElementById('quant-score-num');
    if (scoreEl) scoreEl.textContent = a.scores.composite;
    if (ring) {
      const offset = circumference * (1 - a.scores.composite / 100);
      ring.style.strokeDashoffset = offset.toFixed(1);
      ring.style.stroke = a.scores.composite >= 56 ? '#10b981' : a.scores.composite <= 44 ? '#f43f5e' : '#f59e0b';
    }

    const vBadge = document.getElementById('verdict-badge');
    const vSub = document.getElementById('verdict-subtitle');
    if (vBadge) {
      vBadge.textContent = a.verdict.title;
      vBadge.className = `inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold mb-2 ${a.verdict.badgeClass}`;
    }
    if (vSub) vSub.textContent = a.verdict.subtitle;

    // 3 Pillars
    document.getElementById('pillar-tech-val').textContent = `${a.scores.tech}점`;
    document.getElementById('pillar-tech-bar').style.width = `${a.scores.tech}%`;
    document.getElementById('pillar-onchain-val').textContent = `${a.scores.onchain}점`;
    document.getElementById('pillar-onchain-bar').style.width = `${a.scores.onchain}%`;
    document.getElementById('pillar-fractal-val').textContent = `${a.scores.fractal}점`;
    document.getElementById('pillar-fractal-bar').style.width = `${a.scores.fractal}%`;

    // Risk / Reward Ratio
    const rrEl = document.getElementById('rr-ratio-text');
    if (rrEl) rrEl.textContent = `1 : ${a.levels.rrRatio.toFixed(2)} (2차 1:${a.levels.rrRatio2.toFixed(1)})`;
    const atrEl = document.getElementById('atr-info-text');
    if (atrEl) atrEl.textContent = `현재 ATR(14) 평균 변동폭: ${fmtUsd(a.levels.atr)} (${((a.levels.atr / a.price) * 100).toFixed(2)}%)`;

    // Actionable Entry / Exit Cards
    const pctDiff = (target) => {
      const p = ((target - a.price) / a.price) * 100;
      return `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;
    };

    const cards = [
      {
        label: '1차 분할 매수 타점 (Entry 1)',
        price: a.levels.entry1,
        reason: a.levels.entry1Reason,
        accent: 'border-emerald-500/35 bg-emerald-500/5',
        tagClass: 'text-emerald-400',
        pill: 'BUY 1'
      },
      {
        label: '2차 강력 매수 타점 (Entry 2)',
        price: a.levels.entry2,
        reason: a.levels.entry2Reason,
        accent: 'border-emerald-400/50 bg-emerald-500/10',
        tagClass: 'text-emerald-300',
        pill: 'BUY 2'
      },
      {
        label: '1차 목표 익절가 (TP 1)',
        price: a.levels.tp1,
        reason: a.levels.tp1Reason,
        accent: 'border-cyan-500/35 bg-cyan-500/5',
        tagClass: 'text-cyan-400',
        pill: 'SELL 1'
      },
      {
        label: '2차 확장 익절가 (TP 2)',
        price: a.levels.tp2,
        reason: a.levels.tp2Reason,
        accent: 'border-amber-500/35 bg-amber-500/5',
        tagClass: 'text-amber-400',
        pill: 'SELL 2'
      }
    ];

    const grid = document.getElementById('entry-exit-grid');
    if (grid) {
      grid.innerHTML =
        cards
          .map(
            (c) => `
          <div class="rounded-xl border ${c.accent} p-3.5 flex flex-col justify-between">
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="text-[11px] font-extrabold ${c.tagClass}">${c.label}</span>
              <span class="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-300">${pctDiff(c.price)}</span>
            </div>
            <div class="flex items-baseline justify-between gap-2">
              <span class="font-mono-num text-lg font-black text-white">${fmtUsd(c.price)}</span>
              <span class="font-mono-num text-[11px] font-bold text-slate-400">${fmtKrw(usdToKrw(c.price))}</span>
            </div>
            <div class="text-[11px] text-slate-400 mt-1.5 truncate" title="${c.reason}">근거: ${c.reason}</div>
          </div>
        `
          )
          .join('') +
        `
          <div class="sm:col-span-2 rounded-xl border border-rose-500/35 bg-rose-500/5 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="text-[11px] font-extrabold text-rose-400">손절 무효화가 (Stop Loss)</span>
              <span class="text-[11px] text-slate-400 ml-2">근거: ${a.levels.slReason}</span>
            </div>
            <div class="flex items-baseline gap-2.5 font-mono-num">
              <span class="text-base font-black text-rose-400">${fmtUsd(a.levels.stopLoss)}</span>
              <span class="text-xs font-bold text-slate-400">(${fmtKrw(usdToKrw(a.levels.stopLoss))} · ${pctDiff(a.levels.stopLoss)})</span>
            </div>
          </div>
        `;
    }
  }

  function renderChart() {
    const container = document.getElementById('tv-chart-container');
    if (!container || !window.LightweightCharts || !state.marketData || !state.analysis) return;

    if (state.chart) {
      state.chart.remove();
      state.chart = null;
    }
    if (state.resizeObserver) {
      state.resizeObserver.disconnect();
    }

    const chart = window.LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: 'solid', color: '#0b0f19' },
        textColor: '#94a3b8',
        fontFamily: 'JetBrains Mono, Pretendard, sans-serif'
      },
      grid: {
        vertLines: { color: 'rgba(31, 41, 61, 0.55)' },
        horzLines: { color: 'rgba(31, 41, 61, 0.55)' }
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal
      },
      rightPriceScale: {
        borderColor: '#1f293d'
      },
      timeScale: {
        borderColor: '#1f293d',
        timeVisible: state.interval === '1h' || state.interval === '4h'
      }
    });

    state.chart = chart;

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e'
    });

    const candles = state.marketData.activeCandles;
    candleSeries.setData(
      candles.map((c) => ({
        time: c.time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close
      }))
    );

    // Volume histogram at bottom 16%
    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: ''
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 }
    });
    volSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)'
      }))
    );

    const a = state.analysis;

    // EMA Overlay
    if (state.overlays.ema) {
      const addLine = (arr, color, title, width = 1.5) => {
        const s = chart.addLineSeries({ color, lineWidth: width, title, priceLineVisible: false, lastValueVisible: false });
        const pts = [];
        for (let i = 0; i < candles.length; i++) {
          if (arr[i] !== null) pts.push({ time: candles[i].time, value: arr[i] });
        }
        s.setData(pts);
      };
      addLine(a.series.ema20, '#f59e0b', 'EMA20', 1.6);
      addLine(a.series.ema50, '#06b6d4', 'EMA50', 1.6);
      addLine(a.series.ema200, '#a855f7', 'EMA200', 2);
    }

    // Bollinger Bands Overlay
    if (state.overlays.bb) {
      const addBb = (arr, color) => {
        const s = chart.addLineSeries({
          color,
          lineWidth: 1,
          lineStyle: window.LightweightCharts.LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false
        });
        const pts = [];
        for (let i = 0; i < candles.length; i++) {
          if (arr[i] !== null) pts.push({ time: candles[i].time, value: arr[i] });
        }
        s.setData(pts);
      };
      addBb(a.series.bbUpper, 'rgba(56, 189, 248, 0.7)');
      addBb(a.series.bbLower, 'rgba(56, 189, 248, 0.7)');
    }

    // Target Price Lines (Entry 1, Entry 2, SL, TP1, TP2)
    if (state.overlays.targets) {
      const lines = [
        { price: a.levels.tp2, color: '#f59e0b', title: '2차 익절 (TP2)', style: 2 },
        { price: a.levels.tp1, color: '#06b6d4', title: '1차 익절 (TP1)', style: 2 },
        { price: a.levels.entry1, color: '#10b981', title: '1차 매수 (Entry1)', style: 0 },
        { price: a.levels.entry2, color: '#34d399', title: '2차 매수 (Entry2)', style: 2 },
        { price: a.levels.stopLoss, color: '#f43f5e', title: '손절가 (SL)', style: 1 }
      ];
      lines.forEach((l) => {
        candleSeries.createPriceLine({
          price: l.price,
          color: l.color,
          lineWidth: 1.5,
          lineStyle: l.style,
          axisLabelVisible: true,
          title: l.title
        });
      });
    }

    // Fibonacci Reference Lines
    if (state.overlays.fib) {
      [
        { price: a.fib.levels.r382, title: 'Fib 0.382', color: 'rgba(250, 204, 21, 0.65)' },
        { price: a.fib.levels.r618, title: 'Fib 0.618', color: 'rgba(251, 146, 60, 0.75)' }
      ].forEach((f) => {
        candleSeries.createPriceLine({
          price: f.price,
          color: f.color,
          lineWidth: 1,
          lineStyle: window.LightweightCharts.LineStyle.Dotted,
          axisLabelVisible: true,
          title: f.title
        });
      });
    }

    chart.timeScale().fitContent();

    state.resizeObserver = new ResizeObserver(() => {
      if (state.chart && container.clientWidth > 0) {
        state.chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
      }
    });
    state.resizeObserver.observe(container);
  }

  function renderTechStrategies() {
    const grid = document.getElementById('tech-strategies-grid');
    if (!grid || !state.analysis) return;

    grid.innerHTML = state.analysis.techStrategies
      .map((s) => {
        const bCls = s.signal === 'bull' ? 'badge-bull' : s.signal === 'bear' ? 'badge-bear' : 'badge-neutral';
        return `
        <div class="terminal-card p-4 flex flex-col justify-between gap-2.5">
          <div>
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <h3 class="text-sm font-extrabold text-white">${s.name}</h3>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap ${bCls}">${s.signalText}</span>
            </div>
            <div class="font-mono-num text-[11px] font-bold text-cyan-400 mb-2">${s.metric}</div>
            <p class="text-xs text-slate-300 leading-relaxed">${s.reason}</p>
          </div>
        </div>
      `;
      })
      .join('');
  }

  function renderOnChainSection() {
    const a = state.analysis;
    const { onchain, derivatives } = state.marketData;
    const hr = a.onchainMetrics.hashRibbons;

    // Hash Ribbons Header
    const badge = document.getElementById('hash-status-badge');
    const curVal = document.getElementById('hash-current-val');
    const detailEl = document.getElementById('hash-detail-text');
    if (curVal) curVal.textContent = hr.currentEH ? `${hr.currentEH.toFixed(1)} EH/s` : '--';
    if (detailEl) detailEl.textContent = hr.detail || '';
    if (badge) {
      badge.textContent = hr.label;
      badge.className = `px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
        hr.status === 'buy_signal' || hr.status === 'healthy_bull'
          ? 'badge-bull'
          : hr.status === 'capitulation'
          ? 'badge-neutral'
          : 'badge-neutral'
      }`;
    }

    // Hash Ribbons SVG Chart
    const wrap = document.getElementById('hash-chart-wrap');
    if (wrap && hr.series.length > 5) {
      const W = 560;
      const H = 175;
      const padL = 42, padR = 12, padT = 16, padB = 24;
      const allVals = hr.series.flatMap((d) => [d.val, d.ma30 || d.val, d.ma60 || d.val]);
      const minV = Math.min(...allVals) * 0.96;
      const maxV = Math.max(...allVals) * 1.04;
      const range = Math.max(1, maxV - minV);

      const toX = (i) => padL + (i / (hr.series.length - 1)) * (W - padL - padR);
      const toY = (v) => padT + (H - padT - padB) - ((v - minV) / range) * (H - padT - padB);

      const buildPath = (getter) =>
        hr.series
          .map((d, i) => {
            const v = getter(d);
            if (v === null || v === undefined) return null;
            return `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)},${toY(v).toFixed(1)}`;
          })
          .filter(Boolean)
          .join(' ');

      const rawPath = buildPath((d) => d.val);
      const ma30Path = buildPath((d) => d.ma30);
      const ma60Path = buildPath((d) => d.ma60);

      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#1f293d" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#1f293d"/>
          <text x="4" y="${padT + 4}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${maxV.toFixed(0)} EH</text>
          <text x="4" y="${H - padB}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${minV.toFixed(0)} EH</text>
          <path d="${rawPath}" fill="none" stroke="rgba(148,163,184,0.35)" stroke-width="1.2"/>
          <path d="${ma60Path}" fill="none" stroke="#a855f7" stroke-width="2" stroke-dasharray="4 3"/>
          <path d="${ma30Path}" fill="none" stroke="#10b981" stroke-width="2.4"/>
          <g font-size="10" font-weight="700">
            <rect x="${padL + 6}" y="4" width="10" height="3" fill="#10b981"/>
            <text x="${padL + 20}" y="9" fill="#cbd5e1">30D MA (${hr.ma30EH.toFixed(0)} EH/s)</text>
            <rect x="${padL + 145}" y="4" width="10" height="3" fill="#a855f7"/>
            <text x="${padL + 159}" y="9" fill="#cbd5e1">60D MA (${hr.ma60EH.toFixed(0)} EH/s)</text>
          </g>
        </svg>
      `;
    }

    // Mayer Multiple
    const mm = a.onchainMetrics.mayerMultiple;
    document.getElementById('mayer-val').textContent = `${mm.toFixed(2)}x`;
    document.getElementById('mayer-desc').textContent = `${a.onchainMetrics.mayerText} (200일선: ${fmtUsd(a.onchainMetrics.ma200D)})`;
    const mmPct = Math.max(2, Math.min(98, ((mm - 0.5) / (2.5 - 0.5)) * 100));
    document.getElementById('mayer-pointer').style.left = `${mmPct}%`;

    // Derivatives & Network Grid
    const diff = onchain.difficulty;
    const fees = onchain.fees;
    const fundPct = derivatives.fundingRate * 100;
    const oiBillions = derivatives.openInterestUsd / 1e9;
    const fngText = onchain.fng ? `${onchain.fng.value} (${onchain.fng.classification})` : `퀀트 심리 ${a.scores.composite}`;

    const metrics = [
      {
        label: '바이낸스 펀딩비 (8H)',
        val: `${fundPct >= 0 ? '+' : ''}${fundPct.toFixed(4)}%`,
        sub: fundPct <= 0 ? '숏 우세 (반등 우호)' : fundPct > 0.03 ? '롱 과열 경계' : '정상 중립',
        cls: fundPct <= 0 ? 'text-emerald-400' : fundPct > 0.03 ? 'text-rose-400' : 'text-white'
      },
      {
        label: '선물 미결제약정 (OI)',
        val: `$${oiBillions.toFixed(2)}B`,
        sub: `${Math.round(derivatives.openInterestBtc).toLocaleString()} BTC`,
        cls: 'text-cyan-400'
      },
      {
        label: '글로벌 롱/숏 계정비',
        val: `${derivatives.longShortRatio.toFixed(2)}`,
        sub: `롱 ${derivatives.longAccount.toFixed(1)}% / 숏 ${derivatives.shortAccount.toFixed(1)}%`,
        cls: derivatives.longShortRatio > 2.2 ? 'text-rose-400' : 'text-slate-100'
      },
      {
        label: '채굴 난이도 예상 조정',
        val: diff ? `${diff.difficultyChange >= 0 ? '+' : ''}${diff.difficultyChange.toFixed(2)}%` : '--',
        sub: diff ? `진행률 ${diff.progressPercent.toFixed(1)}%` : 'Mempool 연동',
        cls: 'text-amber-400'
      },
      {
        label: '온체인 수수료 (Mempool)',
        val: fees ? `${fees.fastestFee} sat/vB` : '--',
        sub: fees ? `보통 ${fees.halfHourFee} / 절약 ${fees.economyFee} sat/vB` : '--',
        cls: 'text-slate-100'
      },
      {
        label: '시장 심리 / 공포탐욕',
        val: fngText,
        sub: `BTC 도미넌스 ${derivatives.btcDominance.toFixed(1)}%`,
        cls: 'text-violet-300'
      }
    ];

    const mGrid = document.getElementById('onchain-metrics-grid');
    if (mGrid) {
      mGrid.innerHTML = metrics
        .map(
          (m) => `
        <div class="terminal-subcard p-3">
          <div class="text-[10px] font-bold text-slate-400 mb-0.5">${m.label}</div>
          <div class="font-mono-num text-sm font-black ${m.cls}">${m.val}</div>
          <div class="text-[10px] text-slate-400 mt-0.5 truncate">${m.sub}</div>
        </div>
      `
        )
        .join('');
    }
  }

  function renderFractalSection() {
    const a = state.analysis;
    const fractals = a.fractals || [];
    const tabsEl = document.getElementById('fractal-tabs');
    const wrapEl = document.getElementById('fractal-chart-wrap');
    const statsEl = document.getElementById('fractal-stats-bar');
    const pillEl = document.getElementById('fractal-summary-pill');

    if (fractals.length === 0) {
      if (wrapEl) wrapEl.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-slate-400">주봉 프랙탈 데이터를 불러오는 중입니다.</div>`;
      return;
    }

    if (state.selectedFractalIdx >= fractals.length) state.selectedFractalIdx = 0;
    const active = fractals[state.selectedFractalIdx];

    if (pillEl) {
      const avg = a.avgFractalRet12;
      pillEl.innerHTML = `Top 3 프랙탈 이후 12주 평균: <span class="font-mono-num ml-1 ${avg >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${avg >= 0 ? '+' : ''}${avg}%</span>`;
    }

    if (tabsEl) {
      tabsEl.innerHTML = fractals
        .map(
          (f, idx) => `
        <button type="button" data-fidx="${idx}" class="fractal-tab w-full ${idx === state.selectedFractalIdx ? 'active' : ''}">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs font-extrabold text-white">유사도 ${f.rank}위 · ${f.periodLabel}</span>
            <span class="font-mono-num text-xs font-black text-cyan-400">${f.similarity}% 일치</span>
          </div>
          <div class="flex items-center justify-between text-[11px] text-slate-400">
            <span>당시 구간 종가 ${fmtUsd(f.endPrice)}</span>
            <span class="font-mono-num font-bold ${f.ret12 >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
              이후 12주 ${f.ret12 >= 0 ? '+' : ''}${f.ret12}%
            </span>
          </div>
        </button>
      `
        )
        .join('');

      tabsEl.querySelectorAll('[data-fidx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.selectedFractalIdx = parseInt(btn.getAttribute('data-fidx'), 10);
          renderFractalSection();
        });
      });
    }

    // SVG Overlay Chart: 24-week matched past vs current + 12-week projected forward path
    if (wrapEl) {
      const W = 680;
      const H = 250;
      const padL = 44, padR = 16, padT = 22, padB = 26;
      const nPast = active.histRel.length; // 24
      const nFwd = active.fwdRel.length; // 12
      const totalPts = nPast + nFwd;

      const histFull = [...active.histRel, ...active.fwdRel];
      const allVals = [...histFull, ...active.curRel];
      const minV = Math.min(...allVals) * 0.96;
      const maxV = Math.max(...allVals) * 1.04;
      const range = Math.max(1, maxV - minV);

      const toX = (i) => padL + (i / (totalPts - 1)) * (W - padL - padR);
      const toY = (v) => padT + (H - padT - padB) - ((v - minV) / range) * (H - padT - padB);

      const splitX = toX(nPast - 1);
      const curPath = active.curRel.map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
      const pastMatchPath = active.histRel.map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
      const fwdPoints = [active.histRel[nPast - 1], ...active.fwdRel];
      const fwdPath = fwdPoints.map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(nPast - 1 + i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
      const fwdColor = active.ret12 >= 0 ? '#10b981' : '#f43f5e';
      const fwdFill = active.ret12 >= 0 ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)';

      const baseY = toY(100);

      wrapEl.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <!-- Forward projection zone shading -->
          <rect x="${splitX.toFixed(1)}" y="${padT}" width="${(W - padR - splitX).toFixed(1)}" height="${H - padT - padB}" fill="${fwdFill}"/>
          <line x1="${splitX.toFixed(1)}" y1="${padT}" x2="${splitX.toFixed(1)}" y2="${H - padB}" stroke="#475569" stroke-dasharray="4 3"/>
          <line x1="${padL}" y1="${baseY.toFixed(1)}" x2="${W - padR}" y2="${baseY.toFixed(1)}" stroke="#1f293d" stroke-dasharray="2 2"/>

          <!-- Y-axis relative index labels -->
          <text x="4" y="${padT + 4}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${maxV.toFixed(0)}</text>
          <text x="4" y="${baseY + 3}" fill="#94a3b8" font-size="9" font-family="JetBrains Mono">100</text>
          <text x="4" y="${H - padB}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${minV.toFixed(0)}</text>

          <!-- Curves -->
          <path d="${pastMatchPath}" fill="none" stroke="#06b6d4" stroke-width="2" stroke-dasharray="4 3"/>
          <path d="${curPath}" fill="none" stroke="#f7931a" stroke-width="2.8" stroke-linecap="round"/>
          <path d="${fwdPath}" fill="none" stroke="${fwdColor}" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="${splitX.toFixed(1)}" cy="${baseY.toFixed(1)}" r="4.5" fill="#f7931a" stroke="#0b0f19" stroke-width="2"/>

          <!-- Labels -->
          <text x="${padL}" y="${H - 6}" fill="#64748b" font-size="10">-24주 전</text>
          <text x="${splitX.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#f7931a" font-size="10" font-weight="800">현재 시점</text>
          <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="${fwdColor}" font-size="10" font-weight="800">+12주 이후 경로</text>

          <!-- Legend -->
          <g font-size="10" font-weight="700">
            <rect x="${padL}" y="5" width="12" height="3" fill="#f7931a"/>
            <text x="${padL + 16}" y="10" fill="#f1f5f9">현재 BTC 흐름</text>
            <rect x="${padL + 110}" y="5" width="12" height="3" fill="#06b6d4"/>
            <text x="${padL + 126}" y="10" fill="#cbd5e1">과거 프랙탈 (${active.periodLabel})</text>
            <rect x="${padL + 305}" y="5" width="12" height="3" fill="${fwdColor}"/>
            <text x="${padL + 321}" y="10" fill="${fwdColor}">프랙탈 이후 실제 전개</text>
          </g>
        </svg>
      `;
    }

    if (statsEl) {
      const box = (label, ret) => {
        const projUsd = a.price * (1 + ret / 100);
        return `
          <div class="terminal-subcard p-3">
            <div class="text-[10px] font-bold text-slate-400">${label} (과거 실제 수익률)</div>
            <div class="font-mono-num text-base font-black ${ret >= 0 ? 'text-emerald-400' : 'text-rose-400'} mt-0.5">
              ${ret >= 0 ? '+' : ''}${ret}%
            </div>
            <div class="font-mono-num text-[10px] text-slate-400 mt-0.5">대입 시 ${fmtUsd(projUsd)}</div>
          </div>
        `;
      };
      statsEl.innerHTML =
        box('+4주 (1개월 후)', active.ret4) +
        box('+8주 (2개월 후)', active.ret8) +
        box('+12주 (3개월 후)', active.ret12);
    }
  }

  function renderCalculator() {
    const grid = document.getElementById('calc-result-grid');
    if (!grid || !state.analysis) return;

    const capitalKrw = Math.max(100000, Number(document.getElementById('calc-capital')?.value) || 10000000);
    const w1 = Number(document.getElementById('calc-split')?.value) || 0.4;
    const w2 = 1 - w1;

    const lv = state.analysis.levels;
    const e1Krw = usdToKrw(lv.entry1);
    const e2Krw = usdToKrw(lv.entry2);
    const slKrw = usdToKrw(lv.stopLoss);
    const tp1Krw = usdToKrw(lv.tp1);
    const tp2Krw = usdToKrw(lv.tp2);

    const amt1 = capitalKrw * w1;
    const amt2 = capitalKrw * w2;
    const btcQty = amt1 / e1Krw + amt2 / e2Krw;
    const avgKrw = capitalKrw / btcQty;
    const maxLossKrw = btcQty * (slKrw - avgKrw);
    const tp1ProfitKrw = btcQty * (tp1Krw - avgKrw);
    const tp2ProfitKrw = btcQty * (tp2Krw - avgKrw);

    grid.innerHTML = `
      <div class="terminal-subcard p-3.5">
        <div class="text-[10px] font-bold text-slate-400">분할 진입 평균 단가</div>
        <div class="font-mono-num text-sm font-black text-white mt-1">${fmtKrw(avgKrw)}</div>
        <div class="font-mono-num text-[10px] text-slate-400 mt-0.5">예상 수량 ${btcQty.toFixed(5)} BTC</div>
      </div>
      <div class="terminal-subcard p-3.5">
        <div class="text-[10px] font-bold text-rose-400">손절 시 최대 예상 손실</div>
        <div class="font-mono-num text-sm font-black text-rose-400 mt-1">${fmtKrw(maxLossKrw)}</div>
        <div class="font-mono-num text-[10px] text-slate-400 mt-0.5">원금 대비 ${((maxLossKrw / capitalKrw) * 100).toFixed(1)}%</div>
      </div>
      <div class="terminal-subcard p-3.5">
        <div class="text-[10px] font-bold text-cyan-400">1차 익절(TP1) 예상 수익</div>
        <div class="font-mono-num text-sm font-black text-cyan-400 mt-1">+${fmtKrw(Math.max(0, tp1ProfitKrw))}</div>
        <div class="font-mono-num text-[10px] text-slate-400 mt-0.5">수익률 +${Math.max(0, (tp1ProfitKrw / capitalKrw) * 100).toFixed(1)}%</div>
      </div>
      <div class="terminal-subcard p-3.5">
        <div class="text-[10px] font-bold text-emerald-400">2차 익절(TP2) 예상 수익</div>
        <div class="font-mono-num text-sm font-black text-emerald-400 mt-1">+${fmtKrw(Math.max(0, tp2ProfitKrw))}</div>
        <div class="font-mono-num text-[10px] text-slate-400 mt-0.5">수익률 +${Math.max(0, (tp2ProfitKrw / capitalKrw) * 100).toFixed(1)}%</div>
      </div>
    `;
  }

  async function refreshAll(silent = false) {
    const loadingBanner = document.getElementById('loading-banner');
    try {
      const data = await window.BTCApi.fetchAllMarketData(state.interval);
      if (!data.activeCandles || data.activeCandles.length < 30) {
        throw new Error('캔들 데이터를 불러오지 못했습니다.');
      }
      state.marketData = data;
      state.analysis = window.BTCIndicators.runFullQuantAnalysis({
        activeCandles: data.activeCandles,
        dailyCandles: data.dailyCandles,
        weeklyCandles: data.weeklyCandles,
        onchain: data.onchain,
        derivatives: data.derivatives,
        ticker: data.ticker
      });

      if (loadingBanner) loadingBanner.classList.add('hidden');
      renderHeader();
      renderHeroAndTargets();
      renderChart();
      renderTechStrategies();
      renderOnChainSection();
      renderFractalSection();
      renderCalculator();

      if (!silent) showToast(`실시간 BTC 데이터 및 타점 분석 갱신 완료 (${state.interval.toUpperCase()})`);
    } catch (err) {
      console.error(err);
      if (loadingBanner) {
        loadingBanner.innerHTML = `<div class="text-sm font-bold text-rose-400">실시간 API 연결 오류: ${err.message}. 잠시 후 새로고침 버튼을 눌러주세요.</div>`;
      }
    }
  }

  function bindEvents() {
    document.getElementById('btn-refresh')?.addEventListener('click', () => refreshAll(false));

    document.querySelectorAll('#tf-selector [data-tf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tf = btn.getAttribute('data-tf');
        if (tf === state.interval) return;
        state.interval = tf;
        document.querySelectorAll('#tf-selector [data-tf]').forEach((b) => b.classList.toggle('active', b === btn));
        refreshAll(false);
      });
    });

    document.querySelectorAll('#overlay-controls [data-overlay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-overlay');
        state.overlays[key] = !state.overlays[key];
        btn.classList.toggle('active', state.overlays[key]);
        renderChart();
      });
    });

    document.getElementById('calc-capital')?.addEventListener('input', renderCalculator);
    document.getElementById('calc-split')?.addEventListener('change', renderCalculator);
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    if (window.lucide) window.lucide.createIcons();
    refreshAll(true);

    // 45초마다 실시간 시세 및 타점 자동 동기화
    setInterval(() => refreshAll(true), 45000);
  });
})();
