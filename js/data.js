/**
 * 프라이스원 (PriceOne) - 멀티 쇼핑몰 메타데이터 및 상품 가격비교 카탈로그 DB
 * 쿠팡, 네이버쇼핑, 11번가, G마켓, 옥션, SSG닷컴, 롯데온, 알리익스프레스, 다나와 지원
 */

window.MALL_META = {
  coupang: {
    id: 'coupang',
    name: '쿠팡',
    shortName: '쿠팡',
    badgeClass: 'mall-coupang',
    color: '#e11d48',
    membershipLabel: '로켓와우',
    buildSearchUrl: (q) => `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}&sorter=priceAsc`
  },
  naver: {
    id: 'naver',
    name: '네이버쇼핑',
    shortName: '네이버',
    badgeClass: 'mall-naver',
    color: '#03c75a',
    membershipLabel: 'N+멤버십',
    buildSearchUrl: (q) => `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}&sort=price_asc`
  },
  '11st': {
    id: '11st',
    name: '11번가',
    shortName: '11번가',
    badgeClass: 'mall-11st',
    color: '#ff0038',
    membershipLabel: '우주패스',
    buildSearchUrl: (q) => `https://search.11st.co.kr/Search.tmall?kwd=${encodeURIComponent(q)}`
  },
  gmarket: {
    id: 'gmarket',
    name: 'G마켓',
    shortName: 'G마켓',
    badgeClass: 'mall-gmarket',
    color: '#00b050',
    membershipLabel: '유니버스클럽',
    buildSearchUrl: (q) => `https://browse.gmarket.co.kr/search?keyword=${encodeURIComponent(q)}&s=1`
  },
  auction: {
    id: 'auction',
    name: '옥션',
    shortName: '옥션',
    badgeClass: 'mall-auction',
    color: '#d92b2b',
    membershipLabel: '유니버스클럽',
    buildSearchUrl: (q) => `https://browse.auction.co.kr/search?keyword=${encodeURIComponent(q)}&s=1`
  },
  ssg: {
    id: 'ssg',
    name: 'SSG닷컴',
    shortName: 'SSG',
    badgeClass: 'mall-ssg',
    color: '#ca8a04',
    membershipLabel: '신세계유니버스',
    buildSearchUrl: (q) => `https://www.ssg.com/search.ssg?query=${encodeURIComponent(q)}`
  },
  lotteon: {
    id: 'lotteon',
    name: '롯데온',
    shortName: '롯데온',
    badgeClass: 'mall-lotteon',
    color: '#dc2626',
    membershipLabel: '롯데오너스',
    buildSearchUrl: (q) => `https://www.lotteon.com/search/search/search.ecn?render=search&platform=pc&q=${encodeURIComponent(q)}`
  },
  aliexpress: {
    id: 'aliexpress',
    name: '알리익스프레스',
    shortName: '알리',
    badgeClass: 'mall-aliexpress',
    color: '#f97316',
    membershipLabel: 'K-베뉴/초이스',
    buildSearchUrl: (q) => `https://ko.aliexpress.com/wholesale?SearchText=${encodeURIComponent(q)}`
  },
  danawa: {
    id: 'danawa',
    name: '다나와',
    shortName: '다나와',
    badgeClass: 'mall-danawa',
    color: '#0284c7',
    membershipLabel: '가격비교',
    buildSearchUrl: (q) => `https://search.danawa.com/dsearch.php?k1=${encodeURIComponent(q)}`
  }
};

window.CATEGORIES = [
  { id: 'all', name: '전체 인기상품', icon: 'flame' },
  { id: 'digital', name: '디지털·음향', icon: 'headphones' },
  { id: 'pc', name: '노트북·모니터·PC', icon: 'laptop' },
  { id: 'appliance', name: '생활·주방가전', icon: 'sparkles' },
  { id: 'grocery', name: '식품·생수·생필품', icon: 'shopping-basket' },
  { id: 'beauty', name: '뷰티·건강', icon: 'heart-pulse' },
  { id: 'gaming', name: '게이밍·콘솔', icon: 'gamepad-2' }
];

window.TRENDING_KEYWORDS = [
  '에어팟 프로 2',
  '맥북 에어 M3',
  '로보락 S8 MaxV',
  '삼다수 2L',
  '신라면 40봉',
  'PS5 Pro',
  '다이슨 에어랩',
  '990 PRO 2TB',
  '스탠바이미',
  '락토핏 골드'
];

/**
 * 제품군별 고해상도 벡터 일러스트 아트워크 생성 (외부 이미지 깨짐 Zero 보장)
 */
