/**
 * BTC QUANT PRO - Interactive Terminal UI & Chart Controller
 */

(function () {
  const THEME_KEY = 'btcquant_theme';

  function isLightMode() {
    return document.documentElement.classList.contains('light-theme');
  }

  function applyTheme(theme, rerender = true) {
    const light = theme === 'light';
    document.documentElement.classList.toggle('light-theme', light);
    try { localStorage.setItem(THEME_KEY, light ? 'light' : 'dark'); } catch {}
    const icon = document.getElementById('theme-icon');
    const lbl = document.getElementById('theme-label');
    if (icon) icon.setAttribute('data-lucide', light ? 'moon' : 'sun');
    if (lbl) lbl.textContent = light ? '다크' : '라이트';
    if (window.lucide) window.lucide.createIcons();
    if (rerender && state.marketData && state.analysis) {
      if (state.chartMode === 'tradingview') mountOfficialTradingViewWidget();
      else renderChart();
      renderOnChainSection();
      renderFractalSection();
    }
  }

  function getChartColors() {
    if (isLightMode()) {
      return {
        bg: '#ffffff',
        text: '#334155',
        grid: 'rgba(226, 232, 240, 0.9)',
        border: '#cbd5e1',
        subText: '#475569'
      };
    }
    return {
      bg: '#0b0f19',
      text: '#94a3b8',
      grid: 'rgba(31, 41, 61, 0.55)',
      border: '#1f293d',
      subText: '#cbd5e1'
    };
  }

  const state = {
    chartMode: 'quant', // 'quant' | 'tradingview'
    tvSymbol: 'BINANCE:BTCUSDT',
    tvScriptLoaded: false,
    interval: '1d',
    overlays: {
      targets: true,
      ema: true,
      bb: false,
      ichimoku: false,
      fib: false
    },
    subpane: 'rsi', // 'rsi' | 'macd' | 'none'
    logScale: false,
    activeTool: 'cursor', // 'cursor' | 'hline' | 'trendline' | 'fibdraw'
    pendingPoint: null,
    userDrawings: {
      hlines: [],
      trendlines: [],
      fibs: []
    },
    selectedFractalIdx: 0,
    marketData: null,
    analysis: null,
    chart: null,
    candleSeries: null,
    subChart: null,
    resizeObserver: null,
    ws: null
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

    const tfLabels = { '15m': '15M 초단타', '1h': '1H 단타/스캘핑', '4h': '4H 단기 스윙', '1d': '1D 일봉 스윙', '1w': '1W 주봉 거시' };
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

  function updateOhlcvHud(c) {
    const hud = document.getElementById('hud-ohlcv');
    if (!hud || !c) return;
    const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
    const cls = c.close >= c.open ? 'text-emerald-400' : 'text-rose-400';
    hud.innerHTML = `
      O <span class="${cls}">${fmtUsd(c.open, 1)}</span>
      H <span class="${cls}">${fmtUsd(c.high, 1)}</span>
      L <span class="${cls}">${fmtUsd(c.low, 1)}</span>
      C <span class="${cls} font-extrabold">${fmtUsd(c.close, 1)}</span>
      <span class="${cls}">(${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)</span>
    `;
  }

  function updateDrawHint() {
    const pill = document.getElementById('draw-hint-pill');
    if (!pill) return;
    if (state.activeTool === 'cursor') {
      pill.classList.add('hidden');
      return;
    }
    const msgs = {
      hline: '수평선 모드: 차트에서 원하는 가격 위치를 클릭하세요',
      trendline: state.pendingPoint
        ? '추세선 모드: 두 번째 지점을 클릭해 추세선을 완성하세요'
        : '추세선 모드: 시작 지점을 클릭하세요',
      fibdraw: state.pendingPoint
        ? '피보나치 모드: 두 번째 가격 지점(고점/저점)을 클릭하세요'
        : '피보나치 모드: 첫 번째 가격 지점(고점/저점)을 클릭하세요'
    };
    pill.textContent = msgs[state.activeTool] || '';
    pill.classList.remove('hidden');
  }

  function applyUserDrawings(chart, candleSeries) {
    // 1. User Horizontal Lines
    state.userDrawings.hlines.forEach((p, idx) => {
      candleSeries.createPriceLine({
        price: p,
        color: '#38bdf8',
        lineWidth: 1.5,
        lineStyle: window.LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: `수평선 #${idx + 1}`
      });
    });

    // 2. User Trendlines
    state.userDrawings.trendlines.forEach((tl) => {
      const pts = [tl.p1, tl.p2].sort((a, b) => a.time - b.time);
      if (pts[0].time === pts[1].time) return;
      const line = chart.addLineSeries({
        color: '#facc15',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false
      });
      line.setData([
        { time: pts[0].time, value: pts[0].price },
        { time: pts[1].time, value: pts[1].price }
      ]);
    });

    // 3. User Custom Fibonacci Retracements
    const fibRatios = [
      { r: 0, label: '0%', color: '#94a3b8' },
      { r: 0.236, label: '23.6%', color: '#38bdf8' },
      { r: 0.382, label: '38.2%', color: '#10b981' },
      { r: 0.5, label: '50.0%', color: '#facc15' },
      { r: 0.618, label: '61.8%', color: '#f97316' },
      { r: 0.786, label: '78.6%', color: '#fb7185' },
      { r: 1, label: '100%', color: '#94a3b8' }
    ];
    state.userDrawings.fibs.forEach((fb) => {
      const hi = Math.max(fb.p1, fb.p2);
      const lo = Math.min(fb.p1, fb.p2);
      const diff = hi - lo;
      if (diff <= 0) return;
      fibRatios.forEach((fr) => {
        candleSeries.createPriceLine({
          price: hi - diff * fr.r,
          color: fr.color,
          lineWidth: 1,
          lineStyle: window.LightweightCharts.LineStyle.Dashed,
          axisLabelVisible: true,
          title: `작도 Fib ${fr.label}`
        });
      });
    });
  }

  function renderSubPane(candles, a) {
    const subWrap = document.getElementById('tv-subchart-container');
    const liveValEl = document.getElementById('subpane-live-val');
    if (state.subChart) {
      state.subChart.remove();
      state.subChart = null;
    }
    if (!subWrap) return;
    if (state.subpane === 'none') {
      subWrap.classList.add('hidden');
      if (liveValEl) liveValEl.textContent = '숨김';
      return;
    }
    subWrap.classList.remove('hidden');

    const cCol = getChartColors();
    const subChart = window.LightweightCharts.createChart(subWrap, {
      width: subWrap.clientWidth,
      height: subWrap.clientHeight || 135,
      layout: {
        background: { type: 'solid', color: cCol.bg },
        textColor: cCol.text,
        fontFamily: 'JetBrains Mono, Pretendard, sans-serif'
      },
      grid: {
        vertLines: { color: cCol.grid },
        horzLines: { color: cCol.grid }
      },
      rightPriceScale: { borderColor: cCol.border },
      timeScale: { borderColor: cCol.border, visible: true, timeVisible: state.interval === '15m' || state.interval === '1h' || state.interval === '4h' }
    });
    state.subChart = subChart;

    if (state.subpane === 'rsi') {
      const rsiSeries = subChart.addLineSeries({ color: '#a855f7', lineWidth: 2, priceLineVisible: false });
      const pts = [];
      for (let i = 0; i < candles.length; i++) {
        if (a.series.rsi[i] !== null) pts.push({ time: candles[i].time, value: a.series.rsi[i] });
      }
      rsiSeries.setData(pts);
      rsiSeries.createPriceLine({ price: 70, color: 'rgba(244,63,94,0.65)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '과매수 70' });
      rsiSeries.createPriceLine({ price: 30, color: 'rgba(16,185,129,0.65)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '과매도 30' });
      const lastRsi = pts[pts.length - 1]?.value;
      if (liveValEl) liveValEl.textContent = lastRsi !== undefined ? `RSI(14) ${lastRsi.toFixed(1)}` : '--';
    } else if (state.subpane === 'macd') {
      const histSeries = subChart.addHistogramSeries({ priceLineVisible: false });
      const macdSeries = subChart.addLineSeries({ color: '#06b6d4', lineWidth: 1.8, priceLineVisible: false, lastValueVisible: false });
      const sigSeries = subChart.addLineSeries({ color: '#f59e0b', lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false });
      const histPts = [], macdPts = [], sigPts = [];
      for (let i = 0; i < candles.length; i++) {
        if (a.series.macdHist[i] !== null) {
          histPts.push({
            time: candles[i].time,
            value: a.series.macdHist[i],
            color: a.series.macdHist[i] >= 0 ? 'rgba(16,185,129,0.55)' : 'rgba(244,63,94,0.55)'
          });
        }
        if (a.series.macdLine[i] !== null) macdPts.push({ time: candles[i].time, value: a.series.macdLine[i] });
        if (a.series.macdSignal[i] !== null) sigPts.push({ time: candles[i].time, value: a.series.macdSignal[i] });
      }
      histSeries.setData(histPts);
      macdSeries.setData(macdPts);
      sigSeries.setData(sigPts);
      const lastM = macdPts[macdPts.length - 1]?.value;
      const lastS = sigPts[sigPts.length - 1]?.value;
      if (liveValEl) liveValEl.textContent = lastM !== undefined ? `MACD ${lastM.toFixed(0)} / Sig ${(lastS || 0).toFixed(0)}` : '--';
    }

    // Two-way timeScale sync between main chart and lower indicator sub-pane
    if (state.chart) {
      let syncing = false;
      state.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range || !state.subChart) return;
        syncing = true;
        state.subChart.timeScale().setVisibleLogicalRange(range);
        syncing = false;
      });
      subChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (syncing || !range || !state.chart) return;
        syncing = true;
        state.chart.timeScale().setVisibleLogicalRange(range);
        syncing = false;
      });
      const mainRange = state.chart.timeScale().getVisibleLogicalRange();
      if (mainRange) subChart.timeScale().setVisibleLogicalRange(mainRange);
    }
  }

  function renderChart() {
    const container = document.getElementById('tv-chart-container');
    if (!container || !window.LightweightCharts || !state.marketData || !state.analysis) return;

    if (state.chart) {
      state.chart.remove();
      state.chart = null;
      state.candleSeries = null;
    }
    if (state.resizeObserver) {
      state.resizeObserver.disconnect();
    }

    const cCol = getChartColors();
    const chart = window.LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: 'solid', color: cCol.bg },
        textColor: cCol.text,
        fontFamily: 'JetBrains Mono, Pretendard, sans-serif'
      },
      grid: {
        vertLines: { color: cCol.grid },
        horzLines: { color: cCol.grid }
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal
      },
      rightPriceScale: {
        borderColor: cCol.border,
        mode: state.logScale
          ? window.LightweightCharts.PriceScaleMode.Logarithmic
          : window.LightweightCharts.PriceScaleMode.Normal
      },
      timeScale: {
        borderColor: cCol.border,
        timeVisible: state.interval === '15m' || state.interval === '1h' || state.interval === '4h'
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
    state.candleSeries = candleSeries;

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

    if (candles.length > 0) updateOhlcvHud(candles[candles.length - 1]);

    // Live Crosshair OHLCV HUD
    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time) {
        if (candles.length > 0) updateOhlcvHud(candles[candles.length - 1]);
        return;
      }
      const bar = param.seriesData.get(candleSeries);
      if (bar) updateOhlcvHud(bar);
    });

    // Interactive Drawing Tool Click Handler
    chart.subscribeClick((param) => {
      if (state.activeTool === 'cursor' || !param || !param.point) return;
      const price = candleSeries.coordinateToPrice(param.point.y);
      if (price === null || isNaN(price)) return;

      if (state.activeTool === 'hline') {
        state.userDrawings.hlines.push(price);
        showToast(`수평 지지/저항선 추가 (${fmtUsd(price)})`);
        renderChart();
        return;
      }

      if (state.activeTool === 'trendline') {
        if (!param.time) {
          showToast('캔들이 있는 영역을 클릭해 주세요.');
          return;
        }
        if (!state.pendingPoint) {
          state.pendingPoint = { time: param.time, price };
          updateDrawHint();
        } else {
          state.userDrawings.trendlines.push({ p1: state.pendingPoint, p2: { time: param.time, price } });
          state.pendingPoint = null;
          showToast('추세선 작도가 완료되었습니다.');
          updateDrawHint();
          renderChart();
        }
        return;
      }

      if (state.activeTool === 'fibdraw') {
        if (!state.pendingPoint) {
          state.pendingPoint = { price };
          updateDrawHint();
        } else {
          state.userDrawings.fibs.push({ p1: state.pendingPoint.price, p2: price });
          state.pendingPoint = null;
          showToast('사용자 피보나치 되돌림 작도가 완료되었습니다.');
          updateDrawHint();
          renderChart();
        }
      }
    });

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

    // Ichimoku Cloud Overlay
    if (state.overlays.ichimoku && a.series.ichimoku) {
      const addIchi = (arr, color, style = 0, width = 1.2) => {
        const s = chart.addLineSeries({ color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false });
        const pts = [];
        for (let i = 0; i < candles.length; i++) {
          if (arr[i] !== null) pts.push({ time: candles[i].time, value: arr[i] });
        }
        s.setData(pts);
      };
      addIchi(a.series.ichimoku.tenkan, '#38bdf8', 0, 1.2);
      addIchi(a.series.ichimoku.kijun, '#fb7185', 0, 1.4);
      addIchi(a.series.ichimoku.spanA, 'rgba(16, 185, 129, 0.65)', 2, 1.2);
      addIchi(a.series.ichimoku.spanB, 'rgba(244, 63, 94, 0.65)', 2, 1.2);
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

    // Apply user custom drawings
    applyUserDrawings(chart, candleSeries);

    chart.timeScale().fitContent();
    renderSubPane(candles, a);

    state.resizeObserver = new ResizeObserver(() => {
      if (state.chart && container.clientWidth > 0) {
        state.chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
      }
      const subWrap = document.getElementById('tv-subchart-container');
      if (state.subChart && subWrap && subWrap.clientWidth > 0) {
        state.subChart.applyOptions({ width: subWrap.clientWidth, height: subWrap.clientHeight });
      }
    });
    state.resizeObserver.observe(container);
  }

  function connectBinanceWebSocket() {
    if (state.ws) {
      try { state.ws.close(); } catch (e) {}
      state.ws = null;
    }
    try {
      const ws = new WebSocket(`wss://stream.binance.com:9443/ws/btcusdt@kline_${state.interval}`);
      state.ws = ws;
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const k = msg.k;
          if (!k || !state.candleSeries) return;
          const bar = {
            time: Math.floor(k.t / 1000),
            open: parseFloat(k.o),
            high: parseFloat(k.h),
            low: parseFloat(k.l),
            close: parseFloat(k.c)
          };
          state.candleSeries.update(bar);
          const usdEl = document.getElementById('hdr-btc-usd');
          if (usdEl) usdEl.textContent = fmtUsd(bar.close, 1);
        } catch (e) {}
      };
    } catch (e) {}
  }

  function mountOfficialTradingViewWidget() {
    const container = document.getElementById('tv-official-container');
    if (!container) return;
    container.innerHTML = '';

    const createWidget = () => {
      if (!window.TradingView) return;
      const tfMap = { '15m': '15', '1h': '60', '4h': '240', '1d': 'D', '1w': 'W' };
      const light = isLightMode();
      new window.TradingView.widget({
        autosize: true,
        symbol: state.tvSymbol,
        interval: tfMap[state.interval] || 'D',
        timezone: 'Asia/Seoul',
        theme: light ? 'light' : 'dark',
        style: '1',
        locale: 'kr',
        toolbar_bg: light ? '#f8fafc' : '#0b0f19',
        enable_publishing: false,
        hide_side_toolbar: false,
        allow_symbol_change: true,
        withdateranges: true,
        details: false,
        studies: ['RSI@tv-basicstudies', 'MACD@tv-basicstudies'],
        container_id: 'tv-official-container'
      });
    };

    if (window.TradingView) {
      createWidget();
    } else if (!state.tvScriptLoaded) {
      state.tvScriptLoaded = true;
      const s = document.createElement('script');
      s.src = 'https://s3.tradingview.com/tv.js';
      s.async = true;
      s.onload = createWidget;
      document.head.appendChild(s);
    }
  }

  function switchChartMode(mode) {
    state.chartMode = mode;
    const quantWrap = document.getElementById('quant-chart-layout');
    const tvWrap = document.getElementById('tv-official-wrap');
    const tfBar = document.getElementById('tf-selector');
    const ovBar = document.getElementById('overlay-controls');
    const tvSymBar = document.getElementById('tv-symbol-bar');

    document.querySelectorAll('#chart-mode-tabs [data-mode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });

    if (mode === 'tradingview') {
      quantWrap?.classList.add('hidden');
      tfBar?.classList.add('hidden');
      ovBar?.classList.add('hidden');
      tvWrap?.classList.remove('hidden');
      tvSymBar?.classList.remove('hidden');
      mountOfficialTradingViewWidget();
    } else {
      tvWrap?.classList.add('hidden');
      tvSymBar?.classList.add('hidden');
      quantWrap?.classList.remove('hidden');
      tfBar?.classList.remove('hidden');
      ovBar?.classList.remove('hidden');
      renderChart();
    }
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

      const svgTxt = isLightMode() ? '#334155' : '#cbd5e1';
      const svgLine = isLightMode() ? '#e2e8f0' : '#1f293d';
      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="${svgLine}" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="${svgLine}"/>
          <text x="4" y="${padT + 4}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${maxV.toFixed(0)} EH</text>
          <text x="4" y="${H - padB}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${minV.toFixed(0)} EH</text>
          <path d="${rawPath}" fill="none" stroke="rgba(148,163,184,0.45)" stroke-width="1.2"/>
          <path d="${ma60Path}" fill="none" stroke="#a855f7" stroke-width="2" stroke-dasharray="4 3"/>
          <path d="${ma30Path}" fill="none" stroke="#10b981" stroke-width="2.4"/>
          <g font-size="10" font-weight="700">
            <rect x="${padL + 6}" y="4" width="10" height="3" fill="#10b981"/>
            <text x="${padL + 20}" y="9" fill="${svgTxt}">30D MA (${hr.ma30EH.toFixed(0)} EH/s)</text>
            <rect x="${padL + 145}" y="4" width="10" height="3" fill="#a855f7"/>
            <text x="${padL + 159}" y="9" fill="${svgTxt}">60D MA (${hr.ma60EH.toFixed(0)} EH/s)</text>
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

      const svgLegMain = isLightMode() ? '#0f172a' : '#f1f5f9';
      const svgLegSub = isLightMode() ? '#334155' : '#cbd5e1';
      const svgGrid = isLightMode() ? '#e2e8f0' : '#1f293d';
      const svgDotBg = isLightMode() ? '#ffffff' : '#0b0f19';

      wrapEl.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-full">
          <!-- Forward projection zone shading -->
          <rect x="${splitX.toFixed(1)}" y="${padT}" width="${(W - padR - splitX).toFixed(1)}" height="${H - padT - padB}" fill="${fwdFill}"/>
          <line x1="${splitX.toFixed(1)}" y1="${padT}" x2="${splitX.toFixed(1)}" y2="${H - padB}" stroke="#94a3b8" stroke-dasharray="4 3"/>
          <line x1="${padL}" y1="${baseY.toFixed(1)}" x2="${W - padR}" y2="${baseY.toFixed(1)}" stroke="${svgGrid}" stroke-dasharray="2 2"/>

          <!-- Y-axis relative index labels -->
          <text x="4" y="${padT + 4}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${maxV.toFixed(0)}</text>
          <text x="4" y="${baseY + 3}" fill="#64748b" font-size="9" font-family="JetBrains Mono">100</text>
          <text x="4" y="${H - padB}" fill="#64748b" font-size="9" font-family="JetBrains Mono">${minV.toFixed(0)}</text>

          <!-- Curves -->
          <path d="${pastMatchPath}" fill="none" stroke="#06b6d4" stroke-width="2" stroke-dasharray="4 3"/>
          <path d="${curPath}" fill="none" stroke="#f7931a" stroke-width="2.8" stroke-linecap="round"/>
          <path d="${fwdPath}" fill="none" stroke="${fwdColor}" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="${splitX.toFixed(1)}" cy="${baseY.toFixed(1)}" r="4.5" fill="#f7931a" stroke="${svgDotBg}" stroke-width="2"/>

          <!-- Labels -->
          <text x="${padL}" y="${H - 6}" fill="#64748b" font-size="10">-24주 전</text>
          <text x="${splitX.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#f7931a" font-size="10" font-weight="800">현재 시점</text>
          <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="${fwdColor}" font-size="10" font-weight="800">+12주 이후 경로</text>

          <!-- Legend -->
          <g font-size="10" font-weight="700">
            <rect x="${padL}" y="5" width="12" height="3" fill="#f7931a"/>
            <text x="${padL + 16}" y="10" fill="${svgLegMain}">현재 BTC 흐름</text>
            <rect x="${padL + 110}" y="5" width="12" height="3" fill="#06b6d4"/>
            <text x="${padL + 126}" y="10" fill="${svgLegSub}">과거 프랙탈 (${active.periodLabel})</text>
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
      if (state.chartMode === 'quant') {
        renderChart();
      }
      connectBinanceWebSocket();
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
    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      const next = isLightMode() ? 'dark' : 'light';
      applyTheme(next, true);
      showToast(next === 'light' ? '라이트 모드로 전환되었습니다.' : '다크 모드로 전환되었습니다.');
    });

    // Chart Mode Tabs (Quant Pro vs Official TradingView)
    document.querySelectorAll('#chart-mode-tabs [data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-mode');
        if (mode !== state.chartMode) switchChartMode(mode);
      });
    });

    // TradingView Symbol Selector (Binance vs Upbit)
    document.querySelectorAll('#tv-symbol-bar [data-tvsym]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-tvsym');
        if (sym === state.tvSymbol) return;
        state.tvSymbol = sym;
        document.querySelectorAll('#tv-symbol-bar [data-tvsym]').forEach((b) => b.classList.toggle('active', b === btn));
        mountOfficialTradingViewWidget();
      });
    });

    // Quant Timeframes
    document.querySelectorAll('#tf-selector [data-tf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tf = btn.getAttribute('data-tf');
        if (tf === state.interval) return;
        state.interval = tf;
        state.pendingPoint = null;
        document.querySelectorAll('#tf-selector [data-tf]').forEach((b) => b.classList.toggle('active', b === btn));
        refreshAll(false);
      });
    });

    // Overlay Toggles
    document.querySelectorAll('#overlay-controls [data-overlay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-overlay');
        state.overlays[key] = !state.overlays[key];
        btn.classList.toggle('active', state.overlays[key]);
        renderChart();
      });
    });

    // Drawing Toolbar
    document.querySelectorAll('#draw-toolbar [data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTool = btn.getAttribute('data-tool');
        state.pendingPoint = null;
        document.querySelectorAll('#draw-toolbar [data-tool]').forEach((b) => b.classList.toggle('active', b === btn));
        updateDrawHint();
      });
    });

    document.getElementById('btn-log-scale')?.addEventListener('click', (e) => {
      state.logScale = !state.logScale;
      e.currentTarget.classList.toggle('active', state.logScale);
      renderChart();
      showToast(state.logScale ? '로그(Log) 스케일 적용됨' : '일반 선형 스케일 적용됨');
    });

    document.getElementById('btn-clear-drawings')?.addEventListener('click', () => {
      state.userDrawings = { hlines: [], trendlines: [], fibs: [] };
      state.pendingPoint = null;
      updateDrawHint();
      renderChart();
      showToast('작도한 모든 선이 삭제되었습니다.');
    });

    // Lower Sub-Pane Switcher (RSI / MACD / Hide)
    document.querySelectorAll('#subpane-tabs [data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.getAttribute('data-sub');
        if (sub === state.subpane) return;
        state.subpane = sub;
        document.querySelectorAll('#subpane-tabs [data-sub]').forEach((b) => b.classList.toggle('active', b === btn));
        if (state.marketData && state.analysis) {
          renderSubPane(state.marketData.activeCandles, state.analysis);
        }
      });
    });

    // Fullscreen Chart Workstation
    document.getElementById('btn-fullscreen-chart')?.addEventListener('click', () => {
      const ws = document.getElementById('chart-workstation');
      if (!ws) return;
      if (!document.fullscreenElement) {
        ws.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    document.getElementById('calc-capital')?.addEventListener('input', renderCalculator);
    document.getElementById('calc-split')?.addEventListener('change', renderCalculator);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch { return 'dark'; } })();
    applyTheme(savedTheme, false);
    bindEvents();
    if (window.lucide) window.lucide.createIcons();
    refreshAll(true);

    // 45초마다 실시간 시세 및 타점 자동 동기화
    setInterval(() => refreshAll(true), 45000);
  });
})();
