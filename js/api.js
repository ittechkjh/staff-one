/**
 * BTC QUANT PRO - Live Multi-Source Market, Derivatives & On-Chain API Client
 * Fetches 100% real-time public data directly from Binance, Upbit, Mempool.space, CoinGecko & Alternative.me.
 */

window.BTCApi = (function () {
  async function fetchJson(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function parseKlines(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5])
    }));
  }

  async function fetchKlines(interval = '1d', limit = 300) {
    const raw = await fetchJson(
      `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`,
      10000
    );
    return parseKlines(raw);
  }

  async function fetchAllMarketData(activeInterval = '1d') {
    const [
      tickerRes,
      activeKlinesRes,
      dailyKlinesRes,
      weeklyKlinesRes,
      fundingRes,
      oiRes,
      lsRes,
      upbitRes,
      diffRes,
      feesRes,
      hashRes,
      globalRes,
      fngRes
    ] = await Promise.allSettled([
      fetchJson('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT'),
      fetchKlines(activeInterval, 300),
      activeInterval === '1d' ? Promise.resolve(null) : fetchKlines('1d', 260),
      fetchKlines('1w', 500),
      fetchJson('https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=5'),
      fetchJson('https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT'),
      fetchJson('https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=1d&limit=5'),
      fetchJson('https://api.upbit.com/v1/ticker?markets=KRW-BTC,KRW-USDT'),
      fetchJson('https://mempool.space/api/v1/difficulty-adjustment'),
      fetchJson('https://mempool.space/api/v1/fees/recommended'),
      fetchJson('https://mempool.space/api/v1/mining/hashrate/1y'),
      fetchJson('https://api.coingecko.com/api/v3/global'),
      fetchJson('https://api.alternative.me/fng/?limit=7', 4000)
    ]);

    const tickerRaw = tickerRes.status === 'fulfilled' ? tickerRes.value : {};
    const activeCandles = activeKlinesRes.status === 'fulfilled' ? activeKlinesRes.value : [];
    const dailyCandles =
      activeInterval === '1d'
        ? activeCandles
        : dailyKlinesRes.status === 'fulfilled' && dailyKlinesRes.value
        ? dailyKlinesRes.value
        : activeCandles;
    const weeklyCandles = weeklyKlinesRes.status === 'fulfilled' ? weeklyKlinesRes.value : [];

    const lastPrice = parseFloat(tickerRaw.lastPrice) || (activeCandles[activeCandles.length - 1]?.close || 0);
    const ticker = {
      lastPrice,
      priceChange: parseFloat(tickerRaw.priceChange) || 0,
      priceChangePercent: parseFloat(tickerRaw.priceChangePercent) || 0,
      highPrice: parseFloat(tickerRaw.highPrice) || lastPrice,
      lowPrice: parseFloat(tickerRaw.lowPrice) || lastPrice,
      quoteVolume: parseFloat(tickerRaw.quoteVolume) || 0
    };

    // Upbit KRW & Kimchi Premium
    let krwPrice = 0;
    let usdtKrw = 1380;
    let kimchiPremium = 0;
    if (upbitRes.status === 'fulfilled' && Array.isArray(upbitRes.value)) {
      const btcRow = upbitRes.value.find((r) => r.market === 'KRW-BTC');
      const usdtRow = upbitRes.value.find((r) => r.market === 'KRW-USDT');
      if (btcRow) krwPrice = Number(btcRow.trade_price) || 0;
      if (usdtRow) usdtKrw = Number(usdtRow.trade_price) || 1380;
      if (krwPrice > 0 && lastPrice > 0 && usdtKrw > 0) {
        const impliedGlobalKrw = lastPrice * usdtKrw;
        kimchiPremium = ((krwPrice - impliedGlobalKrw) / impliedGlobalKrw) * 100;
      }
    }

    // Binance Futures Derivatives
    const fundingArr = fundingRes.status === 'fulfilled' && Array.isArray(fundingRes.value) ? fundingRes.value : [];
    const latestFunding = fundingArr.length > 0 ? parseFloat(fundingArr[fundingArr.length - 1].fundingRate) : 0;
    const openInterestBtc = oiRes.status === 'fulfilled' ? parseFloat(oiRes.value.openInterest) || 0 : 0;
    const lsArr = lsRes.status === 'fulfilled' && Array.isArray(lsRes.value) ? lsRes.value : [];
    const latestLs = lsArr.length > 0 ? lsArr[lsArr.length - 1] : null;

    // CoinGecko Global Dominance
    let btcDominance = 0;
    let totalMarketCapUsd = 0;
    if (globalRes.status === 'fulfilled' && globalRes.value?.data) {
      btcDominance = Number(globalRes.value.data.market_cap_percentage?.btc) || 0;
      totalMarketCapUsd = Number(globalRes.value.data.total_market_cap?.usd) || 0;
    }

    // On-Chain (Mempool.space)
    const difficulty = diffRes.status === 'fulfilled' ? diffRes.value : null;
    const fees = feesRes.status === 'fulfilled' ? feesRes.value : null;
    const hashrates =
      hashRes.status === 'fulfilled' && Array.isArray(hashRes.value?.hashrates)
        ? hashRes.value.hashrates
        : [];

    // Fear & Greed (optional)
    let fng = null;
    if (fngRes.status === 'fulfilled' && Array.isArray(fngRes.value?.data) && fngRes.value.data.length > 0) {
      fng = {
        value: parseInt(fngRes.value.data[0].value, 10),
        classification: fngRes.value.data[0].value_classification
      };
    }

    return {
      fetchedAt: new Date(),
      ticker,
      activeCandles,
      dailyCandles,
      weeklyCandles,
      derivatives: {
        fundingRate: latestFunding,
        openInterestBtc,
        openInterestUsd: openInterestBtc * lastPrice,
        longShortRatio: latestLs ? parseFloat(latestLs.longShortRatio) : 1.0,
        longAccount: latestLs ? parseFloat(latestLs.longAccount) * 100 : 50,
        shortAccount: latestLs ? parseFloat(latestLs.shortAccount) * 100 : 50,
        krwPrice,
        usdtKrw,
        kimchiPremium,
        btcDominance,
        totalMarketCapUsd
      },
      onchain: {
        difficulty,
        fees,
        hashrates,
        fng
      }
    };
  }

  return {
    fetchKlines,
    fetchAllMarketData
  };
})();
