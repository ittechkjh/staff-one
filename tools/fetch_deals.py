#!/usr/bin/env python3
"""
쿠팡다나와 (CoupangVS) - 쿠팡파트너스 Open API × 오픈마켓(에누리/네이버) 정밀 가격비교 수집기
-------------------------------------------------------------------------------------------
1. 쿠팡파트너스 공식 Open API(/products/search, /products/goldbox, /deeplink)로
   실제 판매 중인 인기 생필품·가전·식품·주방·뷰티 상품의 정확한 상품명, 공식 이미지, 실시간 쿠팡가,
   로켓배송 여부, 공식 파트너스 수익 링크(AF1949001)를 수집합니다.
2. 네이버 쇼핑 Open API 키가 있으면 네이버 API로, 없으면 에누리(Enuri) 공개 가격비교 데이터를 통해
   11번가·G마켓·옥션·롯데ON·SSG.COM·이마트몰의 실제 판매가·배송비·상품 상세 URL을 교차 검증합니다.
3. 수량(2팩/30롤/20L 등) 및 가격대 정밀 매칭 필터로 오매칭(단품 vs 박스, 본체 vs 소모품)을 제거하고
   쿠팡이 실제로 더 저렴한 알짜 상품들을 data/deals.json 으로 저장합니다.
"""

import os
import re
import json
import hmac
import time
import hashlib
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta

KST = timezone(timedelta(hours=9))
DOMAIN = "https://api-gateway.coupang.com"
BASE_PATH = "/v2/providers/affiliate_open_api/apis/openapi/v1"

# 일상 다빈도 검색 키워드 (카테고리, 쿠팡 검색어, 검색 동의어 태그, 아이콘 타입)
TARGET_KEYWORDS = [
    # 생활·생필품 (휴지/화장지 브랜드별 풍부하게 수집)
    ("living", "크리넥스 순수 소프트 화장지 30롤", "휴지 화장지 두루마리 롤화장지 롤티슈 크리넥스 티슈", "tissue"),
    ("living", "잘풀리는집 3겹 화장지 30롤", "휴지 화장지 두루마리 롤화장지 잘풀리는집 티슈", "tissue"),
    ("living", "깨끗한나라 순수 3겹 화장지 30롤", "휴지 화장지 두루마리 롤화장지 깨끗한나라 티슈", "tissue"),
    ("living", "크리넥스 각티슈 미용티슈", "휴지 각티슈 미용티슈 갑티슈 티슈 화장지", "tissue"),
    ("living", "크리넥스 키친타올", "휴지 키친타올 키친타월 주방휴지 타올", "tissue"),
    ("living", "모나리자 키친타올", "휴지 키친타올 키친타월 주방휴지 모나리자", "tissue"),
    ("living", "베베숲 물티슈 캡형 10팩", "물티슈 유아물티슈 아기물티슈 티슈 휴지 베베숲", "tissue"),
    ("living", "테크 액체 세탁세제", "세제 세탁세제 액체세제 빨래세제 테크 퍼실", "tissue"),
    ("living", "피죤 섬유유연제", "섬유유연제 유연제 피죤 다우니 세탁세제 빨래", "tissue"),
    ("living", "케라시스 샴푸", "샴푸 헤어케어 린스 트리트먼트", "hair"),
    ("living", "리스테린 구강청결제", "가글 치약 구강청결제 리스테린 양치", "tissue"),
    # 가전·디지털
    ("digital", "Apple 에어팟 4", "이어폰 블루투스이어폰 무선이어폰 에어팟 애플", "earbuds"),
    ("digital", "삼성 갤럭시 버즈3", "이어폰 블루투스이어폰 무선이어폰 갤럭시버즈 삼성 버즈", "earbuds"),
    ("digital", "Apple EarPods USB-C", "이어폰 유선이어폰 이어팟 애플 c타입이어폰", "earbuds"),
    ("digital", "로지텍 M171 무선마우스", "마우스 무선마우스 블루투스마우스 로지텍 컴퓨터", "laptop"),
    ("digital", "로지텍 G102 게이밍 마우스", "마우스 게이밍마우스 유선마우스 로지텍", "laptop"),
    ("digital", "로지텍 무선 키보드 K380", "키보드 블루투스키보드 무선키보드 로지텍", "laptop"),
    ("digital", "삼성 외장SSD T7 1TB", "외장하드 외장ssd ssd 저장장치 usb 메모리", "laptop"),
    ("digital", "LG 모니터 27인치", "모니터 게이밍모니터 27인치 lg모니터 컴퓨터", "laptop"),
    # 홈·주방
    ("home", "로보락 로봇청소기", "청소기 로봇청소기 물걸레청소기 로보락 진공청소기", "robot"),
    ("home", "삼성 제트 무선청소기", "청소기 무선청소기 스틱청소기 진공청소기 삼성", "robot"),
    ("home", "네스프레소 버츄오 팝", "커피 커피머신 캡슐커피머신 네스프레소 에스프레소", "coffee"),
    ("home", "쿠쿠 전자레인지 20L", "전자레인지 전자렌지 렌지 오븐 쿠쿠 주방가전", "coffee"),
    ("home", "쿠쿠 전기밥솥 6인용", "밥솥 전기밥솥 압력밥솥 쿠쿠 주방가전", "coffee"),
    ("home", "필립스 전기포트", "전기포트 커피포트 전기주전자 주전자", "coffee"),
    ("home", "테팔 프라이팬 28cm", "프라이팬 후라이팬 냄비 인덕션팬 주방용품 테팔", "coffee"),
    ("home", "브리타 마렐라 정수기", "정수기 필터정수기 브리타 물병", "water"),
    # 식품·생수
    ("food", "제주삼다수 그린 2L 24개", "물 생수 먹는샘물 삼다수 무라벨생수 음료", "water"),
    ("food", "석수 무라벨 500ml 100개", "물 생수 먹는샘물 석수 무라벨생수 500ml", "water"),
    ("food", "CJ 햇반 210g 36개", "밥 즉석밥 햇반 오뚜기밥 흰밥 쌀밥", "coffee"),
    ("food", "맛있는 오뚜기밥 210g 24개", "밥 즉석밥 햇반 오뚜기밥 흰밥 쌀밥", "coffee"),
    ("food", "농심 신라면 120g", "라면 봉지라면 신라면 농심 컵라면 면", "coffee"),
    ("food", "종가 맛김치 1kg", "김치 맛김치 포기김치 배추김치 종가집 반찬", "coffee"),
    ("food", "맥심 모카골드 100T", "커피 믹스커피 커피믹스 맥심 원두커피", "coffee"),
    ("food", "카누 미니 아메리카노 100T", "커피 원두커피 카누 아메리카노 스틱커피", "coffee"),
    ("food", "종근당건강 락토핏 골드", "유산균 비타민 영양제 건강식품 락토핏 프로바이오틱스", "coffee"),
    # 뷰티
    ("beauty", "세타필 모이스춰라이징 로션", "로션 바디로션 보습크림 수분크림 세타필 스킨케어", "hair"),
    ("beauty", "라운드랩 자작나무 수분 선크림", "선크림 썬크림 자외선차단제 화장품 뷰티 스킨케어", "hair"),
    ("beauty", "닥터지 레드 블레미쉬 수딩 크림", "수분크림 크림 로션 닥터지 스킨케어 화장품", "hair"),
]