window.getProductVisualSVG = function (visualType, brandText) {
  const palettes = {
    earbuds: ['#eff6ff', '#dbeafe', '#2563eb'],
    laptop: ['#f1f5f9', '#e2e8f0', '#0f172a'],
    robot: ['#ecfdf5', '#d1fae5', '#059669'],
    monitor: ['#eef2ff', '#e0e7ff', '#4f46e5'],
    water: ['#ecfeff', '#cffafe', '#0891b2'],
    ramen: ['#fef2f2', '#fee2e2', '#dc2626'],
    hair: ['#fdf2f8', '#fce7f3', '#db2777'],
    console: ['#eff6ff', '#dbeafe', '#1d4ed8'],
    ssd: ['#f8fafc', '#e2e8f0', '#334155'],
    health: ['#fefce8', '#fef9c3', '#ca8a04'],
    tv: ['#f5f3ff', '#ede9fe', '#7c3aed'],
    tissue: ['#f0fdf4', '#dcfce7', '#16a34a'],
    headphone: ['#f8fafc', '#e2e8f0', '#1e293b'],
    coffee: ['#fffbeb', '#fef3c7', '#b45309'],
    cosmetic: ['#f0f9ff', '#e0f2fe', '#0284c7'],
    mouse: ['#f1f5f9', '#cbd5e1', '#334155']
  };
  const [c1, c2, stroke] = palettes[visualType] || palettes.earbuds;

  const shapes = {
    earbuds: `<rect x="34" y="34" width="52" height="44" rx="16" fill="#fff" stroke="${stroke}" stroke-width="3"/><line x1="34" y1="50" x2="86" y2="50" stroke="${stroke}" stroke-width="2"/><circle cx="60" cy="63" r="3" fill="${stroke}"/><path d="M46 34V27a8 8 0 0 1 12-6M74 34V27a8 8 0 0 0-12-6" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>`,
    laptop: `<rect x="26" y="28" width="68" height="44" rx="5" fill="#fff" stroke="${stroke}" stroke-width="3"/><path d="M18 73h84l-5 6H23l-5-6z" fill="${stroke}"/><circle cx="60" cy="50" r="7" fill="${c2}" stroke="${stroke}" stroke-width="2"/>`,
    robot: `<circle cx="60" cy="54" r="26" fill="#fff" stroke="${stroke}" stroke-width="3"/><circle cx="60" cy="44" r="6" fill="${c2}" stroke="${stroke}" stroke-width="2"/><path d="M44 64h32" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>`,
    monitor: `<rect x="24" y="26" width="72" height="44" rx="4" fill="#fff" stroke="${stroke}" stroke-width="3"/><path d="M52 70v10M68 70v10M44 80h32" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>`,
    water: `<rect x="45" y="24" width="30" height="56" rx="7" fill="#fff" stroke="${stroke}" stroke-width="3"/><rect x="53" y="18" width="14" height="6" rx="2" fill="${stroke}"/><path d="M46 44h28M46 58h28" stroke="${stroke}" stroke-width="2"/>`,
    ramen: `<rect x="30" y="32" width="60" height="46" rx="8" fill="#fff" stroke="${stroke}" stroke-width="3"/><circle cx="60" cy="55" r="13" fill="${c2}" stroke="${stroke}" stroke-width="2.5"/><path d="M53 55c3-4 11-4 14 0" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>`,
    hair: `<rect x="53" y="22" width="14" height="58" rx="7" fill="#fff" stroke="${stroke}" stroke-width="3"/><circle cx="60" cy="36" r="3" fill="${stroke}"/><path d="M40 32c-4 8-4 16 0 24M80 32c4 8 4 16 0 24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>`,
    console: `<rect x="38" y="22" width="44" height="60" rx="8" fill="#fff" stroke="${stroke}" stroke-width="3"/><rect x="46" y="22" width="28" height="60" fill="${c2}" stroke="${stroke}" stroke-width="2"/><circle cx="60" cy="68" r="3.5" fill="${stroke}"/>`,
    ssd: `<rect x="24" y="40" width="72" height="28" rx="4" fill="#fff" stroke="${stroke}" stroke-width="3"/><rect x="32" y="47" width="18" height="14" rx="2" fill="${stroke}"/><rect x="56" y="47" width="24" height="14" rx="2" fill="${c2}" stroke="${stroke}" stroke-width="1.5"/>`,
    health: `<rect x="40" y="24" width="40" height="56" rx="10" fill="#fff" stroke="${stroke}" stroke-width="3"/><path d="M60 44v16M52 52h16" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"/>`,
    tv: `<rect x="28" y="24" width="64" height="38" rx="4" fill="#fff" stroke="${stroke}" stroke-width="3"/><line x1="60" y1="62" x2="60" y2="82" stroke="${stroke}" stroke-width="3"/><circle cx="60" cy="82" r="7" fill="${c2}" stroke="${stroke}" stroke-width="2"/>`,
    tissue: `<ellipse cx="60" cy="36" rx="22" ry="9" fill="#fff" stroke="${stroke}" stroke-width="3"/><path d="M38 36v34c0 5 10 9 22 9s22-4 22-9V36" fill="#fff" stroke="${stroke}" stroke-width="3"/><ellipse cx="60" cy="36" rx="7" ry="3" fill="${c2}" stroke="${stroke}" stroke-width="2"/>`,
    headphone: `<path d="M34 56V46a26 26 0 0 1 52 0v10" stroke="${stroke}" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="28" y="52" width="12" height="22" rx="6" fill="#fff" stroke="${stroke}" stroke-width="3"/><rect x="80" y="52" width="12" height="22" rx="6" fill="#fff" stroke="${stroke}" stroke-width="3"/>`,
    coffee: `<rect x="38" y="24" width="44" height="56" rx="8" fill="#fff" stroke="${stroke}" stroke-width="3"/><rect x="48" y="56" width="24" height="18" rx="3" fill="${c2}" stroke="${stroke}" stroke-width="2"/><circle cx="60" cy="38" r="6" fill="${stroke}"/>`,
    cosmetic: `<rect x="46" y="34" width="28" height="46" rx="8" fill="#fff" stroke="${stroke}" stroke-width="3"/><path d="M54 34v-8h12v8M60 19v7" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>`,
    mouse: `<rect x="42" y="24" width="36" height="56" rx="18" fill="#fff" stroke="${stroke}" stroke-width="3"/><line x1="60" y1="24" x2="60" y2="46" stroke="${stroke}" stroke-width="2.5"/><rect x="57" y="32" width="6" height="10" rx="3" fill="${stroke}"/>`
  };

  const art = shapes[visualType] || shapes.earbuds;
  const safeBrand = (brandText || '').slice(0, 12);

  return `<svg viewBox="0 0 120 104" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g-${visualType}" x1="0" y1="0" x2="120" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="120" height="104" rx="14" fill="url(#g-${visualType})"/>
    ${art}
    <text x="60" y="96" text-anchor="middle" fill="${stroke}" font-size="9" font-weight="800" opacity="0.8">${safeBrand}</text>
  </svg>`;
};

/**
 * 기본 내장 멀티 쇼핑몰 가격비교 데이터셋 (18종 대표 인기 상품)
 */
