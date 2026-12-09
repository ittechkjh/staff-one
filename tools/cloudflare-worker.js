/**
 * 쿠팡다나와 (CoupangVS) - Cloudflare Worker 실시간 가격비교 프록시 (무료 티어 지원)
 * -------------------------------------------------------------------------
 * 1. Cloudflare Workers (https://workers.cloudflare.com/) 에서 Worker 생성 후 이 코드를 붙여넣으세요.
 * 2. Worker Settings > Variables and Secrets 에 아래 Secret 을 등록하세요:
 *    - COUPANG_ACCESS_KEY (필수)
 *    - COUPANG_SECRET_KEY (필수)
 *    - NAVER_CLIENT_ID    (선택 - 등록 시 타 쇼핑몰 실시간 최저가까지 자동 교차비교)
 *    - NAVER_CLIENT_SECRET(선택)
 * 3. 배포된 Worker URL (예: https://coupangvs-api.yourname.workers.dev) 을
 *    웹사이트 [쿠팡파트너스 API 설정] 창에 입력하면 GitHub Pages 에서도 24시간 실시간 검색이 작동합니다.
 */

const COUPANG_DOMAIN = 'https://api-gateway.coupang.com';
const COUPANG_BASE = '/v2/providers/affiliate_open_api/apis/openapi/v1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Coupang-Access-Key, X-Coupang-Secret-Key, X-Naver-Client-Id, X-Naver-Client-Secret',
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function coupangAuthHeader(method, pathWithQuery, accessKey, secretKey) {
  const [path, query = ''] = pathWithQuery.split('?');
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mi = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  const dtGmt = `${yy}${mm}${dd}T${hh}${mi}${ss}Z`;

  const message = dtGmt + method.toUpperCase() + path + query;
  const signature = await hmacSha256Hex(secretKey, message);
  return `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${dtGmt}, signature=${signature}`;
}

