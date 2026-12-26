/**
 * TradingView Pro Terminal Controller
 * Multi-chart (1/2/4), Crypto (Live Binance API + Pro Quant Engine) & Stocks (TradingView Official Widget),
 * Unlimited Indicators, Bar Replay, Drawing Tools, Strategy Backtester, Unlimited Alerts, PNG Snapshot.
 */

(function () {
  const LS_WATCHLIST = 'tvpro_watchlist_v1';
  const LS_ALERTS = 'tvpro_alerts_v1';
  const LS_WORKSPACE = 'tvpro_workspace_v1';
  const LS_DRAWINGS = 'tvpro_drawings_v1';
  const LS_GH_TOKEN = 'tvpro_gh_token_v1';
  const LS_GH_AUTOSYNC = 'tvpro_gh_autosync_v1';
  const LS_UPDATED_AT = 'tvpro_updated_at_v1';
  const THEME_KEY = 'btcquant_theme';

  const GH_REPO = 'ittechkjh/staff-one';
  const GH_FILE_PATH = 'data/workspace.json';
  const GH_CONTENTS_API = `https://api.github.com/repos/${GH_REPO}/contents/${GH_FILE_PATH}`;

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
    if (rerender) {
      const count = getVisiblePaneCount();
      for (let i = 0; i < count; i++) renderPane(i);
    }
  }

  function getTvColors() {
    if (isLightMode()) {
      return {
        bg: '#ffffff',
        text: '#334155',
        grid: 'rgba(224, 227, 235, 0.9)',
        border: '#e0e3eb'
      };
    }
    return {
      bg: '#131722',
      text: '#9598a1',
      grid: 'rgba(42, 46, 57, 0.55)',
      border: '#2a2e39'
    };
  }

  const DEFAULT_WATCHLIST = [
    { symbol: 'BTCUSDT', name: 'Bitcoin / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:BTCUSDT' },
    { symbol: 'ETHUSDT', name: 'Ethereum / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:ETHUSDT' },
    { symbol: 'SOLUSDT', name: 'Solana / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:SOLUSDT' },
    { symbol: 'XRPUSDT', name: 'XRP / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:XRPUSDT' },
    { symbol: 'DOGEUSDT', name: 'Dogecoin / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:DOGEUSDT' },
    { symbol: 'SUIUSDT', name: 'Sui / TetherUS', type: 'crypto', tvSymbol: 'BINANCE:SUIUSDT' },
    { symbol: 'NASDAQ:NVDA', name: 'NVIDIA Corp.', type: 'stock', tvSymbol: 'NASDAQ:NVDA' },
    { symbol: 'NASDAQ:AAPL', name: 'Apple Inc.', type: 'stock', tvSymbol: 'NASDAQ:AAPL' },
    { symbol: 'NASDAQ:TSLA', name: 'Tesla Inc.', type: 'stock', tvSymbol: 'NASDAQ:TSLA' },
    { symbol: 'NASDAQ:QQQ', name: 'Invesco QQQ (나스닥100)', type: 'stock', tvSymbol: 'NASDAQ:QQQ' },
    { symbol: 'KRX:005930', name: '삼성전자', type: 'stock', tvSymbol: 'KRX:005930' },
    { symbol: 'KRX:000660', name: 'SK하이닉스', type: 'stock', tvSymbol: 'KRX:000660' },
    { symbol: 'KRX:035420', name: 'NAVER', type: 'stock', tvSymbol: 'KRX:035420' },
    { symbol: 'TVC:GOLD', name: '금 현물 (Gold)', type: 'stock', tvSymbol: 'TVC:GOLD' }
  ];

  const QUICK_SYMBOLS = [
    { symbol: 'BTCUSDT', name: '비트코인', type: 'crypto', tvSymbol: 'BINANCE:BTCUSDT' },
    { symbol: 'ETHUSDT', name: '이더리움', type: 'crypto', tvSymbol: 'BINANCE:ETHUSDT' },
    { symbol: 'SOLUSDT', name: '솔라나', type: 'crypto', tvSymbol: 'BINANCE:SOLUSDT' },
    { symbol: 'BNBUSDT', name: '바이낸스코인', type: 'crypto', tvSymbol: 'BINANCE:BNBUSDT' },
    { symbol: 'PEPEUSDT', name: '페페코인', type: 'crypto', tvSymbol: 'BINANCE:PEPEUSDT' },
    { symbol: 'LINKUSDT', name: '체인링크', type: 'crypto', tvSymbol: 'BINANCE:LINKUSDT' },
    { symbol: 'NASDAQ:NVDA', name: '엔비디아', type: 'stock', tvSymbol: 'NASDAQ:NVDA' },
    { symbol: 'NASDAQ:MSFT', name: '마이크로소프트', type: 'stock', tvSymbol: 'NASDAQ:MSFT' },
    { symbol: 'NASDAQ:AMZN', name: '아마존', type: 'stock', tvSymbol: 'NASDAQ:AMZN' },
    { symbol: 'NASDAQ:PLTR', name: '팔란티어', type: 'stock', tvSymbol: 'NASDAQ:PLTR' },
    { symbol: 'KRX:005930', name: '삼성전자', type: 'stock', tvSymbol: 'KRX:005930' },
    { symbol: 'KRX:005380', name: '현대차', type: 'stock', tvSymbol: 'KRX:005380' }
  ];

  const INDICATOR_DEFS = [
    { id: 'ema9', name: 'EMA 9 (초단기 이평)', group: '오버레이', color: '#38bdf8' },
    { id: 'ema20', name: 'EMA 20 (단기 추세)', group: '오버레이', color: '#f59e0b' },
    { id: 'ema50', name: 'EMA 50 (중기 추세)', group: '오버레이', color: '#06b6d4' },
    { id: 'ema200', name: 'EMA 200 (장기 추세)', group: '오버레이', color: '#a855f7' },
    { id: 'bb', name: '볼린저밴드 (20, 2)', group: '오버레이', color: '#60a5fa' },
    { id: 'supertrend', name: 'SuperTrend (10, 3) BUY/SELL', group: '오버레이 (PRO)', color: '#10b981' },
    { id: 'vwap', name: 'VWAP (거래량 가중 평균가)', group: '오버레이 (PRO)', color: '#f472b6' },
    { id: 'ichimoku', name: '일목균형표 (Ichimoku)', group: '오버레이', color: '#fb7185' },
    { id: 'rsi', name: 'RSI (14) 과매수·과매도', group: '하단 보조지표', color: '#a855f7' },
    { id: 'macd', name: 'MACD (12, 26, 9)', group: '하단 보조지표', color: '#06b6d4' },
    { id: 'stochrsi', name: 'Stochastic RSI (14, 14)', group: '하단 보조지표 (PRO)', color: '#f59e0b' }
  ];

  function createPaneConfig(symbol, name, type, tvSymbol, interval = '1d') {
    return {
      symbol,
      name,
      type,
      tvSymbol,
      interval,
      engine: type === 'crypto' ? 'pro' : 'tradingview',
      chartStyle: 'candle',
      logScale: false,
      indicators: {
        ema9: false,
        ema20: true,
        ema50: true,
        ema200: false,
        bb: false,
        supertrend: false,
        vwap: false,
        ichimoku: false,
        rsi: true,
        macd: false,
        stochrsi: false
      },
      drawings: { hlines: [], vlines: [], trendlines: [], fibs: [], positions: [] },
      candles: [],
      backtestMarkers: [],
      chart: null,
      mainSeries: null,
      subCharts: [],
      resizeObs: null
    };
  }

  const state = {
    layout: '1', // '1' | '2h' | '2v' | '4'
    activePaneIdx: 0,
    activeTool: 'cursor',
    magnet: false,
    pendingPoint: null,
    tvScriptLoaded: false,
    wlFilter: 'all',
    rightTab: 'watchlist',
    drawerOpen: false,
    showBtMarkers: true,
    replay: {
      active: false,
      playing: false,
      cursorIdx: 0,
      timer: null
    },
    tickerMap: {},
    watchlist: loadJson(LS_WATCHLIST, DEFAULT_WATCHLIST),
    alerts: loadJson(LS_ALERTS, []),
    drawingsBySymbol: loadJson(LS_DRAWINGS, {}),
    panes: [
      createPaneConfig('BTCUSDT', 'Bitcoin / TetherUS', 'crypto', 'BINANCE:BTCUSDT', '1d'),
      createPaneConfig('BTCUSDT', 'Bitcoin / TetherUS', 'crypto', 'BINANCE:BTCUSDT', '4h'),
      createPaneConfig('ETHUSDT', 'Ethereum / TetherUS', 'crypto', 'BINANCE:ETHUSDT', '1d'),
      createPaneConfig('NASDAQ:NVDA', 'NVIDIA Corp.', 'stock', 'NASDAQ:NVDA', '1d')
    ]
  };

  function emptyDrawings() {
    return { hlines: [], vlines: [], trendlines: [], fibs: [], positions: [] };
  }

  function loadDrawingsForSymbol(sym) {
    const saved = state.drawingsBySymbol[sym];
    if (!saved) return emptyDrawings();
    return {
      hlines: Array.isArray(saved.hlines) ? [...saved.hlines] : [],
      vlines: Array.isArray(saved.vlines) ? [...saved.vlines] : [],
      trendlines: Array.isArray(saved.trendlines) ? [...saved.trendlines] : [],
      fibs: Array.isArray(saved.fibs) ? [...saved.fibs] : [],
      positions: Array.isArray(saved.positions) ? [...saved.positions] : []
    };
  }

  function saveWorkspaceState(showFeedback = false) {
    // Save drawings per symbol
    state.panes.forEach((p) => {
      if (p.symbol && p.drawings) {
        state.drawingsBySymbol[p.symbol] = p.drawings;
      }
    });
    saveJson(LS_DRAWINGS, state.drawingsBySymbol);

    // Save layout & all 4 panes' configuration (symbol, tf, indicators, style, log, engine)
    const wsPayload = {
      layout: state.layout,
      activePaneIdx: state.activePaneIdx,
      panes: state.panes.map((p) => ({
        symbol: p.symbol,
        name: p.name,
        type: p.type,
        tvSymbol: p.tvSymbol,
        interval: p.interval,
        engine: p.engine,
        chartStyle: p.chartStyle,
        logScale: p.logScale,
        indicators: p.indicators
      }))
    };
    saveJson(LS_WORKSPACE, wsPayload);
    saveJson(LS_WATCHLIST, state.watchlist);
    saveJson(LS_ALERTS, state.alerts);
    try { localStorage.setItem(LS_UPDATED_AT, new Date().toISOString()); } catch {}

    if (showFeedback) {
      toast('✓ 관심종목 · 차트 작도 · 지표 · 레이아웃이 브라우저에 저장되었습니다!');
    }

    // Optional debounced auto-push to GitHub if user enabled auto-sync & saved a token
    const ghToken = (() => { try { return localStorage.getItem(LS_GH_TOKEN) || ''; } catch { return ''; } })();
    const ghAuto = (() => { try { return localStorage.getItem(LS_GH_AUTOSYNC) === '1'; } catch { return false; } })();
    if (ghToken && ghAuto) {
      clearTimeout(window.__ghAutoPushTimer);
      window.__ghAutoPushTimer = setTimeout(() => pushWorkspaceToGitHub(true), 3000);
    }
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const clean = (b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function setGhStatusText(msg, isErr = false) {
    const el = document.getElementById('gh-sync-status');
    if (el) {
      el.textContent = msg;
      el.className = `font-mono-num text-[11px] ${isErr ? 'text-rose-400' : 'text-emerald-400'}`;
    }
  }

  function applyCloudBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') return false;
    if (Array.isArray(bundle.watchlist) && bundle.watchlist.length > 0) {
      state.watchlist = bundle.watchlist;
      saveJson(LS_WATCHLIST, state.watchlist);
    }
    if (Array.isArray(bundle.alerts)) {
      state.alerts = bundle.alerts;
      saveJson(LS_ALERTS, state.alerts);
    }
    if (bundle.drawingsBySymbol && typeof bundle.drawingsBySymbol === 'object') {
      state.drawingsBySymbol = bundle.drawingsBySymbol;
      saveJson(LS_DRAWINGS, state.drawingsBySymbol);
    }
    if (bundle.workspace) {
      saveJson(LS_WORKSPACE, bundle.workspace);
      restoreWorkspaceState();
    }
    if (bundle.updatedAt) {
      try { localStorage.setItem(LS_UPDATED_AT, bundle.updatedAt); } catch {}
    }
    return true;
  }

  async function pullWorkspaceFromGitHub(silent = false) {
    const ghToken = (() => { try { return localStorage.getItem(LS_GH_TOKEN) || ''; } catch { return ''; } })();
    const headers = { Accept: 'application/vnd.github+json' };
    if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

    let bundle = null;
    try {
      // GitHub Contents API reflects commits immediately (no 30s Pages cache delay)
      const resp = await fetch(`${GH_CONTENTS_API}?t=${Date.now()}`, { headers });
      if (resp.ok) {
        const meta = await resp.json();
        if (meta && meta.content) {
          bundle = JSON.parse(base64ToUtf8(meta.content));
        }
      }
    } catch {}

    // Fallback to static GitHub Pages JSON if API rate-limited
    if (!bundle) {
      try {
        const r2 = await fetch(`${GH_FILE_PATH}?t=${Date.now()}`);
        if (r2.ok) bundle = await r2.json();
      } catch {}
    }

    if (!bundle) {
      setGhStatusText('GitHub 파일 조회 실패', true);
      if (!silent) toast('GitHub에서 워크스페이스를 불러오지 못했습니다.');
      return false;
    }

    const localUpdated = (() => { try { return localStorage.getItem(LS_UPDATED_AT) || ''; } catch { return ''; } })();
    const cloudUpdated = bundle.updatedAt || '';

    // On silent startup, only overwrite local if cloud is newer OR local has never been modified
    if (silent && localUpdated && cloudUpdated && new Date(localUpdated) >= new Date(cloudUpdated)) {
      setGhStatusText(`동기화됨 (${cloudUpdated.slice(0, 16).replace('T', ' ')})`);
      return false;
    }

    applyCloudBundle(bundle);
    renderWatchlist();
    renderAlertsList();
    renderMultiChartGrid();
    refreshWatchlistTickers();
    setGhStatusText(`불러오기 완료 (${cloudUpdated.slice(0, 16).replace('T', ' ')})`);
    if (!silent) toast('☁ GitHub 클라우드에서 관심종목·작도·레이아웃을 불러왔습니다!');
    return true;
  }

  async function pushWorkspaceToGitHub(silent = false) {
    const tokenInput = document.getElementById('gh-token-input');
    const token = (tokenInput?.value || (() => { try { return localStorage.getItem(LS_GH_TOKEN) || ''; } catch { return ''; } })()).trim();
    if (!token) {
      setGhStatusText('저장용 GitHub 토큰을 입력해 주세요', true);
      if (!silent) toast('GitHub에 저장하려면 토큰(PAT)을 1회 입력해 주세요.');
      return false;
    }

    try { localStorage.setItem(LS_GH_TOKEN, token); } catch {}
    saveWorkspaceState(false);

    const nowIso = new Date().toISOString();
    const bundle = {
      version: 1,
      updatedAt: nowIso,
      watchlist: state.watchlist,
      alerts: state.alerts,
      drawingsBySymbol: state.drawingsBySymbol,
      workspace: loadJson(LS_WORKSPACE, null)
    };

    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    try {
      setGhStatusText('GitHub 저장 중...');
      // 1. Fetch current file SHA (required by GitHub Contents API for updates)
      let sha = undefined;
      const getResp = await fetch(`${GH_CONTENTS_API}?t=${Date.now()}`, { headers });
      if (getResp.ok) {
        const meta = await getResp.json();
        sha = meta.sha;
      }

      // 2. PUT updated workspace.json to GitHub
      const putResp = await fetch(GH_CONTENTS_API, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: `chore: sync TradingView Pro workspace (${nowIso.slice(0, 16)})`,
          content: utf8ToBase64(JSON.stringify(bundle, null, 2)),
          sha
        })
      });

      if (!putResp.ok) {
        const errData = await putResp.json().catch(() => ({}));
        throw new Error(errData.message || `HTTP ${putResp.status}`);
      }

      try { localStorage.setItem(LS_UPDATED_AT, nowIso); } catch {}
      setGhStatusText(`GitHub 저장 완료 (${nowIso.slice(11, 19)} UTC)`);
      if (!silent) toast('☁ GitHub 클라우드 저장 완료! 이제 모든 PC·모바일에서 동일하게 보입니다.');
      return true;
    } catch (err) {
      setGhStatusText(`저장 실패: ${err.message}`, true);
      if (!silent) toast(`GitHub 저장 실패: ${err.message}`);
      return false;
    }
  }

  function restoreWorkspaceState() {
    const saved = loadJson(LS_WORKSPACE, null);
    if (saved) {
      if (saved.layout) state.layout = saved.layout;
      if (typeof saved.activePaneIdx === 'number') state.activePaneIdx = saved.activePaneIdx;
      if (Array.isArray(saved.panes) && saved.panes.length === 4) {
        state.panes = saved.panes.map((sp) => {
          const base = createPaneConfig(sp.symbol, sp.name, sp.type, sp.tvSymbol, sp.interval || '1d');
          base.engine = sp.engine || base.engine;
          base.chartStyle = sp.chartStyle || 'candle';
          base.logScale = Boolean(sp.logScale);
          if (sp.indicators) base.indicators = { ...base.indicators, ...sp.indicators };
          base.drawings = loadDrawingsForSymbol(base.symbol);
          return base;
        });
      }
    } else {
      state.panes.forEach((p) => {
        p.drawings = loadDrawingsForSymbol(p.symbol);
      });
    }
    document.querySelectorAll('#layout-selector [data-layout]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-layout') === state.layout);
    });
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function toast(msg) {
    const el = document.getElementById('tv-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__tvToastTimer);
    window.__tvToastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function fmtPrice(p) {
    if (p === undefined || p === null || isNaN(p)) return '--';
    const abs = Math.abs(p);
    if (abs >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (abs >= 1) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
    return p.toFixed(6);
  }

  function getActivePane() {
    return state.panes[state.activePaneIdx] || state.panes[0];
  }

  function getVisiblePaneCount() {
    if (state.layout === '1') return 1;
    if (state.layout === '4') return 4;
    return 2;
  }

  async function fetchBinanceKlines(symbol, interval, limit = 300) {
    const resp = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`);
    if (!resp.ok) throw new Error(`Binance HTTP ${resp.status}`);
    const raw = await resp.json();
    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5])
    }));
  }

  async function refreshWatchlistTickers() {
    const cryptoSyms = [...new Set(state.watchlist.filter((w) => w.type === 'crypto').map((w) => w.symbol))];
    if (cryptoSyms.length === 0) return;
    try {
      // Chunk by 40 symbols so even 200+ custom coins update cleanly without hitting URL length limits
      const chunkSize = 40;
      for (let i = 0; i < cryptoSyms.length; i += chunkSize) {
        const chunk = cryptoSyms.slice(i, i + chunkSize);
        const qs = encodeURIComponent(JSON.stringify(chunk));
        const resp = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${qs}`);
        if (resp.ok) {
          const arr = await resp.json();
          arr.forEach((t) => {
            state.tickerMap[t.symbol] = {
              price: parseFloat(t.lastPrice),
              pct: parseFloat(t.priceChangePercent)
            };
          });
        } else {
          // If one invalid custom symbol broke the batch, fall back to individual fetches for this chunk
          await Promise.allSettled(
            chunk.map(async (sym) => {
              const r = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(sym)}`);
              if (!r.ok) return;
              const t = await r.json();
              state.tickerMap[t.symbol] = {
                price: parseFloat(t.lastPrice),
                pct: parseFloat(t.priceChangePercent)
              };
            })
          );
        }
      }
      renderWatchlist();
      checkPriceAlerts();
    } catch {}
  }

  function checkPriceAlerts() {
    let changed = false;
    state.alerts.forEach((al) => {
      if (al.triggered) return;
      const tk = state.tickerMap[al.symbol];
      if (!tk) return;
      const hit = (al.cond === 'above' && tk.price >= al.price) || (al.cond === 'below' && tk.price <= al.price);
      if (hit) {
        al.triggered = true;
        changed = true;
        toast(`🔔 알림 도달! ${al.symbol} ${fmtPrice(tk.price)} (${al.memo || (al.cond === 'above' ? '돌파' : '하락')})`);
      }
    });
    if (changed) {
      saveJson(LS_ALERTS, state.alerts);
      renderAlertsList();
    }
  }

  function syncTopToolbarToActivePane() {
    const p = getActivePane();
    document.getElementById('top-active-symbol').textContent = p.symbol;
    const typeEl = document.getElementById('top-active-type');
    if (typeEl) {
      typeEl.textContent = p.type === 'crypto' ? 'COIN' : 'STOCK';
      typeEl.className = p.type === 'crypto'
        ? 'text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/25 text-[#5b9cf6] font-bold'
        : 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold';
    }

    document.querySelectorAll('#top-tf-bar [data-tf]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tf') === p.interval);
    });

    const styleSel = document.getElementById('sel-chart-style');
    if (styleSel) styleSel.value = p.chartStyle;

    const activeIndCount = Object.values(p.indicators).filter(Boolean).length;
    document.getElementById('top-ind-count').textContent = activeIndCount;

    const engEl = document.getElementById('engine-label');
    if (engEl) engEl.textContent = p.engine === 'pro' ? 'Pro 엔진' : 'TV 위젯';

    document.getElementById('btn-log')?.classList.toggle('active', p.logScale);
    renderWatchlistDetail();
  }

  function renderWatchlistDetail() {
    const p = getActivePane();
    const tk = state.tickerMap[p.symbol];
    document.getElementById('wld-sym').textContent = p.symbol;
    document.getElementById('wld-name').textContent = `${p.name} · ${p.type === 'crypto' ? 'Binance Spot' : 'Global Exchange'}`;
    document.getElementById('wld-price').textContent = tk ? `$${fmtPrice(tk.price)}` : p.type === 'stock' ? 'TradingView 실시간' : '--';
    const chgEl = document.getElementById('wld-chg');
    if (tk) {
      chgEl.textContent = `${tk.pct >= 0 ? '+' : ''}${tk.pct.toFixed(2)}%`;
      chgEl.className = `text-xs font-extrabold ${tk.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
    } else {
      chgEl.textContent = p.type === 'stock' ? '주식 차트' : '--';
      chgEl.className = 'text-xs font-bold text-slate-400';
    }
  }

  function renderWatchlist() {
    const container = document.getElementById('watchlist-rows');
    if (!container) return;
    const activePane = getActivePane();
    const list = state.watchlist.filter((w) => state.wlFilter === 'all' || w.type === state.wlFilter);

    container.innerHTML = list
      .map((w) => {
        const tk = state.tickerMap[w.symbol];
        const isAct = activePane.symbol === w.symbol;
        const pct = tk ? tk.pct : null;
        return `
        <div class="tv-wl-row group ${isAct ? 'active' : ''}" data-wlsym="${w.symbol}">
          <div class="min-w-0 pr-2">
            <div class="flex items-center gap-1.5">
              <span class="font-mono-num text-xs font-extrabold text-white truncate">${w.symbol.replace('NASDAQ:', '').replace('KRX:', '').replace('TVC:', '')}</span>
              <span class="text-[9px] px-1 rounded ${w.type === 'crypto' ? 'bg-blue-500/15 text-blue-400' : 'bg-emerald-500/15 text-emerald-400'} font-bold">${w.type === 'crypto' ? '코인' : '주식'}</span>
            </div>
            <div class="text-[10px] text-[#787b86] truncate">${w.name}</div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <div class="text-right font-mono-num">
              <div class="text-xs font-bold text-[#d1d4dc]">${tk ? fmtPrice(tk.price) : 'TV LIVE'}</div>
              <div class="text-[10px] font-bold ${pct === null ? 'text-slate-500' : pct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}">
                ${pct === null ? '차트 열기' : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`}
              </div>
            </div>
            <button type="button" data-delwl="${w.symbol}" class="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 p-0.5" title="관심종목 삭제">
              <i data-lucide="x" class="w-3 h-3"></i>
            </button>
          </div>
        </div>
      `;
      })
      .join('');

    container.querySelectorAll('[data-wlsym]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-delwl]')) return;
        const sym = row.getAttribute('data-wlsym');
        const item = state.watchlist.find((x) => x.symbol === sym);
        if (item) selectSymbolIntoActivePane(item);
      });
    });

    container.querySelectorAll('[data-delwl]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sym = btn.getAttribute('data-delwl');
        state.watchlist = state.watchlist.filter((x) => x.symbol !== sym);
        saveJson(LS_WATCHLIST, state.watchlist);
        renderWatchlist();
        toast(`${sym} 관심종목에서 제거됨`);
      });
    });

    if (window.lucide) window.lucide.createIcons();
    renderWatchlistDetail();
  }

  function renderAlertsList() {
    const listEl = document.getElementById('alerts-list');
    const cntEl = document.getElementById('rtab-alert-cnt');
    if (cntEl) cntEl.textContent = `(${state.alerts.length})`;
    if (!listEl) return;

    if (state.alerts.length === 0) {
      listEl.innerHTML = `<div class="p-4 text-center text-xs text-[#787b86]">등록된 가격 알림이 없습니다.<br>무제한으로 알림을 추가해 보세요!</div>`;
      return;
    }

    listEl.innerHTML = state.alerts
      .map(
        (al, idx) => `
      <div class="p-2.5 rounded-lg bg-[#131722] border ${al.triggered ? 'border-emerald-500/60' : 'border-[#2a2e39]'} text-xs">
        <div class="flex items-center justify-between mb-1">
          <span class="font-mono-num font-extrabold text-white">${al.symbol}</span>
          <button type="button" data-delalert="${idx}" class="text-slate-500 hover:text-rose-400"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
        </div>
        <div class="font-mono-num text-[11px] ${al.cond === 'above' ? 'text-emerald-400' : 'text-rose-400'} font-bold">
          ${al.cond === 'above' ? '↑ 이상 돌파' : '↓ 이하 하락'} $${fmtPrice(al.price)}
        </div>
        ${al.memo ? `<div class="text-[10px] text-slate-400 mt-0.5">${al.memo}</div>` : ''}
        <div class="text-[10px] mt-1 font-bold ${al.triggered ? 'text-emerald-400' : 'text-amber-400'}">
          ${al.triggered ? '✓ 알림 도달 완료' : '● 실시간 감시 중'}
        </div>
      </div>
    `
      )
      .join('');

    listEl.querySelectorAll('[data-delalert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-delalert'), 10);
        state.alerts.splice(idx, 1);
        saveJson(LS_ALERTS, state.alerts);
        renderAlertsList();
      });
    });
    if (window.lucide) window.lucide.createIcons();
  }

  function loadTvScript(callback) {
    if (window.TradingView) {
      callback();
      return;
    }
    if (!state.tvScriptLoaded) {
      state.tvScriptLoaded = true;
      const s = document.createElement('script');
      s.src = 'https://s3.tradingview.com/tv.js';
      s.async = true;
      s.onload = () => callback();
      document.head.appendChild(s);
    } else {
      const wait = setInterval(() => {
        if (window.TradingView) {
          clearInterval(wait);
          callback();
        }
      }, 150);
    }
  }

  function destroyPaneCharts(pane) {
    if (pane.chart) {
      try { pane.chart.remove(); } catch {}
      pane.chart = null;
      pane.mainSeries = null;
    }
    if (Array.isArray(pane.subCharts)) {
      pane.subCharts.forEach((sc) => { try { sc.remove(); } catch {} });
      pane.subCharts = [];
    }
    if (pane.resizeObs) {
      pane.resizeObs.disconnect();
      pane.resizeObs = null;
    }
  }

  async function renderPane(paneIdx) {
    const pane = state.panes[paneIdx];
    const hostEl = document.getElementById(`pane-host-${paneIdx}`);
    if (!hostEl || !pane) return;

    destroyPaneCharts(pane);
    hostEl.innerHTML = '';

    // Official TradingView Widget Mode (for Stocks/Indices or when user toggles Crypto to TV widget)
    if (pane.engine === 'tradingview' || pane.type === 'stock') {
      const wid = `tv-widget-pane-${paneIdx}-${Date.now()}`;
      hostEl.innerHTML = `<div id="${wid}" class="w-full h-full"></div>`;
      const tfMap = { '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1d': 'D', '1w': 'W' };
      loadTvScript(() => {
        if (!document.getElementById(wid) || !window.TradingView) return;
        const light = isLightMode();
        new window.TradingView.widget({
          autosize: true,
          symbol: pane.tvSymbol,
          interval: tfMap[pane.interval] || 'D',
          timezone: 'Asia/Seoul',
          theme: light ? 'light' : 'dark',
          style: pane.chartStyle === 'heikin' ? '8' : pane.chartStyle === 'line' ? '2' : pane.chartStyle === 'area' ? '3' : '1',
          locale: 'kr',
          toolbar_bg: light ? '#f8fafc' : '#1e222d',
          enable_publishing: false,
          hide_side_toolbar: state.layout === '4',
          allow_symbol_change: true,
          studies: ['RSI@tv-basicstudies'],
          container_id: wid
        });
      });
      return;
    }

    // Pro Custom Engine Mode (Binance Live Crypto + Unlimited Indicators + Drawings + Replay + Backtest)
    if (!pane.candles || pane.candles.length === 0) {
      hostEl.innerHTML = `<div class="w-full h-full flex items-center justify-center text-xs text-slate-400">실시간 ${pane.symbol} (${pane.interval}) 캔들 로딩 중...</div>`;
      try {
        pane.candles = await fetchBinanceKlines(pane.symbol, pane.interval, 300);
      } catch (err) {
        hostEl.innerHTML = `<div class="w-full h-full flex items-center justify-center text-xs text-rose-400">${pane.symbol} 바이낸스 시세 로드 실패 (${err.message})</div>`;
        return;
      }
    }

    const activeCandles =
      state.replay.active && paneIdx === state.activePaneIdx
        ? pane.candles.slice(0, Math.max(40, state.replay.cursorIdx))
        : pane.candles;

    const displayCandles = pane.chartStyle === 'heikin' ? window.TVProEngine.heikinAshi(activeCandles) : activeCandles;
    const closes = activeCandles.map((c) => c.close);

    // Determine active lower indicator sub-panes (unlimited!)
    const activeSubs = ['rsi', 'macd', 'stochrsi'].filter((k) => pane.indicators[k]);
    const subHeight = state.layout === '4' ? 75 : 105;

    hostEl.innerHTML = `
      <div class="relative flex-1 min-h-0 w-full">
        <div id="pane-hud-${paneIdx}" class="pointer-events-none absolute top-1.5 left-2 z-10 flex flex-wrap items-center gap-x-2.5 text-[11px] font-mono-num bg-[#131722]/80 px-2 py-0.5 rounded border border-[#2a2e39]/70">
          <span class="font-extrabold text-white">${pane.symbol} · ${pane.interval.toUpperCase()}</span>
          <span id="pane-ohlcv-${paneIdx}" class="text-slate-300">--</span>
        </div>
        <div id="pane-main-${paneIdx}" class="w-full h-full"></div>
      </div>
      ${activeSubs
        .map(
          (sub) => `
        <div class="border-t border-[#2a2e39] relative flex-shrink-0" style="height:${subHeight}px">
          <div class="pointer-events-none absolute top-1 left-2 z-10 text-[10px] font-mono-num font-bold text-slate-400">${sub.toUpperCase()}</div>
          <div id="pane-sub-${paneIdx}-${sub}" class="w-full h-full"></div>
        </div>
      `
        )
        .join('')}
    `;

    const mainEl = document.getElementById(`pane-main-${paneIdx}`);
    const tvCol = getTvColors();
    const chart = window.LightweightCharts.createChart(mainEl, {
      width: mainEl.clientWidth,
      height: mainEl.clientHeight,
      layout: {
        background: { type: 'solid', color: tvCol.bg },
        textColor: tvCol.text,
        fontFamily: 'JetBrains Mono, Pretendard, sans-serif'
      },
      grid: {
        vertLines: { color: tvCol.grid },
        horzLines: { color: tvCol.grid }
      },
      crosshair: { mode: window.LightweightCharts.CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: tvCol.border,
        mode: pane.logScale
          ? window.LightweightCharts.PriceScaleMode.Logarithmic
          : window.LightweightCharts.PriceScaleMode.Normal
      },
      timeScale: {
        borderColor: tvCol.border,
        timeVisible: ['1m', '5m', '15m', '1h', '4h'].includes(pane.interval)
      }
    });
    pane.chart = chart;

    let mainSeries;
    if (pane.chartStyle === 'line') {
      mainSeries = chart.addLineSeries({ color: '#2962ff', lineWidth: 2 });
      mainSeries.setData(displayCandles.map((c) => ({ time: c.time, value: c.close })));
    } else if (pane.chartStyle === 'area') {
      mainSeries = chart.addAreaSeries({
        lineColor: '#2962ff',
        topColor: 'rgba(41, 98, 255, 0.35)',
        bottomColor: 'rgba(41, 98, 255, 0.02)',
        lineWidth: 2
      });
      mainSeries.setData(displayCandles.map((c) => ({ time: c.time, value: c.close })));
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#089981',
        downColor: '#f23645',
        borderVisible: false,
        wickUpColor: '#089981',
        wickDownColor: '#f23645'
      });
      mainSeries.setData(displayCandles.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    }
    pane.mainSeries = mainSeries;

    // Volume
    const volS = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '' });
    volS.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    volS.setData(
      activeCandles.map((c) => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(8, 153, 129, 0.25)' : 'rgba(242, 54, 69, 0.25)'
      }))
    );

    const ind = window.BTCIndicators;
    const addLineOverlay = (arr, color, width = 1.5, style = 0) => {
      const s = chart.addLineSeries({ color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false });
      const pts = [];
      for (let i = 0; i < activeCandles.length; i++) {
        if (arr[i] !== null && arr[i] !== undefined) pts.push({ time: activeCandles[i].time, value: arr[i] });
      }
      s.setData(pts);
    };

    // Unlimited Overlay Indicators
    if (pane.indicators.ema9) addLineOverlay(ind.ema(closes, 9), '#38bdf8', 1.3);
    if (pane.indicators.ema20) addLineOverlay(ind.ema(closes, 20), '#f59e0b', 1.5);
    if (pane.indicators.ema50) addLineOverlay(ind.ema(closes, 50), '#06b6d4', 1.5);
    if (pane.indicators.ema200) addLineOverlay(ind.ema(closes, 200), '#a855f7', 2.0);
    if (pane.indicators.bb) {
      const bb = ind.bollingerBands(closes, 20, 2);
      addLineOverlay(bb.upper, 'rgba(96, 165, 250, 0.75)', 1, 2);
      addLineOverlay(bb.lower, 'rgba(96, 165, 250, 0.75)', 1, 2);
    }
    if (pane.indicators.vwap) {
      addLineOverlay(window.TVProEngine.vwap(activeCandles), '#f472b6', 1.6);
    }
    if (pane.indicators.ichimoku) {
      // Inline simple Ichimoku from activeCandles
      const conv = (idx, p) => {
        if (idx < p - 1) return null;
        let hi = -Infinity, lo = Infinity;
        for (let j = idx - p + 1; j <= idx; j++) {
          if (activeCandles[j].high > hi) hi = activeCandles[j].high;
          if (activeCandles[j].low < lo) lo = activeCandles[j].low;
        }
        return (hi + lo) / 2;
      };
      const tArr = activeCandles.map((_, i) => conv(i, 9));
      const kArr = activeCandles.map((_, i) => conv(i, 26));
      addLineOverlay(tArr, '#38bdf8', 1.2);
      addLineOverlay(kArr, '#fb7185', 1.3);
    }

    // SuperTrend + Backtest Markers
    const allMarkers = [];
    if (pane.indicators.supertrend) {
      const st = window.TVProEngine.superTrend(activeCandles, 10, 3);
      addLineOverlay(st.line, '#10b981', 1.8);
      st.signals.forEach((sg) => {
        allMarkers.push({
          time: sg.time,
          position: sg.type === 'BUY' ? 'belowBar' : 'aboveBar',
          color: sg.type === 'BUY' ? '#089981' : '#f23645',
          shape: sg.type === 'BUY' ? 'arrowUp' : 'arrowDown',
          text: `ST ${sg.type}`
        });
      });
    }
    if (state.showBtMarkers && pane.backtestMarkers.length > 0 && !state.replay.active) {
      allMarkers.push(...pane.backtestMarkers);
    }
    if (allMarkers.length > 0 && mainSeries.setMarkers) {
      allMarkers.sort((a, b) => a.time - b.time);
      mainSeries.setMarkers(allMarkers);
    }

    // Apply User Drawings
    pane.drawings.hlines.forEach((pr, idx) => {
      mainSeries.createPriceLine({ price: pr, color: '#38bdf8', lineWidth: 1.5, axisLabelVisible: true, title: `H-Line ${idx + 1}` });
    });
    pane.drawings.trendlines.forEach((tl) => {
      const pts = [tl.p1, tl.p2].sort((a, b) => a.time - b.time);
      if (pts[0].time === pts[1].time) return;
      const ls = chart.addLineSeries({ color: '#facc15', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
      ls.setData([{ time: pts[0].time, value: pts[0].price }, { time: pts[1].time, value: pts[1].price }]);
    });
    pane.drawings.fibs.forEach((fb) => {
      const hi = Math.max(fb.p1, fb.p2);
      const lo = Math.min(fb.p1, fb.p2);
      [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((r) => {
        mainSeries.createPriceLine({
          price: hi - (hi - lo) * r,
          color: r === 0.618 ? '#f97316' : r === 0.382 ? '#10b981' : '#64748b',
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: `Fib ${(r * 100).toFixed(1)}%`
        });
      });
    });
    pane.drawings.positions.forEach((pos) => {
      const isLong = pos.side === 'long';
      mainSeries.createPriceLine({ price: pos.entry, color: '#facc15', lineWidth: 1.5, axisLabelVisible: true, title: `${isLong ? 'LONG' : 'SHORT'} 진입` });
      mainSeries.createPriceLine({ price: pos.tp, color: '#089981', lineWidth: 1.5, lineStyle: 2, axisLabelVisible: true, title: `TP (+5% / R:R 1:2)` });
      mainSeries.createPriceLine({ price: pos.sl, color: '#f23645', lineWidth: 1.5, lineStyle: 1, axisLabelVisible: true, title: `SL (-2.5%)` });
    });

    // HUD Update
    const hudEl = document.getElementById(`pane-ohlcv-${paneIdx}`);
    const setHud = (c) => {
      if (!hudEl || !c) return;
      const o = c.open ?? c.value, h = c.high ?? c.value, l = c.low ?? c.value, cl = c.close ?? c.value;
      const cls = cl >= o ? 'text-[#089981]' : 'text-[#f23645]';
      hudEl.innerHTML = `O <span class="${cls}">${fmtPrice(o)}</span> H <span class="${cls}">${fmtPrice(h)}</span> L <span class="${cls}">${fmtPrice(l)}</span> C <span class="${cls} font-bold">${fmtPrice(cl)}</span>`;
    };
    setHud(displayCandles[displayCandles.length - 1]);

    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time) {
        setHud(displayCandles[displayCandles.length - 1]);
        return;
      }
      const bar = param.seriesData.get(mainSeries);
      if (bar) setHud(bar);
    });

    // Drawing Tool Click Handler
    chart.subscribeClick((param) => {
      if (paneIdx !== state.activePaneIdx || state.activeTool === 'cursor' || !param || !param.point) return;
      let price = mainSeries.coordinateToPrice(param.point.y);
      if (price === null || isNaN(price)) return;

      if (state.magnet && param.time) {
        const match = activeCandles.find((c) => c.time === param.time);
        if (match) price = match.close;
      }

      if (state.activeTool === 'hline') {
        pane.drawings.hlines.push(price);
        saveWorkspaceState(false);
        toast(`수평선 추가 및 자동 저장 ($${fmtPrice(price)})`);
        renderPane(paneIdx);
      } else if (state.activeTool === 'vline' && param.time) {
        pane.drawings.vlines.push(param.time);
        saveWorkspaceState(false);
        toast('수직 기준선 추가 및 자동 저장됨');
      } else if (state.activeTool === 'trendline' && param.time) {
        if (!state.pendingPoint) {
          state.pendingPoint = { time: param.time, price };
          toast('추세선: 두 번째 지점을 클릭하세요');
        } else {
          pane.drawings.trendlines.push({ p1: state.pendingPoint, p2: { time: param.time, price } });
          state.pendingPoint = null;
          saveWorkspaceState(false);
          toast('추세선 작도 완료 (자동 저장됨)');
          renderPane(paneIdx);
        }
      } else if (state.activeTool === 'fib') {
        if (!state.pendingPoint) {
          state.pendingPoint = { price };
          toast('피보나치: 두 번째 가격 지점을 클릭하세요');
        } else {
          pane.drawings.fibs.push({ p1: state.pendingPoint.price, p2: price });
          state.pendingPoint = null;
          saveWorkspaceState(false);
          toast('피보나치 되돌림 작도 완료 (자동 저장됨)');
          renderPane(paneIdx);
        }
      } else if (state.activeTool === 'longpos' || state.activeTool === 'shortpos') {
        const isLong = state.activeTool === 'longpos';
        pane.drawings.positions.push({
          side: isLong ? 'long' : 'short',
          entry: price,
          tp: isLong ? price * 1.05 : price * 0.95,
          sl: isLong ? price * 0.975 : price * 1.025
        });
        saveWorkspaceState(false);
        toast(`${isLong ? '롱(LONG)' : '숏(SHORT)'} 포지션 손익비(1:2) 저장됨`);
        renderPane(paneIdx);
      }
    });

    chart.timeScale().fitContent();

    // Render Synchronized Lower Sub-Panes (RSI / MACD / StochRSI)
    activeSubs.forEach((sub) => {
      const subEl = document.getElementById(`pane-sub-${paneIdx}-${sub}`);
      if (!subEl) return;
      const sc = window.LightweightCharts.createChart(subEl, {
        width: subEl.clientWidth,
        height: subEl.clientHeight,
        layout: { background: { type: 'solid', color: tvCol.bg }, textColor: tvCol.text, fontFamily: 'JetBrains Mono, sans-serif' },
        grid: { vertLines: { color: tvCol.grid }, horzLines: { color: tvCol.grid } },
        rightPriceScale: { borderColor: tvCol.border },
        timeScale: { borderColor: tvCol.border, visible: false }
      });
      pane.subCharts.push(sc);

      if (sub === 'rsi') {
        const rArr = ind.rsi(closes, 14);
        const s = sc.addLineSeries({ color: '#a855f7', lineWidth: 1.8, priceLineVisible: false });
        s.setData(activeCandles.map((c, i) => (rArr[i] !== null ? { time: c.time, value: rArr[i] } : null)).filter(Boolean));
        s.createPriceLine({ price: 70, color: 'rgba(242,54,69,0.55)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
        s.createPriceLine({ price: 30, color: 'rgba(8,153,129,0.55)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
      } else if (sub === 'macd') {
        const m = ind.macd(closes, 12, 26, 9);
        const h = sc.addHistogramSeries({ priceLineVisible: false });
        const ml = sc.addLineSeries({ color: '#06b6d4', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
        const sl = sc.addLineSeries({ color: '#f59e0b', lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false });
        h.setData(activeCandles.map((c, i) => (m.histogram[i] !== null ? { time: c.time, value: m.histogram[i], color: m.histogram[i] >= 0 ? 'rgba(8,153,129,0.55)' : 'rgba(242,54,69,0.55)' } : null)).filter(Boolean));
        ml.setData(activeCandles.map((c, i) => (m.macdLine[i] !== null ? { time: c.time, value: m.macdLine[i] } : null)).filter(Boolean));
        sl.setData(activeCandles.map((c, i) => (m.signalLine[i] !== null ? { time: c.time, value: m.signalLine[i] } : null)).filter(Boolean));
      } else if (sub === 'stochrsi') {
        const sr = window.TVProEngine.stochRsi(closes, 14, 14);
        const ks = sc.addLineSeries({ color: '#38bdf8', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
        const ds = sc.addLineSeries({ color: '#f59e0b', lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false });
        ks.setData(activeCandles.map((c, i) => (sr.k[i] !== null ? { time: c.time, value: sr.k[i] } : null)).filter(Boolean));
        ds.setData(activeCandles.map((c, i) => (sr.d[i] !== null ? { time: c.time, value: sr.d[i] } : null)).filter(Boolean));
      }

      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (range) sc.timeScale().setVisibleLogicalRange(range);
      });
      const r = chart.timeScale().getVisibleLogicalRange();
      if (r) sc.timeScale().setVisibleLogicalRange(r);
    });

    pane.resizeObs = new ResizeObserver(() => {
      if (pane.chart && mainEl.clientWidth > 0) {
        pane.chart.applyOptions({ width: mainEl.clientWidth, height: mainEl.clientHeight });
      }
      pane.subCharts.forEach((sc, idx) => {
        const subEl = document.getElementById(`pane-sub-${paneIdx}-${activeSubs[idx]}`);
        if (subEl && subEl.clientWidth > 0) sc.applyOptions({ width: subEl.clientWidth, height: subEl.clientHeight });
      });
    });
    pane.resizeObs.observe(hostEl);
  }

  function renderMultiChartGrid() {
    const grid = document.getElementById('multi-chart-grid');
    if (!grid) return;

    state.panes.forEach(destroyPaneCharts);
    grid.className = `flex-1 min-h-0 chart-grid-${state.layout}`;
    const count = getVisiblePaneCount();
    if (state.activePaneIdx >= count) state.activePaneIdx = 0;

    grid.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const div = document.createElement('div');
      div.className = `chart-pane ${i === state.activePaneIdx ? 'active-pane' : ''}`;
      div.setAttribute('data-pane', i);
      div.innerHTML = `<div id="pane-host-${i}" class="w-full h-full flex flex-col min-h-0"></div>`;
      div.addEventListener('mousedown', () => {
        if (state.activePaneIdx !== i) {
          state.activePaneIdx = i;
          grid.querySelectorAll('.chart-pane').forEach((el, idx) => el.classList.toggle('active-pane', idx === i));
          syncTopToolbarToActivePane();
        }
      });
      grid.appendChild(div);
      renderPane(i);
    }
    syncTopToolbarToActivePane();
  }

  function selectSymbolIntoActivePane(item) {
    const p = getActivePane();
    // Persist current symbol's drawings before switching
    if (p.symbol && p.drawings) state.drawingsBySymbol[p.symbol] = p.drawings;
    p.symbol = item.symbol;
    p.name = item.name;
    p.type = item.type;
    p.tvSymbol = item.tvSymbol;
    p.engine = item.type === 'crypto' ? 'pro' : 'tradingview';
    p.candles = [];
    p.backtestMarkers = [];
    // Restore previously saved drawings for the newly selected symbol!
    p.drawings = loadDrawingsForSymbol(item.symbol);
    if (state.replay.active) stopReplay();
    saveWorkspaceState(false);
    syncTopToolbarToActivePane();
    renderWatchlist();
    renderPane(state.activePaneIdx);
  }

  // Bar Replay Pro Controls
  function startReplay() {
    const p = getActivePane();
    if (p.type !== 'crypto' || p.engine !== 'pro' || p.candles.length < 70) {
      toast('바 리플레이는 Pro 엔진 코인 차트에서 사용할 수 있습니다.');
      return;
    }
    state.replay.active = true;
    state.replay.playing = false;
    state.replay.cursorIdx = Math.max(50, p.candles.length - 60);
    document.getElementById('replay-bar')?.classList.remove('hidden');
    document.getElementById('btn-toggle-replay')?.classList.add('active');
    updateReplayUi();
    renderPane(state.activePaneIdx);
  }

  function stopReplay() {
    clearInterval(state.replay.timer);
    state.replay.active = false;
    state.replay.playing = false;
    document.getElementById('replay-bar')?.classList.add('hidden');
    document.getElementById('btn-toggle-replay')?.classList.remove('active');
    renderPane(state.activePaneIdx);
  }

  function stepReplay() {
    const p = getActivePane();
    if (!state.replay.active) return;
    if (state.replay.cursorIdx >= p.candles.length) {
      clearInterval(state.replay.timer);
      state.replay.playing = false;
      updateReplayUi();
      toast('리플레이가 마지막 최신 캔들에 도달했습니다.');
      return;
    }
    state.replay.cursorIdx += 1;
    updateReplayUi();
    renderPane(state.activePaneIdx);
  }

  function updateReplayUi() {
    const p = getActivePane();
    const prog = document.getElementById('replay-progress');
    if (prog) prog.textContent = `${state.replay.cursorIdx} / ${p.candles.length} 봉`;
    const playBtn = document.getElementById('btn-replay-play');
    if (playBtn) playBtn.innerHTML = state.replay.playing ? `<i data-lucide="pause" class="w-3.5 h-3.5"></i><span>일시정지</span>` : `<i data-lucide="play" class="w-3.5 h-3.5"></i><span>재생</span>`;
    if (window.lucide) window.lucide.createIcons();
  }

  // Strategy Backtester
  function runActiveBacktest() {
    const p = getActivePane();
    if (p.type !== 'crypto' || p.engine !== 'pro' || !p.candles || p.candles.length < 60) {
      toast('전략 백테스터는 Pro 엔진 코인 차트에서 실행할 수 있습니다.');
      return;
    }
    const stratId = document.getElementById('sel-strategy')?.value || 'supertrend';
    const res = window.TVProEngine.runBacktest(p.candles, stratId);
    p.backtestMarkers = res.markers;
    renderPane(state.activePaneIdx);

    // Open drawer automatically
    setDrawerOpen(true);

    const summaryEl = document.getElementById('bt-quick-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `${p.symbol} (${p.interval}) 수익률 <span class="${res.netProfitPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${res.netProfitPct >= 0 ? '+' : ''}${res.netProfitPct}%</span> · 승률 ${res.winRate}%`;
    }

    const metricsEl = document.getElementById('bt-metrics-row');
    if (metricsEl) {
      const box = (k, v, cls = 'text-white') => `
        <div class="p-2.5 rounded-lg bg-[#131722] border border-[#2a2e39]">
          <div class="text-[10px] text-[#787b86] font-bold">${k}</div>
          <div class="font-mono-num text-sm font-black ${cls} mt-0.5">${v}</div>
        </div>`;
      metricsEl.innerHTML =
        box('전략 순수익률', `${res.netProfitPct >= 0 ? '+' : ''}${res.netProfitPct}%`, res.netProfitPct >= 0 ? 'text-emerald-400' : 'text-rose-400') +
        box('단순 보유(B&H)', `${res.buyHoldPct >= 0 ? '+' : ''}${res.buyHoldPct}%`, res.buyHoldPct >= 0 ? 'text-cyan-400' : 'text-slate-400') +
        box('승률 (Win Rate)', `${res.winRate}%`, res.winRate >= 50 ? 'text-emerald-400' : 'text-amber-400') +
        box('최대 낙폭 (MDD)', `-${res.maxDrawdownPct}%`, 'text-rose-400') +
        box('손익팩터 (PF)', `${res.profitFactor}`, 'text-cyan-400') +
        box('총 거래 횟수', `${res.totalTrades}회`, 'text-white');
    }

    const tblEl = document.getElementById('bt-trades-table');
    if (tblEl) {
      if (res.trades.length === 0) {
        tblEl.innerHTML = `<div class="text-slate-400">해당 구간에서 발생한 매매 신호가 없습니다.</div>`;
      } else {
        tblEl.innerHTML = `
          <div class="text-[10px] font-bold text-[#787b86] mb-1">최근 거래 내역 (수수료 0.2% 왕복 반영)</div>
          <div class="grid grid-cols-4 gap-2 px-2 py-1 bg-[#131722] text-[#787b86] font-bold rounded-t">
            <span>진입가</span><span>청산가</span><span>수익률</span><span>상태</span>
          </div>
          ${res.trades
            .map(
              (tr) => `
            <div class="grid grid-cols-4 gap-2 px-2 py-1 border-b border-[#2a2e39]/60">
              <span>$${fmtPrice(tr.entryPrice)}</span>
              <span>$${fmtPrice(tr.exitPrice)}</span>
              <span class="${tr.pct >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">${tr.pct >= 0 ? '+' : ''}${tr.pct}%</span>
              <span class="text-slate-400">${tr.open ? '보유중' : '청산완료'}</span>
            </div>`
            )
            .join('')}
        `;
      }
    }
    toast(`백테스트 완료: 순수익 ${res.netProfitPct >= 0 ? '+' : ''}${res.netProfitPct}% (${res.totalTrades}회 거래)`);
  }

  function setDrawerOpen(open) {
    state.drawerOpen = open;
    const drawer = document.getElementById('bottom-drawer');
    const body = document.getElementById('drawer-body');
    const chev = document.getElementById('drawer-chevron');
    if (drawer) drawer.style.height = open ? '220px' : '34px';
    body?.classList.toggle('hidden', !open);
    if (chev) chev.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)';
  }

  function renderIndicatorModal() {
    const p = getActivePane();
    const listEl = document.getElementById('indicator-checklist');
    if (!listEl) return;
    listEl.innerHTML = INDICATOR_DEFS.map(
      (def) => `
      <label class="flex items-center justify-between p-2.5 rounded-lg bg-[#131722] border border-[#2a2e39] hover:border-[#2962ff] cursor-pointer">
        <div class="flex items-center gap-2.5">
          <span class="w-2.5 h-2.5 rounded-full" style="background:${def.color}"></span>
          <div>
            <div class="text-xs font-extrabold text-white">${def.name}</div>
            <div class="text-[10px] text-[#787b86]">${def.group}</div>
          </div>
        </div>
        <input type="checkbox" data-indtoggle="${def.id}" ${p.indicators[def.id] ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
      </label>
    `
    ).join('');

    listEl.querySelectorAll('[data-indtoggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-indtoggle');
        p.indicators[id] = chk.checked;
        saveWorkspaceState(false);
        syncTopToolbarToActivePane();
        renderPane(state.activePaneIdx);
      });
    });
  }

  function renderQuickSymbolsModal() {
    const grid = document.getElementById('quick-symbol-grid');
    if (!grid) return;
    grid.innerHTML = QUICK_SYMBOLS.map(
      (s, i) => `
      <button type="button" data-qsym="${i}" class="p-2 rounded-lg bg-[#131722] hover:bg-[#2a2e39] border border-[#2a2e39] text-left">
        <div class="font-mono-num text-xs font-extrabold text-white truncate">${s.symbol.replace('NASDAQ:', '').replace('KRX:', '')}</div>
        <div class="text-[10px] text-[#787b86] truncate">${s.name}</div>
      </button>
    `
    ).join('');

    grid.querySelectorAll('[data-qsym]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = QUICK_SYMBOLS[parseInt(btn.getAttribute('data-qsym'), 10)];
        if (!state.watchlist.some((w) => w.symbol === item.symbol)) {
          state.watchlist.unshift(item);
          saveJson(LS_WATCHLIST, state.watchlist);
        }
        selectSymbolIntoActivePane(item);
        refreshWatchlistTickers();
        document.getElementById('modal-symbol')?.classList.add('hidden');
      });
    });
  }

  function bindEvents() {
    // Modal close buttons
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.getAttribute('data-close'))?.classList.add('hidden');
      });
    });

    // Open Symbol Modal
    const openSymModal = () => {
      renderQuickSymbolsModal();
      document.getElementById('modal-symbol')?.classList.remove('hidden');
    };
    document.getElementById('btn-symbol-search')?.addEventListener('click', openSymModal);
    document.getElementById('btn-add-symbol-wl')?.addEventListener('click', openSymModal);

    // Custom Coin/Stock Form
    document.getElementById('form-add-custom-symbol')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const rawType = document.getElementById('custom-sym-type').value;
      const code = document.getElementById('custom-sym-code').value.trim().toUpperCase();
      const customName = document.getElementById('custom-sym-name').value.trim();
      if (!code) return;

      let item;
      if (rawType === 'crypto') {
        const sym = code.endsWith('USDT') ? code : `${code}USDT`;
        item = { symbol: sym, name: customName || `${code} / TetherUS`, type: 'crypto', tvSymbol: `BINANCE:${sym}` };
      } else if (rawType === 'kr_stock') {
        const sym = code.startsWith('KRX:') ? code : `KRX:${code}`;
        item = { symbol: sym, name: customName || `한국주식 ${code}`, type: 'stock', tvSymbol: sym };
      } else {
        const sym = code.includes(':') ? code : `NASDAQ:${code}`;
        item = { symbol: sym, name: customName || `미국주식 ${code}`, type: 'stock', tvSymbol: sym };
      }

      if (!state.watchlist.some((w) => w.symbol === item.symbol)) {
        state.watchlist.unshift(item);
        saveJson(LS_WATCHLIST, state.watchlist);
      }
      selectSymbolIntoActivePane(item);
      refreshWatchlistTickers();
      e.target.reset();
      document.getElementById('modal-symbol')?.classList.add('hidden');
      toast(`${item.symbol} 추가 및 차트 열기 완료!`);
    });

    // Timeframe Bar
    document.querySelectorAll('#top-tf-bar [data-tf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = getActivePane();
        p.interval = btn.getAttribute('data-tf');
        p.candles = [];
        p.backtestMarkers = [];
        if (state.replay.active) stopReplay();
        saveWorkspaceState(false);
        syncTopToolbarToActivePane();
        renderPane(state.activePaneIdx);
      });
    });

    // Chart Style
    document.getElementById('sel-chart-style')?.addEventListener('change', (e) => {
      const p = getActivePane();
      p.chartStyle = e.target.value;
      saveWorkspaceState(false);
      renderPane(state.activePaneIdx);
    });

    // Indicators Modal
    document.getElementById('btn-open-indicators')?.addEventListener('click', () => {
      renderIndicatorModal();
      document.getElementById('modal-indicators')?.classList.remove('hidden');
    });

    // Layout Selector (1 / 2H / 2V / 4)
    document.querySelectorAll('#layout-selector [data-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.layout = btn.getAttribute('data-layout');
        document.querySelectorAll('#layout-selector [data-layout]').forEach((b) => b.classList.toggle('active', b === btn));
        saveWorkspaceState(false);
        renderMultiChartGrid();
        toast(`멀티 차트 레이아웃 변경 및 저장됨 (${state.layout.toUpperCase()})`);
      });
    });

    // Engine Toggle (for Crypto: Pro Quant <-> Official TradingView Widget)
    document.getElementById('btn-toggle-engine')?.addEventListener('click', () => {
      const p = getActivePane();
      if (p.type !== 'crypto') {
        toast('주식 종목은 TradingView 공식 차트 엔진을 사용합니다.');
        return;
      }
      p.engine = p.engine === 'pro' ? 'tradingview' : 'pro';
      saveWorkspaceState(false);
      syncTopToolbarToActivePane();
      renderPane(state.activePaneIdx);
      toast(p.engine === 'pro' ? 'Pro 퀀트 엔진(무제한 지표·리플레이·백테스트) 활성화' : 'TradingView 공식 위젯 엔진 활성화');
    });

    // Left Drawing Toolbar
    document.querySelectorAll('#left-draw-bar [data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTool = btn.getAttribute('data-tool');
        state.pendingPoint = null;
        document.querySelectorAll('#left-draw-bar [data-tool]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('btn-magnet')?.addEventListener('click', (e) => {
      state.magnet = !state.magnet;
      e.currentTarget.classList.toggle('active', state.magnet);
      toast(state.magnet ? '자석 모드(종가 스냅) ON' : '자석 모드 OFF');
    });

    document.getElementById('btn-log')?.addEventListener('click', () => {
      const p = getActivePane();
      p.logScale = !p.logScale;
      saveWorkspaceState(false);
      syncTopToolbarToActivePane();
      renderPane(state.activePaneIdx);
    });

    document.getElementById('btn-clear-draw')?.addEventListener('click', () => {
      const p = getActivePane();
      p.drawings = emptyDrawings();
      state.drawingsBySymbol[p.symbol] = emptyDrawings();
      state.pendingPoint = null;
      saveWorkspaceState(false);
      renderPane(state.activePaneIdx);
      toast('현재 종목의 모든 작도가 삭제 및 저장되었습니다.');
    });

    // Bar Replay
    document.getElementById('btn-toggle-replay')?.addEventListener('click', () => {
      if (state.replay.active) stopReplay();
      else startReplay();
    });
    document.getElementById('btn-replay-step')?.addEventListener('click', stepReplay);
    document.getElementById('btn-replay-exit')?.addEventListener('click', stopReplay);
    document.getElementById('btn-replay-play')?.addEventListener('click', () => {
      if (!state.replay.active) return;
      if (state.replay.playing) {
        clearInterval(state.replay.timer);
        state.replay.playing = false;
      } else {
        state.replay.playing = true;
        const ms = parseInt(document.getElementById('sel-replay-speed')?.value || '380', 10);
        state.replay.timer = setInterval(stepReplay, ms);
      }
      updateReplayUi();
    });

    // Strategy Backtester Drawer
    document.getElementById('btn-toggle-drawer')?.addEventListener('click', () => setDrawerOpen(!state.drawerOpen));
    document.getElementById('btn-run-backtest')?.addEventListener('click', runActiveBacktest);
    document.getElementById('chk-bt-markers')?.addEventListener('change', (e) => {
      state.showBtMarkers = e.target.checked;
      renderPane(state.activePaneIdx);
    });

    // Right Sidebar Tabs & Filters
    document.querySelectorAll('[data-rtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-rtab');
        state.rightTab = tab;
        document.querySelectorAll('[data-rtab]').forEach((b) => {
          const active = b.getAttribute('data-rtab') === tab;
          b.className = `flex-1 text-xs ${active ? 'font-extrabold text-white border-[#2962ff]' : 'font-bold text-[#787b86] hover:text-white border-transparent'} border-b-2`;
        });
        document.getElementById('panel-watchlist')?.classList.toggle('hidden', tab !== 'watchlist');
        document.getElementById('panel-alerts')?.classList.toggle('hidden', tab !== 'alerts');
      });
    });

    document.querySelectorAll('#wl-filter-tabs [data-wlf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.wlFilter = btn.getAttribute('data-wlf');
        document.querySelectorAll('#wl-filter-tabs [data-wlf]').forEach((b) => {
          const act = b === btn;
          b.className = act
            ? 'px-2 py-1 rounded text-[11px] font-bold bg-[#2962ff]/20 text-[#5b9cf6]'
            : 'px-2 py-1 rounded text-[11px] font-bold text-slate-400 hover:text-white';
        });
        renderWatchlist();
      });
    });

    // Unlimited Alerts Modal
    const openAlertModal = () => {
      const p = getActivePane();
      const sym = p.type === 'crypto' ? p.symbol : 'BTCUSDT';
      document.getElementById('alert-symbol').value = sym;
      const tk = state.tickerMap[sym];
      if (tk) document.getElementById('alert-price').value = Math.round(tk.price * 1.02);
      document.getElementById('modal-alert')?.classList.remove('hidden');
    };
    document.getElementById('btn-open-alert')?.addEventListener('click', openAlertModal);
    document.getElementById('btn-add-alert-panel')?.addEventListener('click', openAlertModal);

    document.getElementById('form-add-alert')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const symbol = document.getElementById('alert-symbol').value;
      const cond = document.getElementById('alert-cond').value;
      const price = parseFloat(document.getElementById('alert-price').value);
      const memo = document.getElementById('alert-memo').value.trim();
      if (!price || isNaN(price)) return;
      state.alerts.unshift({ symbol, cond, price, memo, triggered: false });
      saveJson(LS_ALERTS, state.alerts);
      renderAlertsList();
      document.getElementById('modal-alert')?.classList.add('hidden');
      toast(`${symbol} $${fmtPrice(price)} 알림 등록 완료!`);
    });

    // GitHub Cloud Sync Modal & Buttons
    document.getElementById('btn-github-sync')?.addEventListener('click', () => {
      const tokEl = document.getElementById('gh-token-input');
      const autoEl = document.getElementById('chk-gh-autosync');
      try {
        if (tokEl) tokEl.value = localStorage.getItem(LS_GH_TOKEN) || '';
        if (autoEl) autoEl.checked = localStorage.getItem(LS_GH_AUTOSYNC) === '1';
      } catch {}
      document.getElementById('modal-gh-sync')?.classList.remove('hidden');
    });

    document.getElementById('gh-token-input')?.addEventListener('change', (e) => {
      try { localStorage.setItem(LS_GH_TOKEN, e.target.value.trim()); } catch {}
    });

    document.getElementById('chk-gh-autosync')?.addEventListener('change', (e) => {
      try { localStorage.setItem(LS_GH_AUTOSYNC, e.target.checked ? '1' : '0'); } catch {}
      toast(e.target.checked ? 'GitHub 자동 클라우드 저장 켜짐' : 'GitHub 자동 클라우드 저장 꺼짐');
    });

    document.getElementById('btn-gh-pull')?.addEventListener('click', () => pullWorkspaceFromGitHub(false));
    document.getElementById('btn-gh-push')?.addEventListener('click', () => pushWorkspaceToGitHub(false));

    // Manual Save, Export JSON Backup & Import JSON Restore
    document.getElementById('btn-save-workspace')?.addEventListener('click', () => {
      saveWorkspaceState(true);
    });

    document.getElementById('btn-export-backup')?.addEventListener('click', () => {
      saveWorkspaceState(false);
      const bundle = {
        exportedAt: new Date().toISOString(),
        watchlist: state.watchlist,
        alerts: state.alerts,
        drawingsBySymbol: state.drawingsBySymbol,
        workspace: loadJson(LS_WORKSPACE, null)
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tvpro_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('관심종목 · 작도 · 레이아웃 백업 파일(JSON)이 저장되었습니다!');
    });

    const importInput = document.getElementById('input-import-backup');
    document.getElementById('btn-import-backup')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (Array.isArray(parsed.watchlist)) {
            state.watchlist = parsed.watchlist;
            saveJson(LS_WATCHLIST, state.watchlist);
          }
          if (Array.isArray(parsed.alerts)) {
            state.alerts = parsed.alerts;
            saveJson(LS_ALERTS, state.alerts);
          }
          if (parsed.drawingsBySymbol && typeof parsed.drawingsBySymbol === 'object') {
            state.drawingsBySymbol = parsed.drawingsBySymbol;
            saveJson(LS_DRAWINGS, state.drawingsBySymbol);
          }
          if (parsed.workspace) {
            saveJson(LS_WORKSPACE, parsed.workspace);
            restoreWorkspaceState();
          }
          renderWatchlist();
          renderAlertsList();
          renderMultiChartGrid();
          refreshWatchlistTickers();
          toast('✓ 백업 파일에서 관심종목·작도·레이아웃을 복원했습니다!');
        } catch {
          toast('올바른 백업 JSON 파일이 아닙니다.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Theme Toggle (Dark / Light)
    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      const next = isLightMode() ? 'dark' : 'light';
      applyTheme(next, true);
      toast(next === 'light' ? '라이트 모드로 전환되었습니다.' : '다크 모드로 전환되었습니다.');
    });

    // PNG Snapshot
    document.getElementById('btn-snapshot')?.addEventListener('click', () => {
      const p = getActivePane();
      if (!p.chart || !p.chart.takeScreenshot) {
        toast('스냅샷은 Pro 엔진 차트에서 바로 저장할 수 있습니다.');
        return;
      }
      const canvas = p.chart.takeScreenshot();
      const a = document.createElement('a');
      a.download = `${p.symbol}_${p.interval}_snapshot.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('차트 PNG 스냅샷이 다운로드되었습니다.');
    });

    // Fullscreen & Mobile Watchlist
    document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });
    document.getElementById('btn-mobile-wl')?.addEventListener('click', () => {
      document.getElementById('right-sidebar')?.classList.toggle('mobile-open');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch { return 'dark'; } })();
    applyTheme(savedTheme, false);
    restoreWorkspaceState();
    bindEvents();
    renderWatchlist();
    renderAlertsList();
    renderMultiChartGrid();
    refreshWatchlistTickers();
    pullWorkspaceFromGitHub(true);
    setInterval(refreshWatchlistTickers, 15000);
    if (window.lucide) window.lucide.createIcons();
  });
})();