window.INITIAL_PRODUCTS = [
  {
    id: 'airpods-pro-2-usbc',
    name: 'Apple 에어팟 프로 2세대 맥세이프 충전 케이스 (USB-C)',
    modelCode: 'MTJV3KH/A',
    brand: 'Apple',
    category: 'digital',
    visualType: 'earbuds',
    searchKeyword: '에어팟 프로 2세대 USB-C MTJV3KH/A',
    rating: 4.9,
    reviewCount: 38420,
    unitCount: 1,
    unitLabel: '개',
    allTimeLow: 289000,
    avgPrice90d: 319000,
    history90d: [
      { label: '90일전', coupang: 329000, naver: 325000, other: 332000 },
      { label: '75일전', coupang: 324000, naver: 322000, other: 329000 },
      { label: '60일전', coupang: 318000, naver: 319000, other: 321000 },
      { label: '45일전', coupang: 309000, naver: 315000, other: 318000 },
      { label: '30일전', coupang: 312000, naver: 310000, other: 315000 },
      { label: '15일전', coupang: 304000, naver: 308000, other: 312000 },
      { label: '오늘', coupang: 292600, naver: 294100, other: 302000 }
    ],
    offers: [
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 (Apple 공인 리셀러)',
        listPrice: 312000,
        wowDiscount: 4000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/국민/신한 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 내일(새벽) 도착'
      },
      {
        mall: 'naver',
        seller: 'Apple 공식 브랜드스토어',
        listPrice: 319000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.03,
        cardName: '네이버페이 카드 3%',
        basePoints: 3190,
        membershipPoints: 12370,
        deliveryBadge: '🚚 네이버 도착보장 (무료배송)'
      },
      {
        mall: '11st',
        seller: '11번가 Apple 공식 인증점',
        listPrice: 315000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.04,
        cardName: '신한/현대 4%',
        basePoints: 1000,
        membershipPoints: 0,
        deliveryBadge: '⚡ 슈팅배송 무료'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 디지털 빅스마일 공식몰',
        listPrice: 318000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '스마일카드 5%',
        basePoints: 1500,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: 'ssg',
        seller: 'SSG닷컴 애플 공식 스토어',
        listPrice: 324000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: 'SSG페이 삼성카드 5%',
        basePoints: 1620,
        membershipPoints: 0,
        deliveryBadge: '택배 무료배송'
      }
    ]
  },
  {
    id: 'samdasoo-2l-24',
    name: '제주 삼다수 그린 무라벨 생수 2L × 24병 (12입 2팩)',
    modelCode: '무라벨 2L×24페트',
    brand: '제주삼다수',
    category: 'grocery',
    visualType: 'water',
    searchKeyword: '제주 삼다수 그린 무라벨 2L 24병',
    rating: 4.9,
    reviewCount: 194500,
    unitCount: 24,
    unitLabel: '병',
    allTimeLow: 20900,
    avgPrice90d: 24800,
    history90d: [
      { label: '90일전', coupang: 25900, naver: 24800, other: 25500 },
      { label: '75일전', coupang: 24900, naver: 24500, other: 25200 },
      { label: '60일전', coupang: 23800, naver: 24200, other: 24900 },
      { label: '45일전', coupang: 24200, naver: 23500, other: 24400 },
      { label: '30일전', coupang: 23400, naver: 23200, other: 23900 },
      { label: '15일전', coupang: 22900, naver: 22800, other: 23600 },
      { label: '오늘', coupang: 22400, naver: 21580, other: 23200 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: '제주삼다수 공식 브랜드스토어',
        listPrice: 23200,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버 현대카드 2%',
        basePoints: 232,
        membershipPoints: 928,
        deliveryBadge: '🚚 네이버 도착보장 무료배송'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 직매입',
        listPrice: 23900,
        wowDiscount: 1500,
        shippingFee: 3000,
        freeShippingWithMembership: true,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 문앞배송'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 스마일배송 생수전문관',
        listPrice: 23500,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.03,
        cardName: '유니버스클럽 쿠폰 3%',
        basePoints: 200,
        membershipPoints: 0,
        deliveryBadge: '스마일배송 무료'
      },
      {
        mall: 'ssg',
        seller: '이마트 쓱배송 주간특가',
        listPrice: 24400,
        wowDiscount: 0,
        shippingFee: 3000,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '이마트e카드 5%',
        basePoints: 120,
        membershipPoints: 0,
        deliveryBadge: '쓱배송 시간지정'
      }
    ]
  },
  {
    id: 'macbook-air-13-m3-16gb',
    name: 'Apple 맥북 에어 13 M3 칩 8코어 CPU (16GB RAM / 256GB SSD)',
    modelCode: 'MC8K4KH/A',
    brand: 'Apple',
    category: 'pc',
    visualType: 'laptop',
    searchKeyword: '맥북 에어 13 M3 16GB 256GB',
    rating: 4.9,
    reviewCount: 5410,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 1368000,
    avgPrice90d: 1495000,
    history90d: [
      { label: '90일전', coupang: 1540000, naver: 1550000, other: 1560000 },
      { label: '75일전', coupang: 1510000, naver: 1525000, other: 1530000 },
      { label: '60일전', coupang: 1490000, naver: 1498000, other: 1510000 },
      { label: '45일전', coupang: 1465000, naver: 1480000, other: 1490000 },
      { label: '30일전', coupang: 1440000, naver: 1455000, other: 1470000 },
      { label: '15일전', coupang: 1420000, naver: 1435000, other: 1450000 },
      { label: '오늘', coupang: 1372600, naver: 1398500, other: 1418000 }
    ],
    offers: [
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 Apple 공식 리셀러',
        listPrice: 1510000,
        wowDiscount: 20000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.08,
        cardName: '국민/삼성/롯데 8% 즉시할인',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 내일도착 (무이자 할부)'
      },
      {
        mall: 'naver',
        seller: 'Apple 공식 브랜드스토어',
        listPrice: 1530000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.06,
        cardName: '신한/현대카드 6%',
        basePoints: 14380,
        membershipPoints: 25000,
        deliveryBadge: '🚚 공식스토어 무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 Apple 공인 스토어',
        listPrice: 1520000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: '11페이 카드 7%',
        basePoints: 5000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 애플 공식 인증관',
        listPrice: 1525000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: '스마일페이 7%',
        basePoints: 3000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'roborock-s8-maxv-ultra',
    name: '로보락 S8 MaxV Ultra 올인원 로봇청소기 (국내정품 AS 2년)',
    modelCode: 'S8 MaxV Ultra',
    brand: 'Roborock',
    category: 'appliance',
    visualType: 'robot',
    searchKeyword: '로보락 S8 MaxV Ultra 로봇청소기',
    rating: 4.9,
    reviewCount: 9840,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 1490000,
    avgPrice90d: 1690000,
    history90d: [
      { label: '90일전', coupang: 1790000, naver: 1780000, other: 1740000 },
      { label: '75일전', coupang: 1750000, naver: 1740000, other: 1690000 },
      { label: '60일전', coupang: 1690000, naver: 1690000, other: 1640000 },
      { label: '45일전', coupang: 1680000, naver: 1650000, other: 1590000 },
      { label: '30일전', coupang: 1650000, naver: 1620000, other: 1580000 },
      { label: '15일전', coupang: 1610000, naver: 1590000, other: 1550000 },
      { label: '오늘', coupang: 1564000, naver: 1545000, other: 1510500 }
    ],
    offers: [
      {
        mall: 'gmarket',
        seller: 'G마켓 로보락 코리아 공식스토어',
        listPrice: 1690000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.10,
        cardName: '빅스마일 삼성/스마일카드 10%',
        basePoints: 10500,
        membershipPoints: 0,
        deliveryBadge: '공식 정품 무료배송'
      },
      {
        mall: 'naver',
        seller: '로보락 공식 브랜드스토어',
        listPrice: 1690000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.07,
        cardName: '네이버페이 카드할인 7%',
        basePoints: 15700,
        membershipPoints: 25000,
        deliveryBadge: '🚚 내일 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 국내정품',
        listPrice: 1680000,
        wowDiscount: 30000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '국민/우리/하나 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓설치/로켓배송 무료'
      },
      {
        mall: '11st',
        seller: '11번가 로보락 공식 총판',
        listPrice: 1680000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.08,
        cardName: '신한/KB국민 8%',
        basePoints: 5000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'nongshim-shinramyun-40',
    name: '농심 신라면 120g × 40봉 (멀티팩 5입 × 8개 1박스)',
    modelCode: '120g×40개입',
    brand: '농심',
    category: 'grocery',
    visualType: 'ramen',
    searchKeyword: '농심 신라면 120g 40봉 1박스',
    rating: 4.9,
    reviewCount: 128300,
    unitCount: 40,
    unitLabel: '봉',
    allTimeLow: 28900,
    avgPrice90d: 33200,
    history90d: [
      { label: '90일전', coupang: 34200, naver: 33800, other: 33500 },
      { label: '75일전', coupang: 33600, naver: 33500, other: 32900 },
      { label: '60일전', coupang: 32900, naver: 33000, other: 32400 },
      { label: '45일전', coupang: 33200, naver: 32400, other: 31800 },
      { label: '30일전', coupang: 31900, naver: 31800, other: 31200 },
      { label: '15일전', coupang: 31400, naver: 31500, other: 30900 },
      { label: '오늘', coupang: 30400, naver: 29890, other: 29450 }
    ],
    offers: [
      {
        mall: 'gmarket',
        seller: '농심 공식 스마일배송관',
        listPrice: 31500,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.06,
        cardName: '식품 중복쿠폰+카드 6%',
        basePoints: 160,
        membershipPoints: 0,
        deliveryBadge: '스마일배송 무료'
      },
      {
        mall: 'naver',
        seller: '농심 공식 브랜드스토어',
        listPrice: 31900,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '장보기 카드 2%',
        basePoints: 319,
        membershipPoints: 1276,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 직매입',
        listPrice: 31400,
        wowDiscount: 1000,
        shippingFee: 3000,
        freeShippingWithMembership: true,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: '11st',
        seller: '11번가 슈팅배송 마트관',
        listPrice: 32200,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '우주패스 장바구니 5%',
        basePoints: 300,
        membershipPoints: 0,
        deliveryBadge: '⚡ 슈팅배송 내일도착'
      }
    ]
  },
  {
    id: 'galaxy-buds3-pro',
    name: '삼성전자 갤럭시 버즈3 프로 블루투스 이어폰 (실버/화이트)',
    modelCode: 'SM-R630N',
    brand: 'Samsung',
    category: 'digital',
    visualType: 'earbuds',
    searchKeyword: '삼성 갤럭시 버즈3 프로 SM-R630',
    rating: 4.8,
    reviewCount: 16210,
    unitCount: 1,
    unitLabel: '개',
    allTimeLow: 219000,
    avgPrice90d: 258000,
    history90d: [
      { label: '90일전', coupang: 279000, naver: 275000, other: 282000 },
      { label: '75일전', coupang: 268000, naver: 265000, other: 270000 },
      { label: '60일전', coupang: 259000, naver: 256000, other: 262000 },
      { label: '45일전', coupang: 252000, naver: 249000, other: 255000 },
      { label: '30일전', coupang: 248000, naver: 242000, other: 249000 },
      { label: '15일전', coupang: 239000, naver: 235000, other: 244000 },
      { label: '오늘', coupang: 229900, naver: 221600, other: 236000 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: '삼성전자 공식 파트너 스토어',
        listPrice: 249000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.06,
        cardName: '삼성/신한/국민 6%',
        basePoints: 2490,
        membershipPoints: 9960,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 삼성 공식점',
        listPrice: 248000,
        wowDiscount: 6000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/롯데카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 새벽도착'
      },
      {
        mall: 'ssg',
        seller: 'SSG닷컴 삼성전자 공식관',
        listPrice: 252000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.06,
        cardName: 'SSG 삼성카드 6%',
        basePoints: 1260,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 삼성 디지털 공식몰',
        listPrice: 254000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '카드 즉시할인 5%',
        basePoints: 1000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'samsung-990-pro-2tb',
    name: '삼성전자 990 PRO M.2 NVMe 내장 SSD 2TB (국내정품)',
    modelCode: 'MZ-V9P2T0BW',
    brand: 'Samsung',
    category: 'pc',
    visualType: 'ssd',
    searchKeyword: '삼성 990 PRO M.2 NVMe 2TB',
    rating: 4.9,
    reviewCount: 11400,
    unitCount: 1,
    unitLabel: '개',
    allTimeLow: 218000,
    avgPrice90d: 249000,
    history90d: [
      { label: '90일전', coupang: 262000, naver: 259000, other: 248000 },
      { label: '75일전', coupang: 258000, naver: 255000, other: 245000 },
      { label: '60일전', coupang: 252000, naver: 249000, other: 241000 },
      { label: '45일전', coupang: 249000, naver: 246000, other: 238000 },
      { label: '30일전', coupang: 245000, naver: 243000, other: 235000 },
      { label: '15일전', coupang: 241000, naver: 239000, other: 229000 },
      { label: '오늘', coupang: 235600, naver: 231400, other: 221000 }
    ],
    offers: [
      {
        mall: 'aliexpress',
        seller: '알리익스프레스 K-베뉴 국내공식총판',
        listPrice: 232000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '토스/카카오/신한 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🇰🇷 K-베뉴 한국발송 무료배송'
      },
      {
        mall: 'naver',
        seller: '삼성 공식파트너 메모리몰',
        listPrice: 248000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버카드 2%',
        basePoints: 2480,
        membershipPoints: 9920,
        deliveryBadge: '🚚 오늘출발 무료배송'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 정품',
        listPrice: 248000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '국민/우리카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'danawa',
        seller: '다나와 현금/카드 최저가몰',
        listPrice: 236500,
        wowDiscount: 0,
        shippingFee: 3000,
        freeShippingWithMembership: false,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '당일발송 (배송비 별도)'
      }
    ]
  },
  {
    id: 'dyson-airwrap-id',
    name: '다이슨 에어랩 i.d.™ 멀티 스타일러 앤 드라이어 (스트로베리 브론즈)',
    modelCode: 'Airwrap i.d.',
    brand: 'Dyson',
    category: 'beauty',
    visualType: 'hair',
    searchKeyword: '다이슨 에어랩 id 멀티 스타일러',
    rating: 4.8,
    reviewCount: 4280,
    unitCount: 1,
    unitLabel: '세트',
    allTimeLow: 639000,
    avgPrice90d: 698000,
    history90d: [
      { label: '90일전', coupang: 749000, naver: 749000, other: 729000 },
      { label: '75일전', coupang: 729000, naver: 719000, other: 709000 },
      { label: '60일전', coupang: 715000, naver: 709000, other: 695000 },
      { label: '45일전', coupang: 699000, naver: 699000, other: 682000 },
      { label: '30일전', coupang: 689000, naver: 685000, other: 675000 },
      { label: '15일전', coupang: 679000, naver: 672000, other: 660000 },
      { label: '오늘', coupang: 664000, naver: 653200, other: 645050 }
    ],
    offers: [
      {
        mall: 'ssg',
        seller: 'SSG닷컴 다이슨 공식 백화점관',
        listPrice: 709000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.09,
        cardName: '신세계 삼성/신한 9% 청구할인',
        basePoints: 3500,
        membershipPoints: 0,
        deliveryBadge: '백화점 정품 무료배송'
      },
      {
        mall: 'naver',
        seller: '다이슨 코리아 공식 브랜드스토어',
        listPrice: 719000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '현대/하나카드 5%',
        basePoints: 7190,
        membershipPoints: 22000,
        deliveryBadge: '🚚 공식몰 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓럭셔리 다이슨 정품',
        listPrice: 715000,
        wowDiscount: 16000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '국민/비씨카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓럭셔리 전용포장 무료배송'
      },
      {
        mall: 'lotteon',
        seller: '롯데백화점 공식 다이슨관',
        listPrice: 719000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: '롯데카드 7%',
        basePoints: 2000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'sony-ps5-pro',
    name: '소니 플레이스테이션 5 Pro (PS5 프로 2TB 국내정발)',
    modelCode: 'CFI-7022B01',
    brand: 'Sony',
    category: 'gaming',
    visualType: 'console',
    searchKeyword: '플레이스테이션 5 Pro PS5 프로 국내정발',
    rating: 4.9,
    reviewCount: 3120,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 1028000,
    avgPrice90d: 1098000,
    history90d: [
      { label: '90일전', coupang: 1118000, naver: 1118000, other: 1118000 },
      { label: '75일전', coupang: 1118000, naver: 1110000, other: 1115000 },
      { label: '60일전', coupang: 1105000, naver: 1098000, other: 1108000 },
      { label: '45일전', coupang: 1095000, naver: 1089000, other: 1095000 },
      { label: '30일전', coupang: 1088000, naver: 1075000, other: 1085000 },
      { label: '15일전', coupang: 1068000, naver: 1058000, other: 1072000 },
      { label: '오늘', coupang: 1052600, naver: 1032400, other: 1062000 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: 'PlayStation 공식 브랜드스토어',
        listPrice: 1118000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '네이버 신한/국민 5%',
        basePoints: 11180,
        membershipPoints: 25000,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 소니 공식점',
        listPrice: 1108000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/우리 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 내일도착'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 게임전문 공식총판',
        listPrice: 1118000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '스마일카드 5%',
        basePoints: 3000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 플레이스테이션 전문관',
        listPrice: 1118000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.04,
        cardName: 'SK페이 카드 4%',
        basePoints: 2000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'nintendo-switch-oled',
    name: '닌텐도 스위치 OLED 모델 본체 (화이트 국내정식발매)',
    modelCode: 'HEG-S-KAAAA',
    brand: 'Nintendo',
    category: 'gaming',
    visualType: 'console',
    searchKeyword: '닌텐도 스위치 OLED 화이트 정발',
    rating: 4.9,
    reviewCount: 24910,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 369000,
    avgPrice90d: 398000,
    history90d: [
      { label: '90일전', coupang: 415000, naver: 412000, other: 408000 },
      { label: '75일전', coupang: 409000, naver: 406000, other: 402000 },
      { label: '60일전', coupang: 402000, naver: 399000, other: 395000 },
      { label: '45일전', coupang: 398000, naver: 395000, other: 389000 },
      { label: '30일전', coupang: 392000, naver: 389000, other: 384000 },
      { label: '15일전', coupang: 385000, naver: 384000, other: 379000 },
      { label: '오늘', coupang: 374300, naver: 378100, other: 372000 }
    ],
    offers: [
      {
        mall: 'aliexpress',
        seller: '알리 K-베뉴 한국닌텐도 정발총판',
        listPrice: 388000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.04,
        cardName: '카카오페이/신한 4%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🇰🇷 국내발송 무료배송'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 한국닌텐도 정품',
        listPrice: 399000,
        wowDiscount: 5000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '국민/삼성카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'naver',
        seller: '대원샵 닌텐도 공식 브랜드스토어',
        listPrice: 405000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버카드 2%',
        basePoints: 4050,
        membershipPoints: 16200,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: '11st',
        seller: '11번가 게임 공식몰',
        listPrice: 402000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.04,
        cardName: '현대카드 4%',
        basePoints: 1500,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'lg-ultragear-27gr93u',
    name: 'LG전자 울트라기어 27GR93U 27인치 4K UHD 144Hz 게이밍 모니터',
    modelCode: '27GR93U',
    brand: 'LG전자',
    category: 'pc',
    visualType: 'monitor',
    searchKeyword: 'LG 울트라기어 27GR93U 4K 모니터',
    rating: 4.9,
    reviewCount: 4120,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 549000,
    avgPrice90d: 619000,
    history90d: [
      { label: '90일전', coupang: 649000, naver: 645000, other: 639000 },
      { label: '75일전', coupang: 639000, naver: 632000, other: 628000 },
      { label: '60일전', coupang: 625000, naver: 619000, other: 615000 },
      { label: '45일전', coupang: 612000, naver: 605000, other: 609000 },
      { label: '30일전', coupang: 599000, naver: 592000, other: 598000 },
      { label: '15일전', coupang: 589000, naver: 579000, other: 585000 },
      { label: '오늘', coupang: 569050, naver: 556200, other: 574000 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: 'LG전자 공식 브랜드스토어',
        listPrice: 629000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.07,
        cardName: '신한/국민/현대 7%',
        basePoints: 6290,
        membershipPoints: 22480,
        deliveryBadge: '🚚 LG 공식물류 무료배송'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 LG전자 공식',
        listPrice: 619000,
        wowDiscount: 20000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/우리카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 LG모니터 공식인증점',
        listPrice: 625000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.08,
        cardName: '스마일카드 8%',
        basePoints: 2000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: 'auction',
        seller: '옥션 LG디스플레이 전문관',
        listPrice: 629000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: '카드 즉시할인 7%',
        basePoints: 1500,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'lactofit-gold-300',
    name: '종근당건강 락토핏 골드 생유산균 50포 × 6통 (총 300포 대용량)',
    modelCode: '50포×6통',
    brand: '종근당건강',
    category: 'beauty',
    visualType: 'health',
    searchKeyword: '종근당건강 락토핏 골드 50포 6통',
    rating: 4.9,
    reviewCount: 89400,
    unitCount: 6,
    unitLabel: '통',
    allTimeLow: 49900,
    avgPrice90d: 56900,
    history90d: [
      { label: '90일전', coupang: 58900, naver: 58500, other: 59500 },
      { label: '75일전', coupang: 57900, naver: 57200, other: 58200 },
      { label: '60일전', coupang: 56500, naver: 56400, other: 57400 },
      { label: '45일전', coupang: 55800, naver: 55000, other: 56200 },
      { label: '30일전', coupang: 54900, naver: 54200, other: 55400 },
      { label: '15일전', coupang: 53500, naver: 53200, other: 54500 },
      { label: '오늘', coupang: 51900, naver: 50650, other: 52800 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: '종근당건강 공식 브랜드스토어',
        listPrice: 54500,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버카드 2%',
        basePoints: 545,
        membershipPoints: 2180,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 정품 직매입',
        listPrice: 53900,
        wowDiscount: 2000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'gmarket',
        seller: '종근당건강 공식 스마일배송',
        listPrice: 55900,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '유니버스 쿠폰 5%',
        basePoints: 300,
        membershipPoints: 0,
        deliveryBadge: '스마일배송 무료'
      },
      {
        mall: 'auction',
        seller: '옥션 종근당건강 공식몰',
        listPrice: 56200,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '카드할인 5%',
        basePoints: 250,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'lg-stanbyme-27',
    name: 'LG전자 스탠바이미 27인치 무빙스탠드 무선 스마트 스크린',
    modelCode: '27ART10CKPL',
    brand: 'LG전자',
    category: 'appliance',
    visualType: 'tv',
    searchKeyword: 'LG 스탠바이미 27ART10CKPL',
    rating: 4.9,
    reviewCount: 14820,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 889000,
    avgPrice90d: 979000,
    history90d: [
      { label: '90일전', coupang: 1020000, naver: 1010000, other: 1030000 },
      { label: '75일전', coupang: 999000, naver: 995000, other: 1005000 },
      { label: '60일전', coupang: 985000, naver: 979000, other: 989000 },
      { label: '45일전', coupang: 969000, naver: 962000, other: 975000 },
      { label: '30일전', coupang: 955000, naver: 948000, other: 960000 },
      { label: '15일전', coupang: 939000, naver: 929000, other: 945000 },
      { label: '오늘', coupang: 911050, naver: 896800, other: 921500 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: 'LG전자 공식 브랜드스토어',
        listPrice: 990000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.06,
        cardName: '신한/국민/삼성 6%',
        basePoints: 9300,
        membershipPoints: 24500,
        deliveryBadge: '🚚 LG 전문기사 무료설치'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓설치 LG 공식상품',
        listPrice: 979000,
        wowDiscount: 20000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '롯데/하나/국민 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓설치 희망일 지정 무료'
      },
      {
        mall: 'ssg',
        seller: 'SSG닷컴 LG전자 공식관',
        listPrice: 990000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: 'SSG페이 카드 7%',
        basePoints: 2000,
        membershipPoints: 0,
        deliveryBadge: '전문기사 무료설치'
      },
      {
        mall: 'lotteon',
        seller: '롯데하이마트 공식몰',
        listPrice: 995000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.07,
        cardName: '롯데카드 7%',
        basePoints: 3000,
        membershipPoints: 0,
        deliveryBadge: '무료설치'
      }
    ]
  },
  {
    id: 'kleenex-pure-soft-60',
    name: '크리넥스 3겹 순수소프트 천연펄프 롤화장지 30m × 30롤 × 2팩 (총 60롤)',
    modelCode: '30m×60롤',
    brand: '유한킴벌리',
    category: 'grocery',
    visualType: 'tissue',
    searchKeyword: '크리넥스 3겹 순수소프트 30m 30롤 2팩',
    rating: 4.9,
    reviewCount: 74300,
    unitCount: 60,
    unitLabel: '롤',
    allTimeLow: 33900,
    avgPrice90d: 39800,
    history90d: [
      { label: '90일전', coupang: 41900, naver: 42500, other: 41500 },
      { label: '75일전', coupang: 40500, naver: 41200, other: 40800 },
      { label: '60일전', coupang: 39800, naver: 39900, other: 39500 },
      { label: '45일전', coupang: 38900, naver: 39200, other: 38900 },
      { label: '30일전', coupang: 37900, naver: 38500, other: 38200 },
      { label: '15일전', coupang: 36900, naver: 37800, other: 37400 },
      { label: '오늘', coupang: 34400, naver: 35850, other: 36200 }
    ],
    offers: [
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 직매입',
        listPrice: 37900,
        wowDiscount: 3500,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 새벽도착'
      },
      {
        mall: 'naver',
        seller: '유한킴벌리 공식 브랜드스토어',
        listPrice: 38500,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버카드 2%',
        basePoints: 385,
        membershipPoints: 1540,
        deliveryBadge: '🚚 네이버 도착보장'
      },
      {
        mall: '11st',
        seller: '11번가 슈팅배송 유한킴벌리',
        listPrice: 38900,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.06,
        cardName: '장바구니 쿠폰 6%',
        basePoints: 300,
        membershipPoints: 0,
        deliveryBadge: '⚡ 슈팅배송 내일도착'
      },
      {
        mall: 'gmarket',
        seller: '유한킴벌리 스마일배송 공식관',
        listPrice: 38800,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '유니버스 쿠폰 5%',
        basePoints: 200,
        membershipPoints: 0,
        deliveryBadge: '스마일배송 무료'
      }
    ]
  },
  {
    id: 'sony-wh-1000xm5',
    name: '소니 WH-1000XM5 무선 노이즈캔슬링 헤드폰 (플래티넘 실버/블랙)',
    modelCode: 'WH-1000XM5',
    brand: 'Sony',
    category: 'digital',
    visualType: 'headphone',
    searchKeyword: '소니 WH-1000XM5 노이즈캔슬링 헤드폰',
    rating: 4.9,
    reviewCount: 12750,
    unitCount: 1,
    unitLabel: '개',
    allTimeLow: 359000,
    avgPrice90d: 405000,
    history90d: [
      { label: '90일전', coupang: 429000, naver: 425000, other: 418000 },
      { label: '75일전', coupang: 419000, naver: 415000, other: 409000 },
      { label: '60일전', coupang: 412000, naver: 408000, other: 399000 },
      { label: '45일전', coupang: 405000, naver: 402000, other: 392000 },
      { label: '30일전', coupang: 399000, naver: 396000, other: 388000 },
      { label: '15일전', coupang: 392000, naver: 389000, other: 379000 },
      { label: '오늘', coupang: 379050, naver: 374800, other: 364800 }
    ],
    offers: [
      {
        mall: 'aliexpress',
        seller: '알리 K-베뉴 소니코리아 정품인증점',
        listPrice: 384000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '토스/신한/국민 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🇰🇷 K-베뉴 국내발송 정품'
      },
      {
        mall: 'naver',
        seller: '소니코리아 공식 브랜드스토어',
        listPrice: 409000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.04,
        cardName: '네이버페이 카드 4%',
        basePoints: 4090,
        membershipPoints: 13700,
        deliveryBadge: '🚚 공식몰 무료배송'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 소니 공식',
        listPrice: 399000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/현대카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 소니 공식인증점',
        listPrice: 405000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.06,
        cardName: '스마일카드 6%',
        basePoints: 1500,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'nespresso-vertuo-pop',
    name: '네스프레소 버츄오 팝 캡슐 커피머신 + 웰컴 캡슐 12개 세트',
    modelCode: 'GCV2 / GDV2',
    brand: 'Nespresso',
    category: 'appliance',
    visualType: 'coffee',
    searchKeyword: '네스프레소 버츄오 팝 커피머신',
    rating: 4.8,
    reviewCount: 8320,
    unitCount: 1,
    unitLabel: '대',
    allTimeLow: 129000,
    avgPrice90d: 154000,
    history90d: [
      { label: '90일전', coupang: 169000, naver: 169000, other: 165000 },
      { label: '75일전', coupang: 162000, naver: 159000, other: 160000 },
      { label: '60일전', coupang: 155000, naver: 154000, other: 156000 },
      { label: '45일전', coupang: 149000, naver: 149000, other: 152000 },
      { label: '30일전', coupang: 145000, naver: 146000, other: 148000 },
      { label: '15일전', coupang: 139000, naver: 142000, other: 144000 },
      { label: '오늘', coupang: 132050, naver: 134550, other: 139000 }
    ],
    offers: [
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 네스프레소 정품',
        listPrice: 149000,
        wowDiscount: 10000,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '삼성/국민 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 내일도착'
      },
      {
        mall: 'naver',
        seller: '네스프레소 공식 브랜드스토어',
        listPrice: 149000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '신한/현대 5%',
        basePoints: 1490,
        membershipPoints: 5510,
        deliveryBadge: '🚚 네이버 도착보장 (+바우처 혜택)'
      },
      {
        mall: 'ssg',
        seller: 'SSG닷컴 네스프레소 공식관',
        listPrice: 149000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.06,
        cardName: 'SSG카드 6%',
        basePoints: 740,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 네스프레소 공식몰',
        listPrice: 149000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '카드할인 5%',
        basePoints: 1000,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'torriden-divein-serum-2pack',
    name: '토리든 다이브인 저분자 히알루론산 세럼 50ml × 2개 더블 기획세트',
    modelCode: '50ml×2개입',
    brand: '토리든',
    category: 'beauty',
    visualType: 'cosmetic',
    searchKeyword: '토리든 다이브인 세럼 50ml 2개 기획',
    rating: 4.9,
    reviewCount: 41600,
    unitCount: 2,
    unitLabel: '병',
    allTimeLow: 23900,
    avgPrice90d: 28500,
    history90d: [
      { label: '90일전', coupang: 29900, naver: 29800, other: 30500 },
      { label: '75일전', coupang: 29200, naver: 28900, other: 29900 },
      { label: '60일전', coupang: 28500, naver: 28000, other: 28900 },
      { label: '45일전', coupang: 27900, naver: 27500, other: 28400 },
      { label: '30일전', coupang: 27200, naver: 26800, other: 27900 },
      { label: '15일전', coupang: 26500, naver: 25900, other: 27200 },
      { label: '오늘', coupang: 25400, naver: 24150, other: 26500 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: '토리든 공식 브랜드스토어',
        listPrice: 26000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.02,
        cardName: '네이버페이 2%',
        basePoints: 260,
        membershipPoints: 1070,
        deliveryBadge: '🚚 네이버 도착보장 (+샘플 증정)'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓뷰티 직매입',
        listPrice: 26400,
        wowDiscount: 1000,
        shippingFee: 3000,
        freeShippingWithMembership: true,
        cardDiscountRate: 0,
        cardName: '',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓와우 무료배송'
      },
      {
        mall: 'ssg',
        seller: '시코르/SSG 뷰티 공식관',
        listPrice: 27500,
        wowDiscount: 0,
        shippingFee: 2500,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '뷰티쿠폰 5%',
        basePoints: 150,
        membershipPoints: 0,
        deliveryBadge: '3만원 이상 무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 토리든 공식점',
        listPrice: 27000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.03,
        cardName: '뷰티 카드할인 3%',
        basePoints: 200,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      }
    ]
  },
  {
    id: 'logitech-mx-master-3s',
    name: '로지텍 MX Master 3S 무소음 무선 마우스 (그래파이트 국내정품)',
    modelCode: 'MX Master 3S',
    brand: 'Logitech',
    category: 'pc',
    visualType: 'mouse',
    searchKeyword: '로지텍 MX Master 3S 국내정품',
    rating: 4.9,
    reviewCount: 22150,
    unitCount: 1,
    unitLabel: '개',
    allTimeLow: 114000,
    avgPrice90d: 134000,
    history90d: [
      { label: '90일전', coupang: 139000, naver: 139000, other: 136000 },
      { label: '75일전', coupang: 136000, naver: 135000, other: 134000 },
      { label: '60일전', coupang: 134000, naver: 132000, other: 131000 },
      { label: '45일전', coupang: 131000, naver: 129000, other: 129000 },
      { label: '30일전', coupang: 129000, naver: 127000, other: 126000 },
      { label: '15일전', coupang: 126000, naver: 124000, other: 123000 },
      { label: '오늘', coupang: 121600, naver: 118950, other: 122500 }
    ],
    offers: [
      {
        mall: 'naver',
        seller: '로지텍 코리아 공식 브랜드스토어',
        listPrice: 129000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.03,
        cardName: '네이버페이 3%',
        basePoints: 1290,
        membershipPoints: 4890,
        deliveryBadge: '🚚 네이버 도착보장 정품1년AS'
      },
      {
        mall: 'coupang',
        seller: '쿠팡 로켓배송 로지텍 공식',
        listPrice: 128000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: true,
        cardDiscountRate: 0.05,
        cardName: '국민/삼성카드 5%',
        basePoints: 0,
        membershipPoints: 0,
        deliveryBadge: '🚀 로켓배송 내일도착'
      },
      {
        mall: 'gmarket',
        seller: 'G마켓 로지텍 공식파트너',
        listPrice: 129000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.05,
        cardName: '스마일카드 5%',
        basePoints: 500,
        membershipPoints: 0,
        deliveryBadge: '무료배송'
      },
      {
        mall: '11st',
        seller: '11번가 슈팅배송 로지텍정품',
        listPrice: 129000,
        wowDiscount: 0,
        shippingFee: 0,
        freeShippingWithMembership: false,
        cardDiscountRate: 0.04,
        cardName: 'SK페이 4%',
        basePoints: 600,
        membershipPoints: 0,
        deliveryBadge: '⚡ 슈팅배송 무료'
      }
    ]
  }
];