function cleanQuery(title) {
  return title
    .replace(/\[[^\]]*\]|\([^\)]*\)/g, ' ')
    .replace(/[^\w\s가-힣a-zA-Z0-9.\-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .join(' ');
}

function buildMallUrl(mallId, rawLink, encodedQ) {
  if (
    rawLink &&
    (rawLink.startsWith('https://smartstore.naver.com/') ||
      rawLink.startsWith('https://brand.naver.com/'))
  ) {
    return rawLink;
  }

  const mallUrls = {
    '11st': `https://search.11st.co.kr/pc/total-search?kwd=${encodedQ}`,
    gmarket: `https://www.gmarket.co.kr/n/search?keyword=${encodedQ}`,
    auction: `https://www.auction.co.kr/n/search?keyword=${encodedQ}`,
    ssg: `https://www.ssg.com/search.ssg?query=${encodedQ}`,
    lotteon: `https://www.lotteon.com/csearch/search/search?render=search&platform=pc&q=${encodedQ}`,
    naver: `https://search.naver.com/search.naver?where=nexearch&query=${encodedQ}`,
  };
  return mallUrls[mallId] || mallUrls.naver;
}

function buildCoupangOnlyItem(prod) {
  const title = (prod.productName || '').trim();
  const cpPrice = Math.round(Number(prod.productPrice || 0));
  if (!title || cpPrice <= 0) return null;

  const pid = prod.productId;
  const query = cleanQuery(title) || title;
  const encoded = encodeURIComponent(query);
  const cpDirectUrl =
    prod.productUrl ||
    (pid ? `https://www.coupang.com/vp/products/${pid}` : `https://www.coupang.com/np/search?q=${encoded}`);

  return {
    id: `live-${pid}`,
    title,
    specs: `${prod.categoryName || '쿠팡실시간'} / 쿠팡파트너스 실시간 Open API 조회 상품`,
    category: 'all',
    image: prod.productImage || '',
    visualType: 'earbuds',
    brand: prod.categoryName || '쿠팡실시간',
    regDate: '실시간',
    coupangPrice: cpPrice,
    naverPrice: 0,
    otherPrice: 0,
    otherMall: '오픈마켓',
    coupangOnlyLive: true,
    isRocket: Boolean(prod.isRocket),
    isFreeShipping: Boolean(prod.isFreeShipping),
    isLive: true,
    coupangUrl: cpDirectUrl,
    naverUrl: buildMallUrl('naver', '', encoded),
    malls: [
      {
        id: 'coupang',
        name: '쿠팡',
        price: cpPrice,
        shipping: 0,
        shippingText: prod.isRocket ? '로켓무료배송' : (prod.isFreeShipping ? '무료배송' : '배송확인'),
        cardDiscount: 0,
        benefit: '쿠팡파트너스 실시간 API가',
        url: cpDirectUrl,
      },
      {
        id: 'naver',
        name: '네이버쇼핑',
        price: 0,
        isDirectLinkOnly: true,
        shipping: 0,
        shippingText: '클릭 시 가격확인',
        cardDiscount: 0,
        benefit: '네이버 통합검색 비교',
        url: buildMallUrl('naver', '', encoded),
      },
      {
        id: '11st',
        name: '11번가',
        price: 0,
        isDirectLinkOnly: true,
        shipping: 0,
        shippingText: '클릭 시 가격확인',
        cardDiscount: 0,
        benefit: '11번가 직접 비교',
        url: buildMallUrl('11st', '', encoded),
      },
      {
        id: 'gmarket',
        name: 'G마켓',
        price: 0,
        isDirectLinkOnly: true,
        shipping: 0,
        shippingText: '클릭 시 가격확인',
        cardDiscount: 0,
        benefit: 'G마켓 직접 비교',
        url: buildMallUrl('gmarket', '', encoded),
      },
      {
        id: 'ssg',
        name: 'SSG.COM',
        price: 0,
        isDirectLinkOnly: true,
        shipping: 0,
        shippingText: '클릭 시 가격확인',
        cardDiscount: 0,
        benefit: 'SSG 직접 비교',
        url: buildMallUrl('ssg', '', encoded),
      },
    ],
  };
}

async function compareItemWithNaver(prod, naverId, naverSecret) {
  if (!naverId || !naverSecret) return buildCoupangOnlyItem(prod);

  const title = (prod.productName || '').trim();
  const cpPrice = Math.round(Number(prod.productPrice || 0));
  if (!title || cpPrice <= 0) return null;

  const query = cleanQuery(title);
  if (query.length < 2) return buildCoupangOnlyItem(prod);

  const encoded = encodeURIComponent(query);
  const url = `https://openapi.naver.com/v1/search/shop.json?query=${encoded}&display=20&sort=asc`;

  try {
    const resp = await fetch(url, {
      headers: {
        'X-Naver-Client-Id': naverId,
        'X-Naver-Client-Secret': naverSecret,
      },
    });
    if (!resp.ok) return buildCoupangOnlyItem(prod);
    const payload = await resp.json();
    const items = payload.items || [];

    const pid = prod.productId;
    const cpDirectUrl =
      prod.productUrl ||
      (pid ? `https://www.coupang.com/vp/products/${pid}` : `https://www.coupang.com/np/search?q=${encoded}`);

    let naverLowest = null;
    let naverUrl = `https://search.naver.com/search.naver?where=nexearch&query=${encoded}`;
    let otherLowest = null;
    let otherMall = '';
    const mallRows = [
      {
        id: 'coupang',
        name: '쿠팡',
        price: cpPrice,
        shipping: 0,
        shippingText: prod.isRocket ? '로켓무료배송' : (prod.isFreeShipping ? '무료배송' : '배송확인'),
        cardDiscount: 0,
        benefit: '쿠팡파트너스 실시간가',
        url: cpDirectUrl,
      },
    ];
    const seenMalls = new Set(['쿠팡']);

    for (const item of items) {
      const lprice = Math.round(Number(item.lprice || 0));
      const mallName = (item.mallName || '').trim() || '네이버쇼핑';
      if (lprice <= 0 || lprice < cpPrice * 0.45) continue;
      if (mallName.toLowerCase().includes('쿠팡') || mallName.toLowerCase().includes('coupang')) continue;

      let mallId = 'naver';
      if (mallName.includes('11번가')) mallId = '11st';
      else if (/g마켓|지마켓/i.test(mallName)) mallId = 'gmarket';
      else if (mallName.includes('옥션')) mallId = 'auction';
      else if (/ssg|신세계|이마트/i.test(mallName)) mallId = 'ssg';
      else if (/롯데|하이마트/i.test(mallName)) mallId = 'lotteon';

      const safeUrl = buildMallUrl(mallId, item.link || '', encoded);

      if (!seenMalls.has(mallName) && mallRows.length < 8) {
        seenMalls.add(mallName);
        mallRows.push({
          id: mallId,
          name: mallName,
          price: lprice,
          shipping: 0,
          shippingText: '쇼핑몰 확인',
          cardDiscount: 0,
          benefit: '실시간 최저가',
          url: safeUrl,
        });
      }

      if (mallId !== 'naver') {
        if (otherLowest === null || lprice < otherLowest) {
          otherLowest = lprice;
          otherMall = mallName;
        }
      } else {
        if (naverLowest === null || lprice < naverLowest) {
          naverLowest = lprice;
          naverUrl = safeUrl;
        }
      }
    }

    if (naverLowest === null && otherLowest !== null) naverLowest = otherLowest;
    if (naverLowest === null) return buildCoupangOnlyItem(prod);

    mallRows.sort((a, b) => a.price - b.price);

    return {
      id: `live-${pid}`,
      title,
      specs: `${prod.categoryName || '쿠팡실시간'} / 실시간 API 비교 결과`,
      category: 'all',
      image: prod.productImage || '',
      visualType: 'earbuds',
      brand: prod.categoryName || '쿠팡실시간',
      regDate: '실시간',
      coupangPrice: cpPrice,
      naverPrice: naverLowest,
      otherPrice: otherLowest || Math.round(naverLowest * 1.03),
      otherMall: otherMall || '오픈마켓',
      isRocket: Boolean(prod.isRocket),
      isFreeShipping: Boolean(prod.isFreeShipping),
      isLive: true,
      coupangUrl: cpDirectUrl,
      naverUrl,
      malls: mallRows,
    };
  } catch {
    return buildCoupangOnlyItem(prod);
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const cpAk = request.headers.get('X-Coupang-Access-Key') || env.COUPANG_ACCESS_KEY || '';
    const cpSk = request.headers.get('X-Coupang-Secret-Key') || env.COUPANG_SECRET_KEY || '';
    const nvId = request.headers.get('X-Naver-Client-Id') || env.NAVER_CLIENT_ID || '';
    const nvSk = request.headers.get('X-Naver-Client-Secret') || env.NAVER_CLIENT_SECRET || '';

    const hasCoupang = Boolean(cpAk && cpSk);
    const hasNaver = Boolean(nvId && nvSk);

    if (url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        configured: hasCoupang,
        hasCoupang,
        hasNaver,
      });
    }

    if (url.pathname === '/api/compare') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) return jsonResponse({ ok: false, error: '검색어(q)를 입력해 주세요.' }, 400);
      if (!hasCoupang) {
        return jsonResponse({ ok: false, error: '쿠팡파트너스 API 키가 설정되지 않았습니다.' }, 400);
      }

      try {
        const endpoint = `${COUPANG_BASE}/products/search?keyword=${encodeURIComponent(q)}&limit=12`;
        const auth = await coupangAuthHeader('GET', endpoint, cpAk, cpSk);
        const cpResp = await fetch(`${COUPANG_DOMAIN}${endpoint}`, {
          headers: {
            Authorization: auth,
            'Content-Type': 'application/json;charset=UTF-8',
          },
        });
        const cpJson = await cpResp.json();
        const cpList = (cpJson.data && cpJson.data.productData) || cpJson.data || [];

        const matched = await Promise.all(
          cpList.slice(0, 12).map((p) => compareItemWithNaver(p, nvId, nvSk))
        );

        const items = matched
          .filter(Boolean)
          .sort((a, b) => ((b.naverPrice ? b.naverPrice - b.coupangPrice : -999999999) - (a.naverPrice ? a.naverPrice - a.coupangPrice : -999999999)));

        return jsonResponse({ ok: true, query: q, coupangOnly: !hasNaver, count: items.length, items });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message || '실시간 API 조회 실패' }, 502);
      }
    }

    return jsonResponse({ ok: true, service: 'CoupangVS Realtime API' });
  },
};