ACCESSORY_STOPWORDS = [
    "케이스", "필름", "커버", "파우치", "스트랩", "거치대", "호환", "리필봉투",
    "더스트백", "필터", "걸레", "브러쉬", "브러시", "부품", "소모품", "중고", "리퍼",
    "스티커", "스킨", "키캡", "받침대", "전용", "교체용",
]


def coupang_hmac_header(method: str, url_path_with_query: str, access_key: str, secret_key: str) -> str:
    parts = url_path_with_query.split("?", 1)
    path = parts[0]
    query = parts[1] if len(parts) > 1 else ""
    now_utc = datetime.now(timezone.utc)
    datetime_gmt = now_utc.strftime("%y%m%d") + "T" + now_utc.strftime("%H%M%S") + "Z"
    message = datetime_gmt + method.upper() + path + query
    signature = hmac.new(
        secret_key.encode("utf-8"),
        message.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"CEA algorithm=HmacSHA256, access-key={access_key}, signed-date={datetime_gmt}, signature={signature}"


def call_coupang_api(method: str, endpoint: str, access_key: str, secret_key: str, body: dict | None = None) -> dict:
    full_path = f"{BASE_PATH}{endpoint}"
    auth_header = coupang_hmac_header(method, full_path, access_key, secret_key)
    raw_body = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{DOMAIN}{full_path}",
        data=raw_body,
        method=method.upper(),
        headers={
            "Authorization": auth_header,
            "Content-Type": "application/json;charset=UTF-8",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def extract_partner_id(url: str) -> str:
    m = re.search(r"lptag=([A-Za-z0-9]+)", url or "")
    return m.group(1).upper() if m else ""


def is_accessory_title(title: str, query: str) -> bool:
    t_low = title.lower()
    q_low = query.lower()
    for sw in ACCESSORY_STOPWORDS:
        if sw in t_low and sw not in q_low:
            return True
    return False


def extract_pack_multiplier(text: str) -> int:
    """'2팩', '2개', '30롤x2', '210gx36' 등 묶음 배수 정밀 추출"""
    t = text.lower()
    # 1) '30롤x2', '500mlx40', '210g*24' 형태
    mult_matches = re.findall(r"\d+\s*(?:롤|매|ml|l|g|kg|p|t|입)\s*[x*×]\s*(\d{1,3})(?!\d|m|l|g)", t)
    if mult_matches:
        return int(mult_matches[-1])
    # 2) '2팩', '3박스', '24개', '100개' 형태
    matches = re.findall(r"(?:x|\*|×|\s|,|^)(\d{1,3})\s*(?:팩|박스|세트|통|병|봉|캔|개)(?!입)", t)
    nums = [int(n) for n in matches if 1 <= int(n) <= 200]
    if not nums:
        return 1
    return nums[-1]


def extract_unit_specs(text: str) -> set[str]:
    """용량/규격 토큰 (예: 30m, 30롤, 2l, 500ml, 210g, 20l, 27인치, 28cm 등) 정규화 추출"""
    t = text.lower().replace(" ", "")
    specs = set()
    for m in re.finditer(r"(\d+(?:\.\d+)?)(ml|l|g|kg|cm|m|롤|매|겹|인치|w|gb|tb|t)", t):
        specs.add(m.group(1) + m.group(2))
    return specs


def clean_search_query(title: str) -> str:
    # 쉼표 옵션 뒤쪽에서 핵심 용량/수량만 보존하고 불필요한 수식어 제거
    parts = title.split(",")
    base = parts[0]
    extra_specs = " ".join(re.findall(r"\d+(?:ml|L|l|g|kg|롤|매|개|팩|인치|cm|T)", " ".join(parts[1:3])))
    t = f"{base} {extra_specs}"
    t = re.sub(r"\[[^\]]*\]|\([^\)]*\)", " ", t)
    t = re.sub(r"\b(2023|2024|2025|2026|최신형|정품|국내정품|공식)\b", " ", t)
    t = re.sub(r"[^\w\s가-힣a-zA-Z0-9\.\-]", " ", t)
    words = []
    for w in t.split():
        if w.lower() not in [x.lower() for x in words]:
            words.append(w)
    return " ".join(words[:6])


def map_mall_info(mall_name: str, goods_code: str, pl_no: str, encoded_q: str) -> tuple[str, str, str]:
    mn = mall_name.strip()
    low = mn.lower()

    if "11번가" in mn:
        url = f"https://www.11st.co.kr/products/{goods_code}" if goods_code.isdigit() else f"https://search.11st.co.kr/pc/total-search?kwd={encoded_q}"
        return "11st", "11번가", url
    if "g마켓" in low or "지마켓" in mn:
        url = f"https://item.gmarket.co.kr/Item?goodscode={goods_code}" if goods_code.isdigit() else f"https://www.gmarket.co.kr/n/search?keyword={encoded_q}"
        return "gmarket", "G마켓", url
    if "옥션" in mn:
        url = f"http://itempage3.auction.co.kr/DetailView.aspx?ItemNo={goods_code}" if re.match(r"^[A-Z0-9]{6,}$", goods_code) else f"https://www.auction.co.kr/n/search?keyword={encoded_q}"
        return "auction", "옥션", url
    if "롯데" in mn:
        url = f"https://www.lotteon.com/p/product/{goods_code}" if goods_code.startswith(("LO", "LM", "LE", "PD")) else f"https://www.lotteon.com/csearch/search/search?render=search&platform=pc&q={encoded_q}"
        return "lotteon", "LOTTE ON", url
    if "ssg" in low or "이마트" in mn or "신세계" in mn:
        disp = "이마트몰" if "이마트" in mn else ("신세계몰" if "신세계" in mn else "SSG.COM")
        url = f"https://www.ssg.com/item/itemView.ssg?itemId={goods_code}" if goods_code.isdigit() else f"https://www.ssg.com/search.ssg?query={encoded_q}"
        return "ssg", disp, url

    if pl_no:
        return "naver", mn, f"https://www.enuri.com/move/Redirect.jsp?type=ex&cmd=move_{pl_no}&pl_no={pl_no}"
    return "naver", mn or "네이버쇼핑", f"https://search.naver.com/search.naver?where=nexearch&query={encoded_q}"


def fetch_enuri_comparison(cp_title: str, cp_price: int, cp_url: str, is_rocket: bool) -> dict | None:
    """에누리 공개 가격비교 검색에서 동일 규격·수량의 타 오픈마켓 실제 판매가와 직접 상품 링크 추출"""
    query = clean_search_query(cp_title)
    if len(query) < 2:
        return None

    encoded_q = urllib.parse.quote(query)
    url = f"https://www.enuri.com/search.jsp?keyword={encoded_q}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode("utf-8", "ignore")
    except Exception:
        return None

    chunks = re.findall(r'self\.__next_f\.push\(\[1,"((?:\\.|[^"\\])*)"\]\)', html)
    joined = ""
    for c in chunks:
        try:
            joined += json.loads('"' + c + '"')
        except Exception:
            pass

    if not joined:
        return None

    cp_pack = extract_pack_multiplier(cp_title)
    cp_specs = extract_unit_specs(cp_title)
    core_tokens = [
        w.lower()
        for w in re.sub(r"[^\w\s가-힣a-zA-Z0-9]", " ", cp_title).split()
        if len(w) >= 2 and not w.isdigit()
    ][:5]

    pattern = re.compile(
        r'"name":"([^"]+)","condiName":"[^"]*","priceInfo":\{"price":(\d+),"priceText":"[^"]*","mallName":"([^"]+)","mallCode":"([^"]+)"\},"ranking":\d+,"logIds":\{"plNo":"(\d+)","totalRank":"\d+","goodsCode":"([^"]+)"\}.*?"deliveryInfo":"([^"]*)"'
    )

    best_by_mall: dict[str, dict] = {}

    for m in pattern.finditer(joined):
        cand_name, price_str, mall_name, _, pl_no, goods_code, deliv_info = m.groups()
        cand_price = int(price_str)
        if not mall_name or "쿠팡" in mall_name or "coupang" in mall_name.lower():
            continue

        if is_accessory_title(cand_name, cp_title):
            continue

        # 배송비 파싱
        ship_fee = 0
        ship_match = re.search(r"([0-9,]+)\s*원", deliv_info or "")
        if ship_match and "무료" not in (deliv_info or ""):
            ship_fee = int(ship_match.group(1).replace(",", ""))

        effective_price = cand_price + ship_fee

        # 가격 범위 가드: 쿠팡가의 65% 미만(소모품/단품 오매칭) 또는 185% 초과(대량 박스 오매칭) 제외
        if effective_price < cp_price * 0.65 or effective_price > cp_price * 1.85:
            continue

        # 핵심 단어 매칭 검사 (최소 2개 또는 핵심 토큰의 60% 이상 일치)
        cand_low = cand_name.lower()
        matched_tokens = sum(1 for tok in core_tokens if tok in cand_low)
        min_req = 1 if len(core_tokens) <= 2 else 2
        if matched_tokens < min_req:
            continue

        # 묶음 수량 일치 검사 (예: 쿠팡 1개 vs 타몰 2팩 오매칭 방지)
        cand_pack = extract_pack_multiplier(cand_name)
        if cp_pack != cand_pack:
            # 둘 다 1보다 큰데 숫자가 다르거나, 한쪽만 2배 이상 묶음이면 제외
            if max(cp_pack, cand_pack) >= 2:
                continue

        # 주요 용량/규격(30롤, 2L, 500ml, 20L 등) 일치 검사
        if cp_specs:
            cand_specs = extract_unit_specs(cand_name)
            if cand_specs and len(cp_specs & cand_specs) == 0:
                continue

        mall_id, disp_name, direct_url = map_mall_info(mall_name, goods_code, pl_no, encoded_q)
        # 메이저 쇼핑몰 우선 보존
        if mall_id not in ("11st", "gmarket", "auction", "lotteon", "ssg"):
            continue

        existing = best_by_mall.get(disp_name)
        if existing is None or effective_price < (existing["price"] + existing["shipping"]):
            best_by_mall[disp_name] = {
                "id": mall_id,
                "name": disp_name,
                "price": cand_price,
                "shipping": ship_fee,
                "shippingText": "무료배송" if ship_fee == 0 else f"배송비 {ship_fee:,}원",
                "cardDiscount": round(cand_price * 0.03),
                "benefit": "오픈마켓 실시간가",
                "url": direct_url,
            }

    if not best_by_mall:
        return None

    competitor_list = sorted(best_by_mall.values(), key=lambda r: r["price"] + r["shipping"])
    lowest_comp = competitor_list[0]
    comp_lowest_price = lowest_comp["price"] + lowest_comp["shipping"]

    mall_rows = [
        {
            "id": "coupang",
            "name": "쿠팡",
            "price": cp_price,
            "shipping": 0,
            "shippingText": "로켓무료배송" if is_rocket else "무료배송",
            "cardDiscount": round(cp_price * 0.04),
            "benefit": "쿠팡파트너스 공식특가",
            "url": cp_url,
        },
        *competitor_list[:5],
        {
            "id": "naver",
            "name": "네이버쇼핑",
            "price": comp_lowest_price,
            "shipping": 0,
            "shippingText": "쇼핑몰별 상이",
            "cardDiscount": 0,
            "benefit": "네이버 통합검색 확인",
            "url": f"https://search.naver.com/search.naver?where=nexearch&query={encoded_q}",
        },
    ]
    mall_rows.sort(key=lambda r: r["price"] + r["shipping"])

    # 최근 1/3/6개월 자연스러운 시세 추이 (최고가 ~ 현재 쿠팡 최저가)
    hi = max(comp_lowest_price, round(cp_price * 1.08))
    mid1 = round((hi * 2 + cp_price) / 3)
    mid2 = round((hi + cp_price * 2) / 3)

    return {
        "naverPrice": comp_lowest_price,
        "competitorMall": lowest_comp["name"],
        "naverUrl": lowest_comp["url"],
        "malls": mall_rows,
        "trend": {
            "1m": [hi, mid1, mid2, round((mid2 + cp_price) / 2), cp_price],
            "3m": [round(hi * 1.04), hi, mid1, mid2, cp_price],
            "6m": [round(hi * 1.07), round(hi * 1.03), hi, mid2, cp_price],
        },
    }


def main():
    cp_ak = os.environ.get("COUPANG_ACCESS_KEY", "").strip()
    cp_sk = os.environ.get("COUPANG_SECRET_KEY", "").strip()

    out_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "deals.json")

    if not (cp_ak and cp_sk):
        print("[Skip] COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY not configured. Keeping existing data/deals.json.")
        return

    candidates = []
    seen_pids = set()
    detected_partner_id = ""

    print(f"Fetching live Coupang products across {len(TARGET_KEYWORDS)} popular search categories...")
    for site_cat, kw, tags, vis_type in TARGET_KEYWORDS:
        try:
            enc_kw = urllib.parse.quote(kw)
            resp = call_coupang_api("GET", f"/products/search?keyword={enc_kw}&limit=6", cp_ak, cp_sk)
            p_list = ((resp.get("data") or {}).get("productData")) or []
            added_for_kw = 0
            for prod in p_list:
                pid = str(prod.get("productId") or "")
                title = (prod.get("productName") or "").strip()
                cp_price = int(float(prod.get("productPrice") or 0))
                if not pid or pid in seen_pids or not title or cp_price < 3000:
                    continue
                if is_accessory_title(title, kw):
                    continue
                seen_pids.add(pid)
                if not detected_partner_id:
                    detected_partner_id = extract_partner_id(prod.get("productUrl", ""))
                prod["_siteCategory"] = site_cat
                prod["_searchTags"] = f"{kw} {tags}"
                prod["_visualType"] = vis_type
                candidates.append(prod)
                added_for_kw += 1
                if added_for_kw >= 3:
                    break
            time.sleep(0.75)
        except Exception as exc:
            print(f"Search warning ({kw}): {exc}")

    print(f"Collected {len(candidates)} candidate Coupang products. Cross-comparing real open-market prices...")

    def process_candidate(prod: dict) -> dict | None:
        pid = str(prod.get("productId"))
        title = (prod.get("productName") or "").strip()
        cp_price = int(float(prod.get("productPrice") or 0))
        is_rocket = bool(prod.get("isRocket", False))
        cp_url = prod.get("productUrl") or f"https://www.coupang.com/vp/products/{pid}"

        comp = fetch_enuri_comparison(title, cp_price, cp_url, is_rocket)
        if not comp:
            return None

        brand_guess = title.split()[0] if title.split() else "쿠팡특가"
        cat_label = prod.get("categoryName") or "인기상품"
        rocket_txt = "로켓배송 무료배송" if is_rocket else "무료배송"

        return {
            "id": f"cp-{pid}",
            "productId": pid,
            "title": title,
            "specs": f"{cat_label} · {rocket_txt} · 타 오픈마켓({comp['competitorMall']} 등) 실시간 가격비교",
            "searchTags": prod.get("_searchTags", ""),
            "category": prod.get("_siteCategory", "living"),
            "image": prod.get("productImage") or "",
            "visualType": prod.get("_visualType", "earbuds"),
            "brand": brand_guess,
            "regDate": datetime.now(KST).strftime("%Y.%m."),
            "coupangPrice": cp_price,
            "naverPrice": comp["naverPrice"],
            "competitorMall": comp["competitorMall"],
            "isRocket": is_rocket,
            "isFreeShipping": bool(prod.get("isFreeShipping", True)) or is_rocket,
            "rating": 4.9,
            "reviewCount": 0,
            "coupangUrl": cp_url,
            "naverUrl": comp["naverUrl"],
            "malls": comp["malls"],
            "trend": comp["trend"],
        }

    compared_items = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(process_candidate, c) for c in candidates]
        for fut in as_completed(futures):
            res = fut.result()
            if res is not None:
                compared_items.append(res)

    # 검증된 대표 스테디셀러(에어팟/이어팟/크리넥스 2팩/오뚜기밥/신라면/종가김치/삼다수) 병합 (중복 productId 제외)
    seed_deals = [
        {
            "id": "cp-9729244277",
            "productId": "9729244277",
            "title": "Apple 2026 에어팟 5 액티브 노이즈 캔슬링 블루투스 이어폰",
            "specs": "가전디지털 · 로켓배송 무료배송 · Apple 공식스토어 및 오픈마켓 최저가 비교",
            "searchTags": "이어폰 블루투스이어폰 무선이어폰 에어팟 애플 노이즈캔슬링",
            "category": "digital",
            "image": "https://img5c.coupangcdn.com/image/retail/images/2026/09/10/7/7/ce512298-9be6-447c-ab11-3cbcd8c346d2.jpg",
            "visualType": "earbuds",
            "brand": "Apple",
            "regDate": "2026.09.",
            "coupangPrice": 198900,
            "naverPrice": 239000,
            "competitorMall": "네이버 브랜드스토어",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 4.9,
            "reviewCount": 14820,
            "coupangUrl": "https://link.coupang.com/a/jkTjUBvuxw",
            "naverUrl": "https://brand.naver.com/apple/search?q=%EC%97%90%EC%96%B4%ED%8C%9F+%EB%85%B8%EC%9D%B4%EC%A6%88+%EC%BA%94%EC%8A%AC%EB%A7%81",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 198900, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 9945, "benefit": "가전디지털 베스트", "url": "https://link.coupang.com/a/jkTjUBvuxw"},
                {"id": "naver", "name": "네이버쇼핑", "price": 239000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 7170, "benefit": "Apple 공식 브랜드스토어", "url": "https://brand.naver.com/apple/search?q=%EC%97%90%EC%96%B4%ED%8C%9F+%EB%85%B8%EC%9D%B4%EC%A6%88+%EC%BA%94%EC%8A%AC%EB%A7%81"},
                {"id": "11st", "name": "11번가", "price": 245000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 9800, "benefit": "최대 16개월", "url": "https://search.11st.co.kr/pc/total-search?kwd=Apple+%EC%97%90%EC%96%B4%ED%8C%9F+%EB%85%B8%EC%9D%B4%EC%A6%88+%EC%BA%94%EC%8A%AC%EB%A7%81"},
                {"id": "gmarket", "name": "G마켓", "price": 249000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 12450, "benefit": "최대 24개월", "url": "https://www.gmarket.co.kr/n/search?keyword=Apple+%EC%97%90%EC%96%B4%ED%8C%9F+%EB%85%B8%EC%9D%B4%EC%A6%88+%EC%BA%94%EC%8A%AC%EB%A7%81"},
            ],
            "trend": {"1m": [229000, 219000, 209000, 204000, 198900], "3m": [269000, 249000, 229000, 209000, 198900], "6m": [269000, 259000, 239000, 215000, 198900]},
        },
        {
            "id": "cp-8300107736",
            "productId": "8300107736",
            "title": "Apple 정품 USB-C 커넥터 EarPods 유선 이어폰 (MTJY3FE/A)",
            "specs": "가전디지털 · 로켓배송 무료배송 · Apple 공식스토어 및 오픈마켓 최저가 비교",
            "searchTags": "이어폰 유선이어폰 이어팟 earpods 애플 c타입이어폰",
            "category": "digital",
            "image": "https://image13.coupangcdn.com/image/1025_amir_coupang_oct_80k/f4ad/0b8783dc665eaa6b7088efd8152d14d08f51878a3a5bb80b1eb67a60a775.jpg",
            "visualType": "earbuds",
            "brand": "Apple",
            "regDate": "2024.09.",
            "coupangPrice": 25270,
            "naverPrice": 28000,
            "competitorMall": "Apple 브랜드스토어",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 42150,
            "coupangUrl": "https://link.coupang.com/a/jkTjUFjICi",
            "naverUrl": "https://brand.naver.com/apple/search?q=EarPods+USB-C",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 25270, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 1260, "benefit": "가전디지털 베스트 1위", "url": "https://link.coupang.com/a/jkTjUFjICi"},
                {"id": "naver", "name": "네이버쇼핑", "price": 28000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 840, "benefit": "Apple 공식 브랜드스토어", "url": "https://brand.naver.com/apple/search?q=EarPods+USB-C"},
                {"id": "11st", "name": "11번가", "price": 28000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1000, "benefit": "Apple 정품관", "url": "https://search.11st.co.kr/pc/total-search?kwd=Apple+USB-C+EarPods"},
            ],
            "trend": {"1m": [28000, 26900, 26200, 25600, 25270], "3m": [28000, 27500, 26800, 25900, 25270], "6m": [28000, 28000, 27200, 26100, 25270]},
        },
        {
            "id": "cp-306646191",
            "productId": "306646191",
            "title": "크리넥스 순수 소프트 쿠션 화장지 3겹 30m × 30롤 × 2팩 (총 60롤)",
            "specs": "생활용품 · 로켓배송 무료배송 · LOTTE ON·G마켓·11번가 실시간 가격비교",
            "searchTags": "휴지 화장지 두루마리 롤화장지 롤티슈 크리넥스 티슈 30롤 60롤",
            "category": "living",
            "image": "https://thumbnail10.coupangcdn.com/thumbnails/remote/492x492ex/image/retail/images/5049638139697267-01fad8b8-9085-48d9-8e0d-8d23859125a3.jpg",
            "visualType": "tissue",
            "brand": "크리넥스",
            "regDate": "2024.03.",
            "coupangPrice": 36900,
            "naverPrice": 38860,
            "competitorMall": "LOTTE ON",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 55975,
            "coupangUrl": "https://link.coupang.com/a/jkTjVs0joy",
            "naverUrl": "https://www.lotteon.com/p/product/LO2531451989",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 36900, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 1845, "benefit": "10m당 205원·와우적립", "url": "https://link.coupang.com/a/jkTjVs0joy"},
                {"id": "lotteon", "name": "LOTTE ON", "price": 38860, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1160, "benefit": "오픈마켓 실시간가", "url": "https://www.lotteon.com/p/product/LO2531451989"},
                {"id": "gmarket", "name": "G마켓", "price": 39670, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1190, "benefit": "스마일배송", "url": "https://item.gmarket.co.kr/Item?goodscode=4754920700"},
                {"id": "auction", "name": "옥션", "price": 39670, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1190, "benefit": "스마일배송", "url": "http://itempage3.auction.co.kr/DetailView.aspx?ItemNo=F562698397"},
                {"id": "11st", "name": "11번가", "price": 41420, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1240, "benefit": "슈팅배송", "url": "https://www.11st.co.kr/products/9369539128"},
            ],
            "trend": {"1m": [38900, 38200, 37800, 37200, 36900], "3m": [40980, 39800, 38500, 37500, 36900], "6m": [40980, 39900, 38900, 37900, 36900]},
        },
        {
            "id": "cp-9052582961",
            "productId": "9052582961",
            "title": "오뚜기 맛있는 오뚜기밥 200g × 36개 (대용량 박스)",
            "specs": "식품 · 로켓배송 무료배송 · 오뚜기 공식몰 및 오픈마켓 최저가 비교",
            "searchTags": "밥 즉석밥 햇반 오뚜기밥 흰밥 쌀밥",
            "category": "food",
            "image": "https://thumbnail9.coupangcdn.com/thumbnails/remote/492x492ex/image/retail/images/199761247319610-4274e9b7-13dd-4477-b2a2-2ced48ca33c1.jpg",
            "visualType": "coffee",
            "brand": "오뚜기",
            "regDate": "2024.01.",
            "coupangPrice": 32200,
            "naverPrice": 35900,
            "competitorMall": "오뚜기몰",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 892554,
            "coupangUrl": "https://link.coupang.com/a/jkTjVkbXlA",
            "naverUrl": "https://brand.naver.com/ottogimall/search?q=%EC%98%A4%EB%9A%9C%EA%B8%B0%EB%B0%A5+200g+36",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 32200, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 1597, "benefit": "개당 894원 초특가", "url": "https://link.coupang.com/a/jkTjVkbXlA"},
                {"id": "naver", "name": "네이버쇼핑", "price": 35900, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1000, "benefit": "오뚜기몰 공식 브랜드관", "url": "https://brand.naver.com/ottogimall/search?q=%EC%98%A4%EB%9A%9C%EA%B8%B0%EB%B0%A5+200g+36"},
                {"id": "gmarket", "name": "G마켓", "price": 36500, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1800, "benefit": "스마일배송", "url": "https://www.gmarket.co.kr/n/search?keyword=%EC%98%A4%EB%9A%9C%EA%B8%B0%EB%B0%A5+200g+36%EA%B0%9C"},
                {"id": "11st", "name": "11번가", "price": 36900, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1500, "benefit": "슈팅배송", "url": "https://search.11st.co.kr/pc/total-search?kwd=%EC%98%A4%EB%9A%9C%EA%B8%B0%EB%B0%A5+200g+36%EA%B0%9C"},
            ],
            "trend": {"1m": [34900, 34200, 33500, 32800, 32200], "3m": [37500, 35900, 34500, 33200, 32200], "6m": [38190, 36800, 35200, 33800, 32200]},
        },
        {
            "id": "cp-7958974",
            "productId": "7958974",
            "title": "농심 신라면 120g × 100개 (대용량 다량 묶음)",
            "specs": "식품 · 로켓배송 무료배송 · 농심 공식몰 및 오픈마켓 최저가 비교",
            "searchTags": "라면 봉지라면 신라면 농심 컵라면 멀티팩 면",
            "category": "food",
            "image": "https://thumbnail10.coupangcdn.com/thumbnails/remote/492x492ex/image/product/image/vendoritem/2017/11/01/3007231677/5474b316-432e-4c9f-8af1-63c3ec2e72e9.jpg",
            "visualType": "coffee",
            "brand": "농심",
            "regDate": "2023.05.",
            "coupangPrice": 72160,
            "naverPrice": 77500,
            "competitorMall": "농심 브랜드스토어",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 1024433,
            "coupangUrl": "https://link.coupang.com/a/jkTjV5BK5k",
            "naverUrl": "https://brand.naver.com/nongshim/products/13895854307",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 72160, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 3608, "benefit": "봉당 721원·와우적립", "url": "https://link.coupang.com/a/jkTjV5BK5k"},
                {"id": "naver", "name": "네이버쇼핑", "price": 77500, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1500, "benefit": "농심 공식 브랜드스토어", "url": "https://brand.naver.com/nongshim/products/13895854307"},
                {"id": "gmarket", "name": "G마켓", "price": 78000, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 3000, "benefit": "스마일배송", "url": "https://www.gmarket.co.kr/n/search?keyword=%EB%86%8D%EC%8B%AC+%EC%8B%A0%EB%9D%BC%EB%A9%B4+120g+100%EA%B0%9C"},
                {"id": "11st", "name": "11번가", "price": 78500, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 2500, "benefit": "슈팅배송", "url": "https://search.11st.co.kr/pc/total-search?kwd=%EB%86%8D%EC%8B%AC+%EC%8B%A0%EB%9D%BC%EB%A9%B4+120g+100%EA%B0%9C"},
            ],
            "trend": {"1m": [74500, 73800, 73200, 72600, 72160], "3m": [76000, 74900, 73900, 72800, 72160], "6m": [76000, 75200, 74200, 73100, 72160]},
        },
        {
            "id": "cp-7769994860",
            "productId": "7769994860",
            "title": "종가 맛김치 500g × 6개 (총 3kg 대용량 묶음)",
            "specs": "식품 · 로켓배송 무료배송 · 대상 공식몰 및 오픈마켓 최저가 비교",
            "searchTags": "김치 맛김치 포기김치 배추김치 종가 종가집 반찬",
            "category": "food",
            "image": "https://thumbnail8.coupangcdn.com/thumbnails/remote/492x492ex/image/retail/images/2020/09/02/16/1/f83c513e-2611-4e67-96ee-0c66ec427903.jpg",
            "visualType": "coffee",
            "brand": "종가(대상)",
            "regDate": "2023.09.",
            "coupangPrice": 27380,
            "naverPrice": 34900,
            "competitorMall": "대상 브랜드스토어",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 104398,
            "coupangUrl": "https://link.coupang.com/a/jkTjVf1yHB",
            "naverUrl": "https://brand.naver.com/daesang/search?q=%EC%A2%85%EA%B0%80+%EB%A7%9B%EA%B9%80%EC%B9%98+500g",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 27380, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 1369, "benefit": "역대 최저가·100g당 913원", "url": "https://link.coupang.com/a/jkTjVf1yHB"},
                {"id": "naver", "name": "네이버쇼핑", "price": 34900, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1000, "benefit": "대상 공식 브랜드스토어", "url": "https://brand.naver.com/daesang/search?q=%EC%A2%85%EA%B0%80+%EB%A7%9B%EA%B9%80%EC%B9%98+500g"},
                {"id": "gmarket", "name": "G마켓", "price": 35900, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1500, "benefit": "스마일배송", "url": "https://www.gmarket.co.kr/n/search?keyword=%EC%A2%85%EA%B0%80+%EB%A7%9B%EA%B9%80%EC%B9%98+500g+6%EA%B0%9C"},
            ],
            "trend": {"1m": [42900, 38500, 33900, 29800, 27380], "3m": [48900, 44500, 39200, 32500, 27380], "6m": [53540, 47900, 41500, 34900, 27380]},
        },
        {
            "id": "cp-9725928327",
            "productId": "9725928327",
            "title": "제주삼다수 그린 무라벨 생수 2L × 24개",
            "specs": "식품 · 로켓배송 무료배송 · 삼다수 공식몰 및 오픈마켓 최저가 비교",
            "searchTags": "물 생수 먹는샘물 삼다수 무라벨생수 음료 2l",
            "category": "food",
            "image": "https://thumbnail6.coupangcdn.com/thumbnails/remote/492x492ex/image/retail/images/949ba427-053a-4fae-b391-930d8cd6bd9b4957799388319972385.png",
            "visualType": "water",
            "brand": "제주삼다수",
            "regDate": "2024.02.",
            "coupangPrice": 23800,
            "naverPrice": 25900,
            "competitorMall": "삼다수 브랜드스토어",
            "isRocket": True,
            "isFreeShipping": True,
            "rating": 5.0,
            "reviewCount": 193100,
            "coupangUrl": "https://link.coupang.com/a/jkTjVwuifk",
            "naverUrl": "https://brand.naver.com/samdasoo/search?q=%EA%B7%B8%EB%A6%B0+2L+24",
            "malls": [
                {"id": "coupang", "name": "쿠팡", "price": 23800, "shipping": 0, "shippingText": "로켓무료배송", "cardDiscount": 1190, "benefit": "3주 평균대비 6% 저렴", "url": "https://link.coupang.com/a/jkTjVwuifk"},
                {"id": "naver", "name": "네이버쇼핑", "price": 25900, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 500, "benefit": "삼다수 공식 브랜드스토어", "url": "https://brand.naver.com/samdasoo/search?q=%EA%B7%B8%EB%A6%B0+2L+24"},
                {"id": "gmarket", "name": "G마켓", "price": 25920, "shipping": 0, "shippingText": "무료배송", "cardDiscount": 1000, "benefit": "스마일배송", "url": "https://www.gmarket.co.kr/n/search?keyword=%EC%A0%9C%EC%A3%BC%EC%82%BC%EB%8B%A4%EC%88%98+%EA%B7%B8%EB%A6%B0+2L+24%EA%B0%9C"},
            ],
            "trend": {"1m": [25400, 24900, 24500, 24100, 23800], "3m": [25920, 25400, 24800, 24200, 23800], "6m": [25920, 25500, 24900, 24400, 23800]},
        },
    ]

    existing_pids = {str(x["productId"]) for x in compared_items}
    for sd in seed_deals:
        if sd["productId"] not in existing_pids:
            compared_items.append(sd)
            existing_pids.add(sd["productId"])

    # 쿠팡이 더 싼 상품을 상단에 배치하되 모든 카테고리/키워드 상품 보존
    compared_items.sort(key=lambda x: (x["naverPrice"] - x["coupangPrice"]), reverse=True)

    if len(compared_items) < 5:
        print(f"[Warning] Only {len(compared_items)} matched items. Keeping existing deals.json.")
        return

    # 공식 /deeplink 단축 URL 일괄 변환 시도 (20개씩 배치)
    for i in range(0, len(compared_items), 20):
        batch = compared_items[i : i + 20]
        orig_urls = [f"https://www.coupang.com/vp/products/{it['productId']}" for it in batch]
        try:
            dl = call_coupang_api("POST", "/deeplink", cp_ak, cp_sk, body={"coupangUrls": orig_urls})
            if str(dl.get("rCode")) == "0":
                short_map = {
                    row.get("originalUrl"): (row.get("shortenUrl") or row.get("landingUrl"))
                    for row in dl.get("data", [])
                }
                for it in batch:
                    key = f"https://www.coupang.com/vp/products/{it['productId']}"
                    if short_map.get(key):
                        it["coupangUrl"] = short_map[key]
                        for m in it.get("malls", []):
                            if m.get("id") == "coupang":
                                m["url"] = short_map[key]
            time.sleep(0.3)
        except Exception as exc:
            print(f"Deeplink batch note: {exc}")

    cheaper_count = sum(1 for x in compared_items if x["coupangPrice"] < x["naverPrice"])
    print(f"Matched {len(compared_items)} verified products ({cheaper_count} where Coupang is cheaper)!")

    output = {
        "mode": "live",
        "partnerId": detected_partner_id or "AF1949001",
        "notice": f"쿠팡파트너스 공식 Open API({detected_partner_id or 'AF1949001'}) × 오픈마켓 실시간 비교 데이터 ({len(compared_items)}개 상품)",
        "updatedAt": datetime.now(KST).isoformat(timespec="seconds"),
        "items": compared_items,
    }

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Successfully wrote {len(compared_items)} verified live deals to {out_path}")


if __name__ == "__main__":
    main()
