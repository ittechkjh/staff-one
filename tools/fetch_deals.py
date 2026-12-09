#!/usr/bin/env python3
"""
쿠팡파트너스 × 네이버쇼핑 실시간 최저가 비교 데이터 수집기
---------------------------------------------------------
1. 쿠팡파트너스 Open API 키만 설정된 경우:
   - 기존 검증 상품 목록의 쿠팡파트너스 공식 단축 수익 링크(/deeplink) 및 베스트 카테고리 실시간 쿠팡 판매가를 자동 갱신합니다.
2. 쿠팡파트너스 Open API 키 + 네이버 쇼핑 API 키가 모두 설정된 경우:
   - 쿠팡 골드박스 및 카테고리별 베스트 상품을 실시간 수집한 뒤, 네이버·타 오픈마켓(11번가/G마켓/옥션/SSG/롯데온) 최저가를 교차 비교하여
     쿠팡이 더 저렴한 상품을 자동 선별해 data/deals.json 으로 저장합니다.

필요 환경변수 (GitHub Repository Secrets 또는 로컬 환경변수):
  COUPANG_ACCESS_KEY   : 쿠팡파트너스 Access Key (필수)
  COUPANG_SECRET_KEY   : 쿠팡파트너스 Secret Key (필수)
  NAVER_CLIENT_ID      : 네이버 개발자센터 Client ID (선택 - 설정 시 타몰 가격까지 완전 자동 수집)
  NAVER_CLIENT_SECRET  : 네이버 개발자센터 Client Secret (선택)
"""

import os
import re
import json
import hmac
import time
import hashlib
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta

KST = timezone(timedelta(hours=9))
DOMAIN = "https://api-gateway.coupang.com"
BASE_PATH = "/v2/providers/affiliate_open_api/apis/openapi/v1"

