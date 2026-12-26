/**
 * BTC QUANT PRO - Pure Mathematical Technical, On-Chain & Fractal Analysis Engine
 * Zero fabricated data: every indicator, support/resistance, and fractal match is
 * computed directly from live OHLCV candles and on-chain network series.
 */

window.BTCIndicators = (function () {
  function sma(values, period) {
    const out = new Array(values.length).fill(null);
    if (values.length < period) return out;
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }
    return out;
  }

  function ema(values, period) {
    const out = new Array(values.length).fill(null);
    if (values.length < period) return out;
    const k = 2 / (period + 1);
    let sum = 0;
    for (let i = 0; i < period; i++) sum += values[i];
    out[period - 1] = sum / period;
    for (let i = period; i < values.length; i++) {
      out[i] = values[i] * k + out[i - 1] * (1 - k);
    }
    return out;
  }

  function rsi(closes, period = 14) {
    const out = new Array(closes.length).fill(null);
    if (closes.length <= period) return out;
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) avgGain += diff;
      else avgLoss -= diff;
    }
    avgGain /= period;
    avgLoss /= period;
    out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return out;
  }

  function macd(closes, fast = 12, slow = 26, signalPeriod = 9) {
    const emaFast = ema(closes, fast);
    const emaSlow = ema(closes, slow);
    const macdLine = closes.map((_, i) =>
      emaFast[i] !== null && emaSlow[i] !== null ? emaFast[i] - emaSlow[i] : null
    );
    const validStart = macdLine.findIndex((v) => v !== null);
    const signalLine = new Array(closes.length).fill(null);
    const histogram = new Array(closes.length).fill(null);
    if (validStart === -1) return { macdLine, signalLine, histogram };

    const validMacd = macdLine.slice(validStart);
    const sigSub = ema(validMacd, signalPeriod);
    for (let i = 0; i < sigSub.length; i++) {
      const idx = validStart + i;
      signalLine[idx] = sigSub[i];
      if (sigSub[i] !== null && macdLine[idx] !== null) {
        histogram[idx] = macdLine[idx] - sigSub[i];
      }
    }
    return { macdLine, signalLine, histogram };
  }

  function bollingerBands(closes, period = 20, mult = 2) {
    const mid = sma(closes, period);
    const upper = new Array(closes.length).fill(null);
    const lower = new Array(closes.length).fill(null);
    const bandwidth = new Array(closes.length).fill(null);
    const pctB = new Array(closes.length).fill(null);

    for (let i = period - 1; i < closes.length; i++) {
      let sqSum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        const d = closes[j] - mid[i];
        sqSum += d * d;
      }
      const std = Math.sqrt(sqSum / period);
      upper[i] = mid[i] + mult * std;
      lower[i] = mid[i] - mult * std;
      bandwidth[i] = mid[i] > 0 ? ((upper[i] - lower[i]) / mid[i]) * 100 : 0;
      pctB[i] = upper[i] !== lower[i] ? (closes[i] - lower[i]) / (upper[i] - lower[i]) : 0.5;
    }
    return { upper, mid, lower, bandwidth, pctB };
  }

  function atr(candles, period = 14) {
    const tr = candles.map((c, i) => {
      if (i === 0) return c.high - c.low;
      const prevClose = candles[i - 1].close;
      return Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose)
      );
    });
    return sma(tr, period);
  }

  function ichimoku(candles, convP = 9, baseP = 26, spanBP = 52) {
    const n = candles.length;
    const highLowMid = (idx, period) => {
      if (idx < period - 1) return null;
      let hi = -Infinity, lo = Infinity;
      for (let j = idx - period + 1; j <= idx; j++) {
        if (candles[j].high > hi) hi = candles[j].high;
        if (candles[j].low < lo) lo = candles[j].low;
      }
      return (hi + lo) / 2;
    };
    const tenkan = new Array(n).fill(null);
    const kijun = new Array(n).fill(null);
    const spanA = new Array(n).fill(null);
    const spanB = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      tenkan[i] = highLowMid(i, convP);
      kijun[i] = highLowMid(i, baseP);
      if (i >= baseP) {
        const tPrev = tenkan[i - baseP];
        const kPrev = kijun[i - baseP];
        if (tPrev !== null && kPrev !== null) spanA[i] = (tPrev + kPrev) / 2;
        spanB[i] = highLowMid(i - baseP, spanBP);
      }
    }
    return { tenkan, kijun, spanA, spanB };
  }

  function detectRsiDivergence(candles, rsiArr, lookback = 45) {
    const n = candles.length;
    if (n < lookback + 5) return { type: 'none', label: '다이버전스 없음' };
    const start = n - lookback;
    const pivotLows = [];
    const pivotHighs = [];

    for (let i = start + 2; i < n - 2; i++) {
      if (rsiArr[i] === null) continue;
      if (
        candles[i].low <= candles[i - 1].low &&
        candles[i].low <= candles[i - 2].low &&
        candles[i].low <= candles[i + 1].low &&
        candles[i].low <= candles[i + 2].low
      ) {
        pivotLows.push({ i, price: candles[i].low, rsi: rsiArr[i] });
      }
      if (
        candles[i].high >= candles[i - 1].high &&
        candles[i].high >= candles[i - 2].high &&
        candles[i].high >= candles[i + 1].high &&
        candles[i].high >= candles[i + 2].high
      ) {
        pivotHighs.push({ i, price: candles[i].high, rsi: rsiArr[i] });
      }
    }

    if (pivotLows.length >= 2) {
      const p1 = pivotLows[pivotLows.length - 2];
      const p2 = pivotLows[pivotLows.length - 1];
      if (p2.price < p1.price * 0.995 && p2.rsi > p1.rsi + 2.5) {
        return {
          type: 'bullish',
          label: '강세 상승 다이버전스 감지',
          detail: `저점은 낮아졌으나 RSI 저점이 상승(${p1.rsi.toFixed(1)} → ${p2.rsi.toFixed(1)})하여 반등 압력 형성`
        };
      }
    }

    if (pivotHighs.length >= 2) {
      const p1 = pivotHighs[pivotHighs.length - 2];
      const p2 = pivotHighs[pivotHighs.length - 1];
      if (p2.price > p1.price * 1.005 && p2.rsi < p1.rsi - 2.5) {
        return {
          type: 'bearish',
          label: '약세 하락 다이버전스 감지',
          detail: `고점은 높아졌으나 RSI 고점이 하락(${p1.rsi.toFixed(1)} → ${p2.rsi.toFixed(1)})하여 매도 압력 주의`
        };
      }
    }

    return { type: 'none', label: '특이 다이버전스 없음', detail: '가격과 RSI 모멘텀이 동일 방향으로 움직이는 중입니다.' };
  }

  function computeFibonacci(candles, lookback = 90) {
    const slice = candles.slice(-Math.min(lookback, candles.length));
    let high = -Infinity;
    let low = Infinity;
    let highIdx = 0;
    let lowIdx = 0;
    slice.forEach((c, idx) => {
      if (c.high > high) {
        high = c.high;
        highIdx = idx;
      }
      if (c.low < low) {
        low = c.low;
        lowIdx = idx;
      }
    });
    const range = Math.max(1, high - low);
    const isUptrendSwing = lowIdx < highIdx;
    return {
      high,
      low,
      isUptrendSwing,
      levels: {
        r0: high,
        r236: high - range * 0.236,
        r382: high - range * 0.382,
        r500: high - range * 0.5,
        r618: high - range * 0.618,
        r786: high - range * 0.786,
        r100: low
      }
    };
  }

  function detectOrderBlocks(candles, lookback = 80) {
    const slice = candles.slice(-Math.min(lookback, candles.length));
    const currentPrice = slice[slice.length - 1].close;
    const avgVol = slice.reduce((acc, c) => acc + c.volume, 0) / Math.max(1, slice.length);

    let demandOB = null;
    let supplyOB = null;

    for (let i = slice.length - 3; i >= 2; i--) {
      const c = slice[i];
      const next = slice[i + 1];
      // Bullish Order Block: last bearish candle before strong high-volume bullish impulse below current price
      if (
        !demandOB &&
        c.close < c.open &&
        next.close > next.open &&
        next.close > c.high &&
        next.volume > avgVol * 1.15 &&
        c.high < currentPrice
      ) {
        demandOB = { low: c.low, high: c.high, mid: (c.low + c.high) / 2, time: c.time };
      }
      // Bearish Order Block: last bullish candle before strong high-volume bearish impulse above current price
      if (
        !supplyOB &&
        c.close > c.open &&
        next.close < next.open &&
        next.close < c.low &&
        next.volume > avgVol * 1.15 &&
        c.low > currentPrice
      ) {
        supplyOB = { low: c.low, high: c.high, mid: (c.low + c.high) / 2, time: c.time };
      }
      if (demandOB && supplyOB) break;
    }

    return { demandOB, supplyOB };
  }

  function analyzeHashRibbons(hashrates) {
    if (!Array.isArray(hashrates) || hashrates.length < 65) {
      return {
        status: 'neutral',
        label: '데이터 수집 중',
        currentEH: 0,
        ma30EH: 0,
        ma60EH: 0,
        series: []
      };
    }
    const vals = hashrates.map((h) => Number(h.avgHashrate || 0) / 1e18);
    const ma30 = sma(vals, 30);
    const ma60 = sma(vals, 60);
    const last = vals.length - 1;
    const prev = Math.max(0, last - 7);

    const cur30 = ma30[last] || vals[last];
    const cur60 = ma60[last] || vals[last];
    const prev30 = ma30[prev] || cur30;
    const prev60 = ma60[prev] || cur60;

    let status = 'neutral';
    let label = '채굴 안정기 (정상)';
    let detail = '30일 해시레이트 이동평균이 60일선 위에서 안정적으로 유지되고 있습니다.';

    if (cur30 < cur60) {
      status = 'capitulation';
      label = '채굴자 항복(Capitulation) 진행';
      detail = '30일 해시 MA가 60일선을 하회했습니다. 역사적으로 채굴자 항복 종료(골든크로스) 직전이 강력한 장기 바닥 매수 구간입니다.';
    } else if (cur30 >= cur60 && prev30 < prev60) {
      status = 'buy_signal';
      label = 'Hash Ribbons 강력 매수 시그널';
      detail = '채굴자 항복 종료 후 30일 해시 MA가 60일선을 상향 돌파(골든크로스)했습니다. 역사적 승률이 매우 높은 온체인 매수 신호입니다.';
    } else if (cur30 > cur60 * 1.015) {
      status = 'healthy_bull';
      label = '해시레이트 확장 국면 (강세)';
      detail = '채굴자 네트워크 보안과 해시 투자가 증가 중이며 채굴자 투매 압력이 낮은 건강한 구간입니다.';
    }

    const tailCount = Math.min(90, vals.length);
    const series = [];
    for (let i = vals.length - tailCount; i < vals.length; i++) {
      series.push({
        ts: hashrates[i].timestamp,
        val: vals[i],
        ma30: ma30[i],
        ma60: ma60[i]
      });
    }

    return {
      status,
      label,
      detail,
      currentEH: vals[last],
      ma30EH: cur30,
      ma60EH: cur60,
      series
    };
  }

  function pearsonCorrelation(a, b) {
    const n = a.length;
    if (n !== b.length || n === 0) return 0;
    let sumA = 0, sumB = 0;
    for (let i = 0; i < n; i++) {
      sumA += a[i];
      sumB += b[i];
    }
    const meanA = sumA / n;
    const meanB = sumB / n;
    let num = 0, denA = 0, denB = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - meanA;
      const db = b[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    const den = Math.sqrt(denA * denB);
    return den === 0 ? 0 : num / den;
  }

  function normalizeSeries(arr) {
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const range = max - min || 1;
    return arr.map((v) => (v - min) / range);
  }

  /**
   * Real Historical Fractal Pattern Matching across multi-year weekly candles (2017 ~ Present).
   * Compares the current N-week price structure against every past N-week window using Pearson correlation,
   * then extracts the ACTUAL post-fractal forward trajectory (+12 weeks) and return statistics.
   */
  function findHistoricalFractals(weeklyCandles, windowSize = 24, forwardSize = 12, topK = 3) {
    if (!Array.isArray(weeklyCandles) || weeklyCandles.length < windowSize + forwardSize + 20) {
      return [];
    }
    const closes = weeklyCandles.map((c) => c.close);
    const currentSlice = closes.slice(-windowSize);
    const currentNorm = normalizeSeries(currentSlice);

    const candidates = [];
    const maxStart = closes.length - windowSize - forwardSize - 8; // exclude recent overlap

    for (let start = 0; start <= maxStart; start++) {
      const histSlice = closes.slice(start, start + windowSize);
      const corr = pearsonCorrelation(currentNorm, normalizeSeries(histSlice));
      if (corr > 0.55) {
        candidates.push({ start, corr });
      }
    }

    candidates.sort((a, b) => b.corr - a.corr);

    // Non-maximum suppression (at least 16 weeks apart so matches are distinct historical cycles)
    const selected = [];
    for (const cand of candidates) {
      if (selected.every((s) => Math.abs(s.start - cand.start) >= 16)) {
        const startIdx = cand.start;
        const endIdx = startIdx + windowSize - 1;
        const histWindow = closes.slice(startIdx, startIdx + windowSize);
        const forwardWindow = closes.slice(startIdx + windowSize, startIdx + windowSize + forwardSize);

        const basePrice = histWindow[histWindow.length - 1];
        const fwd4 = forwardWindow[Math.min(3, forwardWindow.length - 1)];
        const fwd8 = forwardWindow[Math.min(7, forwardWindow.length - 1)];
        const fwd12 = forwardWindow[forwardWindow.length - 1];

        const ret4 = ((fwd4 - basePrice) / basePrice) * 100;
        const ret8 = ((fwd8 - basePrice) / basePrice) * 100;
        const ret12 = ((fwd12 - basePrice) / basePrice) * 100;

        // Express past + forward trajectory relative to the end of the matched window (index = 100)
        const histRel = histWindow.map((p) => (p / basePrice) * 100);
        const fwdRel = forwardWindow.map((p) => (p / basePrice) * 100);
        const curBase = currentSlice[currentSlice.length - 1];
        const curRel = currentSlice.map((p) => (p / curBase) * 100);

        const startDate = new Date(weeklyCandles[startIdx].time * 1000);
        const endDate = new Date(weeklyCandles[endIdx].time * 1000);
        const fmt = (d) => `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

        selected.push({
          rank: selected.length + 1,
          periodLabel: `${fmt(startDate)} ~ ${fmt(endDate)}`,
          similarity: Math.round(cand.corr * 1000) / 10,
          corr: cand.corr,
          ret4: Math.round(ret4 * 10) / 10,
          ret8: Math.round(ret8 * 10) / 10,
          ret12: Math.round(ret12 * 10) / 10,
          histRel,
          fwdRel,
          curRel,
          startPrice: histWindow[0],
          endPrice: basePrice
        });

        if (selected.length >= topK) break;
      }
    }

    return selected;
  }

  /**
   * Full Quant Synthesis: combines Technical Indicators (45%), On-Chain & Derivatives (35%),
   * and Historical Fractal Projection (20%) into concrete Buy/Sell Entry, Stop Loss, and Target Prices.
   */
  function runFullQuantAnalysis({ activeCandles, dailyCandles, weeklyCandles, onchain, derivatives, ticker }) {
    const closes = activeCandles.map((c) => c.close);
    const n = closes.length;
    const price = ticker.lastPrice || closes[n - 1];

    const ema20Arr = ema(closes, 20);
    const ema50Arr = ema(closes, 50);
    const ema200Arr = ema(closes, 200);
    const rsiArr = rsi(closes, 14);
    const macdObj = macd(closes, 12, 26, 9);
    const bbObj = bollingerBands(closes, 20, 2);
    const atrArr = atr(activeCandles, 14);

    const ema20 = ema20Arr[n - 1] || price;
    const ema50 = ema50Arr[n - 1] || price;
    const ema200 = ema200Arr[n - 1] || price;
    const curRsi = rsiArr[n - 1] || 50;
    const curMacd = macdObj.macdLine[n - 1] || 0;
    const curSignal = macdObj.signalLine[n - 1] || 0;
    const curHist = macdObj.histogram[n - 1] || 0;
    const prevHist = macdObj.histogram[n - 2] || 0;
    const bbUpper = bbObj.upper[n - 1] || price * 1.05;
    const bbMid = bbObj.mid[n - 1] || price;
    const bbLower = bbObj.lower[n - 1] || price * 0.95;
    const bbPctB = bbObj.pctB[n - 1] ?? 0.5;
    const bbWidth = bbObj.bandwidth[n - 1] ?? 10;
    const curAtr = atrArr[n - 1] || price * 0.03;

    const rsiDiv = detectRsiDivergence(activeCandles, rsiArr, 50);
    const fib = computeFibonacci(activeCandles, 90);
    const ob = detectOrderBlocks(activeCandles, 80);

    // Macro daily 200D MA (Mayer Multiple) & 200W MA
    const dailyCloses = dailyCandles.map((c) => c.close);
    const ma200DArr = sma(dailyCloses, 200);
    const ma200D = ma200DArr[dailyCloses.length - 1] || price;
    const mayerMultiple = ma200D > 0 ? price / ma200D : 1.0;

    const weeklyCloses = weeklyCandles.map((c) => c.close);
    const ma200WArr = sma(weeklyCloses, 200);
    const ma200W = ma200WArr[weeklyCloses.length - 1] || price * 0.7;

    // 1. Technical Score (0~100)
    let techScore = 50;
    const techStrategies = [];

    // Strategy 1: EMA Trend
    let emaSig = 'neutral';
    let emaDesc = '';
    if (price > ema20 && ema20 > ema50 && ema50 > ema200) {
      techScore += 14;
      emaSig = 'bull';
      emaDesc = '완전 정배열(가격 > EMA20 > EMA50 > EMA200). 눌림목 매수 유리 구간입니다.';
    } else if (price < ema20 && ema20 < ema50 && ema50 < ema200) {
      techScore -= 14;
      emaSig = 'bear';
      emaDesc = '완전 역배열(가격 < EMA20 < EMA50 < EMA200). 반등 시 저항 매도 압력 우세 구간입니다.';
    } else if (price > ema200 && price > ema20) {
      techScore += 7;
      emaSig = 'bull';
      emaDesc = '장기 추세(EMA200) 위에서 단기 반등 모멘텀을 회복 중입니다.';
    } else if (price < ema200 && price > ema20) {
      techScore += 3;
      emaSig = 'neutral';
      emaDesc = 'EMA200 하단이나 단기 EMA20을 돌파하며 바닥 탈출을 시도 중입니다.';
    } else {
      techScore -= 6;
      emaSig = 'bear';
      emaDesc = '단기 이평선(EMA20) 하단에 위치해 추세 전환 확인이 필요합니다.';
    }
    techStrategies.push({
      id: 'ema',
      name: 'EMA 추세 정배열 기법',
      metric: `EMA20 $${Math.round(ema20).toLocaleString()} / EMA200 $${Math.round(ema200).toLocaleString()}`,
      signal: emaSig,
      signalText: emaSig === 'bull' ? '매수 우위' : emaSig === 'bear' ? '매도·경계' : '중립·전환',
      reason: emaDesc
    });

    // Strategy 2: RSI & Divergence
    let rsiSig = 'neutral';
    let rsiDesc = '';
    if (curRsi <= 32) {
      techScore += 15;
      rsiSig = 'bull';
      rsiDesc = `RSI ${curRsi.toFixed(1)}로 깊은 과매도 구간입니다. 기술적 반등 분할 매수 타점에 근접했습니다.`;
    } else if (curRsi <= 44) {
      techScore += 6;
      rsiSig = 'bull';
      rsiDesc = `RSI ${curRsi.toFixed(1)}로 저평가 매집 구간에 위치해 있습니다.`;
    } else if (curRsi >= 72) {
      techScore -= 15;
      rsiSig = 'bear';
      rsiDesc = `RSI ${curRsi.toFixed(1)}로 과매수 과열 구간입니다. 분할 익절 및 추격 매수 자제가 권장됩니다.`;
    } else if (curRsi >= 62) {
      techScore -= 4;
      rsiSig = 'neutral';
      rsiDesc = `RSI ${curRsi.toFixed(1)}로 상승 모멘텀이 강하나 단기 과열 접근 중입니다.`;
    } else {
      rsiDesc = `RSI ${curRsi.toFixed(1)}로 중립 균형 구간입니다.`;
    }
    if (rsiDiv.type === 'bullish') {
      techScore += 10;
      rsiSig = 'bull';
      rsiDesc += ` [${rsiDiv.label}]`;
    } else if (rsiDiv.type === 'bearish') {
      techScore -= 10;
      rsiSig = 'bear';
      rsiDesc += ` [${rsiDiv.label}]`;
    }
    techStrategies.push({
      id: 'rsi',
      name: 'RSI(14) & 다이버전스',
      metric: `RSI ${curRsi.toFixed(1)} · ${rsiDiv.label}`,
      signal: rsiSig,
      signalText: rsiSig === 'bull' ? '매수 우위' : rsiSig === 'bear' ? '매도·경계' : '중립',
      reason: rsiDesc
    });

    // Strategy 3: MACD
    let macdSig = 'neutral';
    let macdDesc = '';
    if (curMacd > curSignal && curHist > prevHist) {
      techScore += 9;
      macdSig = 'bull';
      macdDesc = 'MACD 골든크로스 유지 및 히스토그램 상승 확장 중(상승 모멘텀 강화).';
    } else if (curMacd < curSignal && curHist < prevHist) {
      techScore -= 9;
      macdSig = 'bear';
      macdDesc = 'MACD 데드크로스 유지 및 하방 히스토그램 확대 중(하락 압력 지속).';
    } else if (curHist > prevHist) {
      techScore += 4;
      macdSig = 'bull';
      macdDesc = 'MACD 히스토그램 저점 반등 중(단기 하락 압력 둔화 및 골든크로스 예비).';
    } else {
      techScore -= 4;
      macdSig = 'neutral';
      macdDesc = 'MACD 상승 탄력이 둔화되어 단기 숨 고르기 구간입니다.';
    }
    techStrategies.push({
      id: 'macd',
      name: 'MACD(12,26,9) 모멘텀',
      metric: `MACD ${curMacd.toFixed(0)} / Hist ${curHist >= 0 ? '+' : ''}${curHist.toFixed(0)}`,
      signal: macdSig,
      signalText: macdSig === 'bull' ? '상승 전환' : macdSig === 'bear' ? '하락 압력' : '중립',
      reason: macdDesc
    });

    // Strategy 4: Bollinger Bands
    let bbSig = 'neutral';
    let bbDesc = '';
    if (bbPctB <= 0.15) {
      techScore += 10;
      bbSig = 'bull';
      bbDesc = `볼린저밴드 하단($${Math.round(bbLower).toLocaleString()}) 이탈/접촉(%B ${(bbPctB * 100).toFixed(0)}%). 평균 회귀 반등 매수 구간입니다.`;
    } else if (bbPctB >= 0.88) {
      techScore -= 10;
      bbSig = 'bear';
      bbDesc = `볼린저밴드 상단($${Math.round(bbUpper).toLocaleString()}) 과열(%B ${(bbPctB * 100).toFixed(0)}%). 단기 분할 매도/익절 구간입니다.`;
    } else if (bbWidth < 8) {
      bbSig = 'neutral';
      bbDesc = `밴드폭 ${bbWidth.toFixed(1)}%로 변동성 스퀴즈(응축) 진행 중! 조만간 강한 방향성 돌파가 예상됩니다.`;
    } else {
      bbDesc = `밴드 내 %B ${(bbPctB * 100).toFixed(0)}% 위치(중심선 $${Math.round(bbMid).toLocaleString()}).`;
    }
    techStrategies.push({
      id: 'bb',
      name: '볼린저밴드(20, 2) 변동성',
      metric: `%B ${(bbPctB * 100).toFixed(0)}% · 밴드폭 ${bbWidth.toFixed(1)}%`,
      signal: bbSig,
      signalText: bbSig === 'bull' ? '하단 매수권' : bbSig === 'bear' ? '상단 익절권' : '밴드 내 균형',
      reason: bbDesc
    });

    // Strategy 5: Fibonacci Retracement
    let fibSig = 'neutral';
    let fibDesc = '';
    if (price <= fib.levels.r618 * 1.015) {
      techScore += 8;
      fibSig = 'bull';
      fibDesc = `피보나치 황금 되돌림 구간(0.618: $${Math.round(fib.levels.r618).toLocaleString()}) 이하 도달. 중기 반등 핵심 매수존입니다.`;
    } else if (price >= fib.levels.r236 * 0.99) {
      techScore -= 5;
      fibSig = 'bear';
      fibDesc = `최근 스윙 고점($${Math.round(fib.high).toLocaleString()}) 저항 근접 구간. 돌파 안착 전 분할 익절 유효.`;
    } else {
      fibDesc = `0.382($${Math.round(fib.levels.r382).toLocaleString()}) ~ 0.618($${Math.round(fib.levels.r618).toLocaleString()}) 핵심 되돌림 박스권 내 위치.`;
    }
    techStrategies.push({
      id: 'fib',
      name: '피보나치 되돌림 (90봉 스윙)',
      metric: `0.618 $${Math.round(fib.levels.r618).toLocaleString()} · 0.382 $${Math.round(fib.levels.r382).toLocaleString()}`,
      signal: fibSig,
      signalText: fibSig === 'bull' ? '황금 지지존' : fibSig === 'bear' ? '고점 저항존' : '박스권 중간',
      reason: fibDesc
    });

    // Strategy 6: SMC Order Block & 200W MA
    const obSig = ob.demandOB && Math.abs(price - ob.demandOB.high) / price < 0.04 ? 'bull'
      : ob.supplyOB && Math.abs(ob.supplyOB.low - price) / price < 0.04 ? 'bear' : 'neutral';
    if (obSig === 'bull') techScore += 6;
    if (obSig === 'bear') techScore -= 6;
    techStrategies.push({
      id: 'smc',
      name: 'SMC 오더블록 & 200주선',
      metric: `200W MA $${Math.round(ma200W).toLocaleString()}`,
      signal: obSig,
      signalText: obSig === 'bull' ? '수요존 근접' : obSig === 'bear' ? '공급존 근접' : '구조 탐색',
      reason: `${ob.demandOB ? `핵심 매수 오더블록(수요존): $${Math.round(ob.demandOB.low).toLocaleString()}~$${Math.round(ob.demandOB.high).toLocaleString()}` : '하단 지지 탐색 중'} / ${ob.supplyOB ? `매도 오더블록(공급존): $${Math.round(ob.supplyOB.low).toLocaleString()}~$${Math.round(ob.supplyOB.high).toLocaleString()}` : '상단 돌파 열림'}`
    });

    techScore = Math.max(5, Math.min(95, Math.round(techScore)));

    // 2. On-Chain & Derivatives Score (0~100)
    let onchainScore = 50;
    const hashRibbons = analyzeHashRibbons(onchain.hashrates || []);

    if (hashRibbons.status === 'buy_signal') onchainScore += 18;
    else if (hashRibbons.status === 'healthy_bull') onchainScore += 8;
    else if (hashRibbons.status === 'capitulation') onchainScore += 5; // long-term accumulation zone

    // Mayer Multiple
    let mayerStatus = 'fair';
    let mayerText = '적정 밸류에이션 구간';
    if (mayerMultiple < 0.8) {
      onchainScore += 16;
      mayerStatus = 'undervalued';
      mayerText = '역사적 저평가 구간 (강력 분할 매집 영역)';
    } else if (mayerMultiple < 1.1) {
      onchainScore += 7;
      mayerStatus = 'accumulate';
      mayerText = '200일선 부근 건전한 매집 구간';
    } else if (mayerMultiple > 2.2) {
      onchainScore -= 18;
      mayerStatus = 'overheated';
      mayerText = '역사적 과열 구간 (적극 분할 매도 영역)';
    } else if (mayerMultiple > 1.5) {
      onchainScore -= 7;
      mayerStatus = 'warm';
      mayerText = '상승 확장 구간 (단기 과열 경계)';
    }

    // Funding rate (contrarian)
    const fundingPct = (derivatives.fundingRate || 0) * 100;
    if (fundingPct <= 0) onchainScore += 9;
    else if (fundingPct > 0.04) onchainScore -= 12;
    else if (fundingPct > 0.02) onchainScore -= 4;

    // Long/Short ratio (contrarian)
    const lsRatio = derivatives.longShortRatio || 1.0;
    if (lsRatio < 0.9) onchainScore += 8;
    else if (lsRatio > 2.2) onchainScore -= 8;

    // Kimchi Premium
    const kimp = derivatives.kimchiPremium || 0;
    if (kimp < 0) onchainScore += 5;
    else if (kimp > 6) onchainScore -= 9;

    onchainScore = Math.max(5, Math.min(95, Math.round(onchainScore)));

    // 3. Historical Fractal Analysis (2017 ~ Present Weekly Candles)
    const fractals = findHistoricalFractals(weeklyCandles, 24, 12, 3);
    let fractalScore = 50;
    let avgFractalRet12 = 0;
    if (fractals.length > 0) {
      avgFractalRet12 = fractals.reduce((acc, f) => acc + f.ret12, 0) / fractals.length;
      fractalScore = Math.max(15, Math.min(90, Math.round(50 + avgFractalRet12 * 1.1)));
    }

    // Composite Quant Score (45% Tech + 35% OnChain + 20% Fractal)
    const compositeScore = Math.round(techScore * 0.45 + onchainScore * 0.35 + fractalScore * 0.2);

    let verdict = {
      code: 'neutral',
      title: '중립 · 분할 관망',
      subtitle: '확실한 지지선 도달 또는 추세 돌파 확인 후 분할 진입 권장',
      badgeClass: 'badge-neutral'
    };
    if (compositeScore >= 68) {
      verdict = {
        code: 'strong_buy',
        title: '적극 분할 매수 구간',
        subtitle: '기술적 과매도/지지 + 온체인·프랙탈 상승 우위가 동시 포착되었습니다.',
        badgeClass: 'badge-bull'
      };
    } else if (compositeScore >= 56) {
      verdict = {
        code: 'buy',
        title: '눌림목 분할 매수 우위',
        subtitle: '하단 1차·2차 지지 타점에서 분할 매집 시 손익비가 유리한 구간입니다.',
        badgeClass: 'badge-bull'
      };
    } else if (compositeScore <= 34) {
      verdict = {
        code: 'strong_sell',
        title: '분할 익절 · 리스크 경계',
        subtitle: '단기 과열 또는 하락 추세 우세로 현금 비중 확대 및 익절이 유리합니다.',
        badgeClass: 'badge-bear'
      };
    } else if (compositeScore <= 45) {
      verdict = {
        code: 'sell',
        title: '반등 시 분할 매도 우위',
        subtitle: '상단 저항 도달 시 익절 대응하고 하단 강지지까지 추격 매수를 자제하세요.',
        badgeClass: 'badge-bear'
      };
    }

    // Actionable Entry / Stop Loss / Target Levels derived strictly from Fib, EMA, BB, OB, and ATR
    const supportCandidates = [
      ob.demandOB ? ob.demandOB.high : null,
      fib.levels.r382,
      fib.levels.r500,
      fib.levels.r618,
      ema20,
      ema50,
      bbLower
    ].filter((v) => v && v < price * 0.994 && v > price * 0.72).sort((a, b) => b - a);

    const resistanceCandidates = [
      ob.supplyOB ? ob.supplyOB.low : null,
      fib.levels.r236,
      fib.levels.r0,
      ema20,
      ema200,
      bbUpper
    ].filter((v) => v && v > price * 1.008 && v < price * 1.45).sort((a, b) => a - b);

    const entry1 = supportCandidates[0] || price - curAtr * 0.9;
    const entry2 = supportCandidates.find((v) => v < entry1 * 0.97) || entry1 - curAtr * 1.4;
    const stopLoss = Math.min(entry2 - curAtr * 1.1, fib.low * 0.985);
    const tp1 = resistanceCandidates[0] || price + curAtr * 1.8;
    const tp2 = resistanceCandidates.find((v) => v > tp1 * 1.035) || tp1 + curAtr * 2.2;

    const avgEntry = (entry1 + entry2) / 2;
    const risk = Math.max(1, avgEntry - stopLoss);
    const reward = Math.max(1, tp1 - avgEntry);
    const reward2 = Math.max(1, tp2 - avgEntry);
    const rrRatio = Math.round((reward / risk) * 100) / 100;
    const rrRatio2 = Math.round((reward2 / risk) * 100) / 100;

    return {
      price,
      scores: {
        composite: compositeScore,
        tech: techScore,
        onchain: onchainScore,
        fractal: fractalScore
      },
      verdict,
      levels: {
        entry1,
        entry2,
        stopLoss,
        tp1,
        tp2,
        avgEntry,
        rrRatio,
        rrRatio2,
        atr: curAtr,
        entry1Reason: ob.demandOB && Math.abs(entry1 - ob.demandOB.high) < curAtr ? 'SMC 수요 오더블록 상단' : '단기 핵심 지지선 (EMA/피보나치)',
        entry2Reason: Math.abs(entry2 - fib.levels.r618) < curAtr ? '피보나치 0.618 황금 되돌림' : '볼린저밴드 하단 / 2차 강지지',
        slReason: '최근 스윙 저점 및 ATR 변동성 무효화 구간',
        tp1Reason: ob.supplyOB && Math.abs(tp1 - ob.supplyOB.low) < curAtr ? 'SMC 공급 오더블록 저항' : '1차 매물대 / 볼린저 상단 저항',
        tp2Reason: '직전 스윙 고점 및 피보나치 확장 저항'
      },
      series: {
        ema20: ema20Arr,
        ema50: ema50Arr,
        ema200: ema200Arr,
        bbUpper: bbObj.upper,
        bbMid: bbObj.mid,
        bbLower: bbObj.lower,
        rsi: rsiArr,
        macdLine: macdObj.macdLine,
        macdSignal: macdObj.signalLine,
        macdHist: macdObj.histogram,
        ichimoku: ichimoku(activeCandles)
      },
      fib,
      ob,
      techStrategies,
      onchainMetrics: {
        hashRibbons,
        mayerMultiple,
        mayerStatus,
        mayerText,
        ma200D,
        ma200W
      },
      fractals,
      avgFractalRet12: Math.round(avgFractalRet12 * 10) / 10
    };
  }

  return {
    sma,
    ema,
    rsi,
    macd,
    bollingerBands,
    atr,
    findHistoricalFractals,
    runFullQuantAnalysis
  };
})();
