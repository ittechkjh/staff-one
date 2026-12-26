/**
 * TradingView Pro Clone - Extended Indicator & Strategy Backtester Engine
 * Adds Heikin Ashi, SuperTrend, VWAP, Stochastic RSI, and real historical Strategy Backtesting.
 */

window.TVProEngine = (function () {
  const ind = window.BTCIndicators;

  function heikinAshi(candles) {
    const out = [];
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const haClose = (c.open + c.high + c.low + c.close) / 4;
      const haOpen = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
      const haHigh = Math.max(c.high, haOpen, haClose);
      const haLow = Math.min(c.low, haOpen, haClose);
      out.push({
        time: c.time,
        open: haOpen,
        high: haHigh,
        low: haLow,
        close: haClose,
        volume: c.volume
      });
    }
    return out;
  }

  function vwap(candles) {
    const out = [];
    let cumPV = 0;
    let cumVol = 0;
    // Rolling 30-bar anchored VWAP so it stays responsive across timeframes
    const windowSize = 30;
    for (let i = 0; i < candles.length; i++) {
      const typical = (candles[i].high + candles[i].low + candles[i].close) / 3;
      cumPV += typical * candles[i].volume;
      cumVol += candles[i].volume;
      if (i >= windowSize) {
        const old = candles[i - windowSize];
        const oldTyp = (old.high + old.low + old.close) / 3;
        cumPV -= oldTyp * old.volume;
        cumVol -= old.volume;
      }
      out.push(cumVol > 0 ? cumPV / cumVol : candles[i].close);
    }
    return out;
  }

  function superTrend(candles, period = 10, mult = 3) {
    const n = candles.length;
    const atrArr = ind.atr(candles, period);
    const upperBand = new Array(n).fill(null);
    const lowerBand = new Array(n).fill(null);
    const trend = new Array(n).fill(1); // 1 = bull, -1 = bear
    const line = new Array(n).fill(null);
    const signals = []; // { time, type: 'BUY' | 'SELL', price }

    for (let i = 0; i < n; i++) {
      if (atrArr[i] === null) continue;
      const hl2 = (candles[i].high + candles[i].low) / 2;
      const basicUpper = hl2 + mult * atrArr[i];
      const basicLower = hl2 - mult * atrArr[i];

      if (i === 0 || upperBand[i - 1] === null) {
        upperBand[i] = basicUpper;
        lowerBand[i] = basicLower;
        trend[i] = 1;
        line[i] = lowerBand[i];
        continue;
      }

      upperBand[i] =
        basicUpper < upperBand[i - 1] || candles[i - 1].close > upperBand[i - 1]
          ? basicUpper
          : upperBand[i - 1];
      lowerBand[i] =
        basicLower > lowerBand[i - 1] || candles[i - 1].close < lowerBand[i - 1]
          ? basicLower
          : lowerBand[i - 1];

      if (trend[i - 1] === 1) {
        if (candles[i].close < lowerBand[i]) {
          trend[i] = -1;
          signals.push({ time: candles[i].time, type: 'SELL', price: candles[i].close });
        } else {
          trend[i] = 1;
        }
      } else {
        if (candles[i].close > upperBand[i]) {
          trend[i] = 1;
          signals.push({ time: candles[i].time, type: 'BUY', price: candles[i].close });
        } else {
          trend[i] = -1;
        }
      }

      line[i] = trend[i] === 1 ? lowerBand[i] : upperBand[i];
    }

    return { line, trend, signals };
  }

  function stochRsi(closes, rsiPeriod = 14, stochPeriod = 14) {
    const rsiArr = ind.rsi(closes, rsiPeriod);
    const kArr = new Array(closes.length).fill(null);
    for (let i = rsiPeriod + stochPeriod; i < closes.length; i++) {
      let minR = Infinity, maxR = -Infinity;
      for (let j = i - stochPeriod + 1; j <= i; j++) {
        if (rsiArr[j] !== null) {
          if (rsiArr[j] < minR) minR = rsiArr[j];
          if (rsiArr[j] > maxR) maxR = rsiArr[j];
        }
      }
      const denom = maxR - minR;
      kArr[i] = denom > 0 ? ((rsiArr[i] - minR) / denom) * 100 : 50;
    }
    const validIdx = kArr.findIndex((v) => v !== null);
    const dArr = new Array(closes.length).fill(null);
    if (validIdx !== -1) {
      const subD = ind.sma(kArr.slice(validIdx), 3);
      for (let i = 0; i < subD.length; i++) dArr[validIdx + i] = subD[i];
    }
    return { k: kArr, d: dArr };
  }

  /**
   * Real Strategy Backtester (Pine Script Strategy Tester equivalent)
   * Simulates long-only spot trades with 0.1% round-trip fee on actual historical OHLCV candles.
   */
  function runBacktest(candles, strategyId = 'supertrend') {
    if (!candles || candles.length < 60) {
      return { totalTrades: 0, winRate: 0, netProfitPct: 0, maxDrawdownPct: 0, profitFactor: 0, buyHoldPct: 0, markers: [], trades: [] };
    }

    const closes = candles.map((c) => c.close);
    const ema20 = ind.ema(closes, 20);
    const ema50 = ind.ema(closes, 50);
    const rsi14 = ind.rsi(closes, 14);
    const macdObj = ind.macd(closes, 12, 26, 9);
    const bbObj = ind.bollingerBands(closes, 20, 2);
    const st = superTrend(candles, 10, 3);

    const feeRate = 0.001; // 0.1% per side
    let equity = 100;
    let peakEquity = 100;
    let maxDD = 0;
    let inPosition = false;
    let entryPrice = 0;
    let entryTime = 0;

    let wins = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    const trades = [];
    const markers = [];

    for (let i = 52; i < candles.length; i++) {
      let buySig = false;
      let sellSig = false;

      if (strategyId === 'supertrend') {
        buySig = st.trend[i] === 1 && st.trend[i - 1] === -1;
        sellSig = st.trend[i] === -1 && st.trend[i - 1] === 1;
      } else if (strategyId === 'ema_cross') {
        buySig = ema20[i] > ema50[i] && ema20[i - 1] <= ema50[i - 1];
        sellSig = ema20[i] < ema50[i] && ema20[i - 1] >= ema50[i - 1];
      } else if (strategyId === 'rsi_reversion') {
        buySig = rsi14[i] !== null && rsi14[i - 1] !== null && rsi14[i - 1] < 32 && rsi14[i] >= 32;
        sellSig = rsi14[i] !== null && rsi14[i] > 68;
      } else if (strategyId === 'bb_bounce') {
        buySig = bbObj.lower[i] !== null && candles[i - 1].close < bbObj.lower[i - 1] && candles[i].close >= bbObj.lower[i];
        sellSig = bbObj.upper[i] !== null && candles[i].close >= bbObj.upper[i];
      } else if (strategyId === 'macd_cross') {
        buySig = macdObj.histogram[i] > 0 && macdObj.histogram[i - 1] <= 0;
        sellSig = macdObj.histogram[i] < 0 && macdObj.histogram[i - 1] >= 0;
      }

      if (!inPosition && buySig) {
        inPosition = true;
        entryPrice = candles[i].close;
        entryTime = candles[i].time;
        markers.push({
          time: candles[i].time,
          position: 'belowBar',
          color: '#089981',
          shape: 'arrowUp',
          text: 'BUY'
        });
      } else if (inPosition && (sellSig || i === candles.length - 1)) {
        const exitPrice = candles[i].close;
        const pct = ((exitPrice - entryPrice) / entryPrice) * 100 - feeRate * 200;
        equity *= 1 + pct / 100;
        if (equity > peakEquity) peakEquity = equity;
        const dd = ((peakEquity - equity) / peakEquity) * 100;
        if (dd > maxDD) maxDD = dd;

        if (pct > 0) {
          wins++;
          grossProfit += pct;
        } else {
          grossLoss += Math.abs(pct);
        }

        trades.push({
          entryTime,
          exitTime: candles[i].time,
          entryPrice,
          exitPrice,
          pct: Math.round(pct * 100) / 100,
          open: i === candles.length - 1 && !sellSig
        });

        if (sellSig) {
          markers.push({
            time: candles[i].time,
            position: 'aboveBar',
            color: '#f23645',
            shape: 'arrowDown',
            text: `SELL ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
          });
        }
        inPosition = false;
      }
    }

    const totalTrades = trades.length;
    const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 1000) / 10 : 0;
    const netProfitPct = Math.round((equity - 100) * 100) / 100;
    const profitFactor = grossLoss > 0 ? Math.round((grossProfit / grossLoss) * 100) / 100 : grossProfit > 0 ? 9.99 : 0;
    const buyHoldPct = Math.round(((closes[closes.length - 1] - closes[52]) / closes[52]) * 1000) / 10;

    return {
      totalTrades,
      winRate,
      netProfitPct,
      maxDrawdownPct: Math.round(maxDD * 10) / 10,
      profitFactor,
      buyHoldPct,
      markers,
      trades: trades.slice(-8).reverse()
    };
  }

  return {
    heikinAshi,
    vwap,
    superTrend,
    stochRsi,
    runBacktest
  };
})();