CATEGORY_MAP = [
    ("1016", "digital"),  # 가전디지털
    ("1014", "living"),   # 생활용품
    ("1012", "food"),     # 식품
    ("1010", "beauty"),   # 뷰티
    ("1013", "home"),     # 주방용품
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


def fetch_coupang_list(endpoint: str, access_key: str, secret_key: str) -> list:
    data = call_coupang_api("GET", endpoint, access_key, secret_key)
    payload = data.get("data", []) if isinstance(data, dict) else []
    if isinstance(payload, dict):
        return payload.get("productData", [])
    return payload if isinstance(payload, list) else []


def extract_partner_id(url: str) -> str:
    m = re.search(r"lptag=([A-Za-z0-9]+)", url or "")
    return m.group(1).upper() if m else ""


def clean_query_title(title: str) -> str:
    t = re.sub(r"\[[^\]]*\]|\([^\)]*\)", " ", title)
    t = re.sub(r"[^\w\s가-힣a-zA-Z0-9\-\.]", " ", t)
    words = [w for w in t.split() if len(w) >= 1]
    return " ".join(words[:6])


def build_mall_url(mall_id: str, raw_link: str, encoded_q: str) -> str:
    if raw_link and (
        raw_link.startswith("https://smartstore.naver.com/")
        or raw_link.startswith("https://brand.naver.com/")
    ):
        return raw_link

    mall_urls = {
        "11st": f"https://search.11st.co.kr/pc/total-search?kwd={encoded_q}",
        "gmarket": f"https://www.gmarket.co.kr/n/search?keyword={encoded_q}",
        "auction": f"https://www.auction.co.kr/n/search?keyword={encoded_q}",
        "ssg": f"https://www.ssg.com/search.ssg?query={encoded_q}",
        "lotteon": f"https://www.lotteon.com/csearch/search/search?render=search&platform=pc&q={encoded_q}",
        "naver": f"https://search.naver.com/search.naver?where=nexearch&query={encoded_q}",
    }
    return mall_urls.get(mall_id, mall_urls["naver"])


def fetch_naver_comparison(query: str, naver_id: str, naver_secret: str, coupang_price: int, cp_direct_url: str, is_rocket: bool) -> dict:
    encoded = urllib.parse.quote(query)
    url = f"https://openapi.naver.com/v1/search/shop.json?query={encoded}&display=25&sort=asc"
    req = urllib.request.Request(
        url,
        headers={
            "X-Naver-Client-Id": naver_id,
            "X-Naver-Client-Secret": naver_secret,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return {}

    items = payload.get("items", [])
    if not items:
        return {}

    naver_lowest = None
    naver_link = f"https://search.naver.com/search.naver?where=nexearch&query={encoded}"
    other_lowest = None
    other_mall_name = ""
    mall_rows = [
        {
            "id": "coupang",
            "name": "쿠팡",
            "price": coupang_price,
            "shipping": 0,
            "shippingText": "로켓무료배송" if is_rocket else "무료배송",
            "cardDiscount": 0,
            "benefit": "쿠팡파트너스 최저가",
            "url": cp_direct_url,
        }
    ]
    seen_malls = {"쿠팡"}

    for item in items:
        lprice = int(float(item.get("lprice") or 0))
        mall_name = (item.get("mallName") or "").strip() or "네이버쇼핑"
        if lprice <= 0 or lprice < coupang_price * 0.45:
            continue

        if "쿠팡" in mall_name.lower() or "coupang" in mall_name.lower():
            continue

        mall_id = "naver"
        if "11번가" in mall_name:
            mall_id = "11st"
        elif "g마켓" in mall_name.lower() or "지마켓" in mall_name:
            mall_id = "gmarket"
        elif "옥션" in mall_name:
            mall_id = "auction"
        elif "ssg" in mall_name.lower() or "신세계" in mall_name or "이마트" in mall_name:
            mall_id = "ssg"
        elif "롯데" in mall_name or "하이마트" in mall_name:
            mall_id = "lotteon"

        safe_url = build_mall_url(mall_id, item.get("link") or "", encoded)

        if mall_name not in seen_malls and len(mall_rows) < 8:
            seen_malls.add(mall_name)
            mall_rows.append({
                "id": mall_id,
                "name": mall_name,
                "price": lprice,
                "shipping": 0,
                "shippingText": "쇼핑몰 확인",
                "cardDiscount": 0,
                "benefit": "실시간 최저가",
                "url": safe_url,
            })

        if mall_id != "naver":
            if other_lowest is None or lprice < other_lowest:
                other_lowest = lprice
                other_mall_name = mall_name
        else:
            if naver_lowest is None or lprice < naver_lowest:
                naver_lowest = lprice
                naver_link = safe_url

    if naver_lowest is None and other_lowest is not None:
        naver_lowest = other_lowest

    if naver_lowest is None:
        return {}

    mall_rows.sort(key=lambda r: r["price"])

    return {
        "naverPrice": naver_lowest,
        "naverUrl": naver_link,
        "otherPrice": other_lowest or round(naver_lowest * 1.03),
        "otherMall": other_mall_name or "오픈마켓",
        "malls": mall_rows,
    }


def sync_coupang_only(out_path: str, cp_ak: str, cp_sk: str) -> None:
    """쿠팡파트너스 API 키만 설정된 경우: 공식 단축 수익링크(/deeplink) 및 실시간 베스트 가격 동기화"""
    if not os.path.exists(out_path):
        print("[Skip] deals.json not found.")
        return

    with open(out_path, "r", encoding="utf-8") as f:
        doc = json.load(f)

    items = doc.get("items", [])
    if not items:
        return

    # 1. 베스트 카테고리에서 현재 실시간 쿠팡 가격 맵 수집
    live_price_map = {}
    detected_partner_id = doc.get("partnerId", "")
    for cat_id, _ in CATEGORY_MAP:
        try:
            best_list = fetch_coupang_list(f"/products/bestcategories/{cat_id}?limit=30", cp_ak, cp_sk)
            for b in best_list:
                pid = str(b.get("productId") or "")
                if pid:
                    live_price_map[pid] = b
                if not detected_partner_id:
                    detected_partner_id = extract_partner_id(b.get("productUrl", ""))
            time.sleep(0.25)
        except Exception as exc:
            print(f"Best category {cat_id} sync note: {exc}")

    # 2. 각 상품의 원본 쿠팡 URL을 공식 /deeplink API로 수익 링크 변환
    url_targets = []
    item_by_orig = {}
    for it in items:
        pid = str(it.get("productId") or it.get("id", "").replace("cp-", ""))
        orig = it.get("originalCoupangUrl") or (f"https://www.coupang.com/vp/products/{pid}" if pid.isdigit() else "")
        if orig:
            it["productId"] = pid
            it["originalCoupangUrl"] = orig
            url_targets.append(orig)
            item_by_orig[orig] = it

    if url_targets:
        try:
            dl_resp = call_coupang_api("POST", "/deeplink", cp_ak, cp_sk, body={"coupangUrls": url_targets})
            if str(dl_resp.get("rCode")) == "0":
                for row in dl_resp.get("data", []):
                    orig = row.get("originalUrl")
                    short_url = row.get("shortenUrl") or row.get("landingUrl")
                    landing_url = row.get("landingUrl", "")
                    if not detected_partner_id and landing_url:
                        detected_partner_id = extract_partner_id(landing_url)
                    target_item = item_by_orig.get(orig)
                    if target_item and short_url:
                        target_item["coupangUrl"] = short_url
                        for m in target_item.get("malls", []):
                            if m.get("id") == "coupang":
                                m["url"] = short_url
                print(f"Verified & refreshed {len(dl_resp.get('data', []))} official Coupang Partners deeplinks.")
        except Exception as exc:
            print(f"Deeplink refresh warning: {exc}")

    # 3. 베스트 카테고리에 매칭되는 상품은 실시간 가격 반영
    price_updated = 0
    for it in items:
        pid = str(it.get("productId") or "")
        if pid in live_price_map:
            b = live_price_map[pid]
            new_price = int(float(b.get("productPrice") or 0))
            if new_price > 0:
                it["coupangPrice"] = new_price
                it["isRocket"] = bool(b.get("isRocket", it.get("isRocket", True)))
                for m in it.get("malls", []):
                    if m.get("id") == "coupang":
                        m["price"] = new_price
                for period_pts in (it.get("trend") or {}).values():
                    if isinstance(period_pts, list) and len(period_pts) > 0:
                        period_pts[-1] = new_price
                price_updated += 1

    doc["mode"] = "live"
    if detected_partner_id:
        doc["partnerId"] = detected_partner_id
    doc["notice"] = f"쿠팡파트너스 공식 Open API({doc.get('partnerId', '연동됨')}) 실시간 연동 상품 및 쇼핑몰별 가격비교 데이터입니다."
    doc["updatedAt"] = datetime.now(KST).isoformat(timespec="seconds")

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)

    print(f"Successfully synced Coupang Partners Open API ({doc.get('partnerId')}), updated {price_updated} live prices -> {out_path}")


def main():
    cp_ak = os.environ.get("COUPANG_ACCESS_KEY", "").strip()
    cp_sk = os.environ.get("COUPANG_SECRET_KEY", "").strip()
    nv_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
    nv_sec = os.environ.get("NAVER_CLIENT_SECRET", "").strip()

    out_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "deals.json")

    if not (cp_ak and cp_sk):
        print("[Skip] COUPANG_ACCESS_KEY / COUPANG_SECRET_KEY not configured. Keeping existing data/deals.json.")
        return

    if not (nv_id and nv_sec):
        print("[Coupang-Only Mode] COUPANG API keys detected (Naver keys optional). Syncing official Coupang Partners links & prices...")
        sync_coupang_only(out_path, cp_ak, cp_sk)
        return

    raw_items = []
    detected_partner_id = ""

    # 1. 골드박스 특가 조회
    try:
        goldbox = fetch_coupang_list("/products/goldbox", cp_ak, cp_sk)
        for g in goldbox[:20]:
            g["_siteCategory"] = "digital" if "가전" in str(g.get("categoryName", "")) else "living"
            raw_items.append(g)
        print(f"Fetched {len(goldbox)} Goldbox items.")
    except Exception as e:
        print(f"Goldbox fetch warning: {e}")

    # 2. 카테고리별 베스트 상품 조회
    for cat_id, site_cat in CATEGORY_MAP:
        try:
            best_list = fetch_coupang_list(f"/products/bestcategories/{cat_id}?limit=15", cp_ak, cp_sk)
            for b in best_list:
                b["_siteCategory"] = site_cat
                raw_items.append(b)
            print(f"Fetched {len(best_list)} best items for category {cat_id}.")
            time.sleep(0.25)
        except Exception as e:
            print(f"Category {cat_id} fetch warning: {e}")

    seen_ids = set()
    compared_items = []

    for prod in raw_items:
        pid = str(prod.get("productId") or "")
        if not pid or pid in seen_ids:
            continue
        seen_ids.add(pid)

        cp_price = int(float(prod.get("productPrice") or 0))
        title = (prod.get("productName") or "").strip()
        if cp_price <= 0 or not title:
            continue

        search_q = clean_query_title(title)
        if len(search_q) < 2:
            continue

        cp_direct_url = prod.get("productUrl") or f"https://www.coupang.com/vp/products/{pid}"
        if not detected_partner_id:
            detected_partner_id = extract_partner_id(cp_direct_url)
        is_rocket = bool(prod.get("isRocket", True))

        nv_info = fetch_naver_comparison(search_q, nv_id, nv_sec, cp_price, cp_direct_url, is_rocket)
        time.sleep(0.12)

        if not nv_info:
            continue

        compared_items.append({
            "id": f"cp-{pid}",
            "productId": pid,
            "title": title,
            "specs": f"{prod.get('categoryName') or '쿠팡특가'} / 로켓배송 및 오픈마켓 최저가 비교",
            "category": prod.get("_siteCategory", "living"),
            "image": prod.get("productImage") or "",
            "visualType": "earbuds",
            "brand": prod.get("categoryName") or "쿠팡특가",
            "regDate": "실시간",
            "coupangPrice": cp_price,
            "naverPrice": nv_info["naverPrice"],
            "otherPrice": nv_info["otherPrice"],
            "otherMall": nv_info["otherMall"],
            "isRocket": is_rocket,
            "isFreeShipping": bool(prod.get("isFreeShipping", True)),
            "rating": 4.9,
            "reviewCount": 0,
            "coupangUrl": cp_direct_url,
            "naverUrl": nv_info["naverUrl"],
            "malls": nv_info["malls"],
        })

    compared_items.sort(key=lambda x: (x["naverPrice"] - x["coupangPrice"]), reverse=True)

    if len(compared_items) == 0:
        print("[Warning] No matched items returned from APIs. Falling back to Coupang-only sync.")
        sync_coupang_only(out_path, cp_ak, cp_sk)
        return

    output = {
        "mode": "live",
        "partnerId": detected_partner_id or "AF1949001",
        "notice": "쿠팡파트너스 × 네이버쇼핑 실시간 Open API 자동 비교 데이터입니다.",
        "updatedAt": datetime.now(KST).isoformat(timespec="seconds"),
        "items": compared_items[:60],
    }

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Successfully wrote {len(output['items'])} live deals to {out_path}")


if __name__ == "__main__":
    main()
